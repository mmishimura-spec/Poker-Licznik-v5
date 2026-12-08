import { createHash } from 'node:crypto';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { goTo } from '../pre-opening-ui';

// UI-02A / UI2-03, GAP-UI-01 B: isolated Chromium evidence for the update path. It does not replace the
// physical iPadOS step of INFRA-01-C3. dist/test holds the build under test. UI02A_BASE_DIR optionally names
// a TEST build of the currently published source; without it the two-build test is skipped and reported NOT RUN.
const served = 'dist/test';
const players = ['Alicja', 'Robert', 'Anna'];
const nominals = ['1', '5', '10', '25', '100'];

async function configure(page: Page) {
  await goTo(page, 'Ustawienia');
  for (let i = 1; i < nominals.length; i++) await page.getByRole('button', { name: 'Dodaj kolor' }).click();
  for (const [i, value] of nominals.entries()) {
    await page.getByLabel('Nazwa koloru ' + (i + 1)).fill('Kolor ' + value);
    await page.getByLabel('Nominał (zł) ' + (i + 1)).fill(value);
  }
  await page.getByRole('button', { name: 'Zapisz definicje żetonów' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  await goTo(page, 'Gracze');
  for (const player of players) {
    await page.getByLabel('Nazwa gracza').fill(player);
    await page.getByRole('button', { name: 'Dodaj gracza' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: player })).toBeVisible();
  }
}
async function configurationCopy(page: Page) {
  await goTo(page, 'Ustawienia');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz kopię konfiguracji' }).click();
  const bytes = await readFile((await (await download).path())!);
  const envelope = JSON.parse(bytes.toString('utf8'));
  const payload = JSON.parse(envelope.payload);
  return { sha256: createHash('sha256').update(bytes).digest('hex'), players: payload.players.map((row: { displayName: string }) => row.displayName),
    nominals: payload.chipSet.colors.map((row: { denominationCents: number }) => row.denominationCents) };
}
async function expectPreserved(page: Page) {
  await goTo(page, 'Gracze');
  for (const player of players) await expect(page.getByRole('listitem').filter({ hasText: player })).toBeVisible();
  await goTo(page, 'Ustawienia');
  for (const [i, value] of nominals.entries()) await expect(page.getByLabel('Nominał (zł) ' + (i + 1))).toHaveValue(value);
}
// As on the installed iPad PWA, the document must already be controlled by the active worker; an
// uncontrolled first visit lets a new worker activate without waiting (the selected shell is still kept).
async function controlled(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}
async function shell(page: Page) {
  return page.evaluate(async () => (await (await caches.open('poker-version-TEST')).match('/__poker_current_shell'))?.text());
}

test('C3 analogue: published build → UI-02A build with 3 players and 5 nominals before opening', async ({ context, page }) => {
  const base = process.env.UI02A_BASE_DIR;
  test.skip(!base || !existsSync(base), 'UI02A_BASE_DIR (build of the published source) not provided');
  test.setTimeout(90_000);
  const next = 'dist/ui02a-next';
  await rm(next, { recursive: true, force: true });
  await cp(served, next, { recursive: true });
  try {
    await rm(served, { recursive: true, force: true });
    await cp(base!, served, { recursive: true });
    await page.goto('/');
    await controlled(page);
    await configure(page);
    const before = await configurationCopy(page);
    const oldShell = await shell(page);

    await rm(served, { recursive: true, force: true });
    await cp(next, served, { recursive: true });
    await page.reload();
    const activate = page.getByRole('button', { name: 'Aktywuj aktualizację' });
    await expect(activate).toBeEnabled();
    await Promise.all([page.waitForEvent('load'), activate.click()]);
    await expect.poll(() => shell(page)).not.toBe(oldShell);
    await goTo(page, 'Ustawienia');
    await expect(page.getByRole('heading', { name: 'Aktualizacje' })).toBeVisible();
    await expectPreserved(page);
    const after = await configurationCopy(page);
    expect(after).toEqual(before);
    console.log('UI02A-C3-CONFIG-SHA256', before.sha256, after.sha256);
    expect([...after.players].sort()).toEqual([...players].sort());
    expect(after.nominals).toEqual([100, 500, 1000, 2500, 10000]);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText('Offline', { exact: true })).toBeVisible();
    await expectPreserved(page);
    await context.setOffline(false);
  } finally {
    await rm(served, { recursive: true, force: true });
    await cp(next, served, { recursive: true });
    await rm(next, { recursive: true, force: true });
  }
});

test('UI2-03: manual check before opening and after restore; interrupted or lease-expired states defer activation', async ({ browser, page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await controlled(page);
  await configure(page);
  const path = served + '/sw.js';
  const original = await readFile(path, 'utf8');
  const variant = (digit: string) => original.replace(/poker-home-TEST-[0-9a-f]{64}/u, 'poker-home-TEST-' + digit.repeat(64));
  try {
    await writeFile(path, variant('a'));
    await goTo(page, 'Ustawienia');
    await page.getByRole('button', { name: 'Sprawdź aktualizację' }).click();
    const activate = page.getByRole('button', { name: 'Aktywuj aktualizację' });
    await expect(page.getByText('Aktualizacja dostępna', { exact: true })).toBeVisible();
    await expect(activate).toBeEnabled();
    expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.waiting?.state)).toBe('installed');
    await Promise.all([page.waitForEvent('load'), activate.click()]);
    await expect.poll(() => shell(page)).toBe('poker-home-TEST-' + 'a'.repeat(64));
    await expectPreserved(page);

    // Unstable: an opening interrupted before MAIN leaves a pending transition.
    await goTo(page, 'Kasa');
    await page.getByLabel('Rzeczywista gotówka (zł)').fill('0');
    await page.getByLabel(/Potwierdzam zgodność rzeczywistej gotówki/).check();
    await page.evaluate(() => {
      const original = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (value, key) {
        if (this.name === 'auditEvents' && value.payload?.action === 'OPENING_BALANCE_COMMITTED') throw new DOMException('Przerwanie przed MAIN', 'AbortError');
        return original.call(this, value, key);
      };
    });
    await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).click();
    await expect(page.getByRole('heading', { name: 'Dokończ zapis instalacji' })).toBeVisible();
    await writeFile(path, variant('b'));
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await expect(page.getByText('Aktualizacja poczeka na stabilny stan')).toBeVisible();
    await expect(activate).toBeDisabled();
    await page.reload();
    await page.getByRole('button', { name: 'Wznów zapisane polecenie' }).click();
    await expect(page.getByRole('button', { name: 'Włącz zapis' })).toBeVisible();
    await expect(activate).toBeDisabled();
    await page.getByRole('button', { name: 'Włącz zapis' }).click();
    await expect(activate).toBeEnabled();

    // Expired own lease: the gate closes again without a new write.
    await page.clock.setFixedTime(new Date(Date.now() + 11 * 60_000));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText('Zapis na tej karcie wygasł. Włącz zapis, aby kontynuować.')).toBeVisible();
    await expect(activate).toBeDisabled();
    const refused = await page.evaluate(async () => {
      const worker = (await navigator.serviceWorker.getRegistration())!.waiting!;
      return new Promise(resolve => {
        const channel = new MessageChannel();
        channel.port1.onmessage = event => resolve(event.data);
        worker.postMessage({ type: 'ACTIVATE_UPDATE', owner: 'stale' }, [channel.port2]);
      });
    });
    expect(refused).toEqual({ ok: false });
    expect(await shell(page)).toBe('poker-home-TEST-' + 'a'.repeat(64));

    // State R: a restored database waits for physical checks; checking for an update stays available.
    await page.clock.setFixedTime(new Date(Date.now() + 12 * 60_000));
    await page.getByRole('button', { name: 'Włącz zapis' }).click();
    await goTo(page, 'Ustawienia');
    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Pobierz kopię zewnętrzną' }).click();
    const file = (await (await exported).path())!;
    const restored = await browser.newContext();
    try {
      const target = await restored.newPage();
      await target.goto('/');
      await controlled(target);
      await goTo(target, 'Ustawienia');
      await target.getByLabel('Kopia JSON').setInputFiles(file);
      await target.getByLabel('Przyczyna odtworzenia').fill('Próba stanu R');
      await target.getByLabel(/Potwierdzam pochodzenie kopii/).check();
      await target.getByRole('button', { name: 'Sprawdź i odtwórz wskazany plik' }).click();
      await expect(target.getByRole('button', { name: 'Włącz zapis' })).toBeVisible();
      await goTo(target, 'Ustawienia');
      await expect(target.getByText('Zapis niedostępny do zakończenia recovery.')).toBeVisible();
      await expect(target.getByRole('button', { name: 'Sprawdź aktualizację' })).toBeEnabled();
      await target.getByRole('button', { name: 'Sprawdź aktualizację' }).click();
      await expect(target.getByRole('status')).toHaveText('Zapisano.');
    } finally { await restored.close(); }
  } finally { await writeFile(path, original); }
});
