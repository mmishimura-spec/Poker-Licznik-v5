import Dexie from 'dexie';
import { cutoverPreOpening } from '../../app/storage/internal/cutover';
import { stores as layout, localStores } from '../../app/storage/internal/layout';
import { encodeSetupBackup } from '../../app/backup/setup';
import { makePlayer } from '../../app/game/players';
import "./game-harness";
// Served only by the local development server. This file is not a Vite build entry.
import { contractSchemas } from '../../app/contracts';
import type { AuditEvent, CommandEnvelope } from '../../app/contracts';
import { advance, rootToken, revisions } from '../../app/storage/internal/guards';
import type { Preflight, RootToken } from '../../app/storage/internal/guards';
import { localKey, openStores, parseRecord, requireState, StorageError, tableNames } from '../../app/storage/internal/schema';
import type { Binding, Context, Environment, Installation, Root, Stores } from '../../app/storage/internal/schema';
import { authorityOf, readRoot, same, scopeFor } from '../../app/storage/internal/state';
import { advanceTransition, cancelBootstrap, inspect, reserveInstallation } from '../../app/storage/internal/transition';
import type { TransitionAdapter } from '../../app/storage/internal/transition';
import { commandHash, createInternalWriter } from '../../app/storage/internal/writer';
import type { InternalRules } from '../../app/storage/internal/writer';
import { financialCommands, seedFinancial } from './financial-harness';
import fixtureText from '../app/.synthetic-contract-fixtures.json?raw';

const source: { records: Record<string, Record<string, unknown>>; commands: Record<string, unknown> } = JSON.parse(fixtureText);

const stamp = '2026-12-04T10:00:00Z';
const hash = '0'.repeat(64);
const fixtureId = (id: number) => contractSchemas.U.parse(`00000000-0000-4000-8000-${id.toString(16).padStart(12, '0')}`);
const actor = fixtureId(500);
const installation = fixtureId(100);
const database = fixtureId(101);
const generation = fixtureId(102);
const gameId = fixtureId(303);
const draftId = fixtureId(304);

function aRoot(context: Context, changes: Partial<Root> = {}): Root {
  const { lease, writerFencingToken, ...record } = contractSchemas.metadata.parse(source.records.metadata);
  void [lease, writerFencingToken];
  return contractSchemas.MetadataV3.parse({
    ...record, ...context, schemaVersion: 3,
    activeBuild: { buildId: hash, environment: context.environment, maxSchemaVersion: 3, minSchemaVersion: 3, version: '5.0.0' },
    activeDraftId: null, activeGameId: null, activeOperationIntentId: null,
    businessRevision: 1, recoveryRevision: 1, technicalRevision: 1,
    pendingMigrationId: null, lastRestoreId: null, lastWrite: null, appProcess: null,
    safetyGates: { cashCheckRequired: false, chipInventoryRequired: false, locks: [] },
    transition: null,
    ...changes,
  });
}

function activeContext(): Context {
  return {
    authorityStatus: 'ACTIVE', installationId: installation, databaseId: database,
    dataGenerationId: generation, authorityEpoch: 1, environment: 'TEST',
    recoveryAuthorityBinding: null,
  };
}

function assignedLocal(context: Context): Installation {
  return {
    recordVersion: 2, revision: 1, context, transition: null, lastCompletedTransitionId: null,
  };
}

let db: Stores | undefined;
async function opened() {
  db ??= await openStores('TEST');
  return db;
}

async function current() {
  const root = await readRoot(await opened());
  requireState(root, 'DATA_INVALID', 'Expected synthetic ROOT');
  return root;
}

function status(error: unknown) {
  return error instanceof StorageError ? error.code : String(error);
}

async function attempt<T>(action: () => Promise<T>): Promise<{ result: T } | { error: string }> {
  try {
    return { result: await action() };
  } catch (error) {
    return { error: status(error) };
  }
}

async function seed(variant: 'active' | 'no-local' | 'no-root' | 'mismatch' | 'blocked' | 'overflow' | 'draft' | 'dangling') {
  const db = await opened();
  const context = activeContext();
  if (variant !== 'no-local' && variant !== 'no-root') {
    await db.local.installation.add(assignedLocal(variant === 'mismatch' ? { ...context, authorityEpoch: 2 } : context), localKey);
  }
  if (variant === 'no-root') {
    await db.main.getStore('players').add(parseRecord('players', { ...source.records.players, id: fixtureId(103) }));
    return;
  }
  const changes: Partial<Root> = variant === 'overflow' ? {
    businessRevision: Number.MAX_SAFE_INTEGER, recoveryRevision: Number.MAX_SAFE_INTEGER,
    technicalRevision: Number.MAX_SAFE_INTEGER,
  } : {};
  if (variant === 'blocked') changes.safetyGates = { cashCheckRequired: true, chipInventoryRequired: false, locks: [] };
  if (variant === 'dangling') changes.activeDraftId = draftId;
  if (variant === 'draft') {
    await db.main.getStore('games').add(parseRecord('games', { ...source.records.games, id: gameId, sessionId: fixtureId(305) }));
    await db.main.getStore('gameDrafts').add(parseRecord('gameDrafts', {
      ...source.records.gameDrafts, gameId, draftId, lastWrite: null, draftRevision: 1, baseBusinessRevision: 1,
    }));
    changes.activeDraftId = draftId;
    changes.activeGameId = gameId;
  }
  await db.main.getStore('metadata').add(aRoot(context, changes));
  await db.main.getStore('settings').add(parseRecord('settings', {
    key: 'ui.theme', value: 'LIGHT', valueSchemaVersion: 1, revision: 1, updatedAt: stamp, lastWrite: null,
  }));
}

const rules: InternalRules = {
  PLAYER_CREATE: {
    tables: ['players'],
    effect: 'B',
    receipt: { kind: 'STANDARD', action: 'PLAYER_CREATED' },
    addresses: () => [],
    plan: (command) => {
      const payload = contractSchemas.Command_PLAYER_CREATE.parse(command.payload);
      const record = parseRecord('players', {
        id: payload.playerId, status: 'ACTIVE', archivedAt: null, displayName: payload.displayName,
        normalizedName: payload.displayName.toLowerCase(), createdAt: stamp, updatedAt: stamp, revision: 1,
      });
      return {
        mutations: [{ table: 'players', mode: 'add', record }],
        audit: { id: command.commandId, payload: { action: 'PLAYER_CREATED', name: record.displayName, playerId: record.id },
          playerId: record.id, sessionId: null },
      };
    },
  },
  SETTING_CHANGE: {
    tables: ['settings'],
    effect: 'T',
    receipt: {
      kind: 'CAS_ONLY',
      target: () => ({ table: 'settings', key: 'ui.theme' }),
      matches: (command, read) => command.payload.type === 'SETTING_CHANGE' && command.payload.key === 'ui.theme' &&
        read('settings', command.payload.key)?.value === command.payload.value,
    },
    addresses: () => [{ table: 'settings', key: 'ui.theme' }],
    plan: (command, read) => {
      const record = read('settings', 'ui.theme');
      requireState(record && command.payload.type === 'SETTING_CHANGE' && command.payload.key === 'ui.theme',
        'VALIDATION_FAILED', 'Setting outside synthetic harness');
      if (record.value === command.payload.value) return undefined;
      return { mutations: [{ table: 'settings', mode: 'replace', record: parseRecord('settings', {
        ...record, revision: record.revision + 1, value: command.payload.value,
      }) }] };
    },
  },
  DRAFT_SAVE_PREPARATION: {
    tables: ['gameDrafts'],
    effect: 'R',
    receipt: {
      kind: 'CAS_ONLY', target: () => ({ table: 'gameDrafts', key: gameId }),
      matches: (command, read) => command.payload.type === 'DRAFT_SAVE_PREPARATION' &&
        same(read('gameDrafts', gameId)?.payload, command.payload.draft),
    },
    addresses: () => [{ table: 'gameDrafts', key: gameId }],
    plan: (command, read) => {
      const record = read('gameDrafts', gameId);
      requireState(record && command.payload.type === 'DRAFT_SAVE_PREPARATION', 'VALIDATION_FAILED', 'Wrong draft');
      return { mutations: [{ table: 'gameDrafts', mode: 'replace', record: parseRecord('gameDrafts', {
        ...record, draftRevision: record.draftRevision + 1, payload: command.payload.draft,
      }) }] };
    },
  },
};

async function signed(input: unknown): Promise<CommandEnvelope> {
  const command = contractSchemas.CommandEnvelopeV2.parse(input);
  return { ...command, commandHash: await commandHash(command) };
}

async function prepare(kind: 'player' | 'theme' | 'draft', index: number, option?: string) {
  const store = await opened();
  const root = await current();
  const expected = rootToken(root);
  const draft = kind === 'draft' ? await store.main.getStore('gameDrafts').get(gameId) : undefined;
  const setting = await store.main.getStore('settings').get('ui.theme');
  const payload = kind === 'player' ? {
    type: 'PLAYER_CREATE', playerId: fixtureId(index + 3000), displayName: option ?? `Syntetyczny ${index}`,
  } : kind === 'theme' ? {
    type: 'SETTING_CHANGE', key: 'ui.theme', value: option ?? 'DARK', expectedSettingRevision: setting?.revision ?? 0,
  } : {
    type: 'DRAFT_SAVE_PREPARATION', sessionId: fixtureId(305),
    draft: { ...draft?.payload, gameDate: '2026-12-05' },
  };
  const authority = {
    databaseId: root.databaseId, installationId: root.installationId, dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch, environment: root.environment,
  };
  const command = await signed({
    contractVersion: 2, commandId: fixtureId(index + 1000), commandHash: hash,
    idempotencyKey: `test-${index}`, issuedAt: stamp, authority, payload,
    revisions: { expectedBusinessRevision: root.businessRevision, expectedDraftId: draft?.draftId ?? null,
      expectedDraftRevision: draft?.draftRevision ?? null, expectedIntentRevision: null },
  });
  return { command, expected };
}

type Prepared = Awaited<ReturnType<typeof prepare>>;

async function execute(prepared: Prepared, fault?: 'abort' | 'quota' | 'preflight' | 'empty', preflight?: Preflight) {
  const store = await opened();
  const hypothetical = fault === 'preflight' && rules.PLAYER_CREATE ?
    { ...rules, PLAYER_CREATE: { ...rules.PLAYER_CREATE, requiresPreflight: true } } : fault === 'empty' ? {} : rules;
  const hook = () => {
    throw new DOMException('Controlled failure during audit append after record write', fault === 'quota' ? 'QuotaExceededError' : 'AbortError');
  };
  if (fault === 'abort' || fault === 'quota') store.main.getStore('auditEvents').hook('creating').subscribe(hook);
  try {
    return await attempt(() => createInternalWriter(store, hypothetical)({
      ...prepared, ...(preflight && { preflight }),
    }));
  } finally {
    if (fault === 'abort' || fault === 'quota') store.main.getStore('auditEvents').hook('creating').unsubscribe(hook);
  }
}

async function preparation(kind: 'INITIALIZE' | 'RESTORE', number = 1) {
  const store = await opened();
  const state = await inspect(store);
  requireState(state.local, 'DATA_INVALID', 'Expected synthetic LOCAL');
  const id = fixtureId(600 + number);
  const backupId = fixtureId(700 + number);
  const to = kind === 'INITIALIZE' ? activeContext() : contractSchemas.AuthorityContext.parse({
    ...state.local.context, databaseId: database, dataGenerationId: fixtureId(800 + number),
    authorityEpoch: state.local.context.authorityEpoch + 1, authorityStatus: 'RECOVERY_PENDING',
    recoveryAuthorityBinding: { reason: 'RESTORE', restoreId: id, backupId, checksum: hash, newGenerationId: fixtureId(800 + number) },
  });
  const from = state.local.context;
  const payload = kind === 'INITIALIZE' ? source.commands.OPENING_BALANCE : {
    type: 'RESTORE', mode: 'STANDARD', backupId, checksum: hash, reason: 'Syntetyczna próba granicy zapisu',
  };
  const authority = {
    databaseId: from.databaseId, installationId: from.installationId,
    dataGenerationId: from.dataGenerationId, authorityEpoch: from.authorityEpoch, environment: from.environment,
    ...(!state.root && { authorityStatus: 'UNASSIGNED' }),
  };
  const command = await signed({
    contractVersion: 2, commandId: fixtureId(900 + number), commandHash: hash, idempotencyKey: `transition-${number}`, issuedAt: stamp,
    authority, payload, ...(!state.root && { expectedLocalRevision: state.local.revision }),
    revisions: { expectedBusinessRevision: state.root?.businessRevision ?? null, expectedDraftId: null,
      expectedDraftRevision: null, expectedIntentRevision: null },
  });
  const binding: Binding = {
    transitionId: id, commandId: command.commandId, commandKey: command.idempotencyKey, commandHash: command.commandHash,
    kind, from, to, sourceBackupId: kind === 'RESTORE' ? backupId : null,
    frozenChecksum: kind === 'RESTORE' ? hash : null, acceptedLocalRevision: state.root ? null : state.local.revision,
    protectedBranch: state.root ? {
      backupId: fixtureId(1900 + number), databaseId: state.root.databaseId,
      sourceInstallationId: state.root.installationId, dataGenerationId: state.root.dataGenerationId,
      environment: state.root.environment, schemaVersion: state.root.schemaVersion,
      businessRevision: state.root.businessRevision, recoveryRevision: state.root.recoveryRevision, checksum: hash,
    } : null,
    createdAt: stamp,
  };
  return { command, binding };
}

type PreparedTransition = Awaited<ReturnType<typeof preparation>>;

function stageEvent(root: Root, binding: Binding, main?: AuditEvent) {
  const step = main ? 'FINAL' : 'MAIN_COMMITTED';
  const id = crypto.randomUUID();
  const { transitionId } = binding;
  const payload = binding.kind === 'INITIALIZE' ? {
    action: main ? 'DATABASE_INITIALIZED' : 'OPENING_BALANCE_COMMITTED',
    cashReconciliationId: fixtureId(750), ledger: { balanceChanges: [], transactionIds: [] },
    transitionId, transitionStage: step, ...(main && { chipInventoryId: fixtureId(751) }),
  } : {
    action: 'RESTORE_COMPLETED', mode: 'STANDARD', checksum: binding.frozenChecksum,
    restoreId: transitionId, transitionId, transitionStage: step,
    sourceBackupId: binding.sourceBackupId, previousBranchBackupId: binding.protectedBranch?.backupId ?? null,
    newGenerationId: binding.to.dataGenerationId, previousGenerationId: binding.from.dataGenerationId,
  };
  return contractSchemas.AuditEventV1.parse({
    id, eventSchemaVersion: 1, eventKey: id,
    eventType: binding.kind === 'RESTORE' ? 'RESTORE_STATUS_CHANGED' : 'DATABASE_INITIALIZED',
    databaseId: root.databaseId, installationId: root.installationId, dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch, businessRevision: root.businessRevision, technicalRevision: root.technicalRevision,
    sequenceInCommit: 0, correlationId: binding.commandId, occurredAt: stamp,
    sessionId: null, playerId: null, operationIntentId: null, payload,
    transitionIndexId: transitionId, transitionIndexStage: step,
    ...(!main && { requestScope: scopeFor(binding.from.installationId, binding.from.dataGenerationId), requestKey: binding.commandKey }),
    receipt: {
      kind: 'TRANSITION', transitionId, transitionStage: step, commandId: binding.commandId, commandKey: binding.commandKey,
      commandHash: binding.commandHash, requestInstallationId: binding.from.installationId,
      requestGenerationId: binding.from.dataGenerationId, committedGenerationId: root.dataGenerationId,
      ...revisions(root), committedAt: stamp, mainEventId: main?.id ?? null,
    },
  });
}

async function transition(prepared: PreparedTransition, options?: { root?: RootToken | null; localRevision?: number; failMain?: boolean }) {
  const store = await opened();
  const state = await inspect(store);
  const adapter: TransitionAdapter = {
    main: (root, binding) => {
      if (options?.failMain) throw new DOMException('Controlled MAIN abort', 'AbortError');
      const next = aRoot(binding.to, root ? {
        ...revisions(advance(root, 'R', Date.now())),
        safetyGates: { cashCheckRequired: true, chipInventoryRequired: true, locks: [] },
      } : {});
      return { root: next, event: stageEvent(next, binding) };
    },
    final: (root, main) => stageEvent(root, prepared.binding, main),
  };
  const expected = options && 'root' in options ? options.root ?? null : state.root ? rootToken(state.root) : null;
  return attempt(() => advanceTransition(store, prepared.binding, prepared.command, expected,
    options?.localRevision ?? state.local!.revision, adapter));
}

export const scenario = {
  financial: financialCommands(opened, current, signed, actor, source.commands.CASH_CONTROL_RESOLVE),
  seedFinancial: async () => {
    await seed('active');
    await seedFinancial(await opened(), source.records.operationIntents!, await current());
  },
  seed, prepare, execute, signed, preparation, transition,
  cutoverEvidence: async () => {
    const name = 'poker-licznik-v5-test';
    const oldMain = new Dexie(name);
    oldMain.version(1).stores(layout);
    const oldLocal = new Dexie(name + '-local');
    oldLocal.version(1).stores(localStores);
    const setup = { players: [makePlayer(actor, 'Syntetyczny V1', stamp)], chipSet: null };
    await oldMain.table('players').bulkAdd(setup.players);
    await oldLocal.table('installation').put({ recordVersion: 1, revision: 1,
      context: { environment: 'TEST', authorityStatus: 'UNASSIGNED', authorityEpoch: 0,
        installationId: installation, databaseId: null, dataGenerationId: null, recoveryAuthorityBinding: null },
      lastCompletedTransitionId: null, transition: null }, localKey);
    oldMain.close();
    oldLocal.close();
    const file = new File([await encodeSetupBackup(setup, 'TEST')], 'config.json');
    const before = await attempt(() => openStores('TEST'));
    const wrongFile = new File([await encodeSetupBackup({ ...setup, players: [] }, 'TEST')], 'wrong.json');
    const wrong = await attempt(() => cutoverPreOpening(wrongFile));
    const original = IDBFactory.prototype.open;
    let interrupted;
    try {
      IDBFactory.prototype.open = function (db, version) {
        if (db === name + '-local' && version === 30) throw new DOMException('Injected cutover interrupt', 'AbortError');
        return original.call(this, db, version);
      };
      interrupted = await cutoverPreOpening(file).then(() => false, () => true);
    } finally { IDBFactory.prototype.open = original; }
    const mixed = await attempt(() => openStores('TEST'));
    await cutoverPreOpening(file);
    const next = await openStores('TEST');
    const players = await next.main.getStore('players').toArray();
    const local = await next.local.installation.get(localKey);
    const versions = [next.main.backendDB().version, next.local.backendDB().version];
    const financial = (await next.main.getStore('metadata').count()) + (await next.main.getStore('accounts').count());
    next.main.close();
    next.local.close();
    const retired = await new Promise<string>(resolve => {
      const open = indexedDB.open(name, 10);
      open.onerror = () => resolve(open.error!.name);
      open.onsuccess = () => { open.result.close(); resolve('OPENED'); };
    });
    return { before, wrong, interrupted, mixed, setup, players, local, versions, financial, retired };
  },
  hash: commandHash,
  reserve: async () => {
    const store = await opened();
    return attempt(() => reserveInstallation(store, installation));
  },
  cancel: async (prepared: PreparedTransition) => {
    const store = await opened();
    const state = await inspect(store);
    return attempt(() => cancelBootstrap(store, prepared.binding, state.local!.revision));
  },
  inspect: async () => attempt(async () => (await inspect(await opened())).stage),
  profile: async (environment: Environment) => attempt(() => openStores(environment).then(() => true)),
  snapshot: async () => {
    const store = await opened();
    return {
      data: await store.main.transaction('r', store.main.tables, async () =>
        Object.fromEntries(await Promise.all(tableNames.map(async (table) => [table, await store.main.getStore(table).toArray()])))),
      local: await store.local.installation.toArray(),
    };
  },
  layout: async () => {
    const store = await opened();
    return {
      main: Array.from(store.main.backendDB().objectStoreNames),
      local: Array.from(store.local.backendDB().objectStoreNames),
      indexes: Array.from(store.main.backendDB().transaction('auditEvents').objectStore('auditEvents').indexNames),
    };
  },
  // Direct manipulations are limited to synthetic fixtures, corruption or fault setup.
  patchRoot: async (variant: 'generation' | 'epoch' | 'version') => {
    const store = await opened();
    const root = await current();
    if (variant === 'generation') root.dataGenerationId = fixtureId(2000);
    if (variant === 'epoch') root.authorityEpoch += 1;
    await store.main.getStore('metadata').put(variant === 'version' ? { ...root, schemaVersion: 4 } as unknown as Root : root);
    await store.local.installation.put(assignedLocal(authorityOf(root)), localKey);
  },
  sparseAudit: async (index: number, revision: number) => {
    const store = await opened();
    const raw = { ...source.records.auditEvents };
    const id = fixtureId(4000 + index);
    const audit = parseRecord('auditEvents', { ...raw, id, eventKey: id, technicalRevision: revision, sequenceInCommit: 0 });
    return attempt(() => store.main.getStore('auditEvents').add(audit));
  },
  token: async () => rootToken(await current()),
  support: () => ({ indexedDB: typeof indexedDB.open, locks: typeof navigator.locks?.request }),
  disableLocks: () => Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined }),
  lockName: async () => (await opened()).lockName,
  close: () => { db?.main.close(); db?.local.close(); db = undefined; },
};

declare global {
  interface Window { dev02: typeof scenario }
}
window.dev02 = scenario;
