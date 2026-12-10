import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function goTo(page: Page, section: string) {
  await page.getByRole('navigation', { name: 'Nawigacja główna' }).getByRole('button', { name: section, exact: true }).click();
}

export async function configureChips(page: Page) {
  await goTo(page, 'Ustawienia');
  await page.getByLabel('Nazwa koloru 1').fill('Niebieski');
  await page.getByLabel('Nominał (zł) 1').fill('0,05');
  await page.getByRole('button', { name: 'Zapisz definicje żetonów' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
}

export async function registerPhysicalStock(page: Page, quantity = 600, inventory = true) {
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('row', { name: /Niebieski 0 0 0 0/ })).toBeVisible();
  const stock = page.getByRole('button', { name: 'Przygotuj zmianę zapasu' }).locator('xpath=ancestor::form');
  await stock.getByLabel('Niebieski').fill(String(quantity));
  await stock.getByLabel('Uzasadnienie zmiany').fill('Fizycznie policzony stan początkowy');
  await stock.getByRole('button', { name: 'Przygotuj zmianę zapasu' }).click();
  await page.getByLabel('Potwierdzam pełne wykonanie wskazanego planu.').check();
  await page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' }).click();
  await expect(page.getByRole('row', { name: new RegExp('Niebieski ' + quantity + ' 0 0 0') })).toBeVisible();
  if (!inventory) return;
  await page.getByRole('button', { name: 'Rozpocznij liczenie kolorów' }).click();
  await page.getByLabel('Dostępne · oczekiwane ' + quantity).fill(String(quantity));
  for (const label of ['W grze', 'Wyłączone', 'Brakujące']) await page.getByLabel(label + ' · oczekiwane 0').fill('0');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste ilości' }).click();
  await expect(page.getByRole('button', { name: 'Rozpocznij liczenie kolorów' })).toBeVisible();
}
