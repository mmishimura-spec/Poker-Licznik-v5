import type { AuditEvent, TableRecord, Uuid } from '../contracts';
import type { Root, Stores } from '../storage/internal/schema';
import { requireState } from '../storage/internal/schema';
import { checkReceipt, same } from '../storage/internal/state';
import { stageId } from './automatic';
import type { BackupSource } from './automatic';
import { readBackup } from './format';
import type { Snapshot } from './format';

export function coversSource(snapshot: Snapshot, job: BackupSource, history: ReadonlyMap<Uuid, AuditEvent>) {
  const source = history.get(job.auditEventId), commit = history.get(job.receiptEventId);
  const receipt = commit?.receipt;
  if (!source || !commit || receipt?.kind !== 'STANDARD' || receipt.outcome.kind !== 'COMMITTED' ||
    (receipt.phase !== 'FINAL' && receipt.phase !== 'NON_PHYSICAL') ||
    source.databaseId !== snapshot.databaseId || source.dataGenerationId !== snapshot.dataGenerationId ||
    source.installationId !== snapshot.sourceInstallationId || commit.databaseId !== source.databaseId ||
    commit.dataGenerationId !== source.dataGenerationId || commit.installationId !== source.installationId ||
    commit.technicalRevision !== source.technicalRevision || commit.correlationId !== source.correlationId ||
    source.businessRevision !== receipt.businessRevision || receipt.businessRevision > snapshot.businessRevision ||
    receipt.recoveryRevision > snapshot.recoveryRevision || receipt.technicalRevision > snapshot.data.metadata[0]!.technicalRevision) return false;
  checkReceipt(commit);
  const audits = snapshot.data.auditEvents;
  return same(source, audits.find((record) => record.id === source.id)) &&
    same(commit, audits.find((record) => record.id === commit.id));
}

interface LocalFile {
  name: string;
  handle: FileSystemFileHandle;
  snapshot: Snapshot;
  checksum: string;
  size: number;
  protectedFor: AuditEvent | undefined;
  verified: boolean;
}

export async function inspectLocalFiles(db: Stores, dir: FileSystemDirectoryHandle, root: Root) {
  const [audit, records] = await Promise.all([db.main.getStore('auditEvents').toArray(), db.main.getStore('backupHistory').toArray()]);
  const events = new Map(audit.map((event) => [event.id, event]));
  const histories = new Map(records.map((record) => [record.id, record]));
  const protection = new Map<Uuid, AuditEvent>();
  for (const event of audit) {
    if (event.payload.action === 'SESSION_SETTLED') protection.set(await stageId(event.id, 'SETTLEMENT'), event);
  }
  const markers = new Map<Uuid, AuditEvent[]>();
  for (const event of audit) {
    if (event.payload.action !== 'BACKUP_VERIFIED') continue;
    const list = markers.get(event.payload.backupId) ?? [];
    list.push(event);
    markers.set(event.payload.backupId, list);
  }
  const files: LocalFile[] = [];
  // The iterator is present in Chromium's File System API; DOM.Iterable is not in the project target.
  const entries = dir as FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };
  for await (const candidate of entries.values()) {
    if (candidate.kind !== 'file' || !candidate.name.endsWith('.json')) continue;
    const handle = candidate as FileSystemFileHandle;
    const file = await handle.getFile().catch(() => undefined);
    const copy = file && await readBackup(file, db.environment, 'LOCAL').catch(() => undefined);
    if (!copy || !file) continue;
    const { snapshot, checksum } = copy;
    const projected = snapshot.data.metadata[0]!;
    if (candidate.name !== snapshot.backupId + '.json' || snapshot.databaseId !== root.databaseId ||
      snapshot.sourceInstallationId !== root.installationId || snapshot.dataGenerationId !== root.dataGenerationId ||
      projected.authorityEpoch !== root.authorityEpoch || projected.technicalRevision > root.technicalRevision ||
      snapshot.businessRevision > root.businessRevision || snapshot.recoveryRevision > root.recoveryRevision) continue;
    const row = histories.get(snapshot.backupId);
    const verified = rowMatches(row, snapshot, checksum, file.size) && (markers.get(snapshot.backupId) ?? []).some((event) => {
      if (event.databaseId !== root.databaseId || event.installationId !== root.installationId ||
        event.dataGenerationId !== root.dataGenerationId || event.technicalRevision <= projected.technicalRevision ||
        event.payload.action !== 'BACKUP_VERIFIED' || event.payload.checksum !== checksum ||
        event.receipt?.kind !== 'STANDARD' || event.receipt.outcome.kind !== 'COMMITTED') return false;
      checkReceipt(event);
      return true;
    });
    let protectedFor = protection.get(snapshot.backupId);
    if (!protectedFor) for (const [id, settlement] of protection) {
      if (await stageId(id, `RECAPTURE:${projected.technicalRevision}`) === snapshot.backupId) {
        protectedFor = settlement;
        break;
      }
    }
    files.push({ name: candidate.name, handle, snapshot, checksum, size: file.size, protectedFor, verified });
  }
  files.sort((a, b) => b.snapshot.data.metadata[0]!.technicalRevision - a.snapshot.data.metadata[0]!.technicalRevision ||
    b.snapshot.createdAt.localeCompare(a.snapshot.createdAt) || a.name.localeCompare(b.name));
  return { files, events };
}

function rowMatches(row: TableRecord<'backupHistory'> | undefined, snapshot: Snapshot, checksum: string, size: number) {
  return row?.status === 'VERIFIED' && row.verifiedAt !== null && row.backupType === 'LOCAL' && row.checksum === checksum &&
    row.fileSize === size && row.databaseId === snapshot.databaseId && row.sourceInstallationId === snapshot.sourceInstallationId &&
    row.dataGenerationId === snapshot.dataGenerationId && row.environment === snapshot.environment &&
    row.schemaVersion === snapshot.schemaVersion && row.businessRevision === snapshot.businessRevision &&
    row.recoveryRevision === snapshot.recoveryRevision && row.technicalRevision === snapshot.data.metadata[0]!.technicalRevision;
}

export async function cleanupLocal(db: Stores, dir: FileSystemDirectoryHandle, root: Root) {
  const { files, events } = await inspectLocalFiles(db, dir, root);
  const operating = files.filter((file) => file.verified && !file.protectedFor);
  const protectedCopies = files.filter((file) => file.verified && file.protectedFor &&
    same(file.protectedFor, file.snapshot.data.auditEvents.find((event) => event.id === file.protectedFor!.id)))
    .sort((a, b) => b.protectedFor!.technicalRevision - a.protectedFor!.technicalRevision);
  const keepOperating = operating.slice(0, 2);
  const keepProtected = protectedCopies.slice(0, 1);
  const keep = [...keepOperating, ...keepProtected];
  const latestAudit = new Map(keepOperating[0]?.snapshot.data.auditEvents.map((event) => [event.id, event]));
  const removable = new Set([
    ...operating.slice(2).filter((file) => file.snapshot.data.auditEvents.every((event) => same(event, latestAudit.get(event.id)))),
    ...protectedCopies.slice(1),
  ]);
  // Reclaim a frozen but unacknowledged artifact only when a verified retained copy supersedes its actual contents.
  for (const file of files) {
    if (file.verified || file.protectedFor || keepOperating.length < 2) continue;
    const cutoff = keepOperating[1]!;
    if (file.snapshot.data.metadata[0]!.technicalRevision > cutoff.snapshot.data.metadata[0]!.technicalRevision) continue;
    const audits = new Map(cutoff.snapshot.data.auditEvents.map((event) => [event.id, event]));
    if (file.snapshot.data.auditEvents.every((event) => same(event, audits.get(event.id)) && same(event, events.get(event.id)))) {
      removable.add(file);
    }
  }

  const removed: Uuid[] = [];
  for (const file of removable) {
    // Re-read each retained copy before destructive work. Missing/corrupt targets are not proof of prior removal.
    const intact = await Promise.all(keep.map(async (entry) => {
      const current = await entry.handle.getFile().catch(() => undefined);
      const copy = current && await readBackup(current, db.environment, 'LOCAL').catch(() => undefined);
      return current?.size === entry.size && copy?.checksum === entry.checksum &&
        copy.snapshot.backupId === entry.snapshot.backupId;
    }));
    if (!intact.length || !intact.every(Boolean)) break;
    const candidate = await file.handle.getFile().catch(() => undefined);
    const copy = candidate && await readBackup(candidate, db.environment, 'LOCAL').catch(() => undefined);
    if (candidate?.size !== file.size || copy?.checksum !== file.checksum ||
      copy.snapshot.backupId !== file.snapshot.backupId) continue;
    requireState(root.lease && Date.parse(root.lease.expiresAt) > Date.now(), 'AUTHORITY_DENIED', 'Backup cleanup outlived its authority');
    try {
      await dir.removeEntry(file.name);
      removed.push(file.snapshot.backupId);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
    }
  }
  return removed;
}
