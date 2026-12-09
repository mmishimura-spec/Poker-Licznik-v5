import type { Workspace } from './commands';

// AS06 V2 / UI-02A: there is no lease. Before an action the UI reads the durable state again and refuses
// to act on a view that no longer matches it. CAS, receipt and the engine's Web Lock remain the guards;
// this check only stops the operator from acting on outdated data and never retries or rebuilds silently.
export function sameView(shown: Workspace, current: Workspace) {
  const a = shown.root, b = current.root;
  return a.installationId === b.installationId && a.databaseId === b.databaseId &&
    a.dataGenerationId === b.dataGenerationId && a.authorityEpoch === b.authorityEpoch &&
    a.authorityStatus === b.authorityStatus && a.businessRevision === b.businessRevision &&
    a.recoveryRevision === b.recoveryRevision && a.activeDraftId === b.activeDraftId &&
    a.activeOperationIntentId === b.activeOperationIntentId &&
    (shown.draft?.draftRevision ?? null) === (current.draft?.draftRevision ?? null) &&
    (shown.intent?.intentRevision ?? null) === (current.intent?.intentRevision ?? null);
}

export class UiRefusal extends Error {
  constructor(readonly code: 'VIEW_STALE' | 'LOCKS_UNAVAILABLE') {
    super(code);
    this.name = 'UiRefusal';
  }
}

export const locksAvailable = () => typeof navigator.locks?.request === 'function';

// Engine refusals caused by a missing or refused Web Lock carry AUTHORITY_DENIED with a lock detail.
export function lockRefusal(error: unknown) {
  if (error instanceof UiRefusal) return error.code === 'LOCKS_UNAVAILABLE';
  return error instanceof Error && 'code' in error && error.code === 'AUTHORITY_DENIED' && /lock/iu.test(error.message);
}
