import assert from 'node:assert/strict';
import test from 'node:test';
import { contractSchemas } from '../../app/contracts';
import { hashDomain } from '../../app/game/context';
import { checkedInput, SolverSearch } from '../../app/analysis/solver';
import { verifyResult } from '../../app/analysis/solver-client';
import { playerMetrics } from '../../app/analysis/statistics';
import type { ResultRow } from '../../app/analysis/statistics';
import { encodeCsv } from '../../app/analysis/reports';

const id = (n: number) => contractSchemas.U.parse('10000000-0000-4000-8000-' + String(n).padStart(12, '0'));
async function scenario(nominals: number[], stock: number[], goals: number[]) {
  const business = {
    contractVersion: 1, workUnitVersion: 1, solverVersion: '5.0.0', mode: goals.length === 1 ? 'REBUY' : 'START',
    databaseId: id(1), dataGenerationId: id(2), installationId: id(3), authorityEpoch: 1, businessRevision: 7,
    draftRevision: goals.length === 1 ? null : 8, gameNumber: 1, sessionId: id(4), chipSetVersionId: id(5),
    players: goals.map((targetCents, index) => ({ playerId: id(index + 10), targetCents })),
    colors: nominals.map((denominationCents, i) => ({ colorId: id(i + 20), denominationCents,
      availableCount: stock[i], workingStockCount: stock[i], reserveThresholdCount: 0 })),
    profile: { smallPercent: 20, mediumPercent: 50, largePercent: 30 },
  };
  return checkedInput({ ...business, requestId: id(6), inputHash: await hashDomain('SOLVER_INPUT', business),
    budget: { maxTimeMs: 5000, maxMemoryBytes: 67108864, maxWorkUnits: 2000000 } });
}

// F3 oracle enumerates each physical chip's possible destination. It shares no search code or bounds with the solver.
function attainable(nominals: number[], stock: number[], targets: number[]) {
  const chips = nominals.flatMap((denomination, i) => Array<number>(stock[i]!).fill(denomination));
  const outcomes = new Set<string>();
  const enumerate = (i: number, amounts: number[]) => {
    if (i === chips.length) { if (amounts.every(amount => amount > 0)) outcomes.add(amounts.join(':')); return; }
    enumerate(i + 1, amounts);
    for (const [j, amount] of amounts.entries()) {
      const updated = amount + chips[i]!;
      if (updated > targets[j]!) continue;
      const next = [...amounts]; next[j] = updated;
      enumerate(i + 1, next);
    }
  };
  enumerate(0, targets.map(() => 0));
  return outcomes;
}

test('F3 independent oracle, exact and partial allocations, and no positive allocation', async () => {
  for (const [denominations, stock, targets, expected] of [
    [[30, 40, 50], [1, 2, 1], [80, 50], 'EXACT_OPTIMAL'],
    [[100], [3], [300, 150], 'PARTIAL_OPTIMAL'],
    [[50], [1], [50, 50], 'INFEASIBLE_PROVEN'],
    [[5, 10, 20], [1, 1, 1], [17], 'PARTIAL_OPTIMAL'],
  ] as const) {
    const input = await scenario([...denominations], [...stock], [...targets]);
    const result = await new SolverSearch(input).run();
    const outputs = attainable([...denominations], [...stock], [...targets]);
    assert.equal(result.status, expected);
    if (!result.allocation) assert.equal(outputs.size, 0);
    else {
      const values = result.allocation.map(row => row.allocatedCents);
      assert.ok(outputs.has(values.join(':')));
      const score = (values: number[]) => Math.min(...values.map((value, i) => value / targets[i]!));
      assert.equal(score(values), Math.max(...[...outputs].map(output => score(output.split(':').map(Number)))));
    }
    if (targets[0] === 80) {
      assert.deepEqual(result.allocation?.map(row => row.chips.map(chip => chip.count)), [[0, 2, 0], [0, 0, 1]]);
      assert.deepEqual(result.objectiveVector, { exactFulfillment: 1, totalAllocatedCents: 130,
        minimumFulfillmentRatio: { numerator: '1', denominator: '1' },
        maximumPairDistance: { numerator: '1', denominator: '1' }, totalPairDistance: { numerator: '1', denominator: '1' },
        profileDeviation: { numerator: '12', denominator: '5' }, incrementalStockShortage: { numerator: '0', denominator: '1' },
        tieBreakVector: [0, 2, 0, 0, 0, 1] });
    }
    await verifyResult(input, { ...result, attemptId: id(100) });
    if (result.allocation) await assert.rejects(verifyResult(input, { ...result, attemptId: id(100), remainingStock: [] }));
  }
});

test('ST reference numbers, paired ROI and unknown results; CSV quoting and formula protection', () => {
  const investments = [10, 20, 10, 30, 10, 20, 10, 20];
  const profits = [15, -10, 20, -20, 5, 15, 0, 10];
  const rows: ResultRow[] = profits.map((profit, i) => ({ gameId: id(i + 1), revisionId: id(i + 10), playerId: id(20),
    gameDate: '2026-12-01', gameNumber: i + 1, historical: false, verified: true, corrected: false,
    opening: BigInt(investments[i]! * 100), rebuy: 0n, investment: BigInt(investments[i]! * 100),
    final: BigInt((investments[i]! + profit) * 100), redemption: 0n, profit: BigInt(profit * 100), rebuys: 0 }));
  const { kpi, trend } = playerMetrics(rows);
  assert.equal(kpi['KPI-09'], 3500n);
  assert.deepEqual(kpi['KPI-10'], { numerator: '350', denominator: '13' });
  assert.deepEqual(kpi['KPI-18'], { numerator: '750', denominator: '1' });
  assert.equal(kpi['KPI-25'], 2000n);
  assert.deepEqual(kpi['KPI-27'], { numerator: '200', denominator: '1' });
  assert.deepEqual(trend.map(point => point.cumulative), [1500n, 500n, 2500n, 500n, 1000n, 2500n, 2500n, 3500n]);
  const unknown = playerMetrics([...rows, { ...rows[0]!, historical: true, verified: false, investment: null, profit: null }]);
  assert.equal(unknown.kpi['KPI-21'], null);
  assert.deepEqual(unknown.kpi['KPI-10'], kpi['KPI-10']);
  assert.equal(encodeCsv(['Tekst', 'PLN'], [[' =1; "ą"', -100n]]), '\uFEFFTekst;PLN\r\n"\' =1; ""ą""";-1,00\r\n');
});

test('SV limits preserve search status and the incumbent across a new budget; AV rejects inconsistent replies', async () => {
  const input = await scenario([5, 10, 20], [1, 1, 1], [17]);
  const search = new SolverSearch(input);
  const initial = await search.run({ ...input.budget, maxWorkUnits: 1 });
  assert.equal(initial.terminationReason, 'WORK_LIMIT');
  assert.equal(initial.status, 'TIMEOUT_UNKNOWN');
  assert.equal(initial.proof.searchComplete, false);
  assert.ok(initial.workUnits <= 1);
  const memory = await search.run({ ...input.budget, maxMemoryBytes: 1 });
  assert.equal(memory.terminationReason, 'MEMORY_LIMIT');
  assert.equal(memory.metrics.peakControlledBytes, 0);
  const answer = { ...await search.run(), attemptId: id(100) };
  const paused = new SolverSearch(input);
  const pause = await paused.run({ ...input.budget, maxWorkUnits: Math.floor(answer.workUnits * 0.8) });
  assert.equal(pause.terminationReason, 'WORK_LIMIT');
  paused.checkFrontier();
  const resumed = await paused.run();
  assert.equal(resumed.status, answer.status);
  assert.deepEqual(resumed.objectiveVector, answer.objectiveVector);
  assert.ok(resumed.workUnits < answer.workUnits);
  assert.deepEqual(answer.objectiveVector && 'smallDenominationUsageVector' in answer.objectiveVector &&
    answer.objectiveVector.smallDenominationUsageVector, [1, 1, 0]);
  const changes = [
    { requestId: id(99) }, { inputHash: '0'.repeat(64) }, { status: 'EXACT_OPTIMAL' },
    { allocation: [{ ...answer.allocation![0]!, playerId: id(90) }] },
    { allocation: [{ ...answer.allocation![0]!, chips: [] }] },
    { allocation: [{ ...answer.allocation![0]!, chips: [answer.allocation![0]!.chips[0]!, ...answer.allocation![0]!.chips] }] },
    { allocation: [{ ...answer.allocation![0]!, chips: answer.allocation![0]!.chips.map(row => ({ ...row, count: -1 })) }] },
    { allocation: [{ ...answer.allocation![0]!, allocatedCents: 16 }] },
    { allocation: [{ ...answer.allocation![0]!, unallocatedCents: 0 }] },
    { objectiveVector: null }, { warnings: [] }, { proof: { ...answer.proof, truncated: true } },
    { metrics: { ...answer.metrics, checkpointBytes: 1 } },
  ];
  for (const change of changes) await assert.rejects(verifyResult(input, { ...answer, ...change }));
});

test('ST group average rebuys qualifies numerators and denominators on the same games', async () => {
  const { groupMetrics } = await import('../../app/analysis/statistics');
  const row: ResultRow = { gameId: id(1), revisionId: id(2), playerId: id(3), gameNumber: 1, gameDate: '2026-12-01',
    historical: true, verified: true, corrected: false, opening: 100n, rebuy: 200n, investment: 300n, final: 300n,
    redemption: null, profit: 0n, rebuys: 2 };
  const game = { gameId: row.gameId, gameNumber: row.gameNumber, gameDate: row.gameDate, historical: true, verified: true };
  const metrics = groupMetrics([{ ...game, rows: [row] }, { ...game, gameId: id(8), rows: [
    { ...row, rebuys: 6 }, { ...row, playerId: id(4), rebuys: null, rebuy: null },
  ] }]);
  assert.equal(metrics['GKPI-11'], 8);
  assert.deepEqual(metrics['GKPI-12'], { numerator: '2', denominator: '1' });
});

test('SV work meter refuses a multiword multiplication before starting it', async () => {
  const { WorkMeter, WorkLimit } = await import('../../app/analysis/work-meter');
  const a = 1n << 64n, b = 1n << 32n;
  const refused = new WorkMeter(10);
  assert.throws(() => refused.binary(a, b, '*'), WorkLimit);
  assert.equal(refused.used, 5);
  const exact = new WorkMeter(11);
  assert.equal(exact.binary(a, b, '*'), 1n << 96n);
  assert.equal(exact.used, 11);
});
