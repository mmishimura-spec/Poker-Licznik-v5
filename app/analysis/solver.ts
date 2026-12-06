import { contractSchemas } from '../contracts';
import { hashDomain } from '../game/context';
import { compare, ratio, sum } from './rational';
import type { Ratio } from './rational';
import type { metricsSchema } from './solver-protocol';
import type { z } from 'zod';

type Metrics = z.infer<typeof metricsSchema>;

export type SolverInput = ReturnType<typeof contractSchemas.SolverInputV1.parse>;
type Matrix = number[][];
const zero = ratio(0n);
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
const abs = (value: bigint) => value < 0n ? -value : value;

export async function checkedInput(raw: unknown) {
  if (bytes(raw) > 65536) throw new RangeError('Solver input exceeds 64 KiB');
  const input = contractSchemas.SolverInputV1.parse(raw);
  const { requestId, inputHash, budget, ...business } = input;
  void requestId; void budget;
  const { players, colors, profile, mode } = business;
  const unique = <T>(values: T[]) => new Set(values).size === values.length;
  if ((mode === 'START' ? players.length < 2 : players.length !== 1) ||
    !unique(players.map(row => row.playerId)) || !unique(colors.map(row => row.colorId)) ||
    !unique(colors.map(row => row.denominationCents)) || colors.some(row =>
      row.availableCount > row.workingStockCount || row.workingStockCount > 100000 ||
      row.reserveThresholdCount > 100000 || row.denominationCents < 5 || row.denominationCents > 10000) ||
    players.some(row => row.targetCents > 10000000) ||
    Object.values(profile).some(value => !/^\d+(?:\.\d{1,4})?$/.test(String(value)))) throw new RangeError('Invalid solver domain');
  business.players.sort((a, b) => a.playerId.localeCompare(b.playerId));
  business.colors.sort((a, b) => a.denominationCents - b.denominationCents);
  if (await hashDomain('SOLVER_INPUT', business) !== inputHash) throw new RangeError('Solver input hash differs');
  return input;
}

function groups(size: number) {
  if (size === 1) return [1];
  if (size === 2) return [0, 2];
  return Array.from({ length: 3 }, (_, i) => Array<number>(Math.floor(size / 3) + Number(i < size % 3)).fill(i)).flat();
}

export function evaluate(input: SolverInput, matrix: Matrix) {
  const { players, colors } = input;
  if (matrix.length !== players.length || matrix.some(row => row.length !== colors.length ||
    row.some(count => !Number.isSafeInteger(count) || count < 0 || count > 100000))) return null;
  const values = matrix.map(row => row.reduce((total, count, c) => total + count * colors[c]!.denominationCents, 0));
  const remaining = colors.map((color, c) => color.availableCount - matrix.reduce((total, row) => total + row[c]!, 0));
  if (values.some((value, i) => value <= 0 || value > players[i]!.targetCents) || remaining.some(count => count < 0)) return null;
  const rotation = (input.gameNumber - 1) % players.length;
  const tie = matrix.slice(rotation).concat(matrix.slice(0, rotation)).flat();
  const shortage = colors.reduce((current, color, c) => {
    const threshold = color.reserveThresholdCount;
    return sum(current, ratio(BigInt(Math.max(0, threshold - remaining[c]!) -
      Math.max(0, threshold - color.availableCount)), BigInt(Math.max(1, threshold))));
  }, zero);
  const allocation = players.map(({ playerId, targetCents }, i) => ({
    playerId, allocatedCents: values[i]!, unallocatedCents: targetCents - values[i]!,
    chips: colors.map(({ colorId }, c) => ({ colorId, count: matrix[i]![c]! })),
  }));
  const full = allocation.every(row => row.unallocatedCents === 0);
  if (input.mode === 'REBUY') {
    const counts = matrix[0]!, chipCount = counts.reduce((total, count) => total + count, 0);
    return { full, allocation, remaining, order: [ratio(-BigInt(values[0]!)), ratio(BigInt(chipCount)),
      ...counts.map(count => ratio(BigInt(count))), shortage, ...tie.map(count => ratio(-BigInt(count)))],
    objectiveVector: { allocatedCents: values[0]!, chipCount, smallDenominationUsageVector: counts,
      incrementalStockShortage: shortage, tieBreakVector: tie } };
  }
  const minimum = values.map((value, i) => ratio(BigInt(value), BigInt(players[i]!.targetCents)))
    .reduce((a, b) => compare(a, b) <= 0 ? a : b);
  let maximum = zero, distance = zero;
  for (let i = 0; i < players.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = BigInt(values[i]!), b = BigInt(values[j]!);
      const pair = a === b ? ratio(BigInt(matrix[i]!.reduce((acc, count, c) => acc + Math.abs(count - matrix[j]![c]!), 0)),
        BigInt(2 * Math.floor(Math.max(players[i]!.targetCents, players[j]!.targetCents) / colors[0]!.denominationCents))) :
        ratio(colors.reduce((acc, color, c) => acc + BigInt(color.denominationCents) *
          abs(BigInt(matrix[i]![c]!) * b - BigInt(matrix[j]![c]!) * a), 0n), 2n * a * b);
      if (compare(pair, maximum) > 0) maximum = pair;
      distance = sum(distance, pair);
    }
  }
  const membership = groups(colors.length), active = [...new Set(membership)];
  const weights = [input.profile.smallPercent, input.profile.mediumPercent, input.profile.largePercent]
    .map(percent => BigInt(Math.round(percent * 10000)));
  const weightSum = active.reduce((total, group) => total + weights[group]!, 0n);
  let deviation = zero;
  for (let i = 0; i < players.length; i++) {
    for (const group of active) {
      const weight = weightSum ? weights[group]! : 1n;
      const scale = weightSum || BigInt(active.length);
      const subtotal = colors.reduce((total, color, c) => total +
        (membership[c] === group ? matrix[i]![c]! * color.denominationCents : 0), 0);
      deviation = sum(deviation, ratio(abs(BigInt(subtotal) * scale - BigInt(values[i]!) * weight), BigInt(values[i]!) * scale));
    }
  }
  const total = values.reduce((a, b) => a + b, 0);
  return { full, allocation, remaining, order: [ratio(full ? -1n : 0n), ratio(-BigInt(minimum.numerator), BigInt(minimum.denominator)),
    ratio(-BigInt(total)), maximum, distance, deviation, shortage, ...tie.map(count => ratio(-BigInt(count)))],
  objectiveVector: { exactFulfillment: Number(full), minimumFulfillmentRatio: minimum, totalAllocatedCents: total,
    maximumPairDistance: maximum, totalPairDistance: distance, profileDeviation: deviation,
    incrementalStockShortage: shortage, tieBreakVector: tie } };
}

function better(a: Ratio[], b: Ratio[]) {
  for (const [i, value] of a.entries()) {
    const comparison = compare(value, b[i]!);
    if (comparison) return comparison < 0;
  }
  return false;
}
type Candidate = NonNullable<ReturnType<typeof evaluate>>;

// Each branch reserves stock before descending, then restores it on return.
function* search(input: SolverInput, matrix: Matrix, remaining: number[], cell = 0, value = 0): Generator<boolean> {
  const width = input.colors.length;
  const i = Math.floor(cell / width), c = cell % width;
  if (i === input.players.length) { yield true; return; }
  const denomination = input.colors[c]!.denominationCents;
  const max = Math.min(remaining[c]!, Math.floor((input.players[i]!.targetCents - value) / denomination));
  for (let count = max; count >= 0; count--) {
    yield false;
    const updated = value + count * denomination;
    if (c === width - 1 && updated === 0) continue;
    remaining[c]! -= count;
    matrix[i]![c] = count;
    yield* search(input, matrix, remaining, cell + 1, c === width - 1 ? 0 : updated);
    remaining[c]! += count;
  }
}

function seed(input: SolverInput) {
  const stock = input.colors.map(color => color.availableCount);
  const order = input.players.map((row, i) => ({ i, target: row.targetCents })).sort((a, b) => a.target - b.target);
  const matrix = input.players.map(() => input.colors.map(() => 0));
  const left = input.players.map(row => row.targetCents);
  // Reserve one fitting chip for each player, then use an even share of each remaining color.
  for (const { i, target } of order) {
    const c = input.colors.findIndex((color, index) => stock[index]! > 0 && color.denominationCents <= target);
    if (c < 0) return null;
    matrix[i]![c]!++; stock[c]!--; left[i]! -= input.colors[c]!.denominationCents;
  }
  for (let c = stock.length - 1; c >= 0; c--) {
    const denomination = input.colors[c]!.denominationCents;
    const share = Math.floor(stock[c]! / left.length);
    for (const { i } of order) {
      const count = Math.min(share, Math.floor(left[i]! / denomination));
      matrix[i]![c]! += count; stock[c]! -= count; left[i]! -= count * denomination;
    }
  }
  return evaluate(input, matrix);
}

export class SolverSearch {
  private readonly matrix: Matrix;
  private readonly cursor: Generator<boolean>;
  private best: Candidate | null = null;
  private complete = false;
  constructor(readonly input: SolverInput) {
    this.matrix = input.players.map(() => input.colors.map(() => 0));
    this.cursor = search(input, this.matrix, input.colors.map(row => row.availableCount));
  }

  async run(budget = this.input.budget, cancelled = () => false, progress?: (metrics: Metrics) => void) {
    const started = performance.now();
    const { input } = this;
    const cells = input.players.length * input.colors.length;
    const evaluationCharge = 128 + 32 * (cells + cells * input.players.length);
    let workUnits = 0, nodesVisited = 0, combinationsEvaluated = 0, comparisons = 0;
    let lastProgress = started;
    let reason: 'COMPLETE' | 'WORK_LIMIT' | 'TIME_LIMIT' | 'MEMORY_LIMIT' | 'CANCELLED' = 'COMPLETE';
    const controlledBytes = 8192 + cells * 256;
    const metrics = (): Metrics => ({ nodesVisited, nodesPruned: 0, dpStates: 0, combinationsEvaluated,
      objectiveEvaluations: combinationsEvaluated, comparisons, peakControlledBytes: reason === 'MEMORY_LIMIT' ? 0 : controlledBytes,
      checkpointBytes: 0, elapsedMs: Math.floor(performance.now() - started), workUnits });
    if (budget.maxMemoryBytes < controlledBytes) reason = 'MEMORY_LIMIT';
    else if (!this.best && budget.maxWorkUnits >= evaluationCharge) {
      this.best = seed(input);
      workUnits += evaluationCharge;
    }
    while (!this.complete && reason === 'COMPLETE') {
      if (cancelled()) { reason = 'CANCELLED'; break; }
      if (performance.now() - started >= budget.maxTimeMs) { reason = 'TIME_LIMIT'; break; }
      const deadline = performance.now() + 12;
      while (!this.complete && performance.now() < deadline) {
        if (workUnits + evaluationCharge + 16 > budget.maxWorkUnits) { reason = 'WORK_LIMIT'; break; }
        const next = this.cursor.next();
        this.complete = Boolean(next.done);
        if (this.complete) break;
        workUnits += 16;
        nodesVisited++;
        if (next.value) {
          workUnits += evaluationCharge;
          combinationsEvaluated++;
          const candidate = evaluate(input, this.matrix);
          if (candidate && this.best) comparisons++;
          if (candidate && (!this.best || better(candidate.order, this.best.order))) this.best = candidate;
        }
      }
      if (progress && performance.now() - lastProgress >= 200) {
        lastProgress = performance.now();
        progress(metrics());
      }
      if (reason === 'COMPLETE' && !this.complete) await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (cancelled()) reason = 'CANCELLED';
    const best = reason === 'CANCELLED' ? null : this.best;
    const complete = reason === 'COMPLETE' && this.complete;
    const finalMetrics = metrics();
    const status = reason === 'CANCELLED' ? 'CANCELLED' : best ?
      best.full ? complete ? 'EXACT_OPTIMAL' : 'EXACT_FEASIBLE' : complete ? 'PARTIAL_OPTIMAL' : 'PARTIAL_FEASIBLE' :
      complete ? 'INFEASIBLE_PROVEN' : 'TIMEOUT_UNKNOWN';
    const provenObjectives = !complete || !best ? [] : input.mode === 'START' ?
      ['P1', 'P2', 'P3', 'P4_MAX', 'P4_SUM', 'P5', 'P6', 'P7'] : ['VALUE', 'CHIP_COUNT', 'SMALL_USAGE', 'STOCK_SHORTAGE', 'TIE_BREAK'];
    return { status, allocation: best?.allocation ?? null, objectiveVector: best?.objectiveVector ?? null,
      allocatedValues: best?.allocation.map(row => ({ playerId: row.playerId, valueCents: row.allocatedCents })) ?? null,
      unallocatedValues: best?.allocation.map(row => ({ playerId: row.playerId, valueCents: row.unallocatedCents })) ?? null,
      remainingStock: best?.remaining.map((count, c) => ({ count, colorId: input.colors[c]!.colorId })) ?? null,
      proof: { proofType: complete ? 'EXHAUSTIVE' : 'NONE', searchComplete: complete, nodesVisited, nodesPruned: 0,
        exactFeasibility: best?.full ? 'FEASIBLE' : complete ? 'INFEASIBLE_PROVEN' : 'UNKNOWN',
        provenObjectives, truncated: false, terminationReason: reason },
      warnings: [...(best && !best.full ? ['PARTIAL_ALLOCATION'] : []), ...(best && !complete ? ['OPTIMALITY_NOT_PROVEN'] : []),
        ...(!best?.full && !complete ? ['EXACT_FEASIBILITY_UNKNOWN'] : []),
        ...(best?.remaining.some((count, c) => count < input.colors[c]!.reserveThresholdCount) ? ['STOCK_BELOW_THRESHOLD'] : [])],
      elapsedMs: finalMetrics.elapsedMs, workUnits, terminationReason: reason, metrics: finalMetrics,
      requestId: input.requestId, inputHash: input.inputHash, solverVersion: input.solverVersion,
      contractVersion: input.contractVersion, workUnitVersion: input.workUnitVersion, resumeToken: null };
  }
}
