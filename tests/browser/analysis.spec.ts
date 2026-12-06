import { expect, test } from '@playwright/test';
import type {} from './game-harness';

test('F3 browser worker reads the current funded draft and returns a feasible drawing without writing', async ({ page }) => {
  await page.goto('/tests/browser/harness.html');
  await page.waitForFunction(() => Boolean(window.dev05));
  const result = await page.evaluate(async () => {
    await window.dev04.setup();
    await window.dev04.preparation();
    const before = await window.dev04.image();
    const { result, accepted, cancelled } = await window.dev05.solveStart();
    const after = await window.dev04.image();
    const reply = await window.dev04.doCommand({ type: 'ALLOCATION_ACCEPT', sessionId: window.dev04.ids.session, allocation: accepted });
    return { before, after, result, cancelled, reply, frozen: await window.dev04.image() };
  });
  expect(result.cancelled).toBe('AbortError');
  expect(result.after).toEqual(result.before);
  expect(result.reply).toMatchObject({ status: 'COMMITTED' });
  expect(result.frozen.ledgerEntries).toEqual(result.before.ledgerEntries);
  expect(result.frozen.chipMovements).toEqual(result.before.chipMovements);
  expect(result.result.status).toMatch(/^EXACT_/);
  expect(result.result.allocatedValues?.map(row => row.valueCents)).toEqual([1000, 1000]);
});
