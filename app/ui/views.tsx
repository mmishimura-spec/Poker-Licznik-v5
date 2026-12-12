import { Chart } from './chart';
import { useEffect, useState } from 'react';
import { exportReport } from '../analysis/reports';
import { rankingMetrics } from '../analysis/statistics';
import type { Ratio } from '../analysis/rational';
import type { Uuid } from '../contracts';
import { cents, gameDate, id, money } from './commands';
import type { Api } from './commands';
import { download, duplicateName } from './installation';
import { Field, Form, Tile } from './forms';
import type { OperationProps } from './operations';

export function Players({ work, run, exec, disabled }: OperationProps) {
  return <div className="cards"><Tile title="Dodaj gracza">
    <Form label="Dodaj gracza" run={run} disabled={disabled} action={d => {
      duplicateName(work.players.map(row => row.displayName), String(d.get('name') ?? ''));
      return exec({ type: 'PLAYER_CREATE', playerId: id(), displayName: d.get('name') });
    }}><Field name="name" label="Imię lub pseudonim" /></Form>
  </Tile><Tile title="Lista graczy">{work.players.length ? work.players.map(player =>
    <details key={player.id}><summary>{player.displayName} · {player.status === 'ACTIVE' ? 'aktywny' : 'archiwalny'}</summary>
      <p>Rezerwa {money(work.reserves.get(player.id) ?? 0)}</p>
      <Form label="Zmień nazwę" run={run} disabled={disabled} action={d => {
        duplicateName(work.players.filter(row => row.id !== player.id).map(row => row.displayName), String(d.get('name') ?? ''));
        return exec({ type: 'PLAYER_RENAME', playerId: player.id, expectedPlayerRevision: player.revision, displayName: d.get('name') });
      }}>
        <Field name="name" label="Nowa nazwa" initial={player.displayName} />
      </Form>
      {player.status === 'ACTIVE' ? <Form label="Archiwizuj" run={run} disabled={disabled} action={d =>
        exec({ type: 'PLAYER_ARCHIVE', playerId: player.id, expectedPlayerRevision: player.revision, reason: d.get('reason') })}>
        <Field name="reason" label="Uzasadnienie" /></Form> : <button disabled={disabled} onClick={() =>
        run(() => exec({ type: 'PLAYER_REACTIVATE', playerId: player.id, expectedPlayerRevision: player.revision }))}>Przywróć gracza</button>}
    </details>) : <p>Nie dodano jeszcze graczy.</p>}</Tile></div>;
}

export function History({ work, run, exec, disabled }: OperationProps) {
  const games = work.games.filter(game => game.status === 'COMPLETED').sort((a, b) => b.gameDate.localeCompare(a.gameDate));
  const correction = work.draft?.state === 'CORRECTION' ? work.draft : null;
  return <Tile title="Zakończone rozgrywki">
    {correction && <Form label="Zapisz korektę daty" run={run} disabled={disabled} action={async d => {
      const proposal = { gameDate: d.get('date'), participants: [], funding: [] };
      const reason = String(d.get('reason'));
      await exec({ type: 'DRAFT_SAVE_CORRECTION', gameId: correction.gameId, draft: { ...correction.payload, proposal, reason } });
      await exec({ type: 'CORRECTION', gameId: correction.gameId, baseRevisionId: correction.baseGameRevisionId,
        mode: 'METADATA_ONLY', proposal, reason });
    }}><Field type="date" name="date" label="Prawidłowa data gry" initial={correction.payload.proposal.gameDate ?? gameDate()} />
      <Field name="reason" label="Uzasadnienie korekty" /></Form>}
    {correction && <Form label="Porzuć korektę" run={run} disabled={disabled} action={d =>
      exec({ type: 'CORRECTION_CANCEL', gameId: correction.gameId, reason: d.get('cancelReason') })}>
      <p>Porzucenie zamyka rozpoczętą korektę bez zmiany zatwierdzonej gry, księgi ani wyników.</p>
      <Field name="cancelReason" label="Uzasadnienie porzucenia korekty" /></Form>}
    {!games.length && <p>Wyniki pojawią się po zatwierdzonym rozliczeniu.</p>}
    {games.map(game => {
      const revision = work.revisions.find(row => row.id === game.currentRevisionId);
      return <details key={game.id}><summary>Gra {game.gameNumber} · {game.gameDate}{game.origin === 'HISTORICAL' ? ' · Historyczna' : ''}{revision?.snapshot.verification.status !== 'VERIFIED' ? ' · Niezweryfikowana' : ''}</summary>
        <table><thead><tr><th>Gracz</th><th>Wkład</th><th>Wynik</th></tr></thead><tbody>
          {[...revision?.snapshot.participants ?? []].sort((a, b) => a.playerNameSnapshot.localeCompare(b.playerNameSnapshot, 'pl')).map(row => <tr key={row.playerId}><td>{row.playerNameSnapshot}</td>
            <td>{row.totalContributionCents === null ? '—' : money(row.totalContributionCents)}</td>
            <td>{row.netResultCents === null || revision?.snapshot.verification.status !== 'VERIFIED' ? '—' : money(row.netResultCents)}</td></tr>)}</tbody></table>
        {game.origin === 'OPERATIONAL' && game.currentRevisionId && !correction && <Form label="Koryguj datę" run={run} disabled={disabled}
          action={d => exec({ type: 'CORRECTION_START', gameId: game.id, baseRevisionId: game.currentRevisionId, mode: 'METADATA_ONLY',
            reason: d.get('reason') })}><Field name="reason" label="Uzasadnienie" /></Form>}
      </details>;
    })}
  </Tile>;
}

type Read = Awaited<ReturnType<Api['statistics']>>;
const reports = ['REP-01', 'REP-02', 'REP-03', 'REP-04', 'REP-05', 'REP-06', 'REP-07', 'REP-08', 'REP-09', 'REP-10'] as const;
const reportNames = ['Podsumowanie grupy', 'Ranking', 'Raport graczy', 'Historia gier', 'Miesięczny', 'Roczny',
  'Porównanie graczy', 'Dokupienia', 'Korekty', 'Kompletność danych'];
const kpiNames = ['Gry', 'Zyskowne', 'Stratne', 'Neutralne', 'Wpisowe', 'Dokupienia', 'Wkład', 'Wartość końcowa', 'Wynik', 'ROI',
  'Średni wynik', 'Skuteczność', 'Najlepszy wynik', 'Najsłabszy wynik', 'Średni wkład', 'Liczba dokupień', 'Średnie dokupienie',
  'Mediana', 'Najdłuższa seria zysków', 'Najdłuższa seria strat', 'Bieżąca seria', 'Zyski brutto', 'Straty brutto',
  'Profit Factor', 'Maksymalne obsunięcie', 'Odchylenie populacyjne', 'Średnia krocząca', 'Udział gier z dokupieniem'];
// UX/UI2-12: group KPI shown by Polish names, never by technical identifiers.
const groupNames: Record<string, string> = { 'GKPI-01': 'Rozegrane gry', 'GKPI-02': 'Uczestnicy', 'GKPI-03': 'Średnio graczy w grze',
  'GKPI-04': 'Suma wpisowych', 'GKPI-05': 'Suma dokupień', 'GKPI-06': 'Łączny wkład', 'GKPI-07': 'Średnia pula',
  'GKPI-08': 'Największa pula', 'GKPI-09': 'Najlepszy wynik w grze', 'GKPI-10': 'Najsłabszy wynik w grze',
  'GKPI-11': 'Liczba dokupień', 'GKPI-12': 'Średnio dokupień w grze', 'GKPI-13': 'Gry w miesiącach',
  'GKPI-14': 'Gry historyczne zweryfikowane', 'GKPI-15': 'Gry historyczne niezweryfikowane' };
const ratioNumber = (ratio: Ratio) => Number(ratio.numerator) / Number(ratio.denominator);
function metricText(value: unknown, index: number) {
  if (value === null) return '—';
  if (typeof value === 'bigint') return money(value);
  if (typeof value !== 'object') return String(value);
  if (value && 'radicand' in value) return money(BigInt(Math.round(Math.sqrt(ratioNumber(value.radicand as Ratio)))));
  const scalar = ratioNumber(value as Ratio);
  if ([11, 15, 17, 18, 27].includes(index)) return money(BigInt(Math.round(scalar)));
  return scalar.toLocaleString('pl-PL', { maximumFractionDigits: 2 }) + ([10, 12, 28].includes(index) ? '%' : '');
}
export function Statistics({ api, work, run }: OperationProps) {
  const [read, setRead] = useState<Read>();
  const [panel, setPanel] = useState('Przegląd');
  const [selection, setSelection] = useState<Uuid[]>([]);
  const [print, setPrint] = useState<{ headers: string[]; rows: string[][] }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    api.statistics().then(value => {
      if (current) { setRead(value); setSelection(value.projection.players.slice(0, 6).map(row => row.playerId)); setError(''); }
    }, (failure: unknown) => { if (current) setError(failure instanceof Error ? failure.message : String(failure)); });
    return () => { current = false; };
  }, [api, work.root.dataGenerationId, work.root.businessRevision]);
  if (error) return <p role="alert">{error}</p>;
  if (!read) return <p role="status">Obliczanie statystyk…</p>;
  const projection = read.projection;
  return <div className="stack">
    <div className="buttons">{['Przegląd', 'Rankingi', 'Gracze', 'Trendy', 'Raporty'].map(name =>
      <button key={name} aria-pressed={name === panel} onClick={() => setPanel(name)}>{name}</button>)}</div>
    <Tile title="Zakres statystyk"><Form label="Zastosuj filtry" run={run} action={async d => {
      const from = String(d.get('from') || ''), to = String(d.get('to') || '');
      setRead(await api.statistics({ ...(from ? { from } : {}), ...(to ? { to } : {}),
        includeArchived: d.get('archives') === 'on' }, d.get('rank') as keyof typeof rankingMetrics));
    }}>
      <div className="field-grid"><Field name="from" label="Od" type="date" required={false} /><Field name="to" label="Do" type="date" required={false} /></div>
      <label>Ranking<select name="rank">{Object.keys(rankingMetrics).map((name, i) =>
        <option key={name} value={name}>{['Wynik', 'ROI', 'Skuteczność', 'Średni wynik', 'Aktywność', 'Najlepszy wynik', 'Profit Factor'][i]}</option>)}</select></label>
      <label className="check"><input name="archives" type="checkbox" /> Uwzględnij archiwalnych w rankingu</label>
    </Form></Tile>
    {panel === 'Przegląd' && <Tile title="Wyniki grupy"><dl>{Object.entries(projection.group).map(([key, value]) =>
      <div key={key}><dt>{groupNames[key] ?? 'Wskaźnik'}</dt><dd>{Array.isArray(value) ? value.map(row => row.month + ': ' + row.games).join(' · ') || '—' :
        metricText(value, key === 'GKPI-07' ? 11 : 0)}</dd></div>)}</dl></Tile>}
    {panel === 'Rankingi' && <Tile title="Ranking"><table><thead><tr><th>Miejsce</th><th>Gracz</th><th>Wartość</th></tr></thead>
      <tbody>{projection.ranking.map(row => <tr key={row.playerId}><td>{row.place}</td><td>{row.displayName}</td>
        <td>{metricText(row.value, ({ NET: 11, MEAN_NET: 11, BEST_NET: 11, ROI: 10, WIN_RATE: 12, GAME_COUNT: 0, PROFIT_FACTOR: 0 })[projection.rankingMetric])}</td></tr>)}</tbody></table>
      {!projection.ranking.length && <p>Brak kwalifikujących się wyników.</p>}</Tile>}
    {panel === 'Gracze' && <Tile title="Wskaźniki graczy">{projection.players.map(player => <details key={player.playerId}>
      <summary>{player.displayName}</summary><dl>{Object.values(player.kpi).map((value, index) =>
        <div key={index}><dt>{kpiNames[index]}</dt><dd>{metricText(value, index + 1)}</dd></div>)}</dl>
    </details>)}</Tile>}
    {panel === 'Trendy' && <>
      <Tile title="Porównaj do sześciu graczy">{projection.players.map(player => <label key={player.playerId} className="check">
        <input type="checkbox" checked={selection.includes(player.playerId)} disabled={selection.length >= 6 && !selection.includes(player.playerId)}
          onChange={event => setSelection(event.target.checked ? [...selection, player.playerId] : selection.filter(id => id !== player.playerId))} />
        {player.displayName}</label>)}</Tile><Chart read={read} selection={selection} />
    </>}
    {panel === 'Raporty' && <Tile title="Eksport raportów">
      <Form label="Przygotuj raport" run={run} action={async d => {
        const format = d.get('format') as 'CSV' | 'JSON' | 'PRINT';
        const kind = d.get('report') as typeof reports[number];
        const result = await exportReport(read, kind, format, d.get('privacy') === 'FULL' ? 'FULL' : 'PSEUDONYMIZED', d.get('confirm') === 'on');
        if (typeof result === 'string') download(new Blob([result], { type: format === 'CSV' ? 'text/csv' : 'application/json' }),
          'Poker-' + kind + '.' + format.toLowerCase());
        else setPrint(result);
      }}><label>Raport<select name="report">{reports.map((name, i) => <option key={name} value={name}>{reportNames[i]}</option>)}</select></label>
        <label>Format<select name="format"><option>CSV</option><option>JSON</option><option value="PRINT">Do druku</option></select></label>
        <label>Dane<select name="privacy"><option value="PSEUDONYMIZED">Pseudonimy</option><option value="FULL">Pełne dane</option></select></label>
        <label className="check"><input type="checkbox" name="confirm" required /> Raport zawiera dane finansowe i może pozwolić na identyfikację graczy.</label>
      </Form>
      {print && <div className="printable"><button onClick={() => window.print()}>Drukuj</button>
        <table><thead><tr>{print.headers.map((value, i) => <th key={i}>{value}</th>)}</tr></thead>
          <tbody>{print.rows.map((row, i) => <tr key={i}>{row.map((value, j) => <td key={j}>{value}</td>)}</tr>)}</tbody></table></div>}
    </Tile>}
  </div>;
}

export function ChipSettings({ work, run, exec, disabled }: OperationProps) {
  const [extra, setExtra] = useState(0);
  const set = work.set;
  if (!set || (work.game && work.game.status !== 'COMPLETED')) return null;
  return <Tile title="Definicje żetonów">
    <Form label="Zapisz nową wersję kolorów" run={run} disabled={disabled || Boolean(work.intent) || work.draft?.state === 'CORRECTION'} action={data => {
      const now = new Date().toISOString();
      const colors = [...set.colors.map(color => {
        const status = data.get(color.colorId + 'status');
        return { ...color, displayName: data.get(color.colorId + 'name'), displayColor: data.get(color.colorId + 'hex'),
          denominationCents: cents(data.get(color.colorId + 'value')), status,
          archivedAt: status === 'ARCHIVED' ? color.archivedAt ?? now : null };
      }), ...Array.from({ length: extra }, (_, i) => ({ colorId: id(), denominationCents: cents(data.get('newValue' + i)),
        displayName: data.get('newName' + i), displayColor: data.get('newHex' + i), displayOrder: set.colors.length + i + 1,
        lowStockThreshold: { kind: 'PERCENT', percent: 20 }, status: 'ACTIVE', archivedAt: null, createdAt: now }))];
      return exec({ type: 'CHIP_SET_VERSION_CREATE', previousVersionId: set.id, colors, reason: data.get('reason') });
    }} after={() => setExtra(0)}>
      {set.colors.map(color => <div key={color.colorId} className="field-grid">
        <Field name={color.colorId + 'name'} label="Nazwa koloru" initial={color.displayName} />
        <Field name={color.colorId + 'value'} label="Nominał (zł)" initial={color.denominationCents / 100} mode="decimal" />
        <Field name={color.colorId + 'hex'} label="Wygląd" type="color" initial={color.displayColor} />
        <label>Stan<select name={color.colorId + 'status'} defaultValue={color.status}>{color.status !== 'ARCHIVED' && <>
          <option value="ACTIVE">Aktywny</option><option value="DISABLED">Wyłączony</option></>}
          <option value="ARCHIVED">Archiwalny</option></select></label>
      </div>)}
      {Array.from({ length: extra }, (_, i) => <div key={i} className="field-grid">
        <Field name={'newName' + i} label="Nowy kolor" /><Field name={'newValue' + i} label="Nominał nowego koloru (zł)" mode="decimal" />
        <Field name={'newHex' + i} label="Wygląd nowego koloru" type="color" initial="#3b7c73" />
      </div>)}
      <button type="button" disabled={set.colors.length + extra >= 12} onClick={() => setExtra(extra + 1)}>Dodaj kolor</button>
      <Field name="reason" label="Powód zmiany konfiguracji" />
    </Form>
  </Tile>;
}

export function Settings({ work, run, exec, disabled, light, toggle }: OperationProps & { light: boolean; toggle: () => void }) {
  return <Tile title="Preferencje">
    <button aria-pressed={light} onClick={toggle}>{light ? 'Włącz ciemny motyw' : 'Włącz jasny motyw'}</button>
    <Form label="Zapisz limit startowy" run={run} disabled={disabled} action={d => exec({
      type: 'SETTING_CHANGE', key: 'finance.startingLimitCents', value: cents(d.get('limit')),
      expectedSettingRevision: work.settings.find(row => row.key === 'finance.startingLimitCents')?.revision ?? 0,
    })}><Field name="limit" label="Limit startowy (zł)" mode="decimal"
      initial={(work.settings.find(row => row.key === 'finance.startingLimitCents')?.value ?? 0) / 100} /></Form>
    <p>Na iPadzie wybierz w Safari opcję Udostępnij, a następnie „Do ekranu początkowego”. Otwieraj aplikację z dodanej ikony.</p>
  </Tile>;
}
