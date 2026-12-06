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
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).tap();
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
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Rozdaj przygotowane żetony' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rozpocznij grę' })).toBeDisabled();
});
