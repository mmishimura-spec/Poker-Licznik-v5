import { stockInitialized } from './controls';
import { projectChips } from '../finance/chips';
import { validateLedger } from '../finance/ledger';
import { requireState } from '../storage/internal/schema';
import type { Stores } from '../storage/internal/schema';

// UX-32: one player order everywhere in the view — the player list order (Polish collation, then identity).
const collator = new Intl.Collator('pl');
const byName = (a: string, b: string, x: string, y: string) => collator.compare(a, b) || (x < y ? -1 : x > y ? 1 : 0);

export async function readWorkspace(db: Stores) {
  const names = ['metadata', 'players', 'accounts', 'games', 'gameParticipants', 'gameDrafts', 'settings', 'chipSets',
    'chipMovements', 'operationIntents', 'ledgerTransactions', 'ledgerEntries', 'cashReconciliations',
    'chipInventories', 'gameRevisions', 'backupHistory'] as const;
  return db.main.transaction('r', names.map(name => db.main.getStore(name)), async () => {
    const [root, players, accounts, games, participants, drafts, settings, sets, movements, intents, transactions, entries,
      controls, inventories, revisions, backups] = await Promise.all([
      db.main.getStore('metadata').get('ROOT'), db.main.getStore('players').toArray(), db.main.getStore('accounts').toArray(),
      db.main.getStore('games').toArray(), db.main.getStore('gameParticipants').toArray(), db.main.getStore('gameDrafts').toArray(),
      db.main.getStore('settings').toArray(), db.main.getStore('chipSets').toArray(), db.main.getStore('chipMovements').toArray(),
      db.main.getStore('operationIntents').toArray(), db.main.getStore('ledgerTransactions').toArray(),
      db.main.getStore('ledgerEntries').toArray(), db.main.getStore('cashReconciliations').toArray(),
      db.main.getStore('chipInventories').toArray(), db.main.getStore('gameRevisions').toArray(), db.main.getStore('backupHistory').toArray(),
    ]);
    if (!root) return null;
    const game = games.find(row => row.id === root.activeGameId);
    const draft = drafts.find(row => row.draftId === root.activeDraftId);
    const intent = intents.find(row => row.id === root.activeOperationIntentId);
    requireState((root.activeGameId === null || game) && (root.activeDraftId === null || draft) &&
      (root.activeOperationIntentId === null || intent), 'DATA_INVALID', 'Workspace has a dangling reference');
    const ledger = validateLedger({ accounts, transactions, entries, playerIds: new Set(players.map(row => row.id)),
      liveSessions: new Set(games.filter(row => row.origin === 'OPERATIONAL' && row.status !== 'COMPLETED').map(row => row.sessionId)) });
    const activeVersion = settings.find(row => row.key === 'chips.activeChipSetVersionId')?.value;
    const set = sets.find(row => row.id === (game && game.status !== 'COMPLETED' ? game.chipSetVersionId : activeVersion));
    const chips = projectChips(sets, movements, intents);
    const colors = set?.colors.filter(row => row.status === 'ACTIVE').map(color => ({ ...color,
      stock: chips.stock(set.chipSetId, color.colorId), onTable: game ? chips.sessionCount(game.sessionId, color.colorId) : 0,
    })) ?? [];
    const scope = <T extends { dataGenerationId: string }>(rows: T[]) =>
      rows.filter(row => row.dataGenerationId === root.dataGenerationId);
    players.sort((a, b) => byName(a.displayName, b.displayName, a.id, b.id));
    const playerName = (playerId: string, fallback: string) => players.find(row => row.id === playerId)?.displayName ?? fallback;
    return { root, players, games, game, draft, intent, settings, set, colors, revisions, backups,
      initialStockConfirmed: !!set && stockInitialized(set, sets, movements, inventories),
      roster: participants.filter(row => row.gameId === game?.id).sort((a, b) => byName(playerName(a.playerId, a.playerNameSnapshot),
        playerName(b.playerId, b.playerNameSnapshot), a.id, b.id)),
      intents: intents.filter(row => row.sessionId === game?.sessionId), cash: ledger.cash,
      pool: accounts.find(row => row.type === 'GAME_POOL' && row.ownerId === game?.sessionId),
      balances: ledger.balances, controls: scope(controls), inventories: scope(inventories),
      reserves: new Map(accounts.filter(row => row.type === 'PLAYER_RESERVE').map(row => [row.ownerId, ledger.balances.get(row.id) ?? 0])),
    };
  });
}
