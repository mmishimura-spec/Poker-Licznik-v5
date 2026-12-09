import { useEffect, useState } from 'react';
import { environments } from '../environment';
import { download } from './installation';
import { Tile } from './forms';
import { abortRelease, api, armed, armRestart, clear, diagnosticLockName, errorRelease, history, pageId, record, report, serialization,
  verifyRestart } from './lock-diagnostic';
import type { Step } from './lock-diagnostic';

const names: Record<Step['id'], string> = {
  API: 'Dostępność API', SERIALIZATION: 'Dwa żądania exclusive', ERROR_RELEASE: 'Zwolnienie po błędzie',
  ABORT_RELEASE: 'Anulowanie oczekującego żądania', RESTART_ARMED: 'Restart — przygotowanie', RESTART_RELEASE: 'Ponowny zapis po restarcie',
};

// Rendered only in the TEST build (home.tsx checks import.meta.env.MODE), so the PROD bundle does not contain it.
export function LockDiagnostic() {
  const database = environments.TEST.databaseName;
  const [steps, setSteps] = useState<Step[]>(() => history(database));
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(() => armed(database)?.pageId === pageId());
  const [failure, setFailure] = useState<string>();
  const [digest, setDigest] = useState<string>();
  useEffect(() => {
    let alive = true;
    const marker = armed(database);
    if (marker && marker.pageId !== pageId()) {
      setBusy(true);
      void verifyRestart(database).then(result => {
        if (alive && result) setSteps(result);
      }).catch(error => { if (alive) setFailure(String(error)); })
        .finally(() => { if (alive) setBusy(false); });
    }
    return () => { alive = false; };
  }, [database]);
  const name = diagnosticLockName(database);
  async function runAll() {
    setBusy(true); setFailure(undefined); setDigest(undefined);
    try {
      const available = api();
      const results = available.result === 'FAIL' ? [available] :
        [available, await serialization(name), await errorRelease(name), await abortRelease(name)];
      setSteps(record(database, results));
    } catch (error) { setFailure(String(error)); } finally { setBusy(false); }
  }
  async function arm() {
    setBusy(true); setFailure(undefined); setDigest(undefined);
    try {
      await armRestart(database);
      setWaiting(true);
      setSteps(history(database));
    } catch (error) { setFailure(String(error)); } finally { setBusy(false); }
  }
  async function save() {
    try {
      const { text, sha256 } = await report(database, steps);
      setDigest(sha256);
      download(new Blob([text], { type: 'application/json' }), 'poker-v5-test-web-locks-' + new Date().toISOString().slice(0, 19).replace(/:/gu, '-') + '.json');
    } catch (error) { setFailure(String(error)); }
  }
  return <Tile title="Diagnostyka Web Locks (TEST)">
    <p>Sprawdza mechanizm blokad w uruchomionej aplikacji. Używa osobnej blokady <code>{name}</code>; nie zmienia danych gry, finansów, kopii ani pamięci podręcznej.</p>
    <p>Wykonaj test online i offline (tryb samolotowy). Następnie przygotuj restart, zamknij aplikację w przełączniku aplikacji i uruchom ją ponownie.</p>
    <div className="row">
      <button disabled={busy || !!armed(database)} onClick={() => void runAll()}>Uruchom test blokad</button>
      <button disabled={busy || !!armed(database)} onClick={() => void arm()}>Przygotuj test restartu</button>
    </div>
    {failure && <p role="alert">{failure}</p>}
    {waiting && <p className="banner" role="note">Blokada diagnostyczna jest trzymana. Zamknij aplikację całkowicie i uruchom ją ponownie, aby zakończyć test.</p>}
    {steps.length > 0 && <>
      <table><thead><tr><th>Krok</th><th>Wynik</th><th>Sieć</th><th>Czas</th></tr></thead><tbody>
        {steps.map((row, i) => <tr key={i} title={row.detail}><td>{names[row.id]}</td><td>{row.result}</td>
          <td>{row.online ? 'online' : 'offline'}{row.standalone ? ' · PWA' : ''}</td><td>{row.at.slice(11, 19)}</td></tr>)}</tbody></table>
      <details><summary>Szczegóły</summary><ul>{steps.map((row, i) => <li key={i}>{names[row.id]}: {row.detail}</li>)}</ul></details>
      <div className="row">
        <button disabled={busy || !!failure} onClick={() => void save()}>Pobierz raport diagnostyczny</button>
        <button disabled={busy || !!armed(database)} onClick={() => {
          try { clear(database); setSteps([]); setDigest(undefined); setFailure(undefined); }
          catch (error) { setFailure(String(error)); }
        }}>Wyczyść wyniki</button>
      </div>
      {digest && <p>SHA-256 raportu: <code>{digest}</code></p>}
    </>}
  </Tile>;
}
