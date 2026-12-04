import type { TableRecord, Uuid } from '../contracts';
import { add, exact, financialCheck, persisted, unique } from './exact';

export type Account = TableRecord<'accounts'>;
export type Entry = TableRecord<'ledgerEntries'>;
export type Transaction = TableRecord<'ledgerTransactions'>;
export type Posting = Pick<Entry, 'accountId' | 'signedAmountCents'>;

export interface FundingInputs {
  availableReserve: number;
  received: number;
  issued: number;
  returned: number;
}

export type FundingChoice = ({ type: 'OPENING'; limit: number } |
  { type: 'REBUY'; source: 'CASH' | 'RESERVE' }) & FundingInputs;

export function calculateFunding(input: FundingChoice) {
  const { availableReserve, received, issued, returned } = input;
  const balance = exact(availableReserve), D = exact(received), A = exact(issued, 1), F = exact(returned);
  financialCheck(F <= D, 'Refund exceeds received cash');
  let R = 0n;
  if (input.type === 'OPENING') {
    financialCheck(A <= exact(input.limit, 1), 'Opening exceeds starting limit');
    R = balance < A ? balance : A;
  } else if (input.source === 'RESERVE') {
    financialCheck(D === 0n && A <= balance, 'Reserve rebuy cannot use cash or overdraw');
    R = A;
  } else {
    financialCheck(D > 0n, 'Cash rebuy requires received cash');
  }
  const E = D + R - A - F;
  return { received, issued, returned, reserve: persisted(R), excess: persisted(E),
    remainingReserve: persisted(balance - R + E) };
}

function postings(...lines: [Uuid, bigint][]): Posting[] {
  return lines.filter(([, amount]) => amount !== 0n).map(([accountId, amount]) => ({
    accountId, signedAmountCents: persisted(amount, Number.MIN_SAFE_INTEGER),
  }));
}

export function opening(cash: Uuid, reserve: Uuid, amount: number) {
  return postings([cash, exact(amount)], [reserve, -exact(amount)]);
}

export function fund(cash: Uuid, reserve: Uuid, pool: Uuid, input: FundingChoice) {
  const result = calculateFunding(input);
  const D = exact(result.received), R = exact(result.reserve), A = exact(result.issued);
  // Keep the gross receipt and refund in separate transactions.
  return { result, issue: postings([cash, D], [reserve, R], [pool, -A], [reserve, -(D + R - A)]),
    refund: withdraw(cash, reserve, result.returned) };
}

export function withdraw(cash: Uuid, reserve: Uuid, amount: number) {
  return postings([reserve, exact(amount)], [cash, -exact(amount)]);
}

export function compareCash(expected: number, counted: number) {
  const difference = persisted(exact(counted) - exact(expected), Number.MIN_SAFE_INTEGER);
  return { difference, matched: difference === 0 };
}

export function reserveTransfer(pool: Uuid, reserve: Uuid, amount: number) {
  return postings([pool, exact(amount, 1)], [reserve, -exact(amount, 1)]);
}

export function closeFunding(cash: Uuid, reserve: Uuid, pool: Uuid, event: {
  received: number; returned: number; reserve: number; issued: number; excess: number;
}, action: 'KEEP' | 'REFUND') {
  const D = exact(event.received), R = exact(event.reserve), A = exact(event.issued, 1);
  const F = exact(event.returned), E = exact(event.excess);
  financialCheck(F <= D && D + R === A + E + F, 'Invalid funding closure components');
  return action === 'KEEP' ? postings([pool, A], [reserve, -A]) :
    postings([pool, A], [reserve, E], [reserve, -R], [cash, -(D - F)]);
}

export function settle(pool: Uuid, poolCents: number, reserves: readonly { accountId: Uuid; cents: number }[]) {
  unique(reserves, (row) => row.accountId);
  const amount = exact(poolCents);
  financialCheck(reserves.reduce((sum, row) => sum + exact(row.cents), 0n) === amount, 'Settlement differs from pool');
  return postings([pool, amount], ...reserves.map(({ accountId, cents }): [Uuid, bigint] => [accountId, -exact(cents)]));
}

export function reverse(entries: readonly Posting[]) {
  return entries.map((entry) => ({
    accountId: entry.accountId,
    signedAmountCents: persisted(-exact(entry.signedAmountCents, Number.MIN_SAFE_INTEGER), Number.MIN_SAFE_INTEGER),
  }));
}

interface LedgerImage {
  accounts: readonly Account[];
  transactions: readonly Transaction[];
  entries: readonly Entry[];
  playerIds: ReadonlySet<Uuid>;
  liveSessions: ReadonlySet<Uuid>;
}

export function validateLedger(image: LedgerImage) {
  const accounts = unique(image.accounts, (row) => row.id);
  unique(image.accounts, (row) => row.accountKey);
  const transactions = unique(image.transactions, (row) => row.id);
  financialCheck(!transactions.size || image.accounts.some((row) => row.type === 'CASH'), 'Ledger lacks a cash account');
  unique(image.transactions, (row) => row.businessRevision + ':' + row.sequenceInCommit);
  unique(image.transactions, (row) => row.idempotencyKey);
  const entries = unique(image.entries, (row) => row.id);
  const groups = new Map<Uuid, Entry[]>();
  const signedBalances = new Map<Uuid, bigint>();
  for (const entry of entries.values()) {
    financialCheck(transactions.has(entry.transactionId) && accounts.has(entry.accountId), 'Orphan ledger entry');
    const group = groups.get(entry.transactionId) ?? [];
    group.push(entry);
    groups.set(entry.transactionId, group);
  }
  const reversed = new Set<Uuid>(), reversalKeys = new Set<string>();
  for (const tx of transactions.values()) {
    const group = groups.get(tx.id) ?? [];
    unique(group, (row) => row.lineNumber);
    financialCheck(tx.playerId === null || image.playerIds.has(tx.playerId), 'Unknown transaction owner');
    let sum = 0n;
    const cash: bigint[] = [];
    for (const line of group) {
      const account = accounts.get(line.accountId)!;
      const amount = exact(line.signedAmountCents, Number.MIN_SAFE_INTEGER);
      financialCheck(amount !== 0n && (account.type !== 'GAME_POOL' || account.ownerId === tx.sessionId) &&
        (account.type !== 'PLAYER_RESERVE' || tx.playerId === null || account.ownerId === tx.playerId),
      'Invalid ledger owner, session or zero entry');
      if (account.type === 'OPENING_EQUITY') financialCheck(tx.type === 'OPENING_BALANCE', 'Equity outside opening');
      if (account.type === 'CASH') cash.push(amount);
      sum += amount;
      add(signedBalances, account.id, amount);
    }
    financialCheck(group.length >= 2 && sum === 0n, 'Unbalanced ledger transaction');
    if (tx.cashEffectType === 'CASH_IN' || tx.cashEffectType === 'CASH_OUT') {
      financialCheck(tx.operationIntentId, 'Physical cash requires a durable intent');
    }
    const cashCorrect = tx.cashEffectType === 'NONE' ? cash.length === 0 || tx.type === 'OPENING_BALANCE' :
      tx.cashEffectType === 'CASH_IN' ? cash.length > 0 && cash.every((amount) => amount > 0n) :
        tx.cashEffectType === 'CASH_OUT' ? cash.length > 0 && cash.every((amount) => amount < 0n) :
          tx.correctionBatchId !== null;
    financialCheck(cashCorrect, 'Cash effect does not match ledger');
    validatePattern(tx, group, accounts);
    if (tx.type === 'REVERSAL') {
      const original = tx.reversalOf && transactions.get(tx.reversalOf);
      financialCheck(original && original.type !== 'REVERSAL' && original.sessionId === tx.sessionId &&
        original.playerId === tx.playerId && original.businessRevision <= tx.businessRevision &&
        (original.businessRevision < tx.businessRevision || original.sequenceInCommit < tx.sequenceInCommit) &&
        !reversed.has(original.id) && tx.reversalKey && !reversalKeys.has(tx.reversalKey), 'Invalid or duplicate ledger reversal');
      financialCheck(lineAmounts(group) === lineAmounts(groups.get(original.id) ?? [], true), 'Reversal is not exact');
      reversed.add(original.id);
      reversalKeys.add(tx.reversalKey);
    } else {
      financialCheck(tx.reversalOf === null && tx.reversalKey === undefined, 'Unexpected reversal reference');
    }
  }

  const balances = new Map<Uuid, number>();
  let cash = 0n, liabilities = 0n;
  for (const account of accounts.values()) {
    const balance = signedBalances.get(account.id) ?? 0n;
    let natural = balance;
    switch (account.type) {
      case 'CASH':
        financialCheck(account.currency === 'PLN' && account.accountKey === 'CASH:PLN' && account.ownerId === null, 'Invalid cash account');
        cash += natural;
        break;
      case 'PLAYER_RESERVE':
        financialCheck(image.playerIds.has(account.ownerId) && account.accountKey === 'RESERVE:' + account.ownerId, 'Invalid reserve owner');
        natural = -balance;
        liabilities += natural;
        break;
      case 'GAME_POOL':
        financialCheck(account.accountKey === 'POOL:' + account.ownerId, 'Invalid pool account');
        natural = -balance;
        if (image.liveSessions.has(account.ownerId)) liabilities += natural;
        else financialCheck(natural === 0n, 'Closed or cancelled pool is nonzero');
        break;
      case 'OPENING_EQUITY':
        financialCheck(balance === 0n && account.accountKey === 'OPENING:PLN', 'Opening equity must clear');
    }
    financialCheck(account.status !== 'CLOSED' || natural === 0n, 'Closed account is nonzero');
    balances.set(account.id, persisted(natural));
  }
  financialCheck(cash === liabilities, 'Cash differs from reserves and live pools');
  return { balances, cash: persisted(cash), groups, accounts, reversed };
}

function lineAmounts(lines: readonly Entry[], invert = false) {
  return lines.map((row) => row.accountId + ':' + (invert ? -row.signedAmountCents : row.signedAmountCents)).sort().join('|');
}

function validatePattern(tx: Transaction, group: readonly Entry[], accounts: Map<Uuid, Account>) {
  const kinds = new Set(group.map((line) => accounts.get(line.accountId)!.type));
  const all = (predicate: (kind: Account['type'], positive: boolean) => boolean) =>
    group.every((row) => predicate(accounts.get(row.accountId)!.type, row.signedAmountCents > 0));
  const directional = (debits: Account['type'], credits: Account['type']) =>
    all((kind, positive) => kind === (positive ? debits : credits));
  let valid: boolean;
  switch (tx.type) {
    case 'OPENING_BALANCE':
      valid = tx.sessionId === null && tx.cashEffectType === 'NONE' && (directional('CASH', 'PLAYER_RESERVE') ||
        directional('CASH', 'OPENING_EQUITY') || directional('OPENING_EQUITY', 'PLAYER_RESERVE'));
      break;
    case 'CARRY_IN':
      valid = tx.playerId !== null && directional('PLAYER_RESERVE', 'GAME_POOL');
      break;
    case 'BUY_IN':
    case 'REBUY':
      valid = tx.playerId !== null && kinds.has('GAME_POOL') && tx.cashEffectType !== 'CASH_OUT' &&
        all((kind, positive) => kind === 'PLAYER_RESERVE' || kind === (positive ? 'CASH' : 'GAME_POOL')) &&
        (tx.type === 'BUY_IN' || all((kind, positive) => kind !== 'PLAYER_RESERVE' || positive !== kinds.has('CASH')));
      break;
    case 'RESERVE_TRANSFER':
    case 'GAME_SETTLEMENT':
      valid = directional('GAME_POOL', 'PLAYER_RESERVE');
      break;
    case 'CASH_WITHDRAWAL':
      valid = tx.playerId !== null && tx.sessionId === null &&
        (tx.cashEffectType === 'CASH_OUT' || tx.cashEffectType === 'RECORD_CORRECTION') &&
        directional('PLAYER_RESERVE', 'CASH');
      break;
    case 'REFUND':
      valid = tx.playerId !== null && all((kind, positive) =>
        positive ? kind === 'PLAYER_RESERVE' || kind === 'GAME_POOL' : kind === 'CASH');
      break;
    case 'GAME_CANCELLATION':
      valid = kinds.has('GAME_POOL') && all((kind, positive) =>
        kind === 'PLAYER_RESERVE' || kind === (positive ? 'GAME_POOL' : 'CASH'));
      break;
    case 'REVERSAL':
    case 'CORRECTION':
      valid = tx.correctionBatchId !== null && (tx.revisionId !== null || tx.sessionId === null) && !!tx.reason &&
        (tx.cashEffectType === 'NONE' || tx.cashEffectType === 'RECORD_CORRECTION' || tx.operationIntentId !== null);
      break;
  }
  financialCheck(valid, 'Invalid accounting pattern');
}
