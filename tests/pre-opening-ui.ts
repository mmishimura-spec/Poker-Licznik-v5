import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

export async function goTo(page: Page, section: string) {
  await page.getByRole('navigation', { name: 'Nawigacja główna' }).getByRole('button', { name: section, exact: true }).click();
}

// UI-02D: definitions and the initial quantity draft are entered together in Kasetka before the opening balance.
export async function configureChips(page: Page, quantity = '600') {
  await goTo(page, 'Kasetka');
  await page.getByLabel('Nazwa koloru 1').fill('Niebieski');
  await page.getByLabel('Nominał (zł) 1').fill('0,05');
  await page.getByLabel('Ilość w kasetce 1').fill(quantity);
  await page.getByRole('button', { name: 'Zapisz definicje i ilości' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toBeVisible();
}

export async function registerPhysicalStock(page: Page, quantity = 600, inventory = true) {
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('row', { name: /Niebieski 0,05 zł 0 0 0 0/ })).toBeVisible();
  // SIMPLIFY-UX (UX-17/19): the initial stock is one conscious confirmation of existing contents; no plan sheet follows.
  await page.getByLabel('Niebieski · 0,05 zł').fill(String(quantity));
  await page.getByLabel('Potwierdzam, że to rzeczywista zawartość kasetki.').check();
  await page.getByRole('button', { name: 'Zapisz zapas początkowy' }).click();
  await expect(page.getByRole('row', { name: new RegExp('Niebieski 0,05 zł ' + quantity + ' 0 0 0') })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Zapas początkowy' })).toHaveCount(0);
  if (!inventory) return;
  await page.getByRole('button', { name: 'Rozpocznij liczenie kolorów' }).click();
  await page.getByLabel('Dostępne · oczekiwane ' + quantity).fill(String(quantity));
  for (const label of ['W grze', 'Wyłączone', 'Brakujące']) await page.getByLabel(label + ' · oczekiwane 0').fill('0');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste ilości' }).click();
  await expect(page.getByRole('button', { name: 'Rozpocznij liczenie kolorów' })).toBeVisible();
}
