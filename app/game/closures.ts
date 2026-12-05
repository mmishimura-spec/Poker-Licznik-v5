import { checkExit, terminalRedemptions } from './redemption';
import { commandSchemas } from '../contracts';
import type { TableRecord, Uuid } from '../contracts';
import { add, exact, persisted, unique } from '../finance/exact';
import { closeFunding } from '../finance/ledger';
import { nextRevision } from '../storage/internal/state';
import type { InternalRules, Mutation, PlannedEffect } from '../storage/internal/writer';
import { gameRule, standard, uuid, verify } from './context';
import type { GameContext } from './context';
import { freshCash, freshInventory } from './controls';
import { chipMovement } from './operations';
import { cashMove, prepare, transaction } from './physical';
import type { Intent, PhysicalPlan, PlannedMovement, PlannedTransaction } from './physical';
import { sessionRef } from './sessions';

type Closure = Intent['fundingClosures'][number];
type Choice = ReturnType<typeof commandSchemas.GAME_CANCELLATION.parse>['refundChoices'][number];

function build(context: GameContext, id: Uuid, choices: readonly Choice[], member?: TableRecord<'gameParticipants'>) {
  const funding = context.funding();
  const game = context.game!, set = context.gameSet(), sessionId = game.sessionId;
  const sources = [...funding.sources.values()].filter(({ session, event }) => session === sessionId &&
    event.provenance.kind === 'ORIGINAL' && !funding.closed.has(event.fundingId) &&
    (!member || event.playerId === member.playerId));
  const selected = unique(choices, (choice) => choice.fundingId);
  verify(sources.length === selected.size && sources.every(({ event }) => selected.has(event.fundingId)), 'Refund choices must cover all effective sources');
  const transactions: PlannedTransaction[] = [], movements: PlannedMovement[] = [], cash: PhysicalPlan['cashMovements'] = [];
  const closures: Closure[] = [];
  for (const { event } of sources) {
    const choice = selected.get(event.fundingId)!;
    const returned = choice.action === 'KEEP' ? 0 : persisted(exact(event.cashReceivedCents) - exact(event.cashReturnedCents));
    const postings = closeFunding(context.account('CASH', null), context.account('PLAYER_RESERVE', event.playerId),
      context.account('GAME_POOL', sessionId), { received: event.cashReceivedCents, returned: event.cashReturnedCents,
        reserve: event.reserveUsedCents, issued: event.allocatedCents, excess: event.cashAddedToReserveCents }, choice.action);
    const tx = transaction(context, member && !returned ? 'RESERVE_TRANSFER' :
      member && returned && event.reserveUsedCents === 0 && event.cashAddedToReserveCents === 0 ? 'REFUND' : 'GAME_CANCELLATION',
    postings, { sessionId, playerId: event.playerId, cashEffectType: returned ? 'CASH_OUT' : 'NONE' });
    transactions.push(tx);
    const chips = event.issuedChips.map(({ colorId, quantity }) => chipMovement(set, id, sessionId, event.playerId,
      member ? 'PLAYER_REMOVAL_RETURN' : 'CANCELLATION_RETURN', 'IN_GAME', 'AVAILABLE', colorId, quantity, tx.transactionId));
    movements.push(...chips);
    if (returned) cash.push(cashMove(returned, 'CASH_OUT', event.playerId, event.fundingId));
    const refs = { fundingId: event.fundingId, transactionIds: [tx.transactionId], movementIds: chips.map((row) => row.movementId) };
    closures.push(choice.action === 'KEEP' ? { ...refs, action: 'KEEP', refundedCashCents: 0 } :
      { ...refs, action: 'REFUND', refundedCashCents: returned });
  }
  return { transactions, movements, cash, closures };
}

export function projectClosures(context: GameContext, intent: Intent): Closure[] {
  const payload = intent.payload;
  verify(payload.kind === 'GAME_CANCELLATION' || payload.kind === 'SESSION_PLAYER_REMOVE', 'No closure operation');
  const result = context.funding();
  return payload.refundChoices.map(({ action, fundingId }) => {
    const saved = result.sources.get(fundingId);
    verify(saved && !result.closed.has(fundingId) && saved.session === intent.sessionId, 'Closure source no longer effective');
    const index = payload.planData.closingFundingIds.indexOf(fundingId);
    const transaction = payload.planData.transactions[index];
    verify(index >= 0 && transaction?.playerId === saved.event.playerId, 'Incorrect closure attribution');
    const movementIds = payload.planData.movements.filter((row) => row.transactionId === transaction.transactionId)
      .map((row) => row.movementId);
    const refs = { fundingId, transactionIds: [transaction.transactionId], movementIds };
    return action === 'KEEP' ? { ...refs, action, refundedCashCents: 0 } : { ...refs, action,
      refundedCashCents: persisted(exact(saved.event.cashReceivedCents) - exact(saved.event.cashReturnedCents)) };
  });
}

export function applyClosure(context: GameContext, options: { reason: string; member?: TableRecord<'gameParticipants'>;
  closures: Closure[]; ledger: Extract<Parameters<GameContext['audit']>[0], { action: 'SESSION_PLAYER_REMOVED' }>['ledger'];
  chips: Extract<Parameters<GameContext['audit']>[0], { action: 'SESSION_PLAYER_REMOVED' }>['chips'];
  intent?: Intent }): PlannedEffect {
  const game = context.game!, { member, closures, ledger, chips, intent } = options;
  if (member) {
    const draft = context.draft;
    verify(draft?.state === 'PREPARATION', 'Removal requires preparation');
    const funding = context.funding();
    const replan = [...funding.sources].every(([id, source]) =>
      source.session !== game.sessionId || funding.closed.has(id) || closures.some((row) => row.fundingId === id));
    return { mutations: [{ table: 'gameParticipants', mode: 'replace', record: { ...member, status: 'REMOVED', removedAt: context.stamp } },
      { table: 'gameDrafts', mode: 'replace', record: { ...draft, draftRevision: nextRevision(draft.draftRevision),
        updatedAt: context.stamp, payload: { ...draft.payload, selectedPlayerIds: draft.payload.selectedPlayerIds.filter((id) => id !== member.playerId),
          fundingProposals: draft.payload.fundingProposals.filter((row) => row.playerId !== member.playerId),
          ...(replan && { acceptedAllocation: null, startExecutionPlan: null }) } } }],
    audit: context.audit({ action: 'SESSION_PLAYER_REMOVED', session: sessionRef(game), participantId: member.id,
      playerId: member.playerId, fundingClosures: closures, ledger, chips }, { player: member.playerId,
      ...(intent && { id: uuid(), intent: intent.id }) }) };
  }
  const roster = context.roster(game).filter((row) => row.status !== 'EXITED');
  verify(roster.length === context.roster(game).length, 'Cannot cancel a session with an exited participant');
  const prepared = intent && context.data.auditEvents.find((row) =>
    row.payload.action === 'INTENT_PREPARED' && row.operationIntentId === intent.id && row.dataGenerationId === intent.dataGenerationId);
  verify(!intent || prepared, 'Cancellation requires retained PREPARED');
  const control = freshCash(context, game.sessionId, undefined, prepared?.technicalRevision);
  const inventory = prepared ? freshInventory(context, context.gameSet(), game.sessionId, prepared.technicalRevision) :
    context.data.chipInventories.find((row) => row.sessionId === game.sessionId &&
      (row.status === 'MATCHED' || row.status === 'RESOLVED'));
  const pool = context.data.accounts.find((row) => row.id === context.account('GAME_POOL', game.sessionId));
  verify(pool, 'Cancellation requires pool account');
  const mutations: Mutation[] = [{ table: 'games', mode: 'delete', key: game.id },
    ...roster.map((row) => ({ table: 'gameParticipants' as const, mode: 'delete' as const, key: row.id })),
    { table: 'accounts', mode: 'replace', record: { ...pool, status: 'CLOSED', closedAt: context.stamp } }];
  if (context.draft) mutations.push({ table: 'gameDrafts', mode: 'delete', key: game.id });
  return { mutations, rootPatch: { activeGameId: null, activeDraftId: null, nextGameNumber: game.gameNumber,
    ...(intent && { safetyGates: { ...context.root.safetyGates, cashCheckRequired: true } }) },
  phase: 'FINAL', audit: context.audit({ action: 'SESSION_CANCELLED', formerGameId: game.id, sessionId: game.sessionId,
    reason: options.reason, gameNumber: game.gameNumber, numberReleased: true, closedPoolBalanceCents: 0,
    cashReconciliationId: control.id, chipInventoryId: inventory?.id ?? null,
    fundingClosures: closures, movementIds: chips.movementIds, transactionIds: ledger.transactionIds,
    participants: roster.map(({ id, playerId, playerNameSnapshot, position, status }) => ({ id, playerId, playerNameSnapshot, position, status })) },
  intent ? { id: uuid(), intent: intent.id } : {}) };
}

export const closureRules: InternalRules = {
  SESSION_PLAYER_REMOVE: gameRule('B', standard('SESSION_PLAYER_REMOVED'), (context) => {
    const command = commandSchemas.SESSION_PLAYER_REMOVE.parse(context.request.payload);
    const game = context.session(command.sessionId, 'PREPARATION');
    context.activeDraft('PREPARATION');
    const member = context.roster().find((row) => row.id === command.participantId);
    verify(member?.status === 'SELECTED', 'Player is not selected');
    const id = uuid();
    const planned = build(context, id, command.refundChoices, member);
    if (!planned.closures.length) return applyClosure(context, { member, reason: '', closures: [],
      ledger: { transactionIds: [], balanceChanges: [] }, chips: { movementIds: [], quantityChanges: [] } });
    return prepare(context, { kind: 'SESSION_PLAYER_REMOVE', participantId: member.id, playerId: member.playerId, sessionId: game.sessionId,
      refundChoices: command.refundChoices }, { ...planned, id, sessionId: game.sessionId, playerId: member.playerId, amountCents: null,
      closingFundingIds: planned.closures.map(({ fundingId }) => fundingId) });
  }, { receiptActions: ['INTENT_PREPARED'] }),
  GAME_CANCELLATION: gameRule('B', standard('SESSION_CANCELLED'), (context) => {
    const command = commandSchemas.GAME_CANCELLATION.parse(context.request.payload);
    const game = context.session(command.sessionId, 'PREPARATION', 'IN_PROGRESS', 'COUNTING');
    const redemptions = terminalRedemptions(context, game.sessionId);
    const exited = context.roster(game).filter((row) => row.status === 'EXITED');
    for (const player of exited) checkExit(context, player, game.sessionId, redemptions);
    verify(!redemptions.length && !exited.length, 'Cancellation is unavailable after redemption or participant exit');
    const set = context.gameSet();
    freshCash(context, game.sessionId);
    const id = uuid();
    const planned = build(context, id, command.refundChoices);
    const expected = new Map<Uuid, bigint>();
    for (const row of planned.movements) add(expected, row.chipColorId, exact(row.quantity));
    const presented = unique(command.returnedChips, ({ colorId }) => colorId);
    const sessionStock = context.chips();
    verify([...presented.keys()].every((colorId) => set.colors.some((row) => row.colorId === colorId)) &&
      set.colors.every(({ colorId }) => (presented.get(colorId)?.quantity ?? 0) === sessionStock.sessionCount(game.sessionId, colorId)),
    'Cancellation must return the actual in-game stock by color');
    const exchanged = context.data.chipMovements.some((row) => row.sessionId === game.sessionId &&
      (row.type === 'EXCHANGE_IN' || row.type === 'EXCHANGE_OUT' || row.type === 'INVENTORY_ADJUSTMENT'));
    const changed = set.colors.some(({ colorId }) => (expected.get(colorId) ?? 0n) !== exact(presented.get(colorId)?.quantity ?? 0));
    if (exchanged || changed) {
      // The session ledger proves the mix after exchanges. It does not identify a funding source for each chip.
      planned.movements = [...presented.values()].filter(({ quantity }) => quantity > 0).map(({ colorId, quantity }) =>
        chipMovement(set, id, game.sessionId, null, 'CANCELLATION_RETURN', 'IN_GAME', 'AVAILABLE', colorId, quantity));
    }
    if (!planned.closures.length) return applyClosure(context, { reason: command.reason, closures: [],
      ledger: { transactionIds: [], balanceChanges: [] }, chips: { movementIds: [], quantityChanges: [] } });
    freshInventory(context, set, game.sessionId);
    return prepare(context, { kind: 'GAME_CANCELLATION', gameId: game.id, sessionId: game.sessionId, reason: command.reason,
      returnedChips: command.returnedChips, refundChoices: command.refundChoices },
    { ...planned, id, sessionId: game.sessionId, playerId: null, amountCents: null,
      closingFundingIds: planned.closures.map(({ fundingId }) => fundingId) });
  }, { receiptActions: ['INTENT_PREPARED'] }),
};
