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
