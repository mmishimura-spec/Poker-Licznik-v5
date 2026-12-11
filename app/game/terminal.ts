import { checkExit, redemptionProof, terminalRedemptions } from './redemption';
import { contractSchemas } from '../contracts';
import type { TableRecord, Uuid } from '../contracts';
import { add, exact, persisted } from '../finance/exact';
import { calculateFunding } from '../finance/ledger';
import { nextRevision } from '../storage/internal/state';
import type { AuditTemplate, Mutation, PlannedEffect } from '../storage/internal/writer';
import { applyClosure, projectClosures } from './closures';
import { uuid, verify } from './context';
import type { GameContext } from './context';
import { gates, settlementInventory } from './controls';
import { settlementCounts } from './operations';
import { snapshotHash } from './bootstrap';
import { materialize, verifyProposal } from './physical';
import type { Intent, Observation, PlannedMovement, PlannedTransaction } from './physical';
import { revisionRef, sessionRef } from './sessions';

type Evidence = NonNullable<Intent['resolutionEvidence']>;
export type Fact = { observationId: Uuid; observationMovementId: Uuid };
export type Selected = { selected: Intent['selectedObservations'][number]; observation: Observation };

function evidence(context: GameContext, intent: Intent, refs: readonly Selected[], transactions: readonly PlannedTransaction[],
  movements: readonly PlannedMovement[], exchange?: { byFact: ReadonlyMap<Uuid, Uuid>; ids: Uuid[] }): Evidence {
  const cashAssignments: Evidence['cashAssignments'] = [], chipAssignments: Evidence['chipAssignments'] = [];
  const cashSourceAllocations: Evidence['cashSourceAllocations'] = [];
  const assignments = new Map<Uuid, bigint>();
  let cashIn = 0n, cashOut = 0n;
  const facts = refs.flatMap(({ observation }) => (observation.cashMovements ?? []).map((row) => ({
    row, fact: { observationId: observation.observationId, observationMovementId: row.observationMovementId },
  })));
  const cashId = context.account('CASH', null);
  const remaining = new Map(transactions.flatMap((tx) => tx.entries.map((entry) => [entry.entryId,
    exact(Math.abs(entry.signedAmountCents))] as const)));
  const spend = (entryId: Uuid, amount: bigint) => {
    const current = remaining.get(entryId) ?? 0n;
    verify(amount <= current, 'Fact overspends a ledger entry');
    remaining.set(entryId, current - amount);
  };
  const closures = intent.payload.kind === 'GAME_CANCELLATION' || intent.payload.kind === 'SESSION_PLAYER_REMOVE'
    ? projectClosures(context, intent) : [];
  for (const { row, fact } of facts) {
    const amount = exact(row.amountCents, 1);
    verify(row.kind === 'PLANNED' || (intent.payload.kind === 'REBUY' && intent.payload.source === 'CASH' &&
      row.direction === 'CASH_OUT' && row.fundingId === intent.payload.fundingId && row.playerId === intent.playerId &&
      transactions.some((tx) => tx.type === 'REFUND' && tx.playerId === row.playerId)),
    'Unplanned cash is not attributable to this operation');
    if (row.direction === 'CASH_IN') cashIn += amount;
    else cashOut += amount;
    if (intent.payload.kind === 'CASH_SHORTAGE_REPLENISH') {
      cashAssignments.push({ kind: 'NON_LEDGER', controlId: intent.payload.controlId, reason: intent.payload.reason,
        amountCents: row.amountCents, fact });
      continue;
    }
    const sign = row.direction === 'CASH_IN' ? 1 : -1;
    const closure = row.fundingId && closures.find((item) => item.fundingId === row.fundingId);
    const candidates = transactions.filter((tx) => tx.playerId === row.playerId && (!closure || closure.transactionIds.includes(tx.transactionId)) &&
      tx.cashEffectType === row.direction).flatMap((tx) => tx.entries.filter((entry) =>
      entry.accountId === cashId && Math.sign(entry.signedAmountCents) === sign &&
      (remaining.get(entry.entryId) ?? 0n) >= amount).map((entry) => ({ tx, entry })));
    verify(candidates.length === 1, 'Cash fact has no unique ledger counterpart');
    const { entry, tx } = candidates[0]!;
    spend(entry.entryId, amount);
    cashAssignments.push({ kind: 'LEDGER', entryId: entry.entryId, fact, amountCents: row.amountCents });
    if (row.fundingId) {
      // The order of positive/negative accounting lines is the approved engine posting, with pool before surplus.
      const counterparts: Evidence['cashSourceAllocations'][number]['counterparts'] = [];
      let balance = amount;
      for (const candidate of tx.entries) {
        if (candidate.accountId === cashId || Math.sign(candidate.signedAmountCents) === sign || balance === 0n) continue;
        let available = remaining.get(candidate.entryId) ?? 0n;
        if ((intent.payload.kind === 'BUY_IN' || intent.payload.kind === 'START_DEAL') && row.direction === 'CASH_IN' &&
          candidate.accountId === context.account('GAME_POOL', intent.payload.sessionId)) {
          const value = tx.entries.filter((item) => item.accountId === candidate.accountId)
            .reduce((total, item) => total - BigInt(item.signedAmountCents), 0n);
          const carry = tx.entries.filter((item) => item.accountId === context.account('PLAYER_RESERVE', row.playerId) &&
            item.signedAmountCents > 0).reduce((total, item) => total + exact(item.signedAmountCents), 0n);
          const alreadyAssigned = exact(Math.abs(candidate.signedAmountCents)) - available;
          available = value - carry - alreadyAssigned;
          verify(available >= 0n, 'Cash cannot be assigned to the reserve contribution');
        }
        const value = balance < available ? balance : available;
        if (value) counterparts.push({ entryId: candidate.entryId, amountCents: persisted(value) });
        spend(candidate.entryId, value);
        balance -= value;
      }
      verify(balance === 0n, 'Cash allocation does not exhaust the observed amount');
      cashSourceAllocations.push({ fact, cashEntryId: entry.entryId, fundingId: row.fundingId,
        playerId: row.playerId, amountCents: row.amountCents, counterparts });
    }
  }
  for (const tx of transactions) for (const entry of tx.entries) {
    verify(entry.accountId !== cashId || (remaining.get(entry.entryId) ?? 0n) === 0n ||
      tx.cashEffectType === 'RECORD_CORRECTION', 'Ledger contains unproven cash');
  }
  for (const { observation } of refs) for (const row of observation.chipMovements ?? []) {
    const matches = movements.filter((move) => row.kind === 'PLANNED' ? move.movementPlanId === row.movementPlanId :
      move.movementId === exchange?.byFact.get(row.observationMovementId));
    verify(matches.length === 1, 'Chip fact has no unique planned movement');
    const movement = matches[0]!;
    const fact: Fact = { observationId: observation.observationId, observationMovementId: row.observationMovementId };
    chipAssignments.push({ fact, movementId: movement.movementId, quantity: row.quantity });
    add(assignments, movement.movementId, exact(row.quantity, 1));
  }
  verify(movements.every((move) => assignments.get(move.movementId) === exact(move.quantity, 1)),
    'Terminal movements differ from facts');
  return { selectedObservations: refs.map((row) => row.selected), cashInCents: persisted(cashIn), cashOutCents: persisted(cashOut),
    cashAssignments, chipAssignments, cashSourceAllocations, cashCompensations: [], chipCompensations: [],
    ledgerTransactionIds: transactions.map((row) => row.transactionId), chipMovementIds: movements.map((row) => row.movementId),
    ...(exchange && { exchangeIds: exchange.ids }) };
}

async function closingRevision(context: GameContext, intent: Intent, projection: ReturnType<typeof verifyProposal>) {
  verify(intent.payload.kind === 'GAME_SETTLEMENT' && context.game?.id === intent.payload.gameId, 'Wrong settlement session');
  const game = context.game, set = context.gameSet(), inventory = settlementInventory(context, set, game.sessionId);
  verify(game.startedAt && game.startingLimitCents !== null, 'Incomplete operational game');
  const counted = settlementCounts(context, intent.payload.counts);
  const sources = context.funding();
  const events = [...sources.sources.values()].filter(({ session, event }) =>
    session === game.sessionId && !sources.closed.has(event.fundingId)).map(({ event }) => event);
  const redemptions = terminalRedemptions(context, game.sessionId);
  const exited = context.roster(game).filter((player) => player.status === 'EXITED');
  for (const player of exited) checkExit(context, player, game.sessionId, redemptions);
  const participants = [...counted.byPlayer, ...exited.map((player) => ({ player, value: 0,
    chips: set.colors.filter(({ status }) => status === 'ACTIVE').map(({ colorId }) => ({ colorId, quantity: 0 })),
  }))].sort((a, b) => a.player.position - b.player.position).map(({ player, chips, value }) => {
    const all = events.filter((row) => row.playerId === player.playerId);
    const openings = all.filter((row) => row.type === 'OPENING');
    const rebuys = all.filter((row) => row.type === 'REBUY');
    verify(openings.length === 1, 'Invalid retained opening funding for settlement');
    const opening = openings[0]!;
    const rebuyContributionCents = persisted(rebuys.reduce((sum, row) => sum + exact(row.allocatedCents), 0n));
    const totalContributionCents = persisted(exact(opening.allocatedCents) + exact(rebuyContributionCents));
    const returned = redemptions.filter((row) => row.playerId === player.playerId);
    const redemptionValueCents = persisted(returned.reduce((sum, row) => sum + exact(row.amountCents), 0n));
    const netContributionCents = persisted(exact(totalContributionCents) - exact(redemptionValueCents), Number.MIN_SAFE_INTEGER);
    const participation = player.status === 'EXITED' ? { status: 'EXITED' as const, exitedAt: player.exitedAt, exitEvidence: player.exitEvidence } :
      { status: 'ACTIVE_AT_SETTLEMENT' as const };
    return { participation, redemptionCount: returned.length, redemptionValueCents, netContributionCents,
      playerId: player.playerId, playerNameSnapshot: player.playerNameSnapshot, openingContributionCents: opening.allocatedCents,
      openingCashReceivedCents: opening.cashReceivedCents, openingCarryCents: opening.reserveUsedCents, rebuyContributionCents,
      totalContributionCents, rebuyCount: rebuys.length, finalChips: chips, finalValueCents: value,
      netResultCents: persisted(exact(value) - BigInt(netContributionCents), Number.MIN_SAFE_INTEGER),
      dataCompleteness: { openingKnown: true, rebuyKnown: true, totalContributionKnown: true,
        finalValueKnown: true, finalChipsKnown: true, netResultKnown: true, fundingDetailsKnown: true } };
  });
  const sum = (field: 'openingContributionCents' | 'rebuyContributionCents' | 'totalContributionCents' | 'finalValueCents' | 'rebuyCount' | 'redemptionCount' | 'redemptionValueCents') =>
    persisted(participants.reduce((total, row) => total + exact(row[field]), 0n));
  verify(exact(sum('totalContributionCents')) - exact(sum('redemptionValueCents')) === exact(counted.poolCents) &&
    sum('finalValueCents') === counted.poolCents &&
    participants.reduce((total, row) => total + BigInt(row.netResultCents), 0n) === 0n, 'Final results differ from pool');
  const snapshot = contractSchemas.GameSnapshotV1.parse({ origin: 'OPERATIONAL', snapshotSchemaVersion: 1, gameId: game.id,
    gameNumber: game.gameNumber, sessionId: game.sessionId, startedAt: game.startedAt, completedAt: context.stamp,
    gameDate: game.gameDate, startingLimitCents: game.startingLimitCents, chipSet: game.chipSetSnapshot, fundingEvents: events, redemptions,
    ledgerTransactionIds: [...context.data.ledgerTransactions.filter((row) => row.sessionId === game.sessionId).map((row) => row.id),
      ...projection.ledger.transactionIds], chipMovementIds: [...context.data.chipMovements.filter((row) => row.sessionId === game.sessionId)
      .map((row) => row.id), ...projection.chips.movementIds], participants,
    verification: { status: 'VERIFIED', source: 'OPERATIONAL_LEDGER', verifiedAt: context.stamp, evidenceItems: [], reason: null },
    totals: { participantCount: participants.length, openingContributionCents: sum('openingContributionCents'),
      rebuyContributionCents: sum('rebuyContributionCents'), totalContributionCents: sum('totalContributionCents'),
      redemptionCount: sum('redemptionCount'), redemptionValueCents: sum('redemptionValueCents'), netContributionCents: counted.poolCents,
      finalValueCents: counted.poolCents, netResultCents: 0, rebuyCount: sum('rebuyCount') } });
  const revision: TableRecord<'gameRevisions'> = { id: intent.payload.revisionId, revisionNumber: 1, gameId: game.id,
    previousRevisionId: null, revisionType: 'INITIAL', snapshot, snapshotHash: await snapshotHash(snapshot),
    snapshotSchemaVersion: 1, correctionBatchId: null, reason: null, createdAt: context.stamp };
  return { game, inventory, revision };
}

export async function finish(context: GameContext, intent: Intent, refs: readonly Selected[],
  mode: 'COMMIT_FULL' | 'COMMIT_PARTIAL', reason: string | null, recovery: boolean,
  subset?: { transactions: PlannedTransaction[]; movements: PlannedMovement[];
    exchange?: { byFact: ReadonlyMap<Uuid, Uuid>; ids: Uuid[] } }): Promise<PlannedEffect> {
  const payload = intent.payload;
  verify(payload.kind !== 'CORRECTION', 'Historical financial correction cannot be completed');
  verify(intent.expectedBusinessRevision === context.root.businessRevision, 'Business context changed after PREPARED');
  const planned = subset ?? payload.planData;
  const booked = materialize(context, intent, planned.transactions, planned.movements);
  const resolution = evidence(context, intent, refs, planned.transactions, planned.movements, subset?.exchange);
  const savedIntent = context.data.operationIntents.findIndex((row) => row.id === intent.id);
  if (subset?.exchange) {
    const linked = { ...intent, resolutionEvidence: resolution, committedMovementIds: resolution.chipMovementIds,
      status: 'RESOLVED_PARTIAL' as const };
    delete linked.activeSlot;
    context.data.operationIntents[savedIntent] = linked;
  }
  let projection: ReturnType<typeof verifyProposal>;
  try {
    projection = verifyProposal(context, intent, booked);
  } finally {
    if (subset?.exchange) context.data.operationIntents[savedIntent] = intent;
  }
  const terminal = { ...intent, intentRevision: nextRevision(intent.intentRevision), confirmedAt: refs.at(-1)?.observation.observedAt ?? null,
    status: mode === 'COMMIT_FULL' ? 'COMMITTED' as const : 'RESOLVED_PARTIAL' as const,
    resolvedAt: context.stamp, selectedObservations: resolution.selectedObservations, resolutionEvidence: resolution,
    committedTransactionIds: projection.ledger.transactionIds, committedMovementIds: projection.chips.movementIds,
    resolutionType: mode, resolutionReason: reason };
  delete terminal.activeSlot;

  const mutations: Mutation[] = [...booked.mutations];
  let patch: PlannedEffect['rootPatch'];
  const companions: AuditTemplate[] = [];
  const { ledger, chips } = projection;
  const info = { id: uuid(), session: intent.sessionId, player: intent.playerId, intent: intent.id };
  if (payload.kind === 'BUY_IN' || payload.kind === 'REBUY') {
    verify(context.game?.sessionId === payload.sessionId, 'Funding session changed');
    const issuedChips = booked.movements.map((row) => ({ colorId: row.chipColorId, quantity: row.quantity }));
    const movementsValue = persisted(booked.movements.reduce((sum, row) => sum + exact(row.quantity) * exact(row.denominationCents), 0n));
    const result = calculateFunding(payload.kind === 'BUY_IN' ? {
      type: 'OPENING', availableReserve: payload.reserveBeforeCents, received: resolution.cashInCents, issued: movementsValue,
      returned: resolution.cashOutCents, limit: payload.targetCents,
    } : { type: 'REBUY', source: payload.source, availableReserve: payload.reserveBeforeCents,
      received: resolution.cashInCents, issued: movementsValue, returned: resolution.cashOutCents });
    terminal.terminalFundingEvents = [{ fundingId: payload.fundingId, type: payload.kind === 'BUY_IN' ? 'OPENING' : 'REBUY',
      playerId: payload.playerId, cashReceivedCents: result.received, cashReturnedCents: result.returned, reserveUsedCents: result.reserve,
      cashAddedToReserveCents: result.excess, allocatedCents: result.issued, issuedChips,
      movementIds: chips.movementIds, transactionIds: ledger.transactionIds, operationIntentId: intent.id, confirmedAt: terminal.confirmedAt,
      provenance: { kind: 'ORIGINAL' } }];
    const session = sessionRef(context.game);
    companions.push(context.audit(payload.kind === 'BUY_IN'
      ? { action: 'BUY_IN_COMMITTED', session, chips, ledger, fundingId: payload.fundingId, playerId: payload.playerId,
        allocationId: payload.allocation.allocationId, provenance: 'ORIGINAL' }
      : { action: 'REBUY_COMMITTED', session, chips, ledger, fundingId: payload.fundingId, playerId: payload.playerId, source: payload.source }, info));
    if (result.returned) companions.push(context.audit({ action: 'REFUND_COMMITTED', fundingId: payload.fundingId,
      playerId: payload.playerId, amountCents: result.returned, ledger }, { ...info, id: uuid() }));
    if (payload.kind === 'BUY_IN' && result.reserve) companions.push(context.audit({ action: 'CARRY_IN_COMMITTED', session, ledger,
      playerId: payload.playerId, amountCents: result.reserve }, { ...info, id: uuid() }));
  } else if (payload.kind === 'START_DEAL') {
    // One OPENING funding event per player with an actual effect; a player without any confirmed effect stays unfunded.
    verify(context.game?.sessionId === payload.sessionId, 'Funding session changed');
    const session = sessionRef(context.game);
    const facts = refs.flatMap(({ observation }) => observation.cashMovements ?? []);
    terminal.terminalFundingEvents = [];
    for (const player of payload.startExecutionPlan.players) {
      const moves = booked.movements.filter((row) => row.playerId === player.playerId);
      const txs = booked.transactions.filter((row) => row.playerId === player.playerId);
      const cash = (direction: 'CASH_IN' | 'CASH_OUT') => persisted(facts.filter((row) => row.playerId === player.playerId &&
        row.direction === direction).reduce((sum, row) => sum + exact(row.amountCents), 0n));
      if (!txs.length) {
        verify(!moves.length && cash('CASH_IN') === 0 && cash('CASH_OUT') === 0, 'Effect without a ledger transaction');
        continue;
      }
      const value = persisted(moves.reduce((sum, row) => sum + exact(row.quantity) * exact(row.denominationCents), 0n));
      const result = calculateFunding({ type: 'OPENING', availableReserve: player.reserveBeforeCents, received: cash('CASH_IN'),
        issued: value, returned: cash('CASH_OUT'), limit: player.targetCents });
      const playerLedger = { ...ledger, transactionIds: txs.map((row) => row.id) };
      terminal.terminalFundingEvents.push({ fundingId: player.fundingId, type: 'OPENING', playerId: player.playerId,
        cashReceivedCents: result.received, cashReturnedCents: result.returned, reserveUsedCents: result.reserve,
        cashAddedToReserveCents: result.excess, allocatedCents: result.issued,
        issuedChips: moves.map((row) => ({ colorId: row.chipColorId, quantity: row.quantity })),
        movementIds: moves.map((row) => row.id), transactionIds: playerLedger.transactionIds, operationIntentId: intent.id,
        confirmedAt: terminal.confirmedAt, provenance: { kind: 'ORIGINAL' } });
      const playerInfo = { ...info, id: uuid(), player: player.playerId };
      companions.push(context.audit({ action: 'BUY_IN_COMMITTED', session, ledger: playerLedger,
        chips: { ...chips, movementIds: moves.map((row) => row.id) }, fundingId: player.fundingId, playerId: player.playerId,
        allocationId: payload.startExecutionPlan.allocation.allocationId, provenance: 'ORIGINAL' }, playerInfo));
      if (result.reserve) companions.push(context.audit({ action: 'CARRY_IN_COMMITTED', session, ledger: playerLedger,
        playerId: player.playerId, amountCents: result.reserve }, { ...playerInfo, id: uuid() }));
    }
  } else if (payload.kind === 'CHIP_REDEMPTION') {
    verify(context.game?.sessionId === payload.sessionId, 'Redemption session changed');
    const active = context.roster().filter(({ status }) => status === 'SELECTED');
    const player = active.find((row) => row.id === payload.participantId && row.playerId === payload.playerId);
    const proof = redemptionProof(intent, terminal, booked.movements);
    verify(player && (!proof.participationEnded || active.length >= 3), 'Redemption participant is no longer eligible');
    terminal.terminalRedemption = proof;
    if (proof.participationEnded) mutations.push({ table: 'gameParticipants', mode: 'replace',
      record: { ...player, removedAt: null, status: 'EXITED', exitedAt: context.stamp,
        exitEvidence: { kind: 'FULL_REDEMPTION', operationIntentId: intent.id } } });
    companions.push(context.audit({ action: 'CHIP_REDEMPTION_COMMITTED', kind: 'REDEMPTION', redemption: proof }, info));
  } else if (payload.kind === 'CASH_WITHDRAWAL') {
    companions.push(context.audit({ action: 'CASH_WITHDRAWAL_COMMITTED', ledger, playerId: payload.playerId,
      amountCents: resolution.cashOutCents }, info));
  } else if (payload.kind === 'CHIP_EXCHANGE') {
    companions.push(context.audit({ action: 'CHIP_EXCHANGE_COMMITTED', chips }, info));
  } else if (payload.kind === 'CHIP_STOCK_CHANGE') {
    const actions = { STOCK_ADD: 'CHIP_STOCK_ADDED', STOCK_REMOVE: 'CHIP_STOCK_REMOVED', STOCK_DISABLE: 'CHIP_STOCK_DISABLED',
      STOCK_ENABLE: 'CHIP_STOCK_ENABLED', STOCK_MISSING: 'CHIP_STOCK_MISSING', STOCK_FOUND: 'CHIP_STOCK_FOUND' } as const;
    companions.push(context.audit({ action: actions[payload.action], chips, reason: payload.reason }, info));
    if (recovery || mode !== 'COMMIT_FULL') {
      patch = { safetyGates: { ...context.root.safetyGates, chipInventoryRequired: true } };
    }
  } else if (payload.kind === 'CASH_SHORTAGE_REPLENISH') {
    const row = context.data.cashReconciliations.find((item) => item.id === payload.controlId);
    verify(row?.status === 'MISMATCH', 'Shortage control no longer open');
    mutations.push({ table: 'cashReconciliations', mode: 'replace', record: { ...row, causeCode: 'CR07',
      operationIntentIds: [...row.operationIntentIds, intent.id] } });
    companions.push(context.audit({ action: 'CASH_SHORTAGE_REPLENISHED', amountCents: resolution.cashInCents,
      controlId: row.id, intentId: intent.id }, info));
  } else if (payload.kind === 'GAME_SETTLEMENT') {
    const { game, inventory, revision } = await closingRevision(context, intent, projection);
    const pool = context.data.accounts.find((row) => row.type === 'GAME_POOL' && row.ownerId === game.sessionId);
    verify(pool, 'Unknown pool');
    mutations.push({ table: 'gameRevisions', mode: 'add', record: revision },
      { table: 'games', mode: 'replace', record: { ...game, status: 'COMPLETED', verificationStatus: 'VERIFIED',
        currentRevisionId: revision.id, revisionNumber: revision.revisionNumber, completedAt: context.stamp } },
      { table: 'gameDrafts', mode: 'delete', key: game.id },
      { table: 'accounts', mode: 'replace', record: { ...pool, status: 'CLOSED', closedAt: context.stamp } });
    // UX-23 R2: a settlement moves no cash, so it adds no cash count; an existing requirement stays as it was.
    const cashCheckRequired = context.root.safetyGates.cashCheckRequired;
    patch = { activeDraftId: null, safetyGates: { ...context.root.safetyGates, cashCheckRequired } };
    companions.push(context.audit({ action: 'SESSION_SETTLED', session: sessionRef(game), inventoryId: inventory?.id ?? null, ledger, chips,
      revision: revisionRef(revision), closedPoolBalanceCents: 0, cashCheckRequired }, info));
  } else if (payload.kind === 'SESSION_PLAYER_REMOVE' || payload.kind === 'GAME_CANCELLATION') {
    const member = payload.kind === 'SESSION_PLAYER_REMOVE' ? context.roster().find((row) => row.id === payload.participantId) : undefined;
    verify(payload.kind === 'GAME_CANCELLATION' || member?.status === 'SELECTED', 'Removed participant changed');
    terminal.fundingClosures = projectClosures(context, intent);
    const effect = applyClosure(context, { reason: payload.kind === 'GAME_CANCELLATION' ? payload.reason : '',
      ...(member && { member }), closures: terminal.fundingClosures, ledger, chips, intent });
    mutations.push(...effect.mutations);
    patch = effect.rootPatch;
    if (effect.audit) companions.push(effect.audit);
  } else {
    verify(false, 'No terminal effect implementation for this intent');
  }
  if (recovery) companions.push(context.audit({ action: 'RECOVERY_COMPLETED', intentId: intent.id, finalStatus: terminal.status },
    { ...info, id: uuid() }));
  const safetyGates = patch?.safetyGates ?? gates(context, []);
  const finalSafety = { ...safetyGates, locks: safetyGates.locks.filter((item) => item.lock !== 'RECOVERY_REQUIRED'),
    cashCheckRequired: safetyGates.cashCheckRequired || (recovery && (resolution.cashInCents > 0 || resolution.cashOutCents > 0)) };
  mutations.push({ table: 'operationIntents', mode: 'replace', record: terminal });
  return { mutations, effect: mutations.length > 1 ? 'B' : 'R', phase: 'FINAL', companions, capacityRecords: [],
    rootPatch: { ...patch, activeOperationIntentId: null, safetyGates: finalSafety },
    audit: context.audit(mode === 'COMMIT_FULL' ? { action: 'INTENT_COMMITTED', intentId: intent.id, ledger, chips } :
      { action: 'INTENT_RESOLVED_PARTIAL', intentId: intent.id, ledger, chips, reason: reason! }, { ...info, id: context.request.commandId }) };
}
