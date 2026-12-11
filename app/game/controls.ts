import { commandSchemas } from '../contracts';
import type { TableRecord, Uuid } from '../contracts';
import { exact, persisted, unique } from '../finance/exact';
import { compareCash } from '../finance/ledger';
import { requireState } from '../storage/internal/schema';
import { nextRevision, same } from '../storage/internal/state';
import type { InternalRules } from '../storage/internal/writer';
import { gameRule, standard, uuid, verify } from './context';
import type { GameContext } from './context';

type Cash = TableRecord<'cashReconciliations'>;
type Inventory = TableRecord<'chipInventories'>;
const bins = ['available', 'inGame', 'disabled', 'missing'] as const;

export function actualCash(count: NonNullable<Cash['count']>) {
  if (count.kind === 'DENOMINATIONS') {
    const lines = unique(count.denominations, (line) => line.denominationCents);
    const total = [...lines.values()].reduce((sum, line) => sum + exact(line.quantity) * exact(line.denominationCents, 1), 0n);
    verify(lines.size === 15 && total === exact(count.totalCents), 'Cash count does not equal denominations');
  }
  return count.totalCents;
}

export function gates(context: GameContext, remove: readonly string[], add?: 'CASH_PENDING' | 'CASH_MISMATCH' | 'RECOVERY_REQUIRED') {
  const locks = context.root.safetyGates.locks.filter((item) => !remove.includes(item.lock) && item.lock !== add);
  if (add) locks.push({ lock: add, activatedAt: context.stamp, reason: add });
  return { ...context.root.safetyGates, locks };
}

export function stockCounts(context: GameContext, set: TableRecord<'chipSets'>) {
  const chips = context.chips();
  return set.colors.map(({ colorId }) => {
    const { available, inGame, disabled, missing } = chips.stock(set.chipSetId, colorId);
    return { colorId, available, inGame, disabled, missing };
  });
}

function stillCash(context: GameContext, row: Cash, beforeTechnicalRevision: number) {
  const last = row.observations.at(-1);
  if (!last || last.technicalRevision >= beforeTechnicalRevision || !row.resolvedAt || row.dataGenerationId !== context.root.dataGenerationId ||
    last.dataGenerationId !== context.root.dataGenerationId) return false;
  const matchingAudit = context.data.auditEvents.some(({ payload, dataGenerationId, technicalRevision }) =>
    dataGenerationId === last.dataGenerationId && technicalRevision >= last.technicalRevision && technicalRevision < beforeTechnicalRevision &&
      ((payload.action === 'CASH_RECONCILIATION_COMPLETED' && payload.controlId === row.id) ||
        (payload.action === 'DATABASE_INITIALIZED' && payload.cashReconciliationId === row.id && row.trigger === 'INITIALIZATION')));
  if (!matchingAudit) return false;
  const ledger = context.ledger();
  if (row.finalExpectedCashCents !== ledger.cash || row.finalActualCashCents !== ledger.cash ||
    context.data.ledgerTransactions.some((tx) => tx.businessRevision > last.businessRevision &&
      ledger.groups.get(tx.id)?.some((entry) => ledger.accounts.get(entry.accountId)?.type === 'CASH'))) return false;
  return !context.data.auditEvents.some((event) => {
    if (event.technicalRevision <= last.technicalRevision || event.technicalRevision >= beforeTechnicalRevision || event.dataGenerationId !== context.root.dataGenerationId) return false;
    const payload = event.payload;
    return payload.action === 'CASH_SHORTAGE_REPLENISHED' || payload.action === 'CASH_MISMATCH_DETECTED' ||
      (payload.action === 'SESSION_CREATED' && row.trigger === 'BEFORE_GAME') ||
      (payload.action === 'INTENT_PREPARED' && context.data.operationIntents.some((intent) =>
        intent.id === payload.intentId && (intent.plan.cashInCents > 0 || intent.plan.cashOutCents > 0)));
  });
}

export function freshCash(context: GameContext, session: Uuid | null, trigger?: Cash['trigger'],
  beforeTechnicalRevision = Infinity) {
  const result = context.data.cashReconciliations.find((row) => row.sessionId === session &&
    (!trigger || row.trigger === trigger) && (row.status === 'MATCHED' || row.status === 'RESOLVED') && stillCash(context, row, beforeTechnicalRevision));
  requireState(result, 'CASH_MISMATCH', 'Current physical cash control required');
  return result;
}

// UX-23 R2: a started cash control is never skipped, even a voluntary one; routine counts are not required otherwise.
export function hasOpenCashControl(context: GameContext) {
  return context.data.cashReconciliations.some((row) => row.dataGenerationId === context.root.dataGenerationId &&
    (row.status === 'MISMATCH' || row.status === 'PENDING'));
}

export function hasOpenInventory(rows: readonly Inventory[], generation: Inventory['dataGenerationId']) {
  return rows.some(row => row.dataGenerationId === generation && (row.status === 'PENDING' || row.status === 'MISMATCH'));
}

export function stockInitialized(set: TableRecord<'chipSets'>, versions: readonly TableRecord<'chipSets'>[],
  movements: readonly TableRecord<'chipMovements'>[], inventories: readonly Inventory[]) {
  const family = new Set(versions.filter(row => row.chipSetId === set.chipSetId).map(row => row.id));
  return movements.some(row => family.has(row.chipSetVersionId) && (row.type === 'INITIAL_STOCK' || row.type === 'STOCK_ADD')) ||
    inventories.some(row => family.has(row.chipSetVersionId) && (row.status === 'MATCHED' || row.status === 'RESOLVED') &&
      row.finalCounts !== null && row.observations.length > 0);
}

export function currentInventory(context: GameContext, set: TableRecord<'chipSets'>, sessionId: Uuid,
  beforeTechnicalRevision = Infinity) {
  const counts = stockCounts(context, set);
  return context.data.chipInventories.find((row) => {
    const last = row.observations.at(-1);
    return row.sessionId === sessionId && row.chipSetVersionId === set.id && last && last.technicalRevision < beforeTechnicalRevision &&
      row.dataGenerationId === context.root.dataGenerationId && last.dataGenerationId === context.root.dataGenerationId &&
      (row.status === 'MATCHED' || row.status === 'RESOLVED') && same(row.finalCounts, counts) &&
      context.data.auditEvents.some(({ payload, dataGenerationId, technicalRevision }) =>
        payload.action === 'CHIP_INVENTORY_COMPLETED' && payload.inventoryId === row.id &&
        payload.observationId === last.observationId && dataGenerationId === last.dataGenerationId &&
        technicalRevision >= last.technicalRevision && technicalRevision < beforeTechnicalRevision) &&
      !context.data.chipMovements.some((move) => move.businessRevision > last.businessRevision);
  });
}

export function freshInventory(context: GameContext, set: TableRecord<'chipSets'>, sessionId: Uuid,
  beforeTechnicalRevision = Infinity) {
  const result = currentInventory(context, set, sessionId, beforeTechnicalRevision);
  requireState(result, 'CHIP_COLOR_MISMATCH', 'Current physical inventory required');
  return result;
}

// AS07 UX-06/07 (GAP-AS07-01 D): a compliant settlement does not need a routine inventory. A required control (the gate)
// still demands the current physical proof; otherwise a voluntary current inventory is referenced and its absence is null,
// never a fictitious observation. Open or mismatched inventories are refused separately by hasOpenInventory.
export function settlementInventory(context: GameContext, set: TableRecord<'chipSets'>, sessionId: Uuid) {
  return context.root.safetyGates.chipInventoryRequired ? freshInventory(context, set, sessionId) :
    currentInventory(context, set, sessionId) ?? null;
}

function cashRecord(context: GameContext, id: Uuid) {
  const row = context.data.cashReconciliations.find((item) => item.id === id);
  verify(row && row.dataGenerationId === context.root.dataGenerationId, 'Unknown or obsolete cash control');
  return row;
}

function inventoryRecord(context: GameContext, id: Uuid) {
  const row = context.data.chipInventories.find((item) => item.id === id);
  verify(row && row.dataGenerationId === context.root.dataGenerationId, 'Unknown or obsolete inventory');
  return row;
}

function buildControls(authority = false): InternalRules {
  return {
  CASH_CONTROL_START: gameRule('R', standard('CASH_RECONCILIATION_STARTED'), (context) => {
    const command = commandSchemas.CASH_CONTROL_START.parse(context.request.payload);
    verify(authority ? command.trigger === 'RESTORE' :
      command.trigger !== 'INITIALIZATION' && command.trigger !== 'RESTORE',
    'Authority controls require their owning service');
    verify(command.sessionId === null || command.sessionId === context.game?.sessionId, 'Wrong cash control session');
    if (command.trigger === 'BEFORE_GAME') {
      context.requireStatus('READY', 'COMPLETED');
      verify(command.sessionId === null, 'Before-game control needs idle scope');
    }
    if (command.trigger === 'AFTER_GAME') {
      context.requireStatus('COMPLETED');
      verify(command.sessionId === context.game?.sessionId, 'After-game control needs completed session');
    }
    verify(!context.data.cashReconciliations.some((row) => row.dataGenerationId === context.root.dataGenerationId &&
      (row.status === 'MISMATCH' || row.status === 'PENDING')), 'An open cash control exists');
    const expectedCashCents = context.ledger().cash;
    const row: Cash = { id: command.controlId, trigger: command.trigger, sessionId: command.sessionId,
      businessRevision: context.root.businessRevision, dataGenerationId: context.root.dataGenerationId, expectedCashCents,
      actualCashCents: null, differenceCents: null, finalActualCashCents: null, finalExpectedCashCents: null,
      count: null, resolutionType: null, causeCode: null, resolutionEvidence: [], resolutionTransactionIds: [],
      operationIntentIds: [], observations: [], status: 'PENDING', createdAt: context.stamp, resolvedAt: null, reason: null };
    const required = command.trigger !== 'MANUAL' || context.root.safetyGates.cashCheckRequired;
    return { mutations: [{ table: 'cashReconciliations', mode: 'add', record: row }],
      ...(required && { rootPatch: { safetyGates: { ...gates(context, [], 'CASH_PENDING'), cashCheckRequired: true } } }),
      audit: context.audit({ action: 'CASH_RECONCILIATION_STARTED', controlId: row.id, expectedCashCents }, { session: row.sessionId }) };
  }, { control: 'CASH' }),
  CASH_COUNT_RECORD: gameRule('R', standard('CASH_COUNT_RECORDED'), (context) => {
    const command = commandSchemas.CASH_COUNT_RECORD.parse(context.request.payload);
    const row = cashRecord(context, command.controlId);
    verify(row.status === 'PENDING' || row.status === 'MISMATCH', 'Cash control is closed');
    verify(!context.data.cashReconciliations.some((item) => item.observations.some((obs) => obs.observationId === command.observationId)),
      'Cash observation identity already used');
    const expected = context.ledger().cash, actual = actualCash(command.count);
    const delta = compareCash(expected, actual);
    const matched = delta.matched && row.status !== 'MISMATCH';
    const observation: Cash['observations'][number] = { observationId: command.observationId, expectedCashCents: expected,
      businessRevision: context.root.businessRevision, technicalRevision: nextRevision(context.root.technicalRevision),
      dataGenerationId: context.root.dataGenerationId, countedAt: context.stamp,
      count: command.count, differenceCents: delta.difference, reason: command.reason };
    const changed: Cash = { ...row, count: row.count ?? command.count, actualCashCents: row.actualCashCents ?? actual,
      differenceCents: row.differenceCents ?? delta.difference, status: matched ? 'MATCHED' : 'MISMATCH',
      finalActualCashCents: matched ? actual : null, finalExpectedCashCents: matched ? expected : null,
      resolvedAt: matched ? context.stamp : null, observations: [...row.observations, observation] };
    const next = gates(context, ['CASH_PENDING', 'CASH_MISMATCH'], matched ? undefined : 'CASH_MISMATCH');
    const event = context.audit({ action: 'CASH_COUNT_RECORDED', observationId: command.observationId, controlId: row.id,
      actualCashCents: actual, differenceCents: delta.difference }, { session: row.sessionId });
    const companion = matched
      ? context.audit({ action: 'CASH_RECONCILIATION_COMPLETED', controlId: row.id, finalActualCashCents: actual, finalExpectedCashCents: expected },
        { id: uuid(), session: row.sessionId })
      : context.audit({ action: 'CASH_MISMATCH_DETECTED', controlId: row.id, observationId: command.observationId, differenceCents: delta.difference },
        { id: uuid(), session: row.sessionId });
    return { mutations: [{ table: 'cashReconciliations', mode: 'replace', record: changed }], audit: event,
      companions: matched || !delta.matched ? [companion] : [], rootPatch: { safetyGates: { ...next, cashCheckRequired: !matched } } };
  }, { control: 'CASH' }),
  CASH_CONTROL_RESOLVE: gameRule('R', standard('CASH_RECONCILIATION_COMPLETED'), (context) => {
    const command = commandSchemas.CASH_CONTROL_RESOLVE.parse(context.request.payload);
    const row = cashRecord(context, command.controlId);
    requireState(command.cause !== 'CR08', 'AUTHORITY_DENIED', 'No supported evidence binds the surplus to its actual outside owner');
    requireState(command.stage === 'FINAL_RECONCILED' &&
      (command.cause === 'CR01' || command.cause === 'CR07'),
      'AUTHORITY_DENIED', 'This cause has no implemented positive cash-evidence path');
    const last = row.observations.at(-1), expected = context.ledger().cash;
    const replenished = context.data.operationIntents.filter((intent) => intent.payload.kind === 'CASH_SHORTAGE_REPLENISH' &&
      intent.payload.controlId === row.id && (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL'));
    const latestEffect = context.data.auditEvents.filter(({ payload }) => payload.action === 'CASH_SHORTAGE_REPLENISHED' &&
      payload.controlId === row.id).reduce((max, event) => Math.max(max, event.technicalRevision), 0);
    verify(row.status === 'MISMATCH' && row.observations.length > 1 && last && last.differenceCents === 0 &&
      last.businessRevision === context.root.businessRevision && last.expectedCashCents === expected &&
      (command.cause !== 'CR07' || (replenished.length > 0 && last.technicalRevision > latestEffect)) &&
      !row.resolutionEvidence.length && (command.cause !== 'CR01' || replenished.length === 0),
    'Fresh zero-difference count required');
    const record = { ...row, status: 'RESOLVED' as const, causeCode: command.cause, reason: command.reason,
      resolvedAt: context.stamp, finalActualCashCents: expected, finalExpectedCashCents: expected,
      resolutionType: command.cause === 'CR01' ? 'RECOUNT' as const :
        'SHORTAGE_REPLENISHED' as const };
    return { mutations: [{ table: 'cashReconciliations', mode: 'replace', record }],
      rootPatch: { safetyGates: { ...gates(context, ['CASH_MISMATCH', 'CASH_PENDING']), cashCheckRequired: false } },
      audit: context.audit({ action: 'CASH_RECONCILIATION_COMPLETED', controlId: row.id, finalActualCashCents: expected,
        finalExpectedCashCents: expected }, { session: row.sessionId }),
      companions: [context.audit({ action: 'CASH_MISMATCH_RESOLVED', controlId: row.id, observationId: last.observationId,
        reason: command.reason, stage: 'FINAL_RECONCILED' }, { id: uuid(), session: row.sessionId })] };
  }, { control: 'CASH', receiptActions: ['CASH_MISMATCH_RESOLVED'] }),
  CHIP_CONTROL_START: gameRule('R', standard('CHIP_INVENTORY_STARTED'), (context) => {
    const command = commandSchemas.CHIP_CONTROL_START.parse(context.request.payload);
    verify(authority ? command.trigger === 'RESTORE' :
      command.trigger !== 'INITIALIZATION' && command.trigger !== 'RESTORE', 'Authority-specific control');
    verify(command.sessionId === null || command.sessionId === context.game?.sessionId, 'Incorrect inventory scope');
    const set = command.sessionId ? context.gameSet() : context.activeSet();
    verify(set.id === command.versionId && !context.data.chipInventories.some((row) =>
      row.dataGenerationId === context.root.dataGenerationId && (row.status === 'PENDING' || row.status === 'MISMATCH')), 'Wrong version or open inventory');
    const record: Inventory = { id: command.inventoryId, chipSetId: set.chipSetId, chipSetVersionId: set.id,
      sessionId: command.sessionId, trigger: command.trigger, status: 'PENDING', businessRevision: context.root.businessRevision,
      dataGenerationId: context.root.dataGenerationId, createdAt: context.stamp, completedAt: null,
      expectedCounts: stockCounts(context, set), actualCounts: null, finalCounts: null, differences: null,
      observations: [], movementIds: [], operationIntentIds: [], causeCodes: [], reason: null };
    return { mutations: [{ table: 'chipInventories', mode: 'add', record }],
      audit: context.audit({ action: 'CHIP_INVENTORY_STARTED', inventoryId: record.id, versionId: set.id }, { session: record.sessionId }) };
  }, { control: 'CHIP' }),
  CHIP_COUNT_RECORD: gameRule('R', standard('CHIP_INVENTORY_COUNT_RECORDED'), (context) => {
    const command = commandSchemas.CHIP_COUNT_RECORD.parse(context.request.payload);
    const row = inventoryRecord(context, command.inventoryId);
    verify(row.status === 'PENDING' || row.status === 'MISMATCH', 'Inventory is closed');
    verify(!context.data.chipInventories.some((record) => record.observations.some((obs) => obs.observationId === command.observationId)),
      'Duplicate observation');
    const set = row.sessionId ? context.gameSet() : context.activeSet();
    verify(row.chipSetVersionId === set.id, 'Inventory version is stale');
    const expected = stockCounts(context, set);
    const actualById = unique(command.counts, (record) => record.colorId);
    verify(actualById.size === expected.length && expected.every((record) => actualById.has(record.colorId)), 'All inventory colors required');
    const counts = expected.map(({ colorId }) => actualById.get(colorId)!);
    const differences = expected.map((record, i) => {
      const actual = counts[i]!;
      const diff = (key: typeof bins[number]) => persisted(exact(actual[key]) - exact(record[key]), Number.MIN_SAFE_INTEGER);
      return { colorId: record.colorId, available: diff('available'), inGame: diff('inGame'), disabled: diff('disabled'), missing: diff('missing') };
    });
    const equal = differences.every((row) => bins.every((bin) => row[bin] === 0));
    const matched = equal && row.status !== 'MISMATCH';
    const observation = { observationId: command.observationId, counts, expectedCounts: expected, chipSetVersionId: set.id,
      countedAt: context.stamp, businessRevision: context.root.businessRevision, dataGenerationId: row.dataGenerationId,
      technicalRevision: nextRevision(context.root.technicalRevision), reason: command.reason };
    const record: Inventory = { ...row, actualCounts: row.actualCounts ?? counts, differences: row.differences ?? differences,
      completedAt: matched ? context.stamp : null, finalCounts: matched ? counts : null, status: matched ? 'MATCHED' : 'MISMATCH',
      observations: [...row.observations, observation] };
    return { mutations: [{ table: 'chipInventories', mode: 'replace', record }],
      rootPatch: { safetyGates: { ...context.root.safetyGates, chipInventoryRequired: !matched } },
      audit: context.audit({ action: 'CHIP_INVENTORY_COUNT_RECORDED', inventoryId: row.id, observationId: command.observationId }, { session: row.sessionId }),
      companions: matched || !equal ? [context.audit({ action: matched ? 'CHIP_INVENTORY_COMPLETED' : 'CHIP_MISMATCH_DETECTED',
        inventoryId: row.id, observationId: command.observationId }, { id: uuid(), session: row.sessionId })] : [] };
  }, { control: 'CHIP' }),
  CHIP_CONTROL_RESOLVE: gameRule('R', standard('CHIP_INVENTORY_COMPLETED'), (context) => {
    const command = commandSchemas.CHIP_CONTROL_RESOLVE.parse(context.request.payload);
    const row = inventoryRecord(context, command.inventoryId);
    const last = row.observations.at(-1);
    const set = row.sessionId ? context.gameSet() : context.activeSet();
    verify(row.status === 'MISMATCH' && row.observations.length > 1 && last && row.chipSetVersionId === set.id &&
      last.businessRevision === context.root.businessRevision && same(last.counts, stockCounts(context, set)), 'Fresh complete matched inventory required');
    return { mutations: [{ table: 'chipInventories', mode: 'replace', record: { ...row, status: 'RESOLVED', completedAt: context.stamp,
      reason: command.reason, finalCounts: last.counts, causeCodes: ['COUNT_ERROR'] } }],
    rootPatch: { safetyGates: { ...context.root.safetyGates, chipInventoryRequired: false } },
    audit: context.audit({ action: 'CHIP_INVENTORY_COMPLETED', inventoryId: row.id, observationId: last.observationId }, { session: row.sessionId }),
    companions: [context.audit({ action: 'CHIP_MISMATCH_RESOLVED', inventoryId: row.id, observationId: last.observationId,
      reason: command.reason }, { id: uuid(), session: row.sessionId })] };
  }, { control: 'CHIP' }),
  };
}

function makeControlRules(authority = false): InternalRules {
  const rules = buildControls(authority);
  if (!authority) return rules;
  return { CASH_CONTROL_START: rules.CASH_CONTROL_START!, CASH_COUNT_RECORD: rules.CASH_COUNT_RECORD!,
    CASH_CONTROL_RESOLVE: rules.CASH_CONTROL_RESOLVE!, CHIP_CONTROL_START: rules.CHIP_CONTROL_START!,
    CHIP_COUNT_RECORD: rules.CHIP_COUNT_RECORD!, CHIP_CONTROL_RESOLVE: rules.CHIP_CONTROL_RESOLVE! };
}

export const controlRules = makeControlRules();
export const recoveryControlRules = makeControlRules(true);
