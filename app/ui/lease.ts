import type { Uuid } from '../contracts';
import type { Workspace } from './commands';

type Root = Workspace['root'];

// GAP-UI-04 B: the lease stays 10 minutes. A visible tab renews its own live lease once at most
// two minutes remain. With a 15-second check this leaves several attempts before expiry, while the
// 15-second margin keeps a renewal from racing the expiry and silently taking a new fence.
export const leaseDurationMs = 10 * 60 * 1000;
export const renewBeforeMs = 2 * 60 * 1000;
export const renewMarginMs = 15 * 1000;
export const leaseCheckMs = 15 * 1000;

export function leaseRemaining(root: Root | undefined, owner: Uuid, now: number) {
  const lease = root?.lease;
  return lease && lease.ownerId === owner ? Date.parse(lease.expiresAt) - now : null;
}

export function leaseLive(root: Root | undefined, owner: Uuid, now: number) {
  const remaining = leaseRemaining(root, owner, now);
  return remaining !== null && remaining > 0;
}

export function leaseExpired(root: Root | undefined, owner: Uuid, now: number) {
  const remaining = leaseRemaining(root, owner, now);
  return remaining !== null && remaining <= 0;
}

export function renewalDue(root: Root | undefined, owner: Uuid, now: number) {
  const remaining = leaseRemaining(root, owner, now);
  return remaining !== null && remaining > renewMarginMs && remaining <= renewBeforeMs;
}

// A renewal advances only the technical revision. Any business, recovery or authority change means
// the operator acted on outdated data, so the action is refused instead of being rebuilt silently.
export function sameView(shown: Root, current: Root) {
  return shown.dataGenerationId === current.dataGenerationId && shown.authorityEpoch === current.authorityEpoch &&
    shown.authorityStatus === current.authorityStatus && shown.businessRevision === current.businessRevision &&
    shown.recoveryRevision === current.recoveryRevision;
}

export class UiRefusal extends Error {
  constructor(readonly code: 'LEASE_EXPIRED' | 'REVISION_CONFLICT') {
    super(code);
  }
}
