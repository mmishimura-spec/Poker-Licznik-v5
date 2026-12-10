import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { goTo } from '../pre-opening-ui';

// UI-02D (UI2-08–13): first configuration from players and cashbox through the ZERO opening to a single, durable initial
// stock; concrete duplicate message; restart without duplication; positive state only when true; Polish KPI; no overflow.
type Row = Record<string, unknown>;
async function dump(page: Page): Promise<Record<string, Row[]>> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('poker-licznik-v5-test');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, stores = Array.from(db.objectStoreNames), out: Record<string, unknown[]> = {};
      const tx = db.transaction(stores, 'readonly');
      for (const name of stores) { const all = tx.objectStore(name).getAll(); all.onsuccess = () => { out[name] = all.result; }; }
      tx.oncomplete = () => { db.close(); resolve(out as never); };
      tx.onerror = () => reject(tx.error);
    };
  }));
}
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toBeVisible();
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test('UI-02D: 8 players and 500 chips with ZERO opening; initial stock once, restart without duplication', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Pierwsza konfiguracja' })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Dodaj co najmniej dwóch graczy (Gracze)');
  await goTo(page, 'Gracze');
  const names = ['Alicja', 'Robert', 'Celina', 'Dawid', 'Ewa', 'Filip', 'Gosia', 'Henryk'];
  for (const name of [...names, 'Tymczasowy']) {
    await page.getByLabel('Nazwa gracza').fill(name);
    await page.getByRole('button', { name: 'Dodaj gracza' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  }
  await page.getByLabel('Nazwa gracza').fill(' alicja ');
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await expect(page.getByRole('alert')).toHaveText('Gracz o nazwie „alicja” już istnieje. Wybierz inną nazwę.');
  // GAP-UI-03 B before the opening: rename keeps identity, removal needs a confirmation.
  const temporary = (await dump(page)).players!.find(row => row.displayName === 'Tymczasowy')!;
  await page.getByText('Tymczasowy', { exact: true }).click();
  await page.getByLabel('Nowa nazwa — Tymczasowy').fill('Zastępczy');
  await page.getByRole('button', { name: 'Zmień nazwę' }).click();
  await saved(page);
  expect((await dump(page)).players!.find(row => row.id === temporary.id)).toMatchObject({ displayName: 'Zastępczy', revision: 1 });
  await page.getByLabel('Potwierdzam usunięcie gracza Zastępczy przed bilansem otwarcia.').check();
  await page.getByRole('button', { name: 'Usuń gracza Zastępczy' }).click();
  await saved(page);
  expect((await dump(page)).players).toHaveLength(8);

  // Kasetka: definitions and initial quantities on one screen, explicit zero, summary of count and nominal value.
  await goTo(page, 'Kasetka');
  await page.getByRole('button', { name: 'Dodaj kolor' }).click();
  await page.getByRole('button', { name: 'Dodaj kolor' }).click();
  for (const [i, [name, value, qty]] of [['Czerwony', '0,05', '300'], ['Niebieski', '0,10', '200'], ['Zielony', '0,25', '']].entries()) {
    await page.getByLabel('Nazwa koloru ' + (i + 1)).fill(name!);
    await page.getByLabel('Nominał (zł) ' + (i + 1)).fill(value!);
    await page.getByLabel('Ilość w kasetce ' + (i + 1)).fill(qty!);
  }
  await page.getByLabel('Potwierdzam, że wpisane ilości odpowiadają rzeczywistej zawartości kasetki.').check();
  await page.getByLabel('Ilość w kasetce 3').fill('0');
  await page.getByRole('button', { name: 'Zapisz definicje i ilości' }).click();
  await saved(page);
  await expect(page.getByText(/Razem: 500 żetonów · wartość nominalna 35,00 zł/)).toBeVisible();
  await noOverflow(page);
  // The draft survives a restart before the opening and is not part of the PRE_OPENING data.
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByLabel('Ilość w kasetce 1')).toHaveValue('300');
  await expect(page.getByLabel('Ilość w kasetce 3')).toHaveValue('0');
  expect(JSON.stringify((await dump(page)).chipSets)).not.toContain('300');
  await goTo(page, 'Rozgrywka');
  await expect(page.getByRole('note')).toContainText('Zatwierdź bilans otwarcia (Kasa)');

  await goTo(page, 'Kasa');
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('0');
  await page.getByLabel(/Potwierdzam zgodność rzeczywistej gotówki/).check();
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).click();
  await saved(page);
  await goTo(page, 'Rozgrywka');
  await expect(page.getByRole('note').first()).toContainText('Zapisz zapas początkowy (Kasetka)');
  await expect(page.getByRole('button', { name: 'Przygotuj grę' })).toBeDisabled();
  const opened = await dump(page);

  // One confirmed operation from the draft, no stock type to choose; a restart while PREPARED offers no second addition.
  await goTo(page, 'Kasetka');
  await expect(page.getByLabel('Czerwony · 0,05 zł')).toHaveValue('300');
  await expect(page.getByLabel('Rodzaj zmiany')).toHaveCount(0);
  await page.getByLabel('Potwierdzam, że to rzeczywista zawartość kasetki.').check();
  await page.getByRole('button', { name: 'Przygotuj zapis zapasu początkowego' }).click();
  await expect(page.getByRole('heading', { name: 'Wykonaj czynność fizyczną' })).toBeVisible();
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Przygotuj zapis zapasu początkowego' })).toBeDisabled();
  await goTo(page, 'Uzgodnienia');
  await page.getByLabel('Ustaliłem, że zapisany plan wykonano w całości.').check();
  await page.getByRole('button', { name: 'Zapisz ustalone pełne wykonanie' }).click();
  await page.getByRole('button', { name: 'Zatwierdź zapis w księdze' }).click();
  await expect(page.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('heading', { name: 'Zapas początkowy' })).toHaveCount(0);
  await expect(page.getByRole('row', { name: /Czerwony 0,05 zł 300 0 0 0/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Zielony 0,25 zł 0 0 0 0/ })).toBeVisible();
  await expect(page.getByText(/Razem: 500 żetonów · wartość nominalna 35,00 zł/)).toBeVisible();
  const done = await dump(page);
  expect(done.chipMovements!.filter(row => row.type === 'STOCK_ADD').map(row => row.quantity).sort()).toEqual([200, 300]);
  expect(done.operationIntents!.filter(row => row.operationType === 'CHIP_STOCK_CHANGE')).toHaveLength(1);
  for (const table of ['ledgerTransactions', 'ledgerEntries', 'accounts']) expect(done[table]).toEqual(opened[table]);
  expect(await page.evaluate(() => localStorage.getItem('poker-initial-stock-TEST'))).toBeNull();

  // Kasa: reserves of all players apart from cash; Statystyki: Polish KPI names only.
  await goTo(page, 'Kasa');
  await expect(page.getByRole('row', { name: 'Razem rezerwy 0,00 zł' })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(names.length + 2);
  await goTo(page, 'Statystyki');
  await expect(page.getByText('Rozegrane gry')).toBeVisible();
  await expect(page.getByText(/GKPI/)).toHaveCount(0);
  for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }, { width: 1180, height: 820 }]) {
    await page.setViewportSize(viewport);
    for (const section of ['Kasetka', 'Kasa', 'Gracze', 'Ustawienia', 'Rozgrywka']) { await goTo(page, section); await noOverflow(page); }
  }
});

// UI-02D fixes: the summary follows every row live (new and edited denominations, empty ≠ 0); a refused draft write is reported,
// is not presented as full success, and a restart offers no stale or automatic quantities.
test('UI-02D: live summary of new and edited rows; refused draft storage is reported and resumes safely', async ({ page }) => {
  await page.goto('/');
  await goTo(page, 'Kasetka');
  const summary = page.locator('.summary');
  await page.getByLabel('Nazwa koloru 1').fill('Czerwony');
  await page.getByLabel('Nominał (zł) 1').fill('0,05');
  await expect(summary).toContainText('Razem: 0 żetonów · wartość nominalna 0,00 zł · nieuwzględnione — brak ilości: 1');
  await page.getByLabel('Ilość w kasetce 1').fill('0');
  await expect(summary).toHaveText('Razem: 0 żetonów · wartość nominalna 0,00 zł. Wartość nominalna nie jest gotówką.');
  await page.getByLabel('Ilość w kasetce 1').fill('100');
  await page.getByRole('button', { name: 'Dodaj kolor' }).click();
  await page.getByLabel('Nazwa koloru 2').fill('Niebieski');
  await page.getByLabel('Ilość w kasetce 2').fill('50');
  await expect(summary).toContainText('Razem: 100 żetonów · wartość nominalna 5,00 zł · nieuwzględnione — brak lub niepoprawny nominał: 1');
  await page.getByLabel('Nominał (zł) 2').fill('0,10');
  await expect(summary).toContainText('Razem: 150 żetonów · wartość nominalna 10,00 zł.');
  await page.getByLabel('Nominał (zł) 1').fill('0,25');
  await expect(summary).toContainText('Razem: 150 żetonów · wartość nominalna 30,00 zł.');
  await page.getByLabel('Ilość w kasetce 2').fill('5x');
  await expect(summary).toContainText('niepoprawna ilość: 1');
  await page.getByLabel('Ilość w kasetce 2').fill('50');

  // The browser refuses the draft: definitions are saved, the operator is told the quantities were not.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('poker-initial-stock-')) throw new DOMException('Odmowa zapisu', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });
  await page.getByLabel('Potwierdzam, że wpisane ilości odpowiadają rzeczywistej zawartości kasetki.').check();
  await page.getByRole('button', { name: 'Zapisz definicje i ilości' }).click();
  await expect(page.getByRole('alert')).toContainText('Zapisano definicje żetonów, ale nie zapisano ilości');
  await expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toHaveCount(0);
  const stored = await dump(page);
  expect((stored.chipSets![0] as { colors: Row[] }).colors.map(row => row.denominationCents)).toEqual([25, 10]);
  expect(JSON.stringify(stored)).not.toContain('"quantity"');
  // Restart: no stale or automatic quantities, the step stays open until the quantities are confirmed again.
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByLabel('Ilość w kasetce 1')).toHaveValue('');
  await expect(page.getByLabel('Nominał (zł) 1')).toHaveValue('0,25');
  await goTo(page, 'Rozgrywka');
  await expect(page.getByRole('listitem').filter({ hasText: 'Zdefiniuj żetony i wpisz ich ilości' })).toContainText('Do wykonania');
  await goTo(page, 'Kasetka');
  await page.getByLabel('Ilość w kasetce 1').fill('100');
  await page.getByLabel('Ilość w kasetce 2').fill('50');
  await page.getByLabel('Potwierdzam, że wpisane ilości odpowiadają rzeczywistej zawartości kasetki.').check();
  await page.getByRole('button', { name: 'Zapisz definicje i ilości' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Zapisano.' })).toBeVisible();
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByLabel('Ilość w kasetce 1')).toHaveValue('100');
  await expect(page.locator('.summary')).toContainText('Razem: 150 żetonów · wartość nominalna 30,00 zł.');
});
