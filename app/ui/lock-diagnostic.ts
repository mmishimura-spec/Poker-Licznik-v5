// AS06-R3 / UI-02A: TEST-only diagnostic of the real Web Locks API inside the running PWA, so the owner can
// verify the iPad without a Mac inspector. It uses its own lock name, never `<database>:writer`, touches no
// IndexedDB, OPFS or cache data and writes only its own diagnostic record in localStorage. It is not a
// substitute for the writer tests; it shows that the platform serialises and releases exclusive locks.

export type StepId = 'API' | 'SERIALIZATION' | 'ERROR_RELEASE' | 'ABORT_RELEASE' | 'RESTART_ARMED' | 'RESTART_RELEASE';
export interface Step { id: StepId; result: 'PASS' | 'FAIL'; detail: string; at: string; online: boolean; standalone: boolean }
interface Marker { pageId: string; armedAt: string; online: boolean }

const holdLimitMs = 5000;
export const diagnosticLockName = (databaseName: string) => databaseName + ':diagnostic';
const resultsKey = (databaseName: string) => 'poker-lock-diagnostic-' + databaseName;
const markerKey = (databaseName: string) => 'poker-lock-diagnostic-marker-' + databaseName;
const writeKey = (databaseName: string) => 'poker-lock-diagnostic-write-' + databaseName;
// One id per document. A new id after reload or app restart proves the previous holder was destroyed.
let page: string | undefined;
export const pageId = () => page ??= crypto.randomUUID();

export function standalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
function step(id: StepId, pass: boolean, detail: string): Step {
  return { id, result: pass ? 'PASS' : 'FAIL', detail, at: new Date().toISOString(), online: navigator.onLine, standalone: standalone() };
}
function manager() {
  const locks = navigator.locks;
  return typeof locks?.request === 'function' && typeof locks.query === 'function' ? locks : null;
}
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
function within<T>(promise: Promise<T>, label: string) {
  return Promise.race([promise, wait(holdLimitMs).then(() => { throw new Error(label + ': brak odpowiedzi w ' + holdLimitMs + ' ms'); })]);
}
async function state(locks: LockManager, name: string) {
  const snapshot = await locks.query();
  return { held: (snapshot.held ?? []).filter(row => row.name === name).length, pending: (snapshot.pending ?? []).filter(row => row.name === name).length };
}
async function free(locks: LockManager, name: string) {
  return locks.request(name, { mode: 'exclusive', ifAvailable: true }, lock => lock !== null);
}

export function api(): Step {
  const locks = manager();
  return step('API', locks !== null, locks ? 'navigator.locks.request i query dostępne' : 'Brak Web Locks: zapis aplikacji jest zablokowany');
}

// Two exclusive requests: B must stay pending while A holds the lock and run only after A releases it.
export async function serialization(name: string): Promise<Step> {
  const locks = manager();
  if (!locks) return api();
  const order: string[] = [];
  let release!: () => void, acquired!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const got = new Promise<void>(resolve => { acquired = resolve; });
  try {
    const a = locks.request(name, { mode: 'exclusive' }, async lock => { order.push(lock ? 'A+' : 'A0'); acquired(); await held; order.push('A-'); });
    await within(got, 'A');
    const b = locks.request(name, { mode: 'exclusive' }, async lock => { order.push(lock ? 'B+' : 'B0'); });
    await wait(150);
    const during = await state(locks, name);
    order.push('held=' + during.held + ',pending=' + during.pending);
    release();
    await within(Promise.all([a, b]), 'A/B');
    const after = await state(locks, name);
    const expected = ['A+', 'held=1,pending=1', 'A-', 'B+'];
    const pass = JSON.stringify(order) === JSON.stringify(expected) && after.held === 0 && after.pending === 0;
    return step('SERIALIZATION', pass, order.join(' → ') + '; po: held=' + after.held + ',pending=' + after.pending);
  } catch (error) {
    release();
    return step('SERIALIZATION', false, String(error));
  }
}

// A callback that throws must release the lock; the next request gets it immediately.
export async function errorRelease(name: string): Promise<Step> {
  const locks = manager();
  if (!locks) return api();
  try {
    const failed = await locks.request(name, { mode: 'exclusive' }, () => { throw new Error('diagnostic failure'); })
      .then(() => false, (error: unknown) => error instanceof Error && error.message === 'diagnostic failure');
    const next = await within(free(locks, name), 'po błędzie');
    return step('ERROR_RELEASE', failed && next, 'błąd przekazany=' + failed + ', lock wolny po błędzie=' + next);
  } catch (error) { return step('ERROR_RELEASE', false, String(error)); }
}

// An aborted pending request leaves no queue entry and does not block the next exclusive request.
export async function abortRelease(name: string): Promise<Step> {
  const locks = manager();
  if (!locks) return api();
  let release!: () => void, acquired!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const got = new Promise<void>(resolve => { acquired = resolve; });
  try {
    const a = locks.request(name, { mode: 'exclusive' }, async () => { acquired(); await held; });
    await within(got, 'A');
    const controller = new AbortController();
    const b = locks.request(name, { mode: 'exclusive', signal: controller.signal }, () => true)
      .then(() => 'ACQUIRED', (error: unknown) => error instanceof DOMException ? error.name : String(error));
    await wait(100);
    controller.abort();
    const aborted = await within(b, 'B');
    release();
    await within(a, 'A');
    const after = await state(locks, name);
    const next = await within(free(locks, name), 'po przerwaniu');
    return step('ABORT_RELEASE', aborted === 'AbortError' && after.pending === 0 && next,
      'B=' + aborted + ', pending po=' + after.pending + ', lock wolny=' + next);
  } catch (error) {
    release();
    return step('ABORT_RELEASE', false, String(error));
  }
}

// The document keeps the lock until it is destroyed. The operator then closes the PWA (or it is killed)
// and starts it again, online or offline; verifyRestart runs in the new document.
export async function armRestart(databaseName: string): Promise<Step> {
  const locks = manager();
  if (!locks) return api();
  const name = diagnosticLockName(databaseName);
  let acquired!: (value: boolean) => void;
  const got = new Promise<boolean>(resolve => { acquired = resolve; });
  void locks.request(name, { mode: 'exclusive', ifAvailable: true }, lock => {
    acquired(lock !== null);
    return lock ? new Promise<never>(() => undefined) : undefined;
  });
  const holding = await within(got, 'uzbrojenie');
  if (holding) localStorage.setItem(markerKey(databaseName), JSON.stringify({ pageId: pageId(), armedAt: new Date().toISOString(), online: navigator.onLine } satisfies Marker));
  return step('RESTART_ARMED', holding, holding ? 'Lock trzymany przez ten dokument. Zamknij aplikację całkowicie i uruchom ją ponownie.' : 'Lock zajęty (inny dokument albo wcześniejsze przygotowanie w tym dokumencie)');
}

export function armed(databaseName: string): Marker | null {
  try { return JSON.parse(localStorage.getItem(markerKey(databaseName)) ?? 'null') as Marker | null; } catch { return null; }
}

// In a new document: the lock of the destroyed holder must be free, and a diagnostic write under the lock
// must succeed and read back. Nothing outside the diagnostic record is written.
export async function verifyRestart(databaseName: string): Promise<Step | null> {
  const marker = armed(databaseName);
  if (!marker || marker.pageId === pageId()) return null;
  const locks = manager();
  if (!locks) return api();
  const name = diagnosticLockName(databaseName);
  try {
    const value = JSON.stringify({ pageId: pageId(), armedAt: marker.armedAt, writtenAt: new Date().toISOString() });
    const written = await within(locks.request(name, { mode: 'exclusive', ifAvailable: true }, lock => {
      if (!lock) return false;
      localStorage.setItem(writeKey(databaseName), value);
      return localStorage.getItem(writeKey(databaseName)) === value;
    }), 'po restarcie');
    localStorage.removeItem(markerKey(databaseName));
    return step('RESTART_RELEASE', written, 'uzbrojono ' + marker.armedAt + (marker.online ? ' online' : ' offline') +
      '; nowy dokument: lock wolny i zapis diagnostyczny ' + (written ? 'odczytany' : 'NIEUDANY'));
  } catch (error) { return step('RESTART_RELEASE', false, String(error)); }
}

export function history(databaseName: string): Step[] {
  try { return JSON.parse(localStorage.getItem(resultsKey(databaseName)) ?? '[]') as Step[]; } catch { return []; }
}
export function record(databaseName: string, steps: Step[]) {
  const all = [...history(databaseName), ...steps].slice(-40);
  localStorage.setItem(resultsKey(databaseName), JSON.stringify(all));
  return all;
}
export function clear(databaseName: string) {
  for (const key of [resultsKey, markerKey, writeKey]) localStorage.removeItem(key(databaseName));
}
export async function report(databaseName: string, steps: Step[]) {
  const body = { kind: 'POKER_V5_WEB_LOCKS_DIAGNOSTIC', environment: 'TEST', origin: location.origin, lockName: diagnosticLockName(databaseName),
    userAgent: navigator.userAgent, standalone: standalone(), online: navigator.onLine, createdAt: new Date().toISOString(), steps };
  const text = JSON.stringify(body, null, 2);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return { text, sha256: Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('') };
}
