import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { goTo } from '../pre-opening-ui';

// TEST V7 (Issue #20): the TEST V6 configuration of the iPad — eight players, one colour (red 1 zł, 100 in the cashbox),
// 8 × 100 zł at the 10 zł limit — installed and played only through the UI.
test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });
type Row = Record<string, unknown>;
const names = ['Alicja', 'Bartek', 'Celina', 'Dawid', 'Ewa', 'Filip', 'Grażyna', 'Henryk'];
const confirmation = 'Potwierdzam, że wszystkie wpłaty przyjęto, a żetony wydano zgodnie z tabelą.';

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
const idle = (page: Page) => expect(page.getByText('Przetwarzanie…')).toHaveCount(0, { timeout: 30_000 });

// Players are added in a scrambled order; every table shows the order of the player list (UX-32).
async function install(page: Page) {
  await page.goto('/');
  await goTo(page, 'Kasetka');
  await page.getByLabel('Nazwa koloru 1').fill('Czerwony');
  await page.getByLabel('Nominał (zł) 1').fill('1');
  await page.getByLabel('Ilość w kasetce 1').fill('100');
  await page.getByRole('button', { name: 'Zapisz definicje i ilości' }).click();
  await idle(page);
  // UX-30: a narrow icon column with an explicit accessible name and a 48 px target.
  const trash = page.getByRole('button', { name: 'Usuń kolor Czerwony' });
  expect(await trash.boundingBox()).toMatchObject({ width: 48, height: 48 });
  await goTo(page, 'Gracze');
  for (const name of [...names].reverse()) {
    await page.getByLabel('Nazwa gracza').fill(name);
    await page.getByRole('button', { name: 'Dodaj gracza' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
  }
  await goTo(page, 'Kasa');
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('0');
  await page.getByLabel(/Potwierdzam zgodność rzeczywistej gotówki/).check();
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).click();
  await idle(page);
  // UX-31: the initial stock is recorded only in Kasetka; Kasa and Rozgrywka point there.
  await expect(page.getByLabel('Potwierdzam, że to rzeczywista zawartość kasetki.')).toHaveCount(0);
  await goTo(page, 'Rozgrywka');
  await expect(page.getByLabel('Potwierdzam, że to rzeczywista zawartość kasetki.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Przejdź do: Kasetka' }).click();
  await page.getByLabel('Potwierdzam, że to rzeczywista zawartość kasetki.').check();
  await page.getByRole('button', { name: 'Zapisz zapas początkowy' }).click();
  await idle(page);
  await expect(page.getByRole('heading', { name: 'Zapas początkowy' })).toHaveCount(0);
  await goTo(page, 'Rozgrywka');
  await expect(page.locator('table.start tbody tr td:nth-child(2)')).toHaveText(names);
  for (const name of names) await page.getByLabel('Gra: ' + name).check();
  await page.getByLabel('Wspólna wpłata (zł)').fill('100');
  await expect(page.locator('.start-table .summary'))
    .toHaveText('Graczy: 8 · wpłaty do kasy 800,00 zł · pula 80,00 zł · rezerwy po rozdaniu 720,00 zł');
  await page.getByRole('button', { name: 'Rozdziel żetony' }).click();
  await idle(page);
  await expect(page.getByRole('heading', { name: 'Rozdaj żetony i przyjmij wpłaty' })).toBeVisible();
  // UX-32/33: the deal table in list order, with the totals of chips and of the reserves afterwards.
  await expect(page.locator('table.deal tbody tr td:first-child')).toHaveText(names);
  await expect(page.locator('table.deal tfoot tr').first()).toHaveText(/Razem\s*800,00 zł\s*80\s*80,00 zł\s*720,00 zł/);
  await expect(page.locator('table.deal tfoot tr').nth(1)).toHaveText(/W kasetce po\s*20/);
}

// The independent oracle: one START_DEAL committed once, one OPENING funding per player, cash 800, pool 80, reserves 720,
// red chips available 20, the game in progress and no further confirmation.
async function expectStarted(page: Page) {
  await expect(page.getByRole('note').filter({ hasText: 'Następna czynność' })).toContainText('Gra trwa');
  await expect(page.locator('.hero strong')).toHaveText('80,00 zł');
  const data = await dump(page);
  const accounts = data.accounts as { id: string; type: string }[];
  const sum = (type: string) => Math.abs((data.ledgerEntries as { accountId: string; signedAmountCents: number }[])
    .filter(row => accounts.find(account => account.id === row.accountId)!.type === type).reduce((total, row) => total + row.signedAmountCents, 0));
  expect([sum('CASH'), sum('GAME_POOL'), sum('PLAYER_RESERVE')]).toEqual([80000, 8000, 72000]);
  const deals = (data.operationIntents as { operationType: string; status: string; terminalFundingEvents: unknown[] }[])
    .filter(row => row.operationType === 'START_DEAL');
  expect(deals.map(row => [row.status, row.terminalFundingEvents.length])).toEqual([['COMMITTED', 8]]);
  expect((data.operationIntents as { operationType: string }[]).filter(row => row.operationType === 'BUY_IN')).toEqual([]);
  expect((data.games as { status: string; origin: string }[]).filter(row => row.origin === 'OPERATIONAL').map(row => row.status)).toEqual(['IN_PROGRESS']);
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('row', { name: /Czerwony 1,00 zł 20 80 0 0/ })).toBeVisible();
  await goTo(page, 'Rozgrywka');
}

test('UX-35: the normal starting deal is confirmed once and the game is active', async ({ page }) => {
  test.setTimeout(120_000);
  await install(page);
  await page.getByLabel(confirmation).check();
  await page.getByRole('button', { name: 'Zatwierdź rozdanie' }).click();
  await idle(page);
  await expectStarted(page);
});

// TEST V6 cause: the deal takes minutes; the iPad locks or the app is switched, and the in-memory preparation is
// forgotten on pagehide/visibilitychange. The sheet used to turn into a generic recovery ("przygotowana wcześniej").
// Now the same plan stays confirmable by one conscious confirmation; nothing is confirmed automatically.
test('UX-35: screen lock and restart during the deal keep one confirmation, nothing automatic', async ({ page }) => {
  test.setTimeout(120_000);
  await install(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByRole('heading', { name: 'Rozdanie czeka na potwierdzenie' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Rozdanie czeka na potwierdzenie' })).toBeVisible();
  await expect(page.getByText(/Nie powtarzaj rozdania/).first()).toBeVisible();
  const before = await dump(page);
  expect((before.operationIntents as { operationType: string; status: string; observations: unknown[] }[])
    .filter(row => row.operationType === 'START_DEAL').map(row => [row.status, row.observations.length])).toEqual([['PREPARED', 0]]);
  // UX-34: a one-line summary, per-player details on demand.
  await expect(page.locator('.plan-sheet, .warning').locator('p.summary')).toHaveText('Graczy: 8 · wpłaty 800,00 zł · żetony do gry 80,00 zł');
  await page.getByText('Szczegóły per gracz').click();
  await expect(page.locator('table.deal tbody tr td:first-child')).toHaveText(names);
  await page.getByLabel(confirmation).check();
  await page.getByRole('button', { name: 'Zatwierdź rozdanie' }).click();
  await idle(page);
  await expectStarted(page);
});

// A real interruption inside the confirmation (after the durable PHYSICAL_CONFIRMED, before the ledger) is completed
// without repeating the deal; a second completion is refused, nothing is booked twice.
test('UX-35: a real interruption after the confirmation is completed once, without duplication', async ({ page }) => {
  test.setTimeout(120_000);
  await install(page);
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'auditEvents' && value?.payload?.action === 'INTENT_COMMITTED') throw new DOMException('Przerwanie', 'AbortError');
      return add.call(this, value, key);
    };
  });
  await page.getByLabel(confirmation).check();
  await page.getByRole('button', { name: 'Zatwierdź rozdanie' }).click();
  await idle(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toBeVisible();
  const interrupted = await dump(page);
  expect(interrupted.ledgerTransactions).toHaveLength(0);
  await page.getByRole('button', { name: 'Zatwierdź zapis w księdze' }).click();
  await idle(page);
  await expectStarted(page);
});

// UX-34: a partial deal — chosen players only — books exactly those players once; the rest continue by BUY_IN.
test('UX-34: a partial deal books only the selected players, once', async ({ page }) => {
  test.setTimeout(120_000);
  await install(page);
  await page.reload();
  await page.getByText('Częściowe — tylko część graczy otrzymała żetony').click();
  for (const name of ['Alicja', 'Bartek', 'Celina']) await page.getByLabel('Otrzymał(a) żetony i wpłacił(a): ' + name).check();
  await page.getByLabel('Uzasadnienie').first().fill('Przerwane rozdanie');
  await page.getByRole('button', { name: 'Zapisz częściowe rozdanie' }).click();
  await idle(page);
  const data = await dump(page);
  const deal = (data.operationIntents as { operationType: string; status: string; terminalFundingEvents: { playerId: string }[];
    observations: { effect: string }[] }[]).find(row => row.operationType === 'START_DEAL')!;
  expect([deal.status, deal.terminalFundingEvents.length, deal.observations.map(row => row.effect)]).toEqual(['RESOLVED_PARTIAL', 3, ['PARTIAL']]);
  const players = data.players as { id: string; displayName: string }[];
  expect(deal.terminalFundingEvents.map(row => players.find(player => player.id === row.playerId)!.displayName).sort())
    .toEqual(['Alicja', 'Bartek', 'Celina']);
  await expect(page.getByRole('heading', { name: 'Dokończ rozdanie' })).toBeVisible();
});

// UX-34: nothing dealt — one action records NONE and cancels the plan without net effect; the deal can be prepared again.
test('UX-34: nothing dealt cancels the deal without effect', async ({ page }) => {
  test.setTimeout(120_000);
  await install(page);
  await page.getByRole('button', { name: 'Nic nie wydano — anuluj rozdanie' }).click();
  await idle(page);
  await expect(page.getByRole('heading', { name: 'Rozdanie przygotowane' })).toBeVisible();
  const data = await dump(page);
  const deal = (data.operationIntents as { operationType: string; status: string; observations: { effect: string }[] }[])
    .find(row => row.operationType === 'START_DEAL')!;
  expect([deal.status, deal.observations.map(row => row.effect)]).toEqual(['CANCELLED', ['NONE']]);
  expect(data.ledgerTransactions).toHaveLength(0);
});
