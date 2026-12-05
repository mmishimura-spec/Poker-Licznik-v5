import { contractSchemas } from '../../contracts';
import { commandHash } from './writer';
import type { AuditEvent, CommandEnvelope, TableName, Uuid } from '../../contracts';
import { advance, locked, requireRootCas, writeTransaction } from './guards';
import type { RootToken } from './guards';
import { requireState, localKey, parseRecord, tableNames } from './schema';
import type { Binding, Context, Installation, Root, Stores } from './schema';
import {
  assertUnusedCommandId, authorityOf, checkReceipt, checkRootReferences, checkStoredRecords, nextRevision,
  readLocal, readRoot, same, scopeFor, transitionReceipt,
} from './state';

export type Stage = 'ABSENT' | 'UNASSIGNED' | 'CONSISTENT' | 'ROOT_PREPARED' | 'LOCAL_PREPARED' |
  'MAIN_COMMITTED' | 'LOCAL_COMMITTED' | 'FINAL';
interface Snapshot {
  stage: Stage;
  root: Root | undefined;
  local: Installation | undefined;
  binding?: Binding;
}
const commandTypes = {
  INITIALIZE: 'OPENING_BALANCE', RESTORE: 'RESTORE', TRANSFER_LOCK: 'TRANSFER_BEGIN',
  RETIRE: 'TRANSFER_RETIRE', TRANSFER_CANCEL: 'TRANSFER_CANCEL', ACTIVATE: 'TRANSFER_ACTIVATE',
  EMERGENCY: 'EMERGENCY_TAKEOVER',
} as const satisfies Record<Binding['kind'], CommandEnvelope['payload']['type']>;
const actions = {
  INITIALIZE: ['OPENING_BALANCE_COMMITTED', 'DATABASE_INITIALIZED'],
  RESTORE: ['RESTORE_COMPLETED', 'RESTORE_COMPLETED'],
  TRANSFER_LOCK: ['TRANSFER_LOCKED', 'TRANSFER_LOCKED'],
  RETIRE: ['DEVICE_RETIRED', 'DEVICE_RETIRED'],
  TRANSFER_CANCEL: ['TRANSFER_CANCELLED', 'TRANSFER_CANCELLED'],
  ACTIVATE: ['DEVICE_ACTIVATED', 'DEVICE_ACTIVATED'],
  EMERGENCY: ['EMERGENCY_TAKEOVER', 'EMERGENCY_TAKEOVER'],
} as const satisfies Record<Binding['kind'], readonly [string, string]>;

async function emptyMain(db: Stores): Promise<boolean> {
  return (await Promise.all(tableNames.map((name) => db.main.getStore(name).count()))).every((count) => count === 0);
}

async function snapshot(db: Stores, local: Installation | undefined, full = false): Promise<Snapshot> {
  const root = await readRoot(db);
  if (!root) {
    requireState(await emptyMain(db), 'DATA_INVALID', 'Records without ROOT');
    if (!local) return { stage: 'ABSENT', root, local };
    requireState(local.context.authorityStatus === 'UNASSIGNED', 'DATA_INVALID', 'Missing ROOT for assigned LOCAL');
    if (!local.transition) return { stage: 'UNASSIGNED', root, local };
    requireState(local.transition.acceptedLocalRevision !== null &&
      local.revision === nextRevision(local.transition.acceptedLocalRevision), 'DATA_INVALID', 'Invalid bootstrap revision');
    return { stage: 'LOCAL_PREPARED', root, local, binding: local.transition };
  }

  requireState(local, 'DATA_INVALID', 'Missing LOCAL for ROOT');
  await checkRootReferences(db, root);
  if (full) await checkStoredRecords(db);
  const transition = root.transition;
  if (!transition) {
    requireState(!local.transition && same(local.context, authorityOf(root)), 'DATA_INVALID', 'ROOT and LOCAL disagree');
    if (!local.lastCompletedTransitionId) return { stage: 'CONSISTENT', root, local };
    const [mainRecord, finalRecord] = await Promise.all(['MAIN_COMMITTED', 'FINAL'].map((phase) =>
      db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
        .equals([local.lastCompletedTransitionId!, phase]).first()));
    requireState(mainRecord && finalRecord, 'DATA_INVALID', 'Missing completed transition evidence');
    const main = parseRecord('auditEvents', mainRecord);
    const final = parseRecord('auditEvents', finalRecord);
    checkReceipt(main);
    checkReceipt(final);
    requireState(main.receipt?.kind === 'TRANSITION' && final.receipt?.kind === 'TRANSITION' &&
      final.receipt.mainEventId === main.id && final.receipt.commandId === main.receipt.commandId &&
      final.receipt.commandKey === main.receipt.commandKey && final.receipt.commandHash === main.receipt.commandHash &&
      final.receipt.requestGenerationId === main.receipt.requestGenerationId &&
      final.receipt.requestInstallationId === main.receipt.requestInstallationId &&
      final.dataGenerationId === root.dataGenerationId && final.installationId === root.installationId &&
      final.authorityEpoch === root.authorityEpoch && final.databaseId === root.databaseId &&
      final.technicalRevision > main.technicalRevision && final.technicalRevision <= root.technicalRevision,
      'DATA_INVALID', 'Inconsistent completed transition receipts');
    return { stage: 'FINAL', root, local };
  }

  const binding = transition.binding;
  if (transition.phase === 'PREPARED') {
    requireState(same(local.context, binding.from) && (!local.transition || same(local.transition, binding)),
      'DATA_INVALID', 'Inconsistent prepared binding');
    return { stage: local.transition ? 'LOCAL_PREPARED' : 'ROOT_PREPARED', root, local, binding };
  }
  const main = await transitionReceipt(db, binding, 'MAIN_COMMITTED');
  requireState(main && main.technicalRevision === root.technicalRevision && main.authorityEpoch === root.authorityEpoch &&
    main.databaseId === root.databaseId, 'DATA_INVALID', 'Missing or inconsistent MAIN_COMMITTED receipt');
  if (local.transition) {
    requireState(same(local.transition, binding), 'DATA_INVALID', 'Wrong pending LOCAL binding');
    return { stage: 'MAIN_COMMITTED', root, local, binding };
  }
  requireState(same(local.context, binding.to) && local.lastCompletedTransitionId === binding.transitionId,
    'DATA_INVALID', 'Wrong completed LOCAL binding');
  return { stage: 'LOCAL_COMMITTED', root, local, binding };
}

export function inspect(db: Stores) {
  return locked(db, false, async () => {
    const local = await readLocal(db);
    return db.main.transaction('r', db.main.tables, () => snapshot(db, local, true));
  });
}

function unassigned(installationId: Uuid, environment: Context['environment']): Installation {
  return {
    recordVersion: 1, revision: 1,
    context: {
      authorityStatus: 'UNASSIGNED', authorityEpoch: 0, installationId, environment,
      databaseId: null, dataGenerationId: null, transferId: null, recoveryAuthorityBinding: null,
    },
    transition: null, lastCompletedTransitionId: null,
    retiredTransferId: null, retiredBackupId: null, retiredChecksum: null,
  };
}

async function replaceLocal(db: Stores, before: Installation | undefined, after: Installation) {
  await db.local.transaction('rw', db.local.installation, async () => {
    requireState(same(await readLocal(db), before), 'REVISION_CONFLICT', 'LOCAL compare-and-swap');
    await db.local.installation.put(contractSchemas.InstallationAuthorityRecordV1.parse(after), localKey);
  });
}

export function reserveInstallation(db: Stores, installationId: Uuid) {
  return locked(db, true, () => writeTransaction(async () => {
    const current = await readLocal(db);
    const state = await db.main.transaction('r', db.main.tables, () => snapshot(db, current));
    requireState(state.stage === 'ABSENT', 'AUTHORITY_DENIED', 'Installation is already assigned');
    const record = unassigned(installationId, db.environment);
    await replaceLocal(db, undefined, record);
    return record;
  }));
}

export function cancelBootstrap(db: Stores, binding: Binding, expectedLocalRevision: number) {
  return locked(db, true, () => writeTransaction(async () => {
    const local = await readLocal(db);
    const state = await db.main.transaction('r', db.main.tables, () => snapshot(db, local));
    requireState(!state.root && local && local.revision === expectedLocalRevision &&
      state.stage === 'LOCAL_PREPARED' && same(binding, state.binding),
      'AUTHORITY_DENIED', 'Bootstrap cancellation requires the same pre-main binding');
    await replaceLocal(db, local, { ...local, revision: nextRevision(local.revision), transition: null });
  }));
}

function checkBinding(binding: Binding, state: Snapshot, existing: boolean) {
  requireState(state.local && same(binding.from, state.root ? authorityOf(state.root) : state.local.context) &&
    binding.from.installationId === binding.to.installationId && binding.from.environment === binding.to.environment &&
    (existing ? binding.acceptedLocalRevision === null : binding.acceptedLocalRevision === state.local.revision) &&
    binding.to.authorityStatus !== 'UNASSIGNED', 'AUTHORITY_DENIED', 'Invalid transition context');

  const source = binding.sourceBackupId !== null && binding.frozenChecksum !== null;
  const from = binding.from.authorityStatus;
  const to = binding.to.authorityStatus;
  const pairs = {
    INITIALIZE: !existing && from === 'UNASSIGNED' && to === 'ACTIVE' && !source,
    RESTORE: from !== 'RETIRED' && from !== 'TRANSFER_PENDING' && to === 'RECOVERY_PENDING' && source,
    EMERGENCY: from !== 'TRANSFER_PENDING' && to === 'RECOVERY_PENDING' && source,
    TRANSFER_LOCK: from === 'ACTIVE' && to === 'TRANSFER_PENDING' && !source,
    RETIRE: from === 'TRANSFER_PENDING' && to === 'RETIRED' && source,
    TRANSFER_CANCEL: from === 'TRANSFER_PENDING' && to === 'ACTIVE',
    ACTIVATE: from === 'RECOVERY_PENDING' && to === 'ACTIVE' && source &&
      binding.from.recoveryAuthorityBinding?.reason !== 'EMERGENCY',
  };
  requireState(pairs[binding.kind] && ((binding.sourceBackupId === null) === (binding.frozenChecksum === null)),
    'AUTHORITY_DENIED', 'Transition is not allowed');
  if (state.root && (binding.kind === 'RESTORE' || binding.kind === 'EMERGENCY')) {
    const protectedBranch = binding.protectedBranch;
    requireState(protectedBranch && protectedBranch.databaseId === state.root.databaseId &&
      protectedBranch.sourceInstallationId === state.root.installationId &&
      protectedBranch.dataGenerationId === state.root.dataGenerationId && protectedBranch.environment === state.root.environment &&
      protectedBranch.schemaVersion === state.root.schemaVersion && protectedBranch.businessRevision === state.root.businessRevision &&
      protectedBranch.recoveryRevision === state.root.recoveryRevision,
    'AUTHORITY_DENIED', 'Previous branch protection is missing or stale');
  }
  const newGeneration = binding.kind === 'INITIALIZE' || binding.kind === 'RESTORE' || binding.kind === 'EMERGENCY';
  requireState(newGeneration ? (binding.to.dataGenerationId !== binding.from.dataGenerationId &&
    binding.to.authorityEpoch > binding.from.authorityEpoch) :
    (binding.to.databaseId === binding.from.databaseId && binding.to.dataGenerationId === binding.from.dataGenerationId &&
      binding.to.authorityEpoch >= binding.from.authorityEpoch), 'AUTHORITY_DENIED', 'Incorrect generation or epoch');
}

// Stage adapters belong to the owning domain service. DEV-02 registers no application adapters.
export interface TransitionAdapter {
  main: (current: Root | undefined, binding: Binding) => { root: Root; event: AuditEvent;
    openingRows?: readonly { table: Exclude<TableName, 'metadata'>; record: unknown }[];
    replacement?: { [N in Exclude<TableName, 'metadata'>]: readonly unknown[] };
    transfer?: ReturnType<typeof contractSchemas.deviceTransfers.parse> };
  // File and quota checks run outside IndexedDB, while still holding the MAIN/LOCAL Web Lock.
  preflight?: (state: Snapshot) => Promise<void>;
  final: (next: Root, main: AuditEvent) => AuditEvent;
  finalizeTransferId?: Uuid;
}

function checkStageEvent(event: AuditEvent, root: Root, binding: Binding, main?: AuditEvent) {
  checkReceipt(event);
  const receipt = event.receipt;
  const stage = main ? 'FINAL' : 'MAIN_COMMITTED';
  requireState(receipt?.kind === 'TRANSITION' && receipt.transitionStage === stage &&
    event.payload.action === actions[binding.kind][main ? 1 : 0] &&
    receipt.mainEventId === (main?.id ?? null) && receipt.transitionId === binding.transitionId &&
    receipt.commandId === binding.commandId && receipt.commandKey === binding.commandKey &&
    receipt.commandHash === binding.commandHash && receipt.requestInstallationId === binding.from.installationId &&
    receipt.requestGenerationId === binding.from.dataGenerationId && event.dataGenerationId === root.dataGenerationId &&
    event.databaseId === root.databaseId && event.authorityEpoch === root.authorityEpoch &&
    event.technicalRevision === root.technicalRevision && event.businessRevision === root.businessRevision &&
    receipt.recoveryRevision === root.recoveryRevision,
    'VALIDATION_FAILED', 'Stage event does not match the commit');
  if (event.payload.action === 'RESTORE_COMPLETED' || event.payload.action === 'EMERGENCY_TAKEOVER') {
    requireState(event.payload.sourceBackupId === binding.sourceBackupId && event.payload.checksum === binding.frozenChecksum &&
      event.payload.newGenerationId === binding.to.dataGenerationId,
    'VALIDATION_FAILED', 'Stage artifact differs from binding');
  }
  if (event.payload.action === 'RESTORE_COMPLETED') {
    requireState(event.payload.restoreId === binding.transitionId && event.payload.previousGenerationId === binding.from.dataGenerationId &&
      event.payload.previousBranchBackupId === (binding.protectedBranch?.backupId ?? null),
    'VALIDATION_FAILED', 'Restore provenance differs from binding');
  }
}

export async function advanceTransition(db: Stores, source: Binding, envelope: unknown, expectedRoot: RootToken | null,
  expectedLocalRevision: number, adapter: TransitionAdapter, now = Date.now()) {
  const binding = contractSchemas.TransitionBinding.parse(source);
  const request = contractSchemas.CommandEnvelopeV1.safeParse(envelope);
  requireState(request.success, 'VALIDATION_FAILED', 'Invalid transition command');
  const command = request.data;
  const authority = command.authority;
  requireState(binding.commandHash === command.commandHash && binding.commandHash === await commandHash(command) &&
    binding.commandId === command.commandId && binding.commandKey === command.idempotencyKey &&
    command.payload.type === commandTypes[binding.kind] && authority.installationId === binding.from.installationId &&
    authority.environment === binding.from.environment && authority.databaseId === binding.from.databaseId &&
    authority.dataGenerationId === binding.from.dataGenerationId && authority.authorityEpoch === binding.from.authorityEpoch &&
    ('expectedLocalRevision' in command ? command.expectedLocalRevision === binding.acceptedLocalRevision :
      binding.acceptedLocalRevision === null), 'AUTHORITY_DENIED', 'Command does not match transition binding');
  if (command.payload.type === 'RESTORE' || command.payload.type === 'EMERGENCY_TAKEOVER') {
    requireState(command.payload.backupId === binding.sourceBackupId && command.payload.checksum === binding.frozenChecksum,
      'AUTHORITY_DENIED', 'The artifact differs from the accepted transition');
  }
  return locked(db, true, () => writeTransaction(async (): Promise<Stage> => {
    const local = await readLocal(db);
    requireState(local, 'DATA_INVALID', 'Missing LOCAL');
    if (adapter.preflight) {
      const current = await db.main.transaction('r', db.main.tables, () => snapshot(db, local));
      await adapter.preflight(current);
    }
    const state = await db.main.transaction('rw', db.main.tables, async () => {
      const current = await snapshot(db, local);
      if (current.stage === 'FINAL' && local.lastCompletedTransitionId === binding.transitionId) {
        const [main, final] = await Promise.all([
          transitionReceipt(db, binding, 'MAIN_COMMITTED'), transitionReceipt(db, binding, 'FINAL'),
        ]);
        requireState(main && final, 'DATA_INVALID', 'Missing transition replay evidence');
        return current;
      }
      requireState(local.revision === expectedLocalRevision, 'REVISION_CONFLICT', 'Stale LOCAL revision');
      if (current.root) requireRootCas(current.root, expectedRoot);
      else requireState(expectedRoot === null, 'REVISION_CONFLICT', 'Expected ROOT is missing');

      if (current.binding) {
        requireState(same(current.binding, binding), 'IDEMPOTENCY_CONFLICT', 'Another transition is pending');
      } else {
        checkBinding(binding, current, Boolean(current.root));
        const scope = scopeFor(binding.from.installationId, binding.from.dataGenerationId);
        const prior = await db.main.getStore('auditEvents').where('[requestScope+requestKey]')
          .equals([scope, binding.commandKey]).first();
        await assertUnusedCommandId(db, scope, binding.commandId);
        requireState(!prior && !await transitionReceipt(db, binding, 'MAIN_COMMITTED'),
          'IDEMPOTENCY_CONFLICT', 'Transition request already recorded');
        if (current.root) {
          requireState('fencingToken' in authority && authority.fencingToken === current.root.writerFencingToken &&
            command.revisions.expectedBusinessRevision === current.root.businessRevision,
          'REVISION_CONFLICT', 'Stale initial transition command');
          requireState(!current.root.activeOperationIntentId && !current.root.pendingMigrationId && !current.root.appProcess,
            'AUTHORITY_DENIED', 'Unfinished operation prevents authority transition');
          const next = advance(current.root, 'R', now);
          await db.main.getStore('metadata').put(parseRecord('metadata', {
            ...next,
            lease: null,
            writerFencingToken: nextRevision(next.writerFencingToken),
            transition: { phase: 'PREPARED', binding },
          }));
          return { ...current, stage: 'ROOT_PREPARED' as const, local: undefined };
        }
      }

      if (current.stage === 'LOCAL_PREPARED') {
        const { root, event, openingRows, replacement, transfer } = adapter.main(current.root, binding);
        const installed = parseRecord('metadata', { ...root, lease: null, transition: { phase: 'MAIN_COMMITTED', binding } });
        const sameGeneration = current.root?.dataGenerationId === installed.dataGenerationId;
        requireState(same(authorityOf(installed), binding.to) &&
          ((binding.kind !== 'RESTORE' && binding.kind !== 'EMERGENCY') ||
            (installed.safetyGates.cashCheckRequired && installed.safetyGates.chipInventoryRequired)) &&
          (binding.kind !== 'INITIALIZE' || (installed.businessRevision === 1 && installed.recoveryRevision === 1 &&
            installed.technicalRevision === 1 && !installed.safetyGates.cashCheckRequired && !installed.safetyGates.chipInventoryRequired &&
            !installed.safetyGates.locks.length)) &&
          (current.root && sameGeneration ?
            (installed.technicalRevision === nextRevision(current.root.technicalRevision) &&
              installed.recoveryRevision === nextRevision(current.root.recoveryRevision) &&
              installed.businessRevision >= current.root.businessRevision &&
              installed.businessRevision - current.root.businessRevision <= 1 &&
              installed.writerFencingToken === current.root.writerFencingToken) : installed.writerFencingToken === 0),
        'VALIDATION_FAILED', 'Invalid MAIN committed revision or authority');
        const audit = parseRecord('auditEvents', event);
        checkStageEvent(audit, installed, binding);
        if (openingRows) {
          requireState(binding.kind === 'INITIALIZE' && !current.root, 'AUTHORITY_DENIED', 'Opening records require empty MAIN');
          for (const { table, record } of openingRows) await db.main.getStore(table).add(parseRecord(table, record));
        }
        if (replacement) {
          requireState(binding.kind === 'RESTORE' || binding.kind === 'EMERGENCY',
            'AUTHORITY_DENIED', 'Only import may replace logical tables');
          for (const table of tableNames) {
            if (table === 'metadata') continue;
            const store = db.main.getStore(table);
            await store.clear();
            await store.bulkAdd(replacement[table].map((row) => parseRecord(table, row)));
          }
        }
        if (transfer) await db.main.getStore('deviceTransfers').put(parseRecord('deviceTransfers', transfer));
        await db.main.getStore('metadata').put(installed);
        await db.main.getStore('auditEvents').add(audit);
        await checkRootReferences(db, installed);
        return { ...current, stage: 'MAIN_COMMITTED' as const, local: undefined };
      }

      if (current.stage === 'LOCAL_COMMITTED') {
        const root = current.root!;
        const main = await transitionReceipt(db, binding, 'MAIN_COMMITTED');
        requireState(main && main.technicalRevision === root.technicalRevision, 'DATA_INVALID', 'Wrong MAIN event');
        const next = { ...advance(root, 'R', now), transition: null };
        const final = parseRecord('auditEvents', adapter.final(next, main));
        checkStageEvent(final, next, binding, main);
        if (adapter.finalizeTransferId) {
          requireState(binding.kind === 'ACTIVATE' || binding.kind === 'TRANSFER_CANCEL', 'AUTHORITY_DENIED', 'Unexpected transfer finalization');
          const store = db.main.getStore('deviceTransfers');
          const transfer = await store.get(adapter.finalizeTransferId);
          requireState(transfer && transfer.status === (binding.kind === 'ACTIVATE' ? 'ACTIVATED' : 'CANCELLED'),
            'DATA_INVALID', 'Transfer finalization evidence is missing');
          await store.put({ ...transfer, completedAt: final.occurredAt, updatedAt: final.occurredAt });
        }
        await db.main.getStore('metadata').put(next);
        await db.main.getStore('auditEvents').add(final);
        return { ...current, stage: 'FINAL' as const };
      }
      return current;
    });

    if (state.local && (state.stage === 'UNASSIGNED' || state.stage === 'ROOT_PREPARED')) {
      await replaceLocal(db, local, { ...local, revision: nextRevision(local.revision), transition: binding });
      return 'LOCAL_PREPARED';
    }
    if (state.local && state.stage === 'MAIN_COMMITTED') {
      const retired = binding.to.authorityStatus === 'RETIRED';
      await replaceLocal(db, local, {
        ...local, revision: nextRevision(local.revision), context: binding.to, transition: null,
        lastCompletedTransitionId: binding.transitionId,
        retiredTransferId: retired ? binding.to.transferId : local.retiredTransferId,
        retiredBackupId: retired ? binding.sourceBackupId : local.retiredBackupId,
        retiredChecksum: retired ? binding.frozenChecksum : local.retiredChecksum,
      });
      return 'LOCAL_COMMITTED';
    }
    return state.stage;
  }));
}
