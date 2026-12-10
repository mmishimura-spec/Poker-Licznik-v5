import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { configureChips, goTo, registerPhysicalStock } from '../pre-opening-ui';

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });
test('Tablet: actual opening, guarded preparation, Worker allocation and durable draft', async ({ browser, page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pierwsza konfiguracja' })).toBeVisible();
  await configureChips(page, '500');
  await goTo(page, 'Gracze');
  for (const player of ['Alicja', 'Robert', 'Anna']) {
    await page.getByLabel('Nazwa gracza').fill(player);
    await page.getByRole('button', { name: 'Dodaj gracza' }).tap();
    await expect(page.getByRole('listitem').filter({ hasText: player })).toBeVisible();
  }
  await page.reload();
  for (const [section, view] of [['Kasetka', 'Definicje i zapas początkowy'], ['Historia', 'Historia rozgrywek'],
    ['Statystyki', 'Statystyki rozgrywek'], ['Gracze', 'Lista graczy'], ['Kasa', 'Bilans otwarcia']]) {
    await goTo(page, section!);
    await expect(page.getByRole('heading', { name: view! })).toBeVisible();
  }
  await page.getByLabel('Wariant otwarcia').selectOption('HISTORICAL');
  await page.getByLabel('Data gry').fill('2025-01-19');
  for (const [player, entry] of [['Alicja', '7,50'], ['Robert', '12,50']]) {
    await page.getByRole('checkbox', { name: player!, exact: true }).check();
    await page.getByLabel('Łączne wpisowe — ' + player).fill(entry!);
    await page.getByLabel('Bilans końcowy — ' + player).fill('10');
  }
  await expect(page.getByText('Wyliczona gotówka: 20,00 zł.')).toBeVisible();
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('19,99');
  await page.getByLabel(/Potwierdzam zgodność rzeczywistej gotówki/).check();
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).tap();
  await expect(page.getByRole('alert')).toHaveText('Rzeczywista gotówka nie zgadza się z wyliczoną kwotą.');
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('20');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'auditEvents' && value.payload?.action === 'OPENING_BALANCE_COMMITTED') {
        throw new DOMException('Przerwanie przed MAIN', 'AbortError');
      }
      return original.call(this, value, key);
    };
  });
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).tap();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis instalacji' })).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'Wznów zapisane polecenie' }).tap();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  await goTo(page, 'Historia');
  await expect(page.getByText('Gra 1 · 2025-01-19 · Historyczna')).toBeVisible();
  await page.getByText('Gra 1 · 2025-01-19 · Historyczna').click();
  await expect(page.getByRole('row', { name: /Alicja 7,50 zł 2,50 zł/ })).toBeVisible();
  await goTo(page, 'Statystyki');
  await page.getByRole('button', { name: 'Rankingi' }).click();
  await expect(page.getByRole('row', { name: /Alicja 2,50 zł/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Robert −2,50 zł/ })).toBeVisible();
  await goTo(page, 'Ustawienia');
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz kopię zewnętrzną' }).click();
  const file = (await (await exported).path())!;
  const restored = await browser.newContext();
  try {
    const target = await restored.newPage();
    await target.goto(page.url());
    await goTo(target, 'Ustawienia');
    await target.getByLabel('Kopia JSON').setInputFiles(file);
    await target.getByLabel('Przyczyna odtworzenia').fill('Sprawdzenie odtworzenia bilansu');
    await target.getByLabel(/Potwierdzam pochodzenie kopii/).check();
    await target.getByRole('button', { name: 'Sprawdź i odtwórz wskazany plik' }).click();
    await expect(target.getByText('Zapisano.', { exact: true })).toBeVisible();
    await goTo(target, 'Historia');
    await expect(target.getByText('Gra 1 · 2025-01-19 · Historyczna')).toBeVisible();
  } finally { await restored.close(); }
  await goTo(page, 'Rozgrywka');
  await expect(page.getByRole('button', { name: 'Przygotuj grę' })).toBeDisabled();
  await registerPhysicalStock(page, 500, false);
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('row', { name: /Niebieski 0,05 zł 500 0 0 0/ })).toBeVisible();
  await goTo(page, 'Uzgodnienia');
  await expect(page.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Kontrola przed grą' }).tap();
  await page.getByLabel('Policzona gotówka (zł)').fill('20');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).tap();
  await page.getByRole('button', { name: 'Przygotuj grę' }).tap();
  await expect(page.getByRole('heading', { name: 'Skład i wpisowe' })).toBeVisible();
  for (const player of ['Alicja', 'Robert']) {
    await page.getByRole('combobox', { name: 'Gracz' }).selectOption({ label: player });
    await page.getByRole('button', { name: 'Dodaj uczestnika' }).tap();
  }
  await page.getByRole('button', { name: 'Zapisz dopłaty i oblicz' }).tap();
  await expect(page.getByRole('heading', { name: 'Podgląd przydziału' })).toBeVisible();
  await page.getByRole('button', { name: 'Akceptuj przydział' }).tap();
  await expect(page.getByRole('heading', { name: 'Rozdaj przygotowane żetony' })).toBeVisible();
  await expect(page.getByText('0,00 zł', { exact: true })).toBeVisible();
  const prepare = page.getByRole('button', { name: 'Przygotuj wydanie' }).first();
  await prepare.tap();
  // UI-02B: the normal PREPARED plan is a neutral instruction sheet; other outcomes stay directly available on it.
  await expect(page.getByRole('heading', { name: 'Wykonaj czynność fizyczną' })).toBeVisible();
  await page.getByRole('button', { name: 'Skutek nieznany' }).tap();
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  const resolve = page.getByRole('button', { name: 'Rozlicz wybrane fakty' });
  await expect(resolve).toBeDisabled();
  await page.getByRole('button', { name: 'Nie wykonano żadnego ruchu' }).tap();
  const choice = page.getByRole('combobox', { name: 'Operacja podstawowa' });
  await expect(choice.locator('option', { hasText: 'UNKNOWN' })).toBeDisabled();
  await choice.selectOption({ index: 2 });
  await page.getByRole('combobox', { name: 'Wynik uzgodnienia' }).selectOption('CANCEL_NO_NET_EFFECT');
  const resolution = page.getByRole('button', { name: 'Rozlicz wybrane fakty' }).locator('xpath=ancestor::form');
  await resolution.getByLabel('Uzasadnienie', { exact: true }).fill('Brak fizycznego skutku potwierdzony po kontroli');
  await resolve.tap();
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toHaveCount(0);
  await expect(page.getByText('0,00 zł', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Rozdaj przygotowane żetony' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rozpocznij grę' })).toBeDisabled();
});

test('DEC-594: a configuration backup restores only setup to a fresh installation', async ({ browser, page }) => {
  await page.goto('/');
  await goTo(page, 'Gracze');
  await page.getByLabel('Nazwa gracza').fill('Anna');
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Anna' })).toBeVisible();
  await configureChips(page);
  await goTo(page, 'Ustawienia');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz kopię konfiguracji' }).click();
  const file = (await (await downloaded).path())!;
  const target = await browser.newContext();
  try {
    const restored = await target.newPage();
    await restored.goto(page.url());
    await goTo(restored, 'Ustawienia');
    const envelope = JSON.parse(await readFile(file, 'utf8'));
    envelope.payload = envelope.payload.replace('Niebieski', 'Zmieniony');
    await restored.getByLabel('Kopia JSON').setInputFiles({
      name: 'uszkodzona.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(envelope)),
    });
    await restored.getByLabel('Przyczyna odtworzenia').fill('Odtworzenie konfiguracji na nowej instalacji');
    await restored.getByLabel(/Potwierdzam pochodzenie kopii/).check();
    const restore = restored.getByRole('button', { name: 'Sprawdź i odtwórz wskazany plik' });
    await restore.click();
    await expect(restored.getByRole('alert')).toHaveText('Zawartość kopii nie zgadza się z sumą kontrolną.');
    await restored.getByLabel('Kopia JSON').setInputFiles(file);
    await restore.click();
    await expect(restored.getByText('Zapisano.', { exact: true })).toBeVisible();
    await goTo(restored, 'Kasetka');
    await expect(restored.getByLabel('Nazwa koloru 1')).toHaveValue('Niebieski');
    await restored.reload();
    await expect(restored.getByRole('heading', { name: 'Pierwsza konfiguracja' })).toBeVisible();
    await goTo(restored, 'Gracze');
    await expect(restored.getByRole('listitem').filter({ hasText: 'Anna' })).toBeVisible();
    await goTo(restored, 'Kasa');
    await expect(restored.getByText('Wyliczona gotówka: 0,00 zł.')).toBeVisible();
    await expect(restored.getByLabel(/Policzona liczba żetonów/)).toHaveCount(0);
  } finally {
    await target.close();
  }
});
