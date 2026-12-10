import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { configureChips, goTo, registerPhysicalStock } from '../pre-opening-ui';

test('S29–S30: offline reload and guarded same-schema update preserve real local data', async ({ context, page, request }) => {
  test.setTimeout(60_000);
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'Poker Licznik v5 TEST', display: 'standalone', start_url: '/' });
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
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
  await page.getByRole('button', { name: 'Rozgrywka' }).click();
  await page.getByRole('button', { name: 'Kontrola przed grą' }).click();
  await page.getByLabel('Policzona gotówka (zł)').fill('0');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
  await page.getByRole('button', { name: 'Przygotuj grę' }).click();
  await expect(page.getByRole('heading', { name: 'Skład i wpisowe' })).toBeVisible();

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

    await page.getByRole('button', { name: 'Kasa', exact: true }).click();
    await page.getByRole('button', { name: 'Kontrola w trakcie sesji' }).click();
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
    await expect(page.getByRole('heading', { name: 'Nowa rozgrywka' })).toBeVisible();
    await page.getByRole('button', { name: 'Kasetka' }).click();
    await expect(page.getByRole('row', { name: /Niebieski 0,05 zł 600/ })).toBeVisible();
    const cache = await page.evaluate(async () => (await (await caches.open('poker-version-v2-TEST')).match('/__poker_current_shell'))?.text());
    expect(cache).toBe('poker-home-TEST-' + 'e'.repeat(64));
  } finally { await writeFile(path, original); }
});
