import { activeCorrectionSchemas, commandSchemas, recordSchemas } from '../contracts';
import type { TableRecord } from '../contracts';
import { projectChips, validateChipSets } from '../finance/chips';
import { unique } from '../finance/exact';
import { nextRevision, same } from '../storage/internal/state';
import type { InternalRules } from '../storage/internal/writer';
import { snapshotHash } from './bootstrap';
import { gameRule, hashDomain, nameKey, standard, uuid, verify } from './context';
import type { GameContext } from './context';
import { hasOpenInventory } from './controls';
import { draftMarker, revisionRef } from './sessions';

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
  return { game, base, snapshot: base.snapshot };
}

export const revisionRules: InternalRules = {
  CHIP_SET_VERSION_CREATE: gameRule('B', standard('CHIP_SET_VERSION_CREATED'), async (context) => {
    const command = commandSchemas.CHIP_SET_VERSION_CREATE.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    const previous = context.activeSet();
    verify(previous.id === command.previousVersionId, 'Previous chip version changed');
    verify(!context.draft && !hasOpenInventory(context.data.chipInventories, context.root.dataGenerationId),
      'Finish the correction or inventory before changing chip definitions');
    const reactivated = previous.colors.some(color => color.status === 'DISABLED' &&
      command.colors.some(next => next.colorId === color.colorId && next.status === 'ACTIVE'));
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
    ...(reactivated && { rootPatch: { safetyGates: { ...context.root.safetyGates, chipInventoryRequired: true } } }),
    audit: context.audit({ action: 'CHIP_SET_VERSION_CREATED', versionId: set.id, chipSetId: set.chipSetId,
      previousVersionId: previous.id, configurationHash: set.configurationHash, reason: command.reason }, { session: null }) };
  }),
  CORRECTION_START: gameRule('B', standard('CORRECTION_STARTED'), async (context) => {
    context.requireStatus('READY', 'COMPLETED');
    const command = activeCorrectionSchemas.CORRECTION_START.parse(context.request.payload);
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
    const command = activeCorrectionSchemas.DRAFT_SAVE_CORRECTION.parse(context.request.payload);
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
    verify(draft.gameId === command.gameId && draft.payload.correctionMode === 'METADATA_ONLY', 'Wrong correction game or unsupported draft mode');
    return { mutations: [{ table: 'gameDrafts', mode: 'delete', key: draft.gameId }], rootPatch: { activeDraftId: null },
      audit: context.audit({ action: 'CORRECTION_CANCELLED', gameId: draft.gameId, draftId: draft.draftId, reason: command.reason }) };
  }),
  CORRECTION: gameRule('B', standard('CORRECTION_COMMITTED'), async (context) => {
    const command = activeCorrectionSchemas.CORRECTION.parse(context.request.payload);
    const draft = context.activeDraft('CORRECTION');
    const { game, base, snapshot } = eligible(context, command.gameId, command.baseRevisionId);
    verify(draft.gameId === game.id && draft.payload.correctionMode === command.mode &&
      draft.payload.baseGameRevisionId === base.id && draft.payload.baseSnapshotHash === base.snapshotHash &&
      base.snapshotHash === await snapshotHash(base.snapshot) && same(draft.payload.proposal, command.proposal), 'Stale or changed correction proposal');
    const gameDate = command.proposal.gameDate ?? game.gameDate;
    verify(gameDate <= context.stamp.slice(0, 10), 'Future game date');
    const next = { ...snapshot, gameDate };
    const revision: Revision = { ...base, id: uuid(), revisionNumber: nextRevision(base.revisionNumber),
      previousRevisionId: base.id, revisionType: 'CORRECTION', correctionBatchId: uuid(), reason: command.reason,
      snapshot: next, snapshotHash: await snapshotHash(next), createdAt: context.stamp };
    return {
      mutations: [{ table: 'gameRevisions', mode: 'add', record: revision },
        { table: 'games', mode: 'replace', record: { ...game, gameDate, currentRevisionId: revision.id, revisionNumber: revision.revisionNumber } },
        { table: 'gameDrafts', mode: 'delete', key: game.id }],
      rootPatch: { activeDraftId: null },
      phase: 'FINAL',
      audit: context.audit({ action: 'CORRECTION_COMMITTED', gameId: game.id, previousRevision: revisionRef(base),
        newRevision: revisionRef(revision), mode: 'METADATA_ONLY', correctionBatchId: revision.correctionBatchId!,
        reason: command.reason, ledger: { transactionIds: [], balanceChanges: [] }, chips: { movementIds: [], quantityChanges: [] } }),
    };
  }),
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
