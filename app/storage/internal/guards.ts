import { requireState, StorageError } from './schema';
import type { Root, Stores } from './schema';
import { nextRevision, same } from './state';

export type Effect = 'B' | 'R' | 'T';

export function revisions(root: Pick<Root, 'businessRevision' | 'recoveryRevision' | 'technicalRevision'>) {
  return {
    businessRevision: root.businessRevision,
    recoveryRevision: root.recoveryRevision,
    technicalRevision: root.technicalRevision,
  };
}

export function advance(root: Root, effect: Effect, now: number): Root {
  const stamp = new Date(now).toISOString();
  return {
    ...root,
    businessRevision: effect === 'B' ? nextRevision(root.businessRevision) : root.businessRevision,
    recoveryRevision: effect === 'T' ? root.recoveryRevision : nextRevision(root.recoveryRevision),
    technicalRevision: nextRevision(root.technicalRevision),
    lastWrite: effect === 'B' ? null : root.lastWrite,
    lastBusinessCommitAt: effect === 'B' ? stamp : root.lastBusinessCommitAt,
    lastTechnicalCommitAt: stamp,
  };
}

export function rootToken(root: Root) {
  return {
    ...revisions(root),
    installationId: root.installationId,
    databaseId: root.databaseId,
    environment: root.environment,
    dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch,
    schemaVersion: root.schemaVersion,
  };
}

export type RootToken = ReturnType<typeof rootToken>;

export function requireRootCas(root: Root | undefined, expected: RootToken | null): asserts root is Root {
  requireState(root && expected && same(rootToken(root), expected), 'REVISION_CONFLICT', 'ROOT compare-and-swap');
}

export async function locked<T>(db: Stores, required: boolean, action: () => Promise<T>): Promise<T> {
  const manager = navigator.locks;
  if (typeof manager?.request === 'function') {
    return manager.request(db.lockName, { mode: 'exclusive' }, lock => {
      requireState(lock, 'AUTHORITY_DENIED', 'Web Lock refused');
      return action();
    });
  }
  requireState(!required, 'AUTHORITY_DENIED', 'Web Locks are required for writes');
  return action();
}

export async function writeTransaction<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof StorageError) throw error;
    if (error instanceof Error && (error.name === 'QuotaExceededError' ||
      (error.cause instanceof Error && error.cause.name === 'QuotaExceededError') ||
      ('inner' in error && error.inner instanceof Error && error.inner.name === 'QuotaExceededError'))) {
      throw new StorageError('STORAGE_QUOTA_EXCEEDED', 'IndexedDB write exceeded quota', { cause: error });
    }
    throw new StorageError('TRANSACTION_ABORTED', 'IndexedDB write aborted', { cause: error });
  }
}

export interface Preflight {
  status: 'PASS' | 'RESTRICTED' | 'BLOCKED';
  context: RootToken;
  commandHash: string;
  availableStorageEstimateBytes: number | null;
  reservedStorageBytes: number;
  requiredBytes: number;
  largestRecordBytes: number;
  estimatedBackupBytes: number;
}

export function requirePreflight(root: Root, commandHash: string, check: Preflight | undefined) {
  requireState(check?.status === 'PASS' && same(rootToken(root), check.context) && check.commandHash === commandHash,
    'AUTHORITY_DENIED', 'Capacity preflight missing or stale');
  const fits = (value: number, limit: number) => Number.isSafeInteger(value) && value >= 0 && value <= limit;
  requireState(fits(check.largestRecordBytes, 2 * 1024 ** 2) && fits(check.estimatedBackupBytes, 256 * 1024 ** 2),
    'BACKUP_LIMIT_EXCEEDED', 'Record or backup format limit exceeded');
  const available = check.availableStorageEstimateBytes;
  requireState(available !== null && Number.isSafeInteger(available) && available >= 0 &&
    Number.isSafeInteger(check.reservedStorageBytes) && check.reservedStorageBytes > 0 &&
    Number.isSafeInteger(check.requiredBytes) && check.requiredBytes > 0 &&
    available >= check.requiredBytes && available - check.requiredBytes >= check.reservedStorageBytes,
    'STORAGE_QUOTA_EXCEEDED', 'Insufficient or unknown capacity');
}
