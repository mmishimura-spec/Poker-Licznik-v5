import { chromium, expect, test } from '@playwright/test';
import type {} from './harness';

const route = 'http://localhost:5173/tests/browser/harness.html';

test.beforeEach(async ({ page }) => {
  await page.goto(route);
  await page.waitForFunction(() => Boolean(window.dev02));
  await page.evaluate(async () => {
    await window.dev02.seedFinancial();
    await window.dev02.lease();
  });
});

test('F11 real Dexie correction commits ledger, revision, receipt and ROOT once across reload', async ({ page }) => {
  const operation = await page.evaluate(() => window.dev02.financial.prepare(1));
  const evidence = await page.evaluate(async (operation) => ({
    before: await window.dev02.snapshot(),
    result: await window.dev02.financial.execute(operation),
    after: await window.dev02.snapshot(),
  }), operation);
  expect(evidence.result).toMatchObject({ result: { status: 'COMMITTED',
    revisions: { businessRevision: 2, recoveryRevision: 2, technicalRevision: 3 } }, recordsWritten: 6 });
  const { before, after } = evidence;
  expect(after.data.ledgerTransactions).toHaveLength(7);
  expect(after.data.ledgerTransactions).toEqual(expect.arrayContaining(before.data.ledgerTransactions!));
  expect(after.data.ledgerEntries).toEqual(expect.arrayContaining(before.data.ledgerEntries!));
  expect(after.data.ledgerEntries).toHaveLength(before.data.ledgerEntries!.length + 6);
  expect(after.data.gameRevisions).toEqual(expect.arrayContaining(before.data.gameRevisions!));
  expect(after.data.gameRevisions).toHaveLength(2);
  expect(after.data.chipMovements).toEqual(before.data.chipMovements);
  expect(after.data.auditEvents).toHaveLength(1);
  expect(after.data.auditEvents![0]).toMatchObject({ receipt: { kind: 'STANDARD', phase: 'FINAL', intentId: null } });
  expect(after.local).toEqual(before.local);
  const added = after.data.ledgerEntries!.filter((row: unknown) => !before.data.ledgerEntries!.some((old: unknown) =>
    (old as { id: string }).id === (row as { id: string }).id)) as { signedAmountCents: number }[];
  expect(added.map((row) => row.signedAmountCents)).toEqual([-200, 100, 100, 200, -50, -150]);
  await page.reload();
  await page.waitForFunction(() => Boolean(window.dev02));
  expect(await page.evaluate(() => window.dev02.snapshot())).toEqual(after);
  expect(await page.evaluate((operation) => window.dev02.financial.execute(operation), operation))
    .toMatchObject({ result: { status: 'ALREADY_COMMITTED' }, recordsWritten: 0 });
  expect(await page.evaluate(() => window.dev02.snapshot())).toEqual(after);
});

for (const [fault, code] of [['abort', 'TRANSACTION_ABORTED'], ['quota', 'STORAGE_QUOTA_EXCEEDED']] as const) {
  test(`F11/F12 ${fault} during audit rolls back six preceding IndexedDB ledger writes`, async ({ page }) => {
    const evidence = await page.evaluate(async (fault) => {
      const command = await window.dev02.financial.prepare(1);
      const before = await window.dev02.snapshot();
      const refused = await window.dev02.financial.execute(command, fault);
      window.dev02.close();
      const after = await window.dev02.snapshot();
      const retry = await window.dev02.financial.execute(command);
      return { before, refused, after, retry, committed: await window.dev02.snapshot() };
    }, fault);
    expect(evidence.refused).toEqual({ error: code, recordsWritten: 6 });
    expect(evidence.after).toEqual(evidence.before);
    expect(evidence.retry).toMatchObject({ result: { status: 'COMMITTED' }, recordsWritten: 6 });
    expect(evidence.committed.data.auditEvents).toHaveLength(1);
  });
}

test('F11 Web Lock serializes simultaneous corrections; stale CAS loses without ledger writes', async ({ page, context }) => {
  const second = await context.newPage();
  await second.goto(route);
  await second.waitForFunction(() => Boolean(window.dev02));
  const first = await page.evaluate(() => window.dev02.financial.prepare(1));
  const losing = await second.evaluate(() => window.dev02.financial.prepare(2));
  const results = await Promise.all([
    page.evaluate((input) => window.dev02.financial.execute(input), first),
    second.evaluate((input) => window.dev02.financial.execute(input), losing),
  ]);
  expect(results).toEqual(expect.arrayContaining([
    expect.objectContaining({ result: expect.objectContaining({ status: 'COMMITTED' }), recordsWritten: 6 }),
    { error: 'REVISION_CONFLICT', recordsWritten: 0 },
  ]));
  const after = await page.evaluate(() => window.dev02.snapshot());
  expect(after.data.auditEvents).toHaveLength(1);
  expect(after.data.ledgerTransactions).toHaveLength(7);
});

test('F12 stale or missing preflight, unknown space, undersized quote and unregistered handler preserve all tables', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    const before = await window.dev02.snapshot();
    const command = await window.dev02.financial.prepare(1);
    const results = [];
    for (const fault of ['stale', 'missing', 'unknown', 'short', 'unregistered'] as const) {
      results.push(await window.dev02.financial.execute(command, fault));
    }
    const cr04 = await window.dev02.financial.prepare(2, 'cr04');
    results.push(await window.dev02.financial.execute(cr04));
    return { before, results, after: await window.dev02.snapshot() };
  });
  expect(evidence.results).toEqual([
    'AUTHORITY_DENIED', 'AUTHORITY_DENIED', 'STORAGE_QUOTA_EXCEEDED', 'BACKUP_LIMIT_EXCEEDED', 'AUTHORITY_DENIED', 'AUTHORITY_DENIED',
  ].map((error) => ({ error, recordsWritten: 0 })));
  expect(evidence.after).toEqual(evidence.before);
});

test('F11 restart of Chromium recovers receipt after losing the reply', async ({ page }, testInfo) => {
  expect(page.url()).toBe(route);
  const path = testInfo.outputPath('financial-profile');
  const options = process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {};
  const initial = await chromium.launchPersistentContext(path, options);
  const result = await (async () => {
    try {
      const current = await initial.newPage();
      await current.goto(route);
      await current.waitForFunction(() => Boolean(window.dev02));
      const operation = await current.evaluate(async () => {
        await window.dev02.seedFinancial();
        await window.dev02.lease();
        const operation = await window.dev02.financial.prepare(1);
        await window.dev02.financial.execute(operation);
        return operation;
      });
      const snapshot = await current.evaluate(() => window.dev02.snapshot());
      expect(snapshot.data.auditEvents).toHaveLength(1);
      return { operation, snapshot };
    } finally { await initial.close(); }
  })();
  const restarted = await chromium.launchPersistentContext(path, options);
  try {
    const current = await restarted.newPage();
    await current.goto(route);
    await current.waitForFunction(() => Boolean(window.dev02));
    expect(await current.evaluate(() => window.dev02.snapshot())).toEqual(result.snapshot);
    expect(await current.evaluate((operation) => window.dev02.financial.execute(operation), result.operation))
      .toMatchObject({ result: { status: 'ALREADY_COMMITTED' }, recordsWritten: 0 });
    expect(await current.evaluate(() => window.dev02.snapshot())).toEqual(result.snapshot);
  } finally { await restarted.close(); }
});

test('F09/F11 Dexie writer refuses a correction with the right cents and the wrong colors', async ({ page }) => {
  const evidence = await page.evaluate(async () => {
    const operation = await window.dev02.financial.prepare(1);
    const before = await window.dev02.snapshot();
    const result = await window.dev02.financial.execute(operation, 'color');
    return { before, result, after: await window.dev02.snapshot() };
  });
  expect(evidence.result).toEqual({ error: 'VALIDATION_FAILED', recordsWritten: 0 });
  expect(evidence.after).toEqual(evidence.before);
});
