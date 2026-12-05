import canonicalize from 'canonicalize';
import { contractSchemas } from '../contracts';
import type { AuditEvent, TableName, TableRecord, Uuid } from '../contracts';
import { projectChips } from '../finance/chips';
import { FinanceError } from '../finance/exact';
import { validateFunding } from '../finance/funding';
import { validateLedger } from '../finance/ledger';
import { rootToken } from '../storage/internal/guards';
import type { Root, Stores } from '../storage/internal/schema';
import { parseRecord, requireState, StorageError } from '../storage/internal/schema';
import { same } from '../storage/internal/state';
import type { OrdinaryEnvelope, PlannedEffect, Rule } from '../storage/internal/writer';

export const tables = ['players', 'accounts', 'games', 'gameParticipants', 'gameRevisions', 'ledgerTransactions', 'ledgerEntries',
  'chipSets', 'chipMovements', 'gameDrafts', 'settings', 'operationIntents', 'cashReconciliations', 'chipInventories',
  'auditEvents'] as const satisfies readonly TableName[];
type Image = { [K in typeof tables[number]]: TableRecord<K>[] };

export const uuid = () => contractSchemas.U.parse(crypto.randomUUID());
export const nameKey = (name: string) => name.trim().normalize('NFC').toLowerCase();
export function verify(condition: unknown, detail: string): asserts condition {
  requireState(condition, 'VALIDATION_FAILED', detail);
}

export async function hashDomain(domain: string, value: unknown) {
  const serialized = canonicalize(value);
  verify(serialized, 'Cannot serialize a domain hash input');
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode('PL5:' + domain + ':1\n' + serialized))),
  (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export class GameContext {
  readonly game: TableRecord<'games'> | undefined;
  readonly draft: TableRecord<'gameDrafts'> | undefined;
  readonly status: 'READY' | 'CORRECTION' | TableRecord<'games'>['status'];
  readonly stamp: string;

  constructor(readonly request: OrdinaryEnvelope, readonly root: Root, readonly data: Image, now: number) {
    this.stamp = new Date(now).toISOString();
    this.game = data.games.find((row) => row.id === root.activeGameId);
    this.draft = data.gameDrafts.find((row) => row.draftId === root.activeDraftId);
    this.status = this.draft?.state === 'CORRECTION' ? 'CORRECTION' : this.game?.status ?? 'READY';
  }

  requireStatus(...statuses: GameContext['status'][]) {
    requireState(statuses.includes(this.status), 'AUTHORITY_DENIED', 'Command not allowed in current game state');
  }

  session(id: Uuid, ...statuses: GameContext['status'][]) {
    this.requireStatus(...statuses);
    verify(this.game?.sessionId === id, 'Incorrect active session');
    return this.game;
  }

  activeDraft<T extends TableRecord<'gameDrafts'>['state']>(state: T) {
    const draft = this.draft;
    requireState(draft?.state === state && this.request.revisions.expectedDraftId === draft.draftId &&
      this.request.revisions.expectedDraftRevision === draft.draftRevision, 'REVISION_CONFLICT', 'Current draft CAS required');
    return draft as Extract<TableRecord<'gameDrafts'>, { state: T }>;
  }

  roster(game = this.game) {
    return this.data.gameParticipants.filter((row) => row.gameId === game?.id);
  }

  setting(key: TableRecord<'settings'>['key']) {
    return this.data.settings.find((row) => row.key === key);
  }

  activeSet() {
    const active = this.setting('chips.activeChipSetVersionId');
    const set = this.data.chipSets.find((row) => row.id === active?.value);
    verify(set, 'Missing active chip set');
    return set;
  }

  gameSet() {
    const set = this.data.chipSets.find((row) => row.id === this.game?.chipSetVersionId);
    verify(set && same(this.game?.chipSetSnapshot, GameContext.freezeSet(set)), 'Invalid frozen set');
    return set;
  }

  static freezeSet(set: TableRecord<'chipSets'>) {
    return { chipSetId: set.chipSetId, chipSetVersionId: set.id, configurationHash: set.configurationHash, colors: set.colors };
  }

  ledger(liveSessions = new Set(this.data.games.filter((game) =>
    game.origin === 'OPERATIONAL' && game.status !== 'COMPLETED').map(({ sessionId }) => sessionId))) {
    return validateLedger({ accounts: this.data.accounts, transactions: this.data.ledgerTransactions,
      entries: this.data.ledgerEntries, liveSessions, playerIds: new Set(this.data.players.map((row) => row.id)) });
  }

  chips() {
    return projectChips(this.data.chipSets, this.data.chipMovements, this.data.operationIntents);
  }

  funding() {
    return validateFunding(this.ledger(), this.data.ledgerTransactions, this.data.chipMovements,
      this.data.operationIntents, this.data.gameRevisions, this.data.auditEvents);
  }

  account(type: 'CASH' | 'PLAYER_RESERVE' | 'GAME_POOL', owner: Uuid | null) {
    const account = this.data.accounts.find((row) => row.type === type && row.ownerId === owner);
    verify(account?.status === 'ACTIVE', 'Account is missing or closed');
    return account.id;
  }

  activeIntent(id: Uuid) {
    const intent = this.data.operationIntents.find((row) => row.id === id);
    verify(intent?.activeSlot === 'ACTIVE' && this.root.activeOperationIntentId === id, 'Wrong active intent');
    requireState(intent.operationType !== 'CASH_CONTROL_RESOLVE' || intent.payload.kind !== 'CASH_CONTROL_RESOLVE' ||
      intent.payload.cause !== 'CR08', 'AUTHORITY_DENIED', 'DEC-575 prohibits physical recovery of an unproven foreign cash return');
    return intent;
  }

  audit(payload: AuditEvent['payload'], options: { id?: Uuid; session?: Uuid | null; player?: Uuid | null; intent?: Uuid } = {}) {
    return { id: options.id ?? this.request.commandId, payload, sessionId: options.session === undefined ? this.game?.sessionId ?? null : options.session,
      playerId: options.player ?? null, ...(options.intent && { operationIntentId: options.intent }) };
  }
}

export function gameRule(effect: Rule['effect'], receipt: Rule['receipt'],
  run: (context: GameContext) => PlannedEffect | undefined | Promise<PlannedEffect | undefined>, options: Partial<Rule> & { readTables?: readonly (typeof tables)[number][] } = {}): Rule {
  const { readTables = tables, ...rule } = options;
  return {
    tables, effect, receipt, addresses: () => [], plan: () => undefined, ...rule,
    async compile(request, db: Stores, root, now) {
      const data = await db.main.transaction('r', [db.main.getStore('metadata'), ...readTables.map((table) => db.main.getStore(table))], async () => {
        const current = await db.main.getStore('metadata').get('ROOT');
        requireState(current && same(rootToken(root), rootToken(current)), 'REVISION_CONFLICT', 'Changed during command preparation');
        return Object.fromEntries(await Promise.all(tables.map(async (table) => [
          table, readTables.includes(table) ? (await db.main.getStore(table).toArray()).map((record) => parseRecord(table, record)) : [],
        ]))) as Image;
      });
      requireState(!data.operationIntents.some((intent) =>
        intent.id === root.activeOperationIntentId && intent.payload.kind === 'CORRECTION'),
      'AUTHORITY_DENIED', 'Unsupported historical correction intent remains locked');
      try {
        return await run(new GameContext(request, root, data, now));
      } catch (error) {
        if (error instanceof FinanceError) throw new StorageError('VALIDATION_FAILED', error.message, { cause: error });
        throw error;
      }
    },
  };
}

export const standard = (action: AuditEvent['payload']['action']) => ({ kind: 'STANDARD' as const, action });
