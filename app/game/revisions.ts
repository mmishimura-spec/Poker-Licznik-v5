import { commandSchemas, recordSchemas } from '../contracts';
import type { TableRecord } from '../contracts';
import { projectChips, validateChipSets } from '../finance/chips';
import { add, exact, persisted, unique } from '../finance/exact';
import { reverse, settle, validateLedger, withdraw } from '../finance/ledger';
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
  verify(proposal.participants.length === 0 && proposal.funding.length === 1 && proposal.gameDate === null,
    'Physical surplus refund must preserve all other fields');
  const change = proposal.funding[0]!;
  verify(change.action === 'REPLACE', 'Physical correction needs an existing funding predecessor');
  const original = snapshot.fundingEvents.find((row) => row.fundingId === change.previousFundingId);
  const values = change.values;
  verify(original && original.provenance.kind === 'ORIGINAL' && original.operationIntentId &&
    original.cashReturnedCents === 0 && original.transactionIds.length === 1 && values.playerId === original.playerId &&
    values.type === original.type && values.allocatedCents === original.allocatedCents &&
    values.cashReceivedCents === original.cashReceivedCents && values.reserveUsedCents === original.reserveUsedCents &&
    values.cashReturnedCents !== null && values.cashReturnedCents > 0 && values.cashAddedToReserveCents !== null &&
    exact(values.cashReturnedCents) + exact(values.cashAddedToReserveCents) === exact(original.cashAddedToReserveCents) &&
    same(values.issuedChips, original.issuedChips) && values.evidence.length === 0,
    'Physical refund lacks an exact predecessor and retained surplus');
  return { original, refund: values.cashReturnedCents, excess: values.cashAddedToReserveCents };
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
  const { original, refund, excess } = refundableExcess(snapshot, payload.proposal);
  const fundingId = payload.planData.fundingIds[0];
  const replace = payload.planData.transactions.filter((row) => row.type !== 'REVERSAL');
  verify(fundingId && replace.length === 2 && terminal.resolutionEvidence?.cashOutCents === refund, 'Physical refund is not fully proven');
  const updated: Intent['terminalFundingEvents'][number] = {
    ...original, fundingId, cashReturnedCents: refund, cashAddedToReserveCents: excess,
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
      const earlier = context.data.ledgerTransactions.find((row) => row.id === original.transactionIds[0]);
      verify(earlier && !ledger.reversed.has(earlier.id) && earlier.playerId === original.playerId && earlier.sessionId === game.sessionId,
        'Original funding ledger is missing or already reversed');
      const postings = ledger.groups.get(earlier.id)!;
      const reserve = context.account('PLAYER_RESERVE', original.playerId);
      verify(ledger.balances.get(reserve)! >= refund, 'Insufficient reserve for correction refund');
      const id = uuid(), revisionId = uuid(), correctionBatchId = uuid(), fundingId = uuid();
      const metadata = { sessionId: game.sessionId, playerId: original.playerId, revisionId, correctionBatchId, reason: command.reason };
      const reversal = transaction(context, 'REVERSAL', reverse(postings), {
        ...metadata, reversalOf: earlier.id, cashEffectType: 'RECORD_CORRECTION' });
      const replacement = transaction(context, 'CORRECTION', postings, { ...metadata, cashEffectType: 'RECORD_CORRECTION' });
      const repayment = transaction(context, 'REFUND', withdraw(context.account('CASH', null), reserve, refund),
        { ...metadata, cashEffectType: 'CASH_OUT' });
      return prepare(context, { kind: 'CORRECTION', mode: command.mode, baseRevisionId: base.id, baseSnapshotHash: base.snapshotHash,
        gameId: game.id, sessionId: game.sessionId, revisionId, correctionBatchId, reason: command.reason, proposal: command.proposal },
      { id, sessionId: game.sessionId, playerId: original.playerId, amountCents: refund, transactions: [reversal, replacement, repayment],
        fundingIds: [fundingId], cash: [cashMove(refund, 'CASH_OUT', original.playerId, fundingId)] });
    }
    verify(command.proposal.funding.every((row) =>
      row.action === 'KEEP' && snapshot.fundingEvents.some(({ fundingId }) => fundingId === row.previousFundingId)),
    'Correction with new physical or funding effects requires a supported retained proof');
    unique(command.proposal.funding, (row) => row.previousFundingId);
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
    if (participants.some((row, i) => row.finalValueCents !== snapshot.participants[i]!.finalValueCents)) {
      const pool = context.data.accounts.find((row) => row.type === 'GAME_POOL' && row.ownerId === game.sessionId);
      verify(pool, 'Missing settled pool');
      const previous = context.data.ledgerTransactions.filter((tx) => tx.sessionId === game.sessionId &&
        snapshot.ledgerTransactionIds.includes(tx.id) && !ledger.reversed.has(tx.id) &&
        ['GAME_SETTLEMENT', 'CORRECTION'].includes(tx.type) && ledger.groups.get(tx.id)?.some((row) =>
          row.accountId === pool.id && row.signedAmountCents > 0));
      verify(previous.length === 1, 'No unique predecessor settlement');
      const original = previous[0]!;
      const post = (type: 'REVERSAL' | 'CORRECTION', postings: ReturnType<typeof settle>) => {
        const id = uuid();
        txs.push({ id, type, idempotencyKey: id, sessionId: game.sessionId, playerId: null, revisionId,
          operationIntentId: null, payloadHash: context.request.commandHash, businessRevision: nextRevision(context.root.businessRevision),
          sequenceInCommit: txs.length, createdAt: context.stamp, effectiveAt: context.stamp, reason: command.reason,
          correctionBatchId: batch, reversalOf: type === 'REVERSAL' ? original.id : null,
          ...(type === 'REVERSAL' && { reversalKey: original.id }), cashEffectType: 'NONE' });
        postings.forEach((row, lineNumber) => entries.push({ ...row, lineNumber, id: uuid(), transactionId: id }));
      };
      post('REVERSAL', reverse(ledger.groups.get(original.id)!));
      post('CORRECTION', settle(pool.id, snapshot.totals.finalValueCents, participants.map((row) => ({
        accountId: context.account('PLAYER_RESERVE', row.playerId), cents: row.finalValueCents }))));
    }
    const projected = validateLedger({ accounts: context.data.accounts, playerIds: new Set(context.data.players.map((row) => row.id)),
      liveSessions: new Set(), transactions: [...context.data.ledgerTransactions, ...txs], entries: [...context.data.ledgerEntries, ...entries] });
    verify(projected.cash === ledger.cash, 'Record correction cannot simulate new cash');
    const transactionIds = txs.map((row) => row.id);
    const next = { ...snapshot, gameDate, participants, ledgerTransactionIds: [...snapshot.ledgerTransactionIds, ...transactionIds] };
    const revision: Revision = { ...base, id: revisionId, revisionNumber: nextRevision(base.revisionNumber), previousRevisionId: base.id,
      revisionType: 'CORRECTION', correctionBatchId: batch, reason: command.reason, snapshot: next,
      snapshotHash: await snapshotHash(next), createdAt: context.stamp };
    const mutations: Mutation[] = [{ table: 'gameRevisions', mode: 'add', record: revision },
      { table: 'games', mode: 'replace', record: { ...game, gameDate, currentRevisionId: revision.id, revisionNumber: revision.revisionNumber } },
      { table: 'gameDrafts', mode: 'delete', key: game.id },
      ...txs.map((record) => ({ table: 'ledgerTransactions' as const, mode: 'add' as const, record })),
      ...entries.map((record) => ({ table: 'ledgerEntries' as const, mode: 'add' as const, record }))];
    return { mutations, rootPatch: { activeDraftId: null }, phase: 'FINAL', ...(txs.length && { capacityRecords: [] }),
      audit: context.audit({ action: 'CORRECTION_COMMITTED', gameId: game.id, previousRevision: revisionRef(base),
        newRevision: revisionRef(revision), mode: command.mode, correctionBatchId: batch, reason: command.reason,
        ledger: { transactionIds, balanceChanges: [...projected.balances].flatMap(([accountId, afterCents]) => {
          const beforeCents = ledger.balances.get(accountId)!;
          return beforeCents === afterCents ? [] : [{ accountId, beforeCents, afterCents }];
        }) }, chips: { movementIds: [], quantityChanges: [] } }) };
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
