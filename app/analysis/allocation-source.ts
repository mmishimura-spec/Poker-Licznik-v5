import type { Uuid } from '../contracts';
import { allocationInput } from '../game/allocation';
import { GameContext } from '../game/context';
import { projectChips } from '../finance/chips';
import { validateLedger } from '../finance/ledger';
import { requireState } from '../storage/internal/schema';
import type { Stores } from '../storage/internal/schema';
import { inspect } from '../storage/internal/transition';
import { same } from '../storage/internal/state';

type Target = { mode: 'START' } | { mode: 'REBUY'; participantId: Uuid; targetCents: number; source: 'CASH' | 'RESERVE' };
export async function readAllocationInput(db: Stores, requestId: Uuid, owner: Uuid, target: Target) {
  const before = await inspect(db);
  requireState(before.stage === 'FINAL' && before.root?.authorityStatus === 'ACTIVE' && before.root.lease?.ownerId === owner &&
    Date.parse(before.root.lease.expiresAt) > Date.now() && !before.root.activeOperationIntentId &&
    !before.root.safetyGates.locks.length && !before.root.safetyGates.cashCheckRequired && !before.root.safetyGates.chipInventoryRequired,
  'AUTHORITY_DENIED', 'Solver requires an active stable installation and writer lease');
  const names = ['metadata', 'players', 'accounts', 'games', 'gameParticipants', 'gameDrafts', 'settings', 'chipSets',
    'chipMovements', 'operationIntents', 'ledgerTransactions', 'ledgerEntries'] as const;
  const snapshot = await db.main.transaction('r', names.map(name => db.main.getStore(name)), async () => {
    const read = <K extends typeof names[number]>(name: K) => db.main.getStore(name).toArray();
    const [roots, players, accounts, games, participants, drafts, settings, sets, movements, intents, transactions, entries] =
      await Promise.all([read('metadata'), read('players'), read('accounts'), read('games'), read('gameParticipants'),
        read('gameDrafts'), read('settings'), read('chipSets'), read('chipMovements'), read('operationIntents'),
        read('ledgerTransactions'), read('ledgerEntries')]);
    const root = roots[0];
    requireState(root && same(root, before.root), 'REVISION_CONFLICT', 'Solver root changed');
    const game = games.find(row => row.id === root.activeGameId);
    requireState(game && game.status === (target.mode === 'START' ? 'PREPARATION' : 'IN_PROGRESS'),
      'AUTHORITY_DENIED', 'Solver is not available in the current game phase');
    const draft = drafts.find(row => row.draftId === root.activeDraftId);
    const set = sets.find(row => row.id === game.chipSetVersionId);
    requireState(set && same(game.chipSetSnapshot, GameContext.freezeSet(set)), 'DATA_INVALID', 'Solver frozen set differs');
    return { root, players, accounts, games, participants, draft, settings, sets, set, game, movements, intents, transactions, entries };
  });
  const { root, game, draft, accounts } = snapshot;
  const ledger = validateLedger({ accounts, transactions: snapshot.transactions, entries: snapshot.entries,
    playerIds: new Set(snapshot.players.map(row => row.id)), liveSessions: new Set(snapshot.games.filter(row =>
      row.origin === 'OPERATIONAL' && row.status !== 'COMPLETED').map(row => row.sessionId)) });
  const roster = snapshot.participants.filter(row => row.gameId === game.id && row.status === 'SELECTED');
  const reserves = new Map(accounts.filter(row => row.type === 'PLAYER_RESERVE' && row.status === 'ACTIVE')
    .map(row => [row.ownerId, ledger.balances.get(row.id)!]));
  const pool = accounts.find(row => row.type === 'GAME_POOL' && row.ownerId === game.sessionId);
  const limit = 100000000 - (pool ? ledger.balances.get(pool.id)! : 0);
  let players;
  if (target.mode === 'START') {
    requireState(draft?.state === 'PREPARATION' && !draft.payload.startExecutionPlan && game.startingLimitCents !== null &&
      roster.length >= 2 && roster.length <= 12, 'VALIDATION_FAILED', 'Solver requires a complete preparation draft');
    players = roster.map(({ playerId }) => {
      const offer = draft.payload.fundingProposals.find(row => row.playerId === playerId);
      const reserve = reserves.get(playerId);
      requireState(offer && offer.proposedCashCents !== null && reserve !== undefined, 'VALIDATION_FAILED', 'Missing opening funding');
      const targetCents = Number(BigInt(game.startingLimitCents!) < BigInt(reserve) + BigInt(offer.proposedCashCents) ?
        BigInt(game.startingLimitCents!) : BigInt(reserve) + BigInt(offer.proposedCashCents));
      requireState(targetCents > 0 && (offer.proposedTargetCents === null || offer.proposedTargetCents === targetCents),
        'VALIDATION_FAILED', 'Opening target differs from funding');
      return { playerId, targetCents };
    });
  } else {
    const participant = roster.find(row => row.id === target.participantId);
    requireState(participant && Number.isSafeInteger(target.targetCents) && target.targetCents > 0 && target.targetCents <= 10000000 &&
      (target.source === 'CASH' || (reserves.get(participant.playerId) ?? 0) >= target.targetCents),
    'VALIDATION_FAILED', 'Invalid rebuy funding');
    players = [{ playerId: participant.playerId, targetCents: target.targetCents }];
  }
  requireState(players.reduce((total, player) => total + player.targetCents, 0) <= limit,
    'VALIDATION_FAILED', 'Allocation exceeds the approved pool limit');
  const input = await allocationInput({ root, game, draft, request: { commandId: requestId }, gameSet: () => snapshot.set,
    setting: key => snapshot.settings.find(row => row.key === key),
    chips: () => projectChips(snapshot.sets, snapshot.movements, snapshot.intents) }, target.mode, players, '5.0.0');
  const after = await inspect(db);
  requireState(after.stage === 'FINAL' && same(root, after.root) && Date.parse(root.lease!.expiresAt) > Date.now(),
    'REVISION_CONFLICT', 'Allocation context changed before publication');
  return input;
}
