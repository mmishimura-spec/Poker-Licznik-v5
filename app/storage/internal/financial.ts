import type { AuditEvent, TableName, TableRecord } from '../../contracts';
import { projectChips, validateSettlement } from '../../finance/chips';
import { add, exact, FinanceError, financialCheck, unique } from '../../finance/exact';
import { validateFunding } from '../../finance/funding';
import { validateLedger } from '../../finance/ledger';
import type { Transaction } from '../../finance/ledger';
import type { Preflight } from './guards';
import { parseRecord, requireState, rowKey, StorageError } from './schema';
import type { Root, Stores } from './schema';
import { same } from './state';
import type { Mutation } from './writer';

export const financialWrites = new Set<TableName>(['accounts', 'ledgerTransactions', 'ledgerEntries', 'chipSets', 'chipMovements']);
export const financialReads = [...financialWrites, 'games', 'gameParticipants', 'gameRevisions', 'players', 'operationIntents', 'auditEvents'] as const;

export async function validateFinancialCommit(db: Stores, mutations: readonly Mutation[], root: Root, audit: AuditEvent,
  preflight: Preflight | undefined) {
  requireState(mutations.every((mutation) => mutation.mode !== 'delete'), 'VALIDATION_FAILED', 'Correction cannot delete history');
  const rows = mutations;
  const size = new TextEncoder();
  const proposed = [...rows.map(({ table, record }) => parseRecord(table, record)), parseRecord('metadata', root), audit];
  const sizes = proposed.map((row) => size.encode(JSON.stringify(row)).byteLength);
  const bytes = sizes.reduce((sum, length) => sum + BigInt(length), 0n);
  requireState(preflight && sizes.every((length) => length <= preflight.largestRecordBytes) &&
    bytes <= BigInt(preflight.requiredBytes) && bytes <= BigInt(preflight.estimatedBackupBytes) &&
    preflight.estimatedBackupBytes > 0, 'BACKUP_LIMIT_EXCEEDED', 'Financial write exceeds the current capacity quote');

  const load = async <N extends TableName>(table: N) => {
    const before = (await db.main.getStore(table).toArray()).map((row) => parseRecord(table, row));
    const after = new Map(before.map((row) => [rowKey(table, row), row]));
    for (const mutation of rows) {
      if (mutation.table !== table) continue;
      const row = parseRecord(table, mutation.record), key = rowKey(table, row);
      const current = after.get(key);
      requireState(mutation.mode === 'add' ? !current : !!current, 'REVISION_CONFLICT', 'Financial record identity conflict');
      after.set(key, row);
    }
    return { before, after: [...after.values()] };
  };
  const [accounts, transactions, entries, sets, movements, games, gameRevisions, players, intents, audits, participants] =
    await Promise.all([load('accounts'), load('ledgerTransactions'), load('ledgerEntries'), load('chipSets'), load('chipMovements'),
      load('games'), load('gameRevisions'), load('players'), load('operationIntents'), load('auditEvents'), load('gameParticipants')]);
  const sessions = new Map(games.after.map((row) => [row.sessionId, row]));
  const playerIds = new Set(players.after.map((row) => row.id));
  const liveSessions = new Set(games.after.filter((row) =>
    row.origin === 'OPERATIONAL' && row.status !== 'COMPLETED').map((row) => row.sessionId));
  const revisions = new Map(gameRevisions.after.map((row) => [row.id, row]));
  const intentIndex = new Map(intents.after.map((row) => [row.id, row]));
  const txIndex = new Map(transactions.after.map((row) => [row.id, row]));
  const roster = new Map<string, Set<string>>();
  const sessionsByGame = new Map(games.after.filter((row) => row.origin === 'OPERATIONAL').map((row) => [row.id, row.sessionId]));
  for (const sessionId of sessionsByGame.values()) roster.set(sessionId, new Set());
  for (const row of participants.after) {
    const sessionId = sessionsByGame.get(row.gameId);
    if (sessionId) roster.get(sessionId)!.add(row.playerId);
  }
  for (const { payload } of audits.before) if (payload.action === 'SESSION_CANCELLED') {
    roster.set(payload.sessionId, new Set(payload.participants.map((row) => row.playerId)));
  }
  const inScope = (session: string | null, player: string | null) =>
    session === null || (roster.has(session) && (player === null || roster.get(session)!.has(player)));

  try {
    const oldAccounts = new Map(accounts.before.map((row) => [row.id, row]));
    for (const row of accounts.after) {
      const old = oldAccounts.get(row.id);
      financialCheck(!old || (row.type === old.type && row.ownerId === old.ownerId && row.currency === old.currency &&
        row.accountKey === old.accountKey && row.createdAt === old.createdAt && (old.status === 'ACTIVE' || row.status === old.status)),
      'Account identity is immutable');
    }
    const priorTx = new Set(transactions.before.map((row) => row.id));
    const priorMoves = new Set(movements.before.map((row) => row.id));
    const appended = transactions.after.filter((row) => !priorTx.has(row.id));
    const appendedMovements = movements.after.filter((row) => !priorMoves.has(row.id));
    for (const tx of transactions.after) {
      const revision = tx.revisionId && revisions.get(tx.revisionId);
      const intent = tx.operationIntentId && intentIndex.get(tx.operationIntentId);
      financialCheck(tx.businessRevision <= root.businessRevision && inScope(tx.sessionId, tx.playerId) &&
        (tx.revisionId === null || (revision?.snapshot.origin === 'OPERATIONAL' && revision.snapshot.sessionId === tx.sessionId)) &&
        (tx.operationIntentId === null || (intent && !intent.activeSlot && intent.sessionId === tx.sessionId &&
          (tx.playerId === null || intent.playerId === null || tx.playerId === intent.playerId) &&
          intent.committedTransactionIds.includes(tx.id))), 'Ledger revision or intent reference mismatch');
    }
    for (const move of movements.after) {
      const tx = move.transactionId && txIndex.get(move.transactionId);
      const intent = move.operationIntentId && intentIndex.get(move.operationIntentId);
      financialCheck(move.businessRevision <= root.businessRevision && inScope(move.sessionId, move.playerId) &&
        (move.playerId === null || playerIds.has(move.playerId)) &&
        (move.transactionId === null || (tx && tx.sessionId === move.sessionId && tx.businessRevision === move.businessRevision &&
          tx.operationIntentId === move.operationIntentId && (tx.playerId === null || tx.playerId === move.playerId))) &&
        (move.operationIntentId === null || (intent && !intent.activeSlot && intent.sessionId === move.sessionId &&
          intent.committedMovementIds.includes(move.id))), 'Chip transaction, player or intent reference mismatch');
    }
    // Ordinary writer cannot confirm a physical effect or append to an already committed transaction.
    const newIds = new Set(appended.map((row) => row.id));
    for (const mutation of rows) if (mutation.table === 'ledgerEntries') {
      financialCheck(newIds.has(mutation.record.transactionId), 'Cannot append a line to committed ledger history');
    }
    financialCheck(appended.every((tx) => tx.businessRevision === root.businessRevision &&
      (tx.cashEffectType === 'NONE' || tx.cashEffectType === 'RECORD_CORRECTION') &&
      tx.operationIntentId === null && tx.type !== 'OPENING_BALANCE') &&
      appendedMovements.every((move) => move.businessRevision === root.businessRevision &&
        move.operationIntentId === null && move.type === 'REVERSAL'),
    'Ordinary writer cannot commit new physical effects');
    const ledger = validateLedger({ accounts: accounts.after, transactions: transactions.after, entries: entries.after, playerIds, liveSessions });
    const chips = projectChips(sets.after, movements.after, intents.after);
    validateFunding(ledger, transactions.after, movements.after, intents.after, gameRevisions.after, [...audits.before, audit]);
    financialCheck(audit.payload.action === 'CORRECTION_COMMITTED', 'No ordinary financial handler for this effect');
    {
      const payload = audit.payload;
      const game = games.after.find((row) => row.id === payload.gameId);
      const oldGame = games.before.find((row) => row.id === payload.gameId);
      const revision = game?.currentRevisionId && revisions.get(game.currentRevisionId);
      const previous = oldGame?.currentRevisionId && revisions.get(oldGame.currentRevisionId);
      financialCheck(game?.status === 'COMPLETED' && oldGame?.status === 'COMPLETED' && previous && revision &&
        revision.previousRevisionId === previous.id && revision.revisionNumber === previous.revisionNumber + 1 &&
        revision.revisionNumber === payload.newRevision.revisionNumber && revision.id === payload.newRevision.revisionId &&
        revision.snapshotHash === payload.newRevision.snapshotHash && previous.snapshotHash === payload.previousRevision.snapshotHash &&
        previous.revisionNumber === payload.previousRevision.revisionNumber && previous.id === payload.previousRevision.revisionId &&
        game.revisionNumber === revision.revisionNumber && revision.revisionType === 'CORRECTION' &&
        revision.correctionBatchId === payload.correctionBatchId && audit.sessionId === game.sessionId &&
        revision.snapshot.gameId === game.id && revision.snapshot.sessionId === game.sessionId &&
        revision.snapshot.origin === 'OPERATIONAL' && previous.snapshot.origin === 'OPERATIONAL' &&
        appended.every((tx) => tx.sessionId === game.sessionId && tx.correctionBatchId === payload.correctionBatchId &&
          tx.revisionId === revision.id && revision.snapshot.ledgerTransactionIds.includes(tx.id)) &&
        appendedMovements.every((move) => move.sessionId === game.sessionId && revision.snapshot.chipMovementIds.includes(move.id)) &&
        sameIds(appended, payload.ledger.transactionIds) && sameIds(appendedMovements, payload.chips.movementIds),
      'Correction, revision and audit do not describe the same batch');
      const { snapshot } = revision;
      const frozen = snapshot.chipSet;
      const set = sets.after.find((row) => row.id === frozen.chipSetVersionId);
      financialCheck(set && same(previous.snapshot.chipSet, frozen) && frozen.chipSetId === set.chipSetId &&
        same(set.colors, frozen.colors) && set.configurationHash === frozen.configurationHash &&
        same(previous.snapshot.participants.map((row) => row.playerId).sort(),
          revision.snapshot.participants.map((row) => row.playerId).sort()), 'Correction changed participants or frozen chip set');
      validateClosedSession(revision.snapshot, set, ledger, txIndex, movements.after, chips.reversed);
      const oldLedger = validateLedger({ accounts: accounts.before, transactions: transactions.before,
        entries: entries.before, playerIds, liveSessions });
      const changes = payload.ledger.balanceChanges;
      unique(changes, (row) => row.accountId);
      const expected = [...ledger.balances].filter(([id, cents]) => (oldLedger.balances.get(id) ?? 0) !== cents);
      financialCheck(expected.length === changes.length && changes.every((change) =>
        (oldLedger.balances.get(change.accountId) ?? 0) === change.beforeCents &&
        ledger.balances.get(change.accountId) === change.afterCents && change.beforeCents !== change.afterCents),
      'Correction audit balances differ from the ledger');
    }
    for (const [id, colors] of chips.sessions) {
      financialCheck(liveSessions.has(id) || [...colors.values()].every((quantity) => quantity === 0n),
        'Closed session still has chips in play');
    }
    for (const row of accounts.after) {
      if (row.type !== 'GAME_POOL' || !liveSessions.has(row.ownerId)) continue;
      const game = sessions.get(row.ownerId)!;
      const version = sets.after.find((set) => set.id === game.chipSetVersionId);
      const amount = ledger.balances.get(row.id)!;
      if (!version && game.status === 'PREPARATION' && amount === 0) continue;
      financialCheck(version && game.chipSetSnapshot?.chipSetVersionId === version.id, 'Active pool lacks frozen chip version');
      const counts = version.colors.map((color) => ({ colorId: color.colorId, quantity: chips.sessionCount(game.sessionId, color.colorId) }));
      financialCheck([...(chips.sessions.get(game.sessionId) ?? [])].every(([id, qty]) =>
        qty === 0n || version.colors.some((color) => color.colorId === id)), 'Active session has a color outside its frozen set');
      validateSettlement(version, amount, counts, (color) => chips.sessionCount(game.sessionId, color));
    }
  } catch (error) {
    if (error instanceof FinanceError) throw new StorageError('VALIDATION_FAILED', error.message, { cause: error });
    throw error;
  }
}

function validateClosedSession(snapshot: Extract<TableRecord<'gameRevisions'>['snapshot'], { origin: 'OPERATIONAL' }>,
  set: TableRecord<'chipSets'>, ledger: ReturnType<typeof validateLedger>, txs: ReadonlyMap<string, Transaction>,
  movements: readonly TableRecord<'chipMovements'>[], reversed: ReadonlySet<string>) {
  const values = unique(set.colors, (color) => color.colorId);
  const observed = new Map<(typeof set.colors)[number]['colorId'], bigint>();
  const returned = new Map<(typeof set.colors)[number]['colorId'], bigint>();
  const participantAmounts = new Map<string, bigint>();
  let total = 0n, contributions = 0n;
  for (const participant of snapshot.participants) {
    unique(participant.finalChips, (row) => row.colorId);
    let cents = 0n;
    for (const chip of participant.finalChips) {
      const color = values.get(chip.colorId);
      financialCheck(color, 'Unknown settlement color');
      const count = exact(chip.quantity);
      add(observed, chip.colorId, count);
      cents += count * exact(color.denominationCents);
    }
    const contribution = exact(participant.totalContributionCents);
    financialCheck(cents === exact(participant.finalValueCents) &&
      cents - contribution === exact(participant.netResultCents, Number.MIN_SAFE_INTEGER), 'Invalid participant result');
    total += cents;
    contributions += contribution;
    participantAmounts.set(participant.playerId, cents);
  }
  for (const move of movements) {
    if (move.sessionId !== snapshot.sessionId || reversed.has(move.id) || move.type !== 'SETTLEMENT_RETURN') continue;
    financialCheck(move.chipSetVersionId === set.id, 'Settlement movement uses a different chip version');
    add(returned, move.chipColorId, exact(move.quantity, 1));
  }
  const settlement = new Map<string, bigint>();
  let pool = 0n;
  for (const id of snapshot.ledgerTransactionIds) {
    if (ledger.reversed.has(id)) continue;
    const rows = ledger.groups.get(id);
    const tx = txs.get(id);
    financialCheck(rows && tx?.sessionId === snapshot.sessionId, 'Snapshot references unknown or unrelated transaction');
    // A surviving settlement consumes the pool and credits only player reserves.
    if ((tx.type !== 'CORRECTION' && tx.type !== 'GAME_SETTLEMENT') || !rows.every((row) => row.signedAmountCents > 0
      ? ledger.accounts.get(row.accountId)?.type === 'GAME_POOL'
      : ledger.accounts.get(row.accountId)?.type === 'PLAYER_RESERVE')) continue;
    for (const row of rows) {
      const account = ledger.accounts.get(row.accountId)!;
      if (account.type === 'GAME_POOL') {
        financialCheck(account.ownerId === snapshot.sessionId, 'Settlement belongs to another session');
        pool += exact(row.signedAmountCents, 1);
      } else {
        add(settlement, account.ownerId!, exact(-row.signedAmountCents, 1));
      }
    }
  }
  financialCheck((total === contributions && total === pool && total === exact(snapshot.totals.finalValueCents)) &&
    [...settlement.keys()].every((id) => participantAmounts.has(id)) &&
    [...participantAmounts].every(([id, amount]) => (settlement.get(id) ?? 0n) === amount), 'Incorrect finalized pool or participant ledger');
  for (const id of new Set([...observed.keys(), ...returned.keys()])) {
    financialCheck((observed.get(id) ?? 0n) === (returned.get(id) ?? 0n), 'Finalized settlement differs by color');
  }
}

function sameIds(rows: readonly { id: string }[], ids: readonly string[]) {
  const index = unique(ids, (id) => id);
  return rows.length === ids.length && rows.every((row) => index.has(row.id));
}
