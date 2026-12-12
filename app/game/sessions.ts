import { commandSchemas } from '../contracts';
import type { TableRecord } from '../contracts';
import { exact, persisted, unique } from '../finance/exact';
import { validateSettlement } from '../finance/chips';
import { nextRevision, same } from '../storage/internal/state';
import type { InternalRules, Rule } from '../storage/internal/writer';
import { allocationInput, validateAllocation } from './allocation';
import { GameContext, gameRule, standard, uuid, verify } from './context';
import { makeAccount } from './players';
import { hasOpenCashControl, hasOpenInventory, stockInitialized } from './controls';

export const sessionRef = (game: TableRecord<'games'>) => ({ gameId: game.id, sessionId: game.sessionId, gameNumber: game.gameNumber });

export function revisionRef(row: TableRecord<'gameRevisions'>) {
  return { revisionId: row.id, revisionNumber: row.revisionNumber, snapshotHash: row.snapshotHash };
}

function draftMeta(gameId: TableRecord<'games'>['id'], context: GameContext) {
  return { gameId, draftId: uuid(), draftRevision: 1, baseBusinessRevision: nextRevision(context.root.businessRevision),
    payloadSchemaVersion: 1 as const, lastWrite: null, updatedAt: context.stamp };
}

export const draftMarker: Rule['receipt'] = {
  kind: 'CAS_ONLY',
  target: (_request, root) => { verify(root.activeGameId, 'No active draft'); return { table: 'gameDrafts', key: root.activeGameId }; },
  matches: (request, read) => {
    const root = read('metadata', 'ROOT');
    const draft = root?.activeGameId && read('gameDrafts', root.activeGameId);
    return !!draft && ('draft' in request.payload ? same(draft.payload, request.payload.draft) :
      request.payload.type === 'ALLOCATION_ACCEPT' && draft.state === 'PREPARATION' &&
      same(request.payload.allocation, draft.payload.acceptedAllocation));
  },
};

const rootMarker: Rule['receipt'] = {
  kind: 'CAS_ONLY', target: () => ({ table: 'metadata', key: 'ROOT' }),
  matches: ({ payload }, read) => {
    const root = read('metadata', 'ROOT');
    if (payload.type === 'COMPLETED_RETURN_READY') return root?.activeGameId === null && root.activeDraftId === null;
    const game = root?.activeGameId && read('games', root.activeGameId);
    return payload.type === 'COUNTING_RETURN_TO_PLAY' && !!game && game.sessionId === payload.sessionId && game.status === 'IN_PROGRESS';
  },
};
function returnAddresses(_request: unknown, root: GameContext['root']) {
  return root.activeGameId ? [{ table: 'games' as const, key: root.activeGameId }] : [];
}

export const sessionRules: InternalRules = {
  SESSION_CREATE: gameRule('B', standard('SESSION_CREATED'), (context) => {
    const command = commandSchemas.SESSION_CREATE.parse(context.request.payload);
    context.requireStatus('READY', 'COMPLETED');
    // UX-23 R2 (APPROVED 2026-12-11): no routine physical cash count before a game. The opening balance counted the cash;
    // every later flow is recorded and confirmed; mismatches, unknown cash effects and STANDARD restore keep the
    // cashCheckRequired gate, which the writer enforces. A started control must be finished first.
    verify(!hasOpenCashControl(context), 'An open cash control must be finished');
    verify(!context.data.games.some((row) => row.id === command.gameId || row.sessionId === command.sessionId) &&
      !context.data.auditEvents.some(({ payload }) => payload.action === 'SESSION_CANCELLED' &&
        (payload.formerGameId === command.gameId || payload.sessionId === command.sessionId)), 'Session identity already used');
    const chipSet = context.activeSet();
    verify(!hasOpenInventory(context.data.chipInventories, context.root.dataGenerationId), 'An open chip inventory must be reconciled');
    verify(stockInitialized(chipSet, context.data.chipSets, context.data.chipMovements, context.data.chipInventories),
      'Confirm initial chip stock before preparing the first game');
    const startingLimit = context.setting('finance.startingLimitCents');
    verify(startingLimit?.key === 'finance.startingLimitCents', 'Missing starting limit');
    const game: TableRecord<'games'> = { id: command.gameId, sessionId: command.sessionId, gameDate: command.gameDate,
      gameNumber: context.root.nextGameNumber, status: 'PREPARATION', origin: 'OPERATIONAL', createdAt: context.stamp,
      startedAt: null, completedAt: null, chipSetVersionId: chipSet.id, chipSetSnapshot: GameContext.freezeSet(chipSet),
      startingLimitCents: startingLimit.value, currentRevisionId: null, revisionNumber: 0, verificationStatus: 'PENDING' };
    const draft: TableRecord<'gameDrafts'> = { ...draftMeta(game.id, context), state: 'PREPARATION', baseGameRevisionId: null,
      payload: { kind: 'PREPARATION', payloadSchemaVersion: 1, gameDate: game.gameDate, selectedPlayerIds: [],
        acceptedAllocation: null, startExecutionPlan: null, fundingProposals: [] } };
    return { mutations: [{ table: 'games', mode: 'add', record: game }, { table: 'gameDrafts', mode: 'add', record: draft },
      { table: 'accounts', mode: 'add', record: makeAccount(uuid(), 'GAME_POOL', game.sessionId, context.stamp) as TableRecord<'accounts'> }],
    rootPatch: { activeGameId: game.id, activeDraftId: draft.draftId, nextGameNumber: nextRevision(game.gameNumber) },
    audit: context.audit({ action: 'SESSION_CREATED', session: sessionRef(game), chipSetVersionId: chipSet.id,
      startingLimitCents: startingLimit.value }, { session: game.sessionId }) };
  }),
  SESSION_PLAYER_ADD: gameRule('B', standard('SESSION_PLAYER_ADDED'), (context) => {
    const command = commandSchemas.SESSION_PLAYER_ADD.parse(context.request.payload);
    const game = context.session(command.sessionId, 'PREPARATION'), draft = context.activeDraft('PREPARATION');
    const player = context.data.players.find((row) => row.id === command.playerId);
    verify(player?.status === 'ACTIVE' && !draft.payload.startExecutionPlan, 'Player or frozen preparation does not allow additions');
    const roster = context.roster(game);
    const previous = roster.find((row) => row.playerId === player.id);
    verify((!previous || previous.status === 'REMOVED') && roster.filter((row) => row.status === 'SELECTED').length < 12, 'Invalid roster change');
    const position = previous?.position ?? nextRevision(roster.reduce((max, row) => Math.max(max, row.position), 0));
    const participant = { id: previous?.id ?? uuid(), gameId: game.id, playerId: player.id, playerNameSnapshot: player.displayName,
      createdAt: previous?.createdAt ?? context.stamp, position, removedAt: null, status: 'SELECTED' as const };
    return { mutations: [{ table: 'gameParticipants', mode: previous ? 'replace' : 'add', record: participant },
      { table: 'gameDrafts', mode: 'replace', record: { ...draft, draftRevision: nextRevision(draft.draftRevision),
        updatedAt: context.stamp, payload: { ...draft.payload, acceptedAllocation: null,
          selectedPlayerIds: [...draft.payload.selectedPlayerIds, player.id] } } }],
    audit: context.audit({ action: 'SESSION_PLAYER_ADDED', session: sessionRef(game), participantId: participant.id,
      playerId: player.id, position }, { player: player.id }) };
  }, { readTables: ['players', 'games', 'gameDrafts', 'gameParticipants'] }),
  DRAFT_SAVE_PREPARATION: gameRule('R', draftMarker, (context) => {
    const command = commandSchemas.DRAFT_SAVE_PREPARATION.parse(context.request.payload);
    context.session(command.sessionId, 'PREPARATION');
    const draft = context.activeDraft('PREPARATION');
    const payload = command.draft;
    verify(same(payload.selectedPlayerIds, draft.payload.selectedPlayerIds) &&
      (draft.payload.startExecutionPlan ? same(payload, draft.payload) :
        payload.startExecutionPlan === null && payload.acceptedAllocation === null), 'Draft cannot replace roster or frozen plan');
    verify([...unique(payload.fundingProposals, (row) => row.playerId).keys()].every((id) =>
      payload.selectedPlayerIds.includes(id)), 'Proposal contains an unrelated player');
    if (same(payload, draft.payload)) return;
    return { mutations: [{ table: 'gameDrafts', mode: 'replace', record: { ...draft, payload, updatedAt: context.stamp,
      draftRevision: nextRevision(draft.draftRevision) } }] };
  }, { readTables: ['games', 'gameDrafts'] }),
  ALLOCATION_ACCEPT: gameRule('R', draftMarker, async (context) => {
    const command = commandSchemas.ALLOCATION_ACCEPT.parse(context.request.payload);
    const game = context.session(command.sessionId, 'PREPARATION'), draft = context.activeDraft('PREPARATION');
    verify(draft.payload.startExecutionPlan === null && game.startingLimitCents !== null, 'An immutable plan already exists');
    const roster = context.roster(game).filter((row) => row.status === 'SELECTED');
    verify(roster.length >= 2 && roster.length <= 12, 'Wrong starting roster size');
    const ledger = context.ledger();
    const players = roster.map((member) => {
      const proposal = draft.payload.fundingProposals.find((row) => row.playerId === member.playerId);
      verify(proposal && proposal.proposedCashCents !== null, 'Starting cash proposal is incomplete');
      const reserveBeforeCents = ledger.balances.get(context.account('PLAYER_RESERVE', member.playerId))!;
      const maximum = exact(reserveBeforeCents) + exact(proposal.proposedCashCents);
      const limit = exact(game.startingLimitCents!);
      const targetCents = persisted(maximum < limit ? maximum : limit, 1);
      verify(proposal.proposedTargetCents === null || proposal.proposedTargetCents === targetCents, 'Starting target is stale');
      return { participantId: member.id, playerId: member.playerId, reserveBeforeCents, cashOfferedCents: proposal.proposedCashCents,
        targetCents, fundingId: uuid() };
    });
    const input = await allocationInput(context, 'START', players.map(({ playerId, targetCents }) => ({ playerId, targetCents })),
      command.allocation.solverVersion ?? '5.0.0');
    const matrix = await validateAllocation(input, command.allocation);
    const plan = { allocation: command.allocation, input, sessionId: game.sessionId, version: 1 as const,
      players: players.map((player) => ({ ...player, allocatedCents: matrix.get(player.playerId)!.allocatedCents,
        issuedChips: matrix.get(player.playerId)!.chips.filter((chip) => chip.count > 0).map(({ colorId, count }) => ({ colorId, quantity: count })) })) };
    return { mutations: [{ table: 'gameDrafts', mode: 'replace', record: { ...draft, payload: { ...draft.payload,
      acceptedAllocation: command.allocation, startExecutionPlan: plan }, updatedAt: context.stamp,
      draftRevision: nextRevision(draft.draftRevision) } }] };
  }),
  SESSION_START: gameRule('B', standard('SESSION_STARTED'), (context) => {
    const command = commandSchemas.SESSION_START.parse(context.request.payload);
    const game = context.session(command.sessionId, 'PREPARATION'), draft = context.activeDraft('PREPARATION');
    verify(!hasOpenInventory(context.data.chipInventories, context.root.dataGenerationId), 'An open chip inventory must be reconciled');
    const plan = draft.payload.startExecutionPlan;
    const roster = context.roster(game).filter((row) => row.status === 'SELECTED');
    verify(plan && roster.length >= 2 && plan.players.length === roster.length, 'Incomplete frozen start plan');
    const funding = context.funding();
    const expected = new Map<string, number>();
    for (const member of roster) {
      const player = plan.players.find((row) => row.participantId === member.id && row.playerId === member.playerId);
      const stored = player && funding.sources.get(player.fundingId);
      const recovered = stored && context.data.operationIntents.find((row) => row.id === stored.event.operationIntentId &&
        row.status === 'RESOLVED_PARTIAL' && row.resolutionEvidence && (row.payload.kind === 'BUY_IN' || row.payload.kind === 'START_DEAL') &&
        row.resolutionEvidence.selectedObservations.length > 0);
      verify(stored?.session === game.sessionId && player && !funding.closed.has(player.fundingId) &&
        stored.event.playerId === player.playerId && (stored.event.allocatedCents === player.allocatedCents ||
          (recovered && stored.event.allocatedCents > 0 && stored.event.allocatedCents < player.allocatedCents)),
      'Starting funding incomplete');
      for (const { colorId, quantity } of stored.event.issuedChips) expected.set(colorId, (expected.get(colorId) ?? 0) + quantity);
    }
    const set = context.gameSet(), poolCents = context.ledger().balances.get(context.account('GAME_POOL', game.sessionId))!;
    const chips = context.chips();
    validateSettlement(set, poolCents, set.colors.map(({ colorId }) => ({ colorId, quantity: expected.get(colorId) ?? 0 })),
      (id) => chips.sessionCount(game.sessionId, id));
    return { mutations: [{ table: 'games', mode: 'replace', record: { ...game, status: 'IN_PROGRESS', gameDate: draft.payload.gameDate,
      startedAt: context.stamp } }, { table: 'gameDrafts', mode: 'delete', key: game.id }],
    rootPatch: { activeDraftId: null }, audit: context.audit({ action: 'SESSION_STARTED', session: sessionRef(game), poolCents,
      participantIds: roster.map((row) => row.id) }) };
  }),
  COUNTING_START: gameRule('B', standard('SESSION_COUNTING_STARTED'), (context) => {
    const command = commandSchemas.COUNTING_START.parse(context.request.payload);
    const game = context.session(command.sessionId, 'IN_PROGRESS');
    const draft: TableRecord<'gameDrafts'> = { ...draftMeta(game.id, context), state: 'COUNTING', baseGameRevisionId: null,
      payload: { kind: 'COUNTING', payloadSchemaVersion: 1, countingStartedAt: context.stamp, completedPlayerIds: [],
        counts: context.roster(game).filter((row) => row.status === 'SELECTED').map(({ id }) => ({ participantId: id,
          counts: context.gameSet().colors.filter((row) => row.status === 'ACTIVE').map(({ colorId }) => ({ colorId, quantity: null })),
        })) } };
    return { mutations: [{ table: 'gameDrafts', mode: 'add', record: draft },
      { table: 'games', mode: 'replace', record: { ...game, status: 'COUNTING' } }],
    audit: context.audit({ action: 'SESSION_COUNTING_STARTED', session: sessionRef(game), draftId: draft.draftId }),
    rootPatch: { activeDraftId: draft.draftId } };
  }, { readTables: ['games', 'gameDrafts', 'gameParticipants', 'chipSets'] }),
  DRAFT_SAVE_COUNTING: gameRule('R', draftMarker, (context) => {
    const command = commandSchemas.DRAFT_SAVE_COUNTING.parse(context.request.payload);
    const game = context.session(command.sessionId, 'COUNTING'), draft = context.activeDraft('COUNTING');
    const roster = context.roster(game).filter((row) => row.status === 'SELECTED');
    const colors = context.gameSet().colors.filter((row) => row.status === 'ACTIVE');
    const rows = unique(command.draft.counts, (row) => row.participantId);
    verify(rows.size === roster.length && command.draft.countingStartedAt === draft.payload.countingStartedAt,
      'Incorrect counting scope');
    const complete = new Set(command.draft.completedPlayerIds);
    verify(complete.size === command.draft.completedPlayerIds.length && [...complete].every((id) => rows.has(id)),
      'Incorrect completed participant list');
    for (const member of roster) {
      const row = rows.get(member.id);
      verify(row && row.counts.length === colors.length && new Set(row.counts.map(({ colorId }) => colorId)).size === colors.length &&
        colors.every(({ colorId }) => row.counts.some((count) => count.colorId === colorId)) &&
        (!complete.has(member.id) || row.counts.every(({ quantity }) => quantity !== null)), 'Missing counting row or color');
    }
    if (same(draft.payload, command.draft)) return;
    return { mutations: [{ table: 'gameDrafts', mode: 'replace', record: { ...draft, payload: command.draft,
      draftRevision: nextRevision(draft.draftRevision), updatedAt: context.stamp } }] };
  }, { readTables: ['games', 'gameDrafts', 'gameParticipants', 'chipSets'] }),
  COUNTING_RETURN_TO_PLAY: gameRule('B', rootMarker, (context) => {
    const command = commandSchemas.COUNTING_RETURN_TO_PLAY.parse(context.request.payload);
    const game = context.session(command.sessionId, 'COUNTING');
    context.activeDraft('COUNTING');
    return { mutations: [{ table: 'games', mode: 'replace', record: { ...game, status: 'IN_PROGRESS' } },
      { table: 'gameDrafts', mode: 'delete', key: game.id }], rootPatch: { activeDraftId: null } };
  }, { addresses: returnAddresses, readTables: ['games', 'gameDrafts'] }),
  COMPLETED_RETURN_READY: gameRule('B', rootMarker, (context) => {
    const command = commandSchemas.COMPLETED_RETURN_READY.parse(context.request.payload);
    if (context.status === 'READY') return;
    context.requireStatus('COMPLETED');
    verify(context.game?.id === command.gameId, 'Wrong completed game');
    return { mutations: [], rootPatch: { activeGameId: null, activeDraftId: null } };
  }, { addresses: returnAddresses, readTables: ['games', 'gameDrafts'] }),
};
