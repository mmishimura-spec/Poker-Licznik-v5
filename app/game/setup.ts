import { commandSchemas, contractSchemas, recordSchemas } from '../contracts';
import { locked, writeTransaction } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Stores } from '../storage/internal/schema';
import { checkUninitializedMain, parseSetup } from '../storage/internal/setup';
import type { Setup } from '../storage/internal/setup';
import { readLocal, same } from '../storage/internal/state';
import { hashDomain, uuid } from './context';
import { makePlayer } from './players';

export async function checkSetupHash(setup: Setup) {
  const set = setup.chipSet;
  if (!set) return;
  const hash = await hashDomain('CHIP_SET', { chipSetId: set.chipSetId, versionId: set.id, colors: set.colors });
  requireState(hash === set.configurationHash, 'DATA_INVALID', 'Pre-opening chip definition hash differs');
}

export function readSetup(db: Stores): Promise<Setup | null> {
  return locked(db, false, async () => {
    const local = await readLocal(db);
    return db.main.transaction('r', db.main.tables, async () => {
      if (local?.transition || await db.main.getStore('metadata').get('ROOT')) return null;
      const setup = await checkUninitializedMain(db);
      requireState(local?.context.authorityStatus === 'UNASSIGNED' || (!local && !setup.players.length && !setup.chipSet),
        'DATA_INVALID', 'Pre-opening records lack installation authority');
      return setup;
    });
  });
}

export function replaceSetup(db: Stores, expected: Setup, next: Setup) {
  return locked(db, true, () => writeTransaction(async () => {
    const local = await readLocal(db);
    requireState(local?.context.authorityStatus === 'UNASSIGNED' && !local.transition,
      'AUTHORITY_DENIED', 'Setup writes require an unassigned installation');
    const valid = parseSetup(next);
    await checkSetupHash(valid);
    return db.main.transaction('rw', db.main.tables, async () => {
      const current = await checkUninitializedMain(db);
      requireState(same(current, expected), 'REVISION_CONFLICT', 'Pre-opening configuration changed');
      if (same(current, valid)) return;
      const players = db.main.getStore('players'), sets = db.main.getStore('chipSets');
      await players.clear();
      await sets.clear();
      await players.bulkAdd(valid.players);
      if (valid.chipSet) await sets.add(valid.chipSet);
    });
  }));
}

export function addSetupPlayer(db: Stores, expected: Setup, input: unknown) {
  const command = commandSchemas.PLAYER_CREATE.parse(input);
  const player = makePlayer(command.playerId, command.displayName, new Date().toISOString());
  return replaceSetup(db, expected, { ...expected, players: [...expected.players, player] });
}

// GAP-UI-03 B: before the opening balance a player keeps its identity when renamed and can be removed; both go through the
// same Web Lock, CAS on the whole pre-opening configuration and atomic replace as every other setup write.
export function renameSetupPlayer(db: Stores, expected: Setup, playerId: string, displayName: string) {
  const current = expected.players.find((row) => row.id === playerId);
  requireState(current, 'REVISION_CONFLICT', 'Player no longer exists');
  const renamed = { ...makePlayer(current.id, displayName, current.createdAt), updatedAt: new Date().toISOString() };
  return replaceSetup(db, expected, { ...expected, players: expected.players.map((row) => row.id === playerId ? renamed : row) });
}

export function removeSetupPlayer(db: Stores, expected: Setup, playerId: string) {
  requireState(expected.players.some((row) => row.id === playerId), 'REVISION_CONFLICT', 'Player no longer exists');
  return replaceSetup(db, expected, { ...expected, players: expected.players.filter((row) => row.id !== playerId) });
}

export async function saveSetupColors(db: Stores, expected: Setup, input: unknown) {
  const source = expected.chipSet;
  const stamp = new Date().toISOString();
  const definition = contractSchemas.InitialChipSet.parse({ chipSetId: source?.chipSetId ?? uuid(), versionId: uuid(), colors: input });
  requireState(definition.colors.length >= 1 && definition.colors.length <= 12, 'VALIDATION_FAILED', 'Configure 1–12 colors');
  const chipSet = recordSchemas.chipSets.parse({ id: definition.versionId, chipSetId: definition.chipSetId,
    colors: definition.colors, configurationHash: await hashDomain('CHIP_SET', definition), version: 1,
    previousVersionId: null, createdAt: source?.createdAt ?? stamp, changeReason: 'INITIALIZATION' });
  return replaceSetup(db, expected, { ...expected, chipSet });
}
