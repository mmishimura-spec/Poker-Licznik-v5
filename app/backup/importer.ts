import { auditTypeByAction, contractSchemas, recordSchemas } from '../contracts';
import type { AuditEvent, CommandEnvelope, TableRecord, Uuid } from '../contracts';
import { estimateSpace } from '../game/bootstrap';
import { recoveryReserveBytes } from '../storage/internal/capacity-budget';
import { advance, revisions } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Binding, Root, Stores } from '../storage/internal/schema';
import { authorityOf, checkReceipt, nextRevision, same, scopeFor, transitionReceipt } from '../storage/internal/state';
import { advanceTransition, inspect } from '../storage/internal/transition';
import { commandHash } from '../storage/internal/writer';
import { readBackup } from './format';
import type { BackupType } from './format';

type Verified = Awaited<ReturnType<typeof readBackup>>;
type Transfer = TableRecord<'deviceTransfers'>;
type StagePayload = Extract<AuditEvent['payload'], { transitionId: Uuid }>;

export interface ImportOptions {
  owner?: Uuid;
  expected: RootToken | null;
  localRevision: number;
  file?: File;
  type: BackupType;
  protection?: FileSystemFileHandle;
}

export function stageAudit(root: Root, binding: Binding, payload: StagePayload, now: number, main?: AuditEvent) {
  const id = contractSchemas.U.parse(crypto.randomUUID());
  return recordSchemas.auditEvents.parse({
    id, eventKey: id, eventSchemaVersion: 1, businessRevision: root.businessRevision, technicalRevision: root.technicalRevision, authorityEpoch: root.authorityEpoch,
    databaseId: root.databaseId, installationId: root.installationId, dataGenerationId: root.dataGenerationId,
    correlationId: binding.commandId, sessionId: null, playerId: null, operationIntentId: null,
    occurredAt: new Date(now).toISOString(), sequenceInCommit: 0, payload, eventType: auditTypeByAction[payload.action],
    transitionIndexId: binding.transitionId, transitionIndexStage: payload.transitionStage,
    ...(!main && { requestScope: scopeFor(binding.from.installationId, binding.from.dataGenerationId), requestKey: binding.commandKey }),
    receipt: { kind: 'TRANSITION', ...revisions(root), commandId: binding.commandId, commandKey: binding.commandKey,
      commandHash: binding.commandHash, transitionId: binding.transitionId, transitionStage: payload.transitionStage,
      requestInstallationId: binding.from.installationId, requestGenerationId: binding.from.dataGenerationId,
      committedGenerationId: root.dataGenerationId, committedAt: new Date(now).toISOString(), mainEventId: main?.id ?? null },
  });
}

export async function liveProtection(db: Stores, root: Root, file: FileSystemFileHandle, type: 'LOCAL' | 'EXTERNAL' = 'LOCAL') {
  const copy = await readBackup(await file.getFile(), db.environment, type);
  const { databaseId, sourceInstallationId, dataGenerationId, schemaVersion, businessRevision, recoveryRevision,
    backupId, environment } = copy.snapshot;
  const technical = copy.snapshot.data.metadata[0]!.technicalRevision;
  requireState(databaseId === root.databaseId && sourceInstallationId === root.installationId &&
    dataGenerationId === root.dataGenerationId && schemaVersion === root.schemaVersion && businessRevision === root.businessRevision &&
    recoveryRevision === root.recoveryRevision, 'AUTHORITY_DENIED', 'Old branch protection is stale');
  const row = await db.main.getStore('backupHistory').get(backupId);
  const marker = await db.main.getStore('auditEvents').filter((event) => event.payload.action === 'BACKUP_VERIFIED' &&
    event.payload.backupId === backupId && event.payload.checksum === copy.checksum && event.databaseId === databaseId &&
    event.dataGenerationId === dataGenerationId && event.installationId === sourceInstallationId &&
    event.technicalRevision > technical && event.technicalRevision <= root.technicalRevision &&
    event.receipt?.kind === 'STANDARD' && event.receipt.outcome.kind === 'COMMITTED').first();
  requireState(row?.status === 'VERIFIED' && row.verifiedAt && row.backupType === type && row.checksum === copy.checksum &&
    row.businessRevision === businessRevision && row.recoveryRevision === recoveryRevision && row.technicalRevision === technical &&
    row.databaseId === databaseId && row.sourceInstallationId === sourceInstallationId && row.dataGenerationId === dataGenerationId &&
    row.environment === environment && row.schemaVersion === schemaVersion && row.fileSize === copy.bytes.byteLength && marker,
  'AUTHORITY_DENIED', 'Old branch protection lacks verified readback');
  checkReceipt(marker);
  return { backupId, checksum: copy.checksum, databaseId, sourceInstallationId, dataGenerationId,
    schemaVersion, businessRevision, recoveryRevision, environment };
}

function obligations(data: Verified['snapshot']['data']) {
  const keys = new Map(data.accounts.map((account) => [account.id, account.accountKey]));
  const balances = new Map<string, bigint>();
  for (const entry of data.ledgerEntries) {
    const key = keys.get(entry.accountId);
    if (key) balances.set(key, (balances.get(key) ?? 0n) + BigInt(entry.signedAmountCents));
  }
  return [...balances].filter(([, amount]) => amount !== 0n).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, amount]) => [key, String(amount)]);
}

function checkSource(command: CommandEnvelope, copy: Verified) {
  const { payload } = command;
  const { snapshot, checksum } = copy;
  requireState((payload.type === 'RESTORE' || payload.type === 'EMERGENCY_TAKEOVER') &&
    payload.backupId === snapshot.backupId && payload.checksum === checksum, 'VALIDATION_FAILED', 'Import source differs from command');
  if (payload.type === 'EMERGENCY_TAKEOVER') {
    requireState(snapshot.backupType === 'EXTERNAL', 'VALIDATION_FAILED', 'Emergency takeover requires EXTERNAL');
    return;
  }
  if (payload.mode === 'STANDARD') {
    requireState(snapshot.backupType !== 'TRANSFER', 'VALIDATION_FAILED', 'Standard restore requires an operational copy');
    return;
  }
  const transfer = snapshot.data.deviceTransfers.find((row) => row.id === payload.transferId);
  requireState(snapshot.backupType === 'TRANSFER' && transfer?.status === 'PREPARING' && transfer.transferType === 'PLANNED' &&
    snapshot.data.metadata[0]?.transferId === transfer.id && transfer.databaseId === snapshot.databaseId &&
    transfer.sourceInstallationId === snapshot.sourceInstallationId && transfer.sourceDataGenerationId === snapshot.dataGenerationId &&
    transfer.targetInstallationId === null && transfer.backupId === null && transfer.checksum === null,
  'TRANSFER_TARGET_MISMATCH', 'Transfer file does not match the frozen source');
  return transfer;
}

export async function importSnapshot(db: Stores, input: unknown, options: ImportOptions, build: Root['activeBuild']) {
  const command = contractSchemas.CommandEnvelopeV1.parse(input);
  const { payload } = command;
  requireState((payload.type === 'RESTORE' || payload.type === 'EMERGENCY_TAKEOVER') &&
    await commandHash(command) === command.commandHash, 'VALIDATION_FAILED', 'Invalid import command');
  requireState(build.environment === db.environment, 'AUTHORITY_DENIED', 'Wrong build environment');
  contractSchemas.BuildIdentity.parse(build);
  const state = await inspect(db);
  const { root, local } = state;
  requireState(local, 'AUTHORITY_DENIED', 'Install target must be reserved');
  const existing = state.binding;
  if (!existing && state.stage === 'FINAL' && local.lastCompletedTransitionId === command.commandId) {
    const final = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
      .equals([command.commandId, 'FINAL']).first();
    requireState(final?.receipt?.kind === 'TRANSITION' && final.receipt.commandHash === command.commandHash &&
      final.receipt.commandKey === command.idempotencyKey && final.receipt.requestInstallationId === command.authority.installationId &&
      final.receipt.requestGenerationId === command.authority.dataGenerationId && final.receipt.commandId === command.commandId,
    'IDEMPOTENCY_CONFLICT', 'Previous import has a different identity');
    checkReceipt(final);
    return 'FINAL';
  }
  if (existing && (state.stage === 'MAIN_COMMITTED' || state.stage === 'LOCAL_COMMITTED')) {
    return advanceTransition(db, existing, command, options.expected, options.localRevision, {
      main: () => { throw new Error('Already committed import cannot replace MAIN again'); },
      final: (next, main) => {
        requireState(main.payload.action === 'RESTORE_COMPLETED' || main.payload.action === 'EMERGENCY_TAKEOVER',
          'DATA_INVALID', 'MAIN receipt does not identify a committed import');
        const now = Date.now();
        return stageAudit(next, existing, { ...main.payload, transitionStage: 'FINAL' }, now, main);
      },
    });
  }
  requireState(options.file, 'VALIDATION_FAILED', 'Uncommitted import requires the actual backup file');
  const copy = await readBackup(options.file, db.environment, options.type);
  const frozen = checkSource(command, copy);
  requireState(build.minSchemaVersion <= copy.snapshot.schemaVersion && build.maxSchemaVersion >= copy.snapshot.schemaVersion,
    'UNKNOWN_CONTRACT_VERSION', 'Build cannot open the imported schema');
  requireState(!frozen || copy.snapshot.sourceInstallationId !== local.context.installationId,
    'TRANSFER_TARGET_MISMATCH', 'Transfer source and target must differ');
  const emergency = payload.type === 'EMERGENCY_TAKEOVER';
  const now = Date.now(), stamp = new Date(now).toISOString();
  const from = existing?.from ?? (root ? authorityOf(root) : local.context);
  const generation = existing?.to.dataGenerationId ?? contractSchemas.U.parse(crypto.randomUUID());
  const transferId = frozen?.id ?? (emergency ? command.commandId : null);
  const provenance = { backupId: copy.snapshot.backupId, checksum: copy.checksum, newGenerationId: generation };
  const binding: Binding = existing ?? contractSchemas.TransitionBinding.parse({
    transitionId: command.commandId, kind: emergency ? 'EMERGENCY' : 'RESTORE', commandId: command.commandId,
    commandKey: command.idempotencyKey, commandHash: command.commandHash, from,
    to: { ...from, dataGenerationId: generation, databaseId: copy.snapshot.databaseId, authorityStatus: 'RECOVERY_PENDING',
      authorityEpoch: nextRevision(Math.max(from.authorityEpoch, copy.snapshot.data.metadata[0]!.authorityEpoch)), transferId,
      recoveryAuthorityBinding: emergency ? { ...provenance, reason: 'EMERGENCY', transferId } :
        frozen ? { ...provenance, reason: 'PLANNED_TRANSFER', transferId } :
          { ...provenance, reason: 'RESTORE', restoreId: command.commandId } },
    sourceBackupId: copy.snapshot.backupId, frozenChecksum: copy.checksum, createdAt: stamp,
    acceptedLocalRevision: root ? null : options.localRevision,
    protectedBranch: root && options.protection ? await liveProtection(db, root, options.protection) : null,
  });
  const image = copy.snapshot.data;
  const projected = image.metadata[0]!;
  let unresolvedObligations = false;
  if (binding.protectedBranch && options.protection) {
    const previous = await readBackup(await options.protection.getFile(), db.environment, 'LOCAL');
    requireState(previous.checksum === binding.protectedBranch.checksum, 'AUTHORITY_DENIED', 'Previous branch changed');
    unresolvedObligations = !same(obligations(image), obligations(previous.snapshot.data));
  }
  const installed = advance(recordSchemas.metadata.parse({
    ...projected, ...binding.to,
    lastRestoreId: emergency ? null : binding.transitionId, lastWrite: null, lease: null, writerFencingToken: 0,
    safetyGates: { ...projected.safetyGates, cashCheckRequired: true, chipInventoryRequired: true,
      locks: unresolvedObligations ? [{ lock: 'RECOVERY_REQUIRED', reason: 'Zobowiązania różnią się od zabezpieczonej gałęzi', activatedAt: stamp }]
        : projected.safetyGates.locks },
    activeBuild: build, appVersion: build.version, activatedAt: null, lastTransferAt: transferId ? stamp : projected.lastTransferAt,
  }), 'R', now);
  const transfer: Transfer | undefined = transferId ? recordSchemas.deviceTransfers.parse({
    id: transferId, databaseId: installed.databaseId, sourceInstallationId: copy.snapshot.sourceInstallationId,
    sourceEpoch: frozen?.sourceEpoch ?? projected.authorityEpoch, targetEpoch: installed.authorityEpoch,
    sourceBusinessRevision: copy.snapshot.businessRevision, sourceDataGenerationId: copy.snapshot.dataGenerationId,
    sourceRecoveryRevision: copy.snapshot.recoveryRevision, backupId: copy.snapshot.backupId, checksum: copy.checksum,
    targetInstallationId: installed.installationId, transferType: emergency ? 'EMERGENCY' : 'PLANNED',
    status: 'RECOVERY_PENDING', cashReconciliationId: null, chipInventoryId: null, createdAt: frozen?.createdAt ?? stamp,
    updatedAt: stamp, sourceRetiredAt: null, activatedAt: null, completedAt: null, reason: payload.reason,
  }) : undefined;
  const stage = (next: Root, main?: AuditEvent) => {
    const base = { transitionId: binding.transitionId, transitionStage: main ? 'FINAL' as const : 'MAIN_COMMITTED' as const,
      checksum: copy.checksum, newGenerationId: generation, sourceBackupId: copy.snapshot.backupId };
    const restore = { ...base, action: 'RESTORE_COMPLETED' as const, restoreId: binding.transitionId,
      previousBranchBackupId: binding.protectedBranch?.backupId ?? null, previousGenerationId: binding.from.dataGenerationId };
    return stageAudit(next, binding, payload.type === 'EMERGENCY_TAKEOVER' ?
      { ...base, action: 'EMERGENCY_TAKEOVER', transferId: transfer!.id, targetEpoch: installed.authorityEpoch,
        reason: payload.reason, noOtherActiveTargetConfirmed: true, sourceUnavailableConfirmed: true } :
      payload.mode === 'TRANSFER' ? { ...restore, mode: 'TRANSFER', transferId: payload.transferId,
        sourceInstallationId: copy.snapshot.sourceInstallationId, sourceRetiredConfirmed: true } :
        { ...restore, mode: 'STANDARD' }, now, main);
  };
  return advanceTransition(db, binding, command, options.expected, options.localRevision, {
    preflight: async (current) => {
      if (current.stage === 'MAIN_COMMITTED' || current.stage === 'LOCAL_COMMITTED' || current.binding &&
        await transitionReceipt(db, binding, 'MAIN_COMMITTED')) return;
      if (!current.binding && transferId) {
        requireState(!await db.main.getStore('deviceTransfers').get(transferId),
          'IDEMPOTENCY_CONFLICT', 'Transfer has already been accepted in this branch');
      }
      if (current.root && !current.binding) {
        requireState(current.root.authorityStatus === 'ACTIVE' && options.owner && current.root.lease?.ownerId === options.owner &&
          Date.parse(current.root.lease.expiresAt) > Date.now(), 'AUTHORITY_DENIED', 'Import requires live authority');
      }
      if (current.root) {
        // PREPARE advances R once. Its immutable binding and CAS distinguish it from a business change.
        const preRoot = current.binding ? { ...current.root, recoveryRevision: current.root.recoveryRevision - 1 } : current.root;
        requireState(options.protection && same(await liveProtection(db, preRoot, options.protection), binding.protectedBranch),
          'AUTHORITY_DENIED', 'Previous branch protection is absent');
      }
      const space = await estimateSpace().catch(() => null);
      requireState(space !== null && space >= copy.bytes.byteLength * 3 + recoveryReserveBytes,
        'STORAGE_QUOTA_EXCEEDED', 'Import cannot reserve staging and recovery space');
      requireState(current.binding || !current.root || current.root.lease && Date.parse(current.root.lease.expiresAt) > Date.now(),
        'AUTHORITY_DENIED', 'Import preflight outlived its authority');
    },
    main: () => ({ root: installed, event: stage(installed),
      replacement: { ...image, settings: image.settings.map((row) => ({ ...row, lastWrite: null })),
        gameDrafts: image.gameDrafts.map((row) => ({ ...row, lastWrite: null })) },
      ...(transfer && { transfer }) }),
    final: stage,
  }, now);
}
