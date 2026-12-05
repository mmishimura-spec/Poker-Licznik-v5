import Dexie from 'dexie';
import { auditTypeByAction, contractSchemas, recordSchemas } from '../contracts';
import type { AuditEvent, CommandEnvelope, TableRecord, Uuid } from '../contracts';
import { estimateSpace } from '../game/bootstrap';
import { backupRequiredBytes } from '../storage/internal/capacity-budget';
import { advance, locked, requireRootCas, revisions, writeTransaction } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Binding, Root, Stores } from '../storage/internal/schema';
import { authorityOf, checkReceipt, nextRevision, readLocal, readRoot, same, scopeFor } from '../storage/internal/state';
import { advanceTransition, inspect } from '../storage/internal/transition';
import { commandHash } from '../storage/internal/writer';
import { requireCurrentControls } from './activation';
import type { TransitionOptions } from './activation';
import { stageId } from './automatic';
import { captureSnapshot, existing, sameBytes, writeFile } from './coordinator';
import { encodeBackup, readBackup } from './format';
import { liveProtection, stageAudit } from './importer';

export type TransferProof = { local: FileSystemFileHandle; external: FileSystemFileHandle; cashId: Uuid; inventoryId: Uuid };
type Transfer = TableRecord<'deviceTransfers'>;
type SourceCommand = Extract<CommandEnvelope['payload'], { type: 'TRANSFER_BEGIN' | 'TRANSFER_RETIRE' | 'TRANSFER_CANCEL' }>;

async function directory(db: Stores) {
  requireState(typeof navigator.storage.getDirectory === 'function', 'AUTHORITY_DENIED', 'Technical file storage unavailable');
  return (await navigator.storage.getDirectory()).getDirectoryHandle(`poker-transfer-${db.environment}`, { create: true });
}

async function frozenArtifact(db: Stores, record: Transfer, source: Root, create: boolean) {
  const dir = await directory(db);
  const backupId = await stageId(record.id, 'FROZEN_TRANSFER');
  const name = `${backupId}.json`;
  let handle = await existing(dir, name);
  if (create && (!handle || !(await handle.getFile()).size)) {
    const snapshot = await captureSnapshot(db, source, backupId, 'TRANSFER');
    const data = await encodeBackup(snapshot, db.environment, 'TRANSFER');
    const space = await estimateSpace().catch(() => null);
    requireState(space !== null && space >= backupRequiredBytes(data.byteLength),
      'STORAGE_QUOTA_EXCEEDED', 'Frozen transfer cannot preserve recovery reserve');
    handle ??= await dir.getFileHandle(name, { create: true });
    await writeFile(handle, data);
    requireState(sameBytes(data, new Uint8Array(await (await handle.getFile()).arrayBuffer())),
      'BACKUP_CHECKSUM_MISMATCH', 'Frozen transfer readback differs');
  }
  requireState(handle, 'DATA_INVALID', 'Frozen transfer is missing');
  const copy = await readBackup(await handle.getFile(), db.environment, 'TRANSFER');
  const frozen = copy.snapshot.data.deviceTransfers.find((item) => item.id === record.id);
  requireState(frozen?.status === 'PREPARING' && frozen.backupId === null && frozen.checksum === null &&
    copy.snapshot.backupId === backupId && copy.snapshot.databaseId === record.databaseId &&
    copy.snapshot.sourceInstallationId === record.sourceInstallationId &&
    copy.snapshot.dataGenerationId === record.sourceDataGenerationId && copy.snapshot.data.metadata[0]!.transferId === record.id &&
    copy.snapshot.businessRevision === record.sourceBusinessRevision && copy.snapshot.recoveryRevision === record.sourceRecoveryRevision,
  'DATA_INVALID', 'Frozen transfer does not belong to this source');
  return copy;
}

function sourceEvent(root: Root, binding: Binding, command: SourceCommand, transfer: Transfer, now: number, main?: AuditEvent) {
  const base = { transitionId: binding.transitionId, transferId: transfer.id, transitionStage: main ? 'FINAL' as const : 'MAIN_COMMITTED' as const };
  const epochs = { sourceEpoch: transfer.sourceEpoch, targetEpoch: transfer.targetEpoch };
  return stageAudit(root, binding, command.type === 'TRANSFER_BEGIN' ? { ...base, ...epochs, action: 'TRANSFER_LOCKED' } :
    command.type === 'TRANSFER_CANCEL' ? { ...base, action: 'TRANSFER_CANCELLED', reason: command.reason } :
      { ...base, ...epochs, action: 'DEVICE_RETIRED', backupId: binding.sourceBackupId!, checksum: binding.frozenChecksum! }, now, main);
}

export async function transferSource(db: Stores, input: unknown, options: TransitionOptions, copies?: TransferProof) {
  const command = contractSchemas.CommandEnvelopeV1.parse(input);
  const { payload } = command;
  requireState((payload.type === 'TRANSFER_BEGIN' || payload.type === 'TRANSFER_RETIRE' || payload.type === 'TRANSFER_CANCEL') &&
    command.commandHash === await commandHash(command), 'VALIDATION_FAILED', 'Invalid source transfer command');
  const state = await inspect(db);
  const { root, local } = state;
  requireState(root && local, 'AUTHORITY_DENIED', 'Transfer requires ROOT and LOCAL');
  if (state.stage === 'FINAL' && local.lastCompletedTransitionId === command.commandId) {
    const event = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
      .equals([command.commandId, 'FINAL']).first();
    requireState(event?.receipt?.kind === 'TRANSITION' && event.receipt.commandHash === command.commandHash &&
      event.receipt.commandId === command.commandId && event.receipt.commandKey === command.idempotencyKey &&
      event.receipt.requestGenerationId === command.authority.dataGenerationId &&
      event.receipt.requestInstallationId === command.authority.installationId && command.authority.environment === db.environment,
    'IDEMPOTENCY_CONFLICT', 'Previous transfer has a different identity');
    checkReceipt(event);
    return 'FINAL';
  }
  const starting = payload.type === 'TRANSFER_BEGIN', retiring = payload.type === 'TRANSFER_RETIRE';
  const record = await db.main.getStore('deviceTransfers').get(payload.transferId);
  const now = Date.now(), stamp = new Date(now).toISOString();
  const existingBinding = state.binding;
  const from = existingBinding?.from ?? authorityOf(root);
  let artifact = { backupId: existingBinding?.sourceBackupId ?? null, checksum: existingBinding?.frozenChecksum ?? null };
  if (!existingBinding && !starting) {
    requireState(record?.status === 'PREPARING' && root.authorityStatus === 'TRANSFER_PENDING' && root.transferId === payload.transferId,
      'AUTHORITY_DENIED', 'Source is not in this transfer');
    if (retiring) {
      const frozen = await locked(db, true, async () => {
        const live = await readRoot(db), installation = await readLocal(db);
        requireRootCas(live, options.expected);
        requireState(!live.transition && installation && !installation.transition && same(installation.context, authorityOf(live)),
          'AUTHORITY_DENIED', 'Source transfer is not stable');
        return frozenArtifact(db, record, live, true);
      });
      artifact = { backupId: frozen.snapshot.backupId, checksum: frozen.checksum };
    }
  }
  const binding: Binding = existingBinding ?? contractSchemas.TransitionBinding.parse({
    transitionId: command.commandId, kind: starting ? 'TRANSFER_LOCK' : retiring ? 'RETIRE' : 'TRANSFER_CANCEL',
    commandId: command.commandId, commandKey: command.idempotencyKey, commandHash: command.commandHash,
    from, to: { ...from, authorityStatus: starting ? 'TRANSFER_PENDING' : retiring ? 'RETIRED' : 'ACTIVE',
      authorityEpoch: starting ? from.authorityEpoch : nextRevision(from.authorityEpoch),
      transferId: starting || retiring ? payload.transferId : null },
    sourceBackupId: artifact.backupId, frozenChecksum: artifact.checksum, acceptedLocalRevision: null, protectedBranch: null, createdAt: stamp,
  });
  const base = starting ? recordSchemas.deviceTransfers.parse({
    id: payload.transferId, databaseId: root.databaseId, sourceInstallationId: root.installationId, targetInstallationId: null,
    sourceEpoch: from.authorityEpoch, targetEpoch: nextRevision(from.authorityEpoch), sourceBusinessRevision: root.businessRevision,
    sourceDataGenerationId: root.dataGenerationId, sourceRecoveryRevision: root.recoveryRevision + 2,
    backupId: null, checksum: null, transferType: 'PLANNED', status: 'PREPARING', cashReconciliationId: null,
    chipInventoryId: null, createdAt: binding.createdAt, updatedAt: stamp, sourceRetiredAt: null, activatedAt: null,
    completedAt: null, reason: null,
  }) : record;
  requireState(base, 'DATA_INVALID', 'Transfer record missing');
  const nextRecord = starting ? base : recordSchemas.deviceTransfers.parse({ ...base,
    status: retiring ? 'RETIRED' : 'CANCELLED', backupId: binding.sourceBackupId, checksum: binding.frozenChecksum,
    sourceRetiredAt: retiring ? stamp : null, updatedAt: stamp, completedAt: null, reason: payload.type === 'TRANSFER_CANCEL' ? payload.reason : null,
  });
  return advanceTransition(db, binding, command, options.expected, options.localRevision, {
    preflight: async (current) => {
      const live = current.root;
      requireRootCas(live, options.expected);
      if (current.stage === 'MAIN_COMMITTED' || current.stage === 'LOCAL_COMMITTED') return;
      if (starting) {
        const candidate = current.binding ? { ...live, recoveryRevision: live.recoveryRevision - 1 } : live;
        requireState(copies && (!record || current.binding) && !live.safetyGates.locks.length &&
          !live.safetyGates.cashCheckRequired && !live.safetyGates.chipInventoryRequired &&
          (!live.activeGameId || (await db.main.getStore('games').get(live.activeGameId))?.status === 'COMPLETED') &&
          (!current.binding ? live.lease?.ownerId === options.owner && Date.parse(live.lease.expiresAt) > Date.now() : true),
        'AUTHORITY_DENIED', 'Transfer requires completed physical controls and current copies');
        await requireCurrentControls(db, candidate, copies.cashId, copies.inventoryId, 'TRANSFER');
        await liveProtection(db, candidate, copies.local);
        await liveProtection(db, candidate, copies.external, 'EXTERNAL');
        requireState(current.binding || live.lease && Date.parse(live.lease.expiresAt) > Date.now(),
          'AUTHORITY_DENIED', 'Source transfer preflight outlived its authority');
      } else if (retiring) {
        const frozen = await frozenArtifact(db, base, live, false);
        requireState(frozen.snapshot.backupId === binding.sourceBackupId && frozen.checksum === binding.frozenChecksum,
          'DATA_INVALID', 'Frozen transfer changed after PREPARE');
      }
    },
    main: (current) => {
      requireState(current, 'DATA_INVALID', 'Transfer lost ROOT');
      const next = advance(recordSchemas.metadata.parse({ ...current, ...binding.to, lastTransferAt: stamp }), 'R', now);
      const writing = starting ? { ...nextRecord, sourceRecoveryRevision: next.recoveryRevision + 1 } : nextRecord;
      return { root: next, event: sourceEvent(next, binding, payload, writing, now), transfer: writing };
    },
    final: (next, main) => sourceEvent(next, binding, payload, nextRecord, now, main),
    ...(payload.type === 'TRANSFER_CANCEL' && { finalizeTransferId: payload.transferId }),
  }, now);
}

export async function exportRetired(db: Stores, transferId: Uuid, target: FileSystemFileHandle) {
  return locked(db, true, async () => {
    const root = await readRoot(db), local = await readLocal(db);
    const record = await db.main.getStore('deviceTransfers').get(transferId);
    requireState(root?.authorityStatus === 'RETIRED' && root.transferId === transferId && !root.transition && local &&
      !local.transition && same(local.context, authorityOf(root)) && local.retiredTransferId === transferId &&
      record && ['RETIRED', 'EXPORTED', 'VERIFIED'].includes(record.status) && record.backupId === local.retiredBackupId && record.checksum === local.retiredChecksum,
    'AUTHORITY_DENIED', 'Source export requires retired ROOT and LOCAL');
    const receipt = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
      .equals([local.lastCompletedTransitionId ?? '', 'FINAL']).first();
    requireState(receipt?.payload.action === 'DEVICE_RETIRED' && receipt.payload.transferId === transferId &&
      receipt.payload.backupId === record.backupId && receipt.payload.checksum === record.checksum,
    'AUTHORITY_DENIED', 'Source export requires a matching FINAL receipt');
    checkReceipt(receipt);
    const frozen = await frozenArtifact(db, record, root, false);
    requireState(frozen.checksum === record.checksum, 'BACKUP_CHECKSUM_MISMATCH', 'Retired source file has changed');
    const stage = async (action: 'GENERATED' | 'EXPORTED' | 'VERIFIED') => writeTransaction(() =>
      db.main.transaction('rw', db.main.tables, async () => {
        const live = await readRoot(db);
        requireState(live?.authorityStatus === 'RETIRED' && !live.transition && same(authorityOf(live), authorityOf(root)),
          'AUTHORITY_DENIED', 'Source retirement changed');
        const history = db.main.getStore('backupHistory');
        const prior = await history.get(frozen.snapshot.backupId);
        if (prior) {
          requireState(prior.backupType === 'TRANSFER' && prior.checksum === frozen.checksum &&
            prior.dataGenerationId === live.dataGenerationId && prior.databaseId === live.databaseId &&
            prior.fileSize === frozen.bytes.byteLength, 'DATA_INVALID', 'Transfer history binding differs');
        }
        if (prior?.status === 'VERIFIED' || action === 'GENERATED' && prior || action === 'EXPORTED' && prior?.status === 'EXPORTED') return;
        const now = Date.now(), stamp = new Date(now).toISOString();
        const next = advance(live, 'T', now);
        const snapshot = frozen.snapshot;
        const backupId = snapshot.backupId;
        await history.put(recordSchemas.backupHistory.parse({
          id: backupId, backupType: 'TRANSFER', databaseId: snapshot.databaseId,
          sourceInstallationId: snapshot.sourceInstallationId, dataGenerationId: snapshot.dataGenerationId,
          businessRevision: snapshot.businessRevision, recoveryRevision: snapshot.recoveryRevision,
          technicalRevision: snapshot.data.metadata[0]!.technicalRevision, schemaVersion: snapshot.schemaVersion,
          formatVersion: 1, environment: snapshot.environment, checksum: frozen.checksum, fileName: `${backupId}.json`,
          protection: 'NONE', fileSize: frozen.bytes.byteLength, status: action, createdAt: snapshot.createdAt,
          exportedAt: action === 'EXPORTED' ? stamp : prior?.exportedAt ?? null,
          verifiedAt: action === 'VERIFIED' ? stamp : null, errorCode: null,
        }));
        const commandId = contractSchemas.U.parse(crypto.randomUUID());
        const protocol = { backupId, action, type: 'BACKUP_RECORD' as const };
        const command = contractSchemas.CommandEnvelopeV1.parse({ payload: protocol, commandId, idempotencyKey: commandId,
          commandHash: '0'.repeat(64), contractVersion: 1, issuedAt: stamp,
          revisions: { expectedBusinessRevision: live.businessRevision, expectedDraftId: null, expectedDraftRevision: null,
            expectedIntentRevision: null },
          authority: { dataGenerationId: live.dataGenerationId, installationId: live.installationId, authorityEpoch: live.authorityEpoch,
            fencingToken: live.writerFencingToken, environment: live.environment, databaseId: live.databaseId },
        });
        const hash = await Dexie.waitFor(commandHash(command));
        const payload = contractSchemas.AuditPayload.parse({ action: `BACKUP_${action}`, backupId, checksum: frozen.checksum,
          ...(action === 'GENERATED' && { recoveryRevision: snapshot.recoveryRevision }) });
        await db.main.getStore('auditEvents').add(recordSchemas.auditEvents.parse({
          id: commandId, eventKey: commandId, eventSchemaVersion: 1, sequenceInCommit: 0, payload,
          eventType: auditTypeByAction[payload.action], correlationId: commandId,
          requestScope: scopeFor(next.installationId, next.dataGenerationId), requestKey: commandId,
          installationId: next.installationId, authorityEpoch: next.authorityEpoch, databaseId: next.databaseId,
          dataGenerationId: next.dataGenerationId, businessRevision: next.businessRevision, technicalRevision: next.technicalRevision,
          occurredAt: stamp, sessionId: null, playerId: null, operationIntentId: null,
          receipt: { kind: 'STANDARD', phase: 'NON_PHYSICAL', dataGenerationId: next.dataGenerationId,
            ...revisions(next), commandId, commandKey: commandId, commandHash: hash, intentId: null,
            outcome: { kind: 'COMMITTED', error: null }, resultReferenceIds: [commandId] },
        }));
        if (action !== 'GENERATED') {
          const transfer = await db.main.getStore('deviceTransfers').get(transferId);
          requireState(transfer && transfer.backupId === backupId && transfer.checksum === frozen.checksum,
            'DATA_INVALID', 'Retired transfer binding changed');
          await db.main.getStore('deviceTransfers').put({ ...transfer, status: action, updatedAt: stamp });
        }
        await db.main.getStore('metadata').put(next);
      }));
    await stage('GENERATED');
    const output = await target.getFile();
    if (output.size) {
      requireState(output.size === frozen.bytes.byteLength, 'IDEMPOTENCY_CONFLICT', 'Transfer destination already contains other bytes');
      requireState(sameBytes(frozen.bytes, new Uint8Array(await output.arrayBuffer())),
        'IDEMPOTENCY_CONFLICT', 'Transfer destination already contains other bytes');
    } else {
      const space = await estimateSpace().catch(() => null);
      requireState(space !== null && space >= backupRequiredBytes(frozen.bytes.byteLength),
        'STORAGE_QUOTA_EXCEEDED', 'Export cannot preserve recovery reserve');
      await writeFile(target, frozen.bytes);
    }
    await stage('EXPORTED');
    const written = await readBackup(await target.getFile(), db.environment, 'TRANSFER');
    requireState(written.checksum === frozen.checksum && sameBytes(written.bytes, frozen.bytes),
      'BACKUP_CHECKSUM_MISMATCH', 'Transfer readback differs from frozen bytes');
    await stage('VERIFIED');
    return { backupId: frozen.snapshot.backupId, checksum: frozen.checksum };
  });
}
