import { requireState } from '../storage/internal/schema';
import type { GameContext } from './context';
import type { Intent } from './physical';

const encoder = new TextEncoder();
const recordLimit = 2 * 1024 ** 2;
const envelopeAllowance = 4096;
function size(value: unknown) {
  return encoder.encode(JSON.stringify(value)).byteLength;
}

// Estimate a specific retained game's immediate terminal alternatives. This is a conservative byte
// allowance for the implemented plans. It does not reserve IndexedDB quota or size backup files.
export function gameRecoveryReserve(context: GameContext, intent?: Intent): number {
  const game = context.game;
  if (!game || game.status === 'COMPLETED') return 0;
  const { sessionId } = game;
  const txCount = context.data.ledgerTransactions.filter((row) => row.sessionId === sessionId).length;
  const chipCount = context.data.chipMovements.filter((row) => row.sessionId === sessionId).length;
  const roster = context.roster(game);
  const known = context.funding();
  const sources = [...known.sources.values()].filter(({ session, event }) =>
    session === sessionId && !known.closed.has(event.fundingId)).map(({ event }) => event);
  const colorCount = context.gameSet().colors.filter(({ status }) => status === 'ACTIVE').length;
  const extra = BigInt(intent?.payload.planData.fundingIds.length ?? 0);
  const planned = intent?.payload.planData;
  // UUIDs including quotes and separators, full roster names, all color cells, and current immutable funding.
  const snapshot = BigInt(envelopeAllowance + size(game.chipSetSnapshot) + size(roster) + size(sources)) +
    40n * BigInt(txCount + chipCount + (planned?.transactions.length ?? 0) + (planned?.movements.length ?? 0) + colorCount + 1) +
    BigInt(roster.length) * (1024n + BigInt(colorCount) * 96n) + extra * (2048n + BigInt(colorCount) * 180n);
  const sourceCount = BigInt(sources.length) + extra;
  const issueCells = BigInt(sources.reduce((sum, row) => sum + row.movementIds.length, 0) + (planned?.movements.length ?? 0));
  const cancellation = BigInt(envelopeAllowance + size(roster)) + sourceCount * 4096n + issueCells * 1536n;
  requireState(snapshot <= BigInt(recordLimit) && cancellation <= BigInt(recordLimit), 'BACKUP_LIMIT_EXCEEDED',
    'Future settlement or cancellation records cannot fit the retained game');
  // Superseding alternatives do not coexist. The same terminal batch may retain an intent, an audit and evidence.
  const largest = snapshot > cancellation ? snapshot : cancellation;
  return Number(largest * 4n);
}
