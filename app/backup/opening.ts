import { requireState } from '../storage/internal/schema';
import type { Snapshot } from './format';

export function checkMonetaryOpening(data: Snapshot['data']) {
  const opening = data.auditEvents.find(row => row.payload.action === 'OPENING_BALANCE_COMMITTED' && row.payload.openingMode);
  if (!opening || opening.payload.action !== 'OPENING_BALANCE_COMMITTED') {
    requireState(!data.auditEvents.some(row => row.payload.action === 'DATABASE_INITIALIZED' && row.payload.chipInventoryId === null),
      'DATA_INVALID', 'Final monetary opening has no MAIN receipt');
    return;
  }
  const { openingMode, cashReconciliationId, transitionId, ledger } = opening.payload;
  const control = data.cashReconciliations.find(row => row.id === cashReconciliationId);
  const final = data.auditEvents.find(row => row.payload.action === 'DATABASE_INITIALIZED' && row.payload.transitionId === transitionId);
  requireState(control?.status === 'MATCHED' && control.trigger === 'INITIALIZATION' &&
    control.actualCashCents === control.expectedCashCents && control.businessRevision === opening.businessRevision &&
    control.dataGenerationId === opening.dataGenerationId && final?.payload.action === 'DATABASE_INITIALIZED' &&
    final.payload.chipInventoryId === null && final.payload.cashReconciliationId === cashReconciliationId &&
    !data.chipMovements.some(row => row.type === 'INITIAL_STOCK' && row.businessRevision === opening.businessRevision), 'DATA_INVALID', 'Monetary opening lacks its cash and final controls');
  const games = data.games.filter(row => row.origin === 'HISTORICAL');
  const reserves = new Map<string, number>();
  let total = 0n;
  if (openingMode === 'HISTORICAL') {
    const [game] = games;
    const revision = game && data.gameRevisions.find(row => row.id === game.currentRevisionId);
    const snapshot = revision?.snapshot;
    requireState(games.length === 1 && game?.gameNumber === 1 && snapshot?.origin === 'HISTORICAL' &&
      snapshot.verification.status === 'VERIFIED' && snapshot.participants.length >= 2 && snapshot.participants.length <= 12,
    'DATA_INVALID', 'Monetary opening lacks its historical result');
    for (const player of snapshot.participants) {
      const { openingBalanceCents, closingBalanceCents } = player.historicalBalances;
      requireState(!reserves.has(player.playerId) && openingBalanceCents >= 0 && closingBalanceCents >= 0 &&
        player.totalContributionCents === openingBalanceCents && player.finalValueCents === closingBalanceCents &&
        player.netResultCents === closingBalanceCents - openingBalanceCents,
      'DATA_INVALID', 'Historical opening result differs from the declared amounts');
      reserves.set(player.playerId, closingBalanceCents);
      total += BigInt(closingBalanceCents);
    }
  } else requireState(games.length === 0, 'DATA_INVALID', 'Zero opening has an unexpected historical game');
  requireState(total === BigInt(control.actualCashCents), 'DATA_INVALID', 'Opening cash differs from historical reserves');

  const pending = new Map([...reserves].filter(([, value]) => value !== 0));
  const transactions = data.ledgerTransactions.filter(row => row.type === 'OPENING_BALANCE');
  const accounts = new Map(data.accounts.map(row => [row.id, row]));
  requireState(ledger.transactionIds.length === transactions.length && transactions.every(row => ledger.transactionIds.includes(row.id)),
    'DATA_INVALID', 'Opening audit differs from the journal');
  for (const transaction of transactions) {
    const [debit, credit] = data.ledgerEntries.filter(row => row.transactionId === transaction.id)
      .sort((a, b) => a.lineNumber - b.lineNumber);
    const reserve = credit && accounts.get(credit.accountId);
    const value = reserve?.type === 'PLAYER_RESERVE' ? pending.get(reserve.ownerId) : undefined;
    requireState(debit && credit && value !== undefined && accounts.get(debit.accountId)?.type === 'CASH' &&
      debit.signedAmountCents === value && credit.signedAmountCents === -value &&
      transaction.sessionId === null && reserve?.type === 'PLAYER_RESERVE' && transaction.playerId === reserve.ownerId,
    'DATA_INVALID', 'Opening postings differ from historical reserves');
    pending.delete(reserve.ownerId);
  }
  requireState(!pending.size, 'DATA_INVALID', 'Opening reserve missing from the journal');
}
