import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type {} from './game-harness';
import { goTo } from '../pre-opening-ui';

// UI-02C (UI2-06, UI2-07, build metadata). Class B: one complete synthetic 8-player game through the UI with an independent
// settlement oracle; class C: iPad portrait/landscape views and metadata. Only synthetic data in the isolated TEST profile.
const harness = '/tests/browser/harness.html';
test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });
const names = ['Alicja', 'Robert', 'Celina', 'Dawid', 'Ewa', 'Filip', 'Gosia', 'Henryk'];
const red = 5, blue = 10;

type Row = Record<string, unknown>;
async function dump(page: Page): Promise<Record<string, Row[]>> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('poker-licznik-v5-test');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, stores = Array.from(db.objectStoreNames), out: Record<string, unknown[]> = {};
      const tx = db.transaction(stores, 'readonly');
      for (const name of stores) { const all = tx.objectStore(name).getAll(); all.onsuccess = () => { out[name] = all.result; }; }
      tx.oncomplete = () => { db.close(); resolve(out as never); };
      tx.onerror = () => reject(tx.error);
    };
  }));
}
async function table(page: Page) {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => { await window.dev04.setup(false, { players: 8, reserveCents: 1000, stock: 2000 }); });
  await page.goto('/');
  await expect(page.getByText('Otwieranie lokalnej bazy…')).toHaveCount(0);
}
const sheet = (page: Page) => page.getByRole('heading', { name: 'Wykonaj czynność fizyczną' });
async function executePlan(page: Page) {
  await expect(sheet(page)).toBeVisible();
  await page.getByLabel('Potwierdzam pełne wykonanie wskazanego planu.').check();
  await page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' }).click();
  await expect(sheet(page)).toHaveCount(0);
  // The success banner is transient (a following automatic step may replace it); wait for the writer to be idle.
  await expect(page.getByText('Przetwarzanie…')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('alert')).toHaveCount(0);
}
const stage = (page: Page) => page.getByRole('region', { name: 'Przebieg gry' });
async function expectStage(page: Page, name: string, next: RegExp) {
  await expect(stage(page).locator('[aria-current="step"]')).toContainText(name);
  await expect(stage(page).getByRole('note')).toContainText(next);
}
async function inGame(page: Page) {
  await goTo(page, 'Kasetka');
  const read = async (color: string) => Number(await page.getByRole('row', { name: new RegExp('^' + color) }).getByRole('cell').nth(3).innerText());
  const result = { red: await read('Czerwony'), blue: await read('Niebieski') };
  await goTo(page, 'Rozgrywka');
  return result;
}
// Class C: iPad portrait and landscape at the same state, no horizontal overflow, screenshots as evidence.
async function views(page: Page, path: string) {
  for (const [width, height] of [[1180, 820], [820, 1180]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    await page.screenshot({ path: `${path}-${width}x${height}.png`, fullPage: true });
  }
}
async function fillAll(locator: Locator, values: string[]) {
  for (const [i, field] of (await locator.all()).entries()) await field.fill(values[i]!);
}

test('B: full synthetic 8-player game — stages, buy-ins, card actions, per-participant counting, settlement oracle', async ({ context, page }, info) => {
  test.setTimeout(180_000);
  await table(page);
  // SIMPLIFY-UX: no routine cash count (UX-23 R2); one table, one durable deal plan, one confirmation (UX-24–29).
  await expect(page.getByRole('note').filter({ hasText: 'Następna czynność' })).toContainText('Zaznacz graczy, wpisz wpłaty');
  for (const name of names) await page.getByLabel('Gra: ' + name).check();
  await page.getByRole('button', { name: 'Rozdziel żetony' }).click();
  await expect(page.getByRole('heading', { name: 'Rozdaj żetony i przyjmij wpłaty' })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('table.deal tbody tr')).toHaveCount(8);
  await page.getByLabel('Potwierdzam, że wszystkie wpłaty przyjęto, a żetony wydano zgodnie z tabelą.').check();
  await page.getByRole('button', { name: 'Zatwierdź rozdanie' }).click();
  await expectStage(page, 'Gra', /karcie uczestnika/);
  await expect(page.getByRole('heading', { name: /8 aktywnych/ })).toBeVisible();

  // Card actions. Rebuy 5,00 zł in cash for Alicja through the solver and the shared plan sheet.
  await page.getByRole('button', { name: 'Akcje · Alicja' }).click();
  await views(page, info.outputPath('ui-02c-game-actions'));
  await page.getByLabel('Kwota dokupienia (zł)').fill('5');
  await page.getByRole('button', { name: 'Przygotuj dokupienie' }).click();
  await executePlan(page);
  // Exchange for Robert: 1 × Niebieski in, 2 × Czerwony out.
  await page.getByRole('button', { name: 'Akcje · Robert' }).click();
  await page.getByRole('tab', { name: 'Wymiana' }).click();
  const exchange = page.getByRole('button', { name: 'Przygotuj wymianę' }).locator('xpath=ancestor::form');
  await exchange.getByLabel('Niebieski').first().fill('1');
  await exchange.getByLabel('Czerwony').nth(1).fill('2');
  await exchange.getByRole('button', { name: 'Przygotuj wymianę' }).click();
  await executePlan(page);
  // Partial return for Celina: 2 × Czerwony (issued in the exchange, so surely on the table) to her reserve; she stays active.
  await page.getByRole('button', { name: 'Akcje · Celina' }).click();
  await page.getByRole('tab', { name: 'Zwrot żetonów' }).click();
  const back = page.getByRole('button', { name: 'Przygotuj zwrot do rezerwy' }).locator('xpath=ancestor::form');
  await back.getByLabel('Czerwony').fill('2');
  await back.getByLabel('Celina zgadza się na zwrot żetonów do rezerwy.').check();
  await back.getByRole('button', { name: 'Przygotuj zwrot do rezerwy' }).click();
  await executePlan(page);
  // Dawid leaves without chips (≥ 3 active): atomic exit, no physical plan; no rejoin or rebuy afterwards.
  await page.getByRole('button', { name: 'Akcje · Dawid' }).click();
  await page.getByRole('tab', { name: 'Zakończenie udziału' }).click();
  await page.getByLabel('Dawid zdecydował o zakończeniu udziału.').check();
  await page.getByLabel('Potwierdzam, że Dawid nie ma żadnych żetonów.').check();
  await page.getByRole('button', { name: 'Zakończ udział bez żetonów' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  await expect(page.getByText(/^Zakończył udział/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Akcje · Dawid' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /7 aktywnych/ })).toBeVisible();
  // Cancellation stays under “Więcej akcji” and is refused after a return or exit (DEC-580/582).
  await page.getByText('Więcej akcji').click();
  await expect(page.getByText('Anulowanie jest niedostępne po zwrocie lub trwałym zakończeniu udziału.')).toBeVisible();

  // Counting, offline from here on.
  const chips = await inGame(page);
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Rozpocznij podliczanie' }).click();
  await expectStage(page, 'Podliczanie', /Policz żetony uczestników: 0 z 7/);
  const active = names.filter(name => name !== 'Dawid');
  const share = { red: Math.floor(chips.red / 7), blue: Math.floor(chips.blue / 7) };
  const counts = active.map((_, i) => i < 6 ? share : { red: chips.red - 6 * share.red, blue: chips.blue - 6 * share.blue });
  const fields = (name: string) => page.getByRole('textbox', { name: new RegExp('^' + name + ' · ') });
  for (let i = 0; i < 3; i++) await fillAll(fields(active[i]!), [String(counts[i]!.red), String(counts[i]!.blue)]);
  await fields(active[3]!).first().fill(String(counts[3]!.red));
  await page.getByRole('button', { name: 'Zapisz szkic liczenia' }).click();
  await expect(page.getByText(/Policzono 3 z 7 uczestników/)).toBeVisible();
  await expect(page.getByText('Przetwarzanie…')).toHaveCount(0);
  // Restart: the draft is restored, the empty field is missing data (null), not zero. The dev server cannot serve a reload
  // offline (no service worker in dev), so the document reloads online and continues offline; offline start is PWA evidence.
  await context.setOffline(false);
  await page.reload();
  await context.setOffline(true);
  await expect(page.getByText(/Policzono 3 z 7 uczestników/)).toBeVisible();
  await expect(fields(active[3]!).nth(1)).toHaveValue('');
  await expect(page.locator('legend', { hasText: active[3]! })).toContainText('brak: Niebieski');
  await expect(page.getByRole('button', { name: 'Przygotuj rozliczenie zapisanego szkicu' })).toBeDisabled();
  await expect(page.getByText('Rozliczenie będzie dostępne po policzeniu wszystkich uczestników.')).toBeVisible();
  await views(page, info.outputPath('ui-02c-counting'));
  for (let i = 3; i < 7; i++) await fillAll(fields(active[i]!), [String(counts[i]!.red), String(counts[i]!.blue)]);
  await page.getByRole('button', { name: 'Zapisz szkic liczenia' }).click();
  await expect(page.getByText(/Policzono 7 z 7 uczestników/)).toBeVisible();
  // AS07 UX-07: a complete count of every participant opens settlement without a routine colour inventory.
  await expectStage(page, 'Rozliczenie', /Przygotuj rozliczenie/);
  await expect(page.getByText('Przetwarzanie…')).toHaveCount(0);
  const before = await dump(page);
  await page.getByLabel('Potwierdzam zapisane liczby każdego uczestnika.').check();
  await page.getByRole('button', { name: 'Przygotuj rozliczenie zapisanego szkicu' }).click();
  await expectStage(page, 'Rozliczenie', /plan rozliczenia/);
  await executePlan(page);
  await expect(page.getByRole('heading', { name: 'Start gry i wpłaty' })).toBeVisible();
  const after = await dump(page);

  // Independent oracle (DEC-580): result = final chips + returns − buy-ins − rebuys, from the inputs of this test only.
  const paid = Object.fromEntries(names.map(name => [name, 1000 + (name === 'Alicja' ? 500 : 0)]));
  const returned = Object.fromEntries(names.map(name => [name, name === 'Celina' ? 2 * red : 0]));
  const final = Object.fromEntries(names.map(name => {
    const i = active.indexOf(name);
    return [name, i < 0 ? 0 : counts[i]!.red * red + counts[i]!.blue * blue];
  }));
  const expected = Object.fromEntries(names.map(name => [name, final[name]! + returned[name]! - paid[name]!]));
  expect(Object.values(expected).reduce((a, b) => a + b, 0)).toBe(0);
  const game = after.games!.find(row => row.origin === 'OPERATIONAL') as { currentRevisionId: string; status: string };
  expect(game.status).toBe('COMPLETED');
  const revision = after.gameRevisions!.find(row => row.id === game.currentRevisionId) as { snapshot: { participants: {
    playerNameSnapshot: string; netResultCents: number; totalContributionCents: number }[] } };
  expect(Object.fromEntries(revision.snapshot.participants.map(row => [row.playerNameSnapshot, row.netResultCents]))).toEqual(expected);
  expect(Object.fromEntries(revision.snapshot.participants.map(row => [row.playerNameSnapshot, row.totalContributionCents]))).toEqual(paid);
  // Double entry over every transaction booked by the settlement step.
  const entries = after.ledgerEntries!.filter(row => !before.ledgerEntries!.some(old => old.id === row.id)) as
    { transactionId: string; signedAmountCents: number }[];
  const sums = new Map<string, number>();
  for (const row of entries) sums.set(row.transactionId, (sums.get(row.transactionId) ?? 0) + row.signedAmountCents);
  expect([...sums.values()].every(sum => sum === 0)).toBe(true);
  // AS07 T2: no routine inventory and no fictitious proof; every colour leaves IN_GAME; the settlement records inventoryId=null.
  expect(after.chipInventories).toEqual(before.chipInventories);
  const settled = after.auditEvents!.filter(row => (row as { payload: { action: string } }).payload.action === 'SESSION_SETTLED');
  expect(settled).toHaveLength(1);
  expect((settled[0] as { payload: { inventoryId: unknown } }).payload.inventoryId).toBeNull();
  expect(after.auditEvents!.filter(row => (row as { payload: { action: string } }).payload.action === 'CHIP_INVENTORY_COMPLETED'))
    .toHaveLength(before.auditEvents!.filter(row => (row as { payload: { action: string } }).payload.action === 'CHIP_INVENTORY_COMPLETED').length);

  // UX-23 R2: no cash count after the settlement; the view returns to readiness with the same players proposed.
  await expect(page.getByText('Przetwarzanie…')).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Start gry i wpłaty' })).toBeVisible();
  for (const name of names.filter(row => row !== 'Dawid')) await expect(page.getByLabel('Gra: ' + name)).toBeChecked();
  await goTo(page, 'Historia');
  await page.getByText(/^Gra 1 ·/).click();
  for (const name of names) await expect(page.getByRole('row', { name: new RegExp('^' + name + ' ') })).toBeVisible();
  await context.setOffline(false);
});

test('B: DEC-581/582 with two active participants — full return and exit are routed to the standard settlement', async ({ page }) => {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => { const dev = window.dev04; await dev.setup(); await dev.start(); });
  await page.goto('/');
  await page.getByRole('button', { name: 'Akcje · Alicja' }).click();
  await page.getByRole('tab', { name: 'Zakończenie udziału' }).click();
  await expect(page.getByText('Przy dwóch aktywnych uczestnikach zakończenie udziału prowadzi do standardowego rozliczenia gry.')).toBeVisible();
  const before = await dump(page);
  await page.getByLabel('Alicja zdecydował o zakończeniu udziału.').check();
  await page.getByLabel('Potwierdzam, że Alicja nie ma żadnych żetonów.').check();
  await page.getByRole('button', { name: 'Zakończ udział bez żetonów' }).click();
  await expect(page.getByRole('alert')).toHaveText('Ten zwrot wymaga standardowego rozliczenia. Wybierz rozpoczęcie podliczania.');
  expect((await dump(page)).gameParticipants).toEqual(before.gameParticipants);
  // The refused action keeps the sheet open with its context; the operator switches to another action.
  await page.getByRole('tab', { name: 'Zwrot żetonów' }).click();
  await page.getByLabel('Rodzaj zwrotu').selectOption('FULL');
  await page.getByRole('button', { name: 'Przygotuj zwrot do rezerwy' }).locator('xpath=ancestor::form').getByLabel('Czerwony').fill('100');
  await page.getByLabel('Alicja zgadza się na zwrot żetonów do rezerwy.').check();
  await page.getByRole('button', { name: 'Przygotuj zwrot do rezerwy' }).click();
  await expect(page.getByRole('alert')).toHaveText('Ten zwrot wymaga standardowego rozliczenia. Wybierz rozpoczęcie podliczania.');
  const after = await dump(page);
  expect(after.operationIntents).toEqual(before.operationIntents);
  expect(after.ledgerEntries).toEqual(before.ledgerEntries);
});

test('C: build metadata — release label under the name (rail and mobile header), details in Ustawienia, real commit or none', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('version')).toHaveText(/^5\.0\.0-test\.6/);
  const head = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return null; } })();
  await goTo(page, 'Ustawienia');
  const tile = page.getByRole('heading', { name: 'Wersja aplikacji' }).locator('xpath=ancestor::section[1]');
  await expect(tile).toContainText('5.0.0-test.6');
  await expect(tile).toContainText('TEST');
  await expect(tile).toContainText('Kontrakt poleceńv2');
  await expect(tile).toContainText('Silnik5.0.0');
  await expect(tile).toContainText('Pakiet techniczny0.1.0');
  if (head) await expect(tile).toContainText(head);
  else await expect(tile).toContainText('nieznany — kompilacja bez identyfikatora');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('mobile-version')).toBeVisible();
  await expect(page.getByTestId('mobile-version')).toHaveText(/^5\.0\.0-test\.6/);
});

test('C: iPad portrait and landscape — stage guide, participant cards, action sheet and counting without horizontal overflow', async ({ page }, info) => {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => { const dev = window.dev04; await dev.setup(false, { players: 8, reserveCents: 1000, stock: 2000 }); });
  await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.cashControl('BEFORE_GAME', 8000);
    await dev.doCommand({ type: 'SESSION_CREATE', gameId: ids.game, sessionId: ids.session, gameDate: '2026-12-09' });
    const players = (await dev.image()).players as { id: string }[];
    for (const player of players) await dev.doCommand({ type: 'SESSION_PLAYER_ADD', playerId: player.id, sessionId: ids.session });
  });
  await page.goto('/');
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  for (const [width, height] of [[820, 1180], [1180, 820]] as const) {
    await page.setViewportSize({ width, height });
    await expect(stage(page)).toBeVisible();
    expect(await overflow()).toBe(false);
    await page.screenshot({ path: info.outputPath(`ui-02c-preparation-${width}x${height}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await overflow()).toBe(false);
});

// UI-02C-REVIEW: targeted regressions. Stale inventory after a later chip movement, unsaved counting fields before settlement,
// and the stage note after a restart with a prepared settlement (no repetition of the physical step).
test('B: review — open inventory, unsaved counting fields and settlement restart guidance', async ({ page }) => {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => {
    const dev = window.dev04, { session: sessionId, alice, red } = dev.ids;
    await dev.setup(); await dev.start();
    await dev.doCommand({ type: 'COUNTING_START', sessionId });
    await dev.inventory(sessionId, 200, 100);
    await dev.doCommand({ type: 'COUNTING_RETURN_TO_PLAY', sessionId });
    await dev.doCommand({ type: 'CHIP_REDEMPTION', sessionId, playerId: alice, playerConsentConfirmed: true, returnMode: 'PARTIAL',
      returnedChips: [{ colorId: red, quantity: 10 }] });
    await dev.commitFull();
    await dev.doCommand({ type: 'COUNTING_START', sessionId });
  });
  await page.goto('/');
  await expect(page.getByText('Otwieranie lokalnej bazy…')).toHaveCount(0);
  const fields = (name: string) => page.getByRole('textbox', { name: new RegExp('^' + name + ' · ') });
  await fillAll(fields('Alicja'), ['90', '50']);
  await fillAll(fields('Robert'), ['100', '50']);
  await page.getByRole('button', { name: 'Zapisz szkic liczenia' }).click();
  await expect(page.getByText(/Policzono 2 z 2 uczestników/)).toBeVisible();
  // AS07: the stale earlier inventory is no longer a routine requirement; a voluntary inventory that is open blocks settlement.
  await expectStage(page, 'Rozliczenie', /Przygotuj rozliczenie/);
  const settle = page.getByRole('button', { name: 'Przygotuj rozliczenie zapisanego szkicu' });
  await page.getByRole('button', { name: 'Rozpocznij liczenie kolorów' }).click();
  await expectStage(page, 'Podliczanie', /Zakończ rozpoczętą inwentaryzację/);
  await expect(settle).toBeDisabled();
  await expect(page.getByLabel(/ · oczekiwane \d+$/).first()).toBeVisible();
  for (const field of await page.getByLabel(/ · oczekiwane \d+$/).all())
    await field.fill(/oczekiwane (\d+)$/.exec(await field.locator('xpath=..').innerText())![1]!);
  await page.getByRole('button', { name: 'Zapisz rzeczywiste ilości' }).click();
  await expectStage(page, 'Rozliczenie', /Przygotuj rozliczenie/);
  // A refused save leaves a visible value that differs from the saved draft: the saved draft is not settled.
  await fields('Alicja').first().fill('9x');
  await page.getByRole('button', { name: 'Zapisz szkic liczenia' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wpisz całkowitą liczbę żetonów.');
  const before = await dump(page);
  await expect(async () => {
    await page.getByLabel('Potwierdzam zapisane liczby każdego uczestnika.').check();
  }).toPass({ timeout: 10_000 });
  await settle.click();
  await expect(page.getByRole('alert')).toContainText('różnią się od zapisanego szkicu');
  expect((await dump(page)).operationIntents).toEqual(before.operationIntents);
  await fields('Alicja').first().fill('90');
  await page.getByRole('button', { name: 'Zapisz szkic liczenia' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toBeVisible();
  await expect(page.getByText('Przetwarzanie…')).toHaveCount(0);
  // The view refreshes after the save; check the confirmation on the settled render.
  await expect(async () => {
    await page.getByLabel('Potwierdzam zapisane liczby każdego uczestnika.').check();
  }).toPass({ timeout: 10_000 });
  await settle.click();
  await expectStage(page, 'Rozliczenie', /plan rozliczenia/);
  await expect(sheet(page)).toBeVisible();
  // Restart with the settlement PREPARED: no instruction to perform it again, only to establish the real effect.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  await expectStage(page, 'Rozliczenie', /nie powtarzaj/);
  await expect(stage(page).getByRole('note')).not.toContainText('Wykonaj plan');
});

// GAP-AS07-01 D / SIMPLIFY-UX: data of an older schema (2 = AS06, 3 = 5.0.0-test.5) is refused before any mutation and the
// TEST screen describes the controlled clean install.
for (const physical of [20, 30]) test(`D: a schema ${physical / 10} database is refused without change and points to a controlled clean installation`, async ({ page }) => {
  await page.goto(harness);
  await page.evaluate(physical => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('poker-licznik-v5-test', physical);
    open.onupgradeneeded = () => open.result.createObjectStore('fixture').put('unchanged', 'marker');
    open.onsuccess = () => { open.result.close(); resolve(); };
    open.onerror = () => reject(open.error);
  }), physical);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Niezgodna wersja danych' })).toBeVisible();
  await expect(page.getByText(new RegExp(`schemat ${physical / 10}, a ta wersja aplikacji obsługuje wyłącznie schemat 4`))).toBeVisible();
  await expect(page.getByRole('heading', { name: /Kontrolowane przejście TEST/ })).toHaveCount(0);
  expect(await page.evaluate(() => new Promise(resolve => {
    const open = indexedDB.open('poker-licznik-v5-test');
    open.onsuccess = () => { const db = open.result, get = db.transaction('fixture').objectStore('fixture').get('marker');
      get.onsuccess = () => { resolve([db.version, get.result]); db.close(); }; };
  }))).toEqual([physical, 'unchanged']);
});

// SIMPLIFY-UX balance check (Issue #20): 8 players pay 100 zł each at the 10 zł starting limit. The cash receives 800 zł,
// the pool 80 zł and the reserves keep 720 zł; one table, one durable plan, one confirmation, no routine cash count.
test('SIMPLIFY-UX: 8 × 100 zł at limit 10 zł — cash 800, pool 80, reserves 720', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => { await window.dev04.setup(false, { players: 8, reserveCents: 0, stock: 2000 }); });
  await page.goto('/');
  await expect(page.getByText('Otwieranie lokalnej bazy…')).toHaveCount(0);
  for (const name of names) await page.getByLabel('Gra: ' + name).check();
  await page.getByLabel('Wspólna wpłata (zł)').fill('100');
  await expect(page.locator('.start-table .summary'))
    .toHaveText('Graczy: 8 · wpłaty do kasy 800,00 zł · pula 80,00 zł · rezerwy po rozdaniu 720,00 zł');
  const before = await dump(page);
  await page.getByRole('button', { name: 'Rozdziel żetony' }).click();
  await expect(page.getByRole('heading', { name: 'Rozdaj żetony i przyjmij wpłaty' })).toBeVisible({ timeout: 30_000 });
  await page.getByLabel('Potwierdzam, że wszystkie wpłaty przyjęto, a żetony wydano zgodnie z tabelą.').check();
  await page.getByRole('button', { name: 'Zatwierdź rozdanie' }).click();
  await expectStage(page, 'Gra', /karcie uczestnika/);
  const after = await dump(page);
  const added = after.ledgerEntries!.filter(row => !before.ledgerEntries!.some(old => old.id === row.id)) as
    { accountId: string; signedAmountCents: number }[];
  const byType = (type: string) => Math.abs(added.filter(row => (after.accounts as { id: string; type: string }[])
    .find(account => account.id === row.accountId)!.type === type).reduce((sum, row) => sum + row.signedAmountCents, 0));
  expect([byType('CASH'), byType('GAME_POOL'), byType('PLAYER_RESERVE')]).toEqual([80000, 8000, 72000]);
  expect(after.cashReconciliations).toEqual(before.cashReconciliations);
  const deal = (after.operationIntents as { operationType: string; status: string }[]).filter(row => row.operationType === 'START_DEAL');
  expect(deal.map(row => row.status)).toEqual(['COMMITTED']);
  await expect(page.getByText('80,00 zł', { exact: true }).first()).toBeVisible();
});
