import type { Uuid } from '../contracts';
import { playerMetrics, groupMetrics } from './statistics';
import type { readStatistics } from './statistics';
import type { Ratio } from './rational';

type Read = Awaited<ReturnType<typeof readStatistics>>;
type ReportType = 'REP-01' | 'REP-02' | 'REP-03' | 'REP-04' | 'REP-05' | 'REP-06' | 'REP-07' | 'REP-08' | 'REP-09' | 'REP-10';
type Cell = string | number | bigint | boolean | null | Ratio | { cents: Ratio } | { radicand: Ratio };
const ratioCents = new Set(['KPI-11', 'KPI-15', 'KPI-17', 'KPI-18', 'KPI-27', 'GKPI-07']);
function sqrtCents(value: Ratio) {
  const num = BigInt(value.numerator), den = BigInt(value.denominator);
  let low = 0n, high = 1n;
  while (high * high * den <= num) high *= 2n;
  while (high - low > 1n) {
    const middle = (high + low) / 2n;
    if (middle * middle * den <= num) low = middle;
    else high = middle;
  }
  return (2n * low + 1n) ** 2n * den <= 4n * num ? low + 1n : low;
}

function rounded(value: Ratio, multiplier: bigint) {
  const numerator = BigInt(value.numerator), denominator = BigInt(value.denominator);
  const magnitude = numerator < 0n ? -numerator : numerator;
  const scaled = (2n * magnitude * multiplier + denominator) / (2n * denominator);
  return { scaled, negative: numerator < 0n && scaled !== 0n };
}
function fixed({ scaled, negative }: ReturnType<typeof rounded>) {
  return (negative ? '-' : '') + scaled / 100n + ',' + String(scaled % 100n).padStart(2, '0');
}
function printable(cell: Cell): string {
  if (cell === null) return '';
  if (typeof cell === 'bigint') return fixed(rounded({ numerator: String(cell), denominator: '1' }, 1n));
  if (typeof cell === 'object') {
    if ('radicand' in cell) return fixed({ scaled: sqrtCents(cell.radicand), negative: false });
    if ('cents' in cell) return fixed(rounded(cell.cents, 1n));
    return fixed(rounded(cell, 100n));
  }
  return typeof cell === 'boolean' ? cell ? 'Tak' : 'Nie' : String(cell);
}

export function encodeCsv(headers: string[], rows: Cell[][]) {
  function escape(cell: Cell) {
    let value = printable(cell);
    if (typeof cell === 'string') {
      let start = 0;
      while (start < value.length && (value.charCodeAt(start) <= 31 || /\s/u.test(value[start]!))) start++;
      if (/^[=+\-@]/u.test(value.slice(start)) || /^[\t\r\n]/u.test(value)) value = "'" + value;
    }
    return /[;"\r\n]/u.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
  }
  return '\uFEFF' + [headers, ...rows].map(row => row.map(escape).join(';')).join('\r\n') + '\r\n';
}

function reportTable(read: Read, kind: ReportType, hideIdentities: boolean): { headers: string[]; rows: Cell[][] } {
  const { players, ranking, group, rows, games, corrections, rankingMetric } = read.projection;
  const aliases = new Map(players.map((player, index) => [player.playerId, 'Gracz ' + (index + 1)]));
  const names = new Map(players.map(player => [player.playerId, player.displayName]));
  const identity = (id: Uuid): Cell[] => hideIdentities ? [aliases.get(id) ?? 'Gracz'] : [id, names.get(id) ?? ''];
  const identityColumns = hideIdentities ? ['Gracz'] : ['Gracz ID', 'Gracz'];
  const entries = (metrics: object): Cell[][] => Object.entries(metrics).flatMap(([key, value]) => Array.isArray(value) ?
    value.map(({ month, games }) => [key + ' ' + month, games]) : [[key, ratioCents.has(key) && value !== null ? { cents: value as Ratio } : value as Cell]]);
  if (kind === 'REP-01') return { headers: ['Wskaźnik', 'Wartość'], rows: entries(group) };
  if (kind === 'REP-02') return { headers: [...identityColumns, 'Miejsce', 'Wartość', 'Kwalifikowane gry'],
    rows: ranking.map(row => [...identity(row.playerId), row.place, ['NET', 'MEAN_NET', 'BEST_NET'].includes(rankingMetric) ?
      { cents: row.value } : rankingMetric === 'GAME_COUNT' ? Number(row.value.numerator) : row.value, row.count]) };
  if (kind === 'REP-03' || kind === 'REP-07') {
    if (kind === 'REP-07' && players.length > 6) throw new RangeError('Select at most six players');
    return { headers: [...identityColumns, 'Wskaźnik', 'Wartość'],
      rows: players.flatMap(player => entries(player.kpi).map(metric => [...identity(player.playerId), ...metric])) };
  }
  if (kind === 'REP-05' || kind === 'REP-06') {
    const groups = new Map<string, typeof games>();
    for (const game of games) {
      const key = game.gameDate.slice(0, kind === 'REP-05' ? 7 : 4);
      const period = groups.get(key) ?? [];
      period.push(game); groups.set(key, period);
    }
    return { headers: ['Okres', 'Wskaźnik', 'Wartość'],
      rows: [...groups].flatMap(([period, games]) => entries(groupMetrics(games)).map(metric => [period, ...metric])) };
  }
  if (kind === 'REP-10') return { headers: [...identityColumns, 'Wskaźnik', 'Kwalifikowane', 'Wykluczone', 'Łącznie'],
    rows: players.flatMap(player => Object.entries(player.coverage).filter(([id]) => id !== 'total').map(([id, count]) =>
      [...identity(player.playerId), id, count, player.coverage.total - count, player.coverage.total])) };
  if (kind === 'REP-08') return { headers: ['Numer gry', 'Data', ...identityColumns, 'Dokupienia liczba', 'Dokupienia kwota'],
    rows: rows.map(row => [row.gameNumber, row.gameDate, ...identity(row.playerId), row.rebuys, row.rebuy]) };
  if (kind === 'REP-09') {
    const ids = hideIdentities ? [] : ['Gra ID', 'Poprzednia rewizja ID', 'Nowa rewizja ID'];
    return { headers: [...ids, 'Numer gry', 'Poprzednia rewizja numer', 'Nowa rewizja numer', 'Czas korekty',
      ...identityColumns, 'Wynik przed', 'Wynik po', ...(hideIdentities ? [] : ['Uzasadnienie'])],
    rows: corrections.map(row => [...(hideIdentities ? [] : [row.gameId, row.previousRevisionId, row.revisionId]),
      row.gameNumber, row.previousRevisionNumber, row.revisionNumber, row.correctedAt,
      ...identity(row.playerId), row.before, row.after, ...(hideIdentities ? [] : [row.reason])]) };
  }
  const fullHeaders = hideIdentities ? [] : ['Gra ID', 'Rewizja ID'];
  return { headers: [...fullHeaders, 'Numer gry', 'Data', ...identityColumns, 'Wpisowe', 'Dokupienia', 'Wkład',
    'Wartość końcowa', 'Zwroty', 'Wynik', 'Korekta'],
  rows: rows.map(row => [
    ...(hideIdentities ? [] : [row.gameId, row.revisionId]), row.gameNumber, row.gameDate, ...identity(row.playerId),
    row.opening, row.rebuy, row.investment, row.final, row.redemption, row.profit, row.corrected,
  ]) };
}

export async function exportReport(read: Read, reportType: ReportType, format: 'JSON' | 'CSV' | 'PRINT',
  privacy: 'FULL' | 'PSEUDONYMIZED', financialDataConfirmed: boolean) {
  if (!financialDataConfirmed) throw new Error('Confirm export of financial data');
  await read.assertCurrent();
  const pseudonymized = privacy === 'PSEUDONYMIZED';
  const table = reportTable(read, reportType, pseudonymized);
  if (format === 'PRINT') return { ...table, rows: table.rows.map(row => row.map(printable)) };
  if (format === 'CSV') return encodeCsv(table.headers, table.rows);
  const { projection } = read;
  return JSON.stringify({ format: 'POKER_LICZNIK_STATISTICS', formatVersion: 1, statisticsDefinitionVersion: 1,
    reportType, currency: 'PLN', privacy, ...(pseudonymized ? {} : { dataGenerationId: projection.dataGenerationId,
      businessRevision: projection.businessRevision, filters: projection.filters }),
    players: projection.players.map((player, index) => ({
      ...(pseudonymized ? {} : { playerId: player.playerId }), displayName: pseudonymized ? 'Gracz ' + (index + 1) : player.displayName,
      gamesPlayed: player.kpi['KPI-01'], totalInvestmentCents: player.kpi['KPI-07'], netProfitCents: player.kpi['KPI-09'],
      roiEligibleGames: player.roiEligibleGames, roiNumeratorCents: player.roiNumerator, roiDenominatorCents: player.roiDenominator,
    })), ...table }, (_, value: unknown) => typeof value === 'bigint' ? String(value) : value);
}

function reducePoints<T>(values: readonly T[], combine: (slice: readonly T[]) => T) {
  if (values.length <= 1000) return [...values];
  return Array.from({ length: 1000 }, (_, i) => combine(values.slice(
    Math.floor(i * values.length / 1000), Math.floor((i + 1) * values.length / 1000))));
}
const total = (values: readonly (bigint | null)[]) => values.every(value => value === null) ? null :
  values.reduce<bigint>((acc, value) => acc + (value ?? 0n), 0n);
const last = <T>(values: readonly T[]) => values.at(-1)!;

export function chartSeries(read: Read, playerIds = read.projection.players.slice(0, 6).map(player => player.playerId)) {
  if (new Set(playerIds).size !== playerIds.length || playerIds.length > 6) throw new RangeError('Select at most six unique players');
  const { games, rows, players, group, movingAverageWindow } = read.projection;
  const trends = playerIds.map(id => ({ playerId: id,
    points: playerMetrics(rows.filter(row => row.playerId === id), movingAverageWindow).trend }));
  return {
    'CH-01': trends.map(series => reducePoints(series.points.map(point => point.cumulative), last)),
    'CH-02': trends.map(series => reducePoints(series.points.map(point => point.profit), total)),
    'CH-03': trends.map(series => {
      const months = new Map<string, bigint | null>();
      for (const point of series.points) {
        const month = point.gameDate.slice(0, 7);
        const current = months.get(month) ?? null;
        months.set(month, point.profit === null ? current : (current ?? 0n) + point.profit);
      }
      return reducePoints([...months].map(([month, value]) => ({ from: month, to: month, value })),
        slice => ({ from: slice[0]!.from, to: last(slice).to, value: total(slice.map(point => point.value)) }));
    }),
    'CH-04': trends.map(series => reducePoints(series.points.map(point => point.roi), last)),
    'CH-05': trends.map(series => reducePoints(series.points.map(point => point.movingAverage),
      slice => slice.filter(value => value !== null).at(-1) ?? null)),
    'CH-06': players.filter(player => playerIds.includes(player.playerId)).map(player => player.kpi['KPI-09']),
    'CH-07': players.filter(player => playerIds.includes(player.playerId)).map(player =>
      [player.kpi['KPI-02'], player.kpi['KPI-03'], player.kpi['KPI-04']]),
    'CH-08': playerIds.map(id => reducePoints(rows.filter(row => row.playerId === id).map(row => ({ opening: row.opening, rebuy: row.rebuy })),
      slice => ({ opening: total(slice.map(point => point.opening)), rebuy: total(slice.map(point => point.rebuy)) }))),
    'CH-09': reducePoints(games.map(game => game.rows.every(row => row.final !== null) ?
      game.rows.reduce((total, row) => total + row.final!, 0n) : null), last),
    'CH-10': reducePoints(group['GKPI-13'].map(({ month, games }) => ({ from: month, to: month, games })),
      slice => ({ from: slice[0]!.from, to: last(slice).to, games: slice.reduce((sum, point) => sum + point.games, 0) })),
    'CH-11': trends.map(series => reducePoints(series.points.map(point => point.drawdown),
      slice => slice.reduce((max, value) => value > max ? value : max, 0n))),
    'CH-12': trends.map(series => {
      const byGame = new Map(series.points.map(point => [point.gameId, point.cumulative]));
      return { playerId: series.playerId, points: reducePoints(games.map(game => ({
        from: game.gameDate, to: game.gameDate, firstGameId: game.gameId, lastGameId: game.gameId,
        cumulative: byGame.get(game.gameId) ?? null, sourcePointCount: 1, hasUnavailable: !byGame.has(game.gameId),
      })), slice => ({
        from: slice[0]!.from, to: last(slice).to, firstGameId: slice[0]!.firstGameId, lastGameId: last(slice).lastGameId,
        cumulative: slice.filter(point => point.cumulative !== null).at(-1)?.cumulative ?? null,
        sourcePointCount: slice.length, hasUnavailable: slice.some(point => point.hasUnavailable),
      })) };
    }),
  };
}
