import { expect, test } from '@playwright/test';
import type {} from './harness';

test('DEC-578 refuses the former financial writer even with a registered rule and capacity quote', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev02));
  const evidence = await page.evaluate(async () => {
    const dev = window.dev02;
    await dev.seedFinancial();
    await dev.lease();
    const before = await dev.snapshot();
    const command = await dev.financial.prepare(1);
    const results = [await dev.financial.execute(command), await dev.financial.execute(command, 'color')];
    const cr04 = await dev.financial.prepare(2, 'cr04');
    results.push(await dev.financial.execute(cr04));
    return { before, results, after: await dev.snapshot() };
  });
  expect(evidence.results).toEqual([
    { error: 'VALIDATION_FAILED', recordsWritten: 0 },
    { error: 'VALIDATION_FAILED', recordsWritten: 0 },
    { error: 'AUTHORITY_DENIED', recordsWritten: 0 },
  ]);
  expect(evidence.after).toEqual(evidence.before);
});
