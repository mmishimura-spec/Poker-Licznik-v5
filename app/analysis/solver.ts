import { contractSchemas } from '../contracts';
import { hashDomain } from '../game/context';
import { WorkLimit, WorkMeter } from './work-meter';
import type { Ratio } from './rational';
import type { metricsSchema } from './solver-protocol';
import type { z } from 'zod';

type Metrics = z.infer<typeof metricsSchema>;

export type SolverInput = ReturnType<typeof contractSchemas.SolverInputV1.parse>;
type Matrix = number[][];
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;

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

function meteredCanonical(value: unknown, meter: WorkMeter): string {
  meter.pay();
  if (Array.isArray(value)) return '[' + value.map(item => meteredCanonical(item, meter)).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>, keys = Object.keys(record);
    for (let i = 1; i < keys.length; i++) {
      for (let j = i; j > 0; j--) {
        meter.pay(3);
        if (keys[j - 1]! <= keys[j]!) break;
        meter.pay(2);
        [keys[j - 1], keys[j]] = [keys[j]!, keys[j - 1]!];
      }
    }
    return '{' + keys.map(key => {
      meter.pay(2);
      return JSON.stringify(key) + ':' + meteredCanonical(record[key], meter);
    }).join(',') + '}';
  }
  return JSON.stringify(value);
}

async function prepare(input: SolverInput, meter: WorkMeter) {
  const { requestId, inputHash, budget, ...business } = input;
  void requestId; void budget;
  const canonical = 'PL5:SOLVER_INPUT:1\n' + meteredCanonical(business, meter);
  const buffer = new TextEncoder().encode(canonical);
  meter.pay(buffer.length); // UTF-8 output.
  meter.pay(buffer.length); // Web Crypto SHA-256 input.
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
  meter.pay(hash.length * 2);
  if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== inputHash) {
    throw new RangeError('Solver input hash differs');
  }
}

function groups(size: number) {
  if (size === 1) return [1];
  if (size === 2) return [0, 2];
  return Array.from({ length: 3 }, (_, i) => Array<number>(Math.floor(size / 3) + Number(i < size % 3)).fill(i)).flat();
}

type Fraction = readonly [bigint, bigint];
const exactZero: Fraction = [0n, 1n];
function arithmetic(meter?: WorkMeter) {
  const operation = (a: bigint, b: bigint, op: Parameters<WorkMeter['binary']>[2]) => {
    if (meter) return meter.binary(a, b, op);
    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '%': return a % b;
      case '/': return a / b;
      case '<': return a < b ? -1n : a === b ? 0n : 1n;
    }
  };
  const mul = (a: bigint, b: bigint) => operation(a, b, '*');
  const frac = (n: bigint, d = 1n): Fraction => {
    let a = n < 0n ? operation(0n, n, '-') : n, b = d;
    while (b) [a, b] = [b, operation(a, b, '%')];
    return [operation(n, a, '/'), operation(d, a, '/')];
  };
  const sum = (a: Fraction, b: Fraction) =>
    frac(operation(mul(a[0], b[1]), mul(b[0], a[1]), '+'), mul(a[1], b[1]));
  const compare = (a: Fraction, b: Fraction) => Number(operation(mul(a[0], b[1]), mul(b[0], a[1]), '<'));
  const encode = (a: Fraction): Ratio => ({ numerator: meter ? meter.text(a[0]) : String(a[0]),
    denominator: meter ? meter.text(a[1]) : String(a[1]) });
  return { operation, mul, frac, sum, compare, encode };
}

export function evaluate(input: SolverInput, matrix: Matrix, meter?: WorkMeter) {
  const { frac, sum, compare, encode, operation, mul } = arithmetic(meter);
  const tick = (cost = 1) => meter?.pay(cost);
  const abs = (value: bigint) => value < 0n ? operation(0n, value, '-') : value;
  const { players, colors } = input;
  if (matrix.length !== players.length || matrix.some(row => row.length !== colors.length ||
    row.some(count => !Number.isSafeInteger(count) || count < 0 || count > 100000))) return null;
  const values = matrix.map(row => row.reduce((total, count, c) => (tick(5), total + count * colors[c]!.denominationCents), 0));
  const remaining = colors.map((color, c) => color.availableCount - matrix.reduce((total, row) => (tick(3), total + row[c]!), 0));
  if (values.some((value, i) => value <= 0 || value > players[i]!.targetCents) || remaining.some(count => count < 0)) return null;
  const rotation = (input.gameNumber - 1) % players.length;
  tick(2 + players.length * (2 + 2 * colors.length));
  const tie = matrix.slice(rotation).concat(matrix.slice(0, rotation)).flat();
  const shortage = colors.reduce((current, color, c) => {
    tick(10);
    const threshold = color.reserveThresholdCount;
    return sum(current, frac(BigInt(Math.max(0, threshold - remaining[c]!) -
      Math.max(0, threshold - color.availableCount)), BigInt(Math.max(1, threshold))));
  }, exactZero);
  tick(players.length * (4 + 3 * colors.length));
  const allocation = players.map(({ playerId, targetCents }, i) => ({
    playerId, allocatedCents: values[i]!, unallocatedCents: targetCents - values[i]!,
    chips: colors.map(({ colorId }, c) => ({ colorId, count: matrix[i]![c]! })),
  }));
  const full = allocation.every(row => row.unallocatedCents === 0);
  if (input.mode === 'REBUY') {
    const counts = [...matrix[0]!], chipCount = counts.reduce((total, count) => (tick(2), total + count), 0);
    tick(counts.length * 2);
    return { full, allocation, remaining, order: [frac(-BigInt(values[0]!)), frac(BigInt(chipCount)),
      ...counts.map(count => frac(BigInt(count))), shortage, ...tie.map(count => frac(-BigInt(count)))],
    objectiveVector: { allocatedCents: values[0]!, chipCount, smallDenominationUsageVector: counts,
      incrementalStockShortage: encode(shortage), tieBreakVector: tie } };
  }
  const minimum = values.map((value, i) => frac(BigInt(value), BigInt(players[i]!.targetCents)))
    .reduce((a, b) => compare(a, b) <= 0 ? a : b);
  let maximum = exactZero, distance = exactZero;
  for (let i = 0; i < players.length; i++) {
    for (let j = 0; j < i; j++) {
      tick(4);
      const a = BigInt(values[i]!), b = BigInt(values[j]!);
      const pair = a === b ? frac(BigInt(matrix[i]!.reduce((acc, count, c) => (tick(5), acc + Math.abs(count - matrix[j]![c]!)), 0)),
        BigInt(2 * Math.floor(Math.max(players[i]!.targetCents, players[j]!.targetCents) / colors[0]!.denominationCents))) :
        frac(colors.reduce((acc, color, c) => (tick(4), operation(acc, mul(BigInt(color.denominationCents),
          abs(operation(mul(BigInt(matrix[i]![c]!), b), mul(BigInt(matrix[j]![c]!), a), '-'))), '+')), 0n), mul(2n, mul(a, b)));
      if (compare(pair, maximum) > 0) maximum = pair;
      distance = sum(distance, pair);
    }
  }
  const membership = groups(colors.length), active = [...new Set(membership)];
  const weights = [input.profile.smallPercent, input.profile.mediumPercent, input.profile.largePercent]
    .map(percent => {
      const [whole, fraction = ''] = String(percent).split('.');
      tick(whole!.length + fraction.length + 4);
      return BigInt(whole + fraction.padEnd(4, '0'));
    });
  const weightSum = active.reduce((total, group) => operation(total, weights[group]!, '+'), 0n);
  let deviation = exactZero;
  for (let i = 0; i < players.length; i++) {
    for (const group of active) {
      const weight = weightSum ? weights[group]! : 1n;
      const scale = weightSum || BigInt(active.length);
      const subtotal = colors.reduce((total, color, c) => total +
        (tick(5), membership[c] === group ? matrix[i]![c]! * color.denominationCents : 0), 0);
      deviation = sum(deviation, frac(abs(operation(mul(BigInt(subtotal), scale), mul(BigInt(values[i]!), weight), '-')), mul(BigInt(values[i]!), scale)));
    }
  }
  const total = values.reduce((a, b) => a + b, 0);
  return { full, allocation, remaining, order: [frac(full ? -1n : 0n), frac(operation(0n, minimum[0], '-'), minimum[1]),
    frac(-BigInt(total)), maximum, distance, deviation, shortage, ...tie.map(count => frac(-BigInt(count)))],
  objectiveVector: { exactFulfillment: Number(full), minimumFulfillmentRatio: encode(minimum), totalAllocatedCents: total,
    maximumPairDistance: encode(maximum), totalPairDistance: encode(distance), profileDeviation: encode(deviation),
    incrementalStockShortage: encode(shortage), tieBreakVector: tie } };
}

function better(a: Fraction[], b: Fraction[], meter: WorkMeter) {
  const { compare } = arithmetic(meter);
  for (const [i, value] of a.entries()) {
    meter.pay(3);
    const comparison = compare(value, b[i]!);
    if (comparison) return comparison < 0;
  }
  return false;
}
type Candidate = NonNullable<ReturnType<typeof evaluate>>;

interface Frame {
  nextChoice: number;
  selected: number;
  prefixValue: number;
}
interface Frontier {
  matrix: Matrix;
  remaining: number[];
  frames: Frame[];
}

function descend(input: SolverInput, frontier: Frontier, prefixValue: number, meter: WorkMeter) {
  const depth = frontier.frames.length, width = input.colors.length;
  meter.pay(4); // node, quotient, remainder and terminal comparison
  const i = Math.floor(depth / width), c = depth % width;
  let nextChoice = -1;
  if (i < input.players.length) {
    meter.pay(7);
    nextChoice = Math.min(frontier.remaining[c]!, Math.floor(
      (input.players[i]!.targetCents - prefixValue) / input.colors[c]!.denominationCents));
  }
  meter.pay(3);
  frontier.frames.push({ nextChoice, selected: 0, prefixValue });
}

function unwind(frontier: Frontier, width: number, meter: WorkMeter) {
  const depth = frontier.frames.length - 2;
  meter.pay(depth >= 0 ? 10 : 2);
  if (depth >= 0) {
    const parent = frontier.frames[depth]!;
    frontier.remaining[depth % width]! += parent.selected;
    parent.selected = 0;
  }
  frontier.frames.pop();
}

function seed(input: SolverInput, meter: WorkMeter) {
  meter.pay(4 * input.colors.length + 7 * input.players.length + 2 * input.colors.length * input.players.length);
  const stock = input.colors.map(color => color.availableCount);
  const order = input.players.map((row, i) => ({ i, target: row.targetCents }));
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0; j--) {
      meter.pay(3);
      if (order[j - 1]!.target <= order[j]!.target) break;
      meter.pay(2);
      [order[j - 1], order[j]] = [order[j]!, order[j - 1]!];
    }
  }
  const matrix = input.players.map(() => input.colors.map(() => 0));
  const left = input.players.map(row => row.targetCents);
  // Reserve one fitting chip for each player, then use an even share of each remaining color.
  for (const { i, target } of order) {
    const c = input.colors.findIndex((color, index) => (meter.pay(4), stock[index]! > 0 && color.denominationCents <= target));
    if (c < 0) return null;
    meter.pay(11);
    matrix[i]![c]!++; stock[c]!--; left[i]! -= input.colors[c]!.denominationCents;
  }
  for (let c = stock.length - 1; c >= 0; c--) {
    const denomination = input.colors[c]!.denominationCents;
    meter.pay(5);
    const share = Math.floor(stock[c]! / left.length);
    for (const { i } of order) {
      meter.pay(15);
      const count = Math.min(share, Math.floor(left[i]! / denomination));
      matrix[i]![c]! += count; stock[c]! -= count; left[i]! -= count * denomination;
    }
  }
  return evaluate(input, matrix, meter);
}

export class SolverSearch {
  private frontier: Frontier | undefined;
  private best: Candidate | null = null;
  private complete = false;
  private seeded = false;

  constructor(readonly input: SolverInput) {}

  checkFrontier() {
    const { input, frontier } = this;
    if (!frontier) return;
    const width = input.colors.length;
    const stock = input.colors.map(color => color.availableCount);
    if (!frontier.frames.length || frontier.frames.length > input.players.length * width + 1) {
      throw new RangeError('Checkpoint depth is invalid');
    }
    let value = 0;
    for (const [depth, frame] of frontier.frames.entries()) {
      if (frame.prefixValue !== value || !Number.isSafeInteger(frame.nextChoice) || frame.nextChoice < -1 ||
        !Number.isSafeInteger(frame.selected) || frame.selected < 0) throw new RangeError('Invalid checkpoint frame');
      const i = Math.floor(depth / width), c = depth % width;
      if (i === input.players.length) {
        if (frame.nextChoice !== -1 || frame.selected !== 0) throw new RangeError('Invalid checkpoint leaf');
        continue;
      }
      const denomination = input.colors[c]!.denominationCents;
      const max = Math.min(stock[c]!, Math.floor((input.players[i]!.targetCents - value) / denomination));
      if (frame.nextChoice > max || frame.selected > max) throw new RangeError('Checkpoint choice exceeds stock or target');
      if (depth < frontier.frames.length - 1) {
        if (frontier.matrix[i]![c] !== frame.selected) throw new RangeError('Checkpoint choice differs from matrix');
        stock[c]! -= frame.selected;
        value += frame.selected * denomination;
        if (c === width - 1) value = 0;
      } else if (frame.selected !== 0) throw new RangeError('Checkpoint has no child for selected choice');
    }
    if (stock.some((remaining, c) => remaining !== frontier.remaining[c])) throw new RangeError('Invalid checkpoint stock');
    if (this.best && !evaluate(input, this.best.allocation.map(row => row.chips.map(chip => chip.count)))) {
      throw new RangeError('Invalid checkpoint incumbent');
    }
  }

  async run(budget = this.input.budget, cancelled = () => false, progress?: (metrics: Metrics) => void) {
    const started = performance.now();
    const { input } = this;
    const cells = input.players.length * input.colors.length;
    const meter = new WorkMeter(budget.maxWorkUnits);
    let nodesVisited = 0, nodesPruned = 0, combinationsEvaluated = 0, comparisons = 0;
    let lastProgress = started;
    let reason: 'COMPLETE' | 'WORK_LIMIT' | 'TIME_LIMIT' | 'MEMORY_LIMIT' | 'CANCELLED' = 'COMPLETE';
    // Reserve fixed capacity before constructing the search or keeping an incumbent.
    // Includes both matrices, stack frames, two candidates, scratch and bounded serialization.
    const controlledBytes = 2 * 65536 + cells * 256 + input.players.length * 4096;
    const metrics = (): Metrics => ({ nodesVisited, nodesPruned, dpStates: 0, combinationsEvaluated,
      objectiveEvaluations: combinationsEvaluated, comparisons, peakControlledBytes: reason === 'MEMORY_LIMIT' ? 0 : controlledBytes,
      checkpointBytes: 0, elapsedMs: Math.floor(performance.now() - started), workUnits: meter.used });
    if (budget.maxMemoryBytes < controlledBytes) reason = 'MEMORY_LIMIT';
    try {
      if (reason === 'COMPLETE' && !this.frontier) {
        await prepare(input, meter);
        meter.pay(cells + input.players.length + input.colors.length * 2);
        const frontier: Frontier = { matrix: input.players.map(() => input.colors.map(() => 0)),
          remaining: input.colors.map(row => row.availableCount), frames: [] };
        descend(input, frontier, 0, meter);
        nodesVisited++;
        this.frontier = frontier;
      }
      while (!this.complete && reason === 'COMPLETE') {
        if (cancelled()) { reason = 'CANCELLED'; break; }
        if (performance.now() - started >= budget.maxTimeMs) { reason = 'TIME_LIMIT'; break; }
        if (!this.seeded) {
          this.best = seed(input, meter);
          this.seeded = true;
        }
        const frontier = this.frontier!, width = input.colors.length;
        const deadline = Math.min(started + budget.maxTimeMs, performance.now() + 12);
        while (!this.complete && performance.now() < deadline) {
          meter.pay(5);
          const depth = frontier.frames.length - 1, frame = frontier.frames[depth]!;
          const i = Math.floor(depth / width), c = depth % width;
          if (i === input.players.length) {
            const candidate = evaluate(input, frontier.matrix, meter);
            const improved = candidate && (!this.best || better(candidate.order, this.best.order, meter));
            unwind(frontier, width, meter);
            if (candidate && this.best) comparisons++;
            if (improved) this.best = candidate;
            combinationsEvaluated++;
          } else if (frame.nextChoice < 0) {
            unwind(frontier, width, meter);
            this.complete = frontier.frames.length === 0;
          } else {
            meter.pay(8);
            const count = frame.nextChoice, after = frame.prefixValue + count * input.colors[c]!.denominationCents;
            if (c === width - 1 && after === 0) { frame.nextChoice--; nodesPruned++; continue; }
            // Reserve enough work to roll back no partial state: calculate the child against a
            // temporary stock value, and publish the selected choice only after the child exists.
            meter.pay(10);
            frontier.remaining[c]! -= count;
            try {
              descend(input, frontier, c === width - 1 ? 0 : after, meter);
            } catch (error) {
              frontier.remaining[c]! += count;
              throw error;
            }
            nodesVisited++;
            frame.nextChoice--;
            frame.selected = count;
            frontier.matrix[i]![c] = count;
          }
        }
        if (progress && performance.now() - lastProgress >= 200) {
          lastProgress = performance.now();
          progress(metrics());
        }
        if (!this.complete) await new Promise(resolve => setTimeout(resolve, 0));
      }
    } catch (error) {
      if (!(error instanceof WorkLimit)) throw error;
      reason = 'WORK_LIMIT';
    }
    if (cancelled()) reason = 'CANCELLED';
    const best = reason === 'CANCELLED' || reason === 'MEMORY_LIMIT' ? null : this.best;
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
      proof: { proofType: complete ? 'EXHAUSTIVE' : 'NONE', searchComplete: complete, nodesVisited, nodesPruned,
        exactFeasibility: best?.full ? 'FEASIBLE' : complete ? 'INFEASIBLE_PROVEN' : 'UNKNOWN',
        provenObjectives, truncated: false, terminationReason: reason },
      warnings: [...(best && !best.full ? ['PARTIAL_ALLOCATION'] : []), ...(best && !complete ? ['OPTIMALITY_NOT_PROVEN'] : []),
        ...(best && !best.full && !complete ? ['EXACT_FEASIBILITY_UNKNOWN'] : []),
        ...(best?.remaining.some((count, c) => count < input.colors[c]!.reserveThresholdCount) ? ['STOCK_BELOW_THRESHOLD'] : [])],
      elapsedMs: finalMetrics.elapsedMs, workUnits: meter.used, terminationReason: reason, metrics: finalMetrics,
      requestId: input.requestId, inputHash: input.inputHash, solverVersion: input.solverVersion,
      contractVersion: input.contractVersion, workUnitVersion: input.workUnitVersion, resumeToken: null };
  }
}
