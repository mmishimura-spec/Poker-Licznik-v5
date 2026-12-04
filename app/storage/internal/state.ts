import canonicalize from 'canonicalize';
import Dexie from 'dexie';
import { contractSchemas } from '../../contracts';
import type { AuditEvent } from '../../contracts';
import {
  baseline, localKey, parseRecord, requireState, rowKey, tableNames,
} from './schema';
import type { Binding, Context, Installation, Root, Stores } from './schema';

export const same = (left: unknown, right: unknown) => canonicalize(left) === canonicalize(right);
export const nextRevision = (value: number) => {
  requireState(Number.isSafeInteger(value) && value >= 0 && value < Number.MAX_SAFE_INTEGER,
    'REVISION_CONFLICT', 'Revision cannot advance');
  return value + 1;
};

export function authorityOf(root: Root): Context {
  const context = contractSchemas.AuthorityContext.safeParse({
    databaseId: root.databaseId,
    installationId: root.installationId,
    dataGenerationId: root.dataGenerationId,
    authorityEpoch: root.authorityEpoch,
    authorityStatus: root.authorityStatus,
    transferId: root.transferId,
    environment: root.environment,
    recoveryAuthorityBinding: root.recoveryAuthorityBinding,
  });
  requireState(context.success, 'DATA_INVALID', 'Invalid ROOT authority');
  return context.data;
}

export async function readLocal(db: Stores): Promise<Installation | undefined> {
  const [keys, value] = await db.local.transaction('r', db.local.installation, () =>
    Promise.all([db.local.installation.toCollection().primaryKeys(), db.local.installation.get(localKey)]));
  requireState(keys.length <= 1 && (keys.length === 0 || keys[0] === localKey), 'DATA_INVALID', 'Invalid LOCAL singleton');
  if (keys.length === 0) return undefined;
  const parsed = contractSchemas.InstallationAuthorityRecordV1.safeParse(value);
  requireState(parsed.success, 'DATA_INVALID', 'Invalid LOCAL record or version');
  const local = parsed.data;
  const retired = [local.retiredTransferId, local.retiredBackupId, local.retiredChecksum];
  requireState(local.context.environment === db.environment &&
    (retired.every((value) => value === null) || retired.every((value) => value !== null)) &&
    (local.context.authorityStatus !== 'RETIRED' || (retired.every((value) => value !== null) && local.context.transferId === local.retiredTransferId)) &&
    (local.context.authorityStatus !== 'UNASSIGNED' || (local.context.authorityEpoch === 0 &&
      local.lastCompletedTransitionId === null && retired.every((value) => value === null))) &&
    (!local.transition || same(local.transition.from, local.context)), 'DATA_INVALID', 'Invalid LOCAL context');
  return local;
}

export async function readRoot(db: Stores): Promise<Root | undefined> {
  const rows = await db.main.getStore('metadata').toArray();
  requireState(rows.length <= 1, 'DATA_INVALID', 'Invalid ROOT singleton');
  if (!rows.length) return undefined;
  const root = parseRecord('metadata', rows[0]);
  requireState(root.schemaVersion === baseline, 'UNKNOWN_CONTRACT_VERSION', 'Unknown ROOT schema version');
  requireState(root.environment === db.environment && root.activeBuild.environment === db.environment &&
    root.activeBuild.minSchemaVersion <= root.schemaVersion && root.activeBuild.maxSchemaVersion >= root.schemaVersion &&
    root.businessRevision <= root.recoveryRevision && root.recoveryRevision <= root.technicalRevision &&
    (!root.lease || root.lease.fencingToken === root.writerFencingToken),
    'DATA_INVALID', 'Invalid ROOT context or revisions');
  const context = authorityOf(root);
  requireState(!root.transition || same(context, root.transition.phase === 'PREPARED'
    ? root.transition.binding.from : root.transition.binding.to), 'DATA_INVALID', 'Invalid ROOT binding');
  return root;
}

export function scopeFor(installation: string, generation: string | null): string {
  return generation === null ? `B:${installation}` : `G:${installation}:${generation}`;
}

export async function assertUnusedCommandId(db: Stores, scope: string, commandId: string) {
  const match = await db.main.getStore('auditEvents').where('[requestScope+requestKey]')
    .between([scope, Dexie.minKey], [scope, Dexie.maxKey], true, true)
    .filter((row) => row.receipt?.commandId === commandId).first();
  requireState(!match, 'IDEMPOTENCY_CONFLICT', 'Command ID is already bound to another key');
}

export function checkReceipt(event: AuditEvent) {
  const receipt = event.receipt;
  if (!receipt) return;
  requireState(receipt.businessRevision === event.businessRevision && receipt.technicalRevision === event.technicalRevision &&
    receipt.businessRevision <= receipt.recoveryRevision && receipt.recoveryRevision <= receipt.technicalRevision,
    'DATA_INVALID', 'Receipt revision mismatch');
  if (receipt.kind === 'STANDARD') {
    requireState('requestScope' in event && 'requestKey' in event, 'DATA_INVALID', 'Missing STANDARD request index');
    const bootstrapHistory = event.payload.action === 'HISTORICAL_GAME_RECORDED' &&
      event.requestScope === scopeFor(event.installationId, null);
    requireState(event.requestKey === receipt.commandKey && (bootstrapHistory ||
      event.requestScope === scopeFor(event.installationId, event.dataGenerationId)) &&
      receipt.dataGenerationId === event.dataGenerationId && receipt.resultReferenceIds.length === 1 &&
      receipt.resultReferenceIds[0] === event.id, 'DATA_INVALID', 'Invalid STANDARD receipt');
    return;
  }
  requireState('transitionIndexId' in event && event.transitionIndexId === receipt.transitionId &&
    event.transitionIndexStage === receipt.transitionStage && receipt.committedGenerationId === event.dataGenerationId &&
    receipt.requestInstallationId === event.installationId && 'transitionId' in event.payload &&
    event.payload.transitionId === receipt.transitionId && event.payload.transitionStage === receipt.transitionStage,
    'DATA_INVALID', 'Invalid TRANSITION receipt');
  if (receipt.transitionStage === 'MAIN_COMMITTED') {
    requireState('requestScope' in event && 'requestKey' in event, 'DATA_INVALID', 'Missing transition request index');
    requireState(event.requestKey === receipt.commandKey &&
      event.requestScope === scopeFor(receipt.requestInstallationId, receipt.requestGenerationId) &&
      receipt.mainEventId === null, 'DATA_INVALID', 'Invalid transition request scope');
  } else requireState(receipt.mainEventId !== null, 'DATA_INVALID', 'Missing MAIN_COMMITTED reference');
}

export async function transitionReceipt(db: Stores, binding: Binding, phase: 'MAIN_COMMITTED' | 'FINAL') {
  const value = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
    .equals([binding.transitionId, phase]).first();
  if (!value) return undefined;
  const event = parseRecord('auditEvents', value);
  checkReceipt(event);
  const r = event.receipt;
  requireState(r?.kind === 'TRANSITION' && r.commandId === binding.commandId &&
    r.commandHash === binding.commandHash && r.commandKey === binding.commandKey &&
    r.requestInstallationId === binding.from.installationId && r.requestGenerationId === binding.from.dataGenerationId &&
    r.committedGenerationId === binding.to.dataGenerationId, 'IDEMPOTENCY_CONFLICT', 'Transition receipt differs from binding');
  return event;
}

export async function checkRootReferences(db: Stores, root: Root) {
  const [game, draft, intent, slot, migration, transfer] = await Promise.all([
    root.activeGameId ? db.main.getStore('games').get(root.activeGameId) : undefined,
    root.activeDraftId ? db.main.getStore('gameDrafts').where('draftId').equals(root.activeDraftId).first() : undefined,
    root.activeOperationIntentId ? db.main.getStore('operationIntents').get(root.activeOperationIntentId) : undefined,
    db.main.getStore('operationIntents').where('activeSlot').equals('ACTIVE').first(),
    root.pendingMigrationId ? db.main.getStore('migrationHistory').get(root.pendingMigrationId) : undefined,
    root.transferId ? db.main.getStore('deviceTransfers').get(root.transferId) : undefined,
  ]);
  if (root.activeGameId) {
    const currentGame = game && parseRecord('games', game);
    requireState(currentGame?.origin === 'OPERATIONAL', 'DATA_INVALID', 'Invalid active game');
  }
  if (root.activeDraftId) {
    const currentDraft = draft && parseRecord('gameDrafts', draft);
    requireState(game && currentDraft && currentDraft.gameId === root.activeGameId &&
      ({ PREPARATION: 'PREPARATION', COUNTING: 'COUNTING', CORRECTION: 'COMPLETED' } as const)[currentDraft.state] === game.status,
    'DATA_INVALID', 'Invalid active draft');
  }
  requireState((slot?.id ?? null) === root.activeOperationIntentId &&
    (!root.activeOperationIntentId || (intent && parseRecord('operationIntents', intent).dataGenerationId === root.dataGenerationId)),
    'DATA_INVALID', 'Invalid active intent');
  if (root.pendingMigrationId) requireState(migration && parseRecord('migrationHistory', migration), 'DATA_INVALID', 'Missing migration');
  if (root.transferId) requireState(transfer && parseRecord('deviceTransfers', transfer).databaseId === root.databaseId,
    'DATA_INVALID', 'Invalid transfer reference');
  const recovery = root.recoveryAuthorityBinding;
  if (recovery) requireState(recovery.newGenerationId === root.dataGenerationId &&
    (recovery.reason === 'RESTORE' || recovery.transferId === root.transferId),
    'DATA_INVALID', 'Invalid recovery authority reference');
  if (root.lastRestoreId) {
    const restored = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
      .equals([root.lastRestoreId, 'MAIN_COMMITTED']).first();
    requireState(restored?.payload.action === 'RESTORE_COMPLETED' && restored.payload.restoreId === root.lastRestoreId,
      'DATA_INVALID', 'Missing restore reference');
  }
}

export async function checkStoredRecords(db: Stores) {
  for (const name of tableNames) {
    await db.main.getStore(name).each((value, cursor) => {
      const record = parseRecord(name, value);
      requireState(cursor.primaryKey === rowKey(name, record), 'DATA_INVALID', `Invalid key in ${name}`);
      if (name === 'auditEvents') checkReceipt(record as AuditEvent);
    });
  }
}
