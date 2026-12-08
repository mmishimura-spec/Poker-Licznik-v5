import { useEffect, useRef, useState } from 'react';
import { openGame, RedemptionRequiresSettlement } from '../game';
import type { Setup } from '../storage/internal/setup';
import type { Environment } from '../storage/internal/schema';
import { id, money, send } from './commands';
import type { Api, Workspace } from './commands';
import { Tile } from './forms';
import { leaseCheckMs, leaseDurationMs, leaseExpired, leaseLive, renewalDue, sameView, UiRefusal } from './lease';
import { Activate, BackupPanel, ContinueInstallation, Install, SetupColors, SetupPlayers } from './installation';
import { CashControl, ChipControl, GamePanel, Recovery, StockChanges, Withdrawal } from './operations';
import { ChipSettings, History, Players, Settings, Statistics } from './views';

const sections = ['Rozgrywka', 'Kasa', 'Kasetka', 'Historia', 'Statystyki', 'Gracze', 'Ustawienia'] as const;
type Section = typeof sections[number];
const glyphs = ['game', 'cash', 'chips', 'history', 'stats', 'players', 'settings'] as const;
function Icon({ kind }: { kind: typeof glyphs[number] }) {
  const paths = {
    game: 'M12 2 21 12 12 22 3 12Z', cash: 'M3 6h18v12H3z M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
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
  LEASE_EXPIRED: 'Zapis na tej karcie wygasł. Nic nie wysłano. Włącz zapis ponownie i sprawdź stan przed powtórzeniem czynności.',
};
function failureText(error: unknown) {
  if (error instanceof RedemptionRequiresSettlement) return 'Ten zwrot wymaga standardowego rozliczenia. Wybierz rozpoczęcie podliczania.';
  const code = error instanceof Error && 'code' in error ? String(error.code) : error instanceof Error ? error.message : String(error);
  if (error instanceof Error && error.name === 'ZodError') return 'Sprawdź wymagane pola, kwoty i dozwolone wartości.';
  if (error instanceof Error && error.name === 'AbortError') return 'Obliczenia anulowano.';
  return errorMessages[code] ?? code;
}
const stages = { PREPARATION: 'Przygotowanie', IN_PROGRESS: 'Gra w toku', COUNTING: 'Podliczanie', COMPLETED: 'Rozliczona' };

function workerMessage(worker: ServiceWorker, message: object) {
  return new Promise<{ pending?: boolean; ok?: boolean }>((resolve, reject) => {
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
  const [unavailable, setUnavailable] = useState(false);
  const [interrupted, setInterrupted] = useState(false);
  const [section, setSection] = useState<Section>('Rozgrywka');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [online, setOnline] = useState(navigator.onLine);
  const [owner] = useState(id);
  const [light, setLight] = useState(() => localStorage.getItem('poker-theme-' + environment) === 'light');
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [now, setNow] = useState(Date.now);
  const active = useRef(false);
  const renewal = useRef<Promise<void> | null>(null);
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
      if (state.stage === 'FINAL' || state.stage === 'CONSISTENT') setWork(await current.workspace());
      else if (state.stage === 'UNASSIGNED' || state.stage === 'ABSENT') setSetup(await current.setup());
      else {
        setUnavailable(true);
        setInterrupted(true);
        setFailure('Wykryto przerwane przejście instalacji. Dane zabezpieczono przed zapisem.');
        if (state.root) setWork(await current.workspace());
      }
    }).catch(error => { if (alive) { setUnavailable(true); setFailure(failureText(error)); } }).finally(() => { if (alive) setOpening(false); });
    return () => { alive = false; opened.current?.close(); opened.current = null; };
  }, [environment]);

  useEffect(() => {
    const refresh = () => {
      if (active.current || !opened.current) return;
      const current = opened.current;
      current.inspect().then(async state => {
        const pending = state.binding !== undefined;
        setWork(state.root ? await current.workspace() : null);
        setSetup(!state.root && !pending ? await current.setup() : null);
        setUnavailable(pending); setInterrupted(pending);
      }).catch(error => { setWork(null); setSetup(null); setUnavailable(true); setFailure(failureText(error)); });
    };
    const network = () => setOnline(navigator.onLine);
    const wake = () => { setNow(Date.now()); if (document.visibilityState === 'visible') refresh(); };
    const tick = setInterval(() => setNow(Date.now()), leaseCheckMs);
    const broadcasts = new BroadcastChannel('poker-v5-' + environment);
    channel.current = broadcasts;
    broadcasts.onmessage = refresh;
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    return () => {
      broadcasts.close(); channel.current = null; clearInterval(tick);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', wake);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
    };
  }, [environment]);
  useEffect(() => {
    const serviceWorker = navigator.serviceWorker;
    if (!import.meta.env.PROD || !serviceWorker) return;
    let alive = true;
    const track = (reg: ServiceWorkerRegistration) => {
      if (!alive) return;
      setRegistration(reg);
      const inspect = () => {
        if (!alive) return;
        if (reg.waiting) { setWaiting(reg.waiting); return; }
        if (!reg.active) return;
        workerMessage(reg.active, { type: 'GET_UPDATE_STATE' }).then(reply => {
          if (alive && reply.pending) setWaiting(reg.active ?? undefined);
        }, () => undefined);
      };
      inspect();
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', inspect));
    };
    serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(track, () => {
      if (alive) setFailure('Nie udało się przygotować powłoki offline.');
    });
    return () => { alive = false; };
  }, []);
  const hasLease = leaseLive(work?.root, owner, now);
  const leaseLost = leaseExpired(work?.root, owner, now);
  const disabled = busy || !hasLease || unavailable;
  const recovering = work?.root.authorityStatus === 'RECOVERY_PENDING';

  function run(action: () => Promise<unknown>) {
    if (active.current || !api) return;
    active.current = true;
    transaction.current = work;
    setBusy(true); setFailure(undefined); setNotice(undefined);
    const shown = work;
    void (async () => {
      try {
        await renewal.current;
        if (shown) {
          const current = await api.workspace();
          if (!current || !sameView(shown.root, current.root)) throw new UiRefusal('REVISION_CONFLICT');
          transaction.current = current;
        }
        await action();
        setNotice('Zapisano.');
        channel.current?.postMessage('changed');
      } catch (error) {
        setFailure(failureText(error));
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
        setNow(Date.now());
        setBusy(false);
      }
    })();
  }
  async function exec(payload: unknown) {
    const current = transaction.current;
    if (!api || !current) throw new Error('Dane instalacji są niedostępne.');
    if (!leaseLive(current.root, owner, Date.now())) throw new UiRefusal('LEASE_EXPIRED');
    const answer = await send(api, owner, current, payload);
    transaction.current = await api.workspace();
    return answer;
  }
  const context = api && work ? { api, work, owner, run, exec, disabled } : null;
  const switchTheme = () => {
    localStorage.setItem('poker-theme-' + environment, light ? 'dark' : 'light');
    setLight(!light);
  };
  const updateTile = registration && <Tile title="Aktualizacje">
    <p>Sprawdzenie pobiera nową wersję w tle. Aktywacja jest możliwa wyłącznie w stabilnym stanie.</p>
    <button disabled={busy || !online} onClick={() => run(() => registration.update())}>Sprawdź aktualizację</button></Tile>;
  const lease = () => run(async () => { if (api) await api.lease(owner, leaseDurationMs); });
  useEffect(() => {
    // GAP-UI-04 B: renew only a live lease of this tab while its UI is visible and idle. A lost or
    // expired lease is never retaken automatically; the operator uses "Włącz zapis".
    if (!api || !work || unavailable || active.current || renewal.current || document.visibilityState !== 'visible' ||
      !renewalDue(work.root, owner, now)) return;
    renewal.current = (async () => {
      try {
        const state = await api.inspect();
        if (!state.root || state.binding || document.visibilityState !== 'visible' || !renewalDue(state.root, owner, Date.now())) return;
        const before = state.root.writerFencingToken;
        await api.lease(owner, leaseDurationMs);
        const after = await api.workspace();
        if (after && after.root.writerFencingToken !== before) setFailure('Zapis wygasł przed odnowieniem i został przejęty ponownie. Sprawdź stan przed czynnością.');
        if (!active.current) setWork(after);
      } catch (error) {
        setFailure(failureText(error));
        if (!active.current) setWork(await api.workspace().catch(() => null));
      } finally {
        renewal.current = null;
        setNow(Date.now());
      }
    })();
  }, [api, work, unavailable, owner, now]);
  const activationSafe = !busy && !unavailable && !interrupted && !work?.game && !work?.draft && !work?.intent && !work?.root.transition && !work?.root.appProcess &&
    !work?.root.pendingMigrationId && !work?.root.safetyGates.locks.length && !work?.root.safetyGates.cashCheckRequired &&
    !work?.root.safetyGates.chipInventoryRequired && (!work || work.root.authorityStatus === 'ACTIVE' && hasLease);
  async function update() {
    if (!waiting || !activationSafe || !api) return;
    const state = await api.inspect();
    const root = state.root;
    if (state.binding) throw new Error('Aktualizacja poczeka na dokończenie przejścia.');
    if (root && (state.stage !== 'FINAL' || root.activeGameId || root.activeDraftId || root.activeOperationIntentId ||
      root.appProcess || root.pendingMigrationId || root.safetyGates.locks.length || root.safetyGates.cashCheckRequired ||
      root.safetyGates.chipInventoryRequired || !leaseLive(root, owner, Date.now()))) throw new Error('Aktualizacja poczeka na stabilny stan.');
    const activated = new Promise<void>(resolve => {
      if (waiting.state === 'activated') resolve();
      else waiting.addEventListener('statechange', () => { if (waiting.state === 'activated') resolve(); });
    });
    const answer = await workerMessage(waiting, { type: 'ACTIVATE_UPDATE', owner, generation: root?.dataGenerationId,
      revision: root?.businessRevision, recoveryRevision: root?.recoveryRevision, authorityEpoch: root?.authorityEpoch,
      fencingToken: root?.writerFencingToken });
    if (!answer.ok) throw new Error('Nie udało się aktywować aktualizacji w obecnym stanie.');
    await activated;
    location.reload();
  }
  return <div className={'shell' + (light ? ' light' : '')}>
    <a className="skip" href="#content">Przejdź do treści</a>
    <aside className="rail">
      <div className="brand"><div className="mark">♦</div><div><strong>Poker Licznik</strong><small>Home Edition</small></div></div>
      <nav aria-label="Nawigacja główna">{sections.map((name, i) => <button key={name}
        disabled={interrupted} aria-current={section === name ? 'page' : undefined} onClick={() => setSection(name)}><Icon kind={glyphs[i]!} /><span>{name}</span></button>)}</nav>
      <div className="rail-end"><button aria-label="Zmień motyw" onClick={switchTheme}>{light ? '◐' : '◑'}</button>
        <span>v5 · {environment}</span></div>
    </aside>
    <main id="content">
      <header className="top"><div><div className="section-label"><span className="dot" />{work?.game ? stages[work.game.status] : work ? 'Gotowość' : 'Instalacja'}</div>
        <h1>{section}</h1></div><div className="badges"><span className="badge">{environment}</span><span className="badge">{online ? 'Online' : 'Offline'}</span></div></header>
      <div className="announcements">
        {opening && <p role="status">Otwieranie lokalnej bazy…</p>}
        {failure && <p className="banner danger" role="alert">{failure}</p>}
        {busy && <p className="banner" role="status">Przetwarzanie…</p>}
        {!busy && notice && <p className="banner" role="status">{notice}</p>}
        {waiting && <div className="banner row"><span>{activationSafe ? 'Aktualizacja dostępna' : 'Aktualizacja poczeka na stabilny stan'}</span>
          <button disabled={!activationSafe} onClick={() => run(update)}>Aktywuj aktualizację</button></div>}
        {work && !hasLease && <div className="banner row"><span>{leaseLost ? 'Zapis na tej karcie wygasł. Włącz zapis, aby kontynuować.' :
          'Tryb odczytu. Przejmij zapis na tej karcie.'}</span>
          <button disabled={busy || unavailable} onClick={lease}>Włącz zapis</button></div>}
        {work?.draft?.state === 'CORRECTION' && <p className="banner" role="note">Rozpoczęto korektę zakończonej gry. Zapisz ją albo porzuć w sekcji Historia; do tego czasu powrót do gotowości, nowa gra i aktywacja aktualizacji są wstrzymane.</p>}
        {work?.root.safetyGates.locks.map(lock => <p className="banner danger" key={lock.lock} role="alert">{lock.reason}</p>)}
      </div>
      {!opening && api && setup && !unavailable && <>
        {section === 'Rozgrywka' && <Tile title="Rozgrywka zablokowana"><p>Zatwierdź bilans otwarcia w sekcji Kasa.</p></Tile>}
        {section === 'Kasa' && <Install api={api} setup={setup} environment={environment} run={run} disabled={busy} />}
        {section === 'Kasetka' && <Tile title="Stan kasetki"><p>Po zatwierdzeniu bilansu otwarcia wprowadź fizyczny stan żetonów przez zmianę zapasu.</p></Tile>}
        {section === 'Historia' && <Tile title="Historia rozgrywek"><p>Brak rozgrywek przed bilansem otwarcia.</p></Tile>}
        {section === 'Statystyki' && <Tile title="Statystyki rozgrywek"><p>Brak danych do obliczenia statystyk.</p></Tile>}
        {section === 'Gracze' && <SetupPlayers api={api} setup={setup} run={run} disabled={busy} />}
        {section === 'Ustawienia' && <div className="cards">
          <SetupColors key={setup.chipSet?.id ?? 'empty'} api={api} setup={setup} run={run} disabled={busy} />
          <BackupPanel api={api} work={null} setup={setup} environment={environment} owner={owner} run={run} disabled={busy} />
          {updateTile}
        </div>}
      </>}
      {interrupted && api && <ContinueInstallation api={api} environment={environment} owner={owner} run={run} disabled={busy} />}
      {context && !interrupted && <>
          {recovering && section === 'Rozgrywka' && <Activate {...context} />}
          {recovering && section === 'Kasa' && <CashControl {...context} />}
          {recovering && section === 'Kasetka' && <ChipControl {...context} />}
          {recovering && (section === 'Gracze' || section === 'Ustawienia') &&
            <Tile title={section}><p>Zapis niedostępny do zakończenia recovery.</p></Tile>}
          {recovering && section === 'Ustawienia' && updateTile}
          {!recovering && section === 'Rozgrywka' && <><div className="hero"><div><p>Pula rozgrywki</p>
            <strong>{money(work?.pool ? work.balances.get(work.pool.id) ?? 0 : 0)}</strong>
            <small>{work?.game ? 'Gra ' + work.game.gameNumber + ' · ' + work.game.gameDate : 'Brak aktywnej gry'}</small></div>
            <div className="hero-art" aria-hidden="true">♦</div></div><GamePanel {...context} /></>}
          {!recovering && section === 'Kasa' && <div className="cards"><CashControl {...context} /><Withdrawal {...context} /><Recovery {...context} /></div>}
          {!recovering && section === 'Kasetka' && <div className="cards"><Tile title="Stan kasetki">
            <table><thead><tr><th>Kolor</th><th>Dostępne</th><th>W grze</th><th>Wył.</th><th>Brak</th></tr></thead>
              <tbody>{work?.colors.map(color => <tr key={color.colorId}><td><span className="swatch" style={{ backgroundColor: color.displayColor }} />{color.displayName}</td>
                <td>{color.stock.available}</td><td>{color.stock.inGame}</td><td>{color.stock.disabled}</td><td>{color.stock.missing}</td></tr>)}</tbody></table>
          </Tile><ChipControl {...context} /><StockChanges {...context} /><Recovery {...context} /></div>}
          {section === 'Historia' && <History {...context} />}
          {section === 'Statystyki' && <Statistics {...context} />}
          {!recovering && section === 'Gracze' && <Players {...context} />}
          {!recovering && section === 'Ustawienia' && <div className="cards"><Settings {...context} light={light} toggle={switchTheme} />
            <BackupPanel {...context} environment={environment} /><ChipSettings {...context} />
            {updateTile}
          </div>}
      </>}
    </main>
  </div>;
}
