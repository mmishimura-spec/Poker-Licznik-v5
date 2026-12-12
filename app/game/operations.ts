import { commandSchemas } from '../contracts';
import type { TableRecord, Uuid } from '../contracts';
import { validateSettlement } from '../finance/chips';
import { add, exact, persisted, unique } from '../finance/exact';
import { fund, settle, withdraw } from '../finance/ledger';
import { requireState } from '../storage/internal/schema';
import { same } from '../storage/internal/state';
import type { InternalRules } from '../storage/internal/writer';
import { allocationInput, validateAllocation } from './allocation';
import { gameRule, standard, uuid, verify } from './context';
import type { GameContext } from './context';
import { hasOpenCashControl, hasOpenInventory, settlementInventory } from './controls';
import { cashMove, movement, prepare, transaction } from './physical';
import type { PlannedMovement } from './physical';

const preflight = { requiresPreflight: true };

export function chipMovement(set: TableRecord<'chipSets'>, operation: Uuid, game: Uuid | null, player: Uuid | null,
  type: PlannedMovement['type'], source: PlannedMovement['source'], destination: PlannedMovement['destination'],
  colorId: Uuid, quantity: number, ref: Uuid | null = null) {
  const color = set.colors.find((row) => row.colorId === colorId);
  verify(color, 'Unknown chip color');
  return movement(operation, { type, source, destination, playerId: player, sessionId: game, chipColorId: color.colorId,
    chipSetVersionId: set.id, denominationCents: color.denominationCents, quantity, transactionId: ref });
}

export function prepareBuyIn(context: GameContext) {
  const command = commandSchemas.BUY_IN.parse(context.request.payload);
  const game = context.session(command.sessionId, 'PREPARATION'), draft = context.activeDraft('PREPARATION');
  const plan = draft.payload.startExecutionPlan;
  const player = plan?.players.find((row) => row.participantId === command.participantId);
  verify(plan && player && context.roster(game).some(({ id, status }) => id === player.participantId && status === 'SELECTED') &&
    same(plan.allocation, command.allocation) && player.cashOfferedCents === command.cashOfferedCents &&
    player.targetCents === command.targetCents, 'Not part of the frozen allocation');
  const proven = context.funding();
  verify(!proven.sources.has(player.fundingId), 'Funding already assigned');
  for (const priorPlayer of plan.players) {
    const event = proven.sources.get(priorPlayer.fundingId)?.event;
    verify(!event || (!proven.closed.has(event.fundingId) && event.allocatedCents === priorPlayer.allocatedCents &&
      same(event.issuedChips, priorPlayer.issuedChips) && event.cashReceivedCents === priorPlayer.cashOfferedCents &&
      event.cashReturnedCents === 0), 'Earlier funding drifted from frozen start; reconcile before continuing');
  }
  const prior = context.data.operationIntents.find((row) => row.payload.kind === 'BUY_IN' &&
    row.sessionId === game.sessionId && row.payload.startPlanRef.kind === 'FIRST');
  if (prior) {
    verify(prior.payload.kind === 'BUY_IN' && prior.payload.startPlanRef.kind === 'FIRST' &&
      same(prior.payload.startPlanRef.startExecutionPlan, plan), 'Frozen starting plan was changed');
  }
  const reserve = context.account('PLAYER_RESERVE', player.playerId), pool = context.account('GAME_POOL', game.sessionId),
    cash = context.account('CASH', null);
  const ledger = context.ledger();
  verify(ledger.balances.get(reserve) === player.reserveBeforeCents, 'Starting reserve changed');
  const { result, issue } = fund(cash, reserve, pool, { type: 'OPENING', availableReserve: player.reserveBeforeCents,
    received: player.cashOfferedCents, issued: player.allocatedCents, returned: 0, limit: player.targetCents });
  const entry = transaction(context, result.received === 0 ? 'CARRY_IN' : 'BUY_IN', issue,
    { sessionId: game.sessionId, playerId: player.playerId, cashEffectType: result.received === 0 ? 'NONE' : 'CASH_IN' });
  const id = uuid();
  const set = context.gameSet();
  return prepare(context, { kind: 'BUY_IN', allocation: plan.allocation, cashOfferedCents: player.cashOfferedCents,
    targetCents: player.targetCents, participantId: player.participantId, playerId: player.playerId, fundingId: player.fundingId,
    reserveBeforeCents: player.reserveBeforeCents, sessionId: game.sessionId, startPlanRef: prior
      ? { kind: 'CONTINUATION', firstIntentId: prior.id, firstPlanHash: prior.planHash }
      : { kind: 'FIRST', startExecutionPlan: plan } },
  { id, sessionId: game.sessionId, playerId: player.playerId, amountCents: result.issued, transactions: [entry],
    fundingIds: [player.fundingId], movements: player.issuedChips.map(({ colorId, quantity }) => chipMovement(set, id,
      game.sessionId, player.playerId, 'INITIAL_DEAL', 'AVAILABLE', 'IN_GAME', colorId, quantity, entry.transactionId)),
    cash: result.received ? [cashMove(result.received, 'CASH_IN', player.playerId, player.fundingId)] : [] });
}

// SIMPLIFY-UX UX-29: the whole starting deal of the frozen plan as one durable PREPARED intent before any chips or cash
// change hands. One FULL confirmation books every player atomically; a partial or uncertain deal goes through the
// ordinary recovery per planned movement, never by repeating movements. Funding stays one OPENING event per player.
function prepareStartDeal(context: GameContext) {
  const command = commandSchemas.START_DEAL.parse(context.request.payload);
  const game = context.session(command.sessionId, 'PREPARATION'), draft = context.activeDraft('PREPARATION');
  const plan = draft.payload.startExecutionPlan;
  verify(plan && same(plan.allocation, command.allocation), 'Not the frozen starting allocation');
  const roster = context.roster(game).filter((row) => row.status === 'SELECTED');
  verify(roster.length === plan.players.length && plan.players.every((player) => roster.some((member) =>
    member.id === player.participantId && member.playerId === player.playerId)), 'Roster differs from the frozen plan');
  const proven = context.funding();
  verify(plan.players.every((player) => !proven.sources.has(player.fundingId)), 'Starting funding already assigned');
  verify(!context.data.operationIntents.some((row) => row.sessionId === game.sessionId && row.payload.kind === 'BUY_IN' &&
    row.status !== 'CANCELLED'), 'Starting deal already continued per player');
  const ledger = context.ledger(), cash = context.account('CASH', null), pool = context.account('GAME_POOL', game.sessionId);
  const id = uuid(), set = context.gameSet();
  const transactions = [], movements = [], cashMoves = [];
  let issued = 0n;
  for (const player of plan.players) {
    const reserve = context.account('PLAYER_RESERVE', player.playerId);
    verify(ledger.balances.get(reserve) === player.reserveBeforeCents, 'Starting reserve changed');
    const { result, issue } = fund(cash, reserve, pool, { type: 'OPENING', availableReserve: player.reserveBeforeCents,
      received: player.cashOfferedCents, issued: player.allocatedCents, returned: 0, limit: player.targetCents });
    const entry = transaction(context, result.received === 0 ? 'CARRY_IN' : 'BUY_IN', issue,
      { sessionId: game.sessionId, playerId: player.playerId, cashEffectType: result.received === 0 ? 'NONE' : 'CASH_IN' });
    transactions.push(entry);
    movements.push(...player.issuedChips.map(({ colorId, quantity }) => chipMovement(set, id, game.sessionId, player.playerId,
      'INITIAL_DEAL', 'AVAILABLE', 'IN_GAME', colorId, quantity, entry.transactionId)));
    if (result.received) cashMoves.push(cashMove(result.received, 'CASH_IN', player.playerId, player.fundingId));
    issued += exact(result.issued);
  }
  return prepare(context, { kind: 'START_DEAL', sessionId: game.sessionId, startExecutionPlan: plan },
    { id, sessionId: game.sessionId, playerId: null, amountCents: persisted(issued, 1), transactions, movements, cash: cashMoves,
      fundingIds: plan.players.map((player) => player.fundingId) });
}

async function prepareRebuy(context: GameContext) {
  const command = commandSchemas.REBUY.parse(context.request.payload);
  const game = context.session(command.sessionId, 'IN_PROGRESS');
  verify(command.requestedCents <= 10000000, 'Rebuy amount outside allowed range');
  const player = context.roster(game).find((row) => row.id === command.participantId);
  verify(player?.status === 'SELECTED', 'Rebuy requires a selected participant');
  const reserve = context.account('PLAYER_RESERVE', player.playerId), pool = context.account('GAME_POOL', game.sessionId);
  const reserveBeforeCents = context.ledger().balances.get(reserve)!;
  requireState(command.source === 'CASH' || reserveBeforeCents >= command.requestedCents, 'INSUFFICIENT_RESERVE', 'Not enough reserve');
  const input = await allocationInput(context, 'REBUY', [{ playerId: player.playerId, targetCents: command.requestedCents }],
    command.allocation.solverVersion ?? '5.0.0');
  const allocation = (await validateAllocation(input, command.allocation)).get(player.playerId)!;
  const id = uuid(), fundingId = uuid(), set = context.gameSet();
  const { result, issue } = fund(context.account('CASH', null), reserve, pool, { type: 'REBUY',
    source: command.source, availableReserve: reserveBeforeCents, received: command.source === 'CASH' ? command.requestedCents : 0,
    returned: 0, issued: allocation.allocatedCents });
  const tx = transaction(context, 'REBUY', issue, { sessionId: game.sessionId, playerId: player.playerId,
    cashEffectType: result.received ? 'CASH_IN' : 'NONE' });
  return prepare(context, { kind: 'REBUY', allocation: command.allocation, participantId: player.id, playerId: player.playerId,
    fundingId, requestedCents: command.requestedCents, reserveBeforeCents, sessionId: game.sessionId, source: command.source },
  { id, playerId: player.playerId, sessionId: game.sessionId, amountCents: result.issued, transactions: [tx], fundingIds: [fundingId],
    cash: result.received ? [cashMove(result.received, 'CASH_IN', player.playerId, fundingId)] : [],
    movements: allocation.chips.filter(({ count }) => count > 0).map(({ colorId, count }) => chipMovement(set, id, game.sessionId,
      player.playerId, 'REBUY_ISSUE', 'AVAILABLE', 'IN_GAME', colorId, count, tx.transactionId)) });
}

export function settlementCounts(context: GameContext, counts: ReturnType<typeof commandSchemas.GAME_SETTLEMENT.parse>['counts']) {
  const game = context.game, set = context.gameSet();
  verify(game, 'No game to settle');
  const roster = context.roster().filter((row) => row.status === 'SELECTED'), groups = unique(counts, (row) => row.participantId);
  verify(groups.size === roster.length && roster.length >= 2, 'Counts must cover the selected roster');
  const colors = set.colors.filter(({ status }) => status === 'ACTIVE'), aggregate = new Map<Uuid, bigint>();
  const byPlayer = roster.map((player) => {
    const row = groups.get(player.id);
    verify(row, 'Participant count missing');
    const items = unique(row.counts, ({ colorId }) => colorId);
    verify(items.size === colors.length, 'Count must contain all active colors');
    let value = 0n;
    for (const color of colors) {
      const item = items.get(color.colorId);
      verify(item, 'Participant color missing');
      const quantity = exact(item.quantity);
      add(aggregate, color.colorId, quantity);
      value += quantity * exact(color.denominationCents, 5);
    }
    return { player, chips: row.counts, value: persisted(value) };
  });
  const ledger = context.ledger(), pool = context.account('GAME_POOL', game.sessionId), poolCents = ledger.balances.get(pool)!;
  const chipProjection = context.chips();
  const totals = colors.map(({ colorId }) => ({ colorId, quantity: persisted(aggregate.get(colorId) ?? 0n) }));
  validateSettlement(set, poolCents, totals, (id) => chipProjection.sessionCount(game.sessionId, id));
  return { byPlayer, totals, pool, poolCents };
}

export const operationRules: InternalRules = {
  BUY_IN: gameRule('R', standard('INTENT_PREPARED'), prepareBuyIn, preflight),
  START_DEAL: gameRule('R', standard('INTENT_PREPARED'), prepareStartDeal, preflight),
  REBUY: gameRule('R', standard('INTENT_PREPARED'), prepareRebuy, preflight),
  CASH_WITHDRAWAL: gameRule('R', standard('INTENT_PREPARED'), (context) => {
    const command = commandSchemas.CASH_WITHDRAWAL.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    verify(command.requestedCents <= 10000000, 'Withdrawal amount outside allowed range');
    // UX-23 R2: the withdrawal confirms the amount actually handed over (FULL of its plan); no routine count of the whole cash.
    verify(!hasOpenCashControl(context), 'An open cash control must be finished');
    const reserve = context.account('PLAYER_RESERVE', command.playerId), cash = context.account('CASH', null);
    const before = context.ledger().balances.get(reserve)!;
    requireState(before >= command.requestedCents, 'INSUFFICIENT_RESERVE', 'Insufficient reserve for withdrawal');
    const tx = transaction(context, 'CASH_WITHDRAWAL', withdraw(cash, reserve, command.requestedCents),
      { sessionId: null, playerId: command.playerId, cashEffectType: 'CASH_OUT' });
    return prepare(context, { kind: 'CASH_WITHDRAWAL', playerId: command.playerId, requestedCents: command.requestedCents,
      reserveBeforeCents: before }, { id: uuid(), sessionId: null, playerId: command.playerId, amountCents: command.requestedCents,
      transactions: [tx], cash: [cashMove(command.requestedCents, 'CASH_OUT', command.playerId, null)] });
  }, preflight),
  CHIP_EXCHANGE: gameRule('R', standard('INTENT_PREPARED'), (context) => {
    const command = commandSchemas.CHIP_EXCHANGE.parse(context.request.payload);
    const game = context.session(command.sessionId, 'IN_PROGRESS'), set = context.gameSet(), id = uuid();
    verify(context.roster(game).some((row) => row.playerId === command.playerId && row.status === 'SELECTED'), 'Wrong exchange participant');
    const rows = (items: typeof command.issued, issued: boolean) => [...unique(items, (row) => row.colorId).values()]
      .filter((row) => row.quantity > 0).map(({ colorId, quantity }) => chipMovement(set, id, game.sessionId, command.playerId,
        issued ? 'EXCHANGE_OUT' : 'EXCHANGE_IN', issued ? 'AVAILABLE' : 'IN_GAME', issued ? 'IN_GAME' : 'AVAILABLE', colorId, quantity));
    return prepare(context, { kind: 'CHIP_EXCHANGE', sessionId: game.sessionId, playerId: command.playerId,
      issued: command.issued, returned: command.returned }, { id, sessionId: game.sessionId, playerId: command.playerId,
      amountCents: null, movements: [...rows(command.returned, false), ...rows(command.issued, true)] });
  }, preflight),
  CHIP_STOCK_CHANGE: gameRule('R', standard('INTENT_PREPARED'), (context) => {
    const command = commandSchemas.CHIP_STOCK_CHANGE.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    const set = context.activeSet(), id = uuid();
    verify(command.versionId === set.id, 'Incorrect active chip version');
    verify(!hasOpenInventory(context.data.chipInventories, context.root.dataGenerationId), 'An open chip inventory must be reconciled');
    const rows = unique(command.counts, (row) => row.colorId + ':' + row.source + ':' + row.destination);
    return prepare(context, { kind: 'CHIP_STOCK_CHANGE', versionId: set.id, action: command.action, counts: command.counts,
      reason: command.reason }, { id, sessionId: null, playerId: null, amountCents: null,
      movements: [...rows.values()].map(({ colorId, quantity, source, destination }) =>
        chipMovement(set, id, null, null, command.action, source, destination, colorId, quantity)) });
  }, preflight),
  CASH_SHORTAGE_REPLENISH: gameRule('R', standard('INTENT_PREPARED'), (context) => {
    const command = commandSchemas.CASH_SHORTAGE_REPLENISH.parse(context.request.payload);
    const row = context.data.cashReconciliations.find(({ id }) => id === command.controlId);
    const observation = row?.observations.at(-1);
    verify(row?.status === 'MISMATCH' && row.dataGenerationId === context.root.dataGenerationId && observation &&
      observation.businessRevision === context.root.businessRevision && observation.expectedCashCents === context.ledger().cash &&
      observation.differenceCents <= -command.amountCents, 'No current confirmed shortage for this amount');
    verify(!context.data.auditEvents.some(({ payload, technicalRevision }) => payload.action === 'CASH_SHORTAGE_REPLENISHED' &&
      payload.controlId === row.id && technicalRevision > observation.technicalRevision), 'New count required after replenishment');
    return prepare(context, { kind: 'CASH_SHORTAGE_REPLENISH', controlId: row.id, reason: command.reason, amountCents: command.amountCents },
      { id: uuid(), sessionId: row.sessionId, playerId: null, amountCents: command.amountCents,
        cash: [cashMove(command.amountCents, 'CASH_IN', null, null)] });
  }, { ...preflight, control: 'CASH' }),
  GAME_SETTLEMENT: gameRule('R', standard('INTENT_PREPARED'), (context) => {
    const command = commandSchemas.GAME_SETTLEMENT.parse(context.request.payload);
    const game = context.session(command.sessionId, 'COUNTING'), set = context.gameSet();
    context.activeDraft('COUNTING');
    verify(!hasOpenInventory(context.data.chipInventories, context.root.dataGenerationId), 'An open chip inventory must be reconciled');
    settlementInventory(context, set, game.sessionId);
    const result = settlementCounts(context, command.counts);
    const revisionId = uuid(), id = uuid();
    const tx = transaction(context, 'GAME_SETTLEMENT', settle(result.pool, result.poolCents, result.byPlayer.map(({ player, value }) =>
      ({ accountId: context.account('PLAYER_RESERVE', player.playerId), cents: value }))), { revisionId });
    return prepare(context, { kind: 'GAME_SETTLEMENT', sessionId: game.sessionId, gameId: game.id, revisionId, counts: command.counts },
      { id, sessionId: game.sessionId, playerId: null, amountCents: result.poolCents, transactions: [tx],
        movements: result.totals.filter(({ quantity }) => quantity > 0).map(({ colorId, quantity }) => chipMovement(set, id,
          game.sessionId, null, 'SETTLEMENT_RETURN', 'IN_GAME', 'AVAILABLE', colorId, quantity, tx.transactionId)) });
  }, preflight),
};
