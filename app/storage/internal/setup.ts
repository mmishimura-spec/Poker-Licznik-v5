import { contractSchemas, recordSchemas } from '../../contracts';
import type { TableRecord } from '../../contracts';
import { requireState, tableNames } from './schema';
import type { Stores } from './schema';

export type Setup = { players: TableRecord<'players'>[]; chipSet: TableRecord<'chipSets'> | null };
export const setupTables = ['players', 'chipSets'] as const;

export function parseSetup(input: Setup): Setup {
  const players = input.players.map((row) => recordSchemas.players.parse(row));
  const chipSet = input.chipSet && recordSchemas.chipSets.parse(input.chipSet);
  const names = new Set(players.map((row) => row.normalizedName));
  requireState(names.size === players.length && new Set(players.map((row) => row.id)).size === players.length &&
    players.every((row) => row.status === 'ACTIVE' && row.revision === 1 && row.archivedAt === null &&
      row.normalizedName === row.displayName.normalize('NFC').trim().toLowerCase()),
  'DATA_INVALID', 'Invalid pre-opening players');
  if (chipSet) {
    const { colors } = chipSet;
    contractSchemas.InitialChipSet.parse({ chipSetId: chipSet.chipSetId, versionId: chipSet.id, colors });
    requireState(chipSet.version === 1 && chipSet.previousVersionId === null && chipSet.changeReason === 'INITIALIZATION' &&
      colors.length >= 1 && colors.length <= 12 && colors.every((color) => color.status === 'ACTIVE' && color.archivedAt === null) &&
      new Set(colors.map((color) => color.colorId)).size === colors.length &&
      new Set(colors.map((color) => color.displayOrder)).size === colors.length &&
      new Set(colors.map((color) => color.displayName.normalize('NFC').trim().toLowerCase())).size === colors.length,
    'DATA_INVALID', 'Invalid pre-opening chip definitions');
  }
  return { players: players.sort((a, b) => a.id.localeCompare(b.id)), chipSet };
}

export async function readSetupRows(db: Stores): Promise<Setup> {
  const [players, sets] = await Promise.all([db.main.getStore('players').toArray(), db.main.getStore('chipSets').toArray()]);
  requireState(sets.length <= 1, 'DATA_INVALID', 'Multiple pre-opening chip sets');
  return parseSetup({ players, chipSet: sets[0] ?? null });
}

export async function checkUninitializedMain(db: Stores) {
  const other = tableNames.filter((name) => name !== 'players' && name !== 'chipSets');
  requireState((await Promise.all(other.map((name) => db.main.getStore(name).count()))).every((count) => count === 0),
    'DATA_INVALID', 'Operational records without ROOT');
  return readSetupRows(db);
}
