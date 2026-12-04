import { contractSchemas } from '../../app/contracts';
import type { TableRecord, Uuid } from '../../app/contracts';
import type { ChipSet, Movement } from '../../app/finance/chips';
import type { Account, Transaction, Entry } from '../../app/finance/ledger';

export const stamp = '2026-12-04T10:00:00.000Z';
export const hash = '0'.repeat(64);
export const id = (number: number) => contractSchemas.U.parse('00000000-0000-4000-8000-' + number.toString(16).padStart(12, '0'));
export const cash = id(101), reserve = id(102), otherReserve = id(103), pool = id(104);
export const alice = id(1), bob = id(2), session = id(3), family = id(4), versionId = id(5);
export const red = id(11), blue = id(12);

const common = { currency: 'PLN' as const, closedAt: null, status: 'ACTIVE' as const, createdAt: stamp };
export const accounts: Account[] = [
  { ...common, id: cash, accountKey: 'CASH:PLN', ownerId: null, type: 'CASH' },
  { ...common, id: reserve, accountKey: 'RESERVE:' + alice, ownerId: alice, type: 'PLAYER_RESERVE' },
  { ...common, id: otherReserve, accountKey: 'RESERVE:' + bob, ownerId: bob, type: 'PLAYER_RESERVE' },
  { ...common, id: pool, accountKey: 'POOL:' + session, ownerId: session, type: 'GAME_POOL' },
];
export const playerIds = new Set([alice, bob]);
export const liveSessions = new Set([session]);

export function tx(number: number, patch: Partial<Transaction>): Transaction {
  return { id: id(number), type: 'OPENING_BALANCE', sessionId: null, playerId: alice, revisionId: null,
    operationIntentId: null, idempotencyKey: 'tx-' + number, payloadHash: hash, businessRevision: number,
    sequenceInCommit: 0, createdAt: stamp, effectiveAt: stamp, reversalOf: null, correctionBatchId: null,
    reason: null, cashEffectType: 'NONE', ...patch };
}

export function lines(transaction: Transaction, values: readonly [Uuid, number][]): Entry[] {
  return values.map(([accountId, signedAmountCents], lineNumber) => ({
    accountId, signedAmountCents, lineNumber, id: id(10000 + Number.parseInt(transaction.id.slice(-9), 16) * 20 + lineNumber),
    transactionId: transaction.id,
  }));
}
export function color(colorId: Uuid, denominationCents: number): ChipSet['colors'][number] {
  return { colorId, denominationCents, displayName: 'Kolor ' + colorId.slice(-2), displayColor: '#112233', displayOrder: 1,
    lowStockThreshold: { kind: 'COUNT', quantity: 0 }, status: 'ACTIVE', archivedAt: null, createdAt: stamp };
}
export const version: ChipSet = { id: versionId, chipSetId: family, version: 1, previousVersionId: null, createdAt: stamp,
  colors: [color(red, 5), color(blue, 10)], configurationHash: hash, changeReason: 'Syntetyczny zestaw' };

export function move(number: number, patch: Partial<Movement> = {}): Movement {
  return { id: id(number), operationId: id(number + 1000), movementKey: 'move-' + number, sessionId: null,
    playerId: null, transactionId: null, operationIntentId: null, type: 'INITIAL_STOCK', source: 'EXTERNAL',
    destination: 'AVAILABLE', chipColorId: red, chipSetVersionId: versionId, quantity: 20,
    denominationCents: 5, businessRevision: number, sequenceInCommit: 0, createdAt: stamp,
    reversalOf: null, reason: null, ...patch };
}

export function player(playerId: Uuid, name: string): TableRecord<'players'> {
  return { id: playerId, displayName: name, normalizedName: name.toLowerCase(), status: 'ACTIVE', createdAt: stamp,
    updatedAt: stamp, revision: 1, archivedAt: null };
}
