import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type {} from './game-harness';
import { goTo } from '../pre-opening-ui';

// UI-02A: class A evidence for the writer lease (UI2-01) and class B evidence for abandoning a correction (UI2-02).
// Data are synthetic; the harness seeds the TEST database of this isolated Chromium profile.
const harness = '/tests/browser/harness.html';
test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

type Row = Record<string, unknown>;
async function seed(page: Page, mode: 'open' | 'settled') {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async (settle) => {
    const dev = window.dev04;
    await dev.setup();
    if (settle) { await dev.settled(); await dev.cashControl('AFTER_GAME', 2300, dev.ids.session); }
  }, mode === 'settled');
}
// The harness holds a 5-minute lease of its own owner; the UI starts after it has expired.
async function openUi(page: Page) {
  await page.clock.install({ time: Date.now() + 6 * 60_000 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Włącz zapis' }).click();
  await expect(page.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
}
async function dump(page: Page): Promise<Record<string, Row[]>> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('poker-licznik-v5-test');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, names = Array.from(db.objectStoreNames), out: Record<string, unknown[]> = {};
      const tx = db.transaction(names, 'readonly');
      for (const name of names) { const all = tx.objectStore(name).getAll(); all.onsuccess = () => { out[name] = all.result; }; }
      tx.oncomplete = () => { db.close(); resolve(out as never); };
      tx.onerror = () => reject(tx.error);
    };
  }));
}
async function root(page: Page) {
  const rows = (await dump(page)).metadata!;
  return rows.find((row) => 'writerFencingToken' in row) as { writerFencingToken: number; technicalRevision: number;
    businessRevision: number; lease: { ownerId: string; expiresAt: string } | null; activeDraftId: string | null };
}
async function visibility(page: Page, state: 'visible' | 'hidden') {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}
const financial = (image: Record<string, Row[]>) => JSON.stringify(['ledgerTransactions', 'ledgerEntries', 'chipMovements',
  'gameRevisions', 'cashReconciliations', 'operationIntents'].map((name) => image[name]));

test('A: a visible tab renews its own live lease for 3 hours of controlled time and keeps the fence', async ({ page }) => {
  test.setTimeout(120_000);
  await seed(page, 'open');
  await openUi(page);
  const start = await root(page);
  for (let minute = 0; minute < 180; minute++) {
    await page.clock.runFor(60_000);
    await expect.poll(async () => Date.parse((await root(page)).lease!.expiresAt) - await page.evaluate(() => Date.now()),
      { timeout: 5_000 }).toBeGreaterThan(110_000);
  }
  const after = await root(page);
  expect(after.writerFencingToken).toBe(start.writerFencingToken);
  expect(after.businessRevision).toBe(start.businessRevision);
  expect(after.technicalRevision).toBeGreaterThanOrEqual(start.technicalRevision + 18);
  await expect(page.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
  await goTo(page, 'Gracze');
  await page.getByLabel('Imię lub pseudonim').fill('Ewa');
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  const players = (await dump(page)).players!.filter((row) => row.displayName === 'Ewa');
  expect(players).toHaveLength(1);
});

test('A: a hidden tab does not renew; after expiry nothing is sent and only an explicit enable takes a new fence', async ({ page }) => {
  await seed(page, 'open');
  await openUi(page);
  const start = await root(page);
  await visibility(page, 'hidden');
  await page.clock.runFor(11 * 60_000);
  expect((await root(page)).lease!.expiresAt).toBe(start.lease!.expiresAt);
  await visibility(page, 'visible');
  await expect(page.getByText('Zapis na tej karcie wygasł. Włącz zapis, aby kontynuować.')).toBeVisible();
  expect((await root(page)).writerFencingToken).toBe(start.writerFencingToken);
  const before = await dump(page);
  await goTo(page, 'Gracze');
  await expect(page.getByRole('button', { name: 'Dodaj gracza' })).toBeDisabled();
  await page.getByRole('button', { name: 'Włącz zapis' }).click();
  await expect(page.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
  const retaken = await root(page);
  expect(retaken.writerFencingToken).toBe(start.writerFencingToken + 1);
  expect(retaken.businessRevision).toBe(start.businessRevision);
  expect((await dump(page)).auditEvents).toEqual(before.auditEvents);
});

test('A: an expired lease is refused before any envelope is built and leaves the database unchanged', async ({ page }) => {
  await seed(page, 'open');
  await openUi(page);
  await goTo(page, 'Gracze');
  await page.getByLabel('Imię lub pseudonim').fill('Ewa');
  // Expiry between rendering and the tap: the 15-second check has not yet run.
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 11 * 60_000; });
  const before = await dump(page);
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await expect(page.getByRole('alert')).toContainText('Zapis na tej karcie wygasł. Nic nie wysłano.');
  expect(await dump(page)).toEqual(before);
});

test('A: a competing tab cannot take a live lease, and the first tab never retakes a lost lease', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 } });
  try {
    const first = await context.newPage();
    await seed(first, 'open');
    const start = Date.now() + 6 * 60_000;
    await first.clock.install({ time: start });
    await first.goto('/');
    await first.getByRole('button', { name: 'Włącz zapis' }).click();
    await expect(first.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
    const owned = await root(first);
    const second = await context.newPage();
    await second.clock.install({ time: start });
    await second.goto('/');
    await second.getByRole('button', { name: 'Włącz zapis' }).click();
    await expect(second.getByRole('alert')).toHaveText('Brak uprawnienia do zapisu lub aktywna blokada. Sprawdź stan instalacji.');
    expect((await root(first)).lease).toEqual(owned.lease);

    await visibility(first, 'hidden');
    await first.clock.runFor(11 * 60_000);
    await second.clock.runFor(11 * 60_000);
    await second.getByRole('button', { name: 'Włącz zapis' }).click();
    await expect(second.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
    const taken = await root(second);
    expect(taken.writerFencingToken).toBe(owned.writerFencingToken + 1);
    expect(taken.lease!.ownerId).not.toBe(owned.lease!.ownerId);

    await visibility(first, 'visible');
    await first.clock.runFor(60_000);
    await expect(first.getByText('Tryb odczytu. Przejmij zapis na tej karcie.')).toBeVisible();
    expect((await root(first)).lease).toEqual(taken.lease);
  } finally { await context.close(); }
});

test('A: expiry during a physical intent keeps the plan and observations; the re-enabled tab confirms and books once', async ({ page }) => {
  await seed(page, 'open');
  await openUi(page);
  await goTo(page, 'Kasetka');
  const stock = page.getByRole('button', { name: 'Przygotuj zmianę zapasu' }).locator('xpath=ancestor::form');
  await stock.getByLabel('Czerwony').fill('7');
  await stock.getByLabel('Uzasadnienie zmiany').fill('Dodatkowe żetony syntetyczne');
  await stock.getByRole('button', { name: 'Przygotuj zmianę zapasu' }).click();
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  const prepared = await dump(page);
  await visibility(page, 'hidden');
  await page.clock.runFor(11 * 60_000);
  await visibility(page, 'visible');
  await expect(page.getByText('Zapis na tej karcie wygasł. Włącz zapis, aby kontynuować.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Potwierdź wykonanie planu' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Nie wykonano żadnego ruchu' })).toBeDisabled();
  expect(await dump(page)).toEqual(prepared);
  await page.getByRole('button', { name: 'Włącz zapis' }).click();
  await page.getByLabel('Potwierdzam pełne wykonanie wskazanego planu.').check();
  await page.getByRole('button', { name: 'Potwierdź wykonanie planu' }).click();
  await page.getByRole('button', { name: 'Zatwierdź zapis w księdze' }).click();
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toHaveCount(0);
  const done = await dump(page);
  const added = done.chipMovements!.filter((row) => row.quantity === 7);
  expect(added).toHaveLength(1);
  expect(done.operationIntents!.filter((row) => row.status === 'COMMITTED' && row.operationType === 'CHIP_STOCK_CHANGE')).toHaveLength(1);
  await expect(page.getByRole('row', { name: /Czerwony 307/ })).toBeVisible();
});

test('B: abandoning a correction releases its draft without changing finances and unblocks ready and a new game', async ({ page }) => {
  test.setTimeout(60_000);
  await seed(page, 'settled');
  await openUi(page);
  const startCorrection = async () => {
    await goTo(page, 'Historia');
    await page.getByText(/^Gra 1 ·/).click();
    await page.getByRole('button', { name: 'Koryguj datę' }).locator('xpath=ancestor::form').getByLabel('Uzasadnienie').fill('Sprawdzenie daty');
    await page.getByRole('button', { name: 'Koryguj datę' }).click();
    await expect(page.getByRole('button', { name: 'Porzuć korektę' })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Rozpoczęto korektę zakończonej gry.');
  };
  const abandon = async () => {
    const before = await dump(page);
    await goTo(page, 'Historia');
    await page.getByRole('button', { name: 'Porzuć korektę' }).click();
    await expect(page.getByLabel('Uzasadnienie porzucenia korekty')).toBeFocused();
    await page.getByLabel('Uzasadnienie porzucenia korekty').fill('Data była prawidłowa');
    await page.getByRole('button', { name: 'Porzuć korektę' }).click();
    await expect(page.getByRole('button', { name: 'Porzuć korektę' })).toHaveCount(0);
    const after = await dump(page);
    expect(financial(after)).toBe(financial(before));
    expect(after.games).toEqual(before.games);
    expect(after.gameDrafts).toEqual([]);
    expect((await root(page)).activeDraftId).toBeNull();
    const added = after.auditEvents!.filter((row) => !before.auditEvents!.some((old) => JSON.stringify(old) === JSON.stringify(row)));
    expect(added.map((row) => (row.payload as Row).action)).toEqual(['CORRECTION_CANCELLED']);
    expect((added[0]!.payload as Row).reason).toBe('Data była prawidłowa');
  };
  await startCorrection();
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await expect(page.getByRole('alert')).toHaveText('Brak uprawnienia do zapisu lub aktywna blokada. Sprawdź stan instalacji.');
  await abandon();
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await expect(page.getByRole('button', { name: 'Przygotuj grę' })).toBeVisible();

  await page.getByRole('button', { name: 'Kontrola przed grą' }).click();
  await page.getByLabel('Policzona gotówka (zł)').fill('23');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
  await expect(page.getByRole('button', { name: 'Kontrola przed grą' })).toBeVisible();
  await startCorrection();
  await goTo(page, 'Rozgrywka');
  // From READY the corrected game is shown again; a new game cannot be prepared until the draft is closed.
  await expect(page.getByRole('button', { name: 'Przygotuj grę' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await expect(page.getByRole('alert')).toHaveText('Brak uprawnienia do zapisu lub aktywna blokada. Sprawdź stan instalacji.');
  await abandon();
  // CORRECTION_START binds the corrected game as active; after CORRECTION_CANCEL the operator returns to ready again.
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await page.getByRole('button', { name: 'Przygotuj grę' }).click();
  await expect(page.getByRole('heading', { name: 'Skład i wpisowe' })).toBeVisible();
});

test('B: the domain refuses SESSION_CREATE during a correction and accepts it after CORRECTION_CANCEL', async ({ page }) => {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup(); await dev.settled(); await dev.cashControl('AFTER_GAME', 2300, ids.session);
    await dev.doCommand({ type: 'COMPLETED_RETURN_READY', gameId: ids.game });
    await dev.cashControl('BEFORE_GAME', 2300);
    const base = (await dev.image()).games![0] as { currentRevisionId: string };
    await dev.doCommand({ type: 'CORRECTION_START', gameId: ids.game, baseRevisionId: base.currentRevisionId, mode: 'METADATA_ONLY', reason: 'Sprawdzenie' });
    const create = { type: 'SESSION_CREATE', gameDate: '2026-12-05', gameId: crypto.randomUUID(), sessionId: crypto.randomUUID() };
    const refused = await dev.execute(await dev.prepare(create));
    const before = await dev.image();
    await dev.doCommand({ type: 'CORRECTION_CANCEL', gameId: ids.game, reason: 'Porzucona' });
    const after = await dev.image();
    const accepted = await dev.execute(await dev.prepare(create));
    return { refused, accepted: 'status' in accepted ? accepted.status : accepted,
      unchanged: ['ledgerTransactions', 'ledgerEntries', 'chipMovements', 'gameRevisions', 'games'].every((name) =>
        JSON.stringify(before[name]) === JSON.stringify(after[name])) };
  });
  expect(result.refused).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.unchanged).toBe(true);
  expect(result.accepted).toBe('COMMITTED');
});
