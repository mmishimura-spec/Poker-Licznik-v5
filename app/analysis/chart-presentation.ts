import type { Uuid } from '../contracts';
import type { Ratio } from './rational';
import { playerMetrics } from './statistics';
import type { GameResult, readStatistics } from './statistics';

export const chartNames = ['Wynik skumulowany', 'Wynik gier', 'Wynik miesięczny', 'Skumulowane ROI', 'Średnia krocząca', 'Porównanie graczy',
  'Gry zyskowne / stratne / neutralne', 'Wpisowe i dokupienia', 'Pula gier', 'Aktywność miesięczna', 'Obsunięcie', 'Porównanie trendów'];
export type Period = 'game' | 'month' | 'quarter' | 'year';
type Read = Awaited<ReturnType<typeof readStatistics>>;
type Value = bigint | number | Ratio | null;
export interface Point {
  label: string; from: string; to: string; count: number; eligible: number; unavailable: boolean;
  value: Value; secondary?: Value;
}
interface Bucket { label: string; from: string; to: string; games: GameResult[] }
export const seriesColors = ['#d2ad63', '#4bb393', '#86b4e3', '#ea9682', '#b690dd', '#e4cf7a'];
const sumMoney = (values: (bigint | null)[]) => values.some(value => value !== null) ?
  values.reduce<bigint>((sum, value) => sum + (value ?? 0n), 0n) : null;

function fromDay(candidate: string, boundary: string, lower: boolean) {
  return (lower ? candidate > boundary : candidate < boundary) ? candidate : boundary;
}

function buckets(games: GameResult[], period: Period, from?: string, to?: string): Bucket[] {
  if (period === 'game') return games.map(game =>
    ({ label: game.gameDate + ' · gra ' + game.gameNumber, from: game.gameDate, to: game.gameDate, games: [game] }));
  const size = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
  const month = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  const key = (date: string) => Math.floor(month(date) / size);
  const first = from ?? games[0]?.gameDate, last = to ?? games.at(-1)?.gameDate;
  if (!first || !last || key(last) < key(first)) return [];
  const indexed = new Map<number, GameResult[]>();
  for (const game of games) {
    const group = indexed.get(key(game.gameDate)) ?? [];
    group.push(game);
    indexed.set(key(game.gameDate), group);
  }
  const format = (index: number) => String(Math.floor(index / 12)).padStart(4, '0') + '-' + String(index % 12 + 1).padStart(2, '0');
  return Array.from({ length: key(last) - key(first) + 1 }, (_, index) => {
    const start = (key(first) + index) * size, end = start + size - 1;
    const prefix = format(start);
    const label = period === 'year' ? prefix.slice(0, 4) : period === 'quarter' ?
      prefix.slice(0, 4) + ' · kw. ' + (Math.floor(start % 12 / 3) + 1) : prefix;
    const year = Math.floor(end / 12), monthNumber = end % 12 + 1;
    const days = monthNumber === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) :
      [4, 6, 9, 11].includes(monthNumber) ? 30 : 31;
    const from = fromDay(index === 0 ? first : prefix + '-01', prefix + '-01', true);
    const endDate = format(end) + '-' + days;
    const to = fromDay(index === key(last) - key(first) ? last : endDate, endDate, false);
    return { label, from, to, games: indexed.get(key(first) + index) ?? [] };
  });
}
function displayBuckets(groups: Bucket[]) {
  if (groups.length <= 1000) return groups;
  return Array.from({ length: 1000 }, (_, i) => {
    const segment = groups.slice(Math.floor(i * groups.length / 1000), Math.floor((i + 1) * groups.length / 1000));
    const first = segment[0]!, last = segment.at(-1)!;
    return { label: first.label === last.label ? first.label : first.label + ' – ' + last.label,
      from: first.from, to: last.to, games: segment.flatMap(bucket => bucket.games) };
  });
}

export function chartPresentation(read: Read, chart: number, ids: Uuid[], period: Period) {
  if (ids.length > 6 || new Set(ids).size !== ids.length) throw new RangeError('Wybierz do sześciu różnych graczy.');
  const { projection } = read;
  const selected = ids.flatMap(id => projection.players.filter(player => player.playerId === id));
  const names = new Map(selected.map(player => [player.playerId, player.displayName]));
  const indexed = new Map<Uuid, typeof projection.rows>();
  for (const row of projection.rows) {
    if (!names.has(row.playerId)) continue;
    const group = indexed.get(row.playerId) ?? [];
    group.push(row);
    indexed.set(row.playerId, group);
  }
  const groups = buckets(projection.games, period, projection.filters.from, projection.filters.to);
  const reduced = groups.length > 1000;
  const display = displayBuckets(groups);
  const unit = chart === 3 ? '%' : chart === 6 || chart === 9 ? 'gry' : 'zł';
  if (chart === 5 || chart === 6) {
    const summary = selected.map(player => ({ label: player.displayName, net: player.kpi['KPI-09'],
      counts: [player.kpi['KPI-02'], player.kpi['KPI-03'], player.kpi['KPI-04']],
      eligible: player.kpi['KPI-01'], total: player.coverage.total }));
    return { unit, reduced: false, summary, series: [] };
  }
  if (chart === 8 || chart === 9) {
    const data = display.map((group): Point => {
      const qualified = group.games.filter(game => game.verified && game.rows.every(row => row.final !== null));
      const last = qualified.at(-1);
      const value = chart === 9 ? group.games.filter(game => game.verified && game.rows.some(row => row.profit !== null)).length :
        last ? sumMoney(last.rows.map(row => row.final)) : null;
      return { label: group.label, from: group.from, to: group.to, count: group.games.length, eligible: chart === 9 ? value as number : qualified.length,
        unavailable: group.games.some(game => !game.verified || (chart === 8 && game.rows.some(row => row.final === null))), value };
    });
    return { unit, reduced, summary: [], series: [{ name: chart === 9 ? 'Gry' : 'Pula', points: data }] };
  }
  const series = selected.map(({ playerId, displayName }) => {
    const rows = indexed.get(playerId) ?? [];
    const metrics = playerMetrics(rows, projection.movingAverageWindow);
    const byGame = new Map(rows.map((row, i) => [row.gameId, { row, trend: metrics.trend[i]! }]));
    let cumulative: Value = null;
    let roi: Value = null;
    const points = display.map((group): Point => {
      const entries = group.games.flatMap(game => byGame.get(game.gameId) ?? []);
      const eligible = entries.filter(({ row }) => row.profit !== null);
      const last = eligible.at(-1)?.trend;
      if (last) { cumulative = last.cumulative; roi = last.roi; }
      const fields = { label: group.label, from: group.from, to: group.to, count: group.games.length, eligible: eligible.length,
        unavailable: entries.some(({ row }) => row.profit === null || (chart === 3 && (row.investment ?? 0n) <= 0n) ||
          (chart === 7 && (row.opening === null || row.rebuy === null))) };
      if (chart === 0 || chart === 11) return { ...fields, value: cumulative };
      if (chart === 3) return { ...fields, value: roi };
      if (chart === 4) return { ...fields, value: last?.movingAverage ?? null };
      if (chart === 7) return { ...fields, value: sumMoney(entries.map(({ row }) => row.opening)),
        secondary: sumMoney(entries.map(({ row }) => row.rebuy)) };
      if (chart === 10) return { ...fields, value: eligible.length ?
        eligible.reduce((peak, { trend }) => trend.drawdown > peak ? trend.drawdown : peak, 0n) : null };
      return { ...fields, value: sumMoney(eligible.map(({ row }) => row.profit)) };
    });
    return { name: displayName, points };
  });
  return { unit, reduced, summary: [], series };
}
