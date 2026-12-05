import { contractSchemas } from '../contracts';
import type { TableRecord, Uuid } from '../contracts';
import type { Posting, Transaction } from '../finance/ledger';
import { add, exact, persisted, unique } from '../finance/exact';
import { advance } from '../storage/internal/guards';
import type { Mutation, PlannedEffect } from '../storage/internal/writer';
import { gameRecoveryReserve } from './capacity';
import { hashDomain, uuid, verify } from './context';
import type { GameContext } from './context';

export type Intent = TableRecord<'operationIntents'>;
export type PhysicalPlan = Intent['plan'];
export type Observation = Intent['observations'][number];
export type PlannedTransaction = Intent['payload']['planData']['transactions'][number];
export type PlannedMovement = Intent['payload']['planData']['movements'][number];
type MoveInput = Pick<PlannedMovement, 'type' | 'source' | 'destination' | 'playerId' | 'sessionId' | 'chipColorId' |
  'chipSetVersionId' | 'denominationCents' | 'quantity'> & Partial<Pick<PlannedMovement, 'reason' | 'transactionId'>>;
export type Scope = Intent['selectedObservations'][number]['scope'];

export function transaction(context: GameContext, type: PlannedTransaction['type'], postings: readonly Posting[],
  options: Partial<Pick<PlannedTransaction, 'cashEffectType' | 'sessionId' | 'playerId' | 'reason' | 'revisionId' |
    'correctionBatchId' | 'reversalOf'>> = {}): PlannedTransaction {
  const transactionId = uuid();
  verify(postings.length >= 2, 'A planned posting requires double entry');
  return { transactionId, type, idempotencyKey: transactionId, cashEffectType: 'NONE',
    sessionId: context.game?.sessionId ?? null, playerId: null, reason: null, revisionId: null, correctionBatchId: null,
    reversalOf: null, ...options, entries: postings.map(({ accountId, signedAmountCents }, lineNumber) => ({ accountId, signedAmountCents,
      lineNumber, entryId: uuid() })) };
}

export function movement(operationId: Uuid, input: MoveInput): PlannedMovement {
  const movementId = uuid();
  return { movementId, movementPlanId: uuid(), movementKey: movementId, operationId, reason: null, reversalOf: null,
    transactionId: null, ...input };
}

export function cashMove(amountCents: number, direction: 'CASH_IN' | 'CASH_OUT', playerId: Uuid | null, fundingId: Uuid | null) {
  return { amountCents, direction, playerId, fundingId, movementPlanId: uuid() };
}

type OperationInput<T = Intent['payload']> = T extends Intent['payload'] ? Omit<T, 'planData'> : never;
export async function prepare(context: GameContext, operation: OperationInput,
  args: { id: Uuid; sessionId: Uuid | null; playerId: Uuid | null; amountCents: number | null;
    transactions?: PlannedTransaction[]; movements?: PlannedMovement[]; cash?: PhysicalPlan['cashMovements'];
    fundingIds?: Uuid[]; closingFundingIds?: Uuid[] }): Promise<PlannedEffect> {
  const transactions = args.transactions ?? [], movements = args.movements ?? [], cash = args.cash ?? [];
  const ledger = context.ledger(), chips = context.chips();
  const accountIds = new Set(transactions.flatMap((row) => row.entries.map((entry) => entry.accountId)));
  const stockKeys = new Set<string>();
  const stock: Intent['payload']['planData']['stock'] = [];
  for (const row of movements) {
    const set = context.data.chipSets.find((version) => version.id === row.chipSetVersionId);
    verify(set, 'Unknown planned chip version');
    const before = chips.stock(set.chipSetId, row.chipColorId);
    for (const [bucket, quantity] of [['AVAILABLE', before.available], ['IN_GAME', before.inGame],
      ['DISABLED', before.disabled], ['MISSING', before.missing]] as const) {
      const key = row.chipSetVersionId + ':' + row.chipColorId + ':' + bucket;
      if (!stockKeys.has(key)) stock.push({ bucket, chipSetVersionId: row.chipSetVersionId, colorId: row.chipColorId, quantity });
      stockKeys.add(key);
    }
  }
  const planData = { cashBeforeCents: ledger.cash,
    accountBalances: [...accountIds].map((accountId) => ({ accountId, balanceCents: ledger.balances.get(accountId)! })),
    stock, transactions, movements, fundingIds: args.fundingIds ?? [], closingFundingIds: args.closingFundingIds ?? [] };
  const total = (direction: PhysicalPlan['cashMovements'][number]['direction']) => persisted(cash.reduce((sum, row) =>
    sum + (row.direction === direction ? exact(row.amountCents, 1) : 0n), 0n));
  const plan: PhysicalPlan = { cashMovements: cash, cashInCents: total('CASH_IN'), cashOutCents: total('CASH_OUT'),
    chipMovements: movements.map((row) => ({
      movementPlanId: row.movementPlanId!, colorId: row.chipColorId, chipSetVersionId: row.chipSetVersionId,
      denominationCents: row.denominationCents, quantity: row.quantity, source: row.source, destination: row.destination, playerId: row.playerId,
    })) };
  verify(plan.chipMovements.length || plan.cashMovements.length, 'Empty physical plan');
  const scope = { operationType: operation.kind, sessionId: args.sessionId, playerId: args.playerId, amountCents: args.amountCents,
    payload: contractSchemas.OperationPayload.parse({ ...operation, planData }), plan };
  const intent: Intent = { ...scope, id: args.id, idempotencyKey: context.request.idempotencyKey,
    status: 'PREPARED', activeSlot: 'ACTIVE', expectedBusinessRevision: context.root.businessRevision,
    dataGenerationId: context.root.dataGenerationId, authorityEpoch: context.root.authorityEpoch, intentRevision: 1,
    planHash: await hashDomain('OPERATION_PLAN', scope), createdAt: context.stamp, confirmedAt: null, resolvedAt: null,
    committedMovementIds: [], committedTransactionIds: [], fundingClosures: [], terminalFundingEvents: [],
    observations: [], recoverySteps: [], selectedObservations: [], resolutionEvidence: null, resolutionReason: null, resolutionType: null,
    ...(operation.kind === 'CHIP_REDEMPTION' && { terminalRedemption: null }) };
  const projected = materialize(context, intent, transactions, movements);
  verifyProposal(context, intent, projected);
  return { mutations: [{ mode: 'add', table: 'operationIntents', record: intent }], effect: 'R', phase: 'PREPARED',
    rootPatch: { activeOperationIntentId: intent.id },
    capacityRecords: [intent, ...projected.transactions, ...projected.entries, ...projected.movements],
    futureReserveBytes: gameRecoveryReserve(context, intent),
    audit: context.audit({ action: 'INTENT_PREPARED', intentId: intent.id, planHash: intent.planHash },
      { intent: intent.id, player: intent.playerId, session: intent.sessionId }) };
}

export function materialize(context: GameContext, intent: Intent, txs: readonly PlannedTransaction[], moves: readonly PlannedMovement[]) {
  const revision = advance(context.root, 'B', Date.parse(context.stamp)).businessRevision;
  const transactions: Transaction[] = txs.map((row, sequenceInCommit) => ({
    id: row.transactionId, type: row.type, idempotencyKey: row.idempotencyKey, revisionId: row.revisionId,
    sessionId: row.sessionId, playerId: row.playerId, correctionBatchId: row.correctionBatchId, cashEffectType: row.cashEffectType,
    reversalOf: row.reversalOf, reason: row.reason, operationIntentId: intent.id, payloadHash: intent.planHash,
    effectiveAt: intent.confirmedAt ?? context.stamp, createdAt: context.stamp, businessRevision: revision, sequenceInCommit,
    ...(row.reversalOf && { reversalKey: row.reversalOf }),
  }));
  const entries = txs.flatMap((row) => row.entries.map(({ entryId, ...entry }) => ({ ...entry, id: entryId, transactionId: row.transactionId })));
  const movements: TableRecord<'chipMovements'>[] = moves.map((row, sequenceInCommit) => {
    const { movementId, movementPlanId: _plan, ...fields } = row;
    void _plan;
    return { ...fields, id: movementId, operationIntentId: intent.id, createdAt: context.stamp, businessRevision: revision,
      sequenceInCommit, ...(row.reversalOf && { reversalKey: row.reversalOf }) };
  });
  const mutations: Mutation[] = [
    ...transactions.map((record) => ({ table: 'ledgerTransactions' as const, mode: 'add' as const, record })),
    ...entries.map((record) => ({ table: 'ledgerEntries' as const, mode: 'add' as const, record })),
    ...movements.map((record) => ({ table: 'chipMovements' as const, mode: 'add' as const, record })),
  ];
  return { transactions, entries, movements, mutations };
}

export function verifyProposal(context: GameContext, intent: Intent, projected: ReturnType<typeof materialize>) {
  const before = context.ledger();
  const linked = context.data.operationIntents.findIndex((row) => row.id === intent.id);
  const finalIntent = context.data.operationIntents[linked];
  if (finalIntent?.resolutionEvidence?.exchangeIds?.length) context.data.operationIntents[linked] = intent;
  const stockBefore = context.chips();
  if (finalIntent) context.data.operationIntents[linked] = finalIntent;
  try {
    context.data.ledgerTransactions.push(...projected.transactions);
    context.data.ledgerEntries.push(...projected.entries);
    context.data.chipMovements.push(...projected.movements);
    const after = context.ledger();
    verify(BigInt(after.cash) <= 1000000000n, 'Cash balance limit');
    for (const account of context.data.accounts) {
      const balance = after.balances.get(account.id)!;
      verify(account.type === 'CASH' || balance <= 100000000, 'Reserve or pool limit');
    }
    const chips = context.chips();
    if (intent.sessionId && context.game?.sessionId === intent.sessionId) {
      const set = context.gameSet();
      const pool = context.data.accounts.find((row) => row.type === 'GAME_POOL' && row.ownerId === intent.sessionId);
      verify(pool, 'Missing session pool');
      const quantity = set.colors.reduce((sum, row) =>
        sum + exact(row.denominationCents) * exact(chips.sessionCount(intent.sessionId!, row.colorId)), 0n);
      verify(quantity === exact(after.balances.get(pool.id)!), 'Planned in-game chips differ from pool');
    }
    const keys = new Map(projected.movements.map((row) => [row.chipSetVersionId + ':' + row.chipColorId, row]));
    const quantityChanges = [...keys.values()].flatMap((row) => {
      const set = context.data.chipSets.find((version) => version.id === row.chipSetVersionId)!;
      const previous = stockBefore.stock(set.chipSetId, row.chipColorId), updated = chips.stock(set.chipSetId, row.chipColorId);
      return ([['AVAILABLE', 'available'], ['IN_GAME', 'inGame'], ['DISABLED', 'disabled'], ['MISSING', 'missing']] as const)
        .flatMap(([bucket, key]) => previous[key] === updated[key] ? [] : [{ bucket, chipSetVersionId: set.id,
          colorId: row.chipColorId, before: previous[key], after: updated[key] }]);
    });
    return {
      ledger: { transactionIds: projected.transactions.map((row) => row.id), balanceChanges: [...after.balances].flatMap(([accountId, afterCents]) => {
        const beforeCents = before.balances.get(accountId)!;
        return beforeCents === afterCents ? [] : [{ accountId, beforeCents, afterCents }];
      }) },
      chips: { movementIds: projected.movements.map((row) => row.id), quantityChanges },
    };
  } finally {
    context.data.ledgerTransactions.length -= projected.transactions.length;
    context.data.ledgerEntries.length -= projected.entries.length;
    context.data.chipMovements.length -= projected.movements.length;
  }
}

export function recoveryStepPlanHash(intentId: Uuid, { stepId, plannedEffect }: Intent['recoverySteps'][number]) {
  return hashDomain('RECOVERY_STEP_PLAN', { intentId, stepId, plannedEffect });
}

export function observationFromPlan(observationId: Uuid, stamp: string, plan: PhysicalPlan) {
  return contractSchemas.PhysicalObservationInput.parse({
    observationId, observedAt: stamp, confirmedByOperator: true, reason: null, effect: 'FULL',
    cashInCents: plan.cashInCents, cashOutCents: plan.cashOutCents,
    cashMovements: plan.cashMovements.map((row) => ({ ...row, kind: 'PLANNED', observationMovementId: uuid(), reason: null })),
    chipMovements: plan.chipMovements.map((row) => ({ ...row, kind: 'PLANNED', observationMovementId: uuid(), reason: null })),
  });
}

export function actualObservation(context: GameContext, intent: Intent,
  input: ReturnType<typeof contractSchemas.PhysicalObservationInput.parse>, plan: PhysicalPlan): Observation {
  verify(![...intent.observations, ...intent.recoverySteps.flatMap((step) => step.observations)]
    .some((row) => row.observationId === input.observationId), 'Observation identity already used');
  verify(Date.parse(input.observedAt) >= Date.parse(intent.createdAt) && Date.parse(input.observedAt) <= Date.parse(context.stamp),
    'Observation time outside operation');
  if (input.effect === 'UNKNOWN') {
    verify(input.cashInCents === null && input.cashOutCents === null && input.cashMovements === null &&
      input.chipMovements === null && !input.exchangeBoundaries, 'Unknown facts require null');
  } else {
    verify(input.confirmedByOperator && input.cashMovements !== null && input.chipMovements !== null,
      'Known effect requires confirmed facts');
    unique([...input.cashMovements, ...input.chipMovements], (row) => row.observationMovementId);
    const sum = (direction: 'CASH_IN' | 'CASH_OUT') => input.cashMovements!.reduce((total, row) =>
      total + (row.direction === direction ? exact(row.amountCents, 1) : 0n), 0n);
    verify(input.cashInCents !== null && input.cashOutCents !== null &&
      exact(input.cashInCents) === sum('CASH_IN') && exact(input.cashOutCents) === sum('CASH_OUT'), 'Cash facts differ from gross amount');
    verify(input.effect !== 'NONE' || (!input.cashMovements.length && !input.chipMovements.length && !input.exchangeBoundaries),
      'NONE requires no effects');
    if (input.effect === 'FULL') verify(matchesFull(input, plan), 'FULL facts differ from the committed plan');
    verify(input.effect !== 'PARTIAL' || input.cashMovements.length + input.chipMovements.length > 0, 'Empty partial observation');
    const cashTotals = new Map<Uuid, bigint>(), chipTotals = new Map<Uuid, bigint>();
    for (const entry of input.cashMovements) if (entry.kind === 'PLANNED') {
      const row = plan.cashMovements.find((row) => row.movementPlanId === entry.movementPlanId &&
        row.direction === entry.direction && row.playerId === entry.playerId && row.fundingId === entry.fundingId);
      verify(row, 'Cash fact refers to another plan');
      add(cashTotals, row.movementPlanId, exact(entry.amountCents));
      verify(cashTotals.get(row.movementPlanId)! <= exact(row.amountCents), 'Cash facts exceed this scope’s plan');
    }
    for (const entry of input.chipMovements) if (entry.kind === 'PLANNED') {
      const row = plan.chipMovements.find((row) => sameChip(row, entry));
      verify(row, 'Chip fact refers to another plan');
      add(chipTotals, row.movementPlanId, exact(entry.quantity));
      verify(chipTotals.get(row.movementPlanId)! <= exact(row.quantity), 'Chip facts exceed this scope’s plan');
    }
    verifyBoundaries(input);
  }
  return { ...input, dataGenerationId: context.root.dataGenerationId, technicalRevision: context.root.technicalRevision + 1 };
}

function sameChip(plan: PhysicalPlan['chipMovements'][number], fact: NonNullable<Observation['chipMovements']>[number]) {
  return plan.movementPlanId === fact.movementPlanId && plan.playerId === fact.playerId && plan.colorId === fact.colorId &&
    plan.chipSetVersionId === fact.chipSetVersionId && plan.denominationCents === fact.denominationCents &&
    plan.source === fact.source && plan.destination === fact.destination;
}

function verifyBoundaries(input: Pick<Observation, 'chipMovements' | 'exchangeBoundaries'>) {
  const seen = new Set<Uuid>();
  unique(input.exchangeBoundaries ?? [], (row) => row.exchangeId);
  for (const boundary of input.exchangeBoundaries ?? []) {
    const rows = boundary.movementIds.map((id) => {
      const row = input.chipMovements?.find((fact) => fact.observationMovementId === id);
      verify(row?.kind === 'UNPLANNED' && !seen.has(id), 'Unproven or reused exchange fact');
      seen.add(id);
      return row;
    });
    const first = rows[0]!;
    let net = 0n;
    for (const row of rows) {
      verify(row.playerId && row.playerId === first.playerId && row.chipSetVersionId === first.chipSetVersionId &&
        ((row.source === 'IN_GAME' && row.destination === 'AVAILABLE') ||
         (row.source === 'AVAILABLE' && row.destination === 'IN_GAME')), 'Invalid unplanned exchange boundary');
      net += exact(row.quantity, 1) * exact(row.denominationCents, 5) * (row.source === 'IN_GAME' ? -1n : 1n);
    }
    verify(rows.length >= 2 && net === 0n, 'Unbalanced observed exchange');
  }
}

export function matchesFull(observation: Pick<Observation, 'cashMovements' | 'chipMovements' | 'cashInCents' | 'cashOutCents' | 'exchangeBoundaries'>,
  plan: PhysicalPlan) {
  return observation.cashInCents === plan.cashInCents && observation.cashOutCents === plan.cashOutCents &&
    observation.cashMovements?.length === plan.cashMovements.length && observation.chipMovements?.length === plan.chipMovements.length &&
    !observation.exchangeBoundaries && plan.cashMovements.every((row) => observation.cashMovements!.filter((fact) =>
      fact.kind === 'PLANNED' && row.movementPlanId === fact.movementPlanId && row.direction === fact.direction &&
      row.amountCents === fact.amountCents && row.playerId === fact.playerId && row.fundingId === fact.fundingId).length === 1) &&
    plan.chipMovements.every((row) => observation.chipMovements!.filter((fact) => fact.kind === 'PLANNED' &&
      sameChip(row, fact) && row.quantity === fact.quantity).length === 1);
}
