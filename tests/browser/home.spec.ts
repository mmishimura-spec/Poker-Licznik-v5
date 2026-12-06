import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });
test('Tablet: actual opening, guarded preparation, Worker allocation and durable draft', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Konfiguracja instalacji' })).toBeVisible();
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('20');
  for (const [index, player] of ['Alicja', 'Robert'].entries()) {
    await page.getByRole('button', { name: 'Dodaj rezerwę gracza' }).tap();
    await page.getByLabel('Gracz ' + (index + 1), { exact: true }).fill(player);
    await page.getByLabel('Rezerwa (zł)', { exact: true }).nth(index).fill('10');
  }
  await page.getByLabel('Nazwa koloru 1').fill('Niebieski');
  await page.getByLabel('Nominał (zł)').fill('0,05');
  await page.getByLabel('Policzona liczba żetonów').fill('600');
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
