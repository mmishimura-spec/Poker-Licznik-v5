import { useState } from 'react';
import { chartNames, chartPresentation, seriesColors } from '../analysis/chart-presentation';
import type { Period, Point } from '../analysis/chart-presentation';
import type { Uuid } from '../contracts';
import type { Api } from './commands';
import { money } from './commands';
import { Tile } from './forms';

type Read = Awaited<ReturnType<Api['statistics']>>;
function number(value: Point['value']) {
  if (value === null) return null;
  return typeof value === 'object' ? Number(value.numerator) / Number(value.denominator) : Number(value);
}
function format(value: Point['value'], unit: string) {
  if (value === null) return '—';
  if (typeof value === 'bigint') return money(value);
  const numeric = number(value)!;
  return (unit === 'zł' ? numeric / 100 : numeric).toLocaleString('pl-PL', { maximumFractionDigits: 2 }) + ' ' + unit;
}

export function Chart({ read, selection }: { read: Read; selection: Uuid[] }) {
  const [chart, setChart] = useState(0);
  const [period, setPeriod] = useState<Period>('game');
  const model = chartPresentation(read, chart, selection, period);
  const points = model.series.flatMap(series => series.points.flatMap(point => {
    const value = number(point.value), second = number(point.secondary ?? null);
    return chart === 7 && second !== null ? [value, (value ?? 0) + second] : [value];
  })).filter((value): value is number => value !== null);
  const peak = Math.max(0, ...points), floor = Math.min(0, ...points);
  const y = (value: number) => 158 - 136 * (value - floor) / (peak - floor || 1);
  const line = [0, 3, 4, 8, 10, 11].includes(chart);
  const donut = chart === 6;
  const summary = model.summary;
  const normal = chart !== 5 && chart !== 6;
  const extent = Math.max(1, ...summary.map(row => Math.abs(Number(row.net ?? 0n))));
  const periodLabels = { game: 'Gra', month: 'Miesiąc', quarter: 'Kwartał', year: 'Rok' } as const;
  const hasData = normal ? points.length > 0 : summary.some(row => row.eligible > 0);
  const width = 600 / Math.max(model.series[0]?.points.length ?? 0, 1);
  return <Tile title="Trendy">
    <div className="field-grid"><label>Wykres<select value={chart} onChange={event => {
      const choice = Number(event.target.value); setChart(choice); setPeriod([2, 9].includes(choice) ? 'month' : 'game');
    }}>{chartNames.map((name, i) => <option key={name} value={i}>{name}</option>)}</select></label>
    {normal && <label>Agregacja<select value={period} onChange={event => setPeriod(event.target.value as Period)}>
      {Object.entries(periodLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select></label>}</div>
    {!hasData ? <p>Brak danych dla wybranego wykresu.</p> : <>
      {model.reduced && <p>Połączono sąsiednie okresy do 1000 punktów. Eksport zachowuje pełne dane.</p>}
      <svg className="chart" viewBox="0 0 640 180" role="img" aria-label={chartNames[chart]}>
        <title>{chartNames[chart]} · {model.unit}</title>
        {normal && <line x1="20" y1={y(0)} x2="620" y2={y(0)} stroke="currentColor" opacity=".3" />}
        {!normal && !donut && <line x1="320" y1="8" x2="320" y2="168" stroke="currentColor" opacity=".25" />}
        {summary.map((row, index) => {
          if (!row.eligible) return null;
          if (!donut) {
            const value = Number(row.net ?? 0n), size = 280 * Math.abs(value) / extent;
            return <rect key={index} x={value < 0 ? 320 - size : 320} y={12 + index * 154 / summary.length}
              width={size} height="16" rx="3" fill={seriesColors[index]}><title>{row.label}: {format(row.net, 'zł')}</title></rect>;
          }
          const circumference = 2 * Math.PI * 37, center = 65 + index * 510 / Math.max(1, summary.length - 1);
          let offset = 0;
          return row.counts.map((count, j) => {
            const length = count * circumference / row.eligible, previous = offset;
            offset += length;
            return <circle key={index + ':' + j} cx={center} cy="91" r="37" fill="none" stroke={['#58aa88', '#ca765e', '#d2ad63'][j]}
              strokeWidth="19" strokeDasharray={length + ' ' + (circumference - length)}
              strokeDashoffset={-previous} transform={'rotate(-90 ' + center + ' 91)'}><title>{row.label}: {count}</title></circle>;
          });
        })}
        {model.series.map((series, i) => series.points.map((point, j) => {
          const value = number(point.value), secondary = number(point.secondary ?? null);
          if (value === null && secondary === null) return null;
          const val = value ?? 0, x = 20 + width * (j + .5);
          const title = series.name + ' · ' + point.label + ' · ' + format(point.value, model.unit);
          const color = seriesColors[i % 6];
          const prior = number(series.points[j - 1]?.value ?? null);
          const bar = width * .8 / model.series.length, left = 20 + width * j + bar * i;
          if (line) return prior === null ? <circle key={i + ':' + j} cx={x} cy={y(val)} r="3" fill={color}><title>{title}</title></circle> :
            <line key={i + ':' + j} x1={x - width} x2={x} y1={y(prior)} y2={y(val)} stroke={color} strokeWidth="2"><title>{title}</title></line>;
          return <g key={i + ':' + j}><title>{title}</title>{value !== null && <rect x={left} width={bar * .88}
            y={Math.min(y(val), y(0))} height={Math.max(1, Math.abs(y(val) - y(0)))} rx="2" fill={color} />}
            {secondary !== null && <rect x={left} width={bar * .88} y={y(val + secondary)}
              height={Math.max(1, y(val) - y(val + secondary))} fill="#d2ad63"><title>Dokupienia · {format(point.secondary ?? null, model.unit)}</title></rect>}
          </g>;
        }))}
      </svg>
      {summary.length > 0 ? <table><thead><tr><th>Gracz</th>{donut ? <><th>Zyskowne</th><th>Stratne</th><th>Neutralne</th></> : <th>Wynik</th>}</tr></thead>
        <tbody>{summary.map((row, i) => <tr key={i}><td><span className="swatch" style={{ backgroundColor: seriesColors[i] }} />{row.label}</td>
          {donut ? row.counts.map((count, j) => <td key={j}>{row.eligible ? count : '—'}</td>) : <td>{format(row.net, model.unit)}</td>}</tr>)}</tbody></table> :
        <><p>{model.series.map((series, i) => <span key={i}><span className="swatch" style={{ backgroundColor: seriesColors[i] }} />{series.name} </span>)}
          {chart === 7 && <span> · Dokupienia (złoty segment)</span>}</p>
          <details><summary>Dane wykresu · {model.unit}</summary>
            <div className="chart-table"><table><thead><tr><th>Okres</th>{model.series.map((series, i) => <th key={i}>{series.name}</th>)}</tr></thead>
              <tbody>{model.series[0]?.points.map((point, i) => <tr key={i}><th>{point.label}</th>{model.series.map((series, j) => {
                const value = series.points[i]!;
                return <td key={j}>{format(value.value, model.unit)}{value.secondary !== undefined ? ' / ' + format(value.secondary, model.unit) : ''}
                  <small>{value.eligible}/{value.count} · {value.from}–{value.to}{value.unavailable ? ' · częściowe dane' : ''}</small></td>;
              })}</tr>)}</tbody>
            </table></div>
          </details></>}
    </>}
  </Tile>;
}
