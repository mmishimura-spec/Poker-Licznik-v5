import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type {} from './game-harness';
import { goTo } from '../pre-opening-ui';

// AS06-R3 / UI-02A on the V2 writer: no lease, a mandatory engine Web Lock and a fresh durable context before each
// action. Class A/B evidence. Data are synthetic; the harness seeds the TEST database of this isolated profile.
const harness = '/tests/browser/harness.html';
test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

type Row = Record<string, unknown>;
async function seed(page: Page, mode: 'open' | 'settled') {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async (settle) => {
    const dev = window.dev04;
    await dev.setup();
    if (settle) { await dev.settled(); await dev.cashControl('AFTER_GAME', 2300, dev.ids.session); }
  }, mode === 'settled');
}
async function openUi(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Otwieranie lokalnej bazy…')).toHaveCount(0);
  await expect(page.locator('.section-label')).not.toHaveText('Instalacja');
}
async function dump(page: Page): Promise<Record<string, Row[]>> {
  return page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('poker-licznik-v5-test');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, names = Array.from(db.objectStoreNames), out: Record<string, unknown[]> = {};
      const tx = db.transaction(names, 'readonly');
      for (const name of names) { const all = tx.objectStore(name).getAll(); all.onsuccess = () => { out[name] = all.result; }; }
      tx.oncomplete = () => { db.close(); resolve(out as never); };
      tx.onerror = () => reject(tx.error);
    };
  }));
}
async function root(page: Page) {
  const rows = (await dump(page)).metadata!;
  return rows.find((row) => 'businessRevision' in row && 'authorityEpoch' in row) as Row & { businessRevision: number;
    technicalRevision: number; authorityEpoch: number; activeDraftId: string | null };
}
async function visibility(page: Page, state: 'visible' | 'hidden') {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);
}
const financial = (image: Record<string, Row[]>) => JSON.stringify(['ledgerTransactions', 'ledgerEntries', 'chipMovements',
  'gameRevisions', 'cashReconciliations', 'operationIntents'].map((name) => image[name]));
const locksText = /Ta przeglądarka nie udostępnia wymaganych blokad Web Locks/;

test('A: no lease — after 3 h of controlled time, sleep and wake the tab writes without re-enabling and without renewals', async ({ page }) => {
  test.setTimeout(90_000);
  await seed(page, 'open');
  await page.clock.install();
  await openUi(page);
  const start = await root(page);
  expect(start).not.toHaveProperty('lease');
  expect(start).not.toHaveProperty('writerFencingToken');
  for (let hour = 0; hour < 3; hour++) {
    await visibility(page, 'hidden');
    await page.clock.runFor(60 * 60_000);
    await visibility(page, 'visible');
  }
  const idle = await root(page);
  // Nothing was written in the background: no timer, renewal or takeover exists in V2.
  expect(idle.technicalRevision).toBe(start.technicalRevision);
  expect(idle.businessRevision).toBe(start.businessRevision);
  await expect(page.getByRole('button', { name: 'Włącz zapis' })).toHaveCount(0);
  await goTo(page, 'Gracze');
  await page.getByLabel('Imię lub pseudonim').fill('Ewa');
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  expect((await dump(page)).players!.filter((row) => row.displayName === 'Ewa')).toHaveLength(1);
  expect((await root(page)).authorityEpoch).toBe(start.authorityEpoch);
});

test('A: a view outdated by another writer is refused before an envelope is built; waking reads the fresh state', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 } });
  try {
    const page = await context.newPage();
    await seed(page, 'open');
    await openUi(page);
    await goTo(page, 'Gracze');
    // A second document of the same origin changes the business state; the first tab is not notified.
    const other = await context.newPage();
    await other.goto(harness);
    await other.waitForFunction(() => Boolean(window.dev04));
    await other.evaluate(async () => { await window.dev04.doCommand({ type: 'PLAYER_CREATE', playerId: crypto.randomUUID(), displayName: 'Zofia' }); });
    await other.close();
    const before = await dump(page);
    await page.getByLabel('Imię lub pseudonim').fill('Ewa');
    await page.getByRole('button', { name: 'Dodaj gracza' }).click();
    await expect(page.getByRole('alert')).toHaveText('Dane na ekranie były nieaktualne. Nic nie zapisano. Sprawdź odświeżony stan przed ponowieniem czynności.');
    expect(await dump(page)).toEqual(before);
    await expect(page.getByRole('listitem').or(page.locator('summary')).filter({ hasText: 'Zofia' })).toBeVisible();
    // The refused action is not retried automatically; the operator repeats it on the fresh view.
    await page.getByLabel('Imię lub pseudonim').fill('Ewa');
    await page.getByRole('button', { name: 'Dodaj gracza' }).click();
    await expect(page.getByRole('status')).toHaveText('Zapisano.');
    expect((await dump(page)).players!.filter((row) => row.displayName === 'Ewa')).toHaveLength(1);

    const other2 = await context.newPage();
    await other2.goto(harness);
    await other2.waitForFunction(() => Boolean(window.dev04));
    await other2.evaluate(async () => { await window.dev04.doCommand({ type: 'PLAYER_CREATE', playerId: crypto.randomUUID(), displayName: 'Marek' }); });
    await other2.close();
    await visibility(page, 'hidden');
    await visibility(page, 'visible');
    await expect(page.locator('summary').filter({ hasText: 'Marek' })).toBeVisible();
  } finally { await context.close(); }
});

test('A: without the Web Locks API the app refuses clearly and writes nothing; the TEST diagnostic reports FAIL', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 } });
  try {
    const page = await context.newPage();
    await seed(page, 'open');
    const before = await dump(page);
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'locks', { configurable: true, get: () => undefined }); });
    await page.goto('/');
    await expect(page.getByRole('alert')).toHaveText(locksText);
    await expect(page.getByRole('alert')).toHaveCount(1);
    expect(await dump(page)).toEqual(before);
    // The TEST diagnostic still opens and reports the missing API instead of passing.
    await goTo(page, 'Ustawienia');
    await page.getByRole('button', { name: 'Uruchom test blokad' }).click();
    await expect(page.getByRole('row', { name: /Dostępność API FAIL/ })).toBeVisible();
    expect(await dump(page)).toEqual(before);
  } finally { await context.close(); }
});

test('A: a refused lock during an action is shown as a lock refusal and changes nothing', async ({ page }) => {
  await seed(page, 'open');
  await openUi(page);
  await goTo(page, 'Gracze');
  const before = await dump(page);
  await page.evaluate(() => {
    const original = LockManager.prototype.request;
    LockManager.prototype.request = function (this: LockManager, name: string, ...rest: unknown[]) {
      const callback = rest[rest.length - 1] as (lock: Lock | null) => unknown;
      if (name.endsWith(':writer')) return Promise.resolve().then(() => callback(null));
      return (original as (...args: unknown[]) => Promise<unknown>).call(this, name, ...rest);
    } as typeof original;
  });
  await page.getByLabel('Imię lub pseudonim').fill('Ewa');
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await expect(page.getByRole('alert')).toHaveText(locksText);
  expect(await dump(page)).toEqual(before);
});

test('A: sleep and restart during a physical intent keep the plan; the fresh view confirms and books exactly once', async ({ page }) => {
  await seed(page, 'open');
  await page.clock.install();
  await openUi(page);
  await goTo(page, 'Kasetka');
  const stock = page.getByRole('button', { name: 'Przygotuj zmianę zapasu' }).locator('xpath=ancestor::form');
  await stock.getByLabel('Czerwony').fill('7');
  await stock.getByLabel('Uzasadnienie zmiany').fill('Dodatkowe żetony syntetyczne');
  await stock.getByRole('button', { name: 'Przygotuj zmianę zapasu' }).click();
  await expect(page.getByRole('heading', { name: 'Wykonaj czynność fizyczną' })).toBeVisible();
  const prepared = await dump(page);
  await visibility(page, 'hidden');
  await page.clock.runFor(2 * 60 * 60_000);
  await visibility(page, 'visible');
  await page.reload();
  await goTo(page, 'Kasetka');
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Wykonaj czynność fizyczną' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' })).toHaveCount(0);
  expect(financial(await dump(page))).toBe(financial(prepared));
  await goTo(page, 'Uzgodnienia');
  await expect(page.locator('.reconcile li').filter({ hasText: 'Zmiana zapasu żetonów' })).toContainText('ustal rzeczywisty skutek');
  await page.getByLabel('Ustaliłem, że zapisany plan wykonano w całości.').check();
  await page.getByRole('button', { name: 'Zapisz ustalone pełne wykonanie' }).click();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toBeVisible();
  const confirmed = await dump(page);
  for (const table of ['ledgerTransactions', 'ledgerEntries', 'chipMovements']) expect(confirmed[table]).toEqual(prepared[table]);
  await page.getByRole('button', { name: 'Zatwierdź zapis w księdze' }).click();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
  await goTo(page, 'Kasetka');
  const done = await dump(page);
  expect(done.chipMovements!.filter((row) => row.quantity === 7)).toHaveLength(1);
  expect(done.operationIntents!.filter((row) => row.status === 'COMMITTED' && row.operationType === 'CHIP_STOCK_CHANGE')).toHaveLength(1);
  await expect(page.getByRole('row', { name: /Czerwony 0,05 zł 307/ })).toBeVisible();
});

test('B: abandoning a correction releases its draft without changing finances and unblocks ready and a new game', async ({ page }) => {
  test.setTimeout(60_000);
  await seed(page, 'settled');
  await openUi(page);
  const startCorrection = async () => {
    await goTo(page, 'Historia');
    await page.getByText(/^Gra 1 ·/).click();
    await page.getByRole('button', { name: 'Koryguj datę' }).locator('xpath=ancestor::form').getByLabel('Uzasadnienie').fill('Sprawdzenie daty');
    await page.getByRole('button', { name: 'Koryguj datę' }).click();
    await expect(page.getByRole('button', { name: 'Porzuć korektę' })).toBeVisible();
    await expect(page.getByRole('note')).toContainText('Rozpoczęto korektę zakończonej gry.');
  };
  const abandon = async () => {
    const before = await dump(page);
    await goTo(page, 'Historia');
    await page.getByRole('button', { name: 'Porzuć korektę' }).click();
    await expect(page.getByLabel('Uzasadnienie porzucenia korekty')).toBeFocused();
    await page.getByLabel('Uzasadnienie porzucenia korekty').fill('Data była prawidłowa');
    await page.getByRole('button', { name: 'Porzuć korektę' }).click();
    await expect(page.getByRole('button', { name: 'Porzuć korektę' })).toHaveCount(0);
    await expect(page.getByRole('note')).toHaveCount(0);
    const after = await dump(page);
    expect(financial(after)).toBe(financial(before));
    expect(after.games).toEqual(before.games);
    expect(after.gameDrafts).toEqual([]);
    expect((await root(page)).activeDraftId).toBeNull();
    const added = after.auditEvents!.filter((row) => !before.auditEvents!.some((old) => JSON.stringify(old) === JSON.stringify(row)));
    expect(added.map((row) => (row.payload as Row).action)).toEqual(['CORRECTION_CANCELLED']);
    expect((added[0]!.payload as Row).reason).toBe('Data była prawidłowa');
  };
  await startCorrection();
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await expect(page.getByRole('alert')).toHaveText('Brak uprawnienia do zapisu lub aktywna blokada. Sprawdź stan instalacji.');
  await abandon();
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await expect(page.getByRole('button', { name: 'Przygotuj grę' })).toBeVisible();

  await page.getByRole('button', { name: 'Kontrola przed grą' }).click();
  await page.getByLabel('Policzona gotówka (zł)').fill('23');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
  await expect(page.getByRole('button', { name: 'Kontrola przed grą' })).toBeVisible();
  await startCorrection();
  await goTo(page, 'Rozgrywka');
  await expect(page.getByRole('button', { name: 'Przygotuj grę' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await expect(page.getByRole('alert')).toHaveText('Brak uprawnienia do zapisu lub aktywna blokada. Sprawdź stan instalacji.');
  await abandon();
  // CORRECTION_START binds the corrected game as active; after CORRECTION_CANCEL the operator returns to ready again.
  await goTo(page, 'Rozgrywka');
  await page.getByRole('button', { name: 'Wróć do gotowości' }).click();
  await page.getByRole('button', { name: 'Przygotuj grę' }).click();
  await expect(page.getByRole('heading', { name: 'Skład i wpisowe' })).toBeVisible();
});

test('B: the domain refuses SESSION_CREATE during a correction and accepts it after CORRECTION_CANCEL', async ({ page }) => {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  const result = await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup(); await dev.settled(); await dev.cashControl('AFTER_GAME', 2300, ids.session);
    await dev.doCommand({ type: 'COMPLETED_RETURN_READY', gameId: ids.game });
    await dev.cashControl('BEFORE_GAME', 2300);
    const base = (await dev.image()).games![0] as { currentRevisionId: string };
    await dev.doCommand({ type: 'CORRECTION_START', gameId: ids.game, baseRevisionId: base.currentRevisionId, mode: 'METADATA_ONLY', reason: 'Sprawdzenie' });
    const create = { type: 'SESSION_CREATE', gameDate: '2026-12-05', gameId: crypto.randomUUID(), sessionId: crypto.randomUUID() };
    const refused = await dev.execute(await dev.prepare(create));
    const before = await dev.image();
    await dev.doCommand({ type: 'CORRECTION_CANCEL', gameId: ids.game, reason: 'Porzucona' });
    const after = await dev.image();
    const accepted = await dev.execute(await dev.prepare(create));
    return { refused, accepted: 'status' in accepted ? accepted.status : accepted,
      unchanged: ['ledgerTransactions', 'ledgerEntries', 'chipMovements', 'gameRevisions', 'games'].every((name) =>
        JSON.stringify(before[name]) === JSON.stringify(after[name])) };
  });
  expect(result.refused).toEqual({ error: 'AUTHORITY_DENIED' });
  expect(result.unchanged).toBe(true);
  expect(result.accepted).toBe('COMMITTED');
});

test('Diagnostic (TEST): real exclusive locks serialise and release online/offline, survive a restart and touch no game data', async ({ context, page }) => {
  await seed(page, 'open');
  await openUi(page);
  const before = await dump(page);
  await goTo(page, 'Ustawienia');
  await expect(page.getByText('poker-licznik-v5-test:diagnostic')).toBeVisible();
  for (const offline of [false, true]) {
    await context.setOffline(offline);
    await page.getByRole('button', { name: 'Uruchom test blokad' }).click();
    for (const name of ['Dostępność API', 'Dwa żądania exclusive', 'Zwolnienie po błędzie', 'Anulowanie oczekującego żądania'])
      await expect(page.getByRole('row', { name: new RegExp(name + ' PASS ' + (offline ? 'offline' : 'online')) })).toBeVisible();
  }
  await context.setOffline(false);
  await expect(page.getByRole('row', { name: /FAIL/ })).toHaveCount(0);
  // While the diagnostic lock is held, the real writer stays usable: the lock names are distinct.
  await page.getByRole('button', { name: 'Przygotuj test restartu' }).click();
  await expect(page.getByRole('row', { name: /Restart — przygotowanie PASS/ })).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Blokada diagnostyczna jest trzymana');
  await expect(page.getByRole('button', { name: 'Wyczyść wyniki' })).toBeDisabled();
  const held = await page.evaluate(async () => (await navigator.locks.query()).held!.map((row) => row.name));
  expect(held).toContain('poker-licznik-v5-test:diagnostic');
  expect(held).not.toContain('poker-licznik-v5-test:writer');
  await page.reload();
  await goTo(page, 'Ustawienia');
  await expect(page.getByRole('row', { name: /Ponowny zapis po restarcie PASS online/ })).toBeVisible();
  await expect(page.getByRole('note')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz raport diagnostyczny' }).click();
  const bytes = Buffer.concat(await (await (await download).createReadStream()).toArray());
  const report = JSON.parse(bytes.toString('utf8'));
  expect(report).toMatchObject({ kind: 'POKER_V5_WEB_LOCKS_DIAGNOSTIC', environment: 'TEST', lockName: 'poker-licznik-v5-test:diagnostic' });
  expect(report.steps.map((row: { result: string }) => row.result)).not.toContain('FAIL');
  await expect(page.getByText(createHash('sha256').update(bytes).digest('hex'), { exact: true })).toBeVisible();
  // Only the diagnostic localStorage record changed; IndexedDB is byte-for-byte the same.
  expect(await dump(page)).toEqual(before);
});

test('Diagnostic (TEST): rejected request, query timeout and failed restart marker release the diagnostic lock', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Otwieranie lokalnej bazy…')).toHaveCount(0);
  await goTo(page, 'Ustawienia');
  const error = page.getByRole('alert');
  const arm = page.getByRole('button', { name: 'Przygotuj test restartu' });
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('poker-lock-diagnostic-marker-')) throw new DOMException('Próba zapisu znacznika', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });
  await arm.click();
  await expect(error).toContainText('Próba zapisu znacznika');
  const state = () => page.evaluate(async () => {
    const { held, pending } = await navigator.locks.query();
    return [...(held ?? []), ...(pending ?? [])].filter(row => row.name?.endsWith(':diagnostic'));
  });
  await expect.poll(state).toEqual([]);
  await page.evaluate(() => {
    const request = navigator.locks.request;
    const query = navigator.locks.query;
    let rejected = false, queries = 0;
    navigator.locks.request = new Proxy(request, {
      apply(target, receiver, args) {
        if (String(args[0]).endsWith(':diagnostic') && !rejected) {
          rejected = true;
          return Promise.reject(new DOMException('Odmowa żądania', 'SecurityError'));
        }
        return Reflect.apply(target, receiver, args);
      },
    });
    navigator.locks.query = () => queries++ === 0 ? new Promise(() => undefined) : query.call(navigator.locks);
  });
  await page.getByRole('button', { name: 'Uruchom test blokad' }).click();
  await expect(page.getByRole('row', { name: /Dwa żądania exclusive FAIL/ })).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole('row', { name: /Anulowanie oczekującego żądania FAIL/ })).toBeVisible();
  await expect.poll(state).toEqual([]);
  await expect(page.getByRole('row', { name: /Restart .* PASS/ })).toHaveCount(0);
});
