import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { configureChips, goTo } from '../pre-opening-ui';

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });
test('Tablet: actual opening, guarded preparation, Worker allocation and durable draft', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Rozgrywka zablokowana' })).toBeVisible();
  await configureChips(page);
  await goTo(page, 'Gracze');
  for (const player of ['Alicja', 'Robert']) {
    await page.getByLabel('Nazwa gracza').fill(player);
    await page.getByRole('button', { name: 'Dodaj gracza' }).tap();
    await expect(page.getByRole('listitem').filter({ hasText: player })).toBeVisible();
  }
  await page.reload();
  for (const [section, view] of [['Kasetka', 'Stan kasetki'], ['Historia', 'Historia rozgrywek'],
    ['Statystyki', 'Statystyki rozgrywek'], ['Gracze', 'Lista graczy'], ['Kasa', 'Bilans otwarcia']]) {
    await goTo(page, section!);
    await expect(page.getByRole('heading', { name: view! })).toBeVisible();
  }
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('20');
  for (const player of ['Alicja', 'Robert']) await page.getByLabel('Rezerwa (zł) — ' + player).fill('10');
  await page.getByLabel('Policzona liczba żetonów — Niebieski').fill('600');
  await page.getByLabel(/Potwierdzam rzeczywiste ilości/).check();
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
  await expect(page.getByRole('button', { name: 'Włącz zapis' })).toBeVisible();
  await page.getByRole('button', { name: 'Włącz zapis' }).tap();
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
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  await page.getByRole('button', { name: 'Skutek nieznany' }).tap();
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
    await expect(restored.getByLabel('Nazwa koloru 1')).toHaveValue('');
    await restored.getByLabel('Kopia JSON').setInputFiles(file);
    await restore.click();
    await expect(restored.getByLabel('Nazwa koloru 1')).toHaveValue('Niebieski');
    await restored.reload();
    await expect(restored.getByRole('heading', { name: 'Rozgrywka zablokowana' })).toBeVisible();
    await goTo(restored, 'Gracze');
    await expect(restored.getByRole('listitem').filter({ hasText: 'Anna' })).toBeVisible();
    await goTo(restored, 'Kasa');
    await expect(restored.getByLabel('Rezerwa (zł) — Anna')).toHaveValue('0');
    await expect(restored.getByLabel('Policzona liczba żetonów — Niebieski')).toHaveValue('');
    await expect(restored.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
  } finally {
    await target.close();
  }
});
