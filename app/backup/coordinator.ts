import { contractSchemas } from '../contracts';
import type { AuditPayload, TableRecord, Uuid } from '../contracts';
import { backupRequiredBytes } from '../storage/internal/capacity-budget';
import { estimateSpace } from '../game/bootstrap';
import { locked, requireRootCas, rootToken } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { requireState, StorageError, tableNames } from '../storage/internal/schema';
import type { Root, Stores } from '../storage/internal/schema';
import { authorityOf, checkRootReferences, readLocal, readRoot, same, scopeFor } from '../storage/internal/state';
import { commandHash, createInternalWriter } from '../storage/internal/writer';
import type { OrdinaryEnvelope, PlannedEffect } from '../storage/internal/writer';
import { listAutoJobs, stageId } from './automatic';
import type { AutoJob } from './automatic';
import { inspectObligations } from './obligations';
import { cleanupLocal, coversSource, inspectLocalFiles } from './retention';
import { encodeBackup, readBackup } from './format';
import type { BackupType } from './format';

type CopyType = BackupType;
type History = TableRecord<'backupHistory'>;
type Stage = History['status'];
type Request = { backupId: Uuid; commandId: Uuid; type: CopyType; owner: Uuid; expected: RootToken };
type InternalRequest = Request & { jobs?: readonly AutoJob[] };
type Artifact = Omit<History, 'status' | 'exportedAt' | 'verifiedAt' | 'errorCode'>;

const emptyHash = '0'.repeat(64);
const fileName = (id: Uuid) => `${id}.json`;

async function context(db: Stores, request: Request) {
  const local = await readLocal(db);
  const root = await readRoot(db);
  requireRootCas(root, request.expected);
  requireState(local && same(authorityOf(root), local.context) && root.authorityStatus === 'ACTIVE' &&
    root.lease?.ownerId === request.owner && Date.parse(root.lease.expiresAt) > Date.now(),
  'AUTHORITY_DENIED', 'Backup requires live ROOT/LOCAL authority and writer lease');
  requireState(!local.transition && !root.transition && !root.pendingMigrationId && !root.appProcess &&
    !root.activeOperationIntentId && !root.safetyGates.locks.length && !root.safetyGates.cashCheckRequired &&
    !root.safetyGates.chipInventoryRequired, 'RECOVERY_REQUIRED', 'Backup requires a stable point');
  return root;
}

function requestCheck(request: Request) {
  requireState(contractSchemas.U.safeParse(request.backupId).success && contractSchemas.U.safeParse(request.commandId).success &&
    (request.type === 'LOCAL' || request.type === 'EXTERNAL'), 'VALIDATION_FAILED', 'Invalid backup request');
}

async function directory(db: Stores) {
  requireState(typeof navigator.storage.getDirectory === 'function', 'AUTHORITY_DENIED', 'Technical file storage unavailable');
  return (await navigator.storage.getDirectory()).getDirectoryHandle(`poker-backups-${db.environment}`, { create: true });
}

export async function existing(dir: FileSystemDirectoryHandle, name: string) {
  try {
    return await dir.getFileHandle(name);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return undefined;
    throw error;
  }
}

export async function writeFile(handle: FileSystemFileHandle, bytes: Uint8Array<ArrayBuffer>) {
  const writable = await handle.createWritable();
  try {
    await writable.write(bytes);
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => undefined);
    throw error;
  }
}

export function sameBytes(first: Uint8Array, second: Uint8Array) {
  return first.byteLength === second.byteLength && first.every((value, index) => value === second[index]);
}

async function describe(db: Stores, request: InternalRequest, root: Root, file: File) {
  const artifact = await readBackup(file, db.environment, request.type);
  const { snapshot, checksum, bytes } = artifact;
  requireState(snapshot.backupId === request.backupId && snapshot.databaseId === root.databaseId &&
    snapshot.sourceInstallationId === root.installationId && snapshot.dataGenerationId === root.dataGenerationId &&
    snapshot.businessRevision <= root.businessRevision && snapshot.recoveryRevision <= root.recoveryRevision &&
    snapshot.data.metadata[0]!.technicalRevision <= root.technicalRevision,
  'DATA_INVALID', 'Backup artifact is outside the authorized branch');
  if (request.jobs) {
    const audit = db.main.getStore('auditEvents');
    const ids = [...new Set(request.jobs.flatMap(({ auditEventId, receiptEventId }) => [auditEventId, receiptEventId]))];
    const persisted = await audit.bulkGet(ids);
    const history = new Map(persisted.flatMap((event) => event ? [[event.id, event] as const] : []));
    requireState(request.jobs.every((job) => coversSource(snapshot, job, history)),
      'DATA_INVALID', 'Backup does not contain every committed AUTO source and receipt');
  }
  const identity: Artifact = {
    id: snapshot.backupId, backupType: snapshot.backupType, databaseId: snapshot.databaseId,
    sourceInstallationId: snapshot.sourceInstallationId, dataGenerationId: snapshot.dataGenerationId,
    businessRevision: snapshot.businessRevision, recoveryRevision: snapshot.recoveryRevision,
    technicalRevision: snapshot.data.metadata[0]!.technicalRevision, schemaVersion: snapshot.schemaVersion,
    formatVersion: 1, environment: snapshot.environment, checksum, fileSize: bytes.byteLength,
    fileName: file.name, protection: 'NONE', createdAt: snapshot.createdAt,
  };
  return { identity, bytes };
}

function historyIdentity(row: History): Artifact {
  const { status, exportedAt, verifiedAt, errorCode, ...identity } = row;
  void [status, exportedAt, verifiedAt, errorCode];
  return identity;
}

export async function captureSnapshot(db: Stores, authorized: Root, backupId: Uuid, backupType: BackupType) {
  return db.main.transaction('r', db.main.tables, async () => {
    const root = await readRoot(db);
    requireRootCas(root, rootToken(authorized));
    requireState(same(root, authorized), 'REVISION_CONFLICT', 'ROOT changed during backup capture');
    await checkRootReferences(db, root);
    requireState(await db.main.getStore('metadata').count() === 1, 'DATA_INVALID', 'Backup requires a single ROOT');
    const { lease, writerFencingToken, ...projection } = root;
    void [lease, writerFencingToken];
    const arrays = await Promise.all(tableNames.filter((name) => name !== 'metadata')
      .map(async (name) => [name, await db.main.getStore(name).toArray()] as const));
    return contractSchemas.HomeSnapshotV1.parse({
      backupId, backupType,
      appVersion: root.appVersion, schemaVersion: root.schemaVersion, environment: db.environment,
      createdAt: new Date().toISOString(), databaseId: root.databaseId, sourceInstallationId: root.installationId,
      dataGenerationId: root.dataGenerationId, businessRevision: root.businessRevision, recoveryRevision: root.recoveryRevision,
      data: { ...Object.fromEntries(arrays), metadata: [projection] },
    });
  });
}

function mutation(stage: Stage, request: Request, identity: Artifact | undefined, previous: History | undefined,
  errorCode?: StorageError['code'], failedStage?: Stage): PlannedEffect | undefined {
  if (previous && identity) {
    requireState(same(historyIdentity(previous), identity), 'IDEMPOTENCY_CONFLICT', 'Backup identity cannot be replaced');
  }
  const timestamp = new Date().toISOString();
  const status = stage === 'EXPORTED' && previous?.status === 'VERIFIED' ? 'VERIFIED' : stage;
  const artifact = identity ?? (previous && historyIdentity(previous));
  if (stage === 'GENERATED' && previous) return undefined;
  const audited = stage === 'FAILED'
    ? { action: 'BACKUP_FAILED', backupId: artifact?.id ?? null,
      error: { code: errorCode!, correlationId: request.commandId } } satisfies AuditPayload<'BACKUP_FAILED'>
    : { action: `BACKUP_${stage}` as const, backupId: request.backupId, checksum: identity!.checksum,
      ...(stage === 'GENERATED' && { recoveryRevision: identity!.recoveryRevision }) };
  const keepVerified = stage === 'FAILED' && failedStage === 'EXPORTED' && previous?.status === 'VERIFIED';
  const record = !keepVerified && artifact && contractSchemas.backupHistory.parse({
    ...artifact, status, exportedAt: stage === 'EXPORTED' ? timestamp : previous?.exportedAt ?? null,
    verifiedAt: stage === 'VERIFIED' ? timestamp : previous?.verifiedAt ?? null,
    errorCode: stage === 'FAILED' ? errorCode : null,
  });
  return { audit: { id: contractSchemas.U.parse(crypto.randomUUID()), sessionId: null, playerId: null,
    payload: contractSchemas.AuditPayload.parse(audited) },
  mutations: record ? [{ table: 'backupHistory', mode: previous ? 'replace' : 'add', record }] : [] };
}

async function record(db: Stores, request: Request, stage: Stage, identity?: Artifact, errorCode?: StorageError['code'], failedStage?: Stage) {
  const draftId = (await readRoot(db))?.activeDraftId;
  const draft = draftId ? await db.main.getStore('gameDrafts').where('draftId').equals(draftId).first() : undefined;
  const { businessRevision, installationId, authorityEpoch, databaseId, dataGenerationId, environment, fencingToken } = request.expected;
  const input: OrdinaryEnvelope = {
    contractVersion: 1, commandHash: emptyHash, commandId: request.commandId, idempotencyKey: request.commandId,
    issuedAt: new Date().toISOString(), authority: { installationId, authorityEpoch, databaseId, dataGenerationId, environment, fencingToken },
    revisions: { expectedBusinessRevision: businessRevision, expectedIntentRevision: null,
      ...(draft ? { expectedDraftId: draft.draftId, expectedDraftRevision: draft.draftRevision }
        : { expectedDraftId: null, expectedDraftRevision: null }) },
    payload: { type: 'BACKUP_RECORD', backupId: request.backupId, action: stage },
  };
  const command = { ...input, commandHash: await commandHash(input) };
  const write = createInternalWriter(db, { BACKUP_RECORD: {
    effect: 'T', tables: ['backupHistory'], receipt: { kind: 'STANDARD', action: `BACKUP_${stage}` },
    addresses: () => [{ table: 'backupHistory', key: request.backupId }],
    plan: (_, read) => {
      const previous = read('backupHistory', request.backupId);
      requireState(stage === 'FAILED' || stage === 'GENERATED' || previous,
        'VALIDATION_FAILED', 'Backup generation has not been recorded');
      return mutation(stage, request, identity, previous, errorCode, failedStage);
    },
  } }, { requireWebLocks: true });
  return write({ command, owner: request.owner, expected: request.expected });
}

function fileError(error: unknown) {
  if (error instanceof StorageError) return error;
  return new StorageError(error instanceof DOMException && error.name === 'QuotaExceededError'
    ? 'STORAGE_QUOTA_EXCEEDED' : 'TRANSACTION_ABORTED', 'Backup file operation failed', { cause: error });
}

export function backupCoordinator(db: Stores) {
  async function perform(stage: Exclude<Stage, 'FAILED'>, request: InternalRequest, external?: FileSystemFileHandle | File) {
    const scope = scopeFor(request.expected.installationId, request.expected.dataGenerationId);
    const priorReceipt = await db.main.getStore('auditEvents').where('[requestScope+requestKey]')
      .equals([scope, request.commandId]).first();
    if (priorReceipt) {
      // The writer rechecks identity, authority and the persisted receipt. No new file operation occurs.
      requireState(priorReceipt.payload.action === `BACKUP_${stage}` && 'backupId' in priorReceipt.payload &&
        priorReceipt.payload.backupId === request.backupId, 'IDEMPOTENCY_CONFLICT', 'Backup command identity already used');
      return record(db, request, stage);
    }
    requireState((stage !== 'EXPORTED' || request.type === 'EXTERNAL') &&
      (request.type === 'EXTERNAL' ? stage === 'GENERATED' || external : !external),
    'VALIDATION_FAILED', 'Backup stage and file selection disagree');
    let authorized = false;
    let identity: Artifact | undefined;
    try {
      await locked(db, true, async () => {
        const root = await context(db, request);
        authorized = true;
        const prior = await db.main.getStore('backupHistory').get(request.backupId);
        const source = await db.main.getStore('auditEvents').get(request.backupId);
        if (!request.jobs && source?.payload.action === 'CHIP_REDEMPTION_COMMITTED') {
          // A manual copy with a reserved DEC-583 ID cannot satisfy or replace the AUTO job.
          authorized = false;
          requireState(false, 'AUTHORITY_DENIED', 'Backup ID is reserved by a committed AUTO source');
        }
        const dir = await directory(db);
        const name = fileName(request.backupId);
        let handle = await existing(dir, name);
        if (stage === 'GENERATED' && !prior && (!handle || !(await handle.getFile()).size)) {
          const snapshot = await captureSnapshot(db, root, request.backupId, request.type);
          const bytes = await encodeBackup(snapshot, db.environment, request.type);
          const available = await estimateSpace();
          requireState(available !== null && available >= backupRequiredBytes(bytes.byteLength),
            'STORAGE_QUOTA_EXCEEDED', 'Backup preflight cannot reserve space');
          await context(db, request);
          handle ??= await dir.getFileHandle(name, { create: true });
          await writeFile(handle, bytes);
          const written = await handle.getFile();
          requireState(written.size === bytes.byteLength && sameBytes(bytes, new Uint8Array(await written.arrayBuffer())),
            'BACKUP_CHECKSUM_MISMATCH', 'Frozen file differs after write');
        }
        requireState(handle, 'VALIDATION_FAILED', 'Frozen backup is missing');
        const frozen = await describe(db, request, root, await handle.getFile());
        if (prior) requireState(same(historyIdentity(prior), frozen.identity), 'IDEMPOTENCY_CONFLICT', 'Frozen artifact does not match history');
        identity = frozen.identity;
        if (stage === 'GENERATED') return;
        requireState(prior, 'VALIDATION_FAILED', 'Backup generation has not been recorded');
        if (stage === 'EXPORTED') {
          requireState(request.type === 'EXTERNAL' && external && 'getFile' in external, 'VALIDATION_FAILED', 'External export requires a destination file');
          const target = await external.getFile();
          if (target.size) {
            requireState(target.size === frozen.bytes.byteLength &&
              sameBytes(frozen.bytes, new Uint8Array(await target.arrayBuffer())),
            'IDEMPOTENCY_CONFLICT', 'Export refuses to replace other file contents');
          } else {
            const available = await estimateSpace().catch(() => null);
            requireState(available !== null && available >= backupRequiredBytes(frozen.bytes.byteLength),
              'STORAGE_QUOTA_EXCEEDED', 'Export cannot preserve the recovery reserve');
            await context(db, request);
            await writeFile(external, frozen.bytes);
          }
        } else {
          requireState(request.type === 'LOCAL' || external, 'VALIDATION_FAILED', 'External verification requires file readback');
          if (external) {
            const readback = await describe(db, request, root, 'getFile' in external ? await external.getFile() : external);
            requireState(readback.identity.checksum === identity.checksum && sameBytes(frozen.bytes, readback.bytes),
              'BACKUP_CHECKSUM_MISMATCH', 'Readback is not the frozen artifact');
          }
        }
      });
    } catch (failure) {
      const error = fileError(failure);
      if (authorized) {
        // A failed attempt uses its own receipt. A retry of the original action retains its identity.
        await record(db, { ...request, commandId: contractSchemas.U.parse(crypto.randomUUID()) }, 'FAILED', identity, error.code, stage)
          .catch(() => undefined);
      }
      throw error;
    }
    const available = await estimateSpace().catch(() => null);
    requireState(available !== null && available >= backupRequiredBytes(0),
      'STORAGE_QUOTA_EXCEEDED', 'Backup history cannot be committed within the recovery reserve');
    return record(db, request, stage, identity);
  }
  function run(stage: Exclude<Stage, 'FAILED'>, request: InternalRequest, external?: FileSystemFileHandle | File) {
    requestCheck(request);
    // Keep retries of a file operation serialized through its MAIN receipt.
    return locked({ ...db, lockName: `${db.lockName}:backup` }, true, () => perform(stage, request, external));
  }
  function cleanup(owner: Uuid, expected: RootToken, contextId?: Uuid) {
    const id = contextId ?? contractSchemas.U.parse(crypto.randomUUID());
    return locked({ ...db, lockName: `${db.lockName}:backup` }, true, () => locked(db, true, async () => {
      const root = await context(db, { owner, expected, backupId: id, commandId: id, type: 'LOCAL' });
      return cleanupLocal(db, await directory(db), root);
    }));
  }
  async function flushAuto(owner: Uuid, expected?: RootToken) {
    return locked({ ...db, lockName: `${db.lockName}:backup-auto` }, true, async () => {
      const current = async () => {
        const root = await readRoot(db);
        requireState(root, 'AUTHORITY_DENIED', 'Backup requires an initialized ROOT');
        return rootToken(root);
      };
      const authority = expected ?? await current();
      const jobs = await listAutoJobs(db, owner, authority);
      const refreshed = async () => {
        const token = await current();
        requireState(token.dataGenerationId === authority.dataGenerationId && token.databaseId === authority.databaseId &&
          token.authorityEpoch === authority.authorityEpoch && token.installationId === authority.installationId &&
          token.fencingToken === authority.fencingToken, 'AUTHORITY_DENIED', 'AUTO authority changed; requalification required');
        return token;
      };
      if (!jobs.length) return [];
      const projected = await locked(db, true, async () => {
        const token = await refreshed();
        const root = await context(db, { owner, expected: token, backupId: jobs[0]!.backupId,
          type: 'LOCAL', commandId: jobs[0]!.backupId });
        return inspectLocalFiles(db, await directory(db), root);
      });
      const { events, files } = projected;
      const pending = jobs.filter((job) => !files.some((file) => file.verified &&
        (job.kind === 'SETTLEMENT' ? file.protectedFor?.id === job.auditEventId : !file.protectedFor) &&
        coversSource(file.snapshot, job, events)));
      const operating = pending.filter((job) => job.kind === 'OPERATING').sort((a, b) =>
        events.get(a.auditEventId)!.technicalRevision - events.get(b.auditEventId)!.technicalRevision);
      const settlement = pending.find((job) => job.kind === 'SETTLEMENT');
      const batches = [operating, settlement ? [settlement] : []].filter((batch) => batch.length);
      const completed: Uuid[] = [];
      for (const batch of batches) {
        const newest = batch.at(-1)!;
        const prior = await db.main.getStore('backupHistory').get(newest.backupId);
        const capture = await refreshed();
        // Historical VERIFIED without a live file is not proof of completion or permission to replace immutable bytes.
        const backupId = prior?.verifiedAt ?
          await stageId(newest.backupId, `RECAPTURE:${capture.technicalRevision}`) : newest.backupId;
        const request = { backupId, type: 'LOCAL' as const, owner, jobs: batch };
        await run('GENERATED', { ...request, expected: capture, commandId: await stageId(backupId, 'GENERATED') });
        const outcome = await run('VERIFIED', { ...request, expected: await refreshed(), commandId: await stageId(backupId, 'VERIFIED') });
        if (outcome.status === 'COMMITTED' || outcome.status === 'ALREADY_COMMITTED') {
          const saved = await db.main.getStore('backupHistory').get(backupId);
          requireState(saved?.status === 'VERIFIED', 'DATA_INVALID', 'AUTO receipt no longer matches backup history');
          completed.push(backupId);
        }
      }
      await cleanup(owner, await refreshed(), jobs[0]!.backupId);
      return completed;
    });
  }
  return {
    flushAuto,
    cleanup,
    obligations: (owner: Uuid, expected: RootToken, files: readonly { type: CopyType; file: Blob }[]) =>
      inspectObligations(db, owner, expected, files),
    cleanupExternal: async (owner: Uuid, expected: RootToken, folder: FileSystemDirectoryHandle,
      names: readonly string[]) => {
      const files = await Promise.all([...new Set(names)].map(async (name) => {
        const handle = await existing(folder, name);
        const file = await handle?.getFile();
        return handle && file ? { type: 'EXTERNAL' as const, file, handle } : undefined;
      }));
      return inspectObligations(db, owner, expected, files.filter((file) => file !== undefined), folder);
    },
    generate: (request: Request) => run('GENERATED', request),
    export: (request: Request, destination: FileSystemFileHandle) => run('EXPORTED', request, destination),
    verify: (request: Request, source?: FileSystemFileHandle | File) => run('VERIFIED', request, source),
  };
}
