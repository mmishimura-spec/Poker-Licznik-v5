import assert from 'node:assert/strict';
import test from 'node:test';
import { leaseExpired, leaseLive, renewalDue, renewBeforeMs, renewMarginMs, sameView } from '../../app/ui/lease';
import type { Workspace } from '../../app/ui/commands';

type Root = Workspace['root'];
const owner = '00000000-0000-4000-8000-000000000001' as never;
const other = '00000000-0000-4000-8000-000000000002' as never;
const now = Date.parse('2026-12-08T12:00:00.000Z');
const root = (ownerId: string | null, remainingMs: number, patch: Partial<Root> = {}) => ({
  dataGenerationId: 'g', authorityEpoch: 1, authorityStatus: 'ACTIVE', businessRevision: 5, recoveryRevision: 7,
  lease: ownerId ? { ownerId, fencingToken: 3, expiresAt: new Date(now + remainingMs).toISOString() } : null, ...patch,
}) as unknown as Root;

test('UI2-01: a lease is live only for its own owner and before expiresAt', () => {
  assert.equal(leaseLive(root(owner, 1), owner, now), true);
  assert.equal(leaseLive(root(owner, 0), owner, now), false);
  assert.equal(leaseExpired(root(owner, 0), owner, now), true);
  assert.equal(leaseLive(root(other, 60_000), owner, now), false);
  assert.equal(leaseExpired(root(other, -1), owner, now), false, 'another tab lease is not reported as our expiry');
  assert.equal(leaseLive(root(null, 0), owner, now), false);
  assert.equal(leaseLive(undefined, owner, now), false);
});

test('UI2-01: renewal is due only inside the window and never after expiry or for another owner', () => {
  for (const [remaining, due] of [[renewBeforeMs + 1, false], [renewBeforeMs, true], [renewMarginMs + 1, true],
    [renewMarginMs, false], [0, false], [-60_000, false]] as const) {
    assert.equal(renewalDue(root(owner, remaining), owner, now), due, String(remaining));
  }
  assert.equal(renewalDue(root(other, 60_000), owner, now), false);
});

test('UI2-01: only a technical revision may change between the shown view and the envelope', () => {
  const shown = root(owner, 60_000);
  assert.equal(sameView(shown, root(owner, 600_000, { technicalRevision: 99 } as Partial<Root>)), true);
  for (const patch of [{ businessRevision: 6 }, { recoveryRevision: 8 }, { authorityEpoch: 2 }, { dataGenerationId: 'h' },
    { authorityStatus: 'RECOVERY_PENDING' }] as Partial<Root>[]) {
    assert.equal(sameView(shown, root(owner, 60_000, patch)), false, JSON.stringify(patch));
  }
});
