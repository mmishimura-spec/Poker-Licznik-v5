import { chromium, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type {} from './harness';

const route = 'http://localhost:5173/tests/browser/harness.html';

async function ready(page: Page) {
  await page.goto(route);
  await page.waitForFunction(() => Boolean(window.dev02));
}

test.beforeEach(({ page }) => ready(page));

test('T01 real Dexie stores, unique indexes and sparse audit keys', async ({ page }) => {
  const shape = await page.evaluate(() => window.dev02.layout());
  expect(shape.main).toHaveLength(18);
  expect(shape.main).toContain('gameParticipants');
  expect(shape.local).toEqual(['installation']);
  expect(shape.indexes).toEqual(expect.arrayContaining([
    'eventKey', '[technicalRevision+sequenceInCommit]', '[requestScope+requestKey]', '[transitionIndexId+transitionIndexStage]',
  ]));
  const result = await page.evaluate(async () => ({
    support: window.dev02.support(),
    first: await window.dev02.sparseAudit(1, 1),
    second: await window.dev02.sparseAudit(2, 2),
    sequenceCollision: await window.dev02.sparseAudit(3, 2),
  }));
  expect(result.support).toEqual({ indexedDB: 'function', locks: 'function' });
  expect(result.first).toHaveProperty('result');
  expect(result.second).toHaveProperty('result');
  expect(result.sequenceCollision).toMatchObject({ error: expect.stringMatching(/ConstraintError/) });
});

test('T02 empty and unassigned installations retain their state across reload', async ({ page }) => {
  expect(await page.evaluate(() => window.dev02.inspect())).toEqual({ result: 'ABSENT' });
  await ready(page);
  expect(await page.evaluate(() => window.dev02.inspect())).toEqual({ result: 'ABSENT' });
  expect(await page.evaluate(() => window.dev02.reserve())).toHaveProperty('result.context.authorityStatus', 'UNASSIGNED');
  await ready(page);
  expect(await page.evaluate(() => window.dev02.inspect())).toEqual({ result: 'UNASSIGNED' });
  const image = await page.evaluate(() => window.dev02.snapshot());
  expect(image.data.metadata).toEqual([]);
  expect(image.data.ledgerTransactions).toEqual([]);
  expect(image.local).toHaveLength(1);
});

for (const variant of ['no-root', 'no-local', 'mismatch', 'version', 'dangling'] as const) {
  test(`T03 ${variant} is refused with data intact`, async ({ page }) => {
    const evidence = await page.evaluate(async (variant) => {
      await window.dev02.seed(variant === 'version' ? 'active' : variant);
      if (variant === 'version') await window.dev02.patchRoot('version');
      const before = await window.dev02.snapshot();
      return { before, result: await window.dev02.inspect(), after: await window.dev02.snapshot() };
    }, variant);
    expect(evidence.result).toEqual({ error: variant === 'version' ? 'UNKNOWN_CONTRACT_VERSION' : 'DATA_INVALID' });
    expect(evidence.after).toEqual(evidence.before);
  });
}

// GAP-AS07-01 D / SIMPLIFY-UX: an older schema 3 pair (30) and a newer one (50) are refused before any upgrade, write or reset.
for (const physical of [30, 50]) test(`T03 refuses an existing physical database version ${physical} without upgrade or reset`, async ({ page }) => {
  const result = await page.evaluate(async (physical) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open('poker-licznik-v5-test', physical);
      open.onupgradeneeded = () => open.result.createObjectStore('fixture').put('unchanged', 'marker');
      open.onsuccess = () => { open.result.close(); resolve(); };
      open.onerror = () => reject(open.error);
    });
    const check = await window.dev02.inspect();
    const marker = await new Promise<unknown>((resolve, reject) => {
      const open = indexedDB.open('poker-licznik-v5-test');
      open.onsuccess = () => {
        const db = open.result;
        const request = db.transaction('fixture').objectStore('fixture').get('marker');
        request.onsuccess = () => { resolve([db.version, request.result]); db.close(); };
        request.onerror = () => { reject(request.error); db.close(); };
      };
      open.onerror = () => reject(open.error);
    });
    return { check, marker };
  }, physical);
  expect(result).toEqual({ check: { error: 'UNKNOWN_CONTRACT_VERSION' }, marker: [physical, 'unchanged'] });
});

test('T03 verified pre-opening cutover blocks mixed versions and resumes without recreating V1', async ({ page }) => {
  const result = await page.evaluate(() => window.dev02.cutoverEvidence());
  expect(result.before).toEqual({ error: 'UNKNOWN_CONTRACT_VERSION' });
  expect(result.wrong).toEqual({ error: 'DATA_INVALID' });
  expect(result.interrupted).toBe(true);
  expect(result.mixed).toEqual({ error: 'UNKNOWN_CONTRACT_VERSION' });
  expect(result.players).toEqual(result.setup.players);
  expect(result.versions).toEqual([40, 40]);
  expect(result.local).toMatchObject({ recordVersion: 2, context: { authorityStatus: 'UNASSIGNED' } });
  expect(result.financial).toBe(0);
  expect(result.retired).toBe('VersionError');
});

test('T04 a registered synthetic write publishes one atomic record, ROOT and receipt', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('active');

    const prepared = await window.dev02.prepare('player', 1);
    const unknown = await window.dev02.execute(prepared, 'empty');
    const before = await window.dev02.snapshot();
    const result = await window.dev02.execute(prepared);
    return { before, result, unknown, after: await window.dev02.snapshot() };
  });
  expect(evidence.unknown).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(evidence.before.data.players).toEqual([]);
  expect(evidence.result).toHaveProperty('result.status', 'COMMITTED');
  expect(evidence.result).toHaveProperty('result.revisions', { businessRevision: 2, recoveryRevision: 2, technicalRevision: 2 });
  expect(evidence.after.data.players).toHaveLength(1);
  expect(evidence.after.data.auditEvents).toHaveLength(1);
  expect(evidence.after.data.auditEvents?.[0]).toMatchObject({
    receipt: { kind: 'STANDARD', businessRevision: 2, recoveryRevision: 2, technicalRevision: 2 },
  });
});

test('T05 abort during real IndexedDB transaction rolls back first successful request', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('active');

    const settings = await window.dev02.prepare('player', 4);
    const before = await window.dev02.snapshot();
    const result = await window.dev02.execute(settings, 'abort');
    const after = await window.dev02.snapshot();
    return { before, after, result };
  });
  expect(evidence.result).toEqual({ error: 'TRANSACTION_ABORTED' });
  expect(evidence.after).toEqual(evidence.before);
});

test('T06 T and R increments, CAS-only replay and no-op without audit', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('draft');

    const initial = await window.dev02.token();
    const setting = await window.dev02.prepare('theme', 5);
    const technical = await window.dev02.execute(setting);
    const noOp = await window.dev02.execute(await window.dev02.prepare('theme', 6));
    const retry = await window.dev02.execute(setting);
    const draft = await window.dev02.execute(await window.dev02.prepare('draft', 7));
    const business = await window.dev02.execute(await window.dev02.prepare('player', 8));
    return { initial, technical, noOp, retry, draft, business, after: await window.dev02.snapshot() };
  });
  expect(evidence.initial).toMatchObject({ businessRevision: 1, recoveryRevision: 1, technicalRevision: 1 });
  expect(evidence.technical).toHaveProperty('result.revisions', { businessRevision: 1, recoveryRevision: 1, technicalRevision: 2 });
  expect(evidence.noOp).toHaveProperty('result.changed', false);
  expect(evidence.noOp).toHaveProperty('result.revisions.technicalRevision', 2);
  expect(evidence.retry).toHaveProperty('result.status', 'ALREADY_COMMITTED');
  expect(evidence.draft).toHaveProperty('result.revisions', { businessRevision: 1, recoveryRevision: 2, technicalRevision: 3 });
  expect(evidence.business).toHaveProperty('result.revisions', { businessRevision: 2, recoveryRevision: 3, technicalRevision: 4 });
  expect(evidence.after.data.auditEvents).toHaveLength(1);
  expect(evidence.after.data.settings?.[0]).toMatchObject({ value: 'DARK', revision: 2, lastWrite: { committedRevision: 2 } });
  expect(evidence.after.data.gameDrafts?.[0]).toMatchObject({ draftRevision: 2, lastWrite: { committedRevision: 2 } });
});

test('T06 maximum revision refuses the write without overflow', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('overflow');
    const before = await window.dev02.snapshot();
    const result = await window.dev02.execute(await window.dev02.prepare('player', 9));
    return { before, after: await window.dev02.snapshot(), result };
  });
  expect(evidence.result).toEqual({ error: 'REVISION_CONFLICT' });
  expect(evidence.after).toEqual(evidence.before);
});

test('T07 stale ROOT, setting and draft revision are distinct compare-and-swap failures', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('draft');

    const staleRoot = await window.dev02.prepare('player', 31);
    await window.dev02.execute(await window.dev02.prepare('player', 30));
    const root = await window.dev02.execute(staleRoot);
    const setting = await window.dev02.prepare('theme', 32);
    const staleSetting = await window.dev02.prepare('theme', 33);
    await window.dev02.execute(setting);
    const expected = await window.dev02.token();
    const before = await window.dev02.snapshot();
    const typed = await window.dev02.execute({ ...staleSetting, expected });
    const draft = await window.dev02.prepare('draft', 34);
    const staleDraft = await window.dev02.prepare('draft', 35);
    await window.dev02.execute(draft);
    const beforeDraft = await window.dev02.snapshot();
    const record = await window.dev02.execute({ ...staleDraft, expected: await window.dev02.token() });
    return { root, typed, record, before, beforeDraft, after: await window.dev02.snapshot() };
  });
  expect(evidence.root).toEqual({ error: 'REVISION_CONFLICT' });
  expect(evidence.typed).toEqual({ error: 'REVISION_CONFLICT' });
  expect(evidence.record).toEqual({ error: 'REVISION_CONFLICT' });
  expect(evidence.after).toEqual(evidence.beforeDraft);
  expect(evidence.before.data.settings).toEqual(evidence.after.data.settings);
});

test('T08 two tabs share one commit and one rejection under Web Locks', async ({ page, context }) => {
    await page.evaluate(async () => { await window.dev02.seed('active'); });
    const other = await context.newPage();
    await ready(other);
    const a = await page.evaluate(() => window.dev02.prepare('player', 10));
    const b = await other.evaluate(() => window.dev02.prepare('player', 11));
    expect(a.expected).toEqual(b.expected);
    const results = await Promise.all([
      page.evaluate((request) => window.dev02.execute(request), a), other.evaluate((request) => window.dev02.execute(request), b),
    ]);
    expect(results.filter((row) => 'result' in row)).toHaveLength(1);
    expect(results.filter((row) => 'error' in row)).toEqual([{ error: 'REVISION_CONFLICT' }]);
    const image = await page.evaluate(() => window.dev02.snapshot());
    expect(image.data.players).toHaveLength(1);
    expect(image.data.auditEvents).toHaveLength(1);
  });

test('T09 refuses V1 command before mutation', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('active');
    const before = await window.dev02.snapshot();
    const request = await window.dev02.prepare('player', 12);
    Object.assign(request.command, { contractVersion: 1 });
    return { before, result: await window.dev02.execute(request), after: await window.dev02.snapshot() };
  });
  expect(evidence.result).toEqual({ error: 'VALIDATION_FAILED' });
  expect(evidence.after).toEqual(evidence.before);
});

for (const variant of ['generation', 'epoch'] as const) {
  test(`T09 old ${variant} cannot write`, async ({ page }) => {
    const evidence = await page.evaluate(async (variant) => {
      await window.dev02.seed('active');

      const request = await window.dev02.prepare('player', 13);
      await window.dev02.patchRoot(variant);
      const before = await window.dev02.snapshot();
      return { before, result: await window.dev02.execute(request), after: await window.dev02.snapshot() };
    }, variant);
    expect(evidence.result).toEqual({ error: variant === 'generation' ? 'GENERATION_MISMATCH' : 'AUTHORITY_DENIED' });
    expect(evidence.before).toEqual(evidence.after);
  });
}

test('T10 exact receipt replay precedes stale CAS; changed hash or reused identity refuses', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('active');

    const first = await window.dev02.prepare('player', 14);
    await window.dev02.execute(first);
    const before = await window.dev02.snapshot();
    const retry = await window.dev02.execute(first);
    const changed = await window.dev02.signed({
      ...first.command, payload: { ...first.command.payload, displayName: 'Inny syntetyczny' },
    });
    const changedKey = await window.dev02.signed({ ...first.command, idempotencyKey: 'other-key' });
    const other = await window.dev02.prepare('player', 15);
    const sameKey = await window.dev02.signed({ ...other.command, idempotencyKey: first.command.idempotencyKey });
    return {
      retry, changed: await window.dev02.execute({ ...first, command: changed }),
      changedKey: await window.dev02.execute({ ...first, command: changedKey }),
      sameKey: await window.dev02.execute({ ...other, command: sameKey }),
      hash: first.command.commandHash,
      reordered: await window.dev02.hash({ ...first.command, payload: {
        ...Object.fromEntries(Object.entries(first.command.payload).reverse()),
      } } as typeof first.command),
      before, after: await window.dev02.snapshot(),
    };
  });
  expect(evidence.retry).toHaveProperty('result.status', 'ALREADY_COMMITTED');
  for (const result of [evidence.changed, evidence.changedKey, evidence.sameKey]) {
    expect(result).toEqual({ error: 'IDEMPOTENCY_CONFLICT' });
  }
  expect(evidence.hash).toBe(evidence.reordered);
  expect(evidence.after).toEqual(evidence.before);
});

test('T11 lost reply and real Chromium restart preserve exactly one receipt', async ({ page: fixturePage }, testInfo) => {
  expect(fixturePage.url()).toBe(route);
  const path = testInfo.outputPath('chromium-profile');
  const options = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const initial = await chromium.launchPersistentContext(path, options);
  const request = await (async () => {
    try {
      const page = await initial.newPage();
      await ready(page);
      const prepared = await page.evaluate(async () => {
        await window.dev02.seed('active');

        return window.dev02.prepare('player', 17);
      });
      // Only observe the durable state, deliberately discard the command result.
      const committed = await page.evaluate(async (prepared) => {
        await window.dev02.execute(prepared);
        return (await window.dev02.snapshot()).data.auditEvents?.length;
      }, prepared);
      expect(committed).toBe(1);
      return prepared;
    } finally { await initial.close(); }
  })();
  const restarted = await chromium.launchPersistentContext(path, options);
  try {
    const page = await restarted.newPage();
    await ready(page);
    const result = await page.evaluate((request) => window.dev02.execute(request), request);
    expect(result).toHaveProperty('result.status', 'ALREADY_COMMITTED');
    expect((await page.evaluate(() => window.dev02.snapshot())).data.players).toHaveLength(1);
    expect((await page.evaluate(() => window.dev02.snapshot())).data.auditEvents).toHaveLength(1);
  } finally { await restarted.close(); }
});

test('T11 bootstrap can cancel before MAIN and resume from a durable binding after reload', async ({ page }) => {
  expect(await page.evaluate(() => window.dev02.reserve())).toHaveProperty('result');
  const stale = await page.evaluate(() => window.dev02.preparation('INITIALIZE', 24));
  expect(await page.evaluate((p) => window.dev02.transition(p), stale)).toEqual({ result: 'LOCAL_PREPARED' });
  expect(await page.evaluate((p) => window.dev02.cancel(p), stale)).toHaveProperty('result');
  expect(await page.evaluate((p) => window.dev02.transition(p), stale)).toEqual({ error: 'AUTHORITY_DENIED' });

  const prepared = await page.evaluate(() => window.dev02.preparation('INITIALIZE', 25));
  expect(await page.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: 'LOCAL_PREPARED' });
  expect(await page.evaluate((p) => window.dev02.transition(p, { failMain: true }), prepared)).toEqual({ error: 'TRANSACTION_ABORTED' });
  expect(await page.evaluate(() => window.dev02.inspect())).toEqual({ result: 'LOCAL_PREPARED' });
  expect(await page.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: 'MAIN_COMMITTED' });
  await ready(page);
  expect(await page.evaluate(() => window.dev02.inspect())).toEqual({ result: 'MAIN_COMMITTED' });
  expect(await page.evaluate((p) => window.dev02.cancel(p), prepared)).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(await page.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: 'LOCAL_COMMITTED' });
  expect(await page.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: 'FINAL' });
  const before = await page.evaluate(() => window.dev02.snapshot());
  expect(before.data.auditEvents).toHaveLength(2);
  expect(before.data.ledgerTransactions).toEqual([]);
  expect(await page.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: 'FINAL' });
  expect(await page.evaluate(() => window.dev02.snapshot())).toEqual(before);
});

test('T11 existing branch crosses all five durable stages and remains recovery pending', async ({ page, context }) => {
  await page.evaluate(async () => { await window.dev02.seed('active'); });
  const saved = await page.evaluate(() => window.dev02.prepare('player', 26));
  const prepared = await page.evaluate(() => window.dev02.preparation('RESTORE', 27));
  expect(await page.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: 'ROOT_PREPARED' });
  const other = await context.newPage();
  await ready(other);
  expect(await other.evaluate((p) => window.dev02.execute(p), saved)).toEqual({ error: 'AUTHORITY_DENIED' });
  for (const stage of ['LOCAL_PREPARED', 'MAIN_COMMITTED', 'LOCAL_COMMITTED', 'FINAL']) {
    expect(await other.evaluate((p) => window.dev02.transition(p), prepared)).toEqual({ result: stage });
  }
  const image = await other.evaluate(() => window.dev02.snapshot());
  expect(image.data.metadata?.[0]).toMatchObject({ authorityStatus: 'RECOVERY_PENDING', transition: null });
  expect(image.data.auditEvents).toHaveLength(2);

});

test('T12 actual Web Lock blocks the other tab until released, absent API refuses transition', async ({ page, context }) => {
  await page.evaluate(async () => { await window.dev02.seed('active'); });
  const other = await context.newPage();
  await ready(other);
  const transition = await other.evaluate(() => window.dev02.preparation('RESTORE', 28));
  await page.evaluate(async () => {
    const lock = await window.dev02.lockName();
    await new Promise<void>((held) => {
      void navigator.locks.request(lock, async () => {
        held();
        await new Promise<void>((release) => window.addEventListener('release-dev02', () => release(), { once: true }));
      });
    });
  });
  const entered = other.evaluate((p) => window.dev02.transition(p), transition);
  await expect.poll(async () => (await page.evaluate(() => navigator.locks.query())).pending?.length).toBe(1);
  expect(await page.evaluate(async () => (await window.dev02.snapshot()).data.auditEvents?.length)).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event('release-dev02')));
  expect(await entered).toEqual({ result: 'ROOT_PREPARED' });
  await other.evaluate(() => window.dev02.disableLocks());
  expect(await other.evaluate((p) => window.dev02.transition(p), transition)).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(await other.evaluate(() => window.dev02.inspect())).toEqual({ result: 'ROOT_PREPARED' });
});

test('T12 without Web Locks refuses mutation; quota and stale preflight refuse safely', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    await window.dev02.seed('active');
    const request = await window.dev02.prepare('player', 29);
    const before = await window.dev02.snapshot();
    const unknown = await window.dev02.execute(request, 'preflight');
    const quote = {
      commandHash: request.command.commandHash, largestRecordBytes: 80, estimatedBackupBytes: 0,
      status: 'PASS' as const, availableStorageEstimateBytes: 110, requiredBytes: 100, reservedStorageBytes: 10,
      context: request.expected,
    };
    const stale = await window.dev02.execute(request, 'preflight', {
      ...quote,
      context: { ...request.expected, technicalRevision: request.expected.technicalRevision - 1 },
    });
    const wrongQuote = await window.dev02.execute(request, 'preflight', { ...quote, commandHash: '0'.repeat(64) });
    const overLimit = await window.dev02.execute(request, 'preflight', { ...quote, largestRecordBytes: 2 * 1024 ** 2 + 1 });
    const quota = await window.dev02.execute(request, 'quota');
    const unchanged = await window.dev02.snapshot();
    const success = await window.dev02.execute(request, 'preflight', quote);
    const second = await window.dev02.prepare('player', 30);
    const beforeDenied = await window.dev02.snapshot();
    window.dev02.disableLocks();
    const denied = await window.dev02.execute(second);
    const afterDenied = await window.dev02.snapshot();
    return { denied, beforeDenied, afterDenied, unknown, stale, wrongQuote, overLimit, quota, before, unchanged, success, wrongOrigin: await window.dev02.profile('PROD') };
  });
  expect(evidence.denied).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(evidence.afterDenied).toEqual(evidence.beforeDenied);
  expect(evidence.unknown).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(evidence.stale).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(evidence.wrongQuote).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(evidence.overLimit).toEqual({ error: 'BACKUP_LIMIT_EXCEEDED' });
  expect(evidence.quota).toEqual({ error: 'STORAGE_QUOTA_EXCEEDED' });
  expect(evidence.unchanged).toEqual(evidence.before);
  expect(evidence.success).toHaveProperty('result.status', 'COMMITTED');
  expect(evidence.wrongOrigin).toEqual({ error: 'AUTHORITY_DENIED' });
});

test('T12 safety gate refuses even a matching command', async ({ page }) => {
  const result = await page.evaluate(async () => {
    await window.dev02.seed('blocked');

    return window.dev02.execute(await window.dev02.prepare('player', 30));
  });
  expect(result).toEqual({ error: 'AUTHORITY_DENIED' });
});
