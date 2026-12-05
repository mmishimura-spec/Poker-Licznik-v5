import { commandSchemas, contractSchemas } from '../contracts';
import type { TableRecord, Uuid } from '../contracts';
import { exact, persisted, unique } from '../finance/exact';
import { reserveTransfer } from '../finance/ledger';
import { checkReceipt, same } from '../storage/internal/state';
import { StorageError } from '../storage/internal/schema';
import type { InternalRules } from '../storage/internal/writer';
import { gameRule, standard, uuid, verify } from './context';
import type { GameContext } from './context';
import { chipMovement } from './operations';
import { prepare, transaction } from './physical';
import type { Intent, PlannedMovement } from './physical';

export class RedemptionRequiresSettlement extends StorageError {
  readonly nextCommands = ['COUNTING_START', 'GAME_SETTLEMENT'] as const;
  constructor(readonly sessionId: Uuid) {
    super('VALIDATION_FAILED', 'Use COUNTING_START and GAME_SETTLEMENT for this session');
  }
}

export function redemptionTransaction(context: GameContext, sessionId: Uuid, playerId: Uuid, amount: number) {
  const pool = context.account('GAME_POOL', sessionId);
  const reserve = context.account('PLAYER_RESERVE', playerId);
  return transaction(context, 'RESERVE_TRANSFER', reserveTransfer(pool, reserve, amount),
    { sessionId, playerId, cashEffectType: 'NONE' });
}

export function redemptionValue(rows: readonly Pick<PlannedMovement, 'quantity' | 'denominationCents'>[]) {
  return persisted(rows.reduce((sum, row) => sum + exact(row.quantity) * exact(row.denominationCents), 0n), 1);
}

export function terminalRedemptions(context: GameContext, sessionId: Uuid) {
  return context.data.operationIntents.flatMap((intent) => {
    if (intent.sessionId !== sessionId || intent.payload.kind !== 'CHIP_REDEMPTION') return [];
    if (intent.status !== 'COMMITTED' && intent.status !== 'RESOLVED_PARTIAL') {
      verify(!intent.terminalRedemption, 'Non-terminal redemption has financial evidence');
      return [];
    }
    const proof = intent.terminalRedemption;
    const events = context.data.auditEvents.filter((row) => row.operationIntentId === intent.id &&
      row.payload.action === 'CHIP_REDEMPTION_COMMITTED');
    const event = events[0];
    verify(events.length === 1 && proof && proof.operationIntentId === intent.id && proof.sessionId === sessionId &&
      proof.playerId === intent.payload.playerId && proof.returnMode === intent.payload.returnMode &&
      proof.chipSetVersionId === intent.payload.chipSetVersionId && proof.participationEnded ===
        (intent.status === 'COMMITTED' && proof.returnMode === 'FULL') &&
      proof.transactionIds.length === intent.committedTransactionIds.length &&
      proof.transactionIds.every((id) => intent.committedTransactionIds.includes(id)) &&
      proof.movementIds.length === intent.committedMovementIds.length &&
      proof.movementIds.every((id) => intent.committedMovementIds.includes(id)) &&
      event?.payload.action === 'CHIP_REDEMPTION_COMMITTED' && event.payload.kind === 'REDEMPTION' &&
      event.dataGenerationId === intent.dataGenerationId && event.receipt === null &&
      same(event.payload.redemption, proof), 'Missing or conflicting durable redemption proof');
    const tx = context.data.ledgerTransactions.find((row) => row.id === proof.transactionIds[0]);
    const entries = context.data.ledgerEntries.filter((row) => row.transactionId === tx?.id);
    const pool = context.data.accounts.find((row) => row.type === 'GAME_POOL' && row.ownerId === sessionId);
    const reserve = context.data.accounts.find((row) => row.type === 'PLAYER_RESERVE' && row.ownerId === proof.playerId);
    const moves = proof.movementIds.map((id) => context.data.chipMovements.find((row) => row.id === id));
    verify(tx?.type === 'RESERVE_TRANSFER' && tx.cashEffectType === 'NONE' && tx.sessionId === sessionId &&
      tx.playerId === proof.playerId && tx.operationIntentId === intent.id && entries.length === 2 &&
      entries.some((row) => row.accountId === pool?.id && row.signedAmountCents === proof.amountCents) &&
      entries.some((row) => row.accountId === reserve?.id && row.signedAmountCents === -proof.amountCents) &&
      moves.every((row) => row?.type === 'CHIP_REDEMPTION_RETURN' && row.transactionId === tx.id &&
        row.operationIntentId === intent.id && row.sessionId === sessionId && row.playerId === proof.playerId &&
        row.chipSetVersionId === proof.chipSetVersionId) &&
      moves.length === proof.returnedChips.length && moves.every((row) =>
        proof.returnedChips.some((chip) => chip.colorId === row?.chipColorId && chip.quantity === row.quantity)) &&
      redemptionValue(moves.flatMap((row) => row ? [row] : [])) === proof.amountCents,
    'Redemption proof does not match the retained ledger and chip facts');
    return [proof];
  });
}

export function checkExit(context: GameContext, player: Extract<TableRecord<'gameParticipants'>, { status: 'EXITED' }>,
  sessionId: Uuid, redemptions: ReturnType<typeof terminalRedemptions>) {
  const proof = player.exitEvidence;
  if (proof.kind === 'FULL_REDEMPTION') {
    verify(redemptions.some((row) => row.operationIntentId === proof.operationIntentId &&
      row.playerId === player.playerId && row.participationEnded &&
      context.data.operationIntents.some((intent) => intent.id === proof.operationIntentId && intent.resolvedAt === player.exitedAt)),
    'Full redemption exit has no durable evidence');
  } else {
    const event = context.data.auditEvents.find(({ id }) => id === proof.auditEventId);
    verify(event?.payload.action === 'CHIP_REDEMPTION_COMMITTED' && event.payload.kind === 'EXIT_WITHOUT_CHIPS' &&
      event.payload.sessionId === sessionId && event.payload.participantId === player.id &&
      event.payload.playerId === player.playerId && event.occurredAt === player.exitedAt &&
      event.operationIntentId === null && event.receipt?.kind === 'STANDARD' && event.receipt.phase === 'NON_PHYSICAL' &&
      event.receipt.intentId === null && event.receipt.outcome.kind === 'COMMITTED' &&
      event.receipt.dataGenerationId === event.dataGenerationId && event.receipt.commandId === event.correlationId &&
      event.receipt.resultReferenceIds.length === 1 && event.receipt.resultReferenceIds[0] === event.id &&
      event.receipt.businessRevision === event.businessRevision && event.receipt.technicalRevision === event.technicalRevision,
    'Exit without chips has no durable evidence');
    checkReceipt(event);
  }
}

export const redemptionRules: InternalRules = {
  CHIP_REDEMPTION: gameRule('B', standard('CHIP_REDEMPTION_COMMITTED'), (context) => {
    const command = commandSchemas.CHIP_REDEMPTION.parse(context.request.payload);
    const game = context.session(command.sessionId, 'IN_PROGRESS');
    const active = context.roster(game).filter((row) => row.status === 'SELECTED');
    const player = active.find((row) => row.playerId === command.playerId);
    verify(player && active.length >= 2, 'Redemption requires an active participant');
    if (command.returnMode !== 'PARTIAL' && active.length === 2) throw new RedemptionRequiresSettlement(game.sessionId);
    if (command.returnMode === 'EXIT_WITHOUT_CHIPS') {
      const audit = context.audit({ action: 'CHIP_REDEMPTION_COMMITTED', kind: command.returnMode,
        sessionId: game.sessionId, playerId: player.playerId, participantId: player.id,
        playerConsentConfirmed: true, zeroChipsConfirmed: true }, { session: game.sessionId, player: player.playerId });
      return { audit, phase: 'NON_PHYSICAL', capacityRecords: [], mutations: [{
        table: 'gameParticipants', mode: 'replace', record: { ...player, status: 'EXITED', exitedAt: context.stamp,
          exitEvidence: { kind: 'EXIT_WITHOUT_CHIPS', auditEventId: audit.id } },
      }] };
    }
    const set = context.gameSet(), id = uuid();
    const counts = unique(command.returnedChips, ({ colorId }) => colorId);
    const stock = context.chips();
    const moves = [...counts.values()].map(({ colorId, quantity }) => {
      verify(set.colors.some((row) => row.colorId === colorId && row.status === 'ACTIVE') &&
        quantity <= stock.sessionCount(game.sessionId, colorId), 'Returned chips exceed the session stock or use an inactive color');
      return chipMovement(set, id, game.sessionId, player.playerId, 'CHIP_REDEMPTION_RETURN', 'IN_GAME', 'AVAILABLE', colorId, quantity);
    });
    const amount = redemptionValue(moves);
    const pool = context.ledger().balances.get(context.account('GAME_POOL', game.sessionId))!;
    verify(amount <= pool, 'Redemption exceeds the pool');
    if (amount === pool) throw new RedemptionRequiresSettlement(game.sessionId);
    const tx = redemptionTransaction(context, game.sessionId, player.playerId, amount);
    return prepare(context, { kind: 'CHIP_REDEMPTION', sessionId: game.sessionId, playerId: player.playerId,
      participantId: player.id, playerConsentConfirmed: true, chipSetVersionId: set.id, returnMode: command.returnMode,
      returnedChips: command.returnedChips }, { id, sessionId: game.sessionId, playerId: player.playerId, amountCents: amount,
      transactions: [tx], movements: moves.map((row) => ({ ...row, transactionId: tx.transactionId })) });
  }, { requiresPreflight: true, receiptActions: ['INTENT_PREPARED'] }),
};

export function redemptionProof(intent: Intent, terminal: Intent, movements: TableRecord<'chipMovements'>[]) {
  const payload = intent.payload;
  verify(payload.kind === 'CHIP_REDEMPTION' && terminal.resolutionEvidence?.cashInCents === 0 &&
    terminal.resolutionEvidence.cashOutCents === 0 && terminal.committedTransactionIds.length === 1 &&
    movements.every((row) => row.type === 'CHIP_REDEMPTION_RETURN' && row.transactionId === terminal.committedTransactionIds[0] &&
      row.playerId === payload.playerId && row.sessionId === payload.sessionId && row.chipSetVersionId === payload.chipSetVersionId),
  'Redemption must retain the prepared owner, session and chip-only effect');
  return contractSchemas.RedemptionEventV1.parse({ sessionId: payload.sessionId, playerId: payload.playerId,
    operationIntentId: intent.id, chipSetVersionId: payload.chipSetVersionId, returnMode: payload.returnMode,
    participationEnded: payload.returnMode === 'FULL' && terminal.status === 'COMMITTED',
    amountCents: redemptionValue(movements),
    returnedChips: movements.map((row) => ({ colorId: row.chipColorId, quantity: row.quantity })),
    transactionIds: terminal.committedTransactionIds, movementIds: terminal.committedMovementIds,
    confirmedAt: terminal.confirmedAt, playerConsentConfirmed: true });
}
