import canonicalize from 'canonicalize';
import { financialReads, financialWrites, validateFinancialCommit } from './financial';
import { auditTypeByAction, contractSchemas } from '../../contracts';
import type { AuditEvent, CommandEnvelope, CommandName, TableName, TableRecord, Uuid } from '../../contracts';
import { advance, locked, requirePreflight, requireRootCas, revisions, rootToken, writeTransaction } from './guards';
import type { Effect, Preflight, RootToken } from './guards';
import { parseRecord, requireState, rowKey } from './schema';
import type { Installation, Root, Stores } from './schema';
import { assertUnusedCommandId, authorityOf, checkReceipt, checkRootReferences, nextRevision, readLocal, readRoot, same, scopeFor } from './state';

export type OrdinaryEnvelope = Extract<CommandEnvelope, { authority: { fencingToken: number } }>;
type Address = { table: TableName; key: string };
export type Mutation = {
  [N in Exclude<TableName, 'metadata' | 'auditEvents'>]: {
    table: N;
    mode: 'add' | 'replace';
    record: TableRecord<N>;
  }
}[Exclude<TableName, 'metadata' | 'auditEvents'>] | { table: 'games' | 'gameDrafts' | 'gameParticipants'; mode: 'delete'; key: string };
export type ReadSet = <N extends TableName>(table: N, key: string) => TableRecord<N> | undefined;
type MarkerAddress = { table: 'settings' | 'gameDrafts' | 'metadata'; key: string };
type Outcome = NonNullable<Extract<AuditEvent['receipt'], { kind: 'STANDARD' }>>['outcome'];
export type AuditTemplate = { operationIntentId?: Uuid; id: Uuid; payload: AuditEvent['payload']; sessionId: Uuid | null; playerId: Uuid | null };

export interface PlannedEffect {
  mutations: readonly Mutation[];
  audit?: AuditTemplate;
  companions?: readonly AuditTemplate[];
  phase?: 'NON_PHYSICAL' | 'PREPARED' | 'PHYSICAL_CONFIRMED' | 'FINAL';
  outcome?: Outcome;
  capacityRecords?: readonly unknown[];
  futureReserveBytes?: number;
  additionalEffects?: readonly Effect[];
  effect?: Effect;
  rootPatch?: Partial<Pick<Root, 'activeGameId' | 'activeDraftId' | 'activeOperationIntentId' | 'nextGameNumber' | 'safetyGates'>>;
}

export interface Rule {
  readonly intent?: 'ACTIVE';
  readonly control?: 'CASH' | 'CHIP';
  readonly receiptActions?: readonly AuditEvent['payload']['action'][];
  compile?: (request: OrdinaryEnvelope, db: Stores, root: Root, now: number) => Promise<PlannedEffect | undefined>;
  readonly tables: readonly TableName[];
  readonly effect: Effect;
  readonly receipt: { kind: 'STANDARD'; action: AuditEvent['payload']['action'] } |
    { kind: 'CAS_ONLY'; target: (request: OrdinaryEnvelope, root: Root) => MarkerAddress;
      matches: (request: OrdinaryEnvelope, persisted: ReadSet) => boolean };
  readonly requiresPreflight?: boolean;
  addresses: (request: OrdinaryEnvelope, root: Root) => readonly Address[];
  plan: (request: OrdinaryEnvelope, persisted: ReadSet, root: Root) => PlannedEffect | undefined;
}

export type InternalRules = Readonly<Partial<Record<CommandName, Rule>>>;
const replaceable = new Set<TableName>(['players', 'accounts', 'games', 'gameParticipants', 'gameDrafts', 'settings', 'operationIntents',
  'cashReconciliations', 'chipInventories', 'migrationHistory', 'backupHistory', 'deviceTransfers']);

export async function commandHash(request: CommandEnvelope): Promise<string> {
  const { type, ...payload } = request.payload;
  const bootstrap = 'expectedLocalRevision' in request;
  const document = bootstrap
    ? { contractVersion: request.contractVersion, type, payload, authority: request.authority,
        expectedLocalRevision: request.expectedLocalRevision }
    : { contractVersion: request.contractVersion, type, payload };
  const encoded = canonicalize(document);
  requireState(encoded, 'VALIDATION_FAILED', 'Unserializable command');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`PL5:COMMAND:1\n${encoded}`));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function activeContext(root: Root | undefined, local: Installation | undefined): asserts root is Root {
  requireState(root && local && !root.transition && !local.transition && !root.pendingMigrationId && !root.appProcess &&
    root.authorityStatus === 'ACTIVE' && same(authorityOf(root), local.context),
  'AUTHORITY_DENIED', 'ROOT/LOCAL not authorized for ordinary writes');
}

export function takeLease(db: Stores, expected: RootToken, owner: Uuid, durationMs: number) {
  requireState(contractSchemas.U.safeParse(owner).success && Number.isSafeInteger(durationMs) && durationMs > 0,
    'VALIDATION_FAILED', 'Invalid lease request');
  return locked(db, false, () => writeTransaction(async () => {
    const local = await readLocal(db);
    return db.main.transaction('rw', db.main.getStore('metadata'), async () => {
      const root = await readRoot(db);
      activeContext(root, local);
      requireRootCas(root, expected);
      const now = Date.now();
      requireState(!root.lease || root.lease.ownerId === owner || Date.parse(root.lease.expiresAt) <= now,
        'AUTHORITY_DENIED', 'Writer lease is held');
      const liveOwner = root.lease?.ownerId === owner && Date.parse(root.lease.expiresAt) > now;
      const fencingToken = liveOwner ? root.writerFencingToken : nextRevision(root.writerFencingToken);
      const next = parseRecord('metadata', {
        ...advance(root, 'T', now), writerFencingToken: fencingToken,
        lease: { ownerId: owner, fencingToken, expiresAt: new Date(now + durationMs).toISOString() },
      });
      await db.main.getStore('metadata').put(next);
      return rootToken(next);
    });
  }));
}

function authorize(root: Root, request: OrdinaryEnvelope, owner: Uuid, now: number) {
  const a = request.authority;
  requireState(root.dataGenerationId === a.dataGenerationId, 'GENERATION_MISMATCH', 'Old generation');
  requireState(root.writerFencingToken === a.fencingToken, 'FENCING_TOKEN_MISMATCH', 'Old fence');
  requireState(root.lease?.ownerId === owner && Date.parse(root.lease.expiresAt) > now &&
    root.authorityEpoch === a.authorityEpoch && root.environment === a.environment &&
    root.installationId === a.installationId && root.databaseId === a.databaseId, 'AUTHORITY_DENIED', 'Wrong writer authority');
}

function authorizeEffect(root: Root, rule: Rule) {
  const cash = rule.control === 'CASH';
  const chip = rule.control === 'CHIP';
  const intent = rule.intent === 'ACTIVE';
  requireState((!root.safetyGates.cashCheckRequired || cash || intent) &&
    (!root.safetyGates.chipInventoryRequired || chip || intent || cash) &&
    root.safetyGates.locks.every(({ lock }) => (intent && lock === 'RECOVERY_REQUIRED') ||
      ((cash || intent) && (lock === 'CASH_PENDING' || lock === 'CASH_MISMATCH'))),
  'AUTHORITY_DENIED', 'Safety gates prevent this command');

}

async function lookup(db: Stores, root: Root, request: OrdinaryEnvelope): Promise<AuditEvent | undefined> {
  const audit = db.main.getStore('auditEvents');
  const scope = scopeFor(root.installationId, root.dataGenerationId);
  const event = await audit.where('[requestScope+requestKey]').equals([scope, request.idempotencyKey]).first();
  if (event) {
    const verified = parseRecord('auditEvents', event);
    checkReceipt(verified);
    requireState(verified.receipt?.kind === 'STANDARD' && verified.receipt.commandId === request.commandId &&
      verified.receipt.commandHash === request.commandHash && verified.databaseId === root.databaseId &&
      verified.installationId === root.installationId && verified.dataGenerationId === root.dataGenerationId &&
      verified.technicalRevision <= root.technicalRevision, 'IDEMPOTENCY_CONFLICT', 'Request already recorded with different identity');
    return verified;
  }
  // The approved schema has no separate commandId index.
  await assertUnusedCommandId(db, scope, request.commandId);
  return undefined;
}

function checkCasOnlyTarget(request: OrdinaryEnvelope, rule: Rule, target: MarkerAddress, root: Root) {
  const payload = request.payload;
  switch (payload.type) {
    case 'SETTING_CHANGE':
      requireState((payload.key.startsWith('ui.') || payload.key.startsWith('statistics.')) &&
        target.table === 'settings' && target.key === payload.key && rule.effect === 'T',
      'AUTHORITY_DENIED', 'CAS-only is restricted to technical settings');
      return;
    case 'DRAFT_SAVE_PREPARATION':
    case 'DRAFT_SAVE_COUNTING':
    case 'DRAFT_SAVE_CORRECTION':
    case 'ALLOCATION_ACCEPT':
      requireState(target.table === 'gameDrafts' && target.key === root.activeGameId &&
        request.revisions.expectedDraftId !== null && rule.effect === 'R',
      'AUTHORITY_DENIED', 'CAS-only draft has no matching active scope');
      return;
    case 'COUNTING_RETURN_TO_PLAY':
    case 'COMPLETED_RETURN_READY':
      requireState(target.table === 'metadata' && target.key === 'ROOT' && rule.effect === 'B',
        'AUTHORITY_DENIED', 'CAS-only return requires the ROOT marker');
      return;
    default:
      requireState(false, 'AUTHORITY_DENIED', 'Command does not allow CAS-only');
  }
}

function readMarker(target: MarkerAddress, read: ReadSet) {
  if (target.table === 'settings') {
    const record = read('settings', target.key);
    return record && { marker: record.lastWrite, revision: record.revision };
  }
  if (target.table === 'gameDrafts') {
    const record = read('gameDrafts', target.key);
    return record && { marker: record.lastWrite, revision: record.draftRevision };
  }
  const record = read('metadata', target.key);
  return record && { marker: record.lastWrite, revision: record.businessRevision };
}

function checkEnvelopeRevisions(request: OrdinaryEnvelope, root: Root, rule: Rule, draft?: TableRecord<'gameDrafts'>, intent?: TableRecord<'operationIntents'>) {
  const expected = request.revisions;
  requireState(expected.expectedBusinessRevision === root.businessRevision &&
    (expected.expectedDraftId === null || (draft && expected.expectedDraftId === draft.draftId &&
      expected.expectedDraftRevision === draft.draftRevision && root.activeDraftId === draft.draftId)) &&
    (rule.intent === 'ACTIVE' ? intent && expected.expectedIntentRevision === intent.intentRevision :
      expected.expectedIntentRevision === null), 'REVISION_CONFLICT', 'Command record revisions differ');
  requireState(rule.intent === 'ACTIVE' ? intent && 'intentId' in request.payload && request.payload.intentId === intent.id &&
    intent.dataGenerationId === root.dataGenerationId && intent.authorityEpoch === root.authorityEpoch : !root.activeOperationIntentId,
  'AUTHORITY_DENIED', 'Command does not own the active intent');

}

async function loadReadSet(db: Stores, root: Root, tables: readonly TableName[], addresses: readonly Address[]): Promise<ReadSet> {
  const records = new Map<TableName, Map<string, unknown>>([['metadata', new Map([['ROOT', root]])]]);
  for (const { table, key } of addresses) {
    requireState(tables.includes(table), 'VALIDATION_FAILED', 'Undeclared transaction table');
    const values = records.get(table) ?? new Map<string, unknown>();
    records.set(table, values);
    if (!values.has(key)) {
      const row = await db.main.getStore(table).get(key);
      values.set(key, row === undefined ? undefined : parseRecord(table, row));
    }
  }
  return <N extends TableName>(table: N, key: string): TableRecord<N> | undefined => {
    requireState(records.get(table)?.has(key), 'VALIDATION_FAILED', 'Undeclared validation read');
    return records.get(table)?.get(key) as TableRecord<N> | undefined;
  };
}

function withMarker(mutation: Mutation, request: OrdinaryEnvelope, target: MarkerAddress | undefined): Mutation {
  if (mutation.mode === 'delete') return mutation;
  const marker = (revision: number) => ({
    commandId: request.commandId, commandHash: request.commandHash, committedRevision: revision,
  });
  const marked = target?.table === mutation.table && target.key === rowKey(mutation.table, mutation.record);
  if (mutation.table === 'settings') {
    return { ...mutation, record: { ...mutation.record, lastWrite: marked ? marker(mutation.record.revision) : null } };
  }
  if (mutation.table === 'gameDrafts') {
    return { ...mutation, record: { ...mutation.record, lastWrite: marked ? marker(mutation.record.draftRevision) : null } };
  }
  return mutation;
}

async function apply(db: Stores, rule: Rule, mutation: Mutation, read: ReadSet) {
  const name = mutation.table;
  requireState(rule.tables.includes(name) && name !== ('metadata' as TableName) && name !== ('auditEvents' as TableName),
    'VALIDATION_FAILED', 'Undeclared write table');
  if (mutation.mode === 'delete') {
    requireState(read(name, mutation.key), 'REVISION_CONFLICT', 'Cannot delete a missing record');
    await db.main.getStore(name).delete(mutation.key);
    return;
  }
  const record = parseRecord(name, mutation.record);
  if (mutation.mode === 'add') {
    await db.main.getStore(name).add(record);
    return;
  }
  requireState(mutation.mode === 'replace' && replaceable.has(name), 'AUTHORITY_DENIED', 'Immutable history');
  const current = read(name, rowKey(name, record));
  requireState(current, 'REVISION_CONFLICT', 'Cannot replace missing row');
  if (mutation.table === 'players') {
    requireState(mutation.record.revision === nextRevision((current as TableRecord<'players'>).revision),
      'REVISION_CONFLICT', 'Player revision mismatch');
  } else if (mutation.table === 'settings') {
    const next = mutation.record;
    const prev = current as TableRecord<'settings'>;
    requireState(next.revision === nextRevision(prev.revision), 'REVISION_CONFLICT', 'Setting revision mismatch');
  } else if (mutation.table === 'gameDrafts') {
    const next = mutation.record;
    const prev = current as TableRecord<'gameDrafts'>;
    requireState(next.draftId === prev.draftId && next.draftRevision === nextRevision(prev.draftRevision),
      'REVISION_CONFLICT', 'Draft identity or revision mismatch');
  } else if (mutation.table === 'operationIntents') {
    const next = mutation.record;
    const prev = current as TableRecord<'operationIntents'>;
    requireState('activeSlot' in prev && next.intentRevision === nextRevision(prev.intentRevision) &&
      next.planHash === prev.planHash && same(next.plan, prev.plan) && same(next.payload, prev.payload) &&
      next.dataGenerationId === prev.dataGenerationId && next.createdAt === prev.createdAt &&
      same(next.observations.slice(0, prev.observations.length), prev.observations),
    'REVISION_CONFLICT', 'Intent terminal, replaced plan or stale revision');
  }
  await db.main.getStore(name).put(record);
}

function auditRecord(template: AuditTemplate, root: Root, request: OrdinaryEnvelope, now: number, sequence: number,
  plan?: PlannedEffect): AuditEvent {
  return parseRecord('auditEvents', {
    ...template, id: template.id, eventSchemaVersion: 1, eventKey: template.id,
    eventType: auditTypeByAction[template.payload.action],
    databaseId: root.databaseId, installationId: root.installationId, dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch, businessRevision: root.businessRevision,
    technicalRevision: root.technicalRevision, sequenceInCommit: sequence, correlationId: request.commandId,
    occurredAt: new Date(now).toISOString(), operationIntentId: template.operationIntentId ?? null,
    ...(plan && { requestScope: scopeFor(root.installationId, root.dataGenerationId), requestKey: request.idempotencyKey }),
    receipt: plan ? {
      kind: 'STANDARD', commandId: request.commandId, commandKey: request.idempotencyKey,
      commandHash: request.commandHash,
      phase: plan.phase ?? (template.payload.action === 'CORRECTION_COMMITTED' ? 'FINAL' : 'NON_PHYSICAL'),
      intentId: template.operationIntentId ?? null,
      ...revisions(root), dataGenerationId: root.dataGenerationId,
      resultReferenceIds: [template.id], outcome: plan.outcome ?? { kind: 'COMMITTED', error: null },
    } : null,
  });
}


export interface WriteInput {
  command: unknown;
  owner: Uuid;
  expected: RootToken;
  preflight?: Preflight;
}

export type WriteResult =
  | { status: 'COMMITTED' | 'ALREADY_COMMITTED'; changed: boolean; revisions: ReturnType<typeof revisions>; auditEventId?: Uuid }
  | { status: 'RECOVERY_REQUIRED' | 'REJECTED'; error: ReturnType<typeof contractSchemas.DomainErrorV1.parse>;
      auditEventId: Uuid; intentId: Uuid | null };

export function createInternalWriter(db: Stores, rules: InternalRules) {
  return async (input: WriteInput): Promise<WriteResult> => {
    const parsed = contractSchemas.CommandEnvelopeV1.safeParse(input.command);
    requireState(parsed.success && !('expectedLocalRevision' in parsed.data), 'VALIDATION_FAILED', 'Bad ordinary command');
    const request = parsed.data;
    requireState(!(request.payload.type === 'CASH_CONTROL_RESOLVE' && 'cause' in request.payload &&
      request.payload.cause === 'CR04'), 'AUTHORITY_DENIED', 'CR04 without a prior intent is not available');
    const rule = rules[request.payload.type];
    requireState(rule, 'AUTHORITY_DENIED', 'No internal command handler registered');
    requireState(await commandHash(request) === request.commandHash, 'VALIDATION_FAILED', 'Command hash mismatch');
    return locked(db, false, () => writeTransaction(async () => {
      const local = await readLocal(db);
      const names = new Set<TableName>(['metadata', 'auditEvents', 'games', 'gameDrafts', 'operationIntents',
        'migrationHistory', 'deviceTransfers', ...rule.tables]);
      const financial = rule.tables.some((name) => financialWrites.has(name));
      if (financial) for (const name of financialReads) names.add(name);
      if (request.revisions.expectedDraftId) names.add('gameDrafts');
      const stores = [...names].map((name) => db.main.getStore(name));
      const now = Date.now();
      const compiled = rule.compile ? await (async () => {
        const root = await db.main.transaction('r', stores, async () => {
          const root = await readRoot(db);
          activeContext(root, local);
          authorize(root, request, input.owner, now);
          await checkRootReferences(db, root);
          if (await lookup(db, root, request)) return;
          if (rule.receipt.kind === 'CAS_ONLY') {
            const target = rule.receipt.target(request, root);
            checkCasOnlyTarget(request, rule, target, root);
            const read = await loadReadSet(db, root, [...names], [...rule.addresses(request, root), target]);
            if (readMarker(target, read)?.marker?.commandId === request.commandId) return;
          }
          authorizeEffect(root, rule);
          requireRootCas(root, input.expected);
          if (rule.requiresPreflight) requirePreflight(root, request.commandHash, input.preflight);
          return root;
        });
        return root && rule.compile!(request, db, root, now);
      })() : undefined;
      return db.main.transaction('rw', stores, async () => {
        const root = await readRoot(db);
        activeContext(root, local);
        authorize(root, request, input.owner, Date.now());
        await checkRootReferences(db, root);
        const previous = await lookup(db, root, request);
        if (previous?.receipt?.kind === 'STANDARD') {
          requireState(rule.receipt.kind === 'STANDARD' && (previous.payload.action === rule.receipt.action ||
            rule.receiptActions?.includes(previous.payload.action)) &&
            (previous.payload.action !== 'CORRECTION_COMMITTED' ||
              (previous.receipt.phase === 'FINAL' && previous.receipt.intentId === null)),
            'IDEMPOTENCY_CONFLICT', 'Receipt does not match the handler');
          const outcome = previous.receipt.outcome;
          if (outcome.kind !== 'COMMITTED') {
            return {
              status: outcome.kind === 'RECOVERY_REQUIRED' ? 'RECOVERY_REQUIRED' : 'REJECTED',
              error: outcome.error, intentId: previous.receipt.intentId, auditEventId: previous.id,
            };
          }
          return { status: 'ALREADY_COMMITTED', changed: true, revisions: revisions(previous.receipt), auditEventId: previous.id };
        }

        const target = rule.receipt.kind === 'CAS_ONLY' ? rule.receipt.target(request, root) : undefined;
        const addresses = [...rule.addresses(request, root)];
        for (const mutation of compiled?.mutations ?? []) if (mutation.mode !== 'add') {
          addresses.push({ table: mutation.table, key: mutation.mode === 'delete' ? mutation.key : rowKey(mutation.table, mutation.record) });
        }
        if (target) {
          checkCasOnlyTarget(request, rule, target, root);
          addresses.push(target);
        }
        const read = await loadReadSet(db, root, [...names], addresses);
        if (target && rule.receipt.kind === 'CAS_ONLY') {
          const last = readMarker(target, read);
          if (last?.marker?.commandId === request.commandId) {
            requireState(last.marker.commandHash === request.commandHash, 'IDEMPOTENCY_CONFLICT', 'CAS-only command hash differs');
            requireState(last.marker.committedRevision === last.revision && rule.receipt.matches(request, read),
              'REVISION_CONFLICT', 'CAS-only marker no longer matches record');
            return { status: 'ALREADY_COMMITTED', changed: true, revisions: revisions(root) };
          }
        }
        authorizeEffect(root, rule);
        requireRootCas(root, input.expected);
        const draft = request.revisions.expectedDraftId ? await db.main.getStore('gameDrafts')
          .where('draftId').equals(request.revisions.expectedDraftId).first() : undefined;
        const active = root.activeOperationIntentId ? await db.main.getStore('operationIntents').get(root.activeOperationIntentId) : undefined;
        checkEnvelopeRevisions(request, root, rule, draft && parseRecord('gameDrafts', draft),
          active && parseRecord('operationIntents', active));
        if (rule.requiresPreflight) requirePreflight(root, request.commandHash, input.preflight);

        if (request.payload.type === 'SETTING_CHANGE') {
          const setting = read('settings', request.payload.key);
          requireState((setting?.revision ?? 0) === request.payload.expectedSettingRevision,
            'REVISION_CONFLICT', 'Setting compare-and-swap');
        }
        const plan = rule.compile ? compiled : rule.plan(request, read, root);
        if (!plan) return { status: 'COMMITTED', changed: false, revisions: revisions(root) };
        const effects = [plan.effect ?? rule.effect, ...(plan.additionalEffects ?? [])];
        const effect = effects.includes('B') ? 'B' : effects.includes('R') ? 'R' : 'T';
        let next = advance(root, effect, now);
        if (plan.rootPatch) next = { ...next, ...plan.rootPatch };
        requireState(plan.mutations.length || plan.rootPatch || plan.audit, 'VALIDATION_FAILED', 'Empty write plan');

        let event: AuditEvent | undefined;
        if (rule.receipt.kind === 'STANDARD') {
          requireState(plan.audit && (plan.audit.payload.action === rule.receipt.action ||
            rule.receiptActions?.includes(plan.audit.payload.action)), 'VALIDATION_FAILED', 'Required audit event missing');
          event = auditRecord(plan.audit, next, request, now, 0, plan);
          checkReceipt(event);
        } else {
          requireState(!plan.audit && target, 'VALIDATION_FAILED', 'CAS-only must not manufacture audit');
          if (target.table === 'metadata') {
            requireState(effect === 'B' && plan.rootPatch, 'VALIDATION_FAILED', 'Missing CAS-only ROOT effect');
            next = { ...next, lastWrite: {
              commandId: request.commandId, commandHash: request.commandHash, committedRevision: next.businessRevision,
            } };
          } else {
            requireState(plan.mutations.some((mutation) => mutation.table === target.table &&
              mutation.mode === 'replace' && rowKey(mutation.table, mutation.record) === target.key),
            'VALIDATION_FAILED', 'Missing CAS-only record effect');
          }
        }
        const companions = (plan.companions ?? []).map((template, index) => auditRecord(template, next, request, now, index + 1));
        if (rule.compile) {
          const encoder = new TextEncoder();
          const sizes = [...plan.mutations.flatMap((item) => item.mode === 'delete' ? [] : [item.record]),
            next, event, ...companions].filter((row) => row !== undefined).map((row) => encoder.encode(JSON.stringify(row)).byteLength);
          requireState(sizes.every((size) => size <= 2 * 1024 ** 2), 'BACKUP_LIMIT_EXCEEDED', 'Record exceeds the retained format limit');
          if (plan.capacityRecords) {
            requirePreflight(root, request.commandHash, input.preflight);
            const quote = input.preflight!;
            const pending = plan.capacityRecords.map((row) => encoder.encode(JSON.stringify(row)).byteLength);
            const bytes = sizes.reduce((a, b) => a + b, 0);
            const recovery = pending.reduce((a, b) => a + b, 0) + (plan.futureReserveBytes ?? 0);
            requireState([...sizes, ...pending].every((size) => size <= quote.largestRecordBytes) && bytes <= quote.requiredBytes &&
              recovery <= quote.reservedStorageBytes && (quote.availableStorageEstimateBytes ?? 0) - bytes >= recovery,
            'STORAGE_QUOTA_EXCEEDED', 'Insufficient space for planned records and recovery');
          }
        }
        if (plan.mutations.some((mutation) => financialWrites.has(mutation.table)) && !rule.compile) {
          requireState(financial && effect === 'B' && event && request.payload.type === 'CORRECTION' &&
            request.payload.mode === 'RECORD_CORRECTION' && event.payload.action === 'CORRECTION_COMMITTED' &&
            event.payload.mode === request.payload.mode && event.payload.gameId === request.payload.gameId &&
            event.payload.previousRevision.revisionId === request.payload.baseRevisionId,
          'VALIDATION_FAILED', 'Ordinary financial write requires a matching nonphysical correction and audit receipt');
          requirePreflight(root, request.commandHash, input.preflight);
          await validateFinancialCommit(db, plan.mutations, next, event, input.preflight);
        }
        for (const mutation of plan.mutations) await apply(db, rule, withMarker(mutation, request, target), read);
        if (event) await db.main.getStore('auditEvents').add(event);
        for (const other of companions) await db.main.getStore('auditEvents').add(other);
        await checkRootReferences(db, next);
        await db.main.getStore('metadata').put(parseRecord('metadata', next));
        if (event && plan.outcome && plan.outcome.kind !== 'COMMITTED') {
          return { status: plan.outcome.kind === 'RECOVERY_REQUIRED' ? 'RECOVERY_REQUIRED' : 'REJECTED',
            error: plan.outcome.error, intentId: event.operationIntentId, auditEventId: event.id };
        }
        return { status: 'COMMITTED', changed: true, revisions: revisions(next), ...(event && { auditEventId: event.id }) };
      });
    }));
  };
}
