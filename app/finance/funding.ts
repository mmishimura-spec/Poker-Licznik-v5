import canonicalize from 'canonicalize';
import type { z } from 'zod';
import type { AuditEvent, contractSchemas, TableRecord, Uuid } from '../contracts';
import { add, exact, financialCheck, unique } from './exact';
import { selectedObservation } from './observations';
import type { Movement } from './chips';
import type { validateLedger, Entry, Transaction } from './ledger';
import { calculateFunding } from './ledger';

type Event = z.infer<typeof contractSchemas.FundingEvent>;
type Closure = z.infer<typeof contractSchemas.FundingClosure>;
type Intent = TableRecord<'operationIntents'>;
type Revision = TableRecord<'gameRevisions'>;
type Source = { event: Event; session: Uuid };

function same(first: unknown, second: unknown) {
  return canonicalize(first) === canonicalize(second);
}

export function validateFunding(ledger: ReturnType<typeof validateLedger>, transactions: readonly Transaction[],
  movements: readonly Movement[], intents: readonly Intent[], revisions: readonly Revision[], audits: readonly AuditEvent[]) {
  const txs = unique(transactions, (row) => row.id);
  const chips = unique(movements, (row) => row.id);
  const intentIndex = unique(intents, (row) => row.id);
  const revisionIndex = unique(revisions, (row) => row.id);
  const sources = new Map<Uuid, Source>();
  const corrected = new Set<Uuid>();
  const movementOwners = new Map<Uuid, Uuid>();
  const bindings = new Map<Uuid, Source[]>();
  const remember = (event: Event, session: Uuid) => {
    const key = event.fundingId.toLowerCase() as Uuid;
    const saved = sources.get(key);
    if (saved) {
      financialCheck(saved.session === session && same(saved.event, event), 'Funding identity reused with different content');
      return;
    }
    const source = { event, session };
    sources.set(key, source);
    const D = exact(event.cashReceivedCents), R = exact(event.reserveUsedCents), A = exact(event.allocatedCents, 1);
    const E = exact(event.cashAddedToReserveCents), F = exact(event.cashReturnedCents);
    financialCheck(F <= D && D + R === A + E + F && (event.type !== 'REBUY' || D === 0n || R === 0n),
      'Funding amounts or source invalid');
    const intent = event.operationIntentId && intentIndex.get(event.operationIntentId);
    const physical = event.provenance.kind === 'CORRECTED' && event.provenance.physicalIntentId
      ? intentIndex.get(event.provenance.physicalIntentId) : undefined;
    if (event.provenance.kind === 'ORIGINAL') {
      const kind = event.type === 'OPENING' ? 'BUY_IN' : 'REBUY';
      // SIMPLIFY-UX UX-29: an OPENING event may also come from the whole starting deal; it is then bound to its own
      // frozen plan player (fundingId, playerId) instead of the intent's single player.
      const dealt = intent && intent.payload.kind === 'START_DEAL' && event.type === 'OPENING' && intent.operationType === 'START_DEAL' &&
        intent.playerId === null ? intent.payload.startExecutionPlan.players.find((row) =>
          row.fundingId === event.fundingId && row.playerId === event.playerId) : undefined;
      financialCheck(intent && !intent.activeSlot && (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL') &&
        intent.sessionId === session && event.confirmedAt !== null && 'sessionId' in intent.payload && intent.payload.sessionId === session &&
        (dealt || (intent.playerId === event.playerId && intent.payload.kind === kind && intent.operationType === kind &&
          intent.payload.fundingId === event.fundingId && intent.payload.playerId === event.playerId)) &&
        intent.terminalFundingEvents.some((row) => same(row, event)) &&
        event.transactionIds.every((id) => intent.committedTransactionIds.includes(id)) &&
        event.movementIds.every((id) => intent.committedMovementIds.includes(id)), 'Original funding lacks matching terminal intent');
      const terms = dealt ?? (intent.payload.kind === 'BUY_IN' || intent.payload.kind === 'REBUY' ? intent.payload : undefined);
      financialCheck(terms, 'Original funding lacks matching terminal intent');
      const input = { availableReserve: terms.reserveBeforeCents, received: event.cashReceivedCents,
        issued: event.allocatedCents, returned: event.cashReturnedCents };
      const calculated = calculateFunding('targetCents' in terms
        ? { ...input, type: 'OPENING', limit: terms.targetCents }
        : { ...input, type: 'REBUY', source: terms.source });
      financialCheck(calculated.reserve === event.reserveUsedCents && calculated.excess === event.cashAddedToReserveCents,
        'Funding differs from the accepted reserve or source');
    } else {
      const provenance = event.provenance;
      const previous = revisionIndex.get(provenance.previousRevisionId);
      financialCheck(previous?.snapshot.sessionId === session &&
        previous.snapshot.fundingEvents?.some((row) => row.fundingId === provenance.previousFundingId &&
          row.playerId === event.playerId && row.type === event.type) &&
        (event.operationIntentId === null || (intent && intent.sessionId === session && !intent.activeSlot)) &&
        (provenance.physicalIntentId === null || (physical && physical.sessionId === session && !physical.activeSlot)),
      'Corrected funding lacks an eligible predecessor');
      financialCheck(!corrected.has(provenance.previousFundingId), 'One funding predecessor cannot be split');
      corrected.add(provenance.previousFundingId);
    }
    let value = 0n;
    const issued = new Map<Uuid, bigint>();
    for (const id of event.movementIds) {
      const row = chips.get(id);
      financialCheck(row && row.playerId === event.playerId && row.sessionId === session &&
        (row.type === (event.type === 'OPENING' ? 'INITIAL_DEAL' : 'REBUY_ISSUE') ||
          row.type === 'INVENTORY_ADJUSTMENT') && row.source === 'AVAILABLE' && row.destination === 'IN_GAME' &&
        (event.provenance.kind !== 'ORIGINAL' || row.operationIntentId === event.operationIntentId) &&
        (!movementOwners.has(id) || (event.provenance.kind === 'CORRECTED' &&
          previousOwnsMovement(revisionIndex, event.provenance, id))), 'Funding movement mismatched or reused');
      if (!movementOwners.has(id)) movementOwners.set(id, event.fundingId);
      value += exact(row.quantity, 1) * exact(row.denominationCents, 5);
      add(issued, row.chipColorId, exact(row.quantity, 1));
    }
    const declared = unique(event.issuedChips, (row) => row.colorId);
    financialCheck(value === A && issued.size === declared.size && [...declared.values()].every((row) =>
      issued.get(row.colorId) === exact(row.quantity, 1)), 'Funding chip value or quantities differ');
    for (const id of event.transactionIds) {
      const tx = txs.get(id);
      financialCheck(tx?.sessionId === session && (tx.playerId === null || tx.playerId === event.playerId) &&
        (event.provenance.kind === 'ORIGINAL'
          ? tx.operationIntentId === event.operationIntentId && ['BUY_IN', 'CARRY_IN', 'REBUY', 'REFUND'].includes(tx.type)
          : tx.correctionBatchId === event.provenance.correctionBatchId &&
            (tx.cashEffectType === 'RECORD_CORRECTION' || tx.cashEffectType === 'NONE' || tx.operationIntentId !== null)),
      'Funding transaction mismatched');
      const group = bindings.get(id) ?? [];
      group.push(source);
      bindings.set(id, group);
    }
    financialCheck(event.transactionIds.length > 0, 'Funding lacks ledger transactions');
  };
  for (const intent of intents) {
    for (const event of intent.terminalFundingEvents) {
      financialCheck(intent.sessionId, 'Terminal funding lacks session');
      remember(event, intent.sessionId);
    }
  }
  for (const revision of [...revisions].sort((a, b) => a.revisionNumber - b.revisionNumber)) {
    const { snapshot } = revision;
    const current = unique(snapshot.fundingEvents ?? [], (row) => row.fundingId.toLowerCase());
    for (const event of current.values()) {
      financialCheck(event.provenance.kind !== 'CORRECTED' || !current.has(event.provenance.previousFundingId.toLowerCase()),
        'Snapshot counts both sides of a funding correction');
      if (event.provenance.kind === 'CORRECTED' && !sources.has(event.fundingId.toLowerCase() as Uuid)) {
        financialCheck(revision.revisionType === 'CORRECTION' &&
          revision.previousRevisionId === event.provenance.previousRevisionId &&
          revision.correctionBatchId === event.provenance.correctionBatchId, 'Funding correction does not belong to this revision');
      }
      remember(event, snapshot.sessionId);
    }
  }

  const closingTransactions = new Set(intents.flatMap((intent) =>
    intent.fundingClosures.flatMap((closure) => closure.transactionIds)));
  const assignedCash = validateAllocations(bindings, ledger, intents, closingTransactions, sources);

  const closed = new Map<Uuid, Closure>();
  const closedAt = new Map<Uuid, number>();
  const closedTx = new Set<Uuid>(), closedMoves = new Set<Uuid>();
  const close = (items: readonly Closure[], session: Uuid | null, intentId: Uuid | null) => {
    const intent = intentId && intentIndex.get(intentId);
    const commonReturns = intent && intent.operationType === 'GAME_CANCELLATION' && intent.payload.kind === 'GAME_CANCELLATION' &&
      items.every(({ movementIds }) => !movementIds.length) ? intent.committedMovementIds : [];
    let commonValue = 0n, closedValue = 0n;
    let commonRevision: number | undefined;
    const returnedColors = new Map<Uuid, bigint>();
    for (const id of commonReturns) {
      const row = chips.get(id);
      financialCheck(row?.type === 'CANCELLATION_RETURN' && row.sessionId === session && row.playerId === null &&
        row.transactionId === null && row.operationIntentId === intentId && row.source === 'IN_GAME' && row.destination === 'AVAILABLE' &&
        !closedMoves.has(id) && (commonRevision === undefined || commonRevision === row.businessRevision),
      'Invalid or reused session cancellation movement');
      closedMoves.add(id);
      const quantity = exact(row.quantity, 1);
      add(returnedColors, row.chipColorId, quantity);
      commonValue += quantity * exact(row.denominationCents, 5);
      commonRevision = row.businessRevision;
    }
    if (commonReturns.length && intent && intent.payload.kind === 'GAME_CANCELLATION') {
      const expected = unique(intent.payload.returnedChips.filter(({ quantity }) => quantity > 0), ({ colorId }) => colorId);
      financialCheck(expected.size === returnedColors.size && [...expected.values()].every(({ colorId, quantity }) =>
        returnedColors.get(colorId) === exact(quantity)), 'Session return quantities differ from the intent');
    }
    for (const item of items) {
      const key = item.fundingId.toLowerCase() as Uuid;
      const saved = sources.get(key);
      financialCheck(saved && saved.session === session && !closed.has(key) && !corrected.has(saved.event.fundingId), 'Unknown or duplicate funding closure');
      const { event } = saved;
      const refund = exact(item.refundedCashCents);
      financialCheck((item.action === 'KEEP' ? refund === 0n : refund <= exact(event.cashReceivedCents) - exact(event.cashReturnedCents)) &&
        (!refund || intentId), 'Closure refunds previously returned or unverified cash');
      const totals = new Map<string, bigint>();
      const sourceRevision = event.transactionIds.reduce((latest, id) => Math.max(latest, txs.get(id)!.businessRevision), 0);
      let commit: number | undefined;
      for (const id of item.transactionIds) {
        const tx = txs.get(id);
        financialCheck(tx && tx.sessionId === session && tx.operationIntentId === intentId &&
          (tx.playerId === null || tx.playerId === event.playerId) && !closedTx.has(id) && tx.businessRevision > sourceRevision &&
          (tx.type === 'GAME_CANCELLATION' || tx.type === 'RESERVE_TRANSFER' || tx.type === 'REFUND') &&
          (commit === undefined || commit === tx.businessRevision), 'Closure transaction mismatched or reused');
        commit = tx.businessRevision;
        for (const row of ledger.groups.get(id) ?? []) {
          const account = ledger.accounts.get(row.accountId)!;
          financialCheck(account.type !== 'PLAYER_RESERVE' || account.ownerId === event.playerId, 'Closure reserve owner differs');
          add(totals, account.type, BigInt(row.signedAmountCents));
        }
        closedTx.add(id);
      }
      financialCheck((totals.get('CASH') ?? 0n) === -refund &&
        (totals.get('GAME_POOL') ?? 0n) === exact(event.allocatedCents) &&
        item.transactionIds.reduce((sum, id) => sum + (assignedCash.get(event.fundingId + ':' + id) ?? 0n), 0n) === refund,
      'Closure lacks proof of cash refund or allocated balance');
      let returnedValue = 0n;
      for (const id of item.movementIds) {
        const row = chips.get(id);
        financialCheck(row && row.sessionId === session && row.playerId === event.playerId &&
          row.operationIntentId === intentId && row.source === 'IN_GAME' && row.destination === 'AVAILABLE' &&
          !closedMoves.has(id) && row.businessRevision === commit, 'Invalid or reused closure movement');
        returnedValue += exact(row.quantity, 1) * exact(row.denominationCents, 5);
        closedMoves.add(id);
      }
      if (commonReturns.length) financialCheck(commonRevision === commit,
        'Session return must commit with its funding closures');
      closedValue += exact(event.allocatedCents);
      financialCheck(commonReturns.length || (intentId === null && item.movementIds.length === 0) || returnedValue === exact(event.allocatedCents),
        'Closure lacks corresponding chip return');
      closed.set(key, item);
      closedAt.set(key, commit!);
    }
    financialCheck(!commonReturns.length || commonValue === closedValue, 'Session return differs from the total closed funding');
  };
  for (const intent of intents) {
    if (intent.fundingClosures.length) {
      financialCheck(!intent.activeSlot && intent.fundingClosures.every((item) =>
        item.transactionIds.every((id) => intent.committedTransactionIds.includes(id)) &&
        item.movementIds.every((id) => intent.committedMovementIds.includes(id))), 'Intent closure effects do not match');
      close(intent.fundingClosures, intent.sessionId, intent.id);
    }
  }
  const closures = audits.filter((event) => 'fundingClosures' in event.payload);
  for (const event of closures) {
    const payload = event.payload;
    if (!('fundingClosures' in payload)) continue;
    if (event.operationIntentId) {
      const intent = intentIndex.get(event.operationIntentId);
      financialCheck(intent?.sessionId === event.sessionId && !event.receipt && same(payload.fundingClosures, intent.fundingClosures) &&
        (payload.action !== 'SESSION_CANCELLED' || (same(payload.movementIds, intent.committedMovementIds) &&
          same(payload.transactionIds, intent.committedTransactionIds))),
        'Closure audit differs from intent');
    } else if (payload.fundingClosures.length) {
      financialCheck(event.receipt?.kind === 'STANDARD' && event.receipt.outcome.kind === 'COMMITTED' &&
        event.receipt.intentId === null && event.receipt.phase === (payload.action === 'SESSION_CANCELLED' ? 'FINAL' : 'NON_PHYSICAL'),
        'Nonphysical closure lacks committed receipt');
      close(payload.fundingClosures, event.sessionId, null);
    }
  }
  for (const event of closures) {
    const payload = event.payload;
    if (!('fundingClosures' in payload)) continue;
    const playerId = payload.action === 'SESSION_PLAYER_REMOVED' ? payload.playerId : null;
    const expected = [...sources].filter(([key, { event: source, session }]) =>
      session === event.sessionId && source.provenance.kind === 'ORIGINAL' &&
      (playerId === null || source.playerId === playerId) &&
      source.transactionIds.every((id) => txs.get(id)!.businessRevision < event.businessRevision) &&
      (closedAt.get(key) ?? Infinity) >= event.businessRevision);
    const listed = new Set(payload.fundingClosures.map((item) => item.fundingId.toLowerCase()));
    financialCheck(listed.size === expected.length && expected.every(([key]) =>
      listed.has(key) && closedAt.get(key) === event.businessRevision), 'Closure audit does not cover exactly the effective sources');
    const txIds = payload.action === 'SESSION_PLAYER_REMOVED' ? payload.ledger.transactionIds : payload.transactionIds;
    const moveIds = payload.action === 'SESSION_PLAYER_REMOVED' ? payload.chips.movementIds : payload.movementIds;
    for (const item of payload.fundingClosures) {
      financialCheck(item.transactionIds.every((id) => txIds.includes(id)) &&
        item.movementIds.every((id) => moveIds.includes(id)), 'Closure effect absent from audit');
    }
  }
  return { sources, closed, corrected };
}

function previousOwnsMovement(revisions: Map<Uuid, Revision>,
  provenance: Extract<Event['provenance'], { kind: 'CORRECTED' }>, movementId: Uuid) {
  return revisions.get(provenance.previousRevisionId)?.snapshot.fundingEvents?.some((event) =>
    event.fundingId === provenance.previousFundingId && event.movementIds.includes(movementId)) ?? false;
}

function validateAllocations(bindings: Map<Uuid, Source[]>, ledger: ReturnType<typeof validateLedger>,
  intents: readonly Intent[], closingTransactions: ReadonlySet<Uuid>, sources: ReadonlyMap<Uuid, Source>) {
  const closingCash = new Map<string, bigint>();
  const totals = new Map<string, bigint>();
  const byEntry = new Map<Uuid, Entry>();
  for (const lines of ledger.groups.values()) for (const line of lines) byEntry.set(line.id, line);
  const allocated = new Map<Uuid, bigint>();
  const perTx = new Map<string, bigint>();
  const keyOf = (source: Source, entry: Entry) => source.event.fundingId + ':' +
    ledger.accounts.get(entry.accountId)!.type + ':' + (entry.signedAmountCents > 0 ? '+' : '-');
  const post = (source: Source, row: Entry, amount: bigint) => {
    add(allocated, row.id, amount);
    add(totals, keyOf(source, row), amount);
    add(perTx, source.event.fundingId + ':' + row.transactionId, row.signedAmountCents > 0 ? amount : -amount);
  };
  const usedPairs = new Set<string>();
  const facts = new Map<string, { amount: bigint; expected: bigint; intent: Uuid; funding: Uuid }>();
  for (const intent of intents) for (const split of intent.resolutionEvidence?.cashSourceAllocations ?? []) {
    if (!split.fundingId) continue;
    const row = byEntry.get(split.cashEntryId);
    financialCheck(row, 'Cash source allocation references no entry');
    const members = bindings.get(row.transactionId) ?? [];
    const source = members.find(({ event }) => event.fundingId === split.fundingId);
    const closing = closingTransactions.has(row.transactionId) && intent.fundingClosures.some((closure) =>
      closure.fundingId === split.fundingId && closure.action === 'REFUND' && closure.transactionIds.includes(row.transactionId));
    const owner = source?.event.playerId ?? sources.get(split.fundingId.toLowerCase() as Uuid)?.event.playerId;
    const session = source?.session ?? intent.sessionId;
    const sign = row.signedAmountCents > 0;
    const selection = selectedObservation(intent, split.fact.observationId);
    const fact = selection?.observation.cashMovements?.find((item) =>
      item.observationMovementId === split.fact.observationMovementId);
    const factKey = split.fact.observationId.toLowerCase() + ':' + split.fact.observationMovementId.toLowerCase();
    const pair = factKey + ':' + row.id;
    const matching = intent.resolutionEvidence?.cashAssignments.filter((assignment) => assignment.kind === 'LEDGER' &&
      assignment.entryId === row.id && same(assignment.fact, split.fact) && assignment.amountCents === split.amountCents);
    const prior = facts.get(factKey);
    financialCheck((source || (closing && !sign)) && ledger.accounts.get(row.accountId)?.type === 'CASH' && !intent.activeSlot &&
      intent.committedTransactionIds.includes(row.transactionId) && split.playerId !== null && split.playerId === owner &&
      fact && fact.playerId === split.playerId && fact.direction === (sign ? 'CASH_IN' : 'CASH_OUT') &&
      (fact.kind !== 'PLANNED' || (fact.fundingId === split.fundingId && selection?.plan.cashMovements.some((planned) =>
        planned.movementPlanId === fact.movementPlanId && planned.playerId === fact.playerId &&
        planned.fundingId === fact.fundingId && planned.direction === fact.direction && planned.amountCents >= fact.amountCents))) &&
      matching?.length === 1 && !usedPairs.has(pair) &&
      (!prior || (prior.intent === intent.id && prior.funding === split.fundingId)), 'Invalid or reused cash source allocation');
    usedPairs.add(pair);
    const amount = exact(split.amountCents, 1);
    facts.set(factKey, { amount: (prior?.amount ?? 0n) + amount, expected: exact(fact.amountCents, 1),
      intent: intent.id, funding: split.fundingId });
    let paired = 0n;
    for (const counterpart of split.counterparts) {
      const other = byEntry.get(counterpart.entryId);
      const account = other && ledger.accounts.get(other.accountId);
      financialCheck(other && account && other.transactionId === row.transactionId && (other.signedAmountCents > 0) !== sign &&
        (account.type === 'PLAYER_RESERVE' && account.ownerId === owner ||
         account.type === 'GAME_POOL' && account.ownerId === session), 'Cash counterpart misassigned');
      const cents = exact(counterpart.amountCents, 1);
      if (source) post(source, other, cents);
      paired += cents;
    }
    financialCheck(paired === amount, 'Cash allocation incomplete');
    if (source) post(source, row, amount);
    else add(closingCash, split.fundingId + ':' + row.transactionId, amount);
  }

  financialCheck([...facts.values()].every(({ amount, expected }) => amount === expected), 'Observed cash quantity is not fully assigned');
  const residuals = new Map<string, { row: Entry; amount: bigint; candidates: Source[] }[]>();
  const allSources = new Map<Uuid, Source>();
  for (const [id, members] of bindings) {
    for (const source of members) allSources.set(source.event.fundingId, source);
    for (const row of ledger.groups.get(id) ?? []) {
      const account = ledger.accounts.get(row.accountId)!;
      const magnitude = BigInt(Math.abs(row.signedAmountCents));
      const amount = magnitude - (allocated.get(row.id) ?? 0n);
      financialCheck(amount >= 0n, 'Cash source over-allocated');
      if (!amount) continue;
      const candidates = members.filter(({ event, session }) =>
        account.type === 'CASH' || (account.type === 'PLAYER_RESERVE' && account.ownerId === event.playerId) ||
        (account.type === 'GAME_POOL' && account.ownerId === session));
      if (members.length === 1 && candidates.length === 1) post(candidates[0]!, row, amount);
      else {
        financialCheck(candidates.length > 0 && (account.type === 'PLAYER_RESERVE' && row.signedAmountCents > 0 ||
          account.type === 'GAME_POOL' && row.signedAmountCents < 0), 'Shared funding requires explicit cash and counterpart allocation');
        const bucket = account.type + ':' + account.ownerId;
        const rows = residuals.get(bucket) ?? [];
        rows.push({ row, amount, candidates });
        residuals.set(bucket, rows);
      }
    }
  }
  for (const rows of residuals.values()) {
    // Residual carry is matched against the remaining per-source demand.
    const demand = new Map<Source, bigint>();
    for (const { row, candidates } of rows) for (const source of candidates) {
      const expected = exact(source.event.reserveUsedCents);
      const account = ledger.accounts.get(row.accountId)!;
      const cashPaired = account.type === 'GAME_POOL'
        ? exact(source.event.allocatedCents) - expected : exact(source.event.cashReturnedCents);
      const remaining = expected + cashPaired - (totals.get(keyOf(source, row)) ?? 0n);
      financialCheck(remaining >= 0n, 'Invalid residual funding carry');
      demand.set(source, remaining);
    }
    uniquelyAllocate(rows, demand, post);
  }
  for (const { event } of allSources.values()) {
    const get = (kind: string, sign: string) => totals.get(event.fundingId + ':' + kind + ':' + sign) ?? 0n;
    financialCheck(get('CASH', '+') === exact(event.cashReceivedCents) && get('CASH', '-') === exact(event.cashReturnedCents) &&
      get('GAME_POOL', '-') - get('GAME_POOL', '+') === exact(event.allocatedCents) &&
      get('PLAYER_RESERVE', '+') - get('PLAYER_RESERVE', '-') === exact(event.reserveUsedCents) - exact(event.cashAddedToReserveCents),
    'Funding does not match gross cash, player reserve or pool');
  }
  financialCheck([...perTx.values()].every((amount) => amount === 0n), 'Funding not balanced per transaction');
  return closingCash;
}

function uniquelyAllocate(rows: { row: Entry; amount: bigint; candidates: Source[] }[], demand: Map<Source, bigint>,
  post: (source: Source, row: Entry, amount: bigint) => void) {
  const total = rows.reduce((sum, row) => sum + row.amount, 0n);
  financialCheck(total === [...demand.values()].reduce((sum, amount) => sum + amount, 0n), 'Funding carry total differs');
  const sources = [...demand.keys()];
  const graph = Array.from({ length: 2 + sources.length + rows.length }, () => new Map<number, bigint>());
  const start = 0, end = graph.length - 1;
  const setEdge = (from: number, to: number, capacity: bigint) => {
    graph[from]!.set(to, capacity);
    graph[to]!.set(from, 0n);
  };
  const links: { from: number; to: number; source: Source; row: Entry }[] = [];
  sources.forEach((source, i) => setEdge(start, i + 1, demand.get(source)!));
  rows.forEach(({ row, candidates, amount }, i) => {
    const to = 1 + sources.length + i;
    setEdge(to, end, amount);
    for (const source of candidates) {
      const from = sources.indexOf(source) + 1;
      setEdge(from, to, amount);
      links.push({ from, to, source, row });
    }
  });
  const path = (from: number, to: number, skipDirect = false) => {
    const previous = new Map<number, number>();
    const queue = [from];
    for (let i = 0; i < queue.length && !previous.has(to); i++) {
      const current = queue[i]!;
      for (const [next, capacity] of graph[current]!) {
        if (capacity <= 0n || next === from || previous.has(next) ||
          (skipDirect && (next === start || next === end || (current === from && next === to)))) continue;
        previous.set(next, current);
        queue.push(next);
      }
    }
    const route: [number, number][] = [];
    if (!previous.has(to)) return route;
    for (let next = to; next !== from;) {
      const current = previous.get(next)!;
      route.push([current, next]);
      next = current;
    }
    return route;
  };
  for (let route = path(start, end); route.length; route = path(start, end)) {
    const amount = route.reduce((min, [from, to]) => graph[from]!.get(to)! < min ? graph[from]!.get(to)! : min, total);
    for (const [from, to] of route) {
      add(graph[from]!, to, -amount);
      add(graph[to]!, from, amount);
    }
  }
  financialCheck([...graph[start]!.values()].every((amount) => amount === 0n), 'Funding carry cannot be assigned');
  for (const { from, to, source, row } of links) {
    const used = graph[to]!.get(from)!;
    if (!used) continue;
    financialCheck(path(from, to, true).length === 0, 'Funding carry attribution is ambiguous');
    post(source, row, used);
  }
}
