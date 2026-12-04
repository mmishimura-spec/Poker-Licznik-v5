import assert from 'node:assert/strict';
import test from 'node:test';
import { contractSchemas } from '../../app/contracts';
import type { AuditEvent, TableRecord } from '../../app/contracts';
import { exact, persisted } from '../../app/finance/exact';
import { calculateFunding, closeFunding, compareCash, fund, opening, reserveTransfer, reverse, settle, validateLedger, withdraw } from '../../app/finance/ledger';
import { projectChips, validateChipSets, validateSettlement } from '../../app/finance/chips';
import { validateFunding } from '../../app/finance/funding';
import { accounts, alice, blue, bob, cash, color, family, hash, id, lines, liveSessions, move, otherReserve, playerIds,
  pool, red, reserve, session, stamp, tx, version } from './financial-fixtures';

const posting = (accountId: typeof cash, signedAmountCents: number) => ({ accountId, signedAmountCents });

test('F01 exact integers and overflow cannot be rounded', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(exact(max), 9007199254740991n);
  assert.equal(persisted(9007199254740991n), max);
  for (const value of [-1, 0.1, NaN, Infinity, max + 1]) assert.throws(() => exact(value));
  assert.throws(() => persisted(9007199254740992n));
  assert.throws(() => calculateFunding({ type: 'REBUY', source: 'CASH', availableReserve: max, received: 2, issued: 1, returned: 0 }));
  assert.deepEqual(opening(cash, reserve, max), [posting(cash, max), posting(reserve, -max)]);
  assert.deepEqual(opening(cash, reserve, 0), []);
});

const start = tx(200, {});
const deal = tx(201, { sessionId: session, type: 'CARRY_IN', cashEffectType: 'NONE' });
const startLines = lines(start, [[cash, 5000], [reserve, -5000]]);
const dealLines = lines(deal, [[reserve, 1000], [pool, -1000]]);
const base = { accounts, playerIds, liveSessions, transactions: [start, deal], entries: [...startLines, ...dealLines] };

test('F02 independently check 50 PLN cash, 40 reserve, 10 pool, reject one cent', () => {
  const ledger = validateLedger(base);
  assert.deepEqual([...ledger.balances], [[cash, 5000], [reserve, 4000], [otherReserve, 0], [pool, 1000]]);
  assert.equal(ledger.cash, 5000);
  assert.deepEqual(compareCash(ledger.cash, 4999), { difference: -1, matched: false });
  assert.deepEqual(compareCash(ledger.cash, 5000), { difference: 0, matched: true });
  assert.throws(() => validateLedger({ ...base, entries: [...startLines, ...lines(deal, [[reserve, 1000], [pool, -999]])] }), /Unbalanced/);
  assert.throws(() => validateLedger({ ...base, liveSessions: new Set() }), /nonzero/);
  assert.throws(() => validateLedger({ ...base, entries: [...startLines, ...lines(deal, [[reserve, 5001], [pool, -5001]])] }), /Invalid integer/);
});

test('F03 opening uses reserve first, keeps unused cash and honors the starting limit', () => {
  const mixed = { type: 'OPENING' as const, availableReserve: 700, received: 500, issued: 1000, returned: 0, limit: 1100 };
  assert.deepEqual(fund(cash, reserve, pool, mixed), {
    result: { received: 500, issued: 1000, returned: 0, reserve: 700, excess: 200, remainingReserve: 200 },
    issue: [posting(cash, 500), posting(reserve, 700), posting(pool, -1000), posting(reserve, -200)], refund: [],
  });
  assert.deepEqual(fund(cash, reserve, pool, { ...mixed, availableReserve: 1500, received: 0 }).issue,
    [posting(reserve, 1000), posting(pool, -1000)]);
  assert.deepEqual(fund(cash, reserve, pool, { ...mixed, availableReserve: 0, received: 1000 }).issue,
    [posting(cash, 1000), posting(pool, -1000)]);
  assert.throws(() => calculateFunding({ ...mixed, limit: 999 }));
  assert.throws(() => calculateFunding({ ...mixed, received: 299 }));
});

test('F04 repeat rebuy from separate sources, preserving gross 2500 received and 500 returned', () => {
  const cashRebuy = { type: 'REBUY' as const, source: 'CASH' as const, availableReserve: 250,
    received: 2500, issued: 1500, returned: 500 };
  assert.deepEqual(fund(cash, reserve, pool, cashRebuy), {
    result: { received: 2500, issued: 1500, returned: 500, reserve: 0, excess: 500, remainingReserve: 750 },
    issue: [posting(cash, 2500), posting(pool, -1500), posting(reserve, -1000)],
    refund: [posting(reserve, 500), posting(cash, -500)],
  });
  let availableReserve = 0;
  let allocated = 0;
  for (let i = 0; i < 980; i += 1) {
    const result = calculateFunding({ ...cashRebuy, availableReserve });
    availableReserve = result.remainingReserve;
    allocated += result.issued;
  }
  assert.equal(availableReserve, 490000);
  assert.equal(allocated, 1470000);
  assert.deepEqual(fund(cash, reserve, pool, { type: 'REBUY', source: 'RESERVE', availableReserve,
    received: 0, issued: 4321, returned: 0 }).issue, [posting(reserve, 4321), posting(pool, -4321)]);
  assert.throws(() => calculateFunding({ ...cashRebuy, source: 'RESERVE' }));
  assert.throws(() => calculateFunding({ ...cashRebuy, received: 0, returned: 0 }));
  assert.throws(() => calculateFunding({ ...cashRebuy, returned: 2501 }));
});

test('F05 withdrawal, cancellation sources and settlement reach exactly zero pool', () => {
  assert.deepEqual(withdraw(cash, reserve, 3000), [posting(reserve, 3000), posting(cash, -3000)]);
  assert.deepEqual(reserveTransfer(pool, reserve, 500), [posting(pool, 500), posting(reserve, -500)]);
  const result = { received: 2500, reserve: 1000, issued: 2000, excess: 1000, returned: 500 };
  assert.deepEqual(closeFunding(cash, reserve, pool, result, 'REFUND'),
    [posting(pool, 2000), posting(reserve, 1000), posting(reserve, -1000), posting(cash, -2000)]);
  assert.deepEqual(closeFunding(cash, reserve, pool, result, 'KEEP'), [posting(pool, 2000), posting(reserve, -2000)]);
  assert.throws(() => closeFunding(cash, reserve, pool, { ...result, returned: 501 }, 'REFUND'));
  assert.deepEqual(settle(pool, 1000, [{ accountId: reserve, cents: 550 }, { accountId: otherReserve, cents: 450 }]),
    [posting(pool, 1000), posting(reserve, -550), posting(otherReserve, -450)]);
  assert.throws(() => settle(pool, 999, [{ accountId: reserve, cents: 1000 }]));
});

test('F06 balancing entries cannot conceal wrong reserve owner, session or transaction identity', () => {
  assert.throws(() => validateLedger({ ...base, entries: [...startLines, ...lines(deal, [[otherReserve, 1000], [pool, -1000]])] }), /owner/);
  assert.throws(() => validateLedger({ ...base, transactions: [start, { ...deal, sessionId: id(999) }] }), /session/);
  assert.throws(() => validateLedger({ ...base, transactions: [start, { ...deal, idempotencyKey: start.idempotencyKey }] }), /Duplicate/);
  assert.throws(() => validateLedger({ ...base, transactions: [start] }), /Orphan/);
  assert.throws(() => validateLedger({ ...base, transactions: [start, { ...deal, cashEffectType: 'CASH_OUT', operationIntentId: id(450) }] }), /Cash effect/);
});

const stock = [move(300), move(301, { chipColorId: blue, denominationCents: 10 })];
const issue = move(302, { type: 'INITIAL_DEAL', source: 'AVAILABLE', destination: 'IN_GAME', sessionId: session, playerId: alice, quantity: 4 });
const exchangeIn = move(303, { ...issue, id: id(303), movementKey: 'move-303', operationId: id(350), type: 'EXCHANGE_IN',
  source: 'IN_GAME', destination: 'AVAILABLE', quantity: 2, businessRevision: 303 });
const exchangeOut = move(304, { ...issue, id: id(304), movementKey: 'move-304', operationId: id(350), type: 'EXCHANGE_OUT',
  chipColorId: blue, denominationCents: 10, quantity: 1, businessRevision: 303, sequenceInCommit: 1 });

test('F07 six active colors, stock projection and historical denomination', () => {
  const second = { ...version, id: id(6), previousVersionId: version.id, version: 2,
    colors: [color(red, 7), color(blue, 10), color(id(13), 17), color(id(14), 29), color(id(15), 33), color(id(16), 10000)] };
  assert.equal(validateChipSets([version, second]).size, 2);
  assert.deepEqual(projectChips([version, second], [...stock, issue]).stock(family, red),
    { available: 16, inGame: 4, disabled: 0, missing: 0, total: 20 });
  assert.throws(() => validateChipSets([{ ...version, colors: [] }]));
  assert.throws(() => validateChipSets([{ ...version, colors: [color(red, 5), color(blue, 5)] }]));
  assert.throws(() => validateChipSets([second]), /predecessor/);
  assert.throws(() => projectChips([version, second], [...stock, { ...issue, denominationCents: 7 }]), /historical/);
  assert.throws(() => projectChips([version], [...stock, { ...issue, quantity: 21 }]));
});

test('F08 exchange equal in value only within one documented group, no ledger entry', () => {
  const rows = [...stock, issue, exchangeIn, exchangeOut];
  const image = projectChips([version], rows);
  assert.equal(image.sessionCount(session, red), 2);
  assert.equal(image.sessionCount(session, blue), 1);
  assert.throws(() => projectChips([version], [...rows.slice(0, -1), { ...exchangeOut, quantity: 2 }]), /equal/);
  assert.throws(() => projectChips([version], [...rows.slice(0, -1), { ...exchangeOut, operationId: id(351) }]), /complete/);
  assert.throws(() => projectChips([version], [...rows.slice(0, -1), { ...exchangeOut, transactionId: start.id }]), /financial/);
  assert.throws(() => projectChips([version], [...stock, issue, { ...exchangeOut, type: 'INVENTORY_ADJUSTMENT' }]), /durable proof/);
});

test('F09 one chip, equal-value substituted color, and one cent all refuse settlement', () => {
  const expected = (colorId: typeof red) => colorId === red ? 4 : 0;
  assert.doesNotThrow(() => validateSettlement(version, 20, [{ colorId: red, quantity: 4 }], expected));
  assert.throws(() => validateSettlement(version, 20, [{ colorId: red, quantity: 3 }], expected), /color/);
  assert.throws(() => validateSettlement(version, 20, [{ colorId: blue, quantity: 2 }], expected), /color/);
  assert.throws(() => validateSettlement(version, 21, [{ colorId: red, quantity: 4 }], expected), /value/);
});

test('F10 exact reversal and replacement preserve historical amounts without physical cash', () => {
  const correction = { sessionId: session, cashEffectType: 'RECORD_CORRECTION' as const, correctionBatchId: id(400),
    revisionId: id(401), reason: 'Correct recorded carry' };
  const undo = tx(202, { ...correction, type: 'REVERSAL', reversalOf: deal.id, reversalKey: 'undo-carry' });
  const corrected = tx(203, { ...correction, type: 'CORRECTION' });
  assert.deepEqual(reverse(dealLines), [posting(reserve, -1000), posting(pool, 1000)]);
  const entries = [...base.entries, ...lines(undo, [[reserve, -1000], [pool, 1000]]),
    ...lines(corrected, [[reserve, 800], [pool, -800]])];
  const ledger = validateLedger({ ...base, transactions: [...base.transactions, undo, corrected], entries });
  assert.equal(ledger.cash, 5000);
  assert.equal(ledger.balances.get(pool), 800);
  assert.deepEqual(ledger.groups.get(deal.id), dealLines);
  const retry = tx(204, { ...undo, id: id(204), idempotencyKey: 'different', reversalKey: 'different', businessRevision: 204 });
  assert.throws(() => validateLedger({ ...base, transactions: [...base.transactions, undo, corrected, retry],
    entries: [...entries, ...lines(retry, [[reserve, -1000], [pool, 1000]])] }), /duplicate ledger reversal/);
  const undoChip = move(305, { ...issue, id: id(305), movementKey: 'move-305', businessRevision: 305,
    type: 'REVERSAL', source: 'IN_GAME', destination: 'AVAILABLE', reversalOf: issue.id, reversalKey: 'undo-issue' });
  assert.equal(projectChips([version], [...stock, issue, undoChip]).sessionCount(session, red), 0);
  assert.throws(() => projectChips([version], [...stock, issue, undoChip,
    { ...undoChip, id: id(306), movementKey: 'move-306', businessRevision: 306, reversalKey: 'again' }]), /duplicate chip reversal/);
});

type Intent = TableRecord<'operationIntents'>;
function terminal(partial: Partial<Intent>): Intent {
  const funded = partial.terminalFundingEvents?.[0];
  const operationType = funded?.type === 'REBUY' ? 'REBUY' : 'BUY_IN';
  return {
    id: id(450), status: 'COMMITTED', sessionId: session, playerId: funded?.playerId ?? null, dataGenerationId: id(900),
    terminalFundingEvents: [], fundingClosures: [], committedTransactionIds: [],
    committedMovementIds: [], observations: [], recoverySteps: [], plan: { cashMovements: [], chipMovements: [] },
    operationType, payload: { kind: operationType, playerId: funded?.playerId, fundingId: funded?.fundingId, sessionId: session,
      reserveBeforeCents: funded?.reserveUsedCents ?? 0, targetCents: funded?.allocatedCents ?? 1, source: 'CASH' },
    resolutionEvidence: null, ...partial,
  } as Intent;
}

test('F05/F06 original funding: exact amounts and durable references, closure only once', () => {
  const original = contractSchemas.FundingEvent.parse({
    fundingId: id(451), playerId: alice, type: 'OPENING', cashReceivedCents: 0, cashReturnedCents: 0, reserveUsedCents: 1000,
    cashAddedToReserveCents: 0, allocatedCents: 1000, issuedChips: [{ colorId: red, quantity: 200 }],
    movementIds: [issue.id], transactionIds: [deal.id], operationIntentId: id(450), confirmedAt: stamp, provenance: { kind: 'ORIGINAL' },
  });
  const txs = [start, { ...deal, operationIntentId: id(450) }];
  const movements = [{ ...issue, operationIntentId: id(450), quantity: 200 }];
  const intent = terminal({ terminalFundingEvents: [original], committedTransactionIds: [deal.id], committedMovementIds: [issue.id] });
  const ledger = validateLedger({ ...base, transactions: txs });
  assert.equal(validateFunding(ledger, txs, movements, [intent], [], []).sources.size, 1);
  assert.throws(() => validateFunding(ledger, txs, movements, [], [], [{ payload: { fundingClosures: [{
    fundingId: original.fundingId, action: 'KEEP', refundedCashCents: 0, transactionIds: [], movementIds: [],
  }] } } as never]), /receipt/);
  assert.throws(() => validateFunding(ledger, txs, [{ ...movements[0]!, playerId: bob }], [intent], [], []), /mismatched/);
  assert.throws(() => validateFunding(ledger, txs, movements, [{ ...intent, terminalFundingEvents: [original,
    { ...original, allocatedCents: 999 }] }], [], []), /identity/);
  const closingTx = tx(460, { type: 'GAME_CANCELLATION', sessionId: session, operationIntentId: id(461), cashEffectType: 'NONE' });
  const closingMoves = move(462, { type: 'CANCELLATION_RETURN', source: 'IN_GAME', destination: 'AVAILABLE',
    sessionId: session, playerId: alice, operationIntentId: id(461), quantity: 200, businessRevision: closingTx.businessRevision });
  const closure = { fundingId: original.fundingId, action: 'KEEP' as const, refundedCashCents: 0 as const,
    transactionIds: [closingTx.id], movementIds: [closingMoves.id] };
  const closing = terminal({ id: id(461), fundingClosures: [closure],
    committedTransactionIds: [closingTx.id], committedMovementIds: [closingMoves.id] });
  const closedTxs = [...txs, closingTx];
  const closedLedger = validateLedger({ ...base, liveSessions: new Set(), transactions: closedTxs,
    entries: [...base.entries, ...lines(closingTx, [[pool, 1000], [reserve, -1000]])] });
  const audit = {
    businessRevision: closingTx.businessRevision, sessionId: session, operationIntentId: closing.id, receipt: null,
    payload: { action: 'SESSION_CANCELLED', fundingClosures: [closure],
      transactionIds: [closingTx.id], movementIds: [closingMoves.id] },
  } as AuditEvent;
  assert.equal(validateFunding(closedLedger, closedTxs, [...movements, closingMoves], [intent, closing], [], [audit]).closed.size, 1);
  assert.throws(() => validateFunding(closedLedger, closedTxs, [...movements, closingMoves], [intent, closing], [],
    [{ ...audit, payload: { ...audit.payload, fundingClosures: [] } } as AuditEvent]), /audit differs/);
  const nonPhysicalTxs = [...txs, { ...closingTx, operationIntentId: null }];
  const receiptAudit = { ...audit, operationIntentId: null, receipt: { kind: 'STANDARD', phase: 'FINAL', intentId: null,
    commandId: id(463), commandHash: hash, commandKey: 'close', dataGenerationId: id(900), resultReferenceIds: [id(464)],
    businessRevision: closingTx.businessRevision, recoveryRevision: closingTx.businessRevision,
    technicalRevision: closingTx.businessRevision, outcome: { kind: 'COMMITTED', error: null } },
    payload: { ...audit.payload, fundingClosures: [{ ...closure, movementIds: [] }], movementIds: [] } } as AuditEvent;
  assert.equal(validateFunding(closedLedger, nonPhysicalTxs, movements, [intent], [], [receiptAudit]).closed.size, 1);
  assert.throws(() => validateFunding(closedLedger, nonPhysicalTxs, movements, [intent], [],
    [{ ...receiptAudit, payload: { ...receiptAudit.payload, fundingClosures: [] } } as AuditEvent]), /exactly the effective sources/);
  assert.throws(() => validateFunding(closedLedger, closedTxs, [...movements, closingMoves],
    [intent, { ...closing, fundingClosures: [closure, closure] }], [], []), /duplicate funding closure/);
});

test('F06 retains a unique shared carry and refuses a balanced but ambiguous carry', () => {
  const openingA = tx(610, {});
  const openingB = tx(611, { playerId: bob });
  const a = tx(612, { type: 'CARRY_IN', sessionId: session, operationIntentId: id(450), cashEffectType: 'NONE' });
  const b = tx(613, { ...a, id: id(613), idempotencyKey: 'b-start', businessRevision: 613, playerId: bob,
    operationIntentId: id(614) });
  const originalMovementA = { ...issue, operationIntentId: id(450), quantity: 20 };
  const originalMovementB = { ...issue, id: id(615), playerId: bob, operationIntentId: id(614), quantity: 20 };
  const original = [originalMovementA, originalMovementB].map((movement, i) => contractSchemas.FundingEvent.parse({
    fundingId: id(620 + i), playerId: movement.playerId, type: 'OPENING', reserveUsedCents: 100, allocatedCents: 100,
    issuedChips: [{ colorId: red, quantity: 20 }], movementIds: [movement.id], transactionIds: [i === 0 ? a.id : b.id],
    confirmedAt: stamp, operationIntentId: movement.operationIntentId, provenance: { kind: 'ORIGINAL' },
    cashReceivedCents: 0, cashReturnedCents: 0, cashAddedToReserveCents: 0,
  }));
  const correctionBatchId = id(630), previousRevisionId = id(631), revisionId = id(632);
  const batch = { type: 'CORRECTION' as const, cashEffectType: 'RECORD_CORRECTION' as const, correctionBatchId, revisionId,
    reason: 'Existing retained funding correction', sessionId: session, playerId: null };
  const shared = tx(633, batch);
  const undoA = tx(634, { ...batch, type: 'REVERSAL', playerId: alice, reversalOf: a.id, reversalKey: 'undo-a' });
  const undoB = tx(635, { ...batch, type: 'REVERSAL', playerId: bob, reversalOf: b.id, reversalKey: 'undo-b' });
  const corrected = original.map((row, i) => contractSchemas.FundingEvent.parse({ ...row, fundingId: id(640 + i),
    transactionIds: [shared.id], provenance: { kind: 'CORRECTED', correctionBatchId, previousRevisionId,
      previousFundingId: row.fundingId, physicalIntentId: null, evidence: [] } }));
  const prior = { id: previousRevisionId, revisionType: 'INITIAL', revisionNumber: 1,
    snapshot: { sessionId: session, fundingEvents: original } } as TableRecord<'gameRevisions'>;
  const newer = { id: revisionId, previousRevisionId, correctionBatchId, revisionType: 'CORRECTION', revisionNumber: 2,
    snapshot: { sessionId: session, fundingEvents: corrected } } as TableRecord<'gameRevisions'>;
  const originals = original.map((event) => terminal({ id: event.operationIntentId!, playerId: event.playerId,
    terminalFundingEvents: [event], committedTransactionIds: event.transactionIds, committedMovementIds: event.movementIds }));
  const transactions = [openingA, openingB, a, b, shared, undoA, undoB];
  const immutable = [...lines(openingA, [[cash, 100], [reserve, -100]]),
    ...lines(openingB, [[cash, 100], [otherReserve, -100]]), ...lines(a, [[reserve, 100], [pool, -100]]),
    ...lines(b, [[otherReserve, 100], [pool, -100]]), ...lines(undoA, [[reserve, -100], [pool, 100]]),
    ...lines(undoB, [[otherReserve, -100], [pool, 100]])];
  const validate = (sharedLines: Parameters<typeof lines>[1]) => {
    const ledger = validateLedger({ accounts, playerIds, liveSessions, transactions,
      entries: [...immutable, ...lines(shared, sharedLines)] });
    assert.equal(ledger.balances.get(pool), 200);
    return validateFunding(ledger, transactions, [originalMovementA, originalMovementB], originals, [prior, newer], []);
  };
  assert.equal(validate([[reserve, 100], [otherReserve, 100], [pool, -200]]).sources.size, 4);
  assert.throws(() => validate([[reserve, 100], [otherReserve, 100], [pool, -100], [pool, -100]]), /ambiguous/);
});

test('F08 DEC-558 accepts only the movements named by the selected durable exchange boundary', () => {
  const operationIntentId = id(450), observationId = id(670), exchangeId = id(671), generation = id(900);
  const moves = [exchangeIn, exchangeOut].map((row) => ({ ...row, operationIntentId, type: 'INVENTORY_ADJUSTMENT' as const }));
  const observed = moves.map((row, i) => ({
    observationMovementId: id(675 + i), kind: 'UNPLANNED' as const, movementPlanId: null, colorId: row.chipColorId,
    chipSetVersionId: row.chipSetVersionId, denominationCents: row.denominationCents, quantity: row.quantity,
    playerId: row.playerId, source: row.source, destination: row.destination, reason: 'Observed exchange',
  }));
  const selectedObservations = [{ observationId, scope: { intentId: operationIntentId, kind: 'ORIGINAL' as const } }];
  const observation = contractSchemas.PhysicalObservation.parse({
    observationId, effect: 'PARTIAL', confirmedByOperator: true, dataGenerationId: generation, observedAt: stamp,
    reason: 'Counted chips', technicalRevision: 100, cashMovements: [], cashInCents: 0, cashOutCents: 0,
    chipMovements: observed, exchangeBoundaries: [{ exchangeId, movementIds: observed.map((row) => row.observationMovementId) }],
  });
  const resolutionEvidence = contractSchemas.ResolutionEvidence.parse({
    exchangeIds: [exchangeId], selectedObservations, cashInCents: 0, cashOutCents: 0, cashAssignments: [],
    cashCompensations: [], cashSourceAllocations: [], chipCompensations: [], ledgerTransactionIds: [],
    chipMovementIds: moves.map((row) => row.id), chipAssignments: moves.map((row, i) => ({
      movementId: row.id, quantity: row.quantity, fact: { observationId, observationMovementId: observed[i]!.observationMovementId },
    })),
  });
  const intent = terminal({ committedMovementIds: moves.map((row) => row.id), observations: [observation],
    selectedObservations, resolutionEvidence });
  assert.equal(projectChips([version], [...stock, issue, ...moves], [intent]).sessionCount(session, blue), 1);
  assert.throws(() => projectChips([version], [...stock, issue, ...moves], [{ ...intent,
    observations: [{ ...observation, confirmedByOperator: false }] }]), /Unverified/);
  assert.throws(() => projectChips([version], [...stock, issue, ...moves], [{ ...intent,
    observations: [{ ...observation, exchangeBoundaries: [{ exchangeId, movementIds: [observed[0]!.observationMovementId] }] }] }]),
  /complete/);
  assert.throws(() => projectChips([version], [...stock, issue, ...moves], [{ ...intent,
    resolutionEvidence: { ...resolutionEvidence, chipAssignments: [] } }]), /Unproven/);
});

test('F02/F05 actual journal patterns keep opening equity zero and validate cash withdrawal and reserve transfer', () => {
  const equity = { ...accounts[0]!, id: id(702), type: 'OPENING_EQUITY' as const, ownerId: null, accountKey: 'OPENING:PLN' as const };
  const intake = tx(703, { playerId: null });
  const credit = tx(704, { type: 'OPENING_BALANCE', cashEffectType: 'NONE' });
  const sale = tx(705, { type: 'BUY_IN', sessionId: session, operationIntentId: id(706), cashEffectType: 'CASH_IN' });
  const extra = tx(707, { ...sale, id: id(707), type: 'REBUY', idempotencyKey: 'rebuy', businessRevision: 707 });
  const refund = tx(708, { type: 'REFUND', sessionId: session, operationIntentId: id(706), cashEffectType: 'CASH_OUT' });
  const keep = tx(709, { type: 'RESERVE_TRANSFER', sessionId: session, cashEffectType: 'NONE' });
  const payout = tx(710, { type: 'CASH_WITHDRAWAL', operationIntentId: id(711), cashEffectType: 'CASH_OUT' });
  const settlement = tx(712, { type: 'GAME_SETTLEMENT', sessionId: session, playerId: null, cashEffectType: 'NONE' });
  const image = { accounts: [...accounts, equity], playerIds, liveSessions: new Set<typeof session>(),
    transactions: [intake, credit, sale, extra, refund, keep, payout, settlement],
    entries: [...lines(intake, [[cash, 1000], [equity.id, -1000]]), ...lines(credit, [[equity.id, 1000], [reserve, -1000]]),
      ...lines(sale, [[cash, 60], [pool, -60]]), ...lines(extra, [[cash, 50], [pool, -35], [reserve, -15]]),
      ...lines(refund, [[reserve, 5], [cash, -5]]), ...lines(keep, [[pool, 5], [reserve, -5]]),
      ...lines(payout, [[reserve, 300], [cash, -300]]), ...lines(settlement, [[pool, 90], [reserve, -60], [otherReserve, -30]])] };
  assert.throws(() => validateLedger({ ...image, transactions: [{ ...intake, cashEffectType: 'CASH_IN', operationIntentId: id(799) },
    ...image.transactions.slice(1)] }), /Invalid accounting pattern/);
  assert.deepEqual([...validateLedger(image).balances], [[cash, 805], [reserve, 775], [otherReserve, 30], [pool, 0],
    [equity.id, 0]]);
  assert.throws(() => validateLedger({ ...image, transactions: [intake], entries: lines(intake, [[cash, 1000], [equity.id, -1000]]) }),
    /equity must clear/);
  assert.throws(() => validateLedger({ ...image, transactions: image.transactions.map((row) =>
    row.id === payout.id ? { ...row, operationIntentId: null } : row) }), /durable intent/);
  assert.throws(() => validateLedger({ ...image, transactions: image.transactions.map((row) =>
    row.id === credit.id ? { ...row, type: 'REFUND' } : row) }), /Equity outside opening/);
});

test('F07 projects disabled, missing, found and removed chips without treating stock as cash', () => {
  const rows = [move(720, { quantity: 100000 }),
    move(721, { type: 'STOCK_DISABLE', source: 'AVAILABLE', destination: 'DISABLED', quantity: 6 }),
    move(722, { type: 'STOCK_MISSING', source: 'DISABLED', destination: 'MISSING', quantity: 4 }),
    move(723, { type: 'STOCK_FOUND', source: 'MISSING', destination: 'DISABLED', quantity: 1 }),
    move(724, { type: 'STOCK_REMOVE', source: 'DISABLED', destination: 'EXTERNAL', quantity: 1 })];
  assert.deepEqual(projectChips([version], rows).stock(family, red),
    { available: 99994, inGame: 0, disabled: 2, missing: 3, total: 99999 });
  assert.throws(() => projectChips([version], [move(720, { quantity: 100001 })]), /quantity limit/);
  assert.throws(() => projectChips([version], [...rows, move(725, { type: 'STOCK_REMOVE', source: 'MISSING',
    destination: 'EXTERNAL', quantity: 1 })]), /Illegal/);
  assert.throws(() => projectChips([version], [move(720, { quantity: 1 }), { ...issue, businessRevision: 721 },
    move(722, { type: 'STOCK_ADD', businessRevision: 721, sequenceInCommit: 1 })]), /available/);
});

test('F08 planned inventory adjustment follows its retained referenced observation only', () => {
  const operationIntentId = id(450), observationId = id(734), factId = id(735);
  const movement = { ...issue, type: 'INVENTORY_ADJUSTMENT' as const, operationIntentId };
  const selectedObservations = [{ observationId, scope: { intentId: operationIntentId, kind: 'ORIGINAL' as const } }];
  const observation = contractSchemas.PhysicalObservation.parse({
    observationId, effect: 'PARTIAL', confirmedByOperator: true, dataGenerationId: id(900), observedAt: stamp,
    reason: 'Observed portion of plan', technicalRevision: 100, cashMovements: [], cashInCents: 0, cashOutCents: 0,
    chipMovements: [{ observationMovementId: factId, kind: 'PLANNED', movementPlanId: id(736), colorId: red,
      chipSetVersionId: version.id, denominationCents: 5, quantity: 4, playerId: alice,
      source: 'AVAILABLE', destination: 'IN_GAME', reason: null }],
  });
  const resolutionEvidence = contractSchemas.ResolutionEvidence.parse({
    selectedObservations, cashInCents: 0, cashOutCents: 0, cashAssignments: [], cashCompensations: [],
    cashSourceAllocations: [], chipCompensations: [], ledgerTransactionIds: [], chipMovementIds: [movement.id],
    chipAssignments: [{ movementId: movement.id, quantity: 4, fact: { observationId, observationMovementId: factId } }],
  });
  const plan = { cashInCents: 0, cashOutCents: 0, cashMovements: [], chipMovements: [{
    movementPlanId: id(736), colorId: red, chipSetVersionId: version.id, denominationCents: 5, quantity: 4, playerId: alice,
    source: 'AVAILABLE' as const, destination: 'IN_GAME' as const,
  }] };
  const intent = terminal({ committedMovementIds: [movement.id], observations: [observation],
    selectedObservations, resolutionEvidence, plan });
  assert.equal(projectChips([version], [...stock, movement], [intent]).sessionCount(session, red), 4);
  assert.throws(() => projectChips([version], [...stock, { ...movement, quantity: 3 }], [intent]), /durable proof/);
});

test('F06 verifies gross cash assignment by observation, planned fact and exact counterpart totals', () => {
  const fundingId = id(760), operationIntentId = id(450), observationId = id(761), factId = id(762), planId = id(763);
  const a = tx(764, { sessionId: session, type: 'REBUY', operationIntentId, cashEffectType: 'CASH_IN' });
  const aLines = lines(a, [[cash, 30], [pool, -20], [reserve, -10]]);
  const movement = { ...issue, operationIntentId, type: 'REBUY_ISSUE' as const };
  const funding = contractSchemas.FundingEvent.parse({
    fundingId, playerId: alice, type: 'REBUY', reserveUsedCents: 0, allocatedCents: 20,
    issuedChips: [{ colorId: red, quantity: 4 }], movementIds: [movement.id], transactionIds: [a.id],
    confirmedAt: stamp, operationIntentId, provenance: { kind: 'ORIGINAL' },
    cashReceivedCents: 30, cashReturnedCents: 0, cashAddedToReserveCents: 10,
  });
  const fact = { observationId, observationMovementId: factId };
  const selectedObservations = [{ observationId, scope: { intentId: operationIntentId, kind: 'ORIGINAL' as const } }];
  const planCash = { amountCents: 30, direction: 'CASH_IN' as const, fundingId, movementPlanId: planId, playerId: alice };
  const observation = contractSchemas.PhysicalObservation.parse({
    observationId, effect: 'FULL', confirmedByOperator: true, dataGenerationId: id(900), observedAt: stamp, reason: null,
    technicalRevision: 100, cashMovements: [{ ...planCash, observationMovementId: factId, kind: 'PLANNED', reason: null }],
    cashInCents: 30, cashOutCents: 0, chipMovements: [],
  });
  const allocation = { fact, cashEntryId: aLines[0]!.id, fundingId, playerId: alice, amountCents: 30,
    counterparts: [{ entryId: aLines[1]!.id, amountCents: 20 }, { entryId: aLines[2]!.id, amountCents: 10 }] };
  const resolutionEvidence = contractSchemas.ResolutionEvidence.parse({
    selectedObservations, cashInCents: 30, cashOutCents: 0, cashCompensations: [], chipCompensations: [],
    ledgerTransactionIds: [a.id], chipMovementIds: [movement.id], chipAssignments: [],
    cashAssignments: [{ kind: 'LEDGER', entryId: aLines[0]!.id, fact, amountCents: 30 }], cashSourceAllocations: [allocation],
  });
  const intent = terminal({ committedMovementIds: [movement.id], committedTransactionIds: [a.id], observations: [observation],
    plan: { cashInCents: 30, cashOutCents: 0, cashMovements: [planCash], chipMovements: [] },
    selectedObservations, resolutionEvidence, terminalFundingEvents: [funding] });
  const ledger = validateLedger({ accounts, playerIds, liveSessions, transactions: [a], entries: aLines });
  const run = (input: Intent) => validateFunding(ledger, [a], [movement], [input], [], []);
  assert.equal(ledger.cash, 30);
  assert.equal(ledger.balances.get(pool), 20);
  assert.equal(run(intent).sources.get(fundingId)?.event.cashAddedToReserveCents, 10);
  assert.throws(() => run({ ...intent, resolutionEvidence: { ...resolutionEvidence,
    cashSourceAllocations: [{ ...allocation, playerId: bob }] } }), /allocation/);
  assert.throws(() => run({ ...intent, resolutionEvidence: { ...resolutionEvidence,
    cashSourceAllocations: [{ ...allocation, counterparts: [allocation.counterparts[0]!] }] } }), /incomplete/);
  assert.throws(() => run({ ...intent, resolutionEvidence: { ...resolutionEvidence,
    cashSourceAllocations: [allocation, allocation] } }), /reused/);

  const closureIntentId = id(772), refundObservationId = id(773), refundPlanId = id(774), refundFactId = id(775);
  const closeTx = tx(770, { type: 'GAME_CANCELLATION', sessionId: session, operationIntentId: closureIntentId,
    cashEffectType: 'CASH_OUT' });
  const returned = move(771, { type: 'CANCELLATION_RETURN', source: 'IN_GAME', destination: 'AVAILABLE',
    sessionId: session, playerId: alice, operationIntentId: closureIntentId, quantity: 4, businessRevision: 770 });
  const closure = { action: 'REFUND' as const, fundingId, refundedCashCents: 30,
    transactionIds: [closeTx.id], movementIds: [returned.id] };
  const closeLines = lines(closeTx, [[pool, 20], [reserve, 10], [cash, -30]]);
  const refundFact = { observationId: refundObservationId, observationMovementId: refundFactId };
  const planRefund = { ...planCash, direction: 'CASH_OUT' as const, movementPlanId: refundPlanId };
  const refundObservation = { ...observation, observationId: refundObservationId, cashInCents: 0, cashOutCents: 30,
    cashMovements: [{ ...planRefund, observationMovementId: refundFactId, kind: 'PLANNED' as const, reason: null }] };
  const resolution = { ...resolutionEvidence, cashInCents: 0, cashOutCents: 30,
    ledgerTransactionIds: [closeTx.id], chipMovementIds: [returned.id], selectedObservations: [{
      observationId: refundObservationId, scope: { kind: 'ORIGINAL' as const, intentId: closureIntentId },
    }],
    cashAssignments: [{ kind: 'LEDGER' as const, entryId: closeLines[2]!.id, fact: refundFact, amountCents: 30 }],
    cashSourceAllocations: [{ ...allocation, fact: refundFact, cashEntryId: closeLines[2]!.id,
      counterparts: [{ entryId: closeLines[0]!.id, amountCents: 20 }, { entryId: closeLines[1]!.id, amountCents: 10 }] }],
  };
  const terminalClose = terminal({ id: closureIntentId, sessionId: session, playerId: alice, operationType: 'GAME_CANCELLATION',
    observations: [refundObservation], plan: { cashInCents: 0, cashOutCents: 30, cashMovements: [planRefund], chipMovements: [] },
    committedMovementIds: [returned.id], committedTransactionIds: [closeTx.id], fundingClosures: [closure],
    resolutionEvidence: resolution });
  const ledgerClosed = validateLedger({ accounts, playerIds, liveSessions: new Set(), transactions: [a, closeTx],
    entries: [...aLines, ...closeLines] });
  const refunded = (input: Intent) => validateFunding(ledgerClosed, [a, closeTx], [movement, returned], [intent, input], [], []);
  assert.equal(ledgerClosed.cash, 0);
  assert.equal(refunded(terminalClose).closed.get(fundingId)?.refundedCashCents, 30);
  assert.throws(() => refunded({ ...terminalClose, resolutionEvidence: null }), /proof of cash refund/);
  assert.throws(() => refunded({ ...terminalClose, fundingClosures: [{ ...closure, refundedCashCents: 31 }] }), /previously returned/);
});
