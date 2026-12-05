import { auditActionSchemas, commandSchemas, recordSchemas } from '../contracts';
import type { AuditEvent, TableRecord, Uuid } from '../contracts';
import { nextRevision, same } from '../storage/internal/state';
import { requireState } from '../storage/internal/schema';
import type { InternalRules } from '../storage/internal/writer';
import { gameRule, nameKey, standard, uuid, verify } from './context';
import type { GameContext } from './context';

export function makePlayer(id: Uuid, displayName: string, stamp: string) {
  const name = displayName.trim().normalize('NFC');
  verify(name.length > 0, 'Empty player name');
  return { id, displayName: name, normalizedName: nameKey(name), status: 'ACTIVE' as const,
    createdAt: stamp, updatedAt: stamp, revision: 1, archivedAt: null };
}

export function makeAccount(id: Uuid, type: 'CASH' | 'PLAYER_RESERVE' | 'GAME_POOL', ownerId: Uuid | null, stamp: string) {
  return { id, currency: 'PLN' as const, createdAt: stamp, closedAt: null, status: 'ACTIVE' as const, type,
    ownerId, accountKey: type === 'CASH' ? 'CASH:PLN' : (type === 'PLAYER_RESERVE' ? 'RESERVE:' : 'POOL:') + ownerId };
}

function editPlayer(context: GameContext) {
  const command = context.request.payload;
  verify(command.type === 'PLAYER_RENAME' || command.type === 'PLAYER_ARCHIVE' || command.type === 'PLAYER_REACTIVATE',
    'Unexpected player operation');
  context.requireStatus('READY', 'COMPLETED');
  const current = context.data.players.find((row) => row.id === command.playerId);
  requireState(current?.revision === command.expectedPlayerRevision, 'REVISION_CONFLICT', 'Player revision changed');
  const changed: TableRecord<'players'> = { ...current, updatedAt: context.stamp, revision: nextRevision(current.revision) };
  let audit: AuditEvent['payload'];
  if (command.type === 'PLAYER_RENAME') {
    verify(current.status === 'ACTIVE', 'Player is archived');
    const next = makePlayer(current.id, command.displayName, context.stamp);
    if (next.displayName === current.displayName) return;
    verify(!context.data.players.some((row) => row.id !== current.id && row.normalizedName === next.normalizedName), 'Name is occupied');
    changed.displayName = next.displayName;
    changed.normalizedName = next.normalizedName;
    audit = { action: 'PLAYER_RENAMED', playerId: current.id, previousName: current.displayName, newName: changed.displayName };
  } else if (command.type === 'PLAYER_ARCHIVE') {
    verify(current.status === 'ACTIVE' && context.ledger().balances.get(context.account('PLAYER_RESERVE', current.id)) === 0,
      'Archive requires zero reserve');
    changed.status = 'ARCHIVED';
    changed.archivedAt = context.stamp;
    audit = { action: 'PLAYER_ARCHIVED', playerId: current.id, reason: command.reason };
  } else {
    verify(current.status === 'ARCHIVED', 'Player is already active');
    changed.status = 'ACTIVE';
    changed.archivedAt = null;
    audit = { action: 'PLAYER_REACTIVATED', playerId: current.id };
  }
  return { mutations: [{ table: 'players', mode: 'replace', record: changed }] as const,
    audit: context.audit(audit, { player: current.id }) };
}

export const playerRules: InternalRules = {
  PLAYER_CREATE: gameRule('B', standard('PLAYER_CREATED'), (context) => {
    const command = commandSchemas.PLAYER_CREATE.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    const player = makePlayer(command.playerId, command.displayName, context.stamp);
    verify(!context.data.players.some((row) => row.normalizedName === player.normalizedName || row.id === player.id), 'Player already exists');
    return { mutations: [{ table: 'players', mode: 'add', record: player },
      { table: 'accounts', mode: 'add', record: makeAccount(uuid(), 'PLAYER_RESERVE', player.id, context.stamp) as TableRecord<'accounts'> }],
    audit: context.audit({ action: 'PLAYER_CREATED', name: player.displayName, playerId: player.id }, { player: player.id }) };
  }, { readTables: ['players', 'games', 'gameDrafts'] }),
  PLAYER_RENAME: gameRule('B', standard('PLAYER_RENAMED'), editPlayer, { readTables: ['players', 'games', 'gameDrafts'] }),
  PLAYER_ARCHIVE: gameRule('B', standard('PLAYER_ARCHIVED'), editPlayer),
  PLAYER_REACTIVATE: gameRule('B', standard('PLAYER_REACTIVATED'), editPlayer, { readTables: ['players', 'games', 'gameDrafts'] }),
  SETTING_CHANGE: gameRule('B', standard('BUSINESS_SETTING_CHANGED'), (context) => {
    const command = commandSchemas.SETTING_CHANGE.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    verify(command.key !== 'chips.activeChipSetVersionId' && !command.key.startsWith('ui.') &&
      !command.key.startsWith('statistics.'), 'This setting has a different write contract');
    if (command.key === 'finance.businessTimeZone') new Intl.DateTimeFormat('pl', { timeZone: command.value });
    const previous = context.setting(command.key);
    requireState(previous?.revision === command.expectedSettingRevision, 'REVISION_CONFLICT', 'Setting revision changed');
    if (same(previous.value, command.value)) return;
    return {
      mutations: [{ table: 'settings', mode: 'replace', record: recordSchemas.settings.parse({ ...previous, value: command.value, lastWrite: null,
        revision: nextRevision(previous.revision), updatedAt: context.stamp }) }],
      audit: context.audit(auditActionSchemas.BUSINESS_SETTING_CHANGED.parse({
        action: 'BUSINESS_SETTING_CHANGED', key: command.key, previousValue: previous.value, newValue: command.value,
      })),
    };
  }, { readTables: ['settings', 'games', 'gameDrafts'], addresses: (request) => request.payload.type === 'SETTING_CHANGE' ? [{ table: 'settings', key: request.payload.key }] : [] }),
};
