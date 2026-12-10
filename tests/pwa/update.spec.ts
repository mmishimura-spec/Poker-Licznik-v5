import { createHash } from 'node:crypto';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { goTo } from '../pre-opening-ui';

// AS06-R3 / UI-02A (UI2-03, GAP-UI-01 B) on the V2 shell protocol. Isolated Chromium evidence only; it does not replace
// INFRA-01-C3 on the physical iPad. dist/test holds the build under test. UI02A_BASE_DIR optionally names a TEST build
// of the previous V2 source; without it the two-build test is skipped and reported NOT RUN.
const served = 'dist/test';
const cacheName = 'poker-version-v2-TEST';
const players = ['Alicja', 'Robert', 'Anna'];
const nominals = ['1', '5', '10', '25', '100'];

async function configure(page: Page) {
  await goTo(page, 'Kasetka');
  for (let i = 1; i < nominals.length; i++) await page.getByRole('button', { name: 'Dodaj kolor' }).click();
  for (const [i, value] of nominals.entries()) {
    await page.getByLabel('Nazwa koloru ' + (i + 1)).fill('Kolor ' + value);
    await page.getByLabel('Nominał (zł) ' + (i + 1)).fill(value);
    await page.getByLabel('Ilość w kasetce ' + (i + 1)).fill('100');
  }
  await page.getByLabel('Potwierdzam, że wpisane ilości odpowiadają rzeczywistej zawartości kasetki.').check();
  await page.getByRole('button', { name: 'Zapisz definicje i ilości' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toBeVisible();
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
  return { sha256: createHash('sha256').update(bytes).digest('hex'), payloadChecksum: envelope.checksum as string,
    players: payload.players.map((row: { displayName: string }) => row.displayName).sort(),
    nominals: payload.chipSet.colors.map((row: { denominationCents: number }) => row.denominationCents) };
}
async function expectPreserved(page: Page) {
  await goTo(page, 'Gracze');
  for (const player of players) await expect(page.getByRole('listitem').filter({ hasText: player })).toBeVisible();
  await goTo(page, 'Kasetka');
  for (const [i, value] of nominals.entries()) await expect(page.getByLabel('Nominał (zł) ' + (i + 1))).toHaveValue(value);
}
// As on the installed iPad PWA, the document must already be controlled by the active worker.
async function controlled(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}
async function buildMetadata(page: Page) {
  const tile = page.getByRole('heading', { name: 'Wersja aplikacji' }).locator('xpath=ancestor::section[1]');
  return { label: await page.getByTestId('version').innerText(), details: await tile.locator('dl').innerText() };
}
async function shell(page: Page) {
  return page.evaluate(async (name) => (await (await caches.open(name)).match('/__poker_current_shell'))?.text(), cacheName);
}

test('C3 analogue: previous V2 build → R3 build with 3 players and 5 nominals before opening, then offline', async ({ context, page }) => {
  const base = process.env.UI02A_BASE_DIR;
  test.skip(!base || !existsSync(base), 'UI02A_BASE_DIR (TEST build of the previous V2 source) not provided');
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
    expect(oldShell).toBeTruthy();

    await rm(served, { recursive: true, force: true });
    await cp(next, served, { recursive: true });
    await page.reload();
    const activate = page.getByRole('button', { name: 'Aktywuj aktualizację' });
    await expect(activate).toBeEnabled();
    await Promise.all([page.waitForEvent('load'), activate.click()]);
    await expect.poll(() => shell(page)).not.toBe(oldShell);
    await goTo(page, 'Ustawienia');
    await expect(page.getByRole('heading', { name: 'Diagnostyka Web Locks (TEST)' })).toBeVisible();
    // UI-02C: metadata come from the running (updated) shell and stay the same offline and after restart.
    const metadata = await buildMetadata(page);
    expect(metadata.label).toMatch(/^5\.0\.0-test\.4/u);
    await expectPreserved(page);
    const after = await configurationCopy(page);
    expect({ ...after, sha256: undefined }).toEqual({ ...before, sha256: undefined });
    console.log('R3-C3-CONFIG-PAYLOAD-SHA256', before.payloadChecksum, after.payloadChecksum);
    expect(after.players).toEqual([...players].sort());
    expect(after.nominals).toEqual([100, 500, 1000, 2500, 10000]);

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText('Offline', { exact: true })).toBeVisible();
    await expectPreserved(page);
    // The TEST diagnostic in the updated, offline-served shell; then restart (reload) while it holds its own lock.
    await page.getByRole('button', { name: 'Uruchom test blokad' }).click();
    for (const name of ['Dostępność API', 'Dwa żądania exclusive', 'Zwolnienie po błędzie', 'Anulowanie oczekującego żądania'])
      await expect(page.getByRole('row', { name: new RegExp(name + ' PASS offline') })).toBeVisible();
    await page.getByRole('button', { name: 'Przygotuj test restartu' }).click();
    await expect(page.getByRole('row', { name: /Restart — przygotowanie PASS offline/ })).toBeVisible();
    await page.reload();
    await goTo(page, 'Ustawienia');
    await expect(page.getByRole('row', { name: /Ponowny zapis po restarcie PASS offline/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /FAIL/ })).toHaveCount(0);
    expect(await buildMetadata(page)).toEqual(metadata);
    await context.setOffline(false);
  } finally {
    await rm(served, { recursive: true, force: true });
    await cp(next, served, { recursive: true });
    await rm(next, { recursive: true, force: true });
  }
});

test('UI2-03: manual check before opening, in an interrupted state and after restore (R); activation only when stable', async ({ browser, page }) => {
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
    await expect(page.getByRole('status')).toHaveText('Sprawdzono dostępność aktualizacji.');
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
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (value, key) {
        if (this.name === 'auditEvents' && value.payload?.action === 'OPENING_BALANCE_COMMITTED') throw new DOMException('Przerwanie przed MAIN', 'AbortError');
        return add.call(this, value, key);
      };
    });
    await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).click();
    await expect(page.getByRole('heading', { name: 'Dokończ zapis instalacji' })).toBeVisible();
    await writeFile(path, variant('b'));
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await expect(page.getByText('Aktualizacja poczeka na stabilny stan')).toBeVisible();
    await expect(activate).toBeDisabled();
    const refused = await page.evaluate(async () => {
      const worker = (await navigator.serviceWorker.getRegistration())!.waiting!;
      return new Promise(resolve => {
        const channel = new MessageChannel();
        channel.port1.onmessage = event => resolve(event.data);
        worker.postMessage({ type: 'ACTIVATE_UPDATE', protocol: 2, root: null, local: null, setup: null }, [channel.port2]);
      });
    });
    expect(refused).toMatchObject({ ok: false });
    expect(await shell(page)).toBe('poker-home-TEST-' + 'a'.repeat(64));
    await page.reload();
    await page.getByRole('button', { name: 'Wznów zapisane polecenie' }).click();
    await expect(page.getByRole('status')).toHaveText('Zapisano.');
    await expect(activate).toBeEnabled();

    // State R: a restored database waits for physical checks; checking for an update stays available.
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
      await expect(target.getByText('Zapisano.', { exact: true })).toBeVisible();
      await goTo(target, 'Ustawienia');
      await expect(target.getByText('Zapis niedostępny do zakończenia recovery.')).toBeVisible();
      await expect(target.getByRole('button', { name: 'Sprawdź aktualizację' })).toBeEnabled();
      await writeFile(path, variant('c'));
      await target.getByRole('button', { name: 'Sprawdź aktualizację' }).click();
      await expect(target.getByRole('status')).toHaveText('Sprawdzono dostępność aktualizacji.');
      // Recovery pending is not a stable state: a waiting worker may not be activated.
      await expect(target.getByText('Aktualizacja poczeka na stabilny stan')).toBeVisible();
      await expect(target.getByRole('button', { name: 'Aktywuj aktualizację' })).toBeDisabled();
    } finally { await restored.close(); }
  } finally { await writeFile(path, original); }
});

test('V1 shell: close old clients before reaching V2 diagnostics without cutting over IndexedDB', async ({ context, page }) => {
  const base = process.env.UI02A_V1_BASE_DIR;
  test.skip(!base || !existsSync(base), 'UI02A_V1_BASE_DIR (TEST build V1) not provided');
  test.setTimeout(60_000);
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
    const version = (document: Page) => document.evaluate(async () =>
      (await indexedDB.databases()).filter(db => db.name?.startsWith('poker-licznik')).map(db => db.version).sort());
    expect(await version(page)).toEqual([10, 10]);

    await rm(served, { recursive: true, force: true });
    await cp(next, served, { recursive: true });
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting?.state)).toBe('installed');
    await page.reload();
    await expectPreserved(page);
    await expect(page.getByRole('heading', { name: 'Diagnostyka Web Locks (TEST)' })).toHaveCount(0);

    // Empty client set lets the browser promote the worker, without using the legacy activation message.
    const waiting = (context.serviceWorkers()).at(-1)!;
    await page.close();
    const restarted = await context.newPage();
    await expect.poll(() => waiting.evaluate(() => (self as unknown as { registration: ServiceWorkerRegistration }).registration.active?.state)).toBe('activated');
    await restarted.goto('/');
    await expect(restarted.getByRole('heading', { name: 'Kontrolowane przejście TEST do V2' })).toBeVisible();
    await goTo(restarted, 'Ustawienia');
    await expect(restarted.getByRole('heading', { name: 'Diagnostyka Web Locks (TEST)' })).toBeVisible();
    await restarted.getByRole('button', { name: 'Uruchom test blokad' }).click();
    await expect(restarted.getByRole('row', { name: /Dwa żądania exclusive PASS online/ })).toBeVisible();
    expect(await version(restarted)).toEqual([10, 10]);
    expect(await shell(restarted)).toBeUndefined();
    expect(before.players).toEqual([...players].sort());
  } finally {
    await rm(served, { recursive: true, force: true });
    await cp(next, served, { recursive: true });
    await rm(next, { recursive: true, force: true });
  }
});
