import type { TableRecord } from '../contracts';
import { exact, persisted, unique } from '../finance/exact';
import { reverse, validateLedger, withdraw } from '../finance/ledger';
import type { Posting } from '../finance/ledger';
import { nextRevision, same } from '../storage/internal/state';
import type { Mutation, PlannedEffect } from '../storage/internal/writer';
import { uuid, verify } from './context';
import type { GameContext } from './context';

type Control = TableRecord<'cashReconciliations'>;
type Input = Extract<ReturnType<typeof import('../contracts').commandSchemas.CASH_CONTROL_RESOLVE.parse>, { stage: 'RECORD_COMMITTED' }>;

export function correctWithdrawal(context: GameContext, row: Control, command: Input): PlannedEffect {
  context.requireStatus('READY', 'COMPLETED');
  verify(command.cause === 'CR05' || command.cause === 'CR06', 'No legal existing-cash correction under this cause');
  const latest = row.observations.at(-1), ledger = context.ledger();
  verify(row.status === 'MISMATCH' && latest && latest.businessRevision === context.root.businessRevision &&
    latest.expectedCashCents === ledger.cash && latest.differenceCents !== 0 &&
    command.evidence.facts.length === 0 && !context.data.cashReconciliations.some((control) =>
      control.resolutionEvidence.some((batch) => batch.batchId === command.evidence.batchId)), 'Missing current discrepancy or batch already used');
  const refs = command.evidence.references;
  const txRefs = refs.filter((ref) => ref.kind === 'LEDGER_TRANSACTION');
  const intentRefs = refs.filter((ref) => ref.kind === 'OPERATION_INTENT');
  const observationRefs = refs.filter((ref) => ref.kind === 'PHYSICAL_OBSERVATION');
  verify(refs.length === txRefs.length + intentRefs.length + observationRefs.length && intentRefs.length === 1 &&
    observationRefs.length === 1 && txRefs.length === (command.cause === 'CR06' ? 2 : 1), 'Existing transaction and actual fact references required');
  unique(txRefs, ({ id }) => id);
  const intent = context.data.operationIntents.find(({ id }) => id === intentRefs[0]!.id);
  const ref = observationRefs[0]!;
  const selected = intent?.selectedObservations.find((item) =>
    item.scope.kind === 'ORIGINAL' && item.scope.intentId === intent.id && item.observationId === ref.observationId);
  const observation = selected && intent?.observations.find(({ observationId }) => observationId === ref.observationId);
  const fact = observation?.cashMovements?.[0];
  verify(intent?.operationType === 'CASH_WITHDRAWAL' && intent.id === ref.intentId && intent.playerId &&
    intent.dataGenerationId === context.root.dataGenerationId && (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL') &&
    observation?.confirmedByOperator && observation.dataGenerationId === intent.dataGenerationId &&
    (observation.effect === 'FULL' || observation.effect === 'PARTIAL') && observation.cashMovements?.length === 1 &&
    observation.cashInCents === 0 && fact?.kind === 'PLANNED' && fact.direction === 'CASH_OUT' &&
    fact.playerId === intent.playerId && !fact.fundingId && fact.amountCents === observation.cashOutCents &&
    intent.plan.cashMovements.some((move) => move.movementPlanId === fact.movementPlanId && move.playerId === fact.playerId &&
      move.direction === 'CASH_OUT' && move.amountCents >= fact.amountCents), 'No unique proven physical withdrawal');
  const cash = context.account('CASH', null), reserve = context.account('PLAYER_RESERVE', intent.playerId);
  const txs = txRefs.map(({ id }) => {
    const tx = context.data.ledgerTransactions.find((item) => item.id === id);
    verify(tx?.type === 'CASH_WITHDRAWAL' && tx.operationIntentId === intent.id && tx.playerId === intent.playerId &&
      intent.committedTransactionIds.includes(id) && !ledger.reversed.has(id), 'Reference lacks the same recorded withdrawal intent');
    const lines = ledger.groups.get(id)!;
    verify(lines.length === 2 && lines.some((line) => line.accountId === cash && line.signedAmountCents < 0) &&
      lines.some((line) => line.accountId === reserve && line.signedAmountCents > 0), 'Withdrawal accounts differ');
    return { tx, lines, amount: -lines.find((line) => line.accountId === cash)!.signedAmountCents };
  }).sort((a, b) => a.tx.businessRevision - b.tx.businessRevision || a.tx.sequenceInCommit - b.tx.sequenceInCommit);
  const target = txs.at(-1)!;
  const assignments = intent.resolutionEvidence?.cashAssignments ?? [];
  const proven = txs[0]!.lines.find((line) => line.accountId === cash)!;
  verify(assignments.filter((entry) => entry.kind === 'LEDGER' && entry.entryId === proven.id &&
    same(entry.fact, { observationId: ref.observationId, observationMovementId: fact.observationMovementId }) &&
    entry.amountCents === fact.amountCents).length === 1, 'Existing intent did not assign the actual fact to its original cash line');
  if (command.cause === 'CR06') {
    verify(txs.every(({ amount }) => amount === fact.amountCents) &&
      !assignments.some((entry) => entry.kind === 'LEDGER' && target.lines.some((line) => line.id === entry.entryId)),
    'Second withdrawal is not an unassigned copy of the same fact');
  } else {
    verify(target.amount !== fact.amountCents, 'Existing withdrawal already matches the fact');
  }
  verify(!context.data.ledgerTransactions.some((tx) => tx.businessRevision > target.tx.businessRevision &&
    ledger.groups.get(tx.id)?.some((entry) => entry.accountId === reserve)), 'Later dependent ledger effect prevents correction');
  const transactions: TableRecord<'ledgerTransactions'>[] = [], entries: TableRecord<'ledgerEntries'>[] = [];
  const add = (type: 'REVERSAL' | 'CASH_WITHDRAWAL', postings: readonly Posting[]) => {
    const id = uuid();
    transactions.push({ id, type, idempotencyKey: id, operationIntentId: null, playerId: intent.playerId, sessionId: null,
      revisionId: null, correctionBatchId: command.evidence.batchId, reason: command.reason, cashEffectType: 'RECORD_CORRECTION',
      reversalOf: type === 'REVERSAL' ? target.tx.id : null, ...(type === 'REVERSAL' && { reversalKey: target.tx.id }),
      businessRevision: nextRevision(context.root.businessRevision), sequenceInCommit: transactions.length,
      createdAt: context.stamp, effectiveAt: context.stamp, payloadHash: context.request.commandHash });
    const recorded = postings.map((posting, lineNumber) => ({ ...posting, id: uuid(), transactionId: id, lineNumber }));
    entries.push(...recorded);
  };
  add('REVERSAL', reverse(target.lines));
  if (command.cause === 'CR05') add('CASH_WITHDRAWAL', withdraw(cash, reserve, fact.amountCents));
  const prospective = validateLedger({ accounts: context.data.accounts, playerIds: new Set(context.data.players.map((player) => player.id)),
    liveSessions: new Set(), transactions: [...context.data.ledgerTransactions, ...transactions], entries: [...context.data.ledgerEntries, ...entries] });
  verify(prospective.cash === persisted(exact(latest.expectedCashCents) + BigInt(latest.differenceCents)), 'Correction does not explain measured discrepancy');
  const transactionIds = transactions.map((tx) => tx.id);
  const batch: Control['resolutionEvidence'][number] = { batchId: command.evidence.batchId, cause: command.cause, kind: 'RECORD_CORRECTION',
    facts: [], references: refs, assignments: [], operationIntentId: null, reason: command.reason, confirmedAt: context.stamp,
    technicalRevision: nextRevision(context.root.technicalRevision), dataGenerationId: row.dataGenerationId, transactionIds };
  const ids = [...row.resolutionTransactionIds, ...transactionIds];
  const mutations: Mutation[] = [{ table: 'cashReconciliations', mode: 'replace', record: { ...row, causeCode: command.cause,
    reason: command.reason, resolutionType: command.cause === 'CR06' ? 'REVERSE_DUPLICATE' : 'REVERSE_AND_CORRECT',
    resolutionEvidence: [...row.resolutionEvidence, batch], resolutionTransactionIds: ids } },
  ...transactions.map((record) => ({ table: 'ledgerTransactions' as const, mode: 'add' as const, record })),
  ...entries.map((record) => ({ table: 'ledgerEntries' as const, mode: 'add' as const, record }))];
  const reversed = transactions[0]!;
  return { mutations, effect: 'B', capacityRecords: [], phase: 'NON_PHYSICAL',
    audit: context.audit({ action: 'CASH_MISMATCH_RESOLVED', controlId: row.id, observationId: latest.observationId,
      batchId: command.evidence.batchId, reason: command.reason, stage: 'RECORD_COMMITTED' }, { session: row.sessionId }),
    companions: [context.audit({ action: 'LEDGER_REVERSAL_COMMITTED', originalTransactionId: target.tx.id, reversalTransactionId: reversed.id,
      reason: command.reason, ledger: { transactionIds: [reversed.id], balanceChanges: [] } }, { id: uuid(), player: intent.playerId, session: null })] };
}
