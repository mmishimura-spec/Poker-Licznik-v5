import { commandSchemas, recordSchemas } from '../contracts';
import type { TableRecord } from '../contracts';
import { projectChips, validateChipSets } from '../finance/chips';
import { add, exact, persisted, unique } from '../finance/exact';
import { validateFunding } from '../finance/funding';
import { fund, reverse, settle, validateLedger, withdraw } from '../finance/ledger';
import { nextRevision, same } from '../storage/internal/state';
import type { InternalRules, Mutation } from '../storage/internal/writer';
import { snapshotHash } from './bootstrap';
import { gameRule, hashDomain, nameKey, standard, uuid, verify } from './context';
import type { GameContext } from './context';
import { draftMarker, revisionRef } from './sessions';
import { freshCash } from './controls';
import { cashMove, prepare, transaction } from './physical';
import type { Intent } from './physical';

type Revision = TableRecord<'gameRevisions'>;

function eligible(context: GameContext, gameId: Revision['gameId'], revisionId: Revision['id']) {
  const game = context.data.games.find((row) => row.id === gameId);
  const base = context.data.gameRevisions.find((row) => row.id === revisionId);
  verify(game?.status === 'COMPLETED' && game.origin === 'OPERATIONAL' && base?.snapshot.origin === 'OPERATIONAL' &&
    game.currentRevisionId === base.id && game.revisionNumber === base.revisionNumber && base.gameId === game.id,
  'Not the current operational revision');
  verify(!context.data.games.some((row) => row.origin === 'OPERATIONAL' && row.id !== game.id && row.gameNumber >= game.gameNumber),
    'Later game prevents correction');
  const latest = context.data.auditEvents.reduce((max, row) => {
    const event = row.payload;
    return (event.action === 'SESSION_SETTLED' && event.revision.revisionId === base.id ||
      event.action === 'CORRECTION_COMMITTED' && event.newRevision.revisionId === base.id) ? Math.max(max, row.businessRevision) : max;
  }, -1);
  verify(!context.data.auditEvents.some(({ payload, businessRevision }) => payload.action === 'SESSION_STARTED' &&
    businessRevision > latest && payload.session.sessionId !== game.sessionId), 'A later started game prevents correction');
  const members = new Set(base.snapshot.participants.map((row) => row.playerId));
  const ledger = context.ledger();
  verify(latest >= 0 && !context.data.ledgerTransactions.some((row) => row.businessRevision > latest &&
    (row.sessionId === game.sessionId || ledger.groups.get(row.id)?.some(({ accountId }) => {
      const account = ledger.accounts.get(accountId);
      return account?.type === 'PLAYER_RESERVE' && members.has(account.ownerId);
    }))), 'Later dependent ledger effect prevents correction');
  return { game, base, snapshot: base.snapshot, ledger };
}

function refundableExcess(snapshot: Extract<Revision['snapshot'], { origin: 'OPERATIONAL' }>,
  proposal: ReturnType<typeof commandSchemas.CORRECTION.parse>['proposal']) {
  const changed = proposal.funding.filter(({ action }) => action !== 'KEEP');
  const choices = unique(proposal.funding, ({ previousFundingId }) => previousFundingId);
  verify(proposal.participants.length === 0 && changed.length === 1 && proposal.gameDate === null &&
    [...choices.keys()].every((id) => snapshot.fundingEvents.some(({ fundingId }) => fundingId === id)),
  'Physical surplus refund must preserve all other fields');
  const change = changed[0]!;
  verify(change.action === 'REPLACE', 'Physical correction needs an existing funding predecessor');
  const original = snapshot.fundingEvents.find((row) => row.fundingId === change.previousFundingId);
  const values = change.values;
  verify(original?.operationIntentId && values.playerId === original.playerId &&
    values.type === original.type && values.allocatedCents === original.allocatedCents &&
    values.cashReceivedCents === original.cashReceivedCents && values.reserveUsedCents === original.reserveUsedCents &&
    values.cashReturnedCents !== null && values.cashReturnedCents > original.cashReturnedCents &&
    values.cashAddedToReserveCents !== null &&
    exact(values.cashReturnedCents) - exact(original.cashReturnedCents) + exact(values.cashAddedToReserveCents) ===
      exact(original.cashAddedToReserveCents) && same(values.issuedChips, original.issuedChips) && values.evidence.length === 0,
  'Physical refund lacks an exact predecessor and retained surplus');
  return { original, refund: persisted(exact(values.cashReturnedCents) - exact(original.cashReturnedCents)) };
}

function originalFundingPlan(context: GameContext, original: Intent['terminalFundingEvents'][number]) {
  const operation = context.data.operationIntents.find(({ id }) => id === original.operationIntentId);
  const source = operation?.payload;
  verify(source?.kind === 'BUY_IN' || source?.kind === 'REBUY', 'Missing original funding plan');
  return source;
}

export async function finishPhysicalCorrection(context: GameContext, intent: Intent, terminal: Intent,
  ledger: Extract<Parameters<GameContext['audit']>[0], { action: 'CORRECTION_COMMITTED' }>['ledger']) {
  const payload = intent.payload;
  verify(payload.kind === 'CORRECTION', 'Incorrect physical correction intent');
  const { base, game, snapshot } = eligible(context, payload.gameId, payload.baseRevisionId);
  const draft = context.draft;
  verify(draft?.state === 'CORRECTION' && draft.baseGameRevisionId === base.id && draft.payload.correctionMode === payload.mode &&
    draft.payload.baseSnapshotHash === base.snapshotHash && payload.baseSnapshotHash === base.snapshotHash,
    'Physical correction draft or base was changed');
  const { original, refund: plannedRefund } = refundableExcess(snapshot, payload.proposal);
  const refund = terminal.resolutionEvidence?.cashOutCents;
  verify(refund && refund <= plannedRefund && terminal.resolutionEvidence?.cashInCents === 0 &&
    (terminal.status === 'RESOLVED_PARTIAL' ? refund < plannedRefund : refund === plannedRefund),
  'No attributed actual refund to correct');
  const excess = persisted(exact(original.cashAddedToReserveCents) - exact(refund));
  const fundingId = payload.planData.fundingIds[0];
  const replace = payload.planData.transactions.filter((row) => row.type !== 'REVERSAL');
  verify(fundingId && replace.length === (original.cashReturnedCents ? 3 : 2) && replace.every(({ transactionId }) => terminal.committedTransactionIds.includes(transactionId)), 'Physical refund is not fully proven');
  const updated: Intent['terminalFundingEvents'][number] = {
    ...original, fundingId, cashReturnedCents: persisted(exact(original.cashReturnedCents) + exact(refund)),
    cashAddedToReserveCents: excess,
    transactionIds: replace.map((row) => row.transactionId), provenance: { kind: 'CORRECTED', previousRevisionId: base.id,
      previousFundingId: original.fundingId, correctionBatchId: payload.correctionBatchId, physicalIntentId: terminal.id, evidence: [] },
  };
  const fundingEvents = snapshot.fundingEvents.map((row) => row.fundingId === original.fundingId ? updated : row);
  const next = { ...snapshot, fundingEvents, ledgerTransactionIds: [...snapshot.ledgerTransactionIds, ...ledger.transactionIds] };
  const revision: Revision = { ...base, id: payload.revisionId, revisionNumber: nextRevision(base.revisionNumber),
    previousRevisionId: base.id, snapshot: next, snapshotHash: await snapshotHash(next), revisionType: 'CORRECTION',
    correctionBatchId: payload.correctionBatchId, reason: payload.reason, createdAt: context.stamp };
  const mutations: Mutation[] = [{ table: 'gameRevisions', mode: 'add', record: revision },
    { table: 'games', mode: 'replace', record: { ...game, currentRevisionId: revision.id, revisionNumber: revision.revisionNumber } },
    { table: 'gameDrafts', mode: 'delete', key: game.id }];
  const audit = context.audit({ action: 'CORRECTION_COMMITTED', gameId: game.id, previousRevision: revisionRef(base),
    newRevision: revisionRef(revision), mode: payload.mode, correctionBatchId: payload.correctionBatchId, reason: payload.reason,
    ledger, chips: { movementIds: [], quantityChanges: [] } }, { id: uuid(), session: game.sessionId, intent: intent.id });
  return { revision, mutations, audit };
}

export const revisionRules: InternalRules = {
  CHIP_SET_VERSION_CREATE: gameRule('B', standard('CHIP_SET_VERSION_CREATED'), async (context) => {
    const command = commandSchemas.CHIP_SET_VERSION_CREATE.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    const previous = context.activeSet();
    verify(previous.id === command.previousVersionId, 'Previous chip version changed');
    unique(command.colors.filter((row) => row.status === 'ACTIVE'), ({ displayName }) => nameKey(displayName));
    const set = { ...previous, id: uuid(), previousVersionId: previous.id, version: nextRevision(previous.version),
      colors: command.colors, changeReason: command.reason, createdAt: context.stamp,
      configurationHash: await hashDomain('CHIP_SET', { chipSetId: previous.chipSetId, colors: command.colors }) };
    validateChipSets([...context.data.chipSets, set]);
    projectChips([...context.data.chipSets, set], context.data.chipMovements, context.data.operationIntents);
    const setting = context.setting('chips.activeChipSetVersionId');
    verify(setting?.key === 'chips.activeChipSetVersionId', 'No active setting');
    return { mutations: [{ table: 'chipSets', mode: 'add', record: set }, { table: 'settings', mode: 'replace',
      record: { ...setting, value: set.id, revision: nextRevision(setting.revision), lastWrite: null, updatedAt: context.stamp } }],
    rootPatch: { safetyGates: { ...context.root.safetyGates, chipInventoryRequired: true } },
    audit: context.audit({ action: 'CHIP_SET_VERSION_CREATED', versionId: set.id, chipSetId: set.chipSetId,
      previousVersionId: previous.id, configurationHash: set.configurationHash, reason: command.reason }, { session: null }) };
  }),
  CORRECTION_START: gameRule('B', standard('CORRECTION_STARTED'), async (context) => {
    context.requireStatus('READY', 'COMPLETED');
    const command = commandSchemas.CORRECTION_START.parse(context.request.payload);
    const { game, base } = eligible(context, command.gameId, command.baseRevisionId);
    verify(base.snapshotHash === await snapshotHash(base.snapshot), 'Invalid base snapshot hash');
    const draftId = uuid();
    return { mutations: [{ table: 'gameDrafts', mode: 'add', record: {
      gameId: game.id, draftId, draftRevision: 1, baseBusinessRevision: nextRevision(context.root.businessRevision),
      payloadSchemaVersion: 1, baseGameRevisionId: base.id, lastWrite: null, state: 'CORRECTION', updatedAt: context.stamp,
      payload: { kind: 'CORRECTION', payloadSchemaVersion: 1, baseGameRevisionId: base.id, baseSnapshotHash: base.snapshotHash,
        correctionMode: command.mode, reason: command.reason, proposal: { gameDate: null, participants: [], funding: [] } },
    } }], rootPatch: { activeGameId: game.id, activeDraftId: draftId },
    audit: context.audit({ action: 'CORRECTION_STARTED', gameId: game.id, draftId, baseRevision: revisionRef(base),
      reason: command.reason, mode: command.mode }, { session: game.sessionId }) };
  }),
  DRAFT_SAVE_CORRECTION: gameRule('R', draftMarker, (context) => {
    const command = commandSchemas.DRAFT_SAVE_CORRECTION.parse(context.request.payload);
    const draft = context.activeDraft('CORRECTION');
    verify(draft.gameId === command.gameId && draft.baseGameRevisionId === command.draft.baseGameRevisionId &&
      draft.payload.baseSnapshotHash === command.draft.baseSnapshotHash &&
      draft.payload.correctionMode === command.draft.correctionMode, 'Wrong revision binding or mode');
    if (same(draft.payload, command.draft)) return;
    return { mutations: [{ table: 'gameDrafts', mode: 'replace', record: { ...draft, payload: command.draft,
      draftRevision: nextRevision(draft.draftRevision), updatedAt: context.stamp } }] };
  }),
  CORRECTION_CANCEL: gameRule('B', standard('CORRECTION_CANCELLED'), (context) => {
    const command = commandSchemas.CORRECTION_CANCEL.parse(context.request.payload);
    const draft = context.activeDraft('CORRECTION');
    verify(draft.gameId === command.gameId, 'Wrong correction game');
    return { mutations: [{ table: 'gameDrafts', mode: 'delete', key: draft.gameId }], rootPatch: { activeDraftId: null },
      audit: context.audit({ action: 'CORRECTION_CANCELLED', gameId: draft.gameId, draftId: draft.draftId, reason: command.reason }) };
  }),
  CORRECTION: gameRule('B', standard('CORRECTION_COMMITTED'), async (context) => {
    const command = commandSchemas.CORRECTION.parse(context.request.payload);
    const draft = context.activeDraft('CORRECTION');
    const { game, base, snapshot, ledger } = eligible(context, command.gameId, command.baseRevisionId);
    verify(draft.gameId === game.id && draft.payload.correctionMode === command.mode &&
      draft.payload.baseGameRevisionId === base.id && draft.payload.baseSnapshotHash === base.snapshotHash &&
      base.snapshotHash === await snapshotHash(base.snapshot) && same(draft.payload.proposal, command.proposal), 'Stale or changed correction proposal');
    if (command.mode === 'PHYSICAL_CORRECTION') {
      freshCash(context, game.sessionId);
      const { original, refund } = refundableExcess(snapshot, command.proposal);
      context.funding();
      const reserve = context.account('PLAYER_RESERVE', original.playerId), cash = context.account('CASH', null);
      const pool = context.data.accounts.find((row) => row.type === 'GAME_POOL' && row.ownerId === game.sessionId);
      verify(pool && ledger.balances.get(reserve)! >= refund, 'Missing pool or insufficient reserve for correction refund');
      const id = uuid(), revisionId = uuid(), correctionBatchId = uuid(), fundingId = uuid();
      const metadata = { sessionId: game.sessionId, playerId: original.playerId, revisionId, correctionBatchId, reason: command.reason };
      const reversals = original.transactionIds.map((previousId) => {
        const previous = context.data.ledgerTransactions.find((row) => row.id === previousId);
        const postings = ledger.groups.get(previousId);
        verify(previous?.playerId === original.playerId && previous.sessionId === game.sessionId && postings && !ledger.reversed.has(previousId),
          'Original funding ledger is missing or already reversed');
        return transaction(context, 'REVERSAL', reverse(postings), { ...metadata, reversalOf: previousId, cashEffectType: 'RECORD_CORRECTION' });
      });
      const source = originalFundingPlan(context, original);
      const input = { availableReserve: source.reserveBeforeCents, issued: original.allocatedCents,
        received: original.cashReceivedCents, returned: original.cashReturnedCents };
      const previous = fund(cash, reserve, pool.id, source.kind === 'BUY_IN' ? { ...input, type: 'OPENING', limit: source.targetCents } :
        { ...input, type: 'REBUY', source: source.source });
      verify(previous.result.reserve === original.reserveUsedCents && previous.result.excess === original.cashAddedToReserveCents,
        'Predecessor does not match the retained funding plan');
      const replacement = [transaction(context, 'CORRECTION', previous.issue, { ...metadata, cashEffectType: 'RECORD_CORRECTION' })];
      if (previous.refund.length) replacement.push(transaction(context, 'CORRECTION', previous.refund,
        { ...metadata, cashEffectType: 'RECORD_CORRECTION' }));
      const repayment = transaction(context, 'REFUND', withdraw(cash, reserve, refund), { ...metadata, cashEffectType: 'CASH_OUT' });
      return prepare(context, { kind: 'CORRECTION', mode: command.mode, baseRevisionId: base.id, baseSnapshotHash: base.snapshotHash,
        gameId: game.id, sessionId: game.sessionId, revisionId, correctionBatchId, reason: command.reason, proposal: command.proposal },
      { id, sessionId: game.sessionId, playerId: original.playerId, amountCents: refund, transactions: [...reversals, ...replacement, repayment],
        fundingIds: [fundingId], cash: [cashMove(refund, 'CASH_OUT', original.playerId, fundingId)] });
    }
    const fundingChanges = unique(command.proposal.funding, (row) => row.previousFundingId);
    verify([...fundingChanges.values()].every((row) => snapshot.fundingEvents.some(({ fundingId }) =>
      fundingId === row.previousFundingId)), 'Correction refers to unknown effective funding');
    const proposal = unique(command.proposal.participants, (row) => row.playerId);
    const before = new Map<string, bigint>(), after = new Map<string, bigint>();
    const participants = snapshot.participants.map((row) => {
      const edited = proposal.get(row.playerId);
      proposal.delete(row.playerId);
      verify(!edited || (edited.finalChips !== null && command.mode === 'RECORD_CORRECTION'),
        'Mode does not support changed results');
      for (const chip of row.finalChips) add(before, chip.colorId, exact(chip.quantity));
      const counts = edited?.finalChips ?? row.finalChips;
      const used = unique(counts, (chip) => chip.colorId);
      const colors = snapshot.chipSet.colors.filter((color) => color.status === 'ACTIVE');
      verify(used.size === colors.length && colors.every((color) => used.get(color.colorId)?.quantity != null), 'Incomplete corrected count');
      const finalChips = colors.map((color) => ({ colorId: color.colorId, quantity: used.get(color.colorId)!.quantity! }));
      const finalValueCents = persisted(finalChips.reduce((sum, chip, i) => {
        add(after, chip.colorId, exact(chip.quantity));
        return sum + exact(chip.quantity) * exact(colors[i]!.denominationCents);
      }, 0n));
      return { ...row, finalChips, finalValueCents,
        netResultCents: persisted(exact(finalValueCents) - exact(row.totalContributionCents), Number.MIN_SAFE_INTEGER) };
    });
    verify(proposal.size === 0 && before.size === after.size && [...before].every(([color, quantity]) => after.get(color) === quantity),
      'Correction differs from historical settlement by color');
    const gameDate = command.proposal.gameDate ?? game.gameDate;
    verify(gameDate <= context.stamp.slice(0, 10), 'Future game date');
    const batch = uuid(), revisionId = uuid();
    const txs: TableRecord<'ledgerTransactions'>[] = [], entries: TableRecord<'ledgerEntries'>[] = [];
    const post = (type: 'REVERSAL' | 'CORRECTION', postings: ReturnType<typeof settle>,
      playerId: Revision['snapshot']['participants'][number]['playerId'] | null, reversalOf: Revision['id'] | null,
      cashEffectType: 'NONE' | 'RECORD_CORRECTION') => {
      const id = uuid();
      txs.push({ id, type, idempotencyKey: id, sessionId: game.sessionId, playerId, revisionId,
        operationIntentId: null, payloadHash: context.request.commandHash, businessRevision: nextRevision(context.root.businessRevision),
        sequenceInCommit: txs.length, createdAt: context.stamp, effectiveAt: context.stamp, reason: command.reason,
        correctionBatchId: batch, reversalOf, ...(reversalOf && { reversalKey: reversalOf }), cashEffectType });
      postings.forEach((row, lineNumber) => entries.push({ ...row, lineNumber, id: uuid(), transactionId: id }));
      return id;
    };
    const pool = context.data.accounts.find((row) => row.type === 'GAME_POOL' && row.ownerId === game.sessionId);
    verify(pool, 'Missing settled pool');
    const replacements = [...fundingChanges.values()].filter((row) => row.action !== 'KEEP');
    if (replacements.length) verify(command.mode === 'RECORD_CORRECTION' && fundingChanges.size === snapshot.fundingEvents.length,
      'Account for every base funding source in a record correction');
    const priorStock = replacements.length ? context.chips() : undefined;
    const chipWrites: TableRecord<'chipMovements'>[] = [];
    const affectedColors = new Map<string, bigint>();
    const movementIds = new Set<string>();
    const affectedPlayers = new Set<Revision['snapshot']['participants'][number]['playerId']>();
    const reversedTransactions = new Set(ledger.reversed);
    const reversePosting = (id: Revision['id'], playerId: Revision['snapshot']['participants'][number]['playerId'] | null,
      cashEffectType: 'NONE' | 'RECORD_CORRECTION') => {
      const previous = ledger.groups.get(id);
      verify(previous && !reversedTransactions.has(id), 'Correction predecessor is absent or already reversed');
      reversedTransactions.add(id);
      post('REVERSAL', reverse(previous), playerId, id, cashEffectType);
    };
    const resettle = replacements.length || participants.some((row, i) => row.finalValueCents !== snapshot.participants[i]!.finalValueCents);
    if (resettle) {
      const previous = context.data.ledgerTransactions.filter((tx) => tx.sessionId === game.sessionId &&
        snapshot.ledgerTransactionIds.includes(tx.id) && !ledger.reversed.has(tx.id) &&
        ['GAME_SETTLEMENT', 'CORRECTION'].includes(tx.type) && ledger.groups.get(tx.id)?.some((row) =>
          row.accountId === pool.id && row.signedAmountCents > 0));
      verify(previous.length === 1, 'No unique predecessor settlement');
      const original = previous[0]!;
      reversePosting(original.id, null, 'NONE');
    }
    const fundingEvents = snapshot.fundingEvents.map((original): typeof original => {
      const change = fundingChanges.get(original.fundingId);
      if (!change || change.action === 'KEEP') return original;
      verify(change.action === 'REPLACE', 'Removing a funded event requires separate proof of its reversal');
      const values = change.values;
      const { cashReceivedCents, cashReturnedCents, cashAddedToReserveCents } = values;
      const { allocatedCents, reserveUsedCents, issuedChips } = values;
      verify(cashReceivedCents !== null && cashReturnedCents !== null && cashAddedToReserveCents !== null &&
        allocatedCents && reserveUsedCents !== null && issuedChips && values.playerId === original.playerId &&
        values.type === original.type && exact(cashReceivedCents) - exact(cashReturnedCents) ===
          exact(original.cashReceivedCents) - exact(original.cashReturnedCents), 'CASH net changes require reconciliation');
      const counts = issuedChips.map(({ colorId, quantity }) => {
        verify(quantity && snapshot.chipSet.colors.some((row) => row.colorId === colorId && row.status === 'ACTIVE'),
          'Corrected issue requires positive counts in the historical chip set');
        return { colorId, quantity };
      });
      const byColor = unique(counts, ({ colorId }) => colorId);
      const oldColors = unique(original.issuedChips, ({ colorId }) => colorId);
      const changedChips = byColor.size !== oldColors.size ||
        counts.some(({ colorId, quantity }) => oldColors.get(colorId)?.quantity !== quantity);
      verify(changedChips || cashReceivedCents !== original.cashReceivedCents, 'Unchanged funding must use KEEP');
      const statement = values.evidence[0];
      verify(values.evidence.length === 1 && statement?.kind === 'MANUAL' && statement.statement.scope === 'FUNDING_CORRECTION',
        'A typed attestation of the documented funding correction is required');
      const proof = statement.statement;
      verify(proof.gameId === game.id && proof.playerId === original.playerId && proof.baseRevisionId === base.id &&
        proof.previousFundingId === original.fundingId && proof.fundingType === original.type &&
        proof.cashReceivedCents === cashReceivedCents && proof.cashReturnedCents === cashReturnedCents &&
        proof.cashAddedToReserveCents === cashAddedToReserveCents && proof.allocatedCents === allocatedCents &&
        proof.reserveUsedCents === reserveUsedCents && same(proof.issuedChips, counts) &&
        (proof.actualConfirmedAt === null || proof.actualConfirmedAt === original.confirmedAt) &&
        proof.basis.trim().length && proof.confirmedAt <= context.stamp &&
        (original.confirmedAt === null || proof.confirmedAt >= original.confirmedAt),
      'Attestation does not document this exact funding change');
      const source = originalFundingPlan(context, original);
      const input = { availableReserve: source.reserveBeforeCents, issued: allocatedCents,
        received: cashReceivedCents, returned: cashReturnedCents };
      const { result, issue, refund } = fund(context.account('CASH', null), context.account('PLAYER_RESERVE', original.playerId),
        pool.id, source.kind === 'BUY_IN' ? { ...input, type: 'OPENING', limit: source.targetCents } :
          { ...input, type: 'REBUY', source: source.source });
      verify(result.reserve === reserveUsedCents && result.excess === cashAddedToReserveCents, 'Corrected funding math differs');
      if (changedChips) affectedPlayers.add(original.playerId);
      for (const id of original.transactionIds) reversePosting(id, original.playerId, 'RECORD_CORRECTION');
      const transactionIds = [post('CORRECTION', issue, original.playerId, null, 'RECORD_CORRECTION')];
      if (refund.length) transactionIds.push(post('CORRECTION', refund, original.playerId, null, 'RECORD_CORRECTION'));
      const fundingId = uuid();
      const resolvedMovementIds = changedChips ? [] : original.movementIds;
      if (changedChips) {
        const append = (fields: Omit<TableRecord<'chipMovements'>, 'id' | 'movementKey' | 'businessRevision' | 'sequenceInCommit'>) => {
          const id = uuid();
          chipWrites.push({ ...fields, id, movementKey: id, businessRevision: nextRevision(context.root.businessRevision),
            sequenceInCommit: chipWrites.length });
          return id;
        };
        for (const id of original.movementIds) {
          const move = context.data.chipMovements.find((row) => row.id === id);
          verify(move && !priorStock?.reversed.has(id) && !movementIds.has(id) &&
            move.sessionId === game.sessionId && move.playerId === original.playerId &&
            move.chipSetVersionId === snapshot.chipSet.chipSetVersionId &&
            move.type === (original.type === 'OPENING' ? 'INITIAL_DEAL' : 'REBUY_ISSUE'),
          'Correction requires an unreversed issue attributable to its predecessor');
          movementIds.add(id);
          add(affectedColors, original.playerId + ':' + move.chipColorId, -exact(move.quantity));
          append({ ...move, type: 'REVERSAL', source: 'IN_GAME', destination: 'AVAILABLE', reversalOf: id, reversalKey: id,
            transactionId: null, operationIntentId: null, operationId: batch, reason: command.reason, createdAt: context.stamp });
        }
        for (const { colorId, quantity } of counts) {
          const color = snapshot.chipSet.colors.find((row) => row.colorId === colorId)!;
          add(affectedColors, original.playerId + ':' + colorId, exact(quantity));
          resolvedMovementIds.push(append({ type: original.type === 'OPENING' ? 'INITIAL_DEAL' : 'REBUY_ISSUE',
            chipSetVersionId: snapshot.chipSet.chipSetVersionId, chipColorId: colorId, denominationCents: color.denominationCents,
            playerId: original.playerId, sessionId: game.sessionId, source: 'AVAILABLE', destination: 'IN_GAME', quantity,
            transactionId: transactionIds[0]!, operationIntentId: null, operationId: batch, reversalOf: null,
            reason: command.reason, createdAt: context.stamp }));
        }
      }
      return { ...original, fundingId, allocatedCents, reserveUsedCents, cashAddedToReserveCents, issuedChips: counts,
        cashReceivedCents, cashReturnedCents, transactionIds, movementIds: resolvedMovementIds,
        provenance: { kind: 'CORRECTED', previousRevisionId: base.id, previousFundingId: original.fundingId,
          correctionBatchId: batch, physicalIntentId: null, evidence: values.evidence } };
    });
    verify([...affectedColors.values()].every((quantity) => quantity === 0n),
      'Corrected issues must preserve the evidenced total of each color per player');
    if (affectedPlayers.size) {
      freshCash(context, game.sessionId);
      for (const playerId of affectedPlayers) {
        const reserve = context.account('PLAYER_RESERVE', playerId);
        const byCommit = new Map<number, bigint>();
        for (const event of fundingEvents.filter((row) => row.playerId === playerId)) {
          const intent = context.data.operationIntents.find(({ id }) => id === event.operationIntentId);
          const retained = intent?.terminalFundingEvents.find((row) => row.type === event.type && row.playerId === playerId);
          const first = context.data.ledgerTransactions.find((row) => row.id === retained?.transactionIds[0]);
          verify(retained && first && exact(event.cashReceivedCents) - exact(event.cashReturnedCents) ===
            exact(retained.cashReceivedCents) - exact(retained.cashReturnedCents),
          'Historical reserve reconstruction needs the original issue and unchanged cash net');
          add(byCommit, first.businessRevision, exact(event.cashAddedToReserveCents) - exact(event.reserveUsedCents) -
            exact(retained.cashAddedToReserveCents) + exact(retained.reserveUsedCents));
        }
        for (const tx of context.data.ledgerTransactions) {
          for (const line of ledger.groups.get(tx.id) ?? []) {
            if (line.accountId === reserve) add(byCommit, tx.businessRevision, -BigInt(line.signedAmountCents));
          }
        }
        let balance = 0n;
        for (const [, delta] of [...byCommit].sort(([left], [right]) => left - right)) {
          balance += delta;
          verify(balance >= 0n, 'Corrected issue would overdraw the historical reserve');
        }
      }
    }
    const correctedParticipants = replacements.length ? participants.map((row) => {
      const events = fundingEvents.filter((event) => event.playerId === row.playerId);
      const opening = events.filter(({ type }) => type === 'OPENING');
      const rebuys = events.filter(({ type }) => type === 'REBUY');
      verify(opening.length === 1, 'Correction requires one existing opening per player');
      const entry = opening[0]!;
      const rebuyContributionCents = persisted(rebuys.reduce((sum, event) => sum + exact(event.allocatedCents), 0n));
      const totalContributionCents = persisted(exact(entry.allocatedCents) + exact(rebuyContributionCents));
      return { ...row, openingContributionCents: entry.allocatedCents, openingCashReceivedCents: entry.cashReceivedCents,
        openingCarryCents: entry.reserveUsedCents, rebuyContributionCents, rebuyCount: rebuys.length, totalContributionCents,
        netResultCents: persisted(exact(row.finalValueCents) - exact(totalContributionCents), Number.MIN_SAFE_INTEGER) };
    }) : participants;
    const openingContributionCents = persisted(correctedParticipants.reduce((sum, row) => sum + exact(row.openingContributionCents), 0n));
    const rebuyContributionCents = persisted(correctedParticipants.reduce((sum, row) => sum + exact(row.rebuyContributionCents), 0n));
    verify(exact(openingContributionCents) + exact(rebuyContributionCents) === exact(snapshot.totals.finalValueCents),
      'Corrected funding must cover the evidenced settlement');
    // Keep ordinary issue checks nonnegative while projecting the atomic, net-zero correction.
    chipWrites.sort((left, right) => Number(left.type === 'REVERSAL') - Number(right.type === 'REVERSAL'));
    chipWrites.forEach((row, sequenceInCommit) => { row.sequenceInCommit = sequenceInCommit; });
    const allMovements = [...context.data.chipMovements, ...chipWrites];
    if (chipWrites.length) {
      const projectedChips = projectChips(context.data.chipSets, allMovements, context.data.operationIntents);
      verify(snapshot.chipSet.colors.every(({ colorId }) => projectedChips.sessionCount(game.sessionId, colorId) === 0),
        'Corrected closed game still has chips in play');
    }
    if (resettle) {
      post('CORRECTION', settle(pool.id, snapshot.totals.finalValueCents, correctedParticipants.map((row) => ({
        accountId: context.account('PLAYER_RESERVE', row.playerId), cents: row.finalValueCents }))), null, null, 'NONE');
    }
    const projected = validateLedger({ accounts: context.data.accounts, playerIds: new Set(context.data.players.map((row) => row.id)),
      liveSessions: new Set(), transactions: [...context.data.ledgerTransactions, ...txs], entries: [...context.data.ledgerEntries, ...entries] });
    verify(projected.cash === ledger.cash, 'Record correction cannot simulate new cash');
    const transactionIds = txs.map((row) => row.id);
    const chipMovementIds = chipWrites.map(({ id }) => id);
    const next = { ...snapshot, gameDate, participants: correctedParticipants, fundingEvents,
      totals: { ...snapshot.totals, openingContributionCents, rebuyContributionCents },
      chipMovementIds: [...snapshot.chipMovementIds, ...chipMovementIds],
      ledgerTransactionIds: [...snapshot.ledgerTransactionIds, ...transactionIds] };
    const revision: Revision = { ...base, id: revisionId, revisionNumber: nextRevision(base.revisionNumber), previousRevisionId: base.id,
      revisionType: 'CORRECTION', correctionBatchId: batch, reason: command.reason, snapshot: next,
      snapshotHash: await snapshotHash(next), createdAt: context.stamp };
    if (replacements.length) validateFunding(projected, [...context.data.ledgerTransactions, ...txs], allMovements,
      context.data.operationIntents, [...context.data.gameRevisions, revision], context.data.auditEvents);
    const mutations: Mutation[] = [{ table: 'gameRevisions', mode: 'add', record: revision },
      { table: 'games', mode: 'replace', record: { ...game, gameDate, currentRevisionId: revision.id, revisionNumber: revision.revisionNumber } },
      { table: 'gameDrafts', mode: 'delete', key: game.id },
      ...txs.map((record) => ({ table: 'ledgerTransactions' as const, mode: 'add' as const, record })),
      ...entries.map((record) => ({ table: 'ledgerEntries' as const, mode: 'add' as const, record })),
      ...chipWrites.map((record) => ({ table: 'chipMovements' as const, mode: 'add' as const, record }))];
    return { mutations, rootPatch: { activeDraftId: null }, phase: 'FINAL', ...(txs.length && { capacityRecords: [] }),
      audit: context.audit({ action: 'CORRECTION_COMMITTED', gameId: game.id, previousRevision: revisionRef(base),
        newRevision: revisionRef(revision), mode: command.mode, correctionBatchId: batch, reason: command.reason,
        ledger: { transactionIds, balanceChanges: [...projected.balances].flatMap(([accountId, afterCents]) => {
          const beforeCents = ledger.balances.get(accountId)!;
          return beforeCents === afterCents ? [] : [{ accountId, beforeCents, afterCents }];
        }) }, chips: { movementIds: chipMovementIds, quantityChanges: [] } }) };
  }, { receiptActions: ['INTENT_PREPARED'] }),
  HISTORICAL_GAME_VERIFY: gameRule('B', standard('HISTORICAL_GAME_VERIFIED'), async (context) => {
    context.requireStatus('READY', 'COMPLETED');
    const command = commandSchemas.HISTORICAL_GAME_VERIFY.parse(context.request.payload);
    const game = context.data.games.find((row) => row.id === command.gameId);
    const base = context.data.gameRevisions.find((row) => row.id === command.baseRevisionId);
    verify(game?.origin === 'HISTORICAL' && base?.snapshot.origin === 'HISTORICAL' && game.currentRevisionId === base.id &&
      game.id === base.gameId && base.snapshotHash === await snapshotHash(base.snapshot) && base.snapshot.totals.netResultCents === 0 &&
      command.evidenceItems.length > 0 && command.evidenceItems.every((row) => row.kind === 'MANUAL'), 'No sufficient manual historical evidence');
    const snapshot = { ...base.snapshot, verification: { status: 'VERIFIED' as const, source: 'HISTORICAL_MANUAL' as const,
      evidenceItems: command.evidenceItems, verifiedAt: context.stamp, reason: command.reason } };
    const revision = recordSchemas.gameRevisions.parse({ ...base, id: uuid(), previousRevisionId: base.id,
      revisionNumber: nextRevision(base.revisionNumber), snapshot, snapshotHash: await snapshotHash(snapshot),
      reason: command.reason, createdAt: context.stamp });
    return { mutations: [{ table: 'gameRevisions', mode: 'add', record: revision }, { table: 'games', mode: 'replace',
      record: { ...game, currentRevisionId: revision.id, revisionNumber: revision.revisionNumber, verificationStatus: 'VERIFIED' } }],
    audit: context.audit({ action: 'HISTORICAL_GAME_VERIFIED', gameId: game.id, revision: revisionRef(revision), reason: command.reason },
      { session: game.sessionId }) };
  }),
};
