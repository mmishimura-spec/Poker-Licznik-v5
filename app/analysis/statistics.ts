import type { TableRecord, Uuid } from '../contracts';
import { add, financialCheck, unique } from '../finance/exact';
import { projectChips } from '../finance/chips';
import { validateFunding } from '../finance/funding';
import { validateLedger } from '../finance/ledger';
import { snapshotHash } from '../game/bootstrap';
import { tables } from '../game/context';
import { same } from '../storage/internal/state';
import type { Stores } from '../storage/internal/schema';
import { compare, ratio } from './rational';

type Image = { [K in typeof tables[number]]: TableRecord<K>[] };
type Money = bigint | null;
export interface ResultRow {
  gameId: Uuid; revisionId: Uuid; playerId: Uuid; gameNumber: number; gameDate: string;
  historical: boolean; verified: boolean; corrected: boolean;
  opening: Money; rebuy: Money; investment: Money; final: Money; redemption: Money; profit: Money; rebuys: number | null;
}
export interface GameResult {
  gameId: Uuid; gameDate: string; gameNumber: number; historical: boolean; verified: boolean;
  rows: ResultRow[];
}
type Filter = { from?: string; to?: string; origin?: 'OPERATIONAL' | 'HISTORICAL'; playerIds?: readonly Uuid[];
  includeArchived?: boolean; verification?: 'VERIFIED' | 'UNVERIFIED'; hasRebuy?: boolean;
  outcome?: 'WIN' | 'LOSS' | 'NEUTRAL'; minimumParticipants?: number; maximumParticipants?: number; corrected?: boolean };
function groupBy<T, K>(rows: Iterable<T>, key: (row: T) => K) {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }
  return groups;
}
const money = (value: number | null) => value === null ? null : BigInt(value);
const sum = (values: bigint[]) => values.reduce((total, value) => total + value, 0n);
const known = <T>(values: (T | null)[]) => values.filter((value): value is T => value !== null);
const cmp = (a: bigint, b: bigint) => a < b ? -1 : a > b ? 1 : 0;
const divide = (value: bigint, count: bigint) => count === 0n ? null : ratio(value, count);
const order = (a: GameResult, b: GameResult) => a.gameDate.localeCompare(b.gameDate) ||
  a.gameNumber - b.gameNumber || a.gameId.localeCompare(b.gameId);

export async function projectGames(data: Image): Promise<GameResult[]> {
  const playerIds = new Set(data.players.map(row => row.id));
  const ledger = validateLedger({ accounts: data.accounts, transactions: data.ledgerTransactions, entries: data.ledgerEntries,
    liveSessions: new Set(data.games.filter(game => game.origin === 'OPERATIONAL' && game.status !== 'COMPLETED')
      .map(game => game.sessionId)), playerIds });
  const funding = validateFunding(ledger, data.ledgerTransactions, data.chipMovements, data.operationIntents,
    data.gameRevisions, data.auditEvents);
  const revisions = unique(data.gameRevisions, row => row.id);
  const transactions = unique(data.ledgerTransactions, row => row.id);
  projectChips(data.chipSets, data.chipMovements, data.operationIntents);
  const movementsBySession = groupBy(data.chipMovements, row => row.sessionId);
  const claimsByGame = groupBy(data.gameRevisions, row => row.gameId);
  const transactionsBySession = groupBy(data.ledgerTransactions, row => row.sessionId);
  const fundingBySession = groupBy([...funding.sources.values()].filter(({ event }) => !funding.closed.has(event.fundingId)),
    row => row.session);
  const games: GameResult[] = [];
  for (const game of data.games) {
    if (game.status !== 'COMPLETED') continue;
    const revision = game.currentRevisionId && revisions.get(game.currentRevisionId);
    financialCheck(revision && revision.gameId === game.id && (claimsByGame.get(game.id) ?? []).every(row =>
      row.revisionNumber <= revision.revisionNumber), 'Missing current approved game revision');
    const snapshot = revision.snapshot;
    financialCheck(snapshot.gameId === game.id && snapshot.sessionId === game.sessionId && snapshot.gameDate === game.gameDate &&
      snapshot.gameNumber === game.gameNumber && snapshot.origin === game.origin &&
      revision.snapshotHash === await snapshotHash(snapshot), 'Approved snapshot differs from game');
    const verified = snapshot.verification.status === 'VERIFIED';
    const historical = snapshot.origin === 'HISTORICAL';
    const participants = unique([...snapshot.participants], row => row.playerId);
    const rows: ResultRow[] = [];
    if (snapshot.origin === 'OPERATIONAL') {
      financialCheck(verified, 'Completed operational game must be verified');
      const sessionTransactions = transactionsBySession.get(game.sessionId) ?? [];
      financialCheck(sessionTransactions.length === snapshot.ledgerTransactionIds.length &&
        sessionTransactions.every(tx => snapshot.ledgerTransactionIds.includes(tx.id)), 'Snapshot transaction inventory differs');
      const funded = fundingBySession.get(game.sessionId) ?? [];
      financialCheck(funded.length === snapshot.fundingEvents.length && funded.every(({ event }) =>
        snapshot.fundingEvents.some(item => same(item, event))), 'Snapshot funding evidence differs');
      const sessionMovements = movementsBySession.get(game.sessionId) ?? [];
      financialCheck(sessionMovements.length === snapshot.chipMovementIds.length &&
        sessionMovements.every(row => snapshot.chipMovementIds.includes(row.id)), 'Snapshot chip inventory differs');
      const byPlayer = groupBy(funded, row => row.event.playerId);
      const settlement = sessionTransactions.filter(tx => tx.type === 'GAME_SETTLEMENT' && !ledger.reversed.has(tx.id));
      financialCheck(settlement.length <= 1, 'Multiple terminal settlements');
      const final = new Map<Uuid, bigint>();
      for (const posting of settlement.flatMap(tx => ledger.groups.get(tx.id) ?? [])) {
        const account = ledger.accounts.get(posting.accountId)!;
        if (account.type === 'PLAYER_RESERVE' && account.ownerId) final.set(account.ownerId, -BigInt(posting.signedAmountCents));
      }
      const returns = new Map<Uuid, bigint[]>();
      const redemptionIds = new Set<Uuid>();
      for (const redemption of snapshot.redemptions ?? []) {
        const id = redemption.transactionIds[0], tx = id && transactions.get(id);
        const reserve = tx && (ledger.groups.get(tx.id) ?? []).find(posting => {
          const account = ledger.accounts.get(posting.accountId)!;
          return account.type === 'PLAYER_RESERVE' && account.ownerId === redemption.playerId;
        });
        financialCheck(tx && reserve && !redemptionIds.has(tx.id) && !ledger.reversed.has(tx.id) &&
          tx.type === 'RESERVE_TRANSFER' && tx.cashEffectType === 'NONE' && tx.sessionId === game.sessionId &&
          tx.playerId === redemption.playerId && tx.operationIntentId === redemption.operationIntentId &&
          reserve.signedAmountCents === -redemption.amountCents, 'Redemption differs from journal');
        redemptionIds.add(tx.id);
        const amounts = returns.get(redemption.playerId) ?? [];
        amounts.push(BigInt(redemption.amountCents));
        returns.set(redemption.playerId, amounts);
      }
      financialCheck([...byPlayer.keys(), ...final.keys(), ...returns.keys()].every(id => participants.has(id)),
        'Journal contains a missing participant');
      financialCheck(sessionTransactions.every(tx => tx.type !== 'RESERVE_TRANSFER' || ledger.reversed.has(tx.id) ||
        redemptionIds.has(tx.id)), 'Settlement snapshot omits a return');
      const countedColors = new Map<Uuid, bigint>();
      const denominations = new Map(snapshot.chipSet.colors.filter(color => color.status === 'ACTIVE')
        .map(color => [color.colorId, BigInt(color.denominationCents)]));
      for (const row of snapshot.participants) {
        const counts = unique(row.finalChips, chip => chip.colorId);
        financialCheck(counts.size === denominations.size, 'Final count does not cover active colors');
        let finalChipsValue = 0n;
        for (const [color, denomination] of denominations) {
          const chip = counts.get(color);
          financialCheck(chip, 'Final count is missing an active color');
          const count = BigInt(chip.quantity);
          add(countedColors, color, count);
          finalChipsValue += denomination * count;
        }
        financialCheck(finalChipsValue === BigInt(row.finalValueCents), 'Final chip values differ from settlement');
        const funding = (byPlayer.get(row.playerId) ?? []).map(item => item.event);
        const opening = funding.filter(event => event.type === 'OPENING');
        const rebuys = funding.filter(event => event.type === 'REBUY');
        const initial = sum(opening.map(event => BigInt(event.allocatedCents)));
        const rebuy = sum(rebuys.map(event => BigInt(event.allocatedCents)));
        const redeemed = returns.get(row.playerId) ?? [];
        const returned = sum(redeemed);
        const end = final.get(row.playerId) ?? 0n;
        financialCheck(opening.length === 1 && initial === BigInt(row.openingContributionCents) &&
          rebuy === BigInt(row.rebuyContributionCents) && rebuys.length === row.rebuyCount &&
          initial + rebuy === BigInt(row.totalContributionCents) && returned === BigInt(row.redemptionValueCents ?? 0) &&
          redeemed.length === (row.redemptionCount ?? 0) && end === BigInt(row.finalValueCents) &&
          end + returned - initial - rebuy === BigInt(row.netResultCents), 'Participant result differs from the journal');
      }
      const returnedColors = new Map<Uuid, bigint>();
      for (const row of sessionMovements.filter(row => row.type === 'SETTLEMENT_RETURN' &&
        settlement.some(tx => tx.id === row.transactionId))) add(returnedColors, row.chipColorId, BigInt(row.quantity));
      financialCheck([...countedColors].every(([color, count]) => count === (returnedColors.get(color) ?? 0n)) &&
        [...returnedColors.keys()].every(color => countedColors.has(color)), 'Settlement differs by chip color');
      financialCheck(sum(snapshot.participants.map(row => BigInt(row.netResultCents))) === 0n, 'Game profit does not balance');
    }
    for (const row of snapshot.participants) {
      financialCheck(playerIds.has(row.playerId), 'Unknown result participant');
      const flags = row.dataCompleteness;
      rows.push({ gameId: game.id, revisionId: revision.id, playerId: row.playerId, gameNumber: game.gameNumber, gameDate: game.gameDate,
        historical, verified, corrected: revision.revisionType === 'CORRECTION',
        opening: verified && flags.openingKnown ? money(row.openingContributionCents) : null,
        rebuy: verified && flags.rebuyKnown ? money(row.rebuyContributionCents) : null,
        investment: verified && flags.totalContributionKnown ? money(row.totalContributionCents) : null,
        final: verified && flags.finalValueKnown ? money(row.finalValueCents) : null,
        redemption: 'redemptionValueCents' in row ? BigInt(row.redemptionValueCents ?? 0) : historical ? null : 0n,
        profit: verified && flags.netResultKnown ? money(row.netResultCents) : null,
        rebuys: verified && flags.rebuyKnown ? row.rebuyCount : null });
    }
    games.push({ gameId: game.id, gameDate: game.gameDate, gameNumber: game.gameNumber, historical, verified, rows });
  }
  return games.sort(order);
}

export function playerMetrics(rows: ResultRow[], window = 5) {
  const profits = known(rows.map(row => row.profit)), sorted = [...profits].sort(cmp);
  const investments = known(rows.map(row => row.investment));
  const eligible = rows.filter(row => row.profit !== null && (row.investment ?? 0n) > 0n);
  const roiNumerator = sum(eligible.map(row => row.profit!)), roiDenominator = sum(eligible.map(row => row.investment!));
  const n = profits.length, p = sum(profits), wins = profits.filter(value => value > 0n), losses = profits.filter(value => value < 0n);
  let balance = 0n, peak = 0n, drawdown = 0n, streak: number | null = null, longestWin = 0, longestLoss = 0;
  let cumulativeRoiProfit = 0n, cumulativeInvestment = 0n;
  const recent: bigint[] = [];
  const trend = rows.map(row => {
    const value = row.profit;
    if (value !== null) {
      balance += value;
      if (balance > peak) peak = balance;
      if (peak - balance > drawdown) drawdown = peak - balance;
      streak = value > 0n ? Math.max(streak ?? 0, 0) + 1 : value < 0n ? Math.min(streak ?? 0, 0) - 1 : 0;
      longestWin = Math.max(longestWin, streak);
      longestLoss = Math.max(longestLoss, -streak);
      recent.push(value);
      if (recent.length > window) recent.shift();
      if ((row.investment ?? 0n) > 0n) { cumulativeRoiProfit += value; cumulativeInvestment += row.investment!; }
    } else streak = null;
    return { gameDate: row.gameDate, gameId: row.gameId, profit: value, cumulative: balance,
      drawdown: peak - balance, movingAverage: value === null ? null : divide(sum(recent), BigInt(recent.length)),
      roi: divide(cumulativeRoiProfit * 100n, cumulativeInvestment) };
  });
  const count = known(rows.map(row => row.rebuys));
  const rebuyRows = rows.filter(row => row.rebuys !== null && row.rebuy !== null);
  const rebuyCount = count.reduce((a, b) => a + b, 0);
  const grossWin = sum(wins), grossLoss = -sum(losses);
  const middle = Math.floor(n / 2);
  const variance = n ? ratio(BigInt(n) * sum(profits.map(value => value * value)) - p * p, BigInt(n) ** 2n) : null;
  const totalKnown = (values: Money[]) => values.some(value => value !== null) ? sum(known(values)) : null;
  const kpi = {
    'KPI-01': n, 'KPI-02': wins.length, 'KPI-03': losses.length, 'KPI-04': n - wins.length - losses.length,
    'KPI-05': totalKnown(rows.map(row => row.opening)), 'KPI-06': totalKnown(rows.map(row => row.rebuy)),
    'KPI-07': totalKnown(investments), 'KPI-08': totalKnown(rows.map(row => row.final)), 'KPI-09': n ? p : null,
    'KPI-10': divide(roiNumerator * 100n, roiDenominator), 'KPI-11': divide(p, BigInt(n)),
    'KPI-12': divide(100n * BigInt(wins.length), BigInt(n)), 'KPI-13': sorted.at(-1) ?? null, 'KPI-14': sorted[0] ?? null,
    'KPI-15': divide(sum(investments), BigInt(investments.length)), 'KPI-16': count.length ? rebuyCount : null,
    'KPI-17': divide(sum(rebuyRows.map(row => row.rebuy!)), BigInt(rebuyRows.reduce((total, row) => total + row.rebuys!, 0))),
    'KPI-18': n ? n % 2 ? ratio(sorted[middle]!) : ratio(sorted[middle - 1]! + sorted[middle]!, 2n) : null,
    'KPI-19': n ? longestWin : null, 'KPI-20': n ? longestLoss : null, 'KPI-21': streak,
    'KPI-22': n ? grossWin : null, 'KPI-23': n ? grossLoss : null, 'KPI-24': divide(grossWin, grossLoss),
    'KPI-25': n ? drawdown : null, 'KPI-26': variance && { radicand: variance },
    'KPI-27': trend.filter(point => point.movingAverage !== null).at(-1)?.movingAverage ?? null,
    'KPI-28': divide(100n * BigInt(count.filter(value => value > 0).length), BigInt(count.length)),
  };
  return { kpi, roiNumerator, roiDenominator, roiEligibleGames: eligible.length, trend,
    profitFactorStatus: grossLoss > 0n ? 'DEFINED' : grossWin > 0n ? 'NO_LOSSES' : 'UNAVAILABLE',
    coverage: { total: rows.length, profit: n, investment: investments.length, roi: eligible.length, rebuy: count.length } };
}

export function groupMetrics(games: GameResult[]) {
  const valid = games.filter(game => game.verified && game.rows.some(row => row.profit !== null));
  const rows = valid.flatMap(game => game.rows), profits = known(rows.map(row => row.profit)).sort(cmp);
  const pools = valid.flatMap(game => game.rows.every(row => row.final !== null) ? [sum(game.rows.map(row => row.final!))] : []);
  const monthly = [...groupBy(valid, game => game.gameDate.slice(0, 7))].map(([month, group]) => ({ month, games: group.length }));
  const counts = known(rows.map(row => row.rebuys)), rebuyCount = counts.reduce((total, count) => total + count, 0);
  const completeRebuyGames = valid.filter(game => game.rows.every(row => row.rebuys !== null));
  const completeRebuys = completeRebuyGames.reduce((total, game) => total +
    game.rows.reduce((subtotal, row) => subtotal + BigInt(row.rebuys!), 0n), 0n);
  const total = (key: 'opening' | 'rebuy' | 'investment') => {
    const values = known(rows.map(row => row[key]));
    return values.length ? sum(values) : null;
  };
  return { 'GKPI-01': valid.length, 'GKPI-02': new Set(rows.map(row => row.playerId)).size,
    'GKPI-03': divide(BigInt(rows.length), BigInt(valid.length)), 'GKPI-04': total('opening'), 'GKPI-05': total('rebuy'),
    'GKPI-06': total('investment'), 'GKPI-07': divide(sum(pools), BigInt(pools.length)),
    'GKPI-08': pools.sort(cmp).at(-1) ?? null, 'GKPI-09': profits.at(-1) ?? null, 'GKPI-10': profits[0] ?? null,
    'GKPI-11': counts.length ? rebuyCount : null, 'GKPI-12': divide(completeRebuys, BigInt(completeRebuyGames.length)),
    'GKPI-13': monthly, 'GKPI-14': games.filter(game => game.historical && game.verified).length,
    'GKPI-15': games.filter(game => game.historical && !game.verified).length };
}

export const rankingMetrics = { NET: 'KPI-09', ROI: 'KPI-10', WIN_RATE: 'KPI-12',
  MEAN_NET: 'KPI-11', GAME_COUNT: 'KPI-01', BEST_NET: 'KPI-13', PROFIT_FACTOR: 'KPI-24' } as const;

function computeGames(data: Image) {
  if (data.games.length < 500 || typeof Worker === 'undefined') return projectGames(data);
  const worker = new Worker(new URL('./statistics.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<GameResult[]>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<{ games: GameResult[] } | { error: string }>) => {
      if ('error' in data) reject(new Error(data.error));
      else resolve(data.games);
    };
    worker.onerror = () => reject(new Error('Statistics worker failed'));
    worker.onmessageerror = () => reject(new Error('Statistics result could not be decoded'));
    try { worker.postMessage(data); } catch (error) { reject(error); }
  }).finally(() => worker.terminate());
}

export async function readStatistics(db: Stores, filter: Filter = {}, rank?: keyof typeof rankingMetrics) {
  const store = db.main.getStore('metadata');
  const snapshot = await db.main.transaction('r', [store, ...tables.map(name => db.main.getStore(name))], async () => {
    const root = await store.get('ROOT');
    financialCheck(root, 'Statistics requires an installed database');
    const records = await Promise.all(tables.map(async name => [name, await db.main.getStore(name).toArray()] as const));
    return { root, data: Object.fromEntries(records) as Image };
  });
  const { root, data } = snapshot;
  const setting = <K extends TableRecord<'settings'>['key']>(key: K) =>
    data.settings.find((row): row is Extract<TableRecord<'settings'>, { key: K }> => row.key === key)?.value;
  const configuredRank = setting('statistics.rankingMetric');
  const rankingMetric = rank ?? (typeof configuredRank === 'string' && Object.hasOwn(rankingMetrics, configuredRank) ?
    configuredRank as keyof typeof rankingMetrics : 'NET');
  const configuredWindow = setting('statistics.movingAverageWindow');
  const configuredMinimum = setting('statistics.minimumEfficiencyGames');
  const window = typeof configuredWindow === 'number' ? configuredWindow : 5;
  const minimum = typeof configuredMinimum === 'number' ? configuredMinimum : 5;
  const games = (await computeGames(data)).filter(game => (!filter.from || game.gameDate >= filter.from) &&
    (!filter.to || game.gameDate <= filter.to) && (!filter.origin || game.historical === (filter.origin === 'HISTORICAL')) &&
    (!filter.verification || game.verified === (filter.verification === 'VERIFIED')) &&
    (!filter.minimumParticipants || game.rows.length >= filter.minimumParticipants) &&
    (!filter.maximumParticipants || game.rows.length <= filter.maximumParticipants));
  const rows = games.flatMap(game => game.rows);
  const rankRows = rows.filter(row => !filter.playerIds || filter.playerIds.includes(row.playerId));
  const selected = rankRows.filter(row => (filter.corrected === undefined || row.corrected === filter.corrected) &&
    (filter.hasRebuy === undefined || row.rebuys !== null && (row.rebuys > 0) === filter.hasRebuy) &&
    (!filter.outcome || row.profit !== null && (row.profit > 0n ? 'WIN' : row.profit < 0n ? 'LOSS' : 'NEUTRAL') === filter.outcome));
  const byPlayer = groupBy(selected, row => row.playerId), byRankPlayer = groupBy(rankRows, row => row.playerId);
  const players = data.players.filter(player => !filter.playerIds || filter.playerIds.includes(player.id)).map(player => ({
    playerId: player.id, displayName: player.displayName, normalizedName: player.normalizedName, status: player.status,
    ...playerMetrics(byPlayer.get(player.id) ?? [], window),
  }));
  const ranking = players.flatMap(player => {
    if (player.status === 'ARCHIVED' && !(filter.includeArchived ?? setting('statistics.includeArchivedPlayers') ?? false)) return [];
    const metrics = playerMetrics(byRankPlayer.get(player.playerId) ?? [], window);
    const threshold = ['ROI', 'WIN_RATE', 'MEAN_NET', 'PROFIT_FACTOR'].includes(rankingMetric) ? minimum : 1;
    const count = rankingMetric === 'ROI' ? metrics.roiEligibleGames : metrics.coverage.profit;
    const value = metrics.kpi[rankingMetrics[rankingMetric]];
    if (value === null || count < threshold) return [];
    return [{ playerId: player.playerId, displayName: player.displayName, normalizedName: player.normalizedName, count,
      value: typeof value === 'object' ? value : ratio(BigInt(value)), place: 0 }];
  }).sort((a, b) => compare(b.value, a.value) || a.normalizedName.localeCompare(b.normalizedName) || a.playerId.localeCompare(b.playerId));
  for (const [i, entry] of ranking.entries()) entry.place = i && compare(entry.value, ranking[i - 1]!.value) === 0 ?
    ranking[i - 1]!.place : i + 1;
  const settingsKeys = ['statistics.rankingMetric', 'statistics.minimumEfficiencyGames', 'statistics.movingAverageWindow',
    'statistics.includeArchivedPlayers', 'statistics.timeZone'] as const;
  const beforeSettings = settingsKeys.map(key => setting(key) ?? null);
  const settingsStore = db.main.getStore('settings');
  const assertCurrent = async () => {
    await db.main.transaction('r', [store, settingsStore], async () => {
      const current = await store.get('ROOT');
      const currentSettings = await settingsStore.bulkGet([...settingsKeys]);
      financialCheck(current?.dataGenerationId === root.dataGenerationId && current.businessRevision === root.businessRevision &&
        same(currentSettings.map(row => row?.value ?? null), beforeSettings), 'Statistics context changed');
    });
  };
  const selectedIds = new Set(selected.map(row => row.gameId + ':' + row.playerId));
  const revisions = new Map(data.gameRevisions.map(revision => [revision.id, revision]));
  const corrections = data.gameRevisions.flatMap(revision => {
    if (revision.revisionType !== 'CORRECTION' || !revision.previousRevisionId) return [];
    const previous = revisions.get(revision.previousRevisionId);
    financialCheck(previous?.gameId === revision.gameId, 'Correction requires matching predecessor');
    const before = new Map(previous.snapshot.participants.map(row => [row.playerId, row]));
    return revision.snapshot.participants.flatMap(row => {
      if (!selectedIds.has(revision.gameId + ':' + row.playerId)) return [];
      const predecessor = before.get(row.playerId);
      financialCheck(predecessor, 'Correction participant is missing from predecessor');
      return [{ gameId: revision.gameId, gameNumber: revision.snapshot.gameNumber, playerId: row.playerId,
        revisionId: revision.id, revisionNumber: revision.revisionNumber, previousRevisionId: previous.id,
        previousRevisionNumber: previous.revisionNumber, correctedAt: revision.createdAt, reason: revision.reason,
        before: previous.snapshot.verification.status === 'VERIFIED' ? money(predecessor.netResultCents) : null,
        after: revision.snapshot.verification.status === 'VERIFIED' ? money(row.netResultCents) : null }];
    });
  }).sort((a, b) => a.correctedAt.localeCompare(b.correctedAt) || a.revisionId.localeCompare(b.revisionId));
  const projection = { dataGenerationId: root.dataGenerationId, businessRevision: root.businessRevision,
    filters: filter, rankingMetric, movingAverageWindow: window, games, rows: selected, group: groupMetrics(games), players, ranking, corrections };
  await assertCurrent();
  return { projection, assertCurrent };
}
