import { contractSchemas } from '../contracts';
import type { Uuid } from '../contracts';
import { add, exact, persisted, unique } from '../finance/exact';
import { requireState } from '../storage/internal/schema';
import { hashDomain, verify } from './context';
import type { GameContext } from './context';

type Allocation = ReturnType<typeof contractSchemas.AcceptedAllocationV1.parse>;
type Input = ReturnType<typeof contractSchemas.SolverInputV1.parse>;

export async function allocationInput(context: Pick<GameContext, 'root' | 'game' | 'draft' | 'chips' | 'gameSet' | 'setting'> & {request: {commandId: Uuid}}, mode: 'START' | 'REBUY',
  players: Input['players'], solverVersion: string): Promise<Input> {
  const { root, game } = context;
  verify(game, 'Allocation requires an active game');
  const chips = context.chips();
  const set = context.gameSet();
  const profile = context.setting('chips.startProfile');
  verify(profile?.key === 'chips.startProfile', 'Missing allocation profile');
  const colors = set.colors.filter(({ status }) => status === 'ACTIVE').map((color) => {
    const { available, inGame } = chips.stock(set.chipSetId, color.colorId);
    const working = available + inGame;
    const threshold = color.lowStockThreshold;
    // The contract limits percentages to four decimal places.
    const units = threshold.kind === 'PERCENT' ? BigInt(threshold.percent.toFixed(4).replace('.', '')) : 0n;
    return { colorId: color.colorId, denominationCents: color.denominationCents, availableCount: available,
      workingStockCount: working, reserveThresholdCount: threshold.kind === 'COUNT' ? threshold.quantity :
        persisted((exact(working) * units + 999999n) / 1000000n) };
  }).sort((a, b) => a.denominationCents - b.denominationCents || a.colorId.localeCompare(b.colorId));
  const document = { mode, contractVersion: 1, workUnitVersion: 1, solverVersion, databaseId: root.databaseId,
    installationId: root.installationId, dataGenerationId: root.dataGenerationId, authorityEpoch: root.authorityEpoch,
    businessRevision: root.businessRevision, draftRevision: context.draft?.draftRevision ?? null, sessionId: game.sessionId,
    gameNumber: game.gameNumber, chipSetVersionId: set.id, profile: profile.value,
    players: [...players].sort((a, b) => a.playerId.localeCompare(b.playerId)), colors };
  return contractSchemas.SolverInputV1.parse({ ...document, requestId: context.request.commandId,
    budget: { maxTimeMs: 5000, maxMemoryBytes: 67108864, maxWorkUnits: 2000000 },
    inputHash: await hashDomain('SOLVER_INPUT', document) });
}

export async function validateAllocation(input: Input, result: Allocation) {
  requireState(result.inputHash === input.inputHash, 'SOLVER_STALE_RESULT', 'Allocation does not match current state');
  requireState(result.planHash === await hashDomain('ALLOCATION_PLAN', { inputHash: input.inputHash, allocation: result.allocation }),
    'SOLVER_INVALID_RESULT', 'Allocation hash differs');
  verify(new TextEncoder().encode(JSON.stringify(result)).byteLength <= 65536, 'Allocation exceeds the accepted size');
  const rows = unique(result.allocation, (row) => row.playerId);
  verify(rows.size === input.players.length, 'Incorrect allocation roster');
  const used = new Map<Uuid, bigint>();
  let partial = false;
  for (const player of input.players) {
    const row = rows.get(player.playerId);
    verify(row, 'Missing allocation player');
    const counts = unique(row.chips, ({ colorId }) => colorId);
    verify(counts.size === input.colors.length, 'Allocation must include all active colors');
    let value = 0n;
    for (const color of input.colors) {
      const count = counts.get(color.colorId);
      verify(count, 'Allocation omitted a color');
      const quantity = exact(count.count);
      value += quantity * exact(color.denominationCents);
      add(used, color.colorId, quantity);
    }
    const target = exact(player.targetCents, 1);
    verify(value > 0n && value <= target && value === exact(row.allocatedCents) &&
      target - value === exact(row.unallocatedCents), 'Incorrect allocation value');
    partial ||= value < target;
  }
  verify(input.colors.every((color) => (used.get(color.colorId) ?? 0n) <= exact(color.availableCount)), 'Allocation exceeds stock');
  verify(result.partialAccepted === partial && (partial ? !!result.partialAcceptanceReason : result.partialAcceptanceReason === null),
    'Partial allocation needs explicit acceptance and reason');
  return rows;
}
