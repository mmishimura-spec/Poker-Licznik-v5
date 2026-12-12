import { useEffect, useRef, useState } from 'react';
import { openGame, RedemptionRequiresSettlement } from '../game';
import { cutoverPreOpening, installedVersion } from '../storage/internal/cutover';
import { baseline, StorageError } from '../storage/internal/schema';
import { environments } from '../environment';
import type { Setup } from '../storage/internal/setup';
import type { Environment } from '../storage/internal/schema';
import { money, send } from './commands';
import type { Api, Workspace } from './commands';
import { lockRefusal, locksAvailable, sameView, UiRefusal } from './context';
import { LockDiagnostic } from './diagnostics';
import { BuildTile } from './about';
import { releaseLabel, shortCommit } from '../build-info';
import { Form, Tile } from './forms';
import { Activate, BackupPanel, ContinueInstallation, Install, SetupPlayers } from './installation';
import { CashboxState, draftComplete, InitialStock, readDraft, SetupCashbox, SetupChecklist, setupSteps } from './cashbox';
import { CashControl, ChipControl, GamePanel, Recovery, Reserves, StockChanges, Withdrawal } from './operations';
import type { FreshPreparation } from './recovery';
import { Reconciliation, reconciliationItems } from './reconciliation';
import { ChipSettings, History, Players, Settings, Statistics } from './views';

const sections = ['Rozgrywka', 'Uzgodnienia', 'Kasa', 'Kasetka', 'Historia', 'Statystyki', 'Gracze', 'Ustawienia'] as const;
type Section = typeof sections[number];
const glyphs = ['game', 'reconcile', 'cash', 'chips', 'history', 'stats', 'players', 'settings'] as const;
function Icon({ kind }: { kind: typeof glyphs[number] }) {
  const paths = {
    game: 'M12 2 21 12 12 22 3 12Z', reconcile: 'M5 12l4 4 10-10 M4 4h9 M4 20h16',
    cash: 'M3 6h18v12H3z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    chips: 'M3 7a9 4 0 1 0 18 0 9 4 0 1 0-18 0 M3 7v5c0 5 18 5 18 0V7 M3 12v5c0 5 18 5 18 0v-5',
    history: 'M4 13a8 8 0 1 1 2 5 M4 7v6h6 M12 7v5l3 2', stats: 'M4 4v16h16 M8 15v-4 M13 15V7 M18 15v-7',
    players: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M2 20v-2a6 6 0 0 1 12 0v2 M16 6a3 3 0 0 1 0 5 M17 14a5 5 0 0 1 5 5v1',
    settings: 'M4 6h16M4 12h16M4 18h16 M8 4v4M16 10v4M11 16v4',
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true"><path d={paths[kind]} /></svg>;
}
const errorMessages: Record<string, string> = {
  AUTHORITY_DENIED: 'Brak uprawnienia do zapisu lub aktywna blokada. Sprawdź stan instalacji.',
  REVISION_CONFLICT: 'Stan zmienił się w innej operacji. Sprawdź odświeżone dane przed ponowieniem.',
  RECOVERY_REQUIRED: 'Wymagane uzgodnienie. Nie wykonuj ponownie czynności fizycznej.',
  STORAGE_QUOTA_EXCEEDED: 'Brak bezpiecznej rezerwy miejsca. Nie wykonuj nowej czynności fizycznej.',
  DATA_INVALID: 'Wykryto niespójne dane. Zapis został wstrzymany.',
  BACKUP_CHECKSUM_MISMATCH: 'Zawartość kopii nie zgadza się z sumą kontrolną.',
  VALIDATION_FAILED: 'Dane lub warunki operacji są niepoprawne.',
  PLAN_CONFIRMED_STATE_CHANGED: 'Pełne wykonanie zapisano, ale zapisu w księdze nie wysłano, bo stan operacji się zmienił. ' +
    'Nie powtarzaj czynności fizycznej; sprawdź Uzgodnienia.',
  VIEW_STALE: 'Dane na ekranie były nieaktualne. Nic nie zapisano. Sprawdź odświeżony stan przed ponowieniem czynności.',
};
const locksText = 'Ta przeglądarka nie udostępnia wymaganych blokad Web Locks albo odmówiła blokady. Zapis jest wyłączony, ' +
  'dane pozostają bez zmian. Uruchom zainstalowaną aplikację w aktualnym Safari i zamknij pozostałe jej okna.';
// UX-03/04: the recognised cause is named from the durable state the action was refused against; otherwise the general
// message stays (no guessing). Engine refusals carry only a code.
function causeOf(code: string, root?: Workspace['root']) {
  if (!root || code !== 'AUTHORITY_DENIED') return '';
  const gates = root.safetyGates, found = [
    ...gates.locks.map(lock => 'blokada: ' + lock.reason),
    ...(root.activeOperationIntentId ? ['niedokończona operacja fizyczna (Uzgodnienia)'] : []),
    ...(gates.cashCheckRequired ? ['wymagana kontrola gotówki (Kasa)'] : []),
    ...(gates.chipInventoryRequired ? ['wymagana inwentaryzacja żetonów (Kasetka)'] : []),
  ];
  return found.length ? ' Aktywne wymagania: ' + found.join('; ') + '.' : '';
}
function failureText(error: unknown, root?: Workspace['root']) {
  if (lockRefusal(error)) return locksText;
  if (error instanceof RedemptionRequiresSettlement) return 'Ten zwrot wymaga standardowego rozliczenia. Wybierz rozpoczęcie podliczania.';
  const code = error instanceof Error && 'code' in error ? String(error.code) : error instanceof Error ? error.message : String(error);
  if (error instanceof Error && error.name === 'ZodError') return 'Sprawdź wymagane pola, kwoty i dozwolone wartości.';
  if (error instanceof Error && error.name === 'AbortError') return 'Obliczenia anulowano.';
  return (errorMessages[code] ?? code) + causeOf(code, root);
}
const stages = { PREPARATION: 'Przygotowanie', IN_PROGRESS: 'Gra w toku', COUNTING: 'Podliczanie', COMPLETED: 'Rozliczona' };

function workerMessage(worker: ServiceWorker, message: object) {
  return new Promise<{ pending?: boolean; ok?: boolean; protocol?: number; selected?: string | null; target?: string }>((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => { channel.port1.close(); reject(new Error('Brak odpowiedzi Workera.')); }, 20000);
    channel.port1.onmessage = event => {
      clearTimeout(timeout); channel.port1.close(); resolve(event.data);
    };
    worker.postMessage(message, [channel.port2]);
  });
}

export function Home({ environment }: { environment: Environment }) {
  const [api, setApi] = useState<Api>();
  const [work, setWork] = useState<Workspace | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [opening, setOpening] = useState(true);
  const [cutover, setCutover] = useState(false);
  const [incompatible, setIncompatible] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [section, setSection] = useState<Section>('Rozgrywka');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [online, setOnline] = useState(navigator.onLine);
  const [light, setLight] = useState(() => localStorage.getItem('poker-theme-' + environment) === 'light');
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [preparation, setPreparation] = useState<FreshPreparation>();
  const documentEpoch = useRef(0);
  const actionEpoch = useRef(0);
  const active = useRef(false);
  const refreshRevision = useRef(0);
  const transaction = useRef<Workspace | null>(null);
  const channel = useRef<BroadcastChannel>(null);
  const opened = useRef<Api>(null);

  useEffect(() => {
    let alive = true;
    openGame(environment).then(async current => {
      if (!alive) { current.close(); return; }
      opened.current = current;
      setApi(current);
      const state = await current.inspect();
      if (state.stage === 'FINAL' || state.stage === 'CONSISTENT') {
        if (state.root?.authorityStatus === 'ACTIVE' && navigator.locks) await current.resumeAuto();
        if (alive) setWork(await current.workspace());
      }
      else if (state.stage === 'UNASSIGNED' || state.stage === 'ABSENT') setSetup(await current.setup());
      else {
        setUnavailable(true);
        setInterrupted(true);
        setFailure('Wykryto przerwane przejście instalacji. Dane zabezpieczono przed zapisem.');
        if (state.root) setWork(await current.workspace());
      }
    }).catch(async error => {
      if (!alive) return;
      setUnavailable(true); setFailure(failureText(error));
      const physical = error instanceof StorageError && error.code === 'UNKNOWN_CONTRACT_VERSION' ?
        await installedVersion(environments[environment].databaseName).catch(() => null) : null;
      if (!alive) return;
      // GAP-AS07-01 D: data of another schema is refused before mutation. Only V1 pre-opening TEST has a cutover.
      if (physical !== null && physical !== 10 && physical !== baseline * 10) setIncompatible(physical / 10);
      else setCutover(environment === 'TEST' && error instanceof StorageError &&
        ['DATA_INVALID', 'UNKNOWN_CONTRACT_VERSION'].includes(error.code));
    }).finally(() => { if (alive) setOpening(false); });
    return () => { alive = false; opened.current?.close(); opened.current = null; };
  }, [environment]);

  useEffect(() => {
    const refresh = () => {
      if (opening || active.current || !opened.current) return;
      const current = opened.current;
      const revision = ++refreshRevision.current;
      const latest = () => revision === refreshRevision.current && opened.current === current && !active.current;
      current.inspect().then(async state => {
        const pending = state.binding !== undefined;
        const nextWork = state.root ? await current.workspace() : null;
        const nextSetup = !state.root && !pending ? await current.setup() : null;
        if (!latest()) return;
        setWork(nextWork); setSetup(nextSetup);
        setUnavailable(pending); setInterrupted(pending);
      }).catch(error => {
        if (latest()) { setWork(null); setSetup(null); setUnavailable(true); setFailure(failureText(error)); }
      });
    };
    const network = () => setOnline(navigator.onLine);
    // After sleep or app switching the view is read again from the durable state; nothing is renewed or retried.
    const forgetPreparation = () => { ++documentEpoch.current; setPreparation(undefined); };
    const wake = () => {
      if (document.visibilityState === 'visible') refresh();
      else forgetPreparation();
    };
    window.addEventListener('pagehide', forgetPreparation);
    const broadcasts = new BroadcastChannel('poker-v5-' + environment);
    channel.current = broadcasts;
    broadcasts.onmessage = refresh;
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      ++refreshRevision.current;
      broadcasts.close(); channel.current = null;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('pagehide', forgetPreparation);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, [environment, opening]);
  useEffect(() => {
    const serviceWorker = navigator.serviceWorker;
    if (!import.meta.env.PROD || !serviceWorker) return;
    let alive = true;
    let stopTracking: (() => void) | undefined;
    const track = (reg: ServiceWorkerRegistration) => {
      if (!alive) return;
      setRegistration(reg);
      let revision = 0;
      let installing: ServiceWorker | null = null;
      const inspect = () => {
        if (!alive) return;
        const ticket = ++revision;
        if (reg.waiting) { setWaiting(reg.waiting); return; }
        const worker = reg.active;
        if (!worker) { setWaiting(undefined); return; }
        workerMessage(worker, { type: 'GET_UPDATE_STATE' }).then(reply => {
          if (alive && ticket === revision) setWaiting(reply.protocol === 2 && reply.pending ? worker : undefined);
        }, () => { if (alive && ticket === revision) setWaiting(undefined); });
      };
      const trackInstalling = () => {
        installing?.removeEventListener('statechange', inspect);
        installing = reg.installing;
        installing?.addEventListener('statechange', inspect);
        inspect();
      };
      trackInstalling();
      reg.addEventListener('updatefound', trackInstalling);
      serviceWorker.addEventListener('controllerchange', inspect);
      stopTracking = () => {
        installing?.removeEventListener('statechange', inspect);
        reg.removeEventListener('updatefound', trackInstalling);
        serviceWorker.removeEventListener('controllerchange', inspect);
      };
    };
    serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(track, () => {
      if (alive) setFailure('Nie udało się przygotować powłoki offline.');
    });
    return () => { alive = false; stopTracking?.(); };
  }, []);
  const locks = locksAvailable();
  const disabled = busy || !locks || unavailable;
  const recovering = work?.root.authorityStatus === 'RECOVERY_PENDING';

  function run(action: () => Promise<unknown>, done = 'Zapisano.') {
    if (active.current || !api) return;
    active.current = true;
    ++refreshRevision.current;
    transaction.current = work;
    actionEpoch.current = documentEpoch.current;
    setBusy(true); setFailure(undefined); setNotice(undefined);
    const shown = work;
    void (async () => {
      try {
        if (!locksAvailable()) throw new UiRefusal('LOCKS_UNAVAILABLE');
        if (shown) {
          // Fresh durable context before the envelope is built; a different view is refused without sending.
          const current = await api.workspace();
          if (!current || !sameView(shown, current)) throw new UiRefusal('VIEW_STALE');
          transaction.current = current;
        }
        if (setup && JSON.stringify(setup) !== JSON.stringify(await api.setup())) throw new UiRefusal('VIEW_STALE');
        await action();
        setNotice(done);
        channel.current?.postMessage('changed');
      } catch (error) {
        setPreparation(undefined);
        setFailure(failureText(error, transaction.current?.root ?? shown?.root));
      } finally {
        try {
          const state = await api.inspect();
          setWork(state.root ? await api.workspace() : null);
          const pending = state.stage === 'ROOT_PREPARED' || state.stage === 'LOCAL_PREPARED' ||
            state.stage === 'MAIN_COMMITTED' || state.stage === 'LOCAL_COMMITTED';
          setSetup(!state.root && !pending ? await api.setup() : null);
          setUnavailable(pending); setInterrupted(pending);
        } catch (error) { setFailure(failureText(error)); setWork(null); setSetup(null); setUnavailable(true); }
        active.current = false;
        transaction.current = null;
        setBusy(false);
      }
    })();
  }
  async function exec(payload: unknown, guard?: (current: Workspace) => void) {
    const current = transaction.current;
    if (!api || !current) throw new Error('Dane instalacji są niedostępne.');
    if (guard && (actionEpoch.current !== documentEpoch.current || document.visibilityState !== 'visible')) throw new Error('PLAN_CONFIRMED_STATE_CHANGED');
    guard?.(current);
    const epoch = documentEpoch.current;
    setPreparation(undefined);
    const { response, instruction } = await send(api, current, payload).catch(async (error: unknown) => {
      // A refusal may still have committed durable evidence (RECOVERY_REQUIRED); the next step reads the stored state.
      transaction.current = await api.workspace().catch(() => null) ?? current;
      throw error;
    });
    const next = await api.workspace();
    transaction.current = next;
    if (instruction && response.status === 'COMMITTED' && 'result' in response &&
      response.result.phase === 'PREPARED' && next?.intent?.id === instruction.intentId &&
      next.root.dataGenerationId === current.root.dataGenerationId && next.root.dataGenerationId === response.result.dataGenerationId &&
      next.root.authorityEpoch === current.root.authorityEpoch && next.root.recoveryRevision === response.result.recoveryRevision &&
      epoch === documentEpoch.current && document.visibilityState === 'visible') {
      setPreparation({ ...instruction, intentRevision: next.intent.intentRevision, dataGenerationId: next.root.dataGenerationId,
        authorityEpoch: next.root.authorityEpoch, recoveryRevision: next.root.recoveryRevision });
    }
    return response;
  }
  const context = api && work ? { api, work, run, exec, disabled, preparation } : null;
  const items = reconciliationItems(work, interrupted, preparation);
  const shownSection = interrupted ? 'Uzgodnienia' : section;
  const switchTheme = () => {
    localStorage.setItem('poker-theme-' + environment, light ? 'dark' : 'light');
    setLight(!light);
  };
  const activationSafe = locks && !busy && !unavailable && !interrupted && !work?.game && !work?.draft && !work?.intent && !work?.root.transition && !work?.root.appProcess &&
    !work?.root.pendingMigrationId && !work?.root.safetyGates.locks.length && !work?.root.safetyGates.cashCheckRequired &&
    !work?.root.safetyGates.chipInventoryRequired && (!work || work.root.authorityStatus === 'ACTIVE');
  const updateTile = registration && <Tile title="Aktualizacje">
    <p>Sprawdzenie pobiera nową wersję w tle. Aktywacja jest możliwa wyłącznie w stabilnym stanie.</p>
    <button disabled={busy || !online} onClick={() => run(() => registration.update(), 'Sprawdzono dostępność aktualizacji.')}>Sprawdź aktualizację</button></Tile>;
  const diagnostic = import.meta.env.MODE === 'test' && section === 'Ustawienia' && !opening && <LockDiagnostic />;
  const about = section === 'Ustawienia' && !opening && !interrupted && <BuildTile />;
  async function update() {
    if (!waiting || !activationSafe || !api || !registration ||
      waiting !== registration.waiting && waiting !== registration.active) throw new UiRefusal('VIEW_STALE');
    const state = await api.inspect();
    const root = state.root;
    if (state.binding) throw new Error('Aktualizacja poczeka na dokończenie przejścia.');
    if (root && (state.stage !== 'FINAL' || root.activeGameId || root.activeDraftId || root.activeOperationIntentId ||
      root.appProcess || root.pendingMigrationId || root.safetyGates.locks.length || root.safetyGates.cashCheckRequired ||
      root.safetyGates.chipInventoryRequired)) throw new Error('Aktualizacja poczeka na stabilny stan.');
    const info = await workerMessage(waiting, { type: 'GET_UPDATE_STATE' });
    if (info.protocol !== 2 || !info.target) throw new Error('Niezgodny protokół aktualizacji.');
    const answer = await workerMessage(waiting, { type: 'ACTIVATE_UPDATE', protocol: 2,
      source: info.selected ?? null, target: info.target, shellAsset: new URL(import.meta.url).pathname, root: root ?? null, local: state.local ?? null,
      setup: root ? null : await api.setup() });
    if (!answer.ok) throw new Error('Nie udało się aktywować aktualizacji w obecnym stanie.');
    await new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        waiting.removeEventListener('statechange', changed);
        if (error) reject(error); else resolve();
      };
      const changed = () => {
        if (waiting.state === 'activated') finish();
        else if (waiting.state === 'redundant') finish(new Error('Worker aktualizacji został zastąpiony.'));
      };
      const timeout = setTimeout(() => finish(new Error('Worker nie zakończył aktywacji. Sprawdź aktualizację ponownie.')), 20000);
      waiting.addEventListener('statechange', changed);
      changed();
    });
    location.reload();
  }
  const stage = work?.game ? stages[work.game.status] : !work ? 'Instalacja' :
    work.initialStockConfirmed ? 'Gotowość' : 'Zapas początkowy do potwierdzenia';
  return <div className={'shell' + (light ? ' light' : '')}>
    <a className="skip" href="#content">Przejdź do treści</a>
    <aside className="rail">
      <div className="brand"><div className="mark">♦</div><div><strong>Poker Licznik</strong><small className="version" data-testid="version">{releaseLabel()}</small>
        <small>{shortCommit() ?? 'commit nieznany'}</small></div></div>
      <nav aria-label="Nawigacja główna">{sections.map((name, i) => <button key={name} aria-label={name}
        aria-describedby={name === 'Uzgodnienia' && items.length ? 'reconcile-count' : undefined}
        disabled={interrupted && name !== 'Uzgodnienia'} aria-current={shownSection === name ? 'page' : undefined} onClick={() => setSection(name)}><Icon kind={glyphs[i]!} /><span>{name}</span>
        {name === 'Uzgodnienia' && items.length > 0 && <span className={'count' + (items.some(row => row.severity === 'danger') ? ' alert' : '')}
          id="reconcile-count" aria-hidden="false"><span className="sr">Wymagane działania: </span>{items.length}</span>}</button>)}</nav>
      <div className="rail-end"><button aria-label="Zmień motyw" onClick={switchTheme}>{light ? '◐' : '◑'}</button>
        <span>v5 · {environment}</span></div>
    </aside>
    <main id="content">
      <header className="top"><p className="mobile-brand"><strong>Poker Licznik</strong> <small data-testid="mobile-version">{releaseLabel()}</small></p><div><div className="section-label"><span className="dot" />{stage}</div>
        <h1>{shownSection}</h1></div><div className="badges"><span className="badge">{environment}</span><span className="badge">{online ? 'Online' : 'Offline'}</span></div></header>
      <div className="announcements">
        {opening && <p role="status">Otwieranie lokalnej bazy…</p>}
        {failure && <p className="banner danger" role="alert">{failure}</p>}
        {busy && <p className="banner" role="status">Przetwarzanie…</p>}
        {!busy && notice && <p className="banner" role="status">{notice}</p>}
        {waiting && <div className="banner row"><span>{activationSafe ? 'Aktualizacja dostępna' : 'Aktualizacja poczeka na stabilny stan'}</span>
          <button disabled={!activationSafe} onClick={() => run(update)}>Aktywuj aktualizację</button></div>}
        {!opening && !locks && failure !== locksText && <p className="banner danger" role="alert">{locksText}</p>}
        {work?.draft?.state === 'CORRECTION' && <p className="banner" role="note">Rozpoczęto korektę zakończonej gry. Zapisz ją albo porzuć w sekcji Historia; do tego czasu powrót do gotowości, nowa gra i aktywacja aktualizacji są wstrzymane.</p>}
        {work?.root.safetyGates.locks.map(lock => <p className="banner danger" key={lock.lock} role="alert">{lock.reason}</p>)}
      </div>
      {incompatible !== null && <Tile title="Niezgodna wersja danych">
        <p>Dane na tym urządzeniu mają schemat {incompatible}, a ta wersja aplikacji obsługuje wyłącznie schemat {baseline}.
          Aplikacja niczego nie zmieniła ani nie usunęła. Nie ma migracji tych danych.</p>
        {environment === 'TEST' ? <p>Kontrolowana czysta instalacja TEST wymaga osobnej zgody właściciela: zamknij wszystkie karty
          i instalacje aplikacji, ręcznie usuń dane tej witryny TEST (lub usuń aplikację z ekranu początkowego), a następnie zainstaluj ją ponownie.</p> :
          <p>Nie usuwaj danych. Zgłoś niezgodność przed dalszym użyciem.</p>}
      </Tile>}
      {cutover && <Tile title="Kontrolowane przejście TEST do V2">
        <p>Wybierz zweryfikowaną kopię konfiguracji sprzed bilansu. Zamknij wszystkie pozostałe karty i stare instalacje.</p>
        <Form disabled={busy} label="Odtwórz konfigurację i odetnij V1" action={async data => {
          const file = data.get('file');
          if (!(file instanceof File) || !file.size) throw new Error('Wybierz kopię konfiguracji.');
          await cutoverPreOpening(file);
          location.reload();
        }} run={action => {
          if (busy) return;
          setBusy(true);
          void action().catch(error => setFailure(failureText(error))).finally(() => setBusy(false));
        }}>
          <label>Kopia konfiguracji V1<input name="file" type="file" accept=".json" required /></label>
          <label><input type="checkbox" required /> Potwierdzam kopię i kontrolowane odcięcie V1.</label>
        </Form>
      </Tile>}
      {!opening && api && setup && !unavailable && <>
        {section === 'Uzgodnienia' && <Tile title="Wszystko w porządku" className="ok"><p role="status"><span aria-hidden="true">✓ </span>
          Nie ma żadnych operacji ani kontroli wymagających Twojego działania.</p></Tile>}
        {section === 'Rozgrywka' && <SetupChecklist steps={setupSteps({ players: setup.players.length, definitions: Boolean(setup.chipSet),
          quantities: draftComplete(readDraft(environment, setup.chipSet), setup.chipSet?.colors.map(color => color.colorId) ?? []),
          opened: false, stock: false, ready: false })} open={setSection} />}
        {section === 'Kasa' && <Install api={api} setup={setup} environment={environment} run={run} disabled={busy} />}
        {section === 'Kasetka' && <SetupCashbox key={setup.chipSet?.chipSetId ?? 'empty'} api={api} setup={setup} run={run} disabled={busy} environment={environment} />}
        {section === 'Historia' && <Tile title="Historia rozgrywek"><p>Brak rozgrywek przed bilansem otwarcia.</p></Tile>}
        {section === 'Statystyki' && <Tile title="Statystyki rozgrywek"><p>Brak danych do obliczenia statystyk.</p></Tile>}
        {section === 'Gracze' && <SetupPlayers api={api} setup={setup} run={run} disabled={busy} />}
        {section === 'Ustawienia' && <div className="cards">
          {updateTile}
          <BackupPanel api={api} work={null} setup={setup} environment={environment} run={run} disabled={busy} />
        </div>}
      </>}
      {interrupted && api && <ContinueInstallation api={api} environment={environment} run={run} disabled={busy} />}
      {interrupted && <Tile title="Wymagane działania"><ol className="reconcile">{items.map(row =>
        <li key={row.key} className={row.severity}><strong>{row.cause}</strong><small>Stan: {row.state}</small><span>{row.action}</span></li>)}</ol></Tile>}
      {context && !interrupted && <>
          {section === 'Uzgodnienia' && <Reconciliation {...context} items={items} open={setSection} />}
          {recovering && section === 'Rozgrywka' && <Activate {...context} />}
          {recovering && section === 'Kasa' && <CashControl {...context} />}
          {recovering && section === 'Kasetka' && <ChipControl {...context} />}
          {recovering && (section === 'Gracze' || section === 'Ustawienia') &&
            <Tile title={section}><p>Zapis niedostępny do zakończenia recovery.</p></Tile>}
          {recovering && section === 'Ustawienia' && updateTile}
          {!recovering && section === 'Rozgrywka' && <><div className="hero"><div><p>Pula rozgrywki</p>
            <strong>{money(work?.pool ? work.balances.get(work.pool.id) ?? 0 : 0)}</strong>
            <small>{work?.game ? 'Gra ' + work.game.gameNumber + ' · ' + work.game.gameDate : 'Brak aktywnej gry'}</small></div>
            <div className="hero-art" aria-hidden="true">♦</div></div>
            {!context.work.game && !context.work.initialStockConfirmed && <><SetupChecklist steps={setupSteps({ players: context.work.players.length,
              definitions: true, quantities: true, opened: true, stock: false, ready: false })} open={setSection} /></>}
            <GamePanel {...context} /></>}
          {!recovering && section === 'Kasa' && <div className="cards">
            {/* UX-31: the initial stock is recorded only in Kasetka; Kasa points there. */}
            {!context.work.game && !context.work.initialStockConfirmed && <Tile title="Zapas początkowy">
              <p>Bilans otwarcia jest zatwierdzony. Zapas początkowy żetonów zapisz jednym potwierdzeniem w Kasetce.</p>
              <button className="primary" onClick={() => setSection('Kasetka')}>Przejdź do Kasetki</button></Tile>}
            <CashControl {...context} /><Reserves work={context.work} />
            <Withdrawal {...context} /><Recovery {...context} /></div>}
          {!recovering && section === 'Kasetka' && <div className="cards"><CashboxState work={context.work} /><InitialStock {...context} />
            <ChipControl {...context} />{context.work.initialStockConfirmed && <StockChanges {...context} />}<ChipSettings {...context} />
            <Recovery {...context} /></div>}
          {section === 'Historia' && <History {...context} />}
          {section === 'Statystyki' && <Statistics {...context} />}
          {!recovering && section === 'Gracze' && <Players {...context} />}
          {!recovering && section === 'Ustawienia' && <div className="cards"><Settings {...context} light={light} toggle={switchTheme} />
            <BackupPanel {...context} environment={environment} />
            {updateTile}
          </div>}
      </>}
      {about}
      {diagnostic}
    </main>
  </div>;
}
