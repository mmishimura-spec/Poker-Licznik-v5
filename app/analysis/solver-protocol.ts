import { z } from 'zod';
import { contractSchemas } from '../contracts';

const { U, H, N, SolverBudget, SolverInputV1 } = contractSchemas;
const envelope = { protocolVersion: z.literal(1), requestId: U, attemptId: U };
export const requestSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...envelope, type: z.literal('SOLVE'), input: SolverInputV1 }),
  z.strictObject({ ...envelope, type: z.literal('CANCEL') }),
  z.strictObject({ ...envelope, type: z.literal('RESUME'), inputHash: H, resumeToken: U, budget: SolverBudget }),
]);

const rational = z.strictObject({ numerator: z.string().regex(/^(0|[1-9][0-9]*)$/),
  denominator: z.string().regex(/^[1-9][0-9]*$/) });
const objectives = z.union([
  z.strictObject({ exactFulfillment: z.union([z.literal(0), z.literal(1)]), minimumFulfillmentRatio: rational,
    totalAllocatedCents: N, maximumPairDistance: rational, totalPairDistance: rational, profileDeviation: rational,
    incrementalStockShortage: rational, tieBreakVector: z.array(N).max(144) }),
  z.strictObject({ allocatedCents: N, chipCount: N, smallDenominationUsageVector: z.array(N).max(12),
    incrementalStockShortage: rational, tieBreakVector: z.array(N).max(12) }),
]);
const reason = z.enum(['COMPLETE', 'BOUND_PROVEN', 'CONTRADICTION', 'TIME_LIMIT', 'WORK_LIMIT', 'MEMORY_LIMIT', 'CANCELLED',
  'INVALID_INPUT', 'STALE_RESULT', 'ERROR']);
export const metricsSchema = z.strictObject({ nodesVisited: N, nodesPruned: N, dpStates: N, combinationsEvaluated: N,
  objectiveEvaluations: N, comparisons: N, peakControlledBytes: N, checkpointBytes: N, elapsedMs: N, workUnits: N });
const count = z.strictObject({ colorId: U, count: N });
const value = z.strictObject({ playerId: U, valueCents: N });
const row = z.strictObject({ playerId: U, allocatedCents: N, unallocatedCents: N, chips: z.array(count).max(12) });
export const resultSchema = z.strictObject({
  requestId: U, attemptId: U, inputHash: H, solverVersion: z.string().max(128), contractVersion: z.literal(1),
  workUnitVersion: z.literal(1), resumeToken: U.nullable(),
  status: z.enum(['EXACT_OPTIMAL', 'EXACT_FEASIBLE', 'PARTIAL_OPTIMAL', 'PARTIAL_FEASIBLE', 'INFEASIBLE_PROVEN',
    'TIMEOUT_UNKNOWN', 'CANCELLED', 'INVALID_INPUT', 'STALE_RESULT', 'ERROR']),
  allocation: z.array(row).max(12).nullable(), objectiveVector: objectives.nullable(),
  allocatedValues: z.array(value).max(12).nullable(), unallocatedValues: z.array(value).max(12).nullable(),
  remainingStock: z.array(count).max(12).nullable(),
  proof: z.strictObject({ proofType: z.enum(['NONE', 'EXHAUSTIVE', 'BOUND', 'CONTRADICTION']),
    searchComplete: z.boolean(), exactFeasibility: z.enum(['FEASIBLE', 'INFEASIBLE_PROVEN', 'UNKNOWN']),
    provenObjectives: z.array(z.enum(['P1', 'P2', 'P3', 'P4_MAX', 'P4_SUM', 'P5', 'P6', 'P7',
      'VALUE', 'CHIP_COUNT', 'SMALL_USAGE', 'STOCK_SHORTAGE', 'TIE_BREAK'])).max(8),
    nodesVisited: N, nodesPruned: N, truncated: z.boolean(), terminationReason: reason }),
  warnings: z.array(z.enum(['PARTIAL_ALLOCATION', 'OPTIMALITY_NOT_PROVEN', 'EXACT_FEASIBILITY_UNKNOWN',
    'SEARCH_TRUNCATED', 'STOCK_BELOW_THRESHOLD'])).max(5), elapsedMs: N, workUnits: N, terminationReason: reason, metrics: metricsSchema,
});
