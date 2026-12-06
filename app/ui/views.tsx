import { useEffect, useState } from 'react';
import { chartSeries, exportReport } from '../analysis/reports';
import { rankingMetrics } from '../analysis/statistics';
import type { Ratio } from '../analysis/rational';
import type { Uuid } from '../contracts';
import { cents, gameDate, id, money } from './commands';
import type { Api } from './commands';
import { download } from './installation';
import { Field, Form, Tile } from './forms';
import type { OperationProps } from './operations';

export function Players({ work, run, exec, disabled }: OperationProps) {
  return <div className="cards"><Tile title="Dodaj gracza">
    <Form label="Dodaj gracza" run={run} disabled={disabled} action={d =>
      exec({ type: 'PLAYER_CREATE', playerId: id(), displayName: d.get('name') })}><Field name="name" label="Imię lub pseudonim" /></Form>
  </Tile><Tile title="Lista graczy">{work.players.length ? work.players.map(player =>
    <details key={player.id}><summary>{player.displayName} · {player.status === 'ACTIVE' ? 'aktywny' : 'archiwalny'}</summary>
      <p>Rezerwa {money(work.reserves.get(player.id) ?? 0)}</p>
      <Form label="Zmień nazwę" run={run} disabled={disabled} action={d =>
        exec({ type: 'PLAYER_RENAME', playerId: player.id, expectedPlayerRevision: player.revision, displayName: d.get('name') })}>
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
    {!games.length && <p>Wyniki pojawią się po zatwierdzonym rozliczeniu.</p>}
    {games.map(game => {
      const revision = work.revisions.find(row => row.id === game.currentRevisionId);
      return <details key={game.id}><summary>Gra {game.gameNumber} · {game.gameDate}{revision?.snapshot.verification.status !== 'VERIFIED' ? ' · Niezweryfikowana' : ''}</summary>
        <table><thead><tr><th>Gracz</th><th>Wkład</th><th>Wynik</th></tr></thead><tbody>
          {revision?.snapshot.participants.map(row => <tr key={row.playerId}><td>{row.playerNameSnapshot}</td>
            <td>{row.totalContributionCents === null ? '—' : money(row.totalContributionCents)}</td>
            <td>{row.netResultCents === null || revision.snapshot.verification.status !== 'VERIFIED' ? '—' : money(row.netResultCents)}</td></tr>)}</tbody></table>
        {game.currentRevisionId && !correction && <Form label="Koryguj datę" run={run} disabled={disabled}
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
const chartNames = ['Wynik skumulowany', 'Wynik gier', 'Wynik miesięczny', 'Skumulowane ROI', 'Średnia krocząca', 'Porównanie graczy',
  'Gry zyskowne / stratne / neutralne', 'Wpisowe i dokupienia', 'Pula gier', 'Aktywność miesięczna', 'Obsunięcie', 'Porównanie trendów'];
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
function scalar(value: unknown): number | null {
  if (typeof value === 'bigint' || typeof value === 'number') return Number(value);
  if (value && typeof value === 'object') {
    if ('numerator' in value) return ratioNumber(value as Ratio);
    if ('value' in value) return scalar(value.value);
    if ('games' in value) return scalar(value.games);
    if ('cumulative' in value) return scalar(value.cumulative);
    if ('opening' in value && 'rebuy' in value) return (scalar(value.opening) ?? 0) + (scalar(value.rebuy) ?? 0);
  }
  return null;
}
function Chart({ read, selection }: { read: Read; selection: Uuid[] }) {
  const [chart, setChart] = useState(0);
  const values = Object.values(chartSeries(read, selection)).at(chart) ?? [];
  const all = (values as unknown[]).map(row => {
    if (Array.isArray(row)) return row.map(scalar);
    if (row && typeof row === 'object' && 'points' in row) return (row.points as unknown[]).map(scalar);
    return scalar(row);
  });
  const series = all.some(Array.isArray) ? all.filter(Array.isArray) : [all as (number | null)[]];
  const flat = series.flat().filter((value): value is number => value !== null);
  const peak = flat.length ? Math.max(...flat, 0) : 0;
  const floor = flat.length ? Math.min(...flat, 0) : 0;
  const y = (value: number) => 158 - 136 * (value - floor) / (peak - floor || 1);
  const isLine = [0, 3, 4, 8, 10, 11].includes(chart);
  return <Tile title="Trendy"><label>Wykres<select value={chart} onChange={event => setChart(Number(event.target.value))}>
    {chartNames.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
    {!flat.length ? <p>Brak danych dla wybranego wykresu.</p> : <svg className="chart" viewBox="0 0 640 180" role="img" aria-label={chartNames[chart]}>
      <title>{chartNames[chart]}</title><line x1="20" y1={y(0)} x2="620" y2={y(0)} stroke="currentColor" opacity=".3" />
      {chart === 6 ? series.map((points, i) => {
        const total = points.reduce<number>((sum, value) => sum + (value ?? 0), 0);
        const circumference = 2 * Math.PI * 37;
        const center = 60 + i * (520 / Math.max(1, series.length - 1));
        let offset = 0;
        return points.map((value, j) => {
          const length = total ? (value ?? 0) * circumference / total : 0;
          const previous = offset;
          offset += length;
          return <circle key={i + ':' + j} cx={center} cy="91" r="37" fill="none" stroke={['#58aa88', '#ca765e', '#d2ad63'][j % 3]}
            strokeWidth="19" strokeDasharray={length + ' ' + (circumference - length)}
            strokeDashoffset={-previous} transform={'rotate(-90 ' + center + ' 91)'} />;
        });
      }) : chart === 5 ? (series[0] ?? []).map((value, i) => {
        const extent = Math.max(Math.abs(peak), Math.abs(floor)) || 1;
        const length = 280 * Math.abs(value ?? 0) / extent;
        return <rect key={i} x={(value ?? 0) < 0 ? 320 - length : 320} y={12 + i * (154 / (series[0]?.length || 1))}
          width={length} height="16" rx="3" fill={(value ?? 0) < 0 ? '#ca765e' : '#58aa88'} />;
      }) : chart === 7 ? (values as { opening: bigint | null; rebuy: bigint | null }[][]).map((rows, i) =>
        rows.map((row, j) => {
          const opening = Number(row.opening ?? 0n), rebuy = Number(row.rebuy ?? 0n);
          const interval = 600 / Math.max(1, rows.length), width = interval / Math.max(1, series.length);
          const x = 20 + interval * j + width * i;
          return <g key={i + ':' + j}><rect x={x} y={y(opening)} width={width * .75} height={y(0) - y(opening)} fill="#58aa88" />
            <rect x={x} y={y(opening + rebuy)} width={width * .75} height={y(opening) - y(opening + rebuy)} fill="#d2ad63" /></g>;
        })) : series.map((points, i) => {
        const color = ['#d2ad63', '#4bb393', '#86b4e3', '#ea9682', '#b690dd', '#e4cf7a'][i % 6];
        const interval = 600 / Math.max(points.length, 1);
        return points.map((value, j) => {
          if (value === null) return null;
          const x = 20 + interval * (j + .5);
          const prior = points[j - 1];
          return isLine ? prior === null || prior === undefined ? <circle key={i + ':' + j} cx={x} cy={y(value)} r="3" fill={color} /> :
            <line key={i + ':' + j} x1={x - interval} x2={x} y1={y(prior)} y2={y(value)} stroke={color} strokeWidth="2" /> :
            <rect key={i + ':' + j} x={x - interval * .25} width={interval * .5} y={Math.min(y(value), y(0))}
              height={Math.max(1, Math.abs(y(value) - y(0)))} rx="2" fill={color} />;
        });
      })}
    </svg>}
  </Tile>;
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
      <div key={key}><dt>{key}</dt><dd>{Array.isArray(value) ? value.map(row => row.month + ': ' + row.games).join(' · ') || '—' :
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
  return <Tile title="Konfiguracja kasetki">
    <Form label="Zapisz nową wersję kolorów" run={run} disabled={disabled || Boolean(work.intent)} action={data => {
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
        <label>Stan<select name={color.colorId + 'status'} defaultValue={color.status}><option value="ACTIVE">Aktywny</option>
          <option value="DISABLED">Wyłączony</option><option value="ARCHIVED">Archiwalny</option></select></label>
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
