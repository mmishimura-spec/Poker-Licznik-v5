import canonicalize from 'canonicalize';
import { contractSchemas } from '../contracts';
import { validateAllocation } from '../game/allocation';
import { hashDomain } from '../game/context';
import { checkedInput, evaluate } from './solver';
import type { SolverInput } from './solver';
import { metricsSchema, resultSchema } from './solver-protocol';
import type { z } from 'zod';

export type SolverResult = z.infer<typeof resultSchema>;
type Accepted = ReturnType<typeof contractSchemas.AcceptedAllocationV1.parse>;
const liveResults = new WeakMap<SolverResult, () => boolean>();

export async function verifyResult(input: SolverInput, raw: unknown) {
  input = await checkedInput(input);
  const result = resultSchema.parse(raw);
  if (result.requestId !== input.requestId || result.inputHash !== input.inputHash || result.solverVersion !== input.solverVersion ||
    result.contractVersion !== input.contractVersion || result.workUnitVersion !== input.workUnitVersion) throw new Error('Stale solver result');
  if (new TextEncoder().encode(JSON.stringify(result)).byteLength > 65536 ||
    !Number.isSafeInteger(result.workUnits) || result.workUnits < 0 || result.workUnits > input.budget.maxWorkUnits ||
    result.workUnits !== result.metrics.workUnits || result.elapsedMs !== result.metrics.elapsedMs ||
    result.proof.nodesVisited !== result.metrics.nodesVisited || result.proof.nodesPruned !== result.metrics.nodesPruned ||
    result.proof.terminationReason !== result.terminationReason ||
    result.metrics.peakControlledBytes > input.budget.maxMemoryBytes ||
    result.metrics.checkpointBytes > Math.min(8388608, result.metrics.peakControlledBytes)) throw new Error('Invalid solver metrics');
  const complete = result.proof.searchComplete;
  if ((result.resumeToken !== null) !== (result.metrics.checkpointBytes > 0) ||
    result.resumeToken && (complete || !['TIME_LIMIT', 'WORK_LIMIT'].includes(result.terminationReason)) ||
    !complete && result.proof.proofType !== 'NONE' ||
    new Set(result.warnings).size !== result.warnings.length) throw new Error('Invalid solver checkpoint or proof');
  if (complete !== (result.proof.proofType === 'EXHAUSTIVE' && result.terminationReason === 'COMPLETE') ||
    (complete && result.proof.truncated)) throw new Error('Invalid solver proof');
  if (!result.allocation) {
    if (!['INFEASIBLE_PROVEN', 'TIMEOUT_UNKNOWN', 'CANCELLED'].includes(result.status) ||
      (result.status === 'INFEASIBLE_PROVEN') !== complete || result.objectiveVector || result.remainingStock ||
      result.allocatedValues || result.unallocatedValues || result.proof.provenObjectives.length ||
      result.proof.exactFeasibility !== (complete ? 'INFEASIBLE_PROVEN' : 'UNKNOWN') || result.warnings.length ||
      result.status === 'CANCELLED' && result.terminationReason !== 'CANCELLED' ||
      result.status === 'TIMEOUT_UNKNOWN' && !['TIME_LIMIT', 'WORK_LIMIT', 'MEMORY_LIMIT'].includes(result.terminationReason)) throw new Error('Invalid solver result status');
    return;
  }
  const matrix = result.allocation.map(row => row.chips.map(chip => chip.count));
  const checked = evaluate(input, matrix);
  const agrees = (a: unknown, b: unknown) => canonicalize(a) === canonicalize(b);
  if (!checked || !agrees(checked.allocation, result.allocation) || !agrees(checked.objectiveVector, result.objectiveVector) ||
    !agrees(checked.remaining.map((count, i) => ({ count, colorId: input.colors[i]!.colorId })), result.remainingStock) ||
    !agrees(checked.allocation.map(row => ({ playerId: row.playerId, valueCents: row.allocatedCents })), result.allocatedValues) ||
    !agrees(checked.allocation.map(row => ({ playerId: row.playerId, valueCents: row.unallocatedCents })), result.unallocatedValues) ||
    result.status !== (checked.full ? 'EXACT_' : 'PARTIAL_') + (complete ? 'OPTIMAL' : 'FEASIBLE') ||
    result.proof.exactFeasibility !== (checked.full ? 'FEASIBLE' : complete ? 'INFEASIBLE_PROVEN' : 'UNKNOWN')) {
    throw new Error('Solver candidate does not match the independently evaluated allocation');
  }
  const warnings = [...(!checked.full ? ['PARTIAL_ALLOCATION'] : []), ...(!complete ? ['OPTIMALITY_NOT_PROVEN'] : []),
    ...(!checked.full && !complete ? ['EXACT_FEASIBILITY_UNKNOWN'] : []),
    ...(result.proof.truncated ? ['SEARCH_TRUNCATED'] : []),
    ...(checked.remaining.some((value, i) => value < input.colors[i]!.reserveThresholdCount) ? ['STOCK_BELOW_THRESHOLD'] : [])];
  if (!agrees([...warnings].sort(), [...result.warnings].sort()) || !complete &&
    !['TIME_LIMIT', 'WORK_LIMIT'].includes(result.terminationReason)) throw new Error('Invalid solver warnings or termination');
  const expected = complete ? input.mode === 'START' ?
    ['P1', 'P2', 'P3', 'P4_MAX', 'P4_SUM', 'P5', 'P6', 'P7'] : ['VALUE', 'CHIP_COUNT', 'SMALL_USAGE', 'STOCK_SHORTAGE', 'TIE_BREAK'] : [];
  if (!agrees(expected, result.proof.provenObjectives)) throw new Error('Invalid sequence of proved objectives');
}

export async function acceptSolver(input: SolverInput, result: SolverResult, partialReason: string | null,
  currentInput: () => Promise<SolverInput>): Promise<Accepted> {
  const live = liveResults.get(result);
  if (!live?.()) throw new Error('Solver attempt is no longer active');
  const current = await checkedInput(await currentInput());
  if (current.inputHash !== input.inputHash) throw new Error('Stale solver input');
  await verifyResult(input, result);
  const status = contractSchemas.AcceptedAllocationV1.parse;
  if (!result.allocation) throw new Error('Solver did not produce an allocation');
  const accepted = status({ allocationId: crypto.randomUUID(), source: 'SOLVER', inputHash: input.inputHash,
    planHash: await hashDomain('ALLOCATION_PLAN', { inputHash: input.inputHash, allocation: result.allocation }),
    solverVersion: input.solverVersion, solverStatus: result.status, allocation: result.allocation,
    partialAccepted: result.status.startsWith('PARTIAL_'), partialAcceptanceReason: partialReason, acceptedAt: new Date().toISOString() });
  await validateAllocation(current, accepted);
  if (!live()) throw new Error('Solver attempt is no longer active');
  return accepted;
}

export class SolverController {
  private worker: Worker | null = null;
  private active = false;
  private hash: string | null = null;
  private attempts = 0;
  private result: SolverResult | null = null;
  private abort: (() => void) | null = null;
  private checkpoint: { requestId: string; token: string } | null = null;

  async solve(raw: SolverInput, resume = false, onProgress?: (metrics: z.infer<typeof metricsSchema>) => void): Promise<SolverResult> {
    if (this.active) throw new Error('Solver is already running');
    this.active = true;
    this.result = null;
    try {
      const input = await checkedInput(raw);
      if (this.hash !== input.inputHash) {
        this.hash = input.inputHash;
        this.attempts = 0;
        this.checkpoint = null;
      }
      const checkpoint = this.checkpoint;
      if (resume && checkpoint?.requestId !== input.requestId) throw new Error('Checkpoint is unavailable');
      if (this.attempts >= 3) throw new Error('Solver attempt limit reached');
      this.attempts++;
      this.checkpoint = null;
      const worker = this.worker ??= new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
      const attemptId = crypto.randomUUID();
      const envelope = { protocolVersion: 1, requestId: input.requestId, attemptId };
      const result = await new Promise<SolverResult>((resolve, reject) => {
        const finish = (error: Error | null, result?: SolverResult) => {
          clearTimeout(timeout);
          this.abort = null;
          worker.onmessage = null;
          worker.onerror = null;
          if (error) reject(error); else resolve(result!);
        };
        const timeout = setTimeout(() => {
          this.closeWorker();
          finish(new Error('Solver watchdog expired'));
        }, input.budget.maxTimeMs + 200);
        this.abort = () => {
          worker.postMessage({ ...envelope, type: 'CANCEL' });
          this.closeWorker();
          finish(new DOMException('Solver cancelled', 'AbortError'));
        };
        worker.onerror = () => { this.closeWorker(); finish(new Error('Solver worker failed')); };
        worker.onmessage = ({ data }) => {
          if (data?.protocolVersion !== 1 || data.attemptId !== attemptId || data.requestId !== input.requestId) return;
          if (data.type === 'RESULT' && data.result?.attemptId === attemptId) {
            const parsed = resultSchema.safeParse(data.result);
            if (parsed.success) finish(null, parsed.data);
            else finish(new Error('Invalid solver result contract'));
          }
          else if (data.type === 'PROGRESS' && onProgress) {
            const progress = metricsSchema.safeParse(data.metrics);
            if (progress.success) onProgress(progress.data);
          }
          else if (data.type === 'ERROR' || data.type === 'CANCELLED') finish(new Error(String(data.code ?? data.type)));
        };
        worker.postMessage(resume ? { ...envelope, type: 'RESUME', inputHash: input.inputHash,
          resumeToken: checkpoint!.token, budget: input.budget } : { ...envelope, type: 'SOLVE', input });
      });
      await verifyResult(input, result);
      this.result = result;
      liveResults.set(result, () => this.result === result);
      if (result.resumeToken) this.checkpoint = { token: result.resumeToken, requestId: input.requestId };
      return result;
    } finally { this.active = false; }
  }

  private closeWorker() { this.worker?.terminate(); this.worker = null; this.checkpoint = null; }
  cancel() { this.result = null; this.abort?.(); }
  close() { this.cancel(); this.closeWorker(); }
}
