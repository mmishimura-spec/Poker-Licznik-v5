import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type {} from './game-harness';
import { configureChips, goTo } from '../pre-opening-ui';

// UI-02B (UI2-04, UI2-05, GAP-UI-02 B). Class A evidence on the V2 writer. Synthetic data, isolated TEST profile.
// Financial oracle: independent of the UI and of the engine projections — derived only from the durable plan and checked
// against raw IndexedDB rows (double entry per transaction, cash account delta, chip movements per planned row).
const harness = '/tests/browser/harness.html';
test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

type Row = Record<string, unknown>;
type Image = Record<string, Row[]>;
async function dump(page: Page): Promise<Image> {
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
// SIMPLIFY-UX: the normal start is one START_DEAL. Seed a deal resolved as PARTIAL (only Robert received his chips), so the
// per-player continuation prepares BUY_IN for Alicja through the displayed UI; the plan sheet, confirmation and recovery
// below are the same physical-intent path.
async function buyInIntent(page: Page) {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => {
    const dev = window.dev04, { ids } = dev;
    await dev.setup();
    const matrix = await dev.preparation();
    await dev.doCommand({ type: 'ALLOCATION_ACCEPT', sessionId: ids.session, allocation: matrix });
    await dev.doCommand({ type: 'START_DEAL', sessionId: ids.session, allocation: matrix });
    const intent = await dev.active();
    const supplied = dev.observation(intent.plan, 'FULL');
    const observation = { ...supplied, effect: 'PARTIAL',
      cashMovements: supplied.cashMovements!.filter(row => row.playerId === ids.bob),
      chipMovements: supplied.chipMovements!.filter(row => row.playerId === ids.bob) };
    observation.cashInCents = observation.cashMovements.reduce((sum, row) => sum + row.amountCents, 0);
    await dev.doCommand({ type: 'INTENT_CONFIRM', intentId: intent.id, observation });
    await dev.doCommand({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL',
      selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId: observation.observationId }],
      reason: 'Alicja nie otrzymała żetonów' });
    if ((await dev.current()).safetyGates.cashCheckRequired) await dev.cashControl('MANUAL', 2100);
  });
  await openUi(page);
  await expect(page.getByRole('heading', { name: 'Dokończ rozdanie' })).toBeVisible();
  await page.locator('.row').filter({ has: page.getByText('Alicja', { exact: true }) })
    .getByRole('button', { name: 'Przygotuj wydanie' }).click();
  await expect(sheet(page)).toBeVisible();
}
async function openUi(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Otwieranie lokalnej bazy…')).toHaveCount(0);
}
const intentOf = (image: Image) => image.operationIntents!.find(row => row.operationType === 'BUY_IN') as Row & {
  id: string; status: string; observations: unknown[]; plan: { cashMovements: { direction: string; amountCents: number }[];
    chipMovements: { movementPlanId: string; quantity: number; colorId: string }[] } };
const added = (before: Image, after: Image, table: string) =>
  after[table]!.filter(row => !before[table]!.some(old => JSON.stringify(old) === JSON.stringify(row)));
// Business audit actions of a step, sorted (row order follows random ids); AUTO backup events are technical and excluded.
const business = (before: Image, after: Image) => added(before, after, 'auditEvents')
  .filter(row => !String((row.payload as Row).action).startsWith('BACKUP_'));
const actions = (before: Image, after: Image) => business(before, after).map(row => String((row.payload as Row).action)).sort();
const COMMIT = ['BUY_IN_COMMITTED', 'CARRY_IN_COMMITTED', 'INTENT_COMMITTED'];
// Independent oracle for one committed physical plan.
function oracle(before: Image, after: Image, plan: ReturnType<typeof intentOf>['plan']) {
  const entries = added(before, after, 'ledgerEntries') as { transactionId: string; accountId: string; signedAmountCents: number }[];
  const byTransaction = new Map<string, number>();
  for (const row of entries) byTransaction.set(row.transactionId, (byTransaction.get(row.transactionId) ?? 0) + row.signedAmountCents);
  const cashAccount = after.accounts!.find(row => row.type === 'CASH')!.id;
  const cashDelta = entries.filter(row => row.accountId === cashAccount).reduce((sum, row) => sum + row.signedAmountCents, 0);
  const planned = plan.cashMovements.reduce((sum, row) => sum + (row.direction === 'CASH_IN' ? row.amountCents : -row.amountCents), 0);
  const chips = added(before, after, 'chipMovements') as { quantity: number; chipColorId: string }[];
  return { balanced: [...byTransaction.values()].every(sum => sum === 0), transactions: byTransaction.size, cashDelta, planned,
    chips: chips.map(row => row.quantity).sort(), plannedChips: plan.chipMovements.map(row => row.quantity).sort() };
}
const sheet = (page: Page) => page.getByRole('heading', { name: 'Wykonaj czynność fizyczną' });
const confirmFull = async (page: Page) => {
  await page.getByLabel('Potwierdzam pełne wykonanie wskazanego planu.').check();
  await page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' }).click();
};

test('A: normal FULL — neutral plan sheet, one operator action, two separate durable commands, oracle exact once', async ({ page }) => {
  await buyInIntent(page);
  const before = await dump(page);
  const intent = intentOf(before);
  expect(intent.status).toBe('PREPARED');
  // Normal PREPARED is an instruction, not an alarm; amounts, owner and colours are explicit.
  await expect(sheet(page)).toBeVisible();
  const tile = sheet(page).locator('xpath=ancestor::section[1]');
  await expect(tile).not.toHaveClass(/danger/);
  await expect(tile.getByText('Przyjmij do kasy 2,00 zł')).toBeVisible();
  await expect(tile.getByText(/od Alicja/)).toBeVisible();
  await expect(tile.getByText(/przygotowana, czeka na wykonanie/)).toBeVisible();
  await expect(tile.getByRole('button', { name: 'Nie wykonano żadnego ruchu' })).toBeVisible();
  await expect(tile.getByRole('button', { name: 'Skutek nieznany' })).toBeVisible();
  // No automatic confirmation: the checkbox is mandatory.
  await page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' }).click();
  expect(await dump(page)).toEqual(before);
  await confirmFull(page);
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  await expect(sheet(page)).toHaveCount(0);
  const after = await dump(page);
  expect(actions(before, after)).toEqual([...COMMIT, 'INTENT_PHYSICAL_CONFIRMED'].sort());
  expect(intentOf(after).status).toBe('COMMITTED');
  // INTENT_CONFIRM and INTENT_COMMIT stay two separate durable commits: two correlations and two business revisions.
  const audits = business(before, after) as { correlationId: string; businessRevision: number }[];
  expect(new Set(audits.map(row => row.correlationId)).size).toBe(2);
  expect(new Set(audits.map(row => row.businessRevision)).size).toBe(2);
  const check = oracle(before, after, intent.plan);
  expect(check.balanced).toBe(true);
  expect(check.cashDelta).toBe(check.planned);
  expect(check.chips).toEqual(check.plannedChips);
});

test('A: commit interrupted after CONFIRM — no blind retry; restart shows “Dokończ zapis”, one commit, no physical repeat', async ({ page }) => {
  await buyInIntent(page);
  const before = await dump(page);
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'auditEvents' && value?.payload?.action === 'INTENT_COMMITTED') throw new DOMException('Przerwanie przed COMMIT', 'AbortError');
      return add.call(this, value, key);
    };
  });
  await confirmFull(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toBeVisible();
  const confirmed = await dump(page);
  expect(intentOf(confirmed).status).toBe('PHYSICAL_CONFIRMED');
  expect(actions(before, confirmed)).toEqual(['INTENT_PHYSICAL_CONFIRMED']);
  expect(confirmed.ledgerEntries).toEqual(before.ledgerEntries);
  // Restart: the durable state is read again; the plan is shown as already executed, the full-confirmation form is gone.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toBeVisible();
  await expect(page.getByText('Nie powtarzaj czynności fizycznej; dokończ wyłącznie zapis w księdze.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' })).toHaveCount(0);
  expect(await dump(page)).toEqual(confirmed);
  await goTo(page, 'Uzgodnienia');
  await expect(page.locator('.reconcile li').filter({ hasText: 'Wydanie wpisowego' })).toContainText('Dokończ zapis w księdze bez powtarzania czynności.');
  await page.getByRole('button', { name: 'Zatwierdź zapis w księdze' }).click();
  await expect(page.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
  const after = await dump(page);
  expect(actions(confirmed, after)).toEqual(COMMIT);
  const check = oracle(before, after, intentOf(before).plan);
  expect(check.balanced).toBe(true);
  expect(check.cashDelta).toBe(check.planned);
  expect(check.chips).toEqual(check.plannedChips);
});

for (const interruption of ['lost response', 'document hidden'] as const) {
  test(`A: ${interruption} after INTENT_CONFIRM — COMMIT is not sent; durable recovery completes once`, async ({ page }) => {
    await buyInIntent(page);
    const before = await dump(page);
    // Intervene after the native writer resolves and before UI code resumes.
    await page.evaluate((mode) => {
      const original = LockManager.prototype.request;
      let lost = false;
      const confirmed = () => new Promise<boolean>((resolve, reject) => {
        const request = indexedDB.open('poker-licznik-v5-test');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const all = request.result.transaction('operationIntents', 'readonly').objectStore('operationIntents').getAll();
          all.onsuccess = () => { request.result.close(); resolve(all.result.some(row => row.status === 'PHYSICAL_CONFIRMED')); };
        };
      });
      LockManager.prototype.request = async function (this: LockManager, ...args: unknown[]) {
        const result = await (original as (...rest: unknown[]) => Promise<unknown>).apply(this, args);
        if (!lost && String(args[0]).endsWith(':writer') && await confirmed()) {
          lost = true;
          if (mode === 'lost response') throw new Error('Odpowiedź utracona');
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
        }
        return result;
      } as typeof original;
    }, interruption);
    await confirmFull(page);
    await expect(page.getByRole('alert')).toBeVisible();
    if (interruption === 'document hidden') await expect(page.getByRole('alert')).toContainText('zapisu w księdze nie wysłano');
    const state = await dump(page);
    expect(intentOf(state).status).toBe('PHYSICAL_CONFIRMED');
    expect(actions(before, state)).toEqual(['INTENT_PHYSICAL_CONFIRMED']);
    await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Zatwierdź zapis w księdze' }).click();
    await expect(page.getByRole('heading', { name: 'Dokończ zapis w księdze' })).toHaveCount(0);
    const after = await dump(page);
    expect(after.auditEvents!.filter(row => (row.payload as Row).action === 'INTENT_COMMITTED')).toHaveLength(1);
    expect(oracle(before, after, intentOf(before).plan).cashDelta).toBe(200);
  });
}

test('A: a view outdated by another document (new observation) is refused; the full confirmation is not sent', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  try {
    const page = await context.newPage();
    await buyInIntent(page);
    const other = await context.newPage();
    await other.goto(harness);
    await other.waitForFunction(() => Boolean(window.dev04));
    await other.evaluate(async () => {
      const dev = window.dev04, intent = await dev.active();
      await dev.doCommand({ type: 'RECOVERY_OBSERVE', intentId: intent.id, scope: { kind: 'ORIGINAL', intentId: intent.id },
        observation: dev.observation(intent.plan, 'UNKNOWN') });
    });
    await other.close();
    const changed = await dump(page);
    await confirmFull(page);
    await expect(page.getByRole('alert')).toHaveText(/Dane na ekranie były nieaktualne\. Nic nie zapisano\./);
    expect(await dump(page)).toEqual(changed);
    expect(intentOf(changed).status).not.toBe('PHYSICAL_CONFIRMED');
    // The refreshed view is no longer a normal plan: no shortcut, only the recovery controls.
    await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' })).toHaveCount(0);
  } finally { await context.close(); }
});

test('A: double tap sends one confirmation and one commit; an envelope from the old context is refused (duplicate/stale)', async ({ page }) => {
  await buyInIntent(page);
  const stale = await page.evaluate(async () => {
    const { openGame } = await import('/app/game/index.ts' as string);
    const { prepare, id } = await import('/app/ui/commands.ts' as string);
    const api = await openGame('TEST');
    try {
      const current = await api.workspace();
      return await prepare(current, { type: 'INTENT_CONFIRM', intentId: current.intent.id,
        observation: { kind: 'PLAN_CONFIRMED', planHash: current.intent.planHash, observationId: id(), confirmedByOperator: true } });
    } finally { api.close(); }
  });
  const before = await dump(page);
  await page.getByLabel('Potwierdzam pełne wykonanie wskazanego planu.').check();
  await page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' }).dblclick();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  const after = await dump(page);
  expect(actions(before, after)).toEqual([...COMMIT, 'INTENT_PHYSICAL_CONFIRMED'].sort());
  // Replaying the PREPARED-context confirmation after commit changes nothing.
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  const replay = await page.evaluate(input => window.dev04.execute(input as never), stale);
  expect(replay).toHaveProperty('error');
  const replayed = await dump(page);
  expect(business(after, replayed)).toEqual([]);
  expect(replayed.ledgerEntries).toEqual(after.ledgerEntries);
  const check = oracle(before, after, intentOf(before).plan);
  expect(check.balanced && check.cashDelta === check.planned).toBe(true);
});

test('A: PARTIAL, NONE and UNKNOWN take no shortcut — no commit; recovery remains with its own steps', async ({ page }) => {
  await buyInIntent(page);
  const before = await dump(page);
  await page.getByText('Zapisz rzeczywiste wykonanie').click();
  const form = page.getByRole('button', { name: 'Zapisz zaobserwowany skutek' }).locator('xpath=ancestor::form');
  await form.getByLabel('Zakres wykonania').selectOption('PARTIAL');
  const fields = form.getByRole('textbox');
  for (let i = 0; i < await fields.count() - 1; i++) await fields.nth(i).fill('1');
  await form.getByLabel('Uzasadnienie').fill('Wydano tylko część');
  await form.getByRole('button', { name: 'Zapisz zaobserwowany skutek' }).click();
  await expect(page.getByRole('heading', { name: 'Operacja oczekuje na rozliczenie' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' })).toHaveCount(0);
  const partial = await dump(page);
  expect(actions(before, partial)).not.toContain('INTENT_COMMITTED');
  expect(partial.ledgerEntries).toEqual(before.ledgerEntries);
  const lastEffect = async () => (intentOf(await dump(page)).observations.at(-1) as Row | undefined)?.effect;
  await page.getByRole('button', { name: 'Skutek nieznany' }).click();
  await expect.poll(lastEffect).toBe('UNKNOWN');
  await expect(page.getByRole('button', { name: 'Przygotuj fizyczny krok recovery' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Nie wykonano żadnego ruchu' }).click();
  await expect.poll(lastEffect).toBe('NONE');
  const recorded = await dump(page);
  expect(intentOf(recorded).status).toBe('RECOVERY_REQUIRED');
  expect(actions(before, recorded)).not.toContain('INTENT_COMMITTED');
  expect(recorded.ledgerEntries).toEqual(before.ledgerEntries);
  // All recovery controls are still offered, in the sheet and in the reconciliation centre.
  await goTo(page, 'Uzgodnienia');
  await expect(page.getByRole('navigation', { name: 'Nawigacja główna' }).getByRole('button', { name: 'Uzgodnienia' }))
    .toHaveAccessibleDescription('Wymagane działania: 1');
  await expect(page.locator('.reconcile li.danger')).toContainText('wymaga uzgodnienia skutku');
  for (const name of ['Rozlicz wybrane fakty', 'Nie wykonano żadnego ruchu', 'Skutek nieznany'])
    await expect(page.getByRole('button', { name })).toHaveCount(1);
  await expect(page.getByText('Zapisz rzeczywiste wykonanie')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Przygotuj fizyczny krok recovery' })).toBeVisible();
});

test('UI2-05: centre lists cause, state and action; cash control and correction reachable; empty when nothing pending', async ({ page }) => {
  await page.goto(harness);
  await page.waitForFunction(() => Boolean(window.dev04));
  await page.evaluate(async () => { const dev = window.dev04; await dev.setup(); await dev.settled(); });
  await openUi(page);
  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' });
  // UX-23 R2: a settlement without cash flow requires no count; the centre is empty. A voluntary control started in Kasa
  // is listed in the centre until it is finished.
  await expect(nav.getByRole('button', { name: 'Uzgodnienia' })).not.toHaveAccessibleDescription('Wymagane działania: 1');
  await goTo(page, 'Uzgodnienia');
  await expect(page.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
  await goTo(page, 'Kasa');
  await page.getByRole('button', { name: 'Dobrowolna kontrola gotówki' }).click();
  await goTo(page, 'Uzgodnienia');
  await expect(page.locator('.reconcile li')).toContainText(['Rozpoczęta kontrola gotówki']);
  await page.getByLabel('Policzona gotówka (zł)').fill('1');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
  await expect(page.locator('.reconcile li.danger')).toContainText('Rozbieżność gotówki');
  await expect(page.locator('.reconcile li.danger')).toContainText('przygotuj uzupełnienie niedoboru');
  await expect(page.getByText(/Rozbieżność: /)).toBeVisible();
  await page.getByLabel('Policzona gotówka (zł)').fill('23');
  await page.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
  await expect(page.locator('.reconcile li.danger')).toContainText('Zakończ uzgodnienie po zgodnym liczeniu.');
  await page.getByRole('button', { name: 'Zakończ uzgodnienie' }).locator('xpath=ancestor::form').getByLabel('Uzasadnienie').fill('Ponowne liczenie');
  await page.getByRole('button', { name: 'Zakończ uzgodnienie' }).click();
  await expect(page.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
  // An open correction is listed with a way to the place where it is saved or abandoned.
  await goTo(page, 'Historia');
  await page.getByText(/^Gra 1 ·/).click();
  await page.getByRole('button', { name: 'Koryguj datę' }).locator('xpath=ancestor::form').getByLabel('Uzasadnienie').fill('Sprawdzenie');
  await page.getByRole('button', { name: 'Koryguj datę' }).click();
  await goTo(page, 'Uzgodnienia');
  await expect(page.locator('.reconcile li')).toContainText(['Rozpoczęta korekta zakończonej gry']);
  await page.getByRole('button', { name: 'Przejdź do Historii' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Historia');
  await expect(page.getByRole('button', { name: 'Porzuć korektę' })).toBeVisible();
});

test('UI2-05: restore pending (R) — activation, cash and chip controls are all in the centre and complete there', async ({ browser }) => {
  test.setTimeout(60_000);
  const source = await browser.newContext({ viewport: { width: 820, height: 1180 } });
  const target = await browser.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  try {
    const page = await source.newPage();
    await page.goto(harness);
    await page.waitForFunction(() => Boolean(window.dev04));
    await page.evaluate(async () => {
      const dev = window.dev04;
      await dev.setup(); await dev.settled(); await dev.cashControl('AFTER_GAME', 2300, dev.ids.session);
      await dev.doCommand({ type: 'COMPLETED_RETURN_READY', gameId: dev.ids.game });
    });
    await openUi(page);
    await goTo(page, 'Ustawienia');
    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Pobierz kopię zewnętrzną' }).click();
    const file = (await (await exported).path())!;
    const restored = await target.newPage();
    await openUi(restored);
    await goTo(restored, 'Ustawienia');
    await restored.getByLabel('Kopia JSON').setInputFiles(file);
    await restored.getByLabel('Przyczyna odtworzenia').fill('Próba centrum uzgodnień');
    await restored.getByLabel(/Potwierdzam pochodzenie kopii/).check();
    await restored.getByRole('button', { name: 'Sprawdź i odtwórz wskazany plik' }).click();
    await expect(restored.getByText('Zapisano.', { exact: true })).toBeVisible();
    await goTo(restored, 'Uzgodnienia');
    await expect(restored.locator('.reconcile li.danger')).toContainText('Odtworzona baza czeka na aktywację');
    await expect(restored.getByRole('heading', { name: 'Aktywacja odtworzonej bazy' })).toBeVisible();
    await expect(restored.getByRole('button', { name: 'Aktywuj po kontrolach' })).toBeDisabled();
    await restored.getByRole('button', { name: 'Kontrola po odtworzeniu' }).click();
    await restored.getByLabel('Policzona gotówka (zł)').fill('23');
    await restored.getByRole('button', { name: 'Zapisz rzeczywiste liczenie' }).click();
    await expect(restored.getByRole('status')).toHaveText('Zapisano.');
    await restored.getByRole('button', { name: 'Rozpocznij liczenie kolorów' }).click();
    await expect(restored.getByLabel(/ · oczekiwane \d+$/).first()).toBeVisible();
    for (const field of await restored.getByLabel(/ · oczekiwane \d+$/).all())
      await field.fill(/oczekiwane (\d+)$/.exec(await field.locator('xpath=..').innerText())![1]!);
    await restored.getByRole('button', { name: 'Zapisz rzeczywiste ilości' }).click();
    await expect(restored.getByRole('status')).toHaveText('Zapisano.');
    await restored.getByLabel('Kontrole fizyczne są aktualne.').check();
    await restored.getByRole('button', { name: 'Aktywuj po kontrolach' }).click();
    await expect(restored.getByRole('heading', { name: 'Wszystko w porządku' })).toBeVisible();
    await expect(restored.getByRole('navigation', { name: 'Nawigacja główna' }).getByRole('button', { name: 'Uzgodnienia' })).toHaveAccessibleDescription('');
  } finally { await source.close(); await target.close(); }
});

test('UI2-05: interrupted installation is listed in the centre, the only reachable section, with the existing continuation', async ({ page }) => {
  await page.goto('/');
  await configureChips(page);
  await goTo(page, 'Gracze');
  await page.getByLabel('Nazwa gracza').fill('Alicja');
  await page.getByRole('button', { name: 'Dodaj gracza' }).click();
  await goTo(page, 'Kasa');
  await page.getByLabel('Rzeczywista gotówka (zł)').fill('0');
  await page.getByLabel(/Potwierdzam zgodność rzeczywistej gotówki/).check();
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'auditEvents' && value.payload?.action === 'OPENING_BALANCE_COMMITTED') throw new DOMException('Przerwanie przed MAIN', 'AbortError');
      return add.call(this, value, key);
    };
  });
  await page.getByRole('button', { name: 'Zatwierdź bilans otwarcia' }).click();
  await expect(page.getByRole('heading', { name: 'Dokończ zapis instalacji' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Nawigacja główna' });
  await expect(nav.getByRole('button', { name: 'Kasa' })).toBeDisabled();
  await expect(nav.getByRole('button', { name: 'Uzgodnienia' })).toHaveAccessibleDescription('Wymagane działania: 1');
  await expect(nav.getByRole('button', { name: 'Uzgodnienia' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.reconcile li.danger')).toContainText('Przerwane przejście instalacji');
  await page.reload();
  await page.getByRole('button', { name: 'Wznów zapisane polecenie' }).click();
  await expect(page.getByRole('status')).toHaveText('Zapisano.');
  await expect(nav.getByRole('button', { name: 'Uzgodnienia' })).toHaveAccessibleDescription('');
});

test('C: iPad portrait — plan sheet and reconciliation centre without horizontal overflow (screenshots)', async ({ page }, info) => {
  await buyInIntent(page);
  await expect(sheet(page)).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(await overflow()).toBe(false);
  await page.screenshot({ path: info.outputPath('ui-02b-plan-sheet-820x1180.png'), fullPage: true });
  await goTo(page, 'Uzgodnienia');
  expect(await overflow()).toBe(false);
  const target = await page.getByRole('button', { name: 'Potwierdź wykonanie i zapisz' }).boundingBox();
  expect(target!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: info.outputPath('ui-02b-centre-820x1180.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await overflow()).toBe(false);
  await page.screenshot({ path: info.outputPath('ui-02b-centre-390x844.png'), fullPage: true });
});
