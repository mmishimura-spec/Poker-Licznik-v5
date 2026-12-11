import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import type {} from './game-harness';

const route = 'http://localhost:5173/tests/browser/harness.html';
test.beforeEach(async ({ page }) => {
  if (process.env.GAME_COVERAGE === '1') await page.coverage.startJSCoverage({ resetOnNavigation: false });
  await page.goto(route);
  await page.waitForFunction(() => Boolean(window.dev04));
});
test.afterEach(async ({ page }, testInfo) => {
  if (process.env.GAME_COVERAGE !== '1') return;
  const coverage = (await page.coverage.stopJSCoverage()).filter(({ url }) =>
    /\/app\/(game|finance|storage\/internal)\//.test(url));
  const output = testInfo.outputPath('game-v8.json');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(coverage));
});
const date = '2026-12-04';

// UX-23 R2: no routine count before a game, but a started (even voluntary) cash control is never skipped.
test('G01 initializes atomically, never skips a started cash control and rejects stale allocation', async ({ page }) => {
  const result = await page.evaluate(async (gameDate) => {
    const dev = window.dev04, { ids } = dev;
    const stages = await dev.setup();
    const before = await dev.image();
    const controlId = dev.randomId();
    await dev.doCommand({ type: 'CASH_CONTROL_START', controlId, sessionId: null, trigger: 'MANUAL' });
    const missing = await dev.execute(await dev.prepare({ type: 'SESSION_CREATE', gameDate, gameId: ids.game, sessionId: ids.session }));
    await dev.doCommand({ type: 'CASH_COUNT_RECORD', controlId, observationId: crypto.randomUUID(),
      count: { kind: 'TOTAL', totalCents: 2100 }, reason: null });
    const allocation = await dev.preparation();
    const bad = await dev.execute(await dev.prepare({ type: 'ALLOCATION_ACCEPT', sessionId: ids.session,
      allocation: { ...allocation, inputHash: '0'.repeat(64) } }));
    const accepted = await dev.doCommand({ type: 'ALLOCATION_ACCEPT', sessionId: ids.session, allocation });
    const unfunded = await dev.execute(await dev.prepare({ type: 'SESSION_START', sessionId: ids.session }));
    return { before, stages, missing, bad, accepted, unfunded, after: await dev.image() };
  }, date);
  expect(result.stages).toEqual(['LOCAL_PREPARED', 'MAIN_COMMITTED', 'LOCAL_COMMITTED', 'FINAL', 'FINAL']);
  expect(result.before.ledgerTransactions).toHaveLength(2);
  expect(result.before.ledgerEntries!.map((row: unknown) => (row as { signedAmountCents: number }).signedAmountCents).sort((a: number, b: number) => a - b))
    .toEqual([-1300, -800, 800, 1300]);
  expect(result.missing).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.bad).toEqual({ error: 'SOLVER_STALE_RESULT' });
  expect(result.accepted).toMatchObject({ status: 'COMMITTED' });
  expect(result.unfunded).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.after.operationIntents).toHaveLength(0);
});

test('G02 executes start and repeat cash/reserve rebuys through the terminal writer', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const roster = await dev.start();
    for (const [source, playerId, target, award] of [['CASH', ids.alice, 103, 100], ['RESERVE', ids.bob, 50, 50],
      ['CASH', ids.alice, 20, 20]] as const) {
      const allocation = await dev.allocation('REBUY', playerId, target, award);
      await dev.doCommand({ type: 'REBUY', sessionId: ids.session, participantId: roster.find((row) => row.playerId === playerId)!.id,
        requestedCents: target, source, allocation });
      await dev.commitFull();
    }
    return { ...await dev.image(), ids, auto: await dev.autoActions() };
  });
  expect(result.auto).toEqual(['INTENT_COMMITTED', 'INTENT_COMMITTED', 'SESSION_STARTED', 'REBUY_COMMITTED', 'REBUY_COMMITTED', 'REBUY_COMMITTED']);
  expect(result.games).toMatchObject([{ status: 'IN_PROGRESS' }]);
  expect(result.ledgerTransactions).toHaveLength(7);
  const entries = result.ledgerEntries as { accountId: string; transactionId: string; signedAmountCents: number }[];
  for (const { id } of result.ledgerTransactions as { id: string }[]) {
    expect(entries.filter((row) => row.transactionId === id).reduce((sum, row) => sum + row.signedAmountCents, 0)).toBe(0);
  }
  const accounts = result.accounts as { id: string; type: string; ownerId: string | null }[];
  const amount = (type: string, ownerId: string | null) => {
    const account = accounts.find((row) => row.type === type && row.ownerId === ownerId)!;
    return entries.filter((row) => row.accountId === account.id).reduce((sum, row) => sum + row.signedAmountCents, 0);
  };
  expect(amount('CASH', null)).toBe(2423);
  expect(amount('PLAYER_RESERVE', result.ids.alice)).toBe(-3);
  expect(amount('PLAYER_RESERVE', result.ids.bob)).toBe(-250);
  expect(amount('GAME_POOL', result.ids.session)).toBe(-2170);
  const moves = result.chipMovements as { chipColorId: string; destination: string; quantity: number }[];
  for (const [color, count] of [[result.ids.red, 234], [result.ids.blue, 100]] as const) {
    expect(moves.filter((row) => row.destination === 'IN_GAME' && row.chipColorId === color)
      .reduce((sum, row) => sum + row.quantity, 0)).toBe(count);
  }
  const intents = result.operationIntents as { terminalFundingEvents: { cashReceivedCents: number; cashAddedToReserveCents: number;
    reserveUsedCents: number; allocatedCents: number }[] }[];
  expect(intents.flatMap((row) => row.terminalFundingEvents)).toEqual(expect.arrayContaining([
    expect.objectContaining({ cashReceivedCents: 103, cashAddedToReserveCents: 3, allocatedCents: 100 }),
    expect.objectContaining({ cashReceivedCents: 0, reserveUsedCents: 50, allocatedCents: 50 }),
  ]));
});

// SIMPLIFY-UX UX-29: one durable plan for the whole starting deal; FULL books every player atomically with one OPENING
// funding per player; a partial deal is resolved per planned movement and the missing player continues by BUY_IN.
test('UX-29 START_DEAL: atomic full deal with one OPENING funding per player and idempotent replay', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const matrix = await dev.preparation();
    await dev.doCommand({ type: 'ALLOCATION_ACCEPT', sessionId: ids.session, allocation: matrix });
    await dev.doCommand({ type: 'START_DEAL', sessionId: ids.session, allocation: matrix });
    const intent = await dev.active();
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: dev.planConfirmation(intent.planHash) });
    const commit = await dev.prepare({ type: 'INTENT_COMMIT', intentId: intent.id });
    await dev.execute(commit);
    await dev.doCommand({ type: 'SESSION_START', sessionId: ids.session });
    const full = await dev.image();
    const deal = (full.operationIntents as { operationType: string; status: string; terminalFundingEvents: unknown[]; id: string }[])
      .filter(row => row.operationType === 'START_DEAL');
    const replay = await dev.execute(commit);
    return { full, deal, replay };
  });
  type Row = Record<string, unknown>;
  const ids = await page.evaluate(() => window.dev04.ids);
  expect(result.deal).toHaveLength(1);
  expect(result.deal[0]).toMatchObject({ status: 'COMMITTED' });
  expect(result.deal[0]!.terminalFundingEvents).toEqual(expect.arrayContaining([
    expect.objectContaining({ playerId: ids.alice, type: 'OPENING', cashReceivedCents: 200, reserveUsedCents: 800, allocatedCents: 1000 }),
    expect.objectContaining({ playerId: ids.bob, type: 'OPENING', cashReceivedCents: 0, reserveUsedCents: 1000, allocatedCents: 1000 })]));
  expect((result.full.games as Row[]).find(row => row.sessionId === ids.session)).toMatchObject({ status: 'IN_PROGRESS' });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
});

test('UX-29 START_DEAL: partial deal resolved per player, the missing player continues by BUY_IN once', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const matrix = await dev.preparation();
    await dev.doCommand({ type: 'ALLOCATION_ACCEPT', sessionId: ids.session, allocation: matrix });
    await dev.doCommand({ type: 'START_DEAL', sessionId: ids.session, allocation: matrix });
    const again = await dev.execute(await dev.prepare({ type: 'START_DEAL', sessionId: ids.session, allocation: matrix }));
    const intent = await dev.active();
    // Only Alicja received her chips and cash; Robert's part of the deal did not happen.
    const supplied = dev.observation(intent.plan, 'FULL');
    const observation = { ...supplied, effect: 'PARTIAL',
      cashMovements: supplied.cashMovements!.filter(row => row.playerId === ids.alice),
      chipMovements: supplied.chipMovements!.filter(row => row.playerId === ids.alice) };
    observation.cashInCents = observation.cashMovements.reduce((sum, row) => sum + row.amountCents, 0);
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL',
      selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: observation.observationId }],
      reason: 'Robert nie otrzymał żetonów' });
    const partial = await dev.image();
    // Cash changed hands in an exceptional resolution: the recovery requires a real cash count (UX-23 R2).
    await dev.cashControl('MANUAL', 2300);
    const early = await dev.execute(await dev.prepare({ type: 'SESSION_START', sessionId: ids.session }));
    const roster = (partial.gameParticipants as { id: string; playerId: string }[]);
    const bob = roster.find(row => row.playerId === ids.bob)!;
    await dev.doCommand({ type: 'BUY_IN', participantId: bob.id, sessionId: ids.session, allocation: matrix,
      cashOfferedCents: 0, targetCents: 1000 });
    await dev.commitFull();
    await dev.doCommand({ type: 'SESSION_START', sessionId: ids.session });
    return { again, partial, early, after: await dev.image() };
  });
  type Row = Record<string, unknown>;
  const ids = await page.evaluate(() => window.dev04.ids);
  expect(result.again).toMatchObject({ error: expect.any(String) });
  expect(result.early).toEqual({ error: 'VALIDATION_FAILED' });
  const dealPartial = (result.partial.operationIntents as Row[]).find(row => row.operationType === 'START_DEAL') as
    { status: string; terminalFundingEvents: Row[] };
  expect(dealPartial.status).toBe('RESOLVED_PARTIAL');
  expect(dealPartial.terminalFundingEvents.map(row => row.playerId)).toEqual([ids.alice]);
  const deals = (result.after.chipMovements as Row[]).filter(row => row.type === 'INITIAL_DEAL');
  const byPlayer = (playerId: string) => deals.filter(row => row.playerId === playerId).reduce((sum, row) =>
    sum + (row.quantity as number) * (row.denominationCents as number), 0);
  expect([byPlayer(ids.alice), byPlayer(ids.bob)]).toEqual([1000, 1000]);
  expect((result.after.games as Row[]).find(row => row.sessionId === ids.session)).toMatchObject({ status: 'IN_PROGRESS' });
});

test('G03 reconciles a replenished shortage without journal entries and blocks CR04', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const controlId = await dev.cashControl('MANUAL', 2090);
    const before = await dev.image();
    const cr04 = await dev.execute(await dev.prepare({ type: 'CASH_CONTROL_RESOLVE', stage: 'FINAL_RECONCILED', cause: 'CR04',
      reason: 'Brak dowodu', evidence: null, controlId }));
    await dev.doCommand({ type: 'CASH_SHORTAGE_REPLENISH', controlId, amountCents: 10, reason: 'Policzono niedobór' });
    const intent = await dev.active();
    const supplied = dev.observation(intent.plan, 'PARTIAL');
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: supplied });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL',
      selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: supplied.observationId }],
      reason: 'Uzupełniono 5 z 10' });
    const stillShort = await dev.image();
    const tooEarly = await dev.execute(await dev.prepare({ type: 'CASH_CONTROL_RESOLVE', stage: 'FINAL_RECONCILED', cause: 'CR07',
      reason: 'Uzupełniono', evidence: null, controlId }));
    await dev.doCommand({ type: 'CASH_COUNT_RECORD', controlId, count: { kind: 'TOTAL', totalCents: 2095 },
      observationId: crypto.randomUUID(), reason: 'Pozostało 5 niedoboru' });
    await dev.doCommand({ type: 'CASH_SHORTAGE_REPLENISH', controlId, amountCents: 5, reason: 'Uzupełniono resztę' });
    await dev.commitFull();
    await dev.doCommand({ type: 'CASH_COUNT_RECORD', controlId, count: { kind: 'TOTAL', totalCents: 2100 },
      observationId: crypto.randomUUID(), reason: 'Ponowne liczenie' });
    await dev.doCommand({ type: 'CASH_CONTROL_RESOLVE', stage: 'FINAL_RECONCILED', cause: 'CR07',
      reason: 'Uzupełniono', evidence: null, controlId });
    const matched = await dev.image();
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: ids.alice, requestedCents: 45 });
    await dev.commitFull();
    return { before, cr04, tooEarly, stillShort, matched, after: await dev.image(), auto: await dev.autoActions() };
  });
  expect(result.auto).toEqual(['CASH_WITHDRAWAL_COMMITTED']);
  expect(result.cr04).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.tooEarly).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.stillShort.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.stillShort.cashReconciliations).toContainEqual(expect.objectContaining({ status: 'MISMATCH' }));
  expect(result.matched.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.ledgerTransactions).toHaveLength(3);
  expect(result.after.ledgerEntries).toEqual(expect.arrayContaining([
    expect.objectContaining({ signedAmountCents: 45 }), expect.objectContaining({ signedAmountCents: -45 }),
  ]));
});

test('G04 chip exchange is value neutral, and incomplete or wrong-color control refuses', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.start();
    const before = await dev.image();
    const bad = await dev.execute(await dev.prepare({ type: 'CHIP_EXCHANGE', sessionId: ids.session, playerId: ids.alice,
      returned: [{ colorId: ids.red, quantity: 2 }], issued: [{ colorId: ids.blue, quantity: 2 }] }));
    await dev.doCommand({ type: 'CHIP_EXCHANGE', sessionId: ids.session, playerId: ids.alice,
      returned: [{ colorId: ids.red, quantity: 2 }], issued: [{ colorId: ids.blue, quantity: 1 }] });
    await dev.commitFull();
    const inventoryId = await dev.inventory(ids.session, 198, 101);
    const incomplete = await dev.execute(await dev.prepare({ type: 'CHIP_COUNT_RECORD', inventoryId, observationId: crypto.randomUUID(), reason: null,
      counts: [{ colorId: ids.red, available: 102, inGame: 198, disabled: 0, missing: 0 }] }));
    return { bad, before, after: await dev.image(), incomplete, auto: await dev.autoActions() };
  });
  expect(result.bad).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.incomplete).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.auto.filter((action) => action === 'CHIP_EXCHANGE_COMMITTED')).toHaveLength(1);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.chipMovements).toHaveLength(8);
});

test('G05 restarts from PREPARED and distinguishes UNKNOWN from NONE', async ({ page }) => {
  const original = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    const input = await dev.prepare({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 50 });
    await dev.execute(input);
    return { input, state: await dev.image() };
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev04));
  const result = await page.evaluate(async (original) => {
    const dev = window.dev04, before = await dev.image(), intent = await dev.active();
    const replay = await dev.execute(original.input);
    const unknown = await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: dev.observation(intent.plan, 'UNKNOWN') });
    const uncertainImage = await dev.image();
    const refusedFull = await dev.execute(await dev.prepare({ type: 'INTENT_CONFIRM', intentId: intent.id,
      observation: dev.planConfirmation(intent.planHash) }));
    const afterRefusedFull = await dev.image();
    const refused = await dev.execute(await dev.prepare({ type: 'INTENT_CANCEL', intentId: intent.id, reason: 'Nie wiadomo' }));
    const none = dev.observation(intent.plan, 'NONE');
    const scope = { kind: 'ORIGINAL', intentId: intent.id };
    await dev.doCommand({ type: 'RECOVERY_OBSERVE', intentId: intent.id, scope, observation: none });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'CANCEL_NO_NET_EFFECT',
      selectedObservations: [{ scope, observationId: none.observationId }], reason: 'Nie przekazano gotówki' });
    return { before, replay, unknown, refused, refusedFull, uncertainImage, afterRefusedFull, after: await dev.image() };
  }, original);
  expect(result.before).toEqual(original.state);
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.unknown).toMatchObject({ status: 'RECOVERY_REQUIRED' });
  expect(result.refusedFull).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.afterRefusedFull).toEqual(result.uncertainImage);
  expect(result.refused).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.after.ledgerEntries).toEqual(original.state.ledgerEntries);
  expect(result.after.operationIntents).toMatchObject([{ status: 'CANCELLED' }]);
});

test('G06 partial withdrawal can finish with an explicit scoped step and one ledger commit', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 80 });
    const intent = await dev.active();
    const half = dev.observation(intent.plan, 'PARTIAL');
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: half });
    const stepId = crypto.randomUUID();
    const prepared = await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, action: 'FINISH', stepId, reason: 'Dokończenie wypłaty' });
    const step = (await dev.active()).recoverySteps[0]!;
    if (!('instruction' in prepared) || !prepared.instruction) throw new Error('Missing prepared step');
    const { planHash } = prepared.instruction;
    const confirmed = dev.planConfirmation(planHash);
    const command = { type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId, observation: confirmed };
    const pending = await dev.image();
    const wrongHash = await dev.execute(await dev.prepare({ ...command, observation: { ...confirmed, planHash: intent.planHash } }));
    const wrongStep = await dev.execute(await dev.prepare({ ...command, stepId: dev.randomId() }));
    const originalAgain = await dev.execute(await dev.prepare({ type: 'INTENT_CONFIRM', intentId: intent.id,
      observation: dev.planConfirmation(intent.planHash) }));
    const afterRefusals = await dev.image();
    await dev.doCommand(command);
    const recorded = (await dev.active()).recoverySteps[0]!.observations[0]!;
    if (prepared.instruction.stepId !== stepId || planHash === intent.planHash) throw new Error('Step hash is not scoped');
    const chosen = [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: half.observationId },
      { scope: { kind: 'STEP', intentId: intent.id, stepId }, observationId: confirmed.observationId }];
    const incomplete = await dev.execute(await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_FULL',
      selectedObservations: chosen.slice(0, 1), reason: 'Brak zakresu' }));
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_FULL',
      selectedObservations: chosen, reason: 'Wypłata w dwóch krokach' });
    return { step, incomplete, wrongHash, wrongStep, originalAgain, pending, afterRefusals, recorded, after: await dev.image() };
  });
  expect(result.step.plannedEffect.cashOutCents).toBe(40);
  expect(result.wrongHash).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.wrongStep).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.originalAgain).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.afterRefusals).toEqual(result.pending);
  expect(result.recorded).toMatchObject({ effect: 'FULL', reason: null, cashInCents: 0, cashOutCents: 40,
    cashMovements: result.step.plannedEffect.cashMovements.map((row) => ({ ...row, kind: 'PLANNED' })) });
  expect(result.incomplete).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.after.operationIntents).toMatchObject([{ status: 'COMMITTED',
    resolutionEvidence: { cashOutCents: 80, cashAssignments: [{ amountCents: 40 }, { amountCents: 40 }] } }]);
  expect(result.after.ledgerTransactions).toHaveLength(3);
});

// AS07 T2 (UX-06/07, GAP-AS07-01 D): a compliant game settles without a routine inventory. Independent oracle from the
// test inputs only: Czerwony 5 gr, Niebieski 10 gr, each player bought 100 + 50 chips; IN_GAME returns to zero by colour.
test('AS07 T2 compliant settlement without routine inventory keeps per-colour, pool and Wn=Ma exactness', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const roster = await dev.start();
    await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
    const before = await dev.image();
    const counts = (red: [number, number], blue: [number, number]) => roster.map(({ id: participantId, playerId }) => ({ participantId,
      counts: [{ colorId: ids.red, quantity: red[playerId === ids.alice ? 0 : 1] }, { colorId: ids.blue, quantity: blue[playerId === ids.alice ? 0 : 1] }] }));
    // Equal pool value with a different colour mix (Czerwony 202, Niebieski 99) is refused before PREPARED.
    const substituted = await dev.execute(await dev.prepare({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts: counts([162, 40], [29, 70]) }));
    const command = await dev.prepare({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts: counts([160, 40], [30, 70]) });
    await dev.execute(command);
    const prepared = await dev.image();
    await dev.commitFull();
    const replay = await dev.execute(command);
    return { roster, before, substituted, prepared, replay, after: await dev.image() };
  });
  type Row = Record<string, unknown>;
  const { ids } = await page.evaluate(() => ({ ids: window.dev04.ids }));
  expect(result.substituted).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.prepared.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.prepared.operationIntents).toContainEqual(expect.objectContaining({ operationType: 'GAME_SETTLEMENT', status: 'PREPARED' }));
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  const oracle = new Map([[ids.alice, 160 * 5 + 30 * 10 - 1000], [ids.bob, 40 * 5 + 70 * 10 - 1000]]);
  expect([...oracle.values()].reduce((a, b) => a + b, 0)).toBe(0);
  const game = result.after.games!.find((row: unknown) => (row as Row).origin === 'OPERATIONAL') as Row;
  expect(game).toMatchObject({ status: 'COMPLETED', verificationStatus: 'VERIFIED' });
  const revision = result.after.gameRevisions!.find((row: unknown) => (row as Row).id === game.currentRevisionId) as
    { snapshot: { participants: { playerId: string; netResultCents: number }[] } };
  expect(new Map(revision.snapshot.participants.map(row => [row.playerId, row.netResultCents]))).toEqual(oracle);
  const entries = result.after.ledgerEntries as { transactionId: string; accountId: string; signedAmountCents: number }[];
  const byTransaction = new Map<string, number>();
  for (const row of entries) byTransaction.set(row.transactionId, (byTransaction.get(row.transactionId) ?? 0) + row.signedAmountCents);
  expect([...byTransaction.values()].every(sum => sum === 0)).toBe(true);
  const pool = (result.after.accounts as Row[]).find(row => row.type === 'GAME_POOL' && row.ownerId === ids.session)!;
  expect(pool.status).toBe('CLOSED');
  expect(entries.filter(row => row.accountId === pool.id).reduce((sum, row) => sum + row.signedAmountCents, 0)).toBe(0);
  for (const colorId of [ids.red, ids.blue]) {
    const moves = (result.after.chipMovements as Row[]).filter(row => row.sessionId === ids.session && row.chipColorId === colorId);
    const net = moves.reduce((sum, row) => sum + (row.destination === 'IN_GAME' ? 1 : row.source === 'IN_GAME' ? -1 : 0) * (row.quantity as number), 0);
    expect(net).toBe(0);
  }
  const settled = (result.after.auditEvents as { payload: Row }[]).filter(row => row.payload.action === 'SESSION_SETTLED');
  expect(settled).toHaveLength(1);
  expect(settled[0]!.payload.inventoryId).toBeNull();
  expect(result.after.chipInventories).toEqual(result.before.chipInventories);
  expect(result.after.metadata).toMatchObject([{ safetyGates: { chipInventoryRequired: false, cashCheckRequired: false } }]);
});

test('G07 return to play invalidates counts and settlement rejects equal-value color substitution', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const roster = await dev.start();
    await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
    const returned = await dev.prepare({ type: 'COUNTING_RETURN_TO_PLAY', sessionId: ids.session });
    await dev.execute(returned);
    const replay = await dev.execute(returned);
    await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
    const inventoryId = await dev.inventory(ids.session, 198, 101);
    const blocked = await dev.execute(await dev.prepare({ type: 'GAME_SETTLEMENT', sessionId: ids.session,
      counts: roster.map(({ id: participantId }) => ({ participantId, counts: [
        { colorId: ids.red, quantity: 100 }, { colorId: ids.blue, quantity: 50 },
      ] })) }));
    await dev.doCommand({ type: 'CHIP_COUNT_RECORD', inventoryId, observationId: crypto.randomUUID(), reason: null,
      counts: [{ colorId: ids.red, available: 100, inGame: 200, disabled: 0, missing: 0 },
        { colorId: ids.blue, available: 200, inGame: 100, disabled: 0, missing: 0 }] });
    await dev.doCommand({ type: 'CHIP_CONTROL_RESOLVE', inventoryId, reason: 'Weryfikacja każdego koloru' });
    const counts = roster.map(({ id: participantId }) => ({ participantId,
      counts: [{ colorId: ids.red, quantity: 100 }, { colorId: ids.blue, quantity: 50 }] }));
    const invalid = structuredClone(counts);
    invalid[0]!.counts[0]!.quantity -= 2;
    invalid[0]!.counts[1]!.quantity += 1;
    const mismatched = await dev.execute(await dev.prepare({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts: invalid }));
    await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts });
    await dev.commitFull();
    const image = await dev.image();
    const event = image.auditEvents!.find((row: unknown) => (row as { payload: { action: string } }).payload.action === 'SESSION_SETTLED') as { payload: object };
    const { recordSchemas } = await import('/app/contracts/index.ts' as string);
    return { replay, mismatched, blocked, image,
      // GAP-AS07-01 D: schema 3 accepts null only as the new normal path; schema 2 readers refuse it by version.
      auditAcceptsNull: recordSchemas.auditEvents.safeParse({ ...event, payload: { ...event.payload, inventoryId: null } }).success };
  });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.blocked).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.auditAcceptsNull).toBe(true);
  expect(result.mismatched).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.image.games).toMatchObject([{ status: 'COMPLETED', revisionNumber: 1 }]);
  expect(result.image.gameRevisions).toMatchObject([{ snapshot: { totals: { finalValueCents: 2000, netResultCents: 0 } } }]);
});

test('G08 removes and reselects an unfunded participant and cancels while retaining audit', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.preparation();
    const before = await dev.image();
    const original = (before.gameParticipants as { id: string; playerId: string }[]).find((row) => row.playerId === ids.alice)!;
    await dev.doCommand({ type: 'SESSION_PLAYER_REMOVE', sessionId: ids.session, participantId: original.id, refundChoices: [] });
    await dev.doCommand({ type: 'SESSION_PLAYER_ADD', sessionId: ids.session, playerId: ids.alice });
    const reselected = await dev.image();
    await dev.cashControl('MANUAL', 2100, ids.session);
    await dev.doCommand({ type: 'GAME_CANCELLATION', sessionId: ids.session, returnedChips: [], refundChoices: [], reason: 'Przerwano przygotowanie' });
    return { original, reselected, before, after: await dev.image(), auto: await dev.autoActions() };
  });
  expect(result.auto).toEqual([]);
  expect(result.reselected.gameParticipants).toContainEqual(expect.objectContaining({ ...result.original, status: 'SELECTED' }));
  expect(result.after.games).toEqual([]);
  expect(result.after.gameParticipants).toEqual([]);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.auditEvents).toContainEqual(expect.objectContaining({ payload: expect.objectContaining({ action: 'SESSION_CANCELLED' }) }));
});

for (const mode of ['RECORD_CORRECTION', 'PHYSICAL_CORRECTION'] as const) {
  test(`U02 refuses ${mode} before PREPARED on a completed game`, async ({ page }) => {
    const result = await page.evaluate(async (mode) => {
      const dev = window.dev04;
      await dev.setup();
      await dev.settled();
      const before = await dev.image();
      const baseRevisionId = (before.gameRevisions![0] as { id: string }).id;
      const start = { type: 'CORRECTION_START', gameId: dev.ids.game, baseRevisionId, mode, reason: 'Wcześniejsza korekta' };
      const rejected = await dev.execute(await dev.prepare(start));
      const commit = await dev.execute(await dev.prepare({ ...start, type: 'CORRECTION',
        proposal: { gameDate: null, funding: [], participants: [] } }));
      const settlement = (before.operationIntents as { payload: { kind: string; counts?: unknown } }[])
        .find(({ payload }) => payload.kind === 'GAME_SETTLEMENT')!;
      const settleAgain = await dev.execute(await dev.prepare({ type: 'GAME_SETTLEMENT', sessionId: dev.ids.session,
        counts: settlement.payload.counts }));
      return { before, rejected, commit, settleAgain, after: await dev.image() };
    }, mode);
    expect(result.rejected).toEqual({ error: 'VALIDATION_FAILED' });
    expect(result.commit).toEqual({ error: 'VALIDATION_FAILED' });
    expect(result.settleAgain).toHaveProperty('error');
    expect(result.after).toEqual(result.before);
  });
}

test('P01–P06 bound plan is explicit, atomic and durable before terminal booking', async ({ page }) => {
  const saved = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    const prepared = await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 50 });
    if (!('instruction' in prepared) || !prepared.instruction) throw new Error('Missing original instruction');
    const { intentId, planHash } = prepared.instruction;
    const intent = await dev.active();
    const payload = { type: 'INTENT_CONFIRM', intentId, observation: dev.planConfirmation(planHash) };
    const valid = await dev.prepare(payload);
    const pending = await dev.image();
    const premature = await dev.execute(await dev.prepare({ type: 'INTENT_COMMIT', intentId }));
    const wrongHash = await dev.execute(await dev.prepare({ ...payload, observation: { ...payload.observation, planHash: '0'.repeat(64) } }));
    const wrongIntent = await dev.execute(await dev.prepare({ ...payload, intentId: dev.randomId() }));
    if ('expectedLocalRevision' in valid.command) throw new Error('Expected ordinary confirmation');
    const unauthorized = await dev.execute({ ...valid, command: { ...valid.command, authority: { ...valid.command.authority, installationId: dev.randomId() } } });
    const priorGeneration = await dev.prepare(payload, undefined, { dataGenerationId: dev.randomId() });
    const staleGeneration = await dev.execute(priorGeneration);
    const staleRevision = await dev.execute(await dev.prepare(payload, undefined, undefined, intent.intentRevision + 1));
    const aborted = await dev.execute(valid, 'abort');
    const afterRefusals = await dev.image();
    const confirmations = await Promise.all([dev.execute(valid), dev.execute(valid)]);
    return { valid, pending, premature, wrongHash, wrongIntent, unauthorized, staleGeneration, staleRevision, aborted,
      afterRefusals, confirmations, intent: await dev.active(), beforeFinal: await dev.image(), plan: intent.plan };
  });
  for (const rejection of [saved.premature, saved.wrongHash, saved.wrongIntent, saved.unauthorized,
    saved.staleGeneration, saved.staleRevision, saved.aborted]) expect(rejection).toHaveProperty('error');
  expect(saved.unauthorized).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(saved.staleRevision).toEqual({ error: 'REVISION_CONFLICT' });
  expect(saved.afterRefusals).toEqual(saved.pending);
  expect(saved.confirmations).toEqual(expect.arrayContaining([
    expect.objectContaining({ status: 'COMMITTED' }), expect.objectContaining({ status: 'ALREADY_COMMITTED' }),
  ]));
  expect(saved.intent).toMatchObject({ status: 'PHYSICAL_CONFIRMED', observations: [{ effect: 'FULL',
    cashOutCents: 50, cashInCents: 0, chipMovements: [], cashMovements: saved.plan.cashMovements.map((row) => ({
      ...row, kind: 'PLANNED', observationMovementId: expect.any(String),
    })) }] });
  expect(saved.beforeFinal.ledgerTransactions).toEqual(saved.pending.ledgerTransactions);
  expect(saved.beforeFinal.ledgerEntries).toEqual(saved.pending.ledgerEntries);
  expect(saved.beforeFinal.chipMovements).toEqual(saved.pending.chipMovements);
  await page.reload();
  const result = await page.evaluate(async (valid) => {
    const dev = window.dev04;
    const replay = await dev.executePublic(valid);
    const beforeFinal = await dev.image();
    const active = await dev.active();
    await dev.doCommand({ type: 'INTENT_COMMIT', intentId: active.id });
    return { replay, beforeFinal, afterFinal: await dev.image() };
  }, saved.valid);
  expect(result.beforeFinal).toEqual(saved.beforeFinal);
  expect(result.replay).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: { phase: 'PHYSICAL_CONFIRMED' } } });
  expect(result.replay).not.toHaveProperty('instruction');
  expect(result.afterFinal.ledgerTransactions).toHaveLength(saved.pending.ledgerTransactions!.length + 1);
});

test('G10/G11 terminal quota preserves intent and ledger and a retry is exactly once', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    const request = await dev.prepare({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 50 });
    const before = await dev.image();
    const unknown = await dev.execute(request, 'unknown');
    const prepareFailure = await dev.execute(request, 'abort');
    const afterPrepareFailure = await dev.image();
    await dev.execute(request);
    const intent = await dev.active();
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: dev.observation(intent.plan) });
    const terminal = await dev.prepare({ type: 'INTENT_COMMIT', intentId: intent.id });
    const beforeTerminal = await dev.image();
    const failure = await dev.execute(terminal, 'quota');
    const afterTerminal = await dev.image();
    const retried = await dev.execute(terminal);
    return { unknown, prepareFailure, before, afterPrepareFailure, failure, beforeTerminal, afterTerminal, retried,
      image: await dev.image(), terminal };
  });
  expect(result.unknown).toEqual({ error: 'STORAGE_QUOTA_EXCEEDED' });
  expect(result.prepareFailure).toEqual({ error: 'TRANSACTION_ABORTED' });
  expect(result.before).toEqual(result.afterPrepareFailure);
  expect(result.failure).toEqual({ error: 'STORAGE_QUOTA_EXCEEDED' });
  expect(result.beforeTerminal).toEqual(result.afterTerminal);
  expect(result.retried).toMatchObject({ status: 'COMMITTED' });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev04));
  expect(await page.evaluate((terminal) => window.dev04.execute(terminal), result.terminal)).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(await page.evaluate(() => window.dev04.image())).toEqual(result.image);
});

// UX-23 R2: a settlement moves no cash; the next game starts without a routine physical count.
test('G12 a second game needs no routine cash control and no external backup', async ({ page }) => {
  const result = await page.evaluate(async (gameDate) => {
    const dev = window.dev04;
    await dev.setup();
    await dev.settled();
    const gates = (await dev.current()).safetyGates;
    const request = { type: 'SESSION_CREATE', gameId: crypto.randomUUID(), sessionId: crypto.randomUUID(), gameDate };
    const created = await dev.doCommand(request);
    return { gates, created, image: await dev.image() };
  }, date);
  expect(result.gates).toMatchObject({ cashCheckRequired: false, locks: [] });
  expect(result.created).toMatchObject({ status: 'COMMITTED' });
  expect(result.image.backupHistory).toEqual([]);
  expect(result.image.games).toEqual(expect.arrayContaining([
    expect.objectContaining({ status: 'COMPLETED', gameNumber: 1 }), expect.objectContaining({ status: 'PREPARATION', gameNumber: 2 }),
  ]));
  expect(result.image.auditEvents).toEqual(expect.arrayContaining([
    expect.objectContaining({ payload: expect.objectContaining({ action: 'SESSION_SETTLED' }) }),
  ]));
});

test('G02 recovery retains both gross cash legs of a partial rebuy', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const roster = await dev.start();
    const allocation = await dev.allocation('REBUY', ids.alice, 100, 95);
    await dev.doCommand({ type: 'REBUY', sessionId: ids.session, participantId: roster.find((row) => row.playerId === ids.alice)!.id,
      requestedCents: 100, source: 'CASH', allocation });
    const intent = await dev.active();
    if (intent.payload.kind !== 'REBUY') throw new Error('Expected rebuy');
    const full = dev.observation(intent.plan);
    const observation = { ...full, effect: 'PARTIAL', cashOutCents: 5, cashMovements: [
      ...full.cashMovements!, { kind: 'UNPLANNED', movementPlanId: null, observationMovementId: crypto.randomUUID(),
        direction: 'CASH_OUT', amountCents: 5, playerId: ids.alice, reason: 'Zwrot rzeczywisty', fundingId: intent.payload.fundingId },
    ] };
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL', reason: 'Zwrot udokumentowanej nadwyżki',
      selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: observation.observationId }] });
    return { intentId: intent.id, image: await dev.image() };
  });
  expect(result.image.operationIntents).toContainEqual(expect.objectContaining({ id: result.intentId, status: 'RESOLVED_PARTIAL',
    terminalFundingEvents: [expect.objectContaining({ cashReceivedCents: 100, cashReturnedCents: 5, allocatedCents: 95, cashAddedToReserveCents: 0 })],
    resolutionEvidence: expect.objectContaining({ cashInCents: 100, cashOutCents: 5 }) }));
  expect(result.image.ledgerTransactions).toEqual(expect.arrayContaining([
    expect.objectContaining({ operationIntentId: result.intentId, type: 'REBUY', cashEffectType: 'CASH_IN' }),
    expect.objectContaining({ operationIntentId: result.intentId, type: 'REFUND', cashEffectType: 'CASH_OUT' }),
  ]));
});

test('G04/G06 B05 binds a real observed exchange and refuses identical totals without a boundary', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.start();
    await dev.doCommand({ type: 'CHIP_EXCHANGE', sessionId: ids.session, playerId: ids.alice,
      returned: [{ colorId: ids.red, quantity: 2 }], issued: [{ colorId: ids.blue, quantity: 1 }] });
    const intent = await dev.active(), before = await dev.image();
    const full = dev.observation(intent.plan);
    const chipMovements = full.chipMovements!.map((fact) => ({ ...fact, quantity: fact.quantity * 2,
      kind: 'UNPLANNED', movementPlanId: null, reason: 'Rzeczywista wymiana' }));
    const first = { ...full, effect: 'PARTIAL', chipMovements };
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: first });
    const scope = { intentId: intent.id, kind: 'ORIGINAL' };
    const refusal = await dev.execute(await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL',
      reason: 'Brak granicy', selectedObservations: [{ scope, observationId: first.observationId }] }));
    const exchangeId = crypto.randomUUID();
    const observation = { ...first, observationId: crypto.randomUUID(),
      chipMovements: chipMovements.map((fact) => ({ ...fact, observationMovementId: crypto.randomUUID() })) };
    await dev.doCommand({ type: 'RECOVERY_OBSERVE', intentId: intent.id, scope, observation: { ...observation,
      exchangeBoundaries: [{ exchangeId, movementIds: observation.chipMovements.map((fact) => fact.observationMovementId) }] } });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL', reason: 'Dwie strony tej samej wymiany',
      selectedObservations: [{ scope, observationId: observation.observationId }] });
    return { before, after: await dev.image(), intentId: intent.id, exchangeId, refusal };
  });
  expect(result.refusal).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.operationIntents).toContainEqual(expect.objectContaining({ id: result.intentId, status: 'RESOLVED_PARTIAL',
    resolutionEvidence: expect.objectContaining({ exchangeIds: [result.exchangeId] }) }));
  expect(result.after.chipMovements).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'INVENTORY_ADJUSTMENT', quantity: 4, operationId: result.exchangeId }),
    expect.objectContaining({ type: 'INVENTORY_ADJUSTMENT', quantity: 2, operationId: result.exchangeId }),
  ]));
});

test('G06 compensation of a physically reversed withdrawal retains both facts and no ledger effect', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    const before = await dev.image();
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 80 });
    const intent = await dev.active();
    const part = dev.observation(intent.plan, 'PARTIAL');
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: part });
    const stepId = crypto.randomUUID();
    await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, action: 'REVERSE_PHYSICAL', stepId, reason: 'Zwrócono wypłatę' });
    const step = (await dev.active()).recoverySteps[0]!;
    const reverse = dev.observation(step.plannedEffect, 'PARTIAL');
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId, observation: reverse });
    const halfReversed = await dev.active();
    const refusal = await dev.execute(await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: intent.id,
      action: 'CANCEL_NO_NET_EFFECT', reason: 'Pozostał skutek', selectedObservations: halfReversed.selectedObservations }));
    const lastId = crypto.randomUUID();
    await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, action: 'REVERSE_PHYSICAL', stepId: lastId, reason: 'Reszta zwrotu' });
    const last = (await dev.active()).recoverySteps[1]!;
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId: lastId, observation: dev.observation(last.plannedEffect) });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'CANCEL_NO_NET_EFFECT', reason: 'Brak skutku netto',
      selectedObservations: (await dev.active()).selectedObservations });
    return { before, last, refusal, after: await dev.image() };
  });
  expect(result.refusal).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.last.plannedEffect.cashInCents).toBe(20);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.operationIntents).toMatchObject([{ status: 'CANCELLED', resolutionEvidence: {
    cashInCents: 40, cashOutCents: 40, cashCompensations: [{ amountCents: 20 }, { amountCents: 20 }] } }]);
});

test('G08 physical REFUND and KEEP close two sources in distinct transactions without duplicate receipts', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.start();
    await dev.cashControl('MANUAL', 2300, ids.session);
    await dev.inventory(ids.session, 200, 100);
    const before = await dev.image();
    const sources = (before.operationIntents as { terminalFundingEvents: { playerId: string; fundingId: string }[] }[])
      .flatMap((intent) => intent.terminalFundingEvents);
    const payload = { type: 'GAME_CANCELLATION', sessionId: ids.session, reason: 'Anulowano rozgrywkę',
      returnedChips: [{ colorId: ids.red, quantity: 200 }, { colorId: ids.blue, quantity: 100 }],
      refundChoices: sources.map((row) => ({ fundingId: row.fundingId, action: row.playerId === ids.alice ? 'REFUND' : 'KEEP' })) };
    await dev.doCommand(payload);
    const intent = await dev.active();
    await dev.commitFull();
    const retry = await dev.execute(await dev.prepare(payload));
    const after = await dev.image();
    const deferred = await dev.autoActions();
    await dev.cashControl('MANUAL', 2100);
    return { before, after, intent, retry, deferred, auto: await dev.autoActions() };
  });
  expect(result.deferred).toEqual([]);
  expect(result.auto.filter((action) => action === 'SESSION_CANCELLED')).toHaveLength(1);
  expect(result.after.games).toEqual([]);
  expect(result.retry).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.after.operationIntents).toContainEqual(expect.objectContaining({ id: result.intent.id, status: 'COMMITTED',
    fundingClosures: expect.arrayContaining([expect.objectContaining({ action: 'REFUND', refundedCashCents: 200 }),
      expect.objectContaining({ action: 'KEEP', refundedCashCents: 0 })]) }));
  expect(result.after.auditEvents).toContainEqual(expect.objectContaining({ operationIntentId: result.intent.id, receipt: null,
    payload: expect.objectContaining({ action: 'SESSION_CANCELLED' }) }));
});

test('G10 two cards with the same ROOT revision can accept only one PREPARED', async ({ page, context }) => {
  await page.evaluate(async () => { await window.dev04.setup(); await window.dev04.cashControl('MANUAL', 2100); });
  const second = await context.newPage();
  await second.goto(route);
  await second.waitForFunction(() => Boolean(window.dev04));
  const prepare = () => window.dev04.prepare({ type: 'CASH_WITHDRAWAL', playerId: window.dev04.ids.alice, requestedCents: 50 });
  const firstCommand = await page.evaluate(prepare), secondCommand = await second.evaluate(prepare);
  const receipts = await Promise.all([page.evaluate((input) => window.dev04.execute(input), firstCommand),
    second.evaluate((input) => window.dev04.execute(input), secondCommand)]);
  expect(receipts.filter((entry) => 'status' in entry && entry.status === 'COMMITTED')).toHaveLength(1);
  expect(receipts.filter((entry) => 'error' in entry && entry.error === 'REVISION_CONFLICT')).toHaveLength(1);
  expect((await page.evaluate(() => window.dev04.image())).operationIntents).toHaveLength(1);
});

test('U01/U05 metadata correction preserves finance, rolls back abort and replays after reload', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.settled();
    await dev.cashControl('AFTER_GAME', 2300, dev.ids.session);
    const before = await dev.image();
    const base = before.gameRevisions![0] as { id: string; snapshot: Record<string, unknown> };
    const gameId = dev.ids.game;
    const mode = 'METADATA_ONLY';
    const reason = 'Błąd daty';
    await dev.doCommand({ type: 'CORRECTION_START', gameId, baseRevisionId: base.id, mode, reason });
    const draft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
    const stale = await dev.prepare({ type: 'DRAFT_SAVE_CORRECTION', gameId,
      draft: { ...draft, proposal: { gameDate: '2026-12-02', funding: [], participants: [] } } });
    const proposal = { gameDate: '2026-12-03', funding: [], participants: [] };
    await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId, draft: { ...draft, proposal } });
    const pending = await dev.image();
    const cas = await dev.execute(stale);
    const afterCas = await dev.image();
    const request = await dev.prepare({ type: 'CORRECTION', gameId, baseRevisionId: base.id, mode, reason, proposal });
    const abort = await dev.execute(request, 'abort');
    const afterAbort = await dev.image();
    const committed = await dev.execute(request);
    const after = await dev.image();
    const current = (after.gameRevisions as (typeof base & { revisionNumber: number })[]).find((row) => row.revisionNumber === 2)!;
    return { before, base, current, pending, cas, afterCas, abort, afterAbort, committed, after, request };
  });
  expect(result.cas).toEqual({ error: 'REVISION_CONFLICT' });
  expect(result.afterCas).toEqual(result.pending);
  expect(result.abort).not.toMatchObject({ status: 'COMMITTED' });
  expect(result.afterAbort).toEqual(result.pending);
  expect(result.committed).toMatchObject({ status: 'COMMITTED' });
  expect(result.after.gameRevisions).toContainEqual(result.base);
  expect(result.current.snapshot).toEqual({ ...result.base.snapshot, gameDate: '2026-12-03' });
  expect(result.after.gameDrafts).toEqual([]);
  for (const table of ['ledgerTransactions', 'ledgerEntries', 'chipMovements', 'operationIntents', 'accounts'] as const) {
    expect(result.after[table]).toEqual(result.before[table]);
  }
  expect(result.after.auditEvents).toContainEqual(expect.objectContaining({
    receipt: expect.objectContaining({ kind: 'STANDARD' }),
    payload: expect.objectContaining({ action: 'CORRECTION_COMMITTED', mode: 'METADATA_ONLY',
      ledger: { transactionIds: [], balanceChanges: [] }, chips: { movementIds: [], quantityChanges: [] } }),
  }));
  await page.reload();
  const replay = await page.evaluate(async (request) => {
    const dev = window.dev04;
    return { receipt: await dev.execute(request), after: await dev.image() };
  }, result.request);
  expect(replay.receipt).toMatchObject({ status: 'ALREADY_COMMITTED', auditEventId: 'auditEventId' in result.committed ? result.committed.auditEventId : undefined });
  expect(replay.after).toEqual(result.after);
});

test('U04 CR05/06 refuse historical cash edits and preserve an open mismatch', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 50 });
    const intent = await dev.active();
    await dev.commitFull();
    await dev.misbookWithdrawal(intent.id, 80);
    const controlId = await dev.cashControl('MANUAL', 2050);
    const before = await dev.image();
    const evidence = { batchId: crypto.randomUUID(), facts: [], references: [
      { kind: 'LEDGER_TRANSACTION', id: intent.payload.planData.transactions[0]!.transactionId },
      { kind: 'OPERATION_INTENT', id: intent.id },
      { kind: 'PHYSICAL_OBSERVATION', intentId: intent.id, observationId: (before.operationIntents![0] as typeof intent).observations[0]!.observationId },
    ] };
    const refusals = [];
    for (const cause of ['CR05', 'CR06']) {
      const input = { type: 'CASH_CONTROL_RESOLVE', cause, controlId, reason: 'Udokumentowana rozbieżność' };
      refusals.push(await dev.execute(await dev.prepare({ ...input, stage: 'RECORD_COMMITTED', evidence })));
      refusals.push(await dev.execute(await dev.prepare({ ...input, stage: 'FINAL_RECONCILED', evidence: null })));
    }
    return { before, refusals, after: await dev.image() };
  });
  expect(result.refusals).toEqual(Array.from({ length: 4 }, () => ({ error: 'AUTHORITY_DENIED' })));
  expect(result.after).toEqual(result.before);
  expect(result.after.metadata).toMatchObject([{ safetyGates: { cashCheckRequired: true } }]);
});

test('G10 Chromium process restart replays a terminal receipt without another physical instruction', async ({ page }, testInfo) => {
  expect(page.url()).toBe(route);
  const target = testInfo.outputPath('game-profile');
  const options = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const initial = await chromium.launchPersistentContext(target, options);
  const saved = await (async () => {
    try {
      const current = await initial.newPage();
      await current.goto(route);
      await current.waitForFunction(() => Boolean(window.dev04));
      return await current.evaluate(async () => {
        const dev = window.dev04;
        await dev.setup();
        await dev.cashControl('MANUAL', 2100);
        const prepare = await dev.prepare({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 50 });
        await dev.execute(prepare);
        const intent = await dev.active();
        const confirmation = await dev.prepare({ type: 'INTENT_CONFIRM', intentId: intent.id,
          observation: dev.planConfirmation(intent.planHash) });
        await dev.execute(confirmation);
        const terminal = await dev.prepare({ type: 'INTENT_COMMIT', intentId: intent.id });
        await dev.execute(terminal); // Deliberately discard the response before closing Chromium.
        return { terminal, prepare, confirmation, image: await dev.image() };
      });
    } finally { await initial.close(); }
  })();
  const restarted = await chromium.launchPersistentContext(target, options);
  try {
    const current = await restarted.newPage();
    await current.goto(route);
    await current.waitForFunction(() => Boolean(window.dev04));
    expect(await current.evaluate(() => window.dev04.image())).toEqual(saved.image);
    const result = await current.evaluate(async ({ terminal, prepare, confirmation }) => ({
      confirmation: await window.dev04.executePublic(confirmation),
      terminal: await window.dev04.executePublic(terminal), prepare: await window.dev04.executePublic(prepare), image: await window.dev04.image(),
    }), saved);
    expect(result.terminal).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: {
      phase: 'FINAL', transactionIds: [expect.any(String)], auditEventIds: [expect.any(String), expect.any(String)] } } });
    expect(result.prepare).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: {
      phase: 'PREPARED', transactionIds: [], movementIds: [] } } });
    expect(result.confirmation).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: {
      phase: 'PHYSICAL_CONFIRMED', transactionIds: [], movementIds: [] } } });
    expect(result.confirmation).not.toHaveProperty('instruction');
    expect(result.prepare).not.toHaveProperty('instruction');
    expect(result.image).toEqual(saved.image);
  } finally { await restarted.close(); }
});

test('G01/G04 durable player revisions, business settings and immutable chip-set versions', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    const id = crypto.randomUUID();
    await dev.doCommand({ type: 'PLAYER_CREATE', playerId: id, displayName: 'Kasia' });
    const duplicate = await dev.execute(await dev.prepare({ type: 'PLAYER_CREATE', playerId: crypto.randomUUID(), displayName: ' kasia ' }));
    await dev.doCommand({ type: 'PLAYER_RENAME', playerId: id, displayName: 'Katarzyna', expectedPlayerRevision: 1 });
    const stale = await dev.execute(await dev.prepare({ type: 'PLAYER_ARCHIVE', playerId: id, expectedPlayerRevision: 1, reason: 'Powód' }));
    await dev.doCommand({ type: 'PLAYER_ARCHIVE', playerId: id, expectedPlayerRevision: 2, reason: 'Powód' });
    await dev.doCommand({ type: 'PLAYER_REACTIVATE', playerId: id, expectedPlayerRevision: 3 });
    await dev.settled();
    await dev.cashControl('AFTER_GAME', 2300, dev.ids.session);
    await dev.doCommand({ type: 'SETTING_CHANGE', key: 'finance.startingLimitCents', value: 1200, expectedSettingRevision: 1 });
    const data = await dev.image();
    const original = data.chipSets![0] as { id: string; colors: { denominationCents: number }[] };
    const colors = original.colors.map((row, i) => ({ ...row, denominationCents: i === 0 ? 6 : row.denominationCents }));
    await dev.doCommand({ type: 'CHIP_SET_VERSION_CREATE', previousVersionId: original.id, colors, reason: 'Zmiana nominału' });
    const versions = await dev.image();
    const added = { ...colors[0]!, colorId: crypto.randomUUID(), denominationCents: 25, displayName: 'Zielony' };
    const newVersion = (versions.chipSets! as typeof original[]).find(row => row.id !== original.id)!;
    await dev.doCommand({ type: 'CHIP_SET_VERSION_CREATE', previousVersionId: newVersion.id,
      colors: [{ ...colors[0], status: 'DISABLED' }, { ...colors[1], status: 'ARCHIVED', archivedAt: new Date().toISOString() }, added],
      reason: 'Wymiana konfiguracji' });
    const archived = await dev.image();
    const previous = (archived.chipSets! as { id: string; version: number }[]).find(row => row.version === 3)!;
    await dev.doCommand({ type: 'CHIP_SET_VERSION_CREATE', previousVersionId: previous.id,
      colors: [colors[0], (archived.chipSets! as (typeof original & { version: number })[]).find(row => row.version === 3)!.colors[1], added],
      reason: 'Reaktywacja' });
    return { id, duplicate, stale, original, versions, archived, data, reactivated: await dev.image() };
  });
  expect(result.duplicate).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.stale).toEqual({ error: 'REVISION_CONFLICT' });
  expect(result.versions.players).toContainEqual(expect.objectContaining({ id: result.id, status: 'ACTIVE', revision: 4, displayName: 'Katarzyna' }));
  expect(result.versions.chipSets).toEqual(expect.arrayContaining([
    result.original, expect.objectContaining({ previousVersionId: result.original.id, version: 2 }),
  ]));
  expect(result.versions.metadata).toMatchObject([{ safetyGates: { chipInventoryRequired: false } }]);
  expect(result.archived.metadata).toMatchObject([{ safetyGates: { chipInventoryRequired: false } }]);
  expect(result.reactivated.metadata).toMatchObject([{ safetyGates: { chipInventoryRequired: true } }]);
  for (const table of ['gameRevisions', 'ledgerTransactions', 'ledgerEntries', 'chipMovements'])
    expect(result.reactivated[table]).toEqual(result.data[table]);
});

test('AS07 T4 full stock changes need no inventory; uncertainty retains recovery and blocks another change', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const before = await dev.image();
    const add = { type: 'CHIP_STOCK_CHANGE', versionId: ids.set, action: 'STOCK_ADD', reason: 'Przeliczono nowe żetony',
      counts: [{ colorId: ids.red, quantity: 20, source: 'EXTERNAL', destination: 'AVAILABLE' }] };
    const command = await dev.prepare(add);
    await dev.execute(command);
    await dev.commitFull();
    const replay = await dev.execute(command);
    await dev.doCommand({ ...add, action: 'STOCK_REMOVE',
      counts: [{ colorId: ids.red, quantity: 5, source: 'AVAILABLE', destination: 'EXTERNAL' }] });
    await dev.commitFull();
    const full = await dev.image();
    await dev.doCommand(add);
    const intent = await dev.active();
    await dev.execute(await dev.prepare({ type: 'RECOVERY_OBSERVE', intentId: intent.id,
      scope: { kind: 'ORIGINAL', intentId: intent.id }, observation: dev.observation(intent.plan, 'UNKNOWN') }));
    const refused = await dev.execute(await dev.prepare(add));
    return { before, full, replay, refused, after: await dev.image() };
  });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.full.metadata).toMatchObject([{ safetyGates: { chipInventoryRequired: false } }]);
  expect(result.full.chipMovements).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'STOCK_ADD', quantity: 20 }), expect.objectContaining({ type: 'STOCK_REMOVE', quantity: 5 }),
  ]));
  expect(result.full.chipMovements).toHaveLength(result.before.chipMovements!.length + 2);
  expect(result.full.chipInventories).toEqual(result.before.chipInventories);
  expect(result.refused).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.after.operationIntents).toContainEqual(expect.objectContaining({ status: 'RECOVERY_REQUIRED' }));
  expect(result.after.chipMovements).toEqual(result.full.chipMovements);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
});

test('G03 CR08 refuses an alleged outside owner and preserves the cash lock', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    const controlId = await dev.cashControl('MANUAL', 2110);
    const before = await dev.image();
    const reference = { kind: 'CASH_RECONCILIATION', id: controlId };
    const payload = { type: 'CASH_CONTROL_RESOLVE', stage: 'FOREIGN_CASH_RETURN',
      cause: 'CR08', controlId, reason: 'Obca gotówka', evidence: { batchId: crypto.randomUUID(),
        references: [reference], facts: [{ kind: 'FOREIGN_CASH', playerId: null, factId: crypto.randomUUID(),
          amountCents: 10, occurredAt: null, observedAt: new Date().toISOString(), basis: 'Operator wskazał właściciela',
          referenceIds: [reference] }] } };
    const request = await dev.prepare(payload);
    const refusal = await dev.execute(request);
    const replay = await dev.execute(request);
    const record = await dev.execute(await dev.prepare({ ...payload, stage: 'RECORD_COMMITTED' }));
    const final = await dev.execute(await dev.prepare({ type: 'CASH_CONTROL_RESOLVE', stage: 'FINAL_RECONCILED', cause: 'CR08',
      reason: 'Obca gotówka', controlId, evidence: null }));
    const withdrawal = await dev.execute(await dev.prepare({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 10 }));
    return { before, after: await dev.image(), refusal, replay, record, final, withdrawal, payload };
  });
  expect(result.refusal).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.replay).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.record).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.final).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.withdrawal).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.after).toEqual(result.before);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev04));
  const recovered = await page.evaluate(async (payload) => {
    const dev = window.dev04;
    const refusal = await dev.execute(await dev.prepare(payload));
    return { refusal, image: await dev.image() };
  }, result.payload);
  expect(recovered.refusal).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(recovered.image).toEqual(result.before);
});

test('G06 resumes after a partial recovery step and posts only the observed withdrawal once', async ({ page }) => {
  const pending = await page.evaluate(async () => {
    const dev = window.dev04;
    await dev.setup();
    await dev.cashControl('MANUAL', 2100);
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: dev.ids.alice, requestedCents: 80 });
    const intent = await dev.active();
    const original = dev.observation(intent.plan, 'PARTIAL');
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: original });
    const stepId = crypto.randomUUID();
    await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, stepId, action: 'FINISH', reason: 'Pozostała wypłata' });
    const step = (await dev.active()).recoverySteps[0]!;
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId,
      observation: dev.observation(step.plannedEffect, 'UNKNOWN') });
    const before = await dev.image();
    const refusal = await dev.execute(await dev.prepare({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id,
      stepId: crypto.randomUUID(), action: 'FINISH', reason: 'Nieustalony skutek' }));
    const unchanged = await dev.image();
    const observation = dev.observation(step.plannedEffect, 'PARTIAL');
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId, observation });
    return { before, unchanged, refusal, durable: await dev.image() };
  });
  expect(pending.refusal).toEqual({ error: 'VALIDATION_FAILED' });
  expect(pending.unchanged).toEqual(pending.before);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev04));
  const result = await page.evaluate(async () => {
    const dev = window.dev04;
    const before = await dev.image(), intent = await dev.active();
    const stepId = crypto.randomUUID();
    await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, stepId, action: 'FINISH', reason: 'Pozostało 20' });
    const step = (await dev.active()).recoverySteps[1]!;
    const obs = dev.observation(step.plannedEffect, 'PARTIAL');
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId, observation: obs });
    const latest = await dev.active();
    const payload = { type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL',
      selectedObservations: latest.selectedObservations, reason: 'Wypłacono łącznie 70' };
    const stale = latest.selectedObservations.map((selection) => selection.scope.kind === 'STEP' &&
      selection.scope.stepId !== stepId ? { ...selection, observationId: intent.recoverySteps[0]!.observations[0]!.observationId } : selection);
    const refusal = await dev.execute(await dev.prepare({ ...payload, selectedObservations: stale }));
    const input = await dev.prepare(payload);
    const receipt = await dev.execute(input);
    const booked = await dev.image();
    const replay = await dev.execute(input);
    return { before, step, refusal, receipt, replay, booked, after: await dev.image() };
  });
  expect(result.before).toEqual(pending.durable);
  expect(result.step.plannedEffect.cashOutCents).toBe(20);
  expect(result.refusal).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.receipt).toMatchObject({ status: 'COMMITTED' });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.after).toEqual(result.booked);
  expect(result.after.operationIntents).toMatchObject([{ status: 'RESOLVED_PARTIAL',
    resolutionEvidence: { cashOutCents: 70, cashAssignments: [{ amountCents: 40 }, { amountCents: 20 }, { amountCents: 10 }] } }]);
  expect(result.after.ledgerTransactions).toHaveLength(3);
  expect(result.after.ledgerEntries!.slice().filter((row: unknown) =>
    Math.abs((row as { signedAmountCents: number }).signedAmountCents) === 70)).toHaveLength(2);
});

test('G08 cancels after exchange using the verified session mix and independent funding closures', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.start();
    const earlierInventory = await dev.inventory(ids.session, 200, 100);
    await dev.doCommand({ type: 'CHIP_EXCHANGE', sessionId: ids.session, playerId: ids.alice,
      returned: [{ colorId: ids.red, quantity: 2 }], issued: [{ colorId: ids.blue, quantity: 1 }] });
    await dev.commitFull();
    const cashReconciliationId = await dev.cashControl('MANUAL', 2300, ids.session);
    const chipInventoryId = await dev.inventory(ids.session, 198, 101);
    const before = await dev.image();
    const sources = (before.operationIntents as { terminalFundingEvents: { playerId: string; fundingId: string }[] }[])
      .flatMap((intent) => intent.terminalFundingEvents);
    const payload = { type: 'GAME_CANCELLATION', sessionId: ids.session, reason: 'Anulowanie po wymianie',
      returnedChips: [{ colorId: ids.red, quantity: 198 }, { colorId: ids.blue, quantity: 101 }],
      refundChoices: sources.map((row) => ({ fundingId: row.fundingId, action: row.playerId === ids.alice ? 'REFUND' : 'KEEP' })) };
    const wrongMix = await dev.execute(await dev.prepare({ ...payload,
      returnedChips: [{ colorId: ids.red, quantity: 200 }, { colorId: ids.blue, quantity: 100 }] }));
    const unchanged = await dev.image();
    await dev.doCommand(payload);
    const intent = await dev.active();
    const part = dev.observation(intent.plan, 'PARTIAL');
    for (const move of part.chipMovements!) move.quantity = Math.floor(move.quantity / 2);
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: part });
    const incomplete = await dev.execute(await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: intent.id,
      action: 'COMMIT_PARTIAL', reason: 'Brakuje części zwrotu', selectedObservations: (await dev.active()).selectedObservations }));
    const stepId = crypto.randomUUID();
    await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, stepId, action: 'FINISH', reason: 'Pozostały żetony i gotówka' });
    const step = (await dev.active()).recoverySteps[0]!;
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId, observation: dev.observation(step.plannedEffect) });
    const finish = await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_FULL',
      reason: 'Potwierdzono cały zwrot', selectedObservations: (await dev.active()).selectedObservations });
    await dev.execute(finish);
    const closed = await dev.image();
    const replay = await dev.execute(finish);
    return { ids, earlierInventory, chipInventoryId, cashReconciliationId, before, wrongMix, unchanged, intent, closed, replay, incomplete, step, after: await dev.image() };
  });
  expect(result.wrongMix).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.unchanged).toEqual(result.before);
  expect(result.incomplete).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.step.plannedEffect).toMatchObject({ cashOutCents: 100,
    chipMovements: expect.arrayContaining([expect.objectContaining({ colorId: result.ids.red, quantity: 99 }),
      expect.objectContaining({ colorId: result.ids.blue, quantity: 51 })]) });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.after).toEqual(result.closed);
  expect(result.after.games).toEqual([]);
  expect(result.after.chipMovements).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'CANCELLATION_RETURN', chipColorId: result.ids.red, quantity: 198, playerId: null, transactionId: null }),
    expect.objectContaining({ type: 'CANCELLATION_RETURN', chipColorId: result.ids.blue, quantity: 101, playerId: null, transactionId: null }),
  ]));
  const terminal = (result.after.operationIntents as typeof result.intent[]).find(({ id }) => id === result.intent.id)!;
  expect(terminal.fundingClosures).toEqual(expect.arrayContaining([
    expect.objectContaining({ action: 'REFUND', refundedCashCents: 200, movementIds: [] }),
    expect.objectContaining({ action: 'KEEP', refundedCashCents: 0, movementIds: [] }),
  ]));
  expect(new Set(terminal.fundingClosures.flatMap(({ transactionIds }) => transactionIds)).size).toBe(2);
  expect(result.chipInventoryId).not.toBe(result.earlierInventory);
  expect(result.after.auditEvents).toContainEqual(expect.objectContaining({ receipt: null,
    payload: expect.objectContaining({ action: 'SESSION_CANCELLED', fundingClosures: terminal.fundingClosures,
      chipInventoryId: result.chipInventoryId, cashReconciliationId: result.cashReconciliationId,
      movementIds: terminal.committedMovementIds }) }));
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev04));
  const later = await page.evaluate(async (gameDate) => {
    const dev = window.dev04;
    const sessionId = crypto.randomUUID(), gameId = crypto.randomUUID();
    await dev.cashControl('BEFORE_GAME', 2100);
    await dev.doCommand({ type: 'SESSION_CREATE', gameDate, gameId, sessionId });
    await dev.doCommand({ type: 'SESSION_PLAYER_ADD', sessionId, playerId: dev.ids.alice });
    const participant = (await dev.image()).gameParticipants![0] as { id: string };
    return dev.doCommand({ type: 'SESSION_PLAYER_REMOVE', sessionId, participantId: participant.id, refundChoices: [] });
  }, date);
  expect(later).toMatchObject({ status: 'COMMITTED' });
});

for (const action of ['REPLACE', 'REMOVE'] as const) {
  test(`U02 refuses ${action} in a metadata correction and preserves the entire database`, async ({ page }) => {
    const result = await page.evaluate(async (action) => {
      const dev = window.dev04;
      await dev.setup();
      await dev.settled();
      await dev.cashControl('AFTER_GAME', 2300, dev.ids.session);
      const baseline = await dev.image();
      const base = baseline.gameRevisions![0] as { id: string; snapshot: { fundingEvents: Record<string, unknown>[] } };
      const source = base.snapshot.fundingEvents[0]!;
      const gameId = dev.ids.game;
      const mode = 'METADATA_ONLY';
      const reason = 'Zmiana danych finansowych';
      await dev.doCommand({ type: 'CORRECTION_START', gameId, baseRevisionId: base.id, mode, reason });
      const before = await dev.image();
      const draft = (before.gameDrafts![0] as { payload: object }).payload;
      const { playerId, type, cashReceivedCents, cashReturnedCents, reserveUsedCents, cashAddedToReserveCents,
        allocatedCents, issuedChips } = source;
      const change = { action, previousFundingId: source.fundingId, ...(action === 'REPLACE' && {
        values: { playerId, type, cashReceivedCents, cashReturnedCents, reserveUsedCents, cashAddedToReserveCents,
          allocatedCents, issuedChips, evidence: [] },
      }) };
      const refusals = [];
      for (const proposal of [
        { gameDate: null, participants: [], funding: [change] },
        { gameDate: null, participants: [{ playerId, finalChips: null }], funding: [] },
      ]) {
        refusals.push(await dev.execute(await dev.prepare({ type: 'DRAFT_SAVE_CORRECTION', gameId, draft: { ...draft, proposal } })));
        refusals.push(await dev.execute(await dev.prepare({ type: 'CORRECTION', gameId, baseRevisionId: base.id, mode, reason, proposal })));
      }
      return { before, refusals, after: await dev.image() };
    }, action);
    expect(result.refusals).toEqual(Array.from({ length: 4 }, () => ({ error: 'VALIDATION_FAILED' })));
    expect(result.after).toEqual(result.before);
  });
}

test('R01–R03 multiple redemptions, reserve rebuy and settlement preserve cent and color totals', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup(true);
    const roster = await dev.start(ids.game, ids.session, 3100, true);
    const redeem = async (playerId: typeof ids.alice, returnMode: string, colorId: typeof ids.red, quantity: number) => {
      await dev.doCommand({ type: 'CHIP_REDEMPTION', sessionId: ids.session, playerId, playerConsentConfirmed: true,
        returnMode, returnedChips: [{ colorId, quantity }] });
      await dev.commitFull();
    };
    await redeem(ids.alice, 'PARTIAL', ids.red, 30);
    const allocation = await dev.allocation('REBUY', ids.alice, 100, 100);
    await dev.doCommand({ type: 'REBUY', sessionId: ids.session, participantId: roster.find((row) => row.playerId === ids.alice)!.id,
      requestedCents: 100, source: 'RESERVE', allocation });
    await dev.commitFull();
    await redeem(ids.alice, 'PARTIAL', ids.red, 225);
    await redeem(ids.carol, 'FULL', ids.blue, 10);
    const before = await dev.image();
    const eligible = await dev.pendingRedemptionBackups();
    const invalid = await dev.execute(await dev.prepare({ type: 'REBUY', sessionId: ids.session,
      participantId: roster.find((row) => row.playerId === ids.carol)!.id, requestedCents: 100, source: 'RESERVE', allocation }));
    const cancellation = await dev.execute(await dev.prepare({ type: 'GAME_CANCELLATION', sessionId: ids.session,
      reason: 'Próba anulowania', returnedChips: [], refundChoices: [] }));
    const withoutWrites = await dev.image();
    await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
    await dev.inventory(ids.session, 65, 140);
    await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: ids.session,
      counts: roster.filter((row) => row.playerId !== ids.carol).map(({ id: participantId, playerId }) => ({
        participantId, counts: [{ colorId: ids.red, quantity: playerId === ids.alice ? 25 : 40 },
          { colorId: ids.blue, quantity: playerId === ids.alice ? 50 : 90 }],
      })) });
    await dev.commitFull();
    const after = await dev.image();
    const baseRevisionId = (after.gameRevisions![0] as { id: string }).id;
    await dev.cashControl('AFTER_GAME', 3300, ids.session);
    await dev.doCommand({ type: 'CORRECTION_START', gameId: ids.game, baseRevisionId,
      mode: 'METADATA_ONLY', reason: 'Skorygowano datę' });
    const draft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
    const proposal = { gameDate: '2026-12-03', participants: [], funding: [] };
    await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId: ids.game, draft: { ...draft, proposal } });
    const correction = await dev.prepare({ type: 'CORRECTION', gameId: ids.game, baseRevisionId,
      mode: 'METADATA_ONLY', reason: 'Skorygowano datę', proposal });
    const corrected = await dev.execute(correction);
    const replay = await dev.execute(correction);
    const autoAfterCorrection = await dev.pendingRedemptionBackups();
    return { before, withoutWrites, invalid, cancellation, eligible, after, ids, corrected, replay, autoAfterCorrection,
      afterCorrection: await dev.image() };
  });
  expect(result.invalid).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.cancellation).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.withoutWrites).toEqual(result.before);
  expect(result.eligible).toHaveLength(3);
  expect(result.eligible.every((item) => item.kind === 'OPERATING')).toBe(true);
  expect(result.after.gameRevisions).toMatchObject([{ snapshot: {
    totals: { participantCount: 3, redemptionValueCents: 1375, redemptionCount: 3, totalContributionCents: 3100,
      finalValueCents: 1725, netContributionCents: 1725, netResultCents: 0 },
    participants: [
      expect.objectContaining({ playerId: result.ids.alice, netContributionCents: -175, netResultCents: 800 }),
      expect.objectContaining({ playerId: result.ids.bob, netResultCents: 100 }),
      expect.objectContaining({ playerId: result.ids.carol, finalValueCents: 0, netResultCents: -900,
        participation: expect.objectContaining({ status: 'EXITED' }) }),
    ],
  } }]);
  expect(result.corrected).toMatchObject({ status: 'COMMITTED' });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  const original = result.after.gameRevisions![0] as { id: string; snapshot: Record<string, unknown> };
  expect(result.afterCorrection.gameRevisions).toHaveLength(2);
  expect(result.afterCorrection.gameRevisions).toContainEqual(original);
  expect(result.afterCorrection.gameRevisions).toContainEqual(expect.objectContaining({
    previousRevisionId: original.id, snapshot: { ...original.snapshot, gameDate: '2026-12-03' },
  }));
  for (const table of ['ledgerTransactions', 'ledgerEntries', 'chipMovements', 'operationIntents', 'accounts', 'gameParticipants'] as const) {
    expect(result.afterCorrection[table]).toEqual(result.after[table]);
  }
  expect(result.autoAfterCorrection.map(({ backupId, source }) => ({ backupId, source })))
    .toEqual(result.eligible.map(({ backupId, source }) => ({ backupId, source })));
  const entries = result.after.ledgerEntries as { transactionId: string; accountId: string; signedAmountCents: number }[];
  const transactions = result.after.ledgerTransactions as {
    id: string; type: string; cashEffectType: string; businessRevision: number; playerId: string;
  }[];
  const accounts = result.after.accounts as { id: string; type: string; ownerId: string | null }[];
  const cash = accounts.find((row) => row.type === 'CASH')!;
  const pool = accounts.find((row) => row.type === 'GAME_POOL')!;
  expect(entries.filter((row) => row.accountId === cash.id).reduce((sum, row) => sum + row.signedAmountCents, 0)).toBe(3300);
  expect(transactions.filter((row) => row.type === 'RESERVE_TRANSFER').sort((a, b) => a.businessRevision - b.businessRevision)
    .map((tx) => {
      const postings = entries.filter((row) => row.transactionId === tx.id);
      const reserve = accounts.find((row) => row.type === 'PLAYER_RESERVE' && row.ownerId === tx.playerId)!;
      return { mode: tx.cashEffectType, postings: [pool.id, reserve.id].map((id) =>
        postings.find((row) => row.accountId === id)?.signedAmountCents) };
    })).toEqual([{ mode: 'NONE', postings: [150, -150] }, { mode: 'NONE', postings: [1125, -1125] }, { mode: 'NONE', postings: [100, -100] }]);
});

test('R03/R05/R06A zero exit, refusal routing, abort and retained AUTO identity after reload', async ({ page }) => {
  const saved = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup(true);
    await dev.start(ids.game, ids.session, 3100, true);
    const common = { type: 'CHIP_REDEMPTION', sessionId: ids.session, playerId: ids.carol, playerConsentConfirmed: true };
    const before = await dev.image();
    const last = await dev.execute(await dev.prepare({ ...common, returnMode: 'PARTIAL',
      returnedChips: [{ colorId: ids.red, quantity: 300 }, { colorId: ids.blue, quantity: 150 }] }));
    const wrongColor = await dev.execute(await dev.prepare({ ...common, returnMode: 'PARTIAL',
      returnedChips: [{ colorId: dev.randomId(), quantity: 1 }] }));
    const foreign = await dev.execute(await dev.prepare({ ...common, playerId: dev.randomId(), returnMode: 'EXIT_WITHOUT_CHIPS', zeroChipsConfirmed: true }));
    const request = await dev.prepare({ ...common, returnMode: 'EXIT_WITHOUT_CHIPS', zeroChipsConfirmed: true });
    const quota = await dev.execute(request, 'unknown');
    const abort = await dev.execute(request, 'abort');
    const afterRefusals = await dev.image();
    const replies = await Promise.all([dev.execute(request), dev.execute(request)]);
    const after = await dev.image();
    const two = await dev.execute(await dev.prepare({ ...common, playerId: ids.bob, returnMode: 'EXIT_WITHOUT_CHIPS', zeroChipsConfirmed: true }));
    const cancel = await dev.execute(await dev.prepare({ type: 'GAME_CANCELLATION', sessionId: ids.session,
      reason: 'Próba anulowania', returnedChips: [], refundChoices: [] }));
    return { before, last, wrongColor, foreign, quota, abort, afterRefusals, request, after, replies, two, cancel,
      afterRouting: await dev.image(), backup: await dev.pendingRedemptionBackups() };
  });
  for (const result of [saved.last, saved.wrongColor, saved.foreign, saved.two, saved.cancel]) expect(result).toHaveProperty('error');
  for (const route of [saved.last, saved.two]) expect(route).toMatchObject({
    nextCommands: ['COUNTING_START', 'GAME_SETTLEMENT'],
  });
  expect(saved.replies).toEqual(expect.arrayContaining([
    expect.objectContaining({ status: 'COMMITTED' }), expect.objectContaining({ status: 'ALREADY_COMMITTED' }),
  ]));
  expect(saved.quota).toEqual({ error: 'STORAGE_QUOTA_EXCEEDED' });
  expect(saved.abort).toEqual({ error: 'TRANSACTION_ABORTED' });
  expect(saved.afterRefusals).toEqual(saved.before);
  expect(saved.afterRouting).toEqual(saved.after);
  for (const table of ['ledgerTransactions', 'ledgerEntries', 'chipMovements', 'operationIntents', 'accounts'] as const) {
    expect(saved.after[table]).toEqual(saved.before[table]);
  }
  expect(saved.after.gameParticipants).toContainEqual(expect.objectContaining({ status: 'EXITED',
    exitEvidence: { kind: 'EXIT_WITHOUT_CHIPS', auditEventId: saved.request.command.commandId } }));
  expect(saved.backup).toMatchObject([{ backupId: saved.request.command.commandId, trigger: 'AUTO', kind: 'OPERATING' }]);
  await page.reload();
  const recovered = await page.evaluate(async (request) => ({ reply: await window.dev04.executePublic(request),
    image: await window.dev04.image(), backup: await window.dev04.pendingRedemptionBackups() }), saved.request);
  expect(recovered.reply).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: { phase: 'NON_PHYSICAL' } } });
  expect(recovered.reply).not.toHaveProperty('instruction');
  expect(recovered.image).toEqual(saved.after);
  expect(recovered.backup).toEqual(saved.backup);
  const final = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    const controlId = dev.randomId();
    await dev.doCommand({ type: 'CASH_CONTROL_START', controlId, sessionId: ids.session, trigger: 'MANUAL' });
    const deferred = await dev.pendingRedemptionBackups();
    await dev.doCommand({ type: 'CASH_COUNT_RECORD', controlId, observationId: dev.randomId(),
      count: { kind: 'TOTAL', totalCents: 3300 }, reason: null });
    const resumed = await dev.pendingRedemptionBackups();
    const members = (await dev.image()).gameParticipants as { id: string; status: string }[];
    await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
    await dev.inventory(ids.session, 300, 150);
    await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts: members.filter((row) => row.status === 'SELECTED')
      .map((row) => ({ participantId: row.id, counts: [{ colorId: ids.red, quantity: 150 }, { colorId: ids.blue, quantity: 75 }] })) });
    await dev.commitFull();
    return { image: await dev.image(), exited: ids.carol, deferred, resumed };
  });
  expect(final.deferred).toEqual([]);
  expect(final.resumed).toMatchObject([{ backupId: saved.request.command.commandId, source: saved.backup[0]!.source }]);
  expect(final.resumed[0]!.capture.technicalRevision).toBeGreaterThan(saved.backup[0]!.capture.technicalRevision);
  expect(final.image.gameRevisions).toMatchObject([{ snapshot: { redemptions: [], participants: expect.arrayContaining([
    expect.objectContaining({ playerId: final.exited, finalValueCents: 0, netResultCents: -1000, redemptionCount: 0,
      participation: expect.objectContaining({ status: 'EXITED',
        exitEvidence: { kind: 'EXIT_WITHOUT_CHIPS', auditEventId: saved.request.command.commandId } }) }),
  ]) } }]);
});

test('R04/R06A compensation and partial redemption preserve the AUTO obligation after process restart', async ({ page }, testInfo) => {
  expect(page.url()).toBe(route);
  const target = testInfo.outputPath('redemption-profile');
  const options = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const initial = await chromium.launchPersistentContext(target, options);
  const result = await (async () => {
    try {
      const current = await initial.newPage();
      await current.goto(route);
      await current.waitForFunction(() => Boolean(window.dev04));
      return await current.evaluate(async () => {
        const dev = window.dev04, { ids } = dev;
        await dev.setup(true);
        await dev.start(ids.game, ids.session, 3100, true);
        const command = { type: 'CHIP_REDEMPTION', sessionId: ids.session, playerId: ids.alice,
          playerConsentConfirmed: true, returnMode: 'FULL', returnedChips: [{ colorId: ids.red, quantity: 20 }] };
        const before = await dev.image();
        const partial = async () => {
          await dev.doCommand(command);
          const intent = await dev.active();
          const observed = dev.observation(intent.plan, 'PARTIAL');
          observed.chipMovements![0]!.quantity = 10;
          await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: observed });
          return { intent, selected: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: observed.observationId }] };
        };
        const first = await partial();
        const stepId = dev.randomId();
        const prepared = await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: first.intent.id, stepId,
          action: 'REVERSE_PHYSICAL', reason: 'Oddano rzeczywiście zwrócone żetony' });
        if (!('instruction' in prepared) || !prepared.instruction) throw new Error('Missing compensation step');
        const observation = dev.planConfirmation(prepared.instruction.planHash);
        await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: first.intent.id, stepId, observation });
        await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: first.intent.id, action: 'CANCEL_NO_NET_EFFECT',
          selectedObservations: [...first.selected, { scope: { kind: 'STEP', intentId: first.intent.id, stepId }, observationId: observation.observationId }],
          reason: 'Pełna kompensacja' });
        const compensated = await dev.image();
        const noBackups = await dev.pendingRedemptionBackups();
        const second = await partial();
        const unstable = await dev.pendingRedemptionBackups();
        const terminal = await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: second.intent.id, action: 'COMMIT_PARTIAL',
          selectedObservations: second.selected, reason: 'Rozliczono obserwowane ilości' });
        const committed = await dev.execute(terminal);
        const final = await dev.image();
        const [backup] = await dev.pendingRedemptionBackups();
        if (!backup) throw new Error('Missing AUTO obligation');
        const interrupted = await dev.seedBackupOutcome(backup.backupId, 'abort');
        const afterFailure = await dev.image();
        const afterFailureBackups = await dev.pendingRedemptionBackups();
        return { before, compensated, noBackups, unstable, final, backup, committed, terminal, interrupted, afterFailure, afterFailureBackups };
      });
    } finally { await initial.close(); }
  })();
  expect(result.compensated.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.compensated.chipMovements).toEqual(result.before.chipMovements);
  expect(result.noBackups).toEqual([]);
  expect(result.unstable).toEqual([]);
  expect(result.final.gameParticipants).toEqual(result.before.gameParticipants);
  expect(result.final.operationIntents).toContainEqual(expect.objectContaining({ status: 'RESOLVED_PARTIAL',
    terminalRedemption: expect.objectContaining({ returnMode: 'FULL', participationEnded: false, amountCents: 50 }) }));
  expect(result.committed).toMatchObject({ status: 'COMMITTED' });
  expect(result.interrupted).toBe('aborted');
  expect(result.afterFailure).toEqual(result.final);
  expect(result.afterFailureBackups).toEqual([result.backup]);
  const restarted = await chromium.launchPersistentContext(target, options);
  try {
    const current = await restarted.newPage();
    await current.goto(route);
    await current.waitForFunction(() => Boolean(window.dev04));
    const replay = await current.evaluate(async ({ terminal, backup }) => {
      const dev = window.dev04;
      const original = await dev.pendingRedemptionBackups();
      const reply = await dev.executePublic(terminal);
      const afterRetry = await dev.image();
      const readFailure = async (token: typeof backup.capture) => {
        try { await dev.pendingRedemptionBackups(token); return null; }
        catch (error) { return error instanceof Error && 'code' in error ? error.code : String(error); }
      };
      const token = await dev.currentToken();
      const unauthorized = await readFailure({ ...token, installationId: dev.randomId() });
      const staleGeneration = await readFailure({ ...token, dataGenerationId: dev.randomId() });
      const staleRevision = await readFailure({ ...token, technicalRevision: token.technicalRevision - 1 });
      await dev.seedBackupOutcome(backup.backupId, 'stale');
      const staleAck = await dev.pendingRedemptionBackups();
      await dev.seedBackupOutcome(backup.backupId, 'verified');
      return { original, reply, afterRetry, unauthorized, staleGeneration, staleRevision, staleAck,
        completed: await dev.pendingRedemptionBackups(), afterAck: await dev.image() };
    }, { terminal: result.terminal, backup: result.backup });
    expect(replay.original).toEqual([result.backup]);
    expect(replay.reply).toMatchObject({ response: { status: 'ALREADY_COMMITTED' } });
    expect(replay.reply).not.toHaveProperty('instruction');
    expect(replay.afterRetry).toEqual(result.final);
    expect(replay.unauthorized).toBe('REVISION_CONFLICT');
    expect(replay.staleGeneration).toBe('REVISION_CONFLICT');
    expect(replay.staleRevision).toBe('REVISION_CONFLICT');
    expect(replay.staleAck).toMatchObject([{ backupId: result.backup.backupId, source: result.backup.source }]);
    expect(replay.completed).toEqual([]);
    for (const table of ['ledgerTransactions', 'ledgerEntries', 'chipMovements', 'operationIntents'] as const) {
      expect(replay.afterAck[table]).toEqual(result.final[table]);
    }
  } finally { await restarted.close(); }
});
