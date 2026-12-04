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

test('G01 initializes atomically, enforces before-game control and rejects stale allocation', async ({ page }) => {
  const result = await page.evaluate(async (gameDate) => {
    const dev = window.dev04, { ids } = dev;
    const stages = await dev.setup();
    const before = await dev.image();
    const missing = await dev.execute(await dev.prepare({ type: 'SESSION_CREATE', gameDate, gameId: ids.game, sessionId: ids.session }));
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
  expect(result.missing).toEqual({ error: 'CASH_MISMATCH' });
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
    return dev.image();
  });
  expect(result.games).toMatchObject([{ status: 'IN_PROGRESS' }]);
  expect(result.ledgerTransactions).toHaveLength(7);
  const intents = result.operationIntents as { terminalFundingEvents: { cashReceivedCents: number; cashAddedToReserveCents: number;
    reserveUsedCents: number; allocatedCents: number }[] }[];
  expect(intents.flatMap((row) => row.terminalFundingEvents)).toEqual(expect.arrayContaining([
    expect.objectContaining({ cashReceivedCents: 103, cashAddedToReserveCents: 3, allocatedCents: 100 }),
    expect.objectContaining({ cashReceivedCents: 0, reserveUsedCents: 50, allocatedCents: 50 }),
  ]));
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
    return { before, cr04, tooEarly, stillShort, matched, after: await dev.image() };
  });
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
    return { bad, before, after: await dev.image(), incomplete };
  });
  expect(result.bad).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.incomplete).toEqual({ error: 'VALIDATION_FAILED' });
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
    const refused = await dev.execute(await dev.prepare({ type: 'INTENT_CANCEL', intentId: intent.id, reason: 'Nie wiadomo' }));
    const none = dev.observation(intent.plan, 'NONE');
    const scope = { kind: 'ORIGINAL', intentId: intent.id };
    await dev.doCommand({ type: 'RECOVERY_OBSERVE', intentId: intent.id, scope, observation: none });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'CANCEL_NO_NET_EFFECT',
      selectedObservations: [{ scope, observationId: none.observationId }], reason: 'Nie przekazano gotówki' });
    return { before, replay, unknown, refused, after: await dev.image() };
  }, original);
  expect(result.before).toEqual(original.state);
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.unknown).toMatchObject({ status: 'RECOVERY_REQUIRED' });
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
    await dev.doCommand({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, action: 'FINISH', stepId, reason: 'Dokończenie wypłaty' });
    const step = (await dev.active()).recoverySteps[0]!;
    const confirmed = dev.observation(step.plannedEffect);
    await dev.doCommand({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId, observation: confirmed });
    const chosen = [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: half.observationId },
      { scope: { kind: 'STEP', intentId: intent.id, stepId }, observationId: confirmed.observationId }];
    const incomplete = await dev.execute(await dev.prepare({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_FULL',
      selectedObservations: chosen.slice(0, 1), reason: 'Brak zakresu' }));
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_FULL',
      selectedObservations: chosen, reason: 'Wypłata w dwóch krokach' });
    return { step, incomplete, after: await dev.image() };
  });
  expect(result.step.plannedEffect.cashOutCents).toBe(40);
  expect(result.incomplete).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.after.operationIntents).toMatchObject([{ status: 'COMMITTED',
    resolutionEvidence: { cashOutCents: 80, cashAssignments: [{ amountCents: 40 }, { amountCents: 40 }] } }]);
  expect(result.after.ledgerTransactions).toHaveLength(3);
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
    await dev.inventory(ids.session, 200, 100);
    const counts = roster.map(({ id: participantId }) => ({ participantId,
      counts: [{ colorId: ids.red, quantity: 100 }, { colorId: ids.blue, quantity: 50 }] }));
    const invalid = structuredClone(counts);
    invalid[0]!.counts[0]!.quantity -= 2;
    invalid[0]!.counts[1]!.quantity += 1;
    const mismatched = await dev.execute(await dev.prepare({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts: invalid }));
    await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: ids.session, counts });
    await dev.commitFull();
    return { replay, mismatched, image: await dev.image() };
  });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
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
    return { original, reselected, before, after: await dev.image() };
  });
  expect(result.reselected.gameParticipants).toContainEqual(expect.objectContaining({ ...result.original, status: 'SELECTED' }));
  expect(result.after.games).toEqual([]);
  expect(result.after.gameParticipants).toEqual([]);
  expect(result.after.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.after.auditEvents).toContainEqual(expect.objectContaining({ payload: expect.objectContaining({ action: 'SESSION_CANCELLED' }) }));
});

test('G09 record-only correction redistributes reserves and preserves immutable history', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.settled();
    await dev.cashControl('AFTER_GAME', 2300, ids.session);
    const before = await dev.image();
    const baseRevisionId = (before.gameRevisions![0] as { id: string }).id;
    const gameId = ids.game;
    await dev.doCommand({ type: 'CORRECTION_START', gameId, baseRevisionId, mode: 'RECORD_CORRECTION', reason: 'Błąd przypisania' });
    const draft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
    const proposal = { gameDate: null, funding: [], participants: [
      { playerId: ids.alice, finalChips: [{ colorId: ids.red, quantity: 80 }, { colorId: ids.blue, quantity: 50 }] },
      { playerId: ids.bob, finalChips: [{ colorId: ids.red, quantity: 120 }, { colorId: ids.blue, quantity: 50 }] },
    ] };
    await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId, draft: { ...draft, proposal } });
    await dev.doCommand({ type: 'CORRECTION', gameId, baseRevisionId, mode: 'RECORD_CORRECTION', reason: 'Błąd przypisania', proposal });
    return { before, after: await dev.image() };
  });
  expect(result.after.gameRevisions).toHaveLength(2);
  expect(result.after.gameRevisions).toEqual(expect.arrayContaining(result.before.gameRevisions!));
  expect(result.after.ledgerTransactions).toHaveLength(result.before.ledgerTransactions!.length + 2);
  expect(result.after.chipMovements).toEqual(result.before.chipMovements);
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

test('G12 a second game still requires fresh cash control and needs no external backup', async ({ page }) => {
  const result = await page.evaluate(async (gameDate) => {
    const dev = window.dev04;
    await dev.setup();
    await dev.settled();
    const request = { type: 'SESSION_CREATE', gameId: crypto.randomUUID(), sessionId: crypto.randomUUID(), gameDate };
    const refusal = await dev.execute(await dev.prepare(request));
    await dev.cashControl('AFTER_GAME', 2300, dev.ids.session);
    const stale = await dev.execute(await dev.prepare(request));
    await dev.cashControl('BEFORE_GAME', 2300);
    const created = await dev.doCommand(request);
    return { refusal, stale, created, image: await dev.image() };
  }, date);
  expect(result.refusal).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.stale).toEqual({ error: 'CASH_MISMATCH' });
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
    return { before, after: await dev.image(), intent, retry };
  });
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

for (const effect of ['FULL', 'PARTIAL'] as const) {
  test(`G09 commits a ${effect} proven refund of existing surplus and commits metadata separately`, async ({ page }) => {
    const result = await page.evaluate(async (effect) => {
      const dev = window.dev04, { ids } = dev;
      await dev.setup();
      const roster = await dev.start();
      const allocation = await dev.allocation('REBUY', ids.alice, 103, 100);
      await dev.doCommand({ type: 'REBUY', sessionId: ids.session, participantId: roster.find((row) => row.playerId === ids.alice)!.id,
        requestedCents: 103, source: 'CASH', allocation });
      await dev.commitFull();
      await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
      await dev.inventory(ids.session, 220, 100);
      await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: ids.session,
        counts: roster.map(({ id: participantId, playerId }) => ({ participantId, counts: [
          { colorId: ids.red, quantity: playerId === ids.alice ? 120 : 100 }, { colorId: ids.blue, quantity: 50 }] })) });
      await dev.commitFull();
      await dev.cashControl('AFTER_GAME', 2403, ids.session);
      const before = await dev.image();
      const original = before.gameRevisions![0] as { id: string; snapshot: { fundingEvents: {
        fundingId: string; type: string; cashReceivedCents: number; reserveUsedCents: number; allocatedCents: number;
        issuedChips: { colorId: string; quantity: number }[] }[] } };
      const gameId = ids.game;
      const funding = original.snapshot.fundingEvents.find((row) => row.type === 'REBUY')!;
      const proposal = { gameDate: null, participants: [], funding: [{ action: 'REPLACE', previousFundingId: funding.fundingId,
        values: { playerId: ids.alice, type: 'REBUY', cashReceivedCents: 103, cashReturnedCents: 3, reserveUsedCents: 0,
          cashAddedToReserveCents: 0, allocatedCents: 100, issuedChips: funding.issuedChips, evidence: [] } }] };
      await dev.doCommand({ type: 'CORRECTION_START', gameId, baseRevisionId: original.id,
        mode: 'PHYSICAL_CORRECTION', reason: 'Zwrot nadwyżki' });
      const draft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
      const wrongHash = await dev.execute(await dev.prepare({ type: 'DRAFT_SAVE_CORRECTION', gameId,
        draft: { ...draft, baseSnapshotHash: '0'.repeat(64), proposal } }));
      await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId, draft: { ...draft, proposal } });
      const open = await dev.doCommand({ type: 'CORRECTION', gameId, baseRevisionId: original.id, mode: 'PHYSICAL_CORRECTION',
        reason: 'Zwrot nadwyżki', proposal });
      const pending = await dev.image();
      const intent = await dev.active();
      const observation = dev.observation(intent.plan, effect);
      await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation });
      if (effect === 'FULL') await dev.doCommand({ type: 'INTENT_COMMIT', intentId: intent.id });
      else await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL',
        selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: observation.observationId }],
        reason: 'Zwrócono tylko część nadwyżki' });
      const corrected = await dev.image();
      await dev.cashControl('CORRECTION', 2403 - observation.cashOutCents!, ids.session);
      const current = (corrected.games![0] as { currentRevisionId: string }).currentRevisionId;
      await dev.doCommand({ type: 'CORRECTION_START', gameId, baseRevisionId: current, mode: 'METADATA_ONLY', reason: 'Błąd daty' });
      const last = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
      const dateOnly = { gameDate: '2026-12-03', participants: [], funding: [] };
      await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId, draft: { ...last, proposal: dateOnly } });
      await dev.doCommand({ type: 'CORRECTION', gameId, baseRevisionId: current, mode: 'METADATA_ONLY',
        reason: 'Błąd daty', proposal: dateOnly });
      const after = await dev.image();
      if (effect === 'FULL') return { before, open, pending, corrected, wrongHash, intentId: intent.id, after, continuation: null };
      const revision = (after.games![0] as { currentRevisionId: string }).currentRevisionId;
      const snapshot = (after.gameRevisions!.find((row: unknown) => (row as { id: string }).id === revision) as typeof original).snapshot;
      const previous = snapshot.fundingEvents.find(({ type }) => type === 'REBUY')!;
      const residual = { ...proposal, funding: [{ ...proposal.funding[0]!, previousFundingId: previous.fundingId }] };
      await dev.doCommand({ type: 'CORRECTION_START', gameId, baseRevisionId: revision,
        mode: 'PHYSICAL_CORRECTION', reason: 'Pozostałe 2 grosze nadwyżki' });
      const residualDraft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
      await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId, draft: { ...residualDraft, proposal: residual } });
      await dev.doCommand({ type: 'CORRECTION', gameId, baseRevisionId: revision, mode: 'PHYSICAL_CORRECTION',
        reason: 'Pozostałe 2 grosze nadwyżki', proposal: residual });
      const continuation = await dev.active();
      await dev.commitFull();
      return { before, open, pending, corrected, wrongHash, intentId: intent.id, after, continuation,
        previousId: previous.fundingId, final: await dev.image() };
    }, effect);
    expect(result.wrongHash).toEqual({ error: 'VALIDATION_FAILED' });
    expect(result.open).toMatchObject({ status: 'COMMITTED', instruction: { plan: { cashOutCents: 3 } } });
    expect(result.pending.ledgerEntries).toEqual(result.before.ledgerEntries);
    expect(result.corrected.ledgerTransactions).toHaveLength(result.before.ledgerTransactions!.length + 3);
    expect(result.corrected.operationIntents).toContainEqual(expect.objectContaining({ id: result.intentId,
      status: effect === 'FULL' ? 'COMMITTED' : 'RESOLVED_PARTIAL',
      resolutionEvidence: expect.objectContaining({ cashOutCents: effect === 'FULL' ? 3 : 1 }) }));
    expect(result.corrected.gameRevisions).toContainEqual(expect.objectContaining({ revisionNumber: 2,
      snapshot: expect.objectContaining({ fundingEvents: expect.arrayContaining([expect.objectContaining({
        type: 'REBUY', cashReturnedCents: effect === 'FULL' ? 3 : 1, cashAddedToReserveCents: effect === 'FULL' ? 0 : 2,
      })]) }) }));
    expect(result.corrected.gameRevisions).toHaveLength(2);
    expect(result.corrected.gameRevisions).toEqual(expect.arrayContaining(result.before.gameRevisions!));
    expect(result.after.gameRevisions).toHaveLength(3);
    expect(result.after.ledgerEntries).toEqual(result.corrected.ledgerEntries);
    expect(result.after.games).toMatchObject([{ gameDate: '2026-12-03', revisionNumber: 3 }]);
    if (effect === 'PARTIAL') {
      expect(result.continuation?.plan.cashOutCents).toBe(2);
      expect(result.final?.gameRevisions).toContainEqual(expect.objectContaining({ revisionNumber: 4,
        snapshot: expect.objectContaining({ fundingEvents: expect.arrayContaining([expect.objectContaining({
          type: 'REBUY', cashReturnedCents: 3, cashAddedToReserveCents: 0,
          provenance: expect.objectContaining({ previousFundingId: result.previousId }),
        })]) }) }));
      expect(result.final?.ledgerTransactions).toHaveLength(result.after.ledgerTransactions!.length + 5);
    }
  });
}

test('G03 CR05 reverses an existing wrong withdrawal and stays locked until a fresh count', async ({ page }) => {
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
    await dev.doCommand({ type: 'CASH_CONTROL_RESOLVE', stage: 'RECORD_COMMITTED', cause: 'CR05', controlId,
      reason: 'Udokumentowana wypłata 50 gr', evidence });
    const recorded = await dev.image();
    const final = { type: 'CASH_CONTROL_RESOLVE', stage: 'FINAL_RECONCILED', cause: 'CR05', controlId, reason: 'Uzgodniono', evidence: null };
    const premature = await dev.execute(await dev.prepare(final));
    await dev.doCommand({ type: 'CASH_COUNT_RECORD', controlId, observationId: crypto.randomUUID(),
      count: { kind: 'TOTAL', totalCents: 2050 }, reason: null });
    await dev.doCommand(final);
    return { before, recorded, premature, after: await dev.image() };
  });
  expect(result.premature).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.recorded.metadata).toMatchObject([{ safetyGates: { cashCheckRequired: true } }]);
  expect(result.after.metadata).toMatchObject([{ safetyGates: { cashCheckRequired: false } }]);
  expect(result.after.ledgerTransactions).toHaveLength(result.before.ledgerTransactions!.length + 2);
  expect(result.after.ledgerEntries).toEqual(expect.arrayContaining(result.before.ledgerEntries!));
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
        await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation: dev.observation(intent.plan) });
        const terminal = await dev.prepare({ type: 'INTENT_COMMIT', intentId: intent.id });
        await dev.execute(terminal); // Deliberately discard the response before closing Chromium.
        return { terminal, prepare, image: await dev.image() };
      });
    } finally { await initial.close(); }
  })();
  const restarted = await chromium.launchPersistentContext(target, options);
  try {
    const current = await restarted.newPage();
    await current.goto(route);
    await current.waitForFunction(() => Boolean(window.dev04));
    expect(await current.evaluate(() => window.dev04.image())).toEqual(saved.image);
    const result = await current.evaluate(async ({ terminal, prepare }) => ({
      terminal: await window.dev04.executePublic(terminal), prepare: await window.dev04.executePublic(prepare), image: await window.dev04.image(),
    }), saved);
    expect(result.terminal).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: {
      phase: 'FINAL', transactionIds: [expect.any(String)], auditEventIds: [expect.any(String), expect.any(String)] } } });
    expect(result.prepare).toMatchObject({ response: { status: 'ALREADY_COMMITTED', result: {
      phase: 'PREPARED', transactionIds: [], movementIds: [] } } });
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
    await dev.doCommand({ type: 'SETTING_CHANGE', key: 'finance.startingLimitCents', value: 1200, expectedSettingRevision: 1 });
    const data = await dev.image();
    const original = data.chipSets![0] as { id: string; colors: { denominationCents: number }[] };
    const colors = original.colors.map((row, i) => ({ ...row, denominationCents: i === 0 ? 6 : row.denominationCents }));
    await dev.doCommand({ type: 'CHIP_SET_VERSION_CREATE', previousVersionId: original.id, colors, reason: 'Zmiana nominału' });
    const versions = await dev.image();
    return { id, duplicate, stale, original, versions };
  });
  expect(result.duplicate).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.stale).toEqual({ error: 'REVISION_CONFLICT' });
  expect(result.versions.players).toContainEqual(expect.objectContaining({ id: result.id, status: 'ACTIVE', revision: 4, displayName: 'Katarzyna' }));
  expect(result.versions.chipSets).toEqual(expect.arrayContaining([
    result.original, expect.objectContaining({ previousVersionId: result.original.id, version: 2 }),
  ]));
  expect(result.versions.metadata).toMatchObject([{ safetyGates: { chipInventoryRequired: true } }]);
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

test('G09 corrects evidenced gross funding and refuses correction after a dependent withdrawal', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    await dev.settled();
    await dev.cashControl('AFTER_GAME', 2300, ids.session);
    const before = await dev.image();
    const base = before.gameRevisions![0] as { id: string; snapshot: { fundingEvents: {
      fundingId: string; playerId: string; type: string; confirmedAt: string; cashReceivedCents: number; reserveUsedCents: number;
      cashReturnedCents: number; cashAddedToReserveCents: number; allocatedCents: number; issuedChips: { colorId: string; quantity: number }[];
      transactionIds: string[]; movementIds: string[];
    }[] } };
    const source = base.snapshot.fundingEvents.find(({ playerId }) => playerId === ids.alice)!;
    const values = { playerId: source.playerId, type: source.type, cashReceivedCents: 205, cashReturnedCents: 5,
      reserveUsedCents: source.reserveUsedCents, cashAddedToReserveCents: source.cashAddedToReserveCents,
      allocatedCents: source.allocatedCents, issuedChips: source.issuedChips };
    const { type: fundingType, ...assertedFields } = values;
    const evidence = [{ kind: 'MANUAL', statement: { ...assertedFields, gameId: ids.game, baseRevisionId: base.id,
      previousFundingId: source.fundingId, scope: 'FUNDING_CORRECTION', fundingType, confirmedByOperator: true,
      basis: 'Pokwitowanie przyjęcia 205 i zwrotu 5 do tej operacji', confirmedAt: new Date().toISOString(),
      actualConfirmedAt: source.confirmedAt } }];
    const mode = 'RECORD_CORRECTION';
    await dev.doCommand({ type: 'CORRECTION_START', gameId: ids.game, baseRevisionId: base.id, mode, reason: 'Skorygowane kwoty brutto' });
    const draft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
    const edit = async (proof: typeof evidence) => {
      const proposal = { gameDate: null, participants: [], funding: base.snapshot.fundingEvents.map(({ fundingId }) =>
        fundingId === source.fundingId ? { action: 'REPLACE', previousFundingId: fundingId, values: { ...values, evidence: proof } } :
          { action: 'KEEP', previousFundingId: fundingId }) };
      await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId: ids.game, draft: { ...draft, proposal } });
      return dev.prepare({ type: 'CORRECTION', gameId: ids.game, baseRevisionId: base.id, mode, reason: 'Skorygowane kwoty brutto', proposal });
    };
    const invalid = await edit([{ ...evidence[0]!, statement: { ...evidence[0]!.statement, playerId: ids.bob } }]);
    const invalidBefore = await dev.image();
    const refusedProof = await dev.execute(invalid);
    const invalidAfter = await dev.image();
    const request = await edit(evidence);
    const beforeFault = await dev.image();
    const fault = await dev.execute(request, 'abort');
    const afterFault = await dev.image();
    const commit = await dev.execute(request);
    const corrected = await dev.image();
    const replay = await dev.execute(request);
    const replayImage = await dev.image();
    const current = (corrected.games![0] as { currentRevisionId: string }).currentRevisionId;
    await dev.cashControl('CORRECTION', 2300, ids.session);
    await dev.doCommand({ type: 'CASH_WITHDRAWAL', playerId: ids.alice, requestedCents: 10 });
    await dev.commitFull();
    const dependentBefore = await dev.image();
    const refusedLater = await dev.execute(await dev.prepare({ type: 'CORRECTION_START', gameId: ids.game, baseRevisionId: current,
      mode, reason: 'Późniejsza wypłata z rezerwy uczestnika' }));
    const afterRefusal = await dev.image();
    const laterGame = dev.randomId(), laterSession = dev.randomId();
    await dev.start(laterGame, laterSession, 2290);
    await dev.cashControl('MANUAL', 2490, laterSession);
    await dev.inventory(laterSession, 200, 100);
    const laterFunding = ((await dev.image()).operationIntents as { sessionId: string; terminalFundingEvents: { fundingId: string }[] }[])
      .filter(({ sessionId }) => sessionId === laterSession).flatMap(({ terminalFundingEvents }) => terminalFundingEvents);
    await dev.doCommand({ type: 'GAME_CANCELLATION', sessionId: laterSession, reason: 'Anulowano kolejną rozpoczętą grę',
      returnedChips: [{ colorId: ids.red, quantity: 200 }, { colorId: ids.blue, quantity: 100 }],
      refundChoices: laterFunding.map(({ fundingId }) => ({ fundingId, action: 'KEEP' })) });
    await dev.commitFull();
    await dev.cashControl('MANUAL', 2490);
    const cancelledBefore = await dev.image();
    const refusedAfterCancellation = await dev.execute(await dev.prepare({ type: 'CORRECTION_START', gameId: ids.game,
      baseRevisionId: current, mode, reason: 'Po rozpoczęciu i anulowaniu kolejnej gry' }));
    return { before, source, invalidBefore, invalidAfter, refusedProof, beforeFault, fault, afterFault, commit, corrected, replay, replayImage,
      dependentBefore, refusedLater, afterRefusal, cancelledBefore, refusedAfterCancellation, final: await dev.image() };
  });
  expect(result.refusedProof).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.invalidAfter).toEqual(result.invalidBefore);
  expect(result.fault).not.toMatchObject({ status: 'COMMITTED' });
  expect(result.afterFault).toEqual(result.beforeFault);
  expect(result.commit).toMatchObject({ status: 'COMMITTED' });
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.replayImage).toEqual(result.corrected);
  expect(result.corrected.operationIntents).toEqual(result.before.operationIntents);
  expect(result.corrected.chipMovements).toEqual(result.before.chipMovements);
  expect(result.corrected.gameRevisions).toContainEqual(result.before.gameRevisions![0]);
  const revision = (result.corrected.gameRevisions as { revisionNumber: number; snapshot: { fundingEvents: { fundingId: string }[] } }[])
    .find(({ revisionNumber }) => revisionNumber === 2)!;
  expect(revision.snapshot.fundingEvents).not.toContainEqual(expect.objectContaining({ fundingId: result.source.fundingId }));
  expect(revision.snapshot.fundingEvents).toContainEqual(expect.objectContaining({ cashReceivedCents: 205, cashReturnedCents: 5,
    movementIds: result.source.movementIds,
    provenance: expect.objectContaining({ kind: 'CORRECTED', previousFundingId: result.source.fundingId, physicalIntentId: null }) }));
  expect(result.corrected.ledgerTransactions).toHaveLength(result.before.ledgerTransactions!.length + 5);
  expect(result.refusedLater).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.afterRefusal).toEqual(result.dependentBefore);
  expect(result.cancelledBefore.games).toHaveLength(1);
  expect(result.refusedAfterCancellation).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.final).toEqual(result.cancelledBefore);
});

test('FINAL-A rebooks two evidenced reserve issues with no cash or stock change', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const roster = await dev.start();
    for (const requestedCents of [10, 30, 20]) {
      const allocation = await dev.allocation('REBUY', ids.bob, requestedCents, requestedCents);
      await dev.doCommand({ type: 'REBUY', sessionId: ids.session, source: 'RESERVE', requestedCents, allocation,
        participantId: roster.find((row) => row.playerId === ids.bob)!.id });
      await dev.commitFull();
    }
    await dev.doCommand({ type: 'COUNTING_START', sessionId: ids.session });
    await dev.inventory(ids.session, 212, 100);
    await dev.doCommand({ type: 'GAME_SETTLEMENT', sessionId: ids.session,
      counts: roster.map(({ id: participantId, playerId }) => ({ participantId, counts: [
        { colorId: ids.red, quantity: playerId === ids.bob ? 112 : 100 }, { colorId: ids.blue, quantity: 50 }] })) });
    await dev.commitFull();
    await dev.cashControl('AFTER_GAME', 2300, ids.session);
    const before = await dev.image();
    const base = before.gameRevisions![0] as { id: string; snapshot: { fundingEvents: {
      fundingId: string; playerId: string; type: string; allocatedCents: number; movementIds: string[];
    }[] } };
    const mode = 'RECORD_CORRECTION';
    const reason = 'Korekta dwóch udokumentowanych wydań z rezerwy';
    await dev.doCommand({ type: 'CORRECTION_START', gameId: ids.game, baseRevisionId: base.id, mode, reason });
    const draft = ((await dev.image()).gameDrafts![0] as { payload: object }).payload;
    const funding = base.snapshot.fundingEvents.map((original) => {
      const previousFundingId = original.fundingId;
      if (original.type !== 'REBUY' || original.allocatedCents === 10) return { action: 'KEEP', previousFundingId };
      const allocatedCents = original.allocatedCents === 30 ? 20 : 30;
      const amounts = { allocatedCents, reserveUsedCents: allocatedCents, cashReceivedCents: 0, cashReturnedCents: 0,
        cashAddedToReserveCents: 0, issuedChips: [{ colorId: ids.red, quantity: allocatedCents / 5 }] };
      return { action: 'REPLACE', previousFundingId, values: { ...amounts, playerId: ids.bob, type: 'REBUY',
        evidence: [{ kind: 'MANUAL', statement: { ...amounts, scope: 'FUNDING_CORRECTION', gameId: ids.game,
          baseRevisionId: base.id, previousFundingId, playerId: ids.bob, fundingType: 'REBUY',
          confirmedAt: new Date().toISOString(), actualConfirmedAt: null, confirmedByOperator: true,
          basis: 'Pokwitowanie wydania przypisane do tego dokupienia' } }] } };
    });
    const edit = async (rows: typeof funding) => {
      const proposal = { gameDate: null, participants: [], funding: rows };
      await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId: ids.game, draft: { ...draft, proposal } });
      return dev.prepare({ type: 'CORRECTION', gameId: ids.game, baseRevisionId: base.id, mode, reason, proposal });
    };
    const missing = await edit(funding.map((row) => row.values ? { ...row, values: { ...row.values, evidence: [] } } : row));
    const beforeRefusal = await dev.image();
    const refusal = await dev.execute(missing);
    const afterRefusal = await dev.image();
    const single = await edit(funding.map((row) => row.values?.allocatedCents === 30
      ? { action: 'KEEP', previousFundingId: row.previousFundingId } : row));
    const singleBefore = await dev.image();
    const singleRefusal = await dev.execute(single);
    const singleAfter = await dev.image();
    const stale = await edit(funding);
    await dev.doCommand({ type: 'DRAFT_SAVE_CORRECTION', gameId: ids.game,
      draft: { ...draft, reason: 'Inna wersja szkicu', proposal: { gameDate: null, participants: [], funding } } });
    const casBefore = await dev.image();
    const cas = await dev.execute(stale);
    const casAfter = await dev.image();
    const request = await edit(funding);
    const result = await dev.execute(request);
    const committed = await dev.image();
    const replay = await dev.execute(request);
    return { before, base, result, refusal, beforeRefusal, afterRefusal, cas, casBefore, casAfter, committed, replay, singleBefore, singleRefusal, singleAfter,
      after: await dev.image(), ids };
  });
  expect(result.refusal).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.afterRefusal).toEqual(result.beforeRefusal);
  expect(result.singleRefusal).toEqual({ error: 'VALIDATION_FAILED' });
  expect(result.singleAfter).toEqual(result.singleBefore);
  expect(result.cas).toEqual({ error: 'REVISION_CONFLICT' });
  expect(result.casAfter).toEqual(result.casBefore);
  expect(result.result).toMatchObject({ status: 'COMMITTED' });
  expect(result.result).not.toHaveProperty('instruction');
  expect(result.replay).toMatchObject({ status: 'ALREADY_COMMITTED' });
  expect(result.after).toEqual(result.committed);
  expect(result.after.operationIntents).toEqual(result.before.operationIntents);
  const versions = result.after.gameRevisions as (typeof result.base & { revisionNumber: number })[];
  expect(versions).toContainEqual(result.before.gameRevisions![0]);
  const current = versions.find(({ revisionNumber }) => revisionNumber === 2)!;
  for (const original of result.base.snapshot.fundingEvents) {
    if (original.type !== 'REBUY' || original.allocatedCents === 10) {
      expect(current.snapshot.fundingEvents).toContainEqual(original);
      continue;
    }
    expect(current.snapshot.fundingEvents).not.toContainEqual(expect.objectContaining({ fundingId: original.fundingId }));
    expect(current.snapshot.fundingEvents).toContainEqual(expect.objectContaining({
      allocatedCents: original.allocatedCents === 30 ? 20 : 30,
      provenance: expect.objectContaining({ kind: 'CORRECTED', previousFundingId: original.fundingId }),
    }));
  }
  const totals = (result.after.accounts as { id: string; type: string; ownerId: string | null }[]).map((account) => ({
    ...account, cents: (result.after.ledgerEntries as { accountId: string; signedAmountCents: number }[])
      .filter(({ accountId }) => accountId === account.id).reduce((sum, { signedAmountCents }) => sum + signedAmountCents, 0),
  }));
  expect(totals).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'CASH', cents: 2300 }),
    expect.objectContaining({ type: 'PLAYER_RESERVE', ownerId: result.ids.alice, cents: -1000 }),
    expect.objectContaining({ type: 'PLAYER_RESERVE', ownerId: result.ids.bob, cents: -1300 }),
    expect.objectContaining({ type: 'GAME_POOL', cents: 0 }),
  ]));
  expect(result.after.ledgerTransactions).toEqual(expect.arrayContaining(result.before.ledgerTransactions!));
  expect(result.after.ledgerEntries).toEqual(expect.arrayContaining(result.before.ledgerEntries!));
  expect(result.after.chipMovements).toEqual(expect.arrayContaining(result.before.chipMovements!));
  const postings = new Map<string, number>();
  for (const { transactionId, signedAmountCents } of result.after.ledgerEntries as { transactionId: string; signedAmountCents: number }[]) {
    postings.set(transactionId, (postings.get(transactionId) ?? 0) + signedAmountCents);
  }
  expect([...postings.values()].every((amount) => amount === 0)).toBe(true);
  const changedMoves = (result.after.chipMovements as {
    id: string; type: string; chipColorId: string; quantity: number; source: string; destination: string;
  }[]).filter(({ id }) => !(result.before.chipMovements as { id: string }[]).some((row) => row.id === id));
  expect(changedMoves).toHaveLength(4);
  expect(changedMoves.every(({ chipColorId }) => chipColorId === result.ids.red)).toBe(true);
  expect(changedMoves.reduce((sum, { source, quantity }) => sum + (source === 'IN_GAME' ? -quantity : quantity), 0)).toBe(0);
});
