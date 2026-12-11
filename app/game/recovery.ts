import { redemptionTransaction, redemptionValue } from './redemption';
import { commandSchemas, contractSchemas } from '../contracts';
import type { Uuid } from '../contracts';
import { add, exact, persisted, unique } from '../finance/exact';
import { fund, withdraw } from '../finance/ledger';
import { nextRevision } from '../storage/internal/state';
import type { InternalRules, PlannedEffect } from '../storage/internal/writer';
import { gameRecoveryReserve } from './capacity';
import { gameRule, hashDomain, standard, uuid, verify } from './context';
import type { GameContext } from './context';
import { gates } from './controls';
import { actualObservation, matchesFull, movement, observationFromPlan, recoveryStepPlanHash, transaction } from './physical';
import type { Intent, Observation, PhysicalPlan, Scope } from './physical';
import { finish } from './terminal';
import type { Selected } from './terminal';

const recovery = { intent: 'ACTIVE' as const };
const terminal = { ...recovery, requiresPreflight: true };

function blocked(context: GameContext, intent: Intent) {
  return { kind: 'RECOVERY_REQUIRED' as const, error: {
    code: 'RECOVERY_REQUIRED' as const, correlationId: context.request.commandId,
    details: { intentId: intent.id }, errorSchemaVersion: 1 as const, messageKey: 'error.RECOVERY_REQUIRED' as const,
    recoveryRequired: true, retryable: false, severity: 'ERROR' as const,
  } };
}

type ConfirmationInput = Parameters<typeof actualObservation>[2] | ReturnType<typeof contractSchemas.PlanConfirmationInput.parse>;

async function observe(context: GameContext, intent: Intent, scope: Scope, input: ConfirmationInput,
  kind: 'CONFIRM' | 'OBSERVE' | 'STEP_CONFIRM'): Promise<PlannedEffect> {
  verify(scope.intentId === intent.id, 'Observation scope refers to another intent');
  const step = scope.kind === 'STEP' ? intent.recoverySteps.find((row) => row.stepId === scope.stepId) : undefined;
  verify(scope.kind === 'ORIGINAL' || (step && step.status !== 'CANCELLED'), 'Wrong recovery step');
  if (kind === 'CONFIRM') verify(scope.kind === 'ORIGINAL' &&
    (intent.status === 'PREPARED' || (intent.status === 'RECOVERY_REQUIRED' && !intent.recoverySteps.length)),
  'Use explicit recovery for earlier scopes with dependent steps');
  if (kind === 'STEP_CONFIRM') verify(step && step === intent.recoverySteps.at(-1) && step.status !== 'CANCELLED' &&
    !intent.selectedObservations.some(({ scope }) => scope.kind === 'STEP' && scope.stepId === step.stepId &&
      step.status === 'PHYSICAL_CONFIRMED'), 'Step already confirmed or has a dependent step');
  const plan = step?.plannedEffect ?? intent.plan;
  if ('kind' in input) {
    // An observed or uncertain scope must use its actual recovery evidence.
    verify(step ? step.status === 'PREPARED' && !step.observations.length :
      intent.status === 'PREPARED' && !intent.observations.length && !intent.recoverySteps.length,
    'Plan confirmation requires a prepared scope without prior observations');
    verify(input.planHash === (step ? await recoveryStepPlanHash(intent.id, step) : intent.planHash),
      'Confirmation hash does not match the prepared scope');
    input = observationFromPlan(input.observationId, context.stamp, plan);
  }
  if (step) verify(Date.parse(input.observedAt) >= Date.parse(step.createdAt), 'Observation predates the prepared step');
  const observation = actualObservation(context, intent, input, plan);
  const knownFull = kind === 'CONFIRM' && intent.status === 'PREPARED' && observation.effect === 'FULL';
  const keepBlocked = !knownFull && (kind === 'CONFIRM' || observation.effect !== 'FULL' ||
    intent.status === 'RECOVERY_REQUIRED' || intent.status === 'PHYSICAL_CONFIRMED');
  const nextStatus: Intent['status'] = knownFull ? 'PHYSICAL_CONFIRMED' : keepBlocked ? 'RECOVERY_REQUIRED' : intent.status;
  const selectedObservations = intent.selectedObservations.filter(({ scope: previous }) =>
    scope.kind !== previous.kind || (scope.kind === 'STEP' && previous.kind === 'STEP' && scope.stepId !== previous.stepId));
  if (kind !== 'OBSERVE' && observation.effect !== 'UNKNOWN' && observation.confirmedByOperator) {
    selectedObservations.push({ scope, observationId: observation.observationId });
  }
  const record: Intent = { ...intent, intentRevision: nextRevision(intent.intentRevision), status: nextStatus, selectedObservations,
    confirmedAt: knownFull ? observation.observedAt : intent.confirmedAt,
    observations: step ? intent.observations : [...intent.observations, observation],
    recoverySteps: intent.recoverySteps.map((row) => row === step ? { ...row, observations: [...row.observations, observation],
      status: observation.effect === 'FULL' || observation.effect === 'NONE' ? 'PHYSICAL_CONFIRMED' : 'RECOVERY_REQUIRED',
      confirmedAt: observation.effect === 'UNKNOWN' ? null : observation.observedAt } : row),
  };
  const enteredRecovery = keepBlocked && intent.status !== 'RECOVERY_REQUIRED';
  const info = { intent: intent.id, session: intent.sessionId, player: intent.playerId };
  const recorded = { action: 'RECOVERY_OBSERVATION_RECORDED' as const, intentId: intent.id, observationId: observation.observationId, scope: scope.kind };
  return {
    mutations: [{ table: 'operationIntents', mode: 'replace', record }],
    audit: context.audit(knownFull ? { action: 'INTENT_PHYSICAL_CONFIRMED', intentId: intent.id, planHash: intent.planHash,
      observationId: observation.observationId } : enteredRecovery && !step ? { action: 'INTENT_RECOVERY_REQUIRED', intentId: intent.id,
      previousStatus: intent.status, reason: observation.reason ?? observation.effect } : kind === 'STEP_CONFIRM' && step &&
      (observation.effect === 'FULL' || observation.effect === 'NONE') ? { action: 'RECOVERY_STEP_CONFIRMED', intentId: intent.id,
      stepId: step.stepId, observationId: observation.observationId } : recorded, info),
    ...(enteredRecovery && !step && { companions: [context.audit(recorded, { ...info, id: uuid() })] }),
    ...(keepBlocked && { outcome: blocked(context, intent), rootPatch: { safetyGates: gates(context, [], 'RECOVERY_REQUIRED') } }),
    phase: knownFull ? 'PHYSICAL_CONFIRMED' : keepBlocked ? 'PREPARED' : 'NON_PHYSICAL',
  };
}

function choose(intent: Intent, choices: readonly Intent['selectedObservations'][number][]): Selected[] {
  const keys = new Set<string>();
  const chosen = choices.map((selected) => {
    const { scope } = selected;
    const key = scope.kind === 'STEP' ? scope.stepId : 'ORIGINAL';
    verify(scope.intentId === intent.id && !keys.has(key), 'Select only one observation per scope');
    keys.add(key);
    const step = scope.kind === 'STEP' ? intent.recoverySteps.find((row) => row.stepId === scope.stepId) : undefined;
    verify(scope.kind === 'ORIGINAL' || step, 'Unknown scope');
    const observation = (step?.observations ?? intent.observations).at(-1);
    verify(observation?.observationId === selected.observationId && observation.effect !== 'UNKNOWN' &&
      observation.confirmedByOperator && observation.dataGenerationId === intent.dataGenerationId, 'Current confirmed observation required for each scope');
    return { selected, observation };
  });
  verify(keys.has('ORIGINAL') && intent.recoverySteps.every((step) => keys.has(step.stepId)), 'Missing physical scope');
  unique(chosen.flatMap(({ observation }) => [...observation.cashMovements ?? [], ...observation.chipMovements ?? []]),
    (row) => row.observationMovementId);
  return chosen;
}

function totals(refs: readonly Selected[]) {
  const cash = new Map<Uuid, bigint>(), chips = new Map<Uuid, bigint>();
  for (const { observation } of refs) {
    for (const fact of observation.cashMovements ?? []) {
      verify(fact.kind === 'PLANNED', 'Unplanned cash cannot be assigned without approved proof');
      add(cash, fact.movementPlanId, exact(fact.amountCents));
    }
    for (const fact of observation.chipMovements ?? []) {
      verify(fact.kind === 'PLANNED', 'Unplanned chips require documented recovery boundaries');
      add(chips, fact.movementPlanId, exact(fact.quantity));
    }
  }
  return { cash, chips };
}

function withinPlan(plan: PhysicalPlan, used: ReturnType<typeof totals>) {
  return [...used.cash].every(([id, amount]) => plan.cashMovements.some((row) =>
    row.movementPlanId === id && amount <= exact(row.amountCents))) &&
    [...used.chips].every(([id, quantity]) => plan.chipMovements.some((row) =>
      row.movementPlanId === id && quantity <= exact(row.quantity)));
}

function full(intent: Intent, refs: readonly Selected[]) {
  if (refs.some(({ observation }) => observation.cashMovements?.some(({ kind }) => kind !== 'PLANNED') ||
    observation.chipMovements?.some(({ kind }) => kind !== 'PLANNED'))) return false;
  const used = totals(refs);
  return withinPlan(intent.plan, used) &&
    intent.plan.cashMovements.every((row) => used.cash.get(row.movementPlanId) === exact(row.amountCents)) &&
    intent.plan.chipMovements.every((row) => used.chips.get(row.movementPlanId) === exact(row.quantity));
}

function canCompensate(intent: Intent, observation: Observation) {
  if (intent.operationType === 'CASH_WITHDRAWAL') return true;
  return !observation.cashMovements?.length && ['BUY_IN', 'START_DEAL', 'REBUY', 'GAME_SETTLEMENT', 'GAME_CANCELLATION',
    'SESSION_PLAYER_REMOVE', 'CHIP_EXCHANGE', 'CHIP_STOCK_CHANGE', 'CHIP_REDEMPTION'].includes(intent.operationType);
}

function cancellationEvidence(intent: Intent, refs: readonly Selected[]) {
  const basis: NonNullable<Intent['resolutionEvidence']> = {
    cashInCents: 0, cashOutCents: 0, cashAssignments: [], cashCompensations: [], chipAssignments: [],
    chipCompensations: [], cashSourceAllocations: [], chipMovementIds: [], ledgerTransactionIds: [],
    selectedObservations: refs.map((item) => item.selected),
  };
  if (refs.every(({ observation }) => observation.effect === 'NONE')) return basis;
  const positive: Selected[] = [], negative: Selected[] = [];
  for (const ref of refs) {
    const { scope } = ref.selected;
    const step = scope.kind === 'STEP' ? intent.recoverySteps.find(({ stepId }) => stepId === scope.stepId) : undefined;
    (step?.action === 'REVERSE_PHYSICAL' ? negative : positive).push(ref);
    verify(canCompensate(intent, ref.observation), 'Cancellation cannot compensate this effect');
  }
  const fact = (observation: Observation, id: Uuid) => ({ observationId: observation.observationId, observationMovementId: id });
  function match<T extends { movementPlanId: Uuid | null; kind: string; observationMovementId: Uuid }>(
    rows: (observation: Observation) => readonly T[] | null, quantity: (row: T) => number,
    opposite: (first: T, second: T) => boolean,
    record: (first: T, second: T, from: Observation, to: Observation, count: number) => void,
  ) {
    const refunds = negative.flatMap(({ observation }) => (rows(observation) ?? []).map((row) =>
      ({ observation, row, remaining: exact(quantity(row)) })));
    for (const { observation } of positive) {
      for (const row of rows(observation) ?? []) {
        let remaining = exact(quantity(row));
        for (const refund of refunds) {
          if (!remaining) break;
          if (!refund.remaining || row.kind !== 'PLANNED' || refund.row.kind !== 'PLANNED' ||
            row.movementPlanId !== refund.row.movementPlanId || !opposite(row, refund.row)) continue;
          const part = remaining < refund.remaining ? remaining : refund.remaining;
          record(row, refund.row, observation, refund.observation, persisted(part));
          remaining -= part;
          refund.remaining -= part;
        }
        verify(remaining === 0n, 'No matching opposite physical fact');
      }
    }
    verify(refunds.every(({ remaining }) => remaining === 0n), 'Unmatched facts after physical reversal');
  }
  match((observation) => observation.cashMovements, (row) => row.amountCents,
    (row, other) => other.direction !== row.direction && other.fundingId === row.fundingId && other.playerId === row.playerId,
    (row, other, from, to, amountCents) => {
      const first = fact(from, row.observationMovementId), second = fact(to, other.observationMovementId);
      basis.cashCompensations.push({ amountCents, inFact: row.direction === 'CASH_IN' ? first : second,
        outFact: row.direction === 'CASH_OUT' ? first : second });
      basis.cashInCents = persisted(exact(basis.cashInCents) + exact(amountCents));
      basis.cashOutCents = basis.cashInCents;
    });
  match((observation) => observation.chipMovements, (row) => row.quantity,
    (row, other) => other.source === row.destination && other.destination === row.source &&
      other.chipSetVersionId === row.chipSetVersionId && other.colorId === row.colorId && other.playerId === row.playerId &&
      other.denominationCents === row.denominationCents,
    (row, other, from, to, quantity) => basis.chipCompensations.push({ quantity,
      firstFact: fact(from, row.observationMovementId), oppositeFact: fact(to, other.observationMovementId) }));
  return basis;
}

function cancel(context: GameContext, intent: Intent, refs: readonly Selected[], reason: string, recovered: boolean): PlannedEffect {
  const evidence = cancellationEvidence(intent, refs);
  const record: Intent = { ...intent, status: 'CANCELLED', intentRevision: nextRevision(intent.intentRevision), resolvedAt: context.stamp,
    selectedObservations: refs.map((item) => item.selected), resolutionType: 'CANCEL_NO_NET_EFFECT', resolutionReason: reason,
    resolutionEvidence: evidence };
  delete record.activeSlot;
  const options = { intent: intent.id, session: intent.sessionId, player: intent.playerId };
  return { mutations: [{ table: 'operationIntents', mode: 'replace', record }], phase: 'FINAL',
    rootPatch: { activeOperationIntentId: null, safetyGates: { ...gates(context, ['RECOVERY_REQUIRED']),
      cashCheckRequired: context.root.safetyGates.cashCheckRequired || evidence.cashInCents > 0 || evidence.cashOutCents > 0 } },
    audit: context.audit({ action: 'INTENT_CANCELLED', intentId: intent.id, reason }, options),
    ...(recovered && { companions: [context.audit({ action: 'RECOVERY_COMPLETED', intentId: intent.id,
      finalStatus: 'CANCELLED' }, { ...options, id: uuid() })] }) };
}

async function verifyHash(intent: Intent) {
  const { operationType, sessionId, playerId, amountCents, plan, payload } = intent;
  verify(intent.planHash === await hashDomain('OPERATION_PLAN', { operationType, sessionId, playerId, amountCents, plan, payload }),
    'Durable plan hash differs from its fields');
}

function partial(context: GameContext, intent: Intent, refs: readonly Selected[]) {
  const payload = intent.payload;
  if (payload.kind === 'CHIP_EXCHANGE' && refs.some(({ observation }) => observation.exchangeBoundaries?.length)) {
    const byFact = new Map<Uuid, Uuid>();
    const ids: Uuid[] = [];
    const moves = refs.flatMap(({ observation }) => {
      verify(!observation.cashMovements?.length && observation.chipMovements?.every((row) => row.kind === 'UNPLANNED'),
        'Exchange recovery requires documented standalone chip facts');
      return (observation.exchangeBoundaries ?? []).flatMap(({ exchangeId, movementIds }) => {
        verify(!ids.includes(exchangeId), 'Reused exchange boundary');
        ids.push(exchangeId);
        return movementIds.map((id) => {
          const fact = observation.chipMovements!.find((row) => row.observationMovementId === id);
          verify(fact && !byFact.has(id) && fact.playerId === payload.playerId &&
            fact.chipSetVersionId === context.gameSet().id, 'Wrong exchange scope or duplicate fact');
          const row = movement(exchangeId, { type: 'INVENTORY_ADJUSTMENT', source: fact.source, destination: fact.destination,
            chipColorId: fact.colorId, chipSetVersionId: fact.chipSetVersionId, playerId: fact.playerId, sessionId: payload.sessionId,
            denominationCents: fact.denominationCents, quantity: fact.quantity, reason: fact.reason });
          byFact.set(id, row.movementId);
          return { ...row, movementPlanId: null };
        });
      });
    });
    verify(byFact.size === refs.reduce((sum, { observation }) => sum + (observation.chipMovements?.length ?? 0), 0),
      'Unplanned movement missing a durable exchange boundary');
    return { transactions: [], movements: moves, exchange: { byFact, ids } };
  }
  const returnedFacts = refs.flatMap(({ observation }) => observation.cashMovements ?? []).filter((row) => row.kind === 'UNPLANNED');
  const returned = persisted(returnedFacts.reduce((sum, fact) => sum + exact(fact.amountCents), 0n));
  verify(!returned || (payload.kind === 'REBUY' && payload.source === 'CASH' && returnedFacts.every((row) =>
    row.direction === 'CASH_OUT' && row.playerId === payload.playerId && row.fundingId === payload.fundingId)),
  'An unplanned refund requires the same funded cash rebuy');
  const observed = totals(refs.map((row) => ({ ...row, observation: { ...row.observation,
    cashMovements: row.observation.cashMovements?.filter((fact) => fact.kind === 'PLANNED') ?? null } })));
  const cash = [...observed.cash.entries()];
  verify(withinPlan(intent.plan, observed), 'Partial facts exceed prepared plan');
  const amount = persisted(cash.reduce((sum, [, cents]) => sum + cents, 0n));
  if (payload.kind === 'CHIP_STOCK_CHANGE' || payload.kind === 'CHIP_EXCHANGE') {
    verify(amount === 0 && returned === 0 && observed.chips.size > 0, 'Invalid chip-only partial effect');
    const movements = payload.planData.movements.flatMap((row) => {
      const quantity = persisted(observed.chips.get(row.movementPlanId!) ?? 0n);
      if (!quantity) return [];
      const movementId = uuid();
      return [{ ...row, movementId, movementKey: movementId, quantity }];
    });
    return { transactions: [], movements };
  }
  if (payload.kind === 'CHIP_REDEMPTION') {
    verify(amount === 0 && returned === 0 && observed.chips.size > 0, 'Invalid partial redemption facts');
    const moves = payload.planData.movements.flatMap((row) => {
      const quantity = persisted(observed.chips.get(row.movementPlanId!) ?? 0n);
      if (!quantity) return [];
      const movementId = uuid();
      return [{ ...row, quantity, movementId, movementKey: movementId }];
    });
    const tx = redemptionTransaction(context, payload.sessionId, payload.playerId, redemptionValue(moves));
    return { transactions: [tx], movements: moves.map((row) => ({ ...row, transactionId: tx.transactionId })) };
  }
  if (payload.kind === 'CASH_SHORTAGE_REPLENISH' && amount > 0) return { transactions: [], movements: [] };
  if (payload.kind === 'CASH_WITHDRAWAL') {
    verify(!observed.chips.size && amount > 0, 'Withdrawal has no confirmed amount');
    return { transactions: [transaction(context, 'CASH_WITHDRAWAL',
      withdraw(context.account('CASH', null), context.account('PLAYER_RESERVE', payload.playerId), amount),
      { sessionId: null, playerId: payload.playerId, cashEffectType: 'CASH_OUT' })], movements: [] };
  }
  if (payload.kind === 'START_DEAL') {
    // Partial starting deal: each player is funded only by his own confirmed planned facts; no unplanned refunds.
    verify(returned === 0, 'A starting deal has no unplanned refunds');
    const transactions: ReturnType<typeof transaction>[] = [], movements: typeof payload.planData.movements = [];
    for (const player of payload.startExecutionPlan.players) {
      const moves = payload.planData.movements.filter((row) => row.playerId === player.playerId).flatMap((row) => {
        const quantity = persisted(observed.chips.get(row.movementPlanId!) ?? 0n);
        if (!quantity) return [];
        const movementId = uuid();
        return [{ ...row, quantity, movementId, movementKey: movementId }];
      });
      const received = persisted(intent.plan.cashMovements.filter((row) => row.playerId === player.playerId)
        .reduce((sum, row) => sum + (observed.cash.get(row.movementPlanId) ?? 0n), 0n));
      if (!moves.length && !received) continue;
      const issued = persisted(moves.reduce((sum, row) => sum + exact(row.quantity) * exact(row.denominationCents), 0n), 1);
      const { issue } = fund(context.account('CASH', null), context.account('PLAYER_RESERVE', player.playerId),
        context.account('GAME_POOL', payload.sessionId), { type: 'OPENING', availableReserve: player.reserveBeforeCents,
          received, issued, returned: 0, limit: player.targetCents });
      const tx = transaction(context, received ? 'BUY_IN' : 'CARRY_IN', issue,
        { sessionId: payload.sessionId, playerId: player.playerId, cashEffectType: received ? 'CASH_IN' : 'NONE' });
      transactions.push(tx);
      movements.push(...moves.map((row) => ({ ...row, transactionId: tx.transactionId })));
    }
    return { transactions, movements };
  }
  verify(payload.kind === 'BUY_IN' || payload.kind === 'REBUY', 'Only a complete verified effect can close this operation');
  const moves = payload.planData.movements.flatMap((row) => {
    const quantity = persisted(observed.chips.get(row.movementPlanId!) ?? 0n);
    if (!quantity) return [];
    const movementId = uuid();
    return [{ ...row, quantity, movementId, movementKey: movementId }];
  });
  const issued = persisted(moves.reduce((sum, row) => sum + exact(row.quantity) * exact(row.denominationCents), 0n), 1);
  const input = { availableReserve: payload.reserveBeforeCents, received: amount, issued, returned };
  const { issue, refund } = fund(context.account('CASH', null), context.account('PLAYER_RESERVE', payload.playerId),
    context.account('GAME_POOL', payload.sessionId), payload.kind === 'BUY_IN' ?
      { ...input, type: 'OPENING', limit: payload.targetCents } : { ...input, type: 'REBUY', source: payload.source });
  const tx = transaction(context, payload.kind === 'REBUY' ? 'REBUY' : amount ? 'BUY_IN' : 'CARRY_IN', issue,
    { sessionId: payload.sessionId, playerId: payload.playerId, cashEffectType: amount ? 'CASH_IN' : 'NONE' });
  const refundTx = returned ? transaction(context, 'REFUND', refund,
    { sessionId: payload.sessionId, playerId: payload.playerId, cashEffectType: 'CASH_OUT' }) : undefined;
  return { transactions: [tx, ...(refundTx ? [refundTx] : [])], movements: moves.map((row) => ({ ...row, transactionId: tx.transactionId })) };
}

export const recoveryRules: InternalRules = {
  INTENT_CONFIRM: gameRule('R', standard('INTENT_PHYSICAL_CONFIRMED'), async (context) => {
    const command = commandSchemas.INTENT_CONFIRM.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    return observe(context, intent, { kind: 'ORIGINAL', intentId: intent.id }, command.observation, 'CONFIRM');
  }, { ...recovery, receiptActions: ['INTENT_RECOVERY_REQUIRED', 'RECOVERY_OBSERVATION_RECORDED'] }),
  INTENT_COMMIT: gameRule('B', standard('INTENT_COMMITTED'), async (context) => {
    const command = commandSchemas.INTENT_COMMIT.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    verify(intent.status === 'PHYSICAL_CONFIRMED' && !intent.recoverySteps.length, 'Explicit recovery required');
    const refs = choose(intent, intent.selectedObservations);
    verify(refs.length === 1 && refs[0]!.observation.effect === 'FULL' && matchesFull(refs[0]!.observation, intent.plan),
      'Full confirmation required before commit');
    return finish(context, intent, refs, 'COMMIT_FULL', null, false);
  }, terminal),
  INTENT_CANCEL: gameRule('R', standard('INTENT_CANCELLED'), async (context) => {
    const command = commandSchemas.INTENT_CANCEL.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    const observation = intent.observations.at(-1);
    verify(observation && !intent.recoverySteps.length, 'Use recovery for multiple scopes');
    return cancel(context, intent, choose(intent, [{ scope: { kind: 'ORIGINAL', intentId: intent.id },
      observationId: observation.observationId }]), command.reason, false);
  }, recovery),
  RECOVERY_OBSERVE: gameRule('R', standard('RECOVERY_OBSERVATION_RECORDED'), async (context) => {
    const command = commandSchemas.RECOVERY_OBSERVE.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    return observe(context, intent, command.scope, command.observation, 'OBSERVE');
  }, { ...recovery, receiptActions: ['INTENT_RECOVERY_REQUIRED'] }),
  RECOVERY_STEP_PREPARE: gameRule('R', standard('RECOVERY_STEP_PREPARED'), async (context) => {
    const command = commandSchemas.RECOVERY_STEP_PREPARE.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    verify(intent.status === 'RECOVERY_REQUIRED' && !intent.recoverySteps.some((row) => row.stepId === command.stepId),
      'No active recovery or reused step identifier');
    const acceptedScopes = choose(intent, intent.selectedObservations);
    const reverse = command.action === 'REVERSE_PHYSICAL';
    const directionOf = ({ selected: { scope } }: Selected) => scope.kind === 'STEP' &&
      intent.recoverySteps.some((row) => row.stepId === scope.stepId && row.action === 'REVERSE_PHYSICAL');
    const priorReversals = acceptedScopes.filter(directionOf);
    verify(reverse || priorReversals.every(({ observation }) => observation.effect === 'NONE'),
      'Cannot resume the original operation after physical compensation');
    if (reverse) verify(acceptedScopes.every(({ observation }) => canCompensate(intent, observation)),
      'No legal compensation for this effect');
    const accepted = totals(acceptedScopes.filter((row) => !directionOf(row)));
    const reversed = totals(priorReversals);
    verify(withinPlan(intent.plan, accepted) && withinPlan(intent.plan, reversed), 'Confirmed effects exceed the original plan');
    const cashMovements = intent.plan.cashMovements.flatMap((row) => {
      const quantity = accepted.cash.get(row.movementPlanId) ?? 0n;
      const amountCents = persisted(reverse ? quantity - (reversed.cash.get(row.movementPlanId) ?? 0n) : exact(row.amountCents) - quantity);
      const direction = reverse ? row.direction === 'CASH_IN' ? 'CASH_OUT' : 'CASH_IN' : row.direction;
      return amountCents ? [{ ...row, amountCents, direction }] : [];
    });
    const chipMovements = intent.plan.chipMovements.flatMap((row) => {
      const amount = accepted.chips.get(row.movementPlanId) ?? 0n;
      const quantity = persisted(reverse ? amount - (reversed.chips.get(row.movementPlanId) ?? 0n) : exact(row.quantity) - amount);
      return quantity ? [{ ...row, quantity, source: reverse ? row.destination : row.source,
        destination: reverse ? row.source : row.destination }] : [];
    });
    const sum = (direction: PhysicalPlan['cashMovements'][number]['direction']) => persisted(cashMovements.reduce((total, row) =>
      total + (row.direction === direction ? exact(row.amountCents) : 0n), 0n));
    verify(cashMovements.length || chipMovements.length, 'No remaining physical effect');
    const plannedEffect = { cashMovements, chipMovements, cashInCents: sum('CASH_IN'), cashOutCents: sum('CASH_OUT') };
    const step: Intent['recoverySteps'][number] = { stepId: command.stepId, version: 1, sequence: intent.recoverySteps.length + 1,
      action: command.action, status: 'PREPARED', plannedEffect, observations: [],
      createdAt: context.stamp, confirmedAt: null, reason: command.reason };
    return { mutations: [{ table: 'operationIntents', mode: 'replace', record: { ...intent,
      intentRevision: nextRevision(intent.intentRevision), recoverySteps: [...intent.recoverySteps, step] } }],
    audit: context.audit({ action: 'RECOVERY_STEP_PREPARED', intentId: intent.id, stepId: step.stepId },
      { intent: intent.id, session: intent.sessionId }), phase: 'PREPARED',
    capacityRecords: [intent.payload.planData, step], futureReserveBytes: gameRecoveryReserve(context, intent) };
  }, terminal),
  RECOVERY_STEP_CONFIRM: gameRule('R', standard('RECOVERY_STEP_CONFIRMED'), async (context) => {
    const command = commandSchemas.RECOVERY_STEP_CONFIRM.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    return observe(context, intent, { kind: 'STEP', intentId: intent.id, stepId: command.stepId }, command.observation, 'STEP_CONFIRM');
  }, { ...recovery, receiptActions: ['RECOVERY_OBSERVATION_RECORDED'] }),
  RECOVERY_STEP_CANCEL: gameRule('R', standard('RECOVERY_STEP_CANCELLED'), (context) => {
    const command = commandSchemas.RECOVERY_STEP_CANCEL.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId), step = intent.recoverySteps.find((row) => row.stepId === command.stepId);
    const observation = step?.observations.at(-1);
    verify(step && step.status !== 'CANCELLED' && observation?.effect === 'NONE' && observation.confirmedByOperator,
      'Step cancellation requires proven NONE');
    return { mutations: [{ table: 'operationIntents', mode: 'replace', record: { ...intent, intentRevision: nextRevision(intent.intentRevision),
      selectedObservations: [...intent.selectedObservations.filter(({ scope }) => scope.kind !== 'STEP' || scope.stepId !== step.stepId),
        { scope: { kind: 'STEP', intentId: intent.id, stepId: step.stepId }, observationId: observation.observationId }],
      recoverySteps: intent.recoverySteps.map((row) => row === step ? { ...row, status: 'CANCELLED' } : row) } }],
    audit: context.audit({ action: 'RECOVERY_STEP_CANCELLED', intentId: intent.id, stepId: step.stepId, reason: command.reason },
      { intent: intent.id, session: intent.sessionId }) };
  }, recovery),
  RECOVERY_RESOLVE: gameRule('B', standard('INTENT_COMMITTED'), async (context) => {
    const command = commandSchemas.RECOVERY_RESOLVE.parse(context.request.payload);
    const intent = context.activeIntent(command.intentId);
    await verifyHash(intent);
    const selected = choose(intent, command.selectedObservations);
    if (command.action === 'CANCEL_NO_NET_EFFECT') return { ...cancel(context, intent, selected, command.reason, true), effect: 'R' };
    if (command.action === 'COMMIT_FULL') {
      verify(!intent.recoverySteps.some((row) => row.action === 'REVERSE_PHYSICAL' && row.status !== 'CANCELLED') &&
        full(intent, selected), 'Selected facts do not match complete plan');
      return finish(context, intent, selected, 'COMMIT_FULL', command.reason, true);
    }
    verify(!intent.recoverySteps.some((row) => row.action === 'REVERSE_PHYSICAL' && row.status !== 'CANCELLED') &&
      !full(intent, selected), 'Complete full effect or compensated reversal through the correct terminal path');
    return finish(context, intent, selected, 'COMMIT_PARTIAL', command.reason, true, partial(context, intent, selected));
  }, { ...terminal, receiptActions: ['INTENT_CANCELLED', 'INTENT_RESOLVED_PARTIAL'] }),
};
