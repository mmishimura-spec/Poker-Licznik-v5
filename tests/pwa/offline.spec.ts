import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { configureChips, goTo, registerPhysicalStock } from '../pre-opening-ui';

test('S29–S30: offline reload and guarded same-schema update preserve real local data', async ({ context, page, request }) => {
  test.setTimeout(60_000);
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'Poker Licznik v5 TEST', display: 'standalone', start_url: '/' });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await goTo(page, 'Gracze');
  for (const name of ['Alicja', 'Robert']) {
    await page.getByLabel('Nazwa gracza').fill(name);
    await page.getByRole('button', { name: 'Dodaj gracza' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  }
  await configureChips(page);
  await goTo(page, 'Kasa');
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('0');
  await page.getByLabel(/Potwierdzam zgodność rzeczywistej gotówki/).check();
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  await registerPhysicalStock(page);
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Offline', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Kasetka' }).click();
  await expect(page.getByRole('row', { name: /Niebieski 0,05 zł 600/ })).toBeVisible();
  await context.setOffline(false);
  // SIMPLIFY-UX: one start table; the durable deal plan is an open game state that blocks the update.
  await page.getByRole('button', { name: 'Rozgrywka' }).click();
  for (const name of ['Alicja', 'Robert']) await page.getByLabel('Gra: ' + name).check();
  await page.getByLabel('Wspólna wpłata (zł)').fill('1');
  await page.getByRole('button', { name: 'Rozdziel żetony' }).click();
  await expect(page.getByRole('heading', { name: 'Rozdaj żetony i przyjmij wpłaty' })).toBeVisible({ timeout: 15_000 });

  const path = 'dist/test/sw.js';
  const original = await readFile(path, 'utf8');
  try {
    await writeFile(path, original.replace(/poker-home-TEST-[0-9a-f]{64}/u, 'poker-home-TEST-' + 'e'.repeat(64)));
    await page.evaluate(async () => { const registration = await navigator.serviceWorker.ready; await registration.update(); });
    const activate = page.getByRole('button', { name: 'Aktywuj aktualizację' });
    await expect(activate).toBeVisible();
    await expect(activate).toBeDisabled();
    const stale = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      return new Promise<unknown>(resolve => {
        const channel = new MessageChannel();
        channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data); };
        (registration.waiting ?? registration.active)!.postMessage({ type: 'ACTIVATE_UPDATE', generation: null }, [channel.port2]);
      });
    });
    expect(stale).toEqual({ ok: false });

    // No physical step happened: record NONE, resolve without net effect, then cancel the prepared game.
    await page.getByRole('button', { name: 'Nie wykonano żadnego ruchu' }).click();
    await page.getByRole('combobox', { name: 'Operacja podstawowa' }).selectOption({ index: 1 });
    await page.getByRole('combobox', { name: 'Wynik uzgodnienia' }).selectOption('CANCEL_NO_NET_EFFECT');
    const resolve = page.getByRole('button', { name: 'Rozlicz wybrane fakty' });
    await resolve.locator('xpath=ancestor::form').getByLabel('Uzasadnienie', { exact: true }).fill('Brak fizycznego skutku');
    await resolve.click();
    await expect(page.getByRole('heading', { name: 'Rozdanie przygotowane' })).toBeVisible();
    await page.getByRole('button', { name: 'Kasa', exact: true }).click();
    await page.getByRole('button', { name: 'Dobrowolna kontrola gotówki' }).click();
    await page.getByLabel('Policzona gotówka (zł)').fill('0');
    await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
    await page.getByRole('button', { name: 'Rozgrywka' }).click();
    // UI-02C: cancellation lives under “Więcej akcji”.
    await page.getByText('Więcej akcji', { exact: true }).click();
    await page.getByText('Przygotuj anulowanie', { exact: true }).click();
    await page.getByLabel('Powód anulowania').fill('Próba aktualizacji');
    await page.getByRole('button', { name: 'Sprawdź i przygotuj anulowanie' }).click();
    await expect(activate).toBeEnabled();
    const reload = page.waitForEvent('framenavigated', frame => frame === page.mainFrame());
    await activate.click();
    await reload;
    await expect(page.getByRole('heading', { name: 'Start gry i wpłaty' })).toBeVisible();
    await page.getByRole('button', { name: 'Kasetka' }).click();
    await expect(page.getByRole('row', { name: /Niebieski 0,05 zł 600/ })).toBeVisible();
    const cache = await page.evaluate(async () => (await (await caches.open('poker-version-v2-TEST')).match('/__poker_current_shell'))?.text());
    expect(cache).toBe('poker-home-TEST-' + 'e'.repeat(64));
  } finally { await writeFile(path, original); }
});
