import type { TableName } from '../../contracts';

// AS07 / GAP-AS07-01 D: schema 3 (physical IndexedDB 30) marked SESSION_SETTLED.inventoryId=null as unreadable by schema 2.
// Both sides refuse the other version before any mutation; TEST moves by a controlled clean installation, never a migration.
// SIMPLIFY-UX / GAP-AS07-01 D: schema 4 (physical IndexedDB 40) marks START_DEAL commands, operations and intents as
// unreadable by schema 3. Both sides refuse the other version before any mutation; TEST moves by a controlled clean
// installation, never a migration.
export const baseline = 4;
export const stores = {
  players: 'id, &normalizedName, status, createdAt',
  accounts: 'id, &accountKey, type, ownerId, status',
  games: 'id, &sessionId, &gameNumber, gameDate, status, origin, completedAt',
  gameParticipants: 'id, gameId, playerId, &[gameId+playerId], &[gameId+position]',
  gameRevisions: 'id, gameId, &[gameId+revisionNumber], previousRevisionId, correctionBatchId',
  ledgerTransactions: 'id, &idempotencyKey, sessionId, playerId, type, operationIntentId, revisionId, correctionBatchId, &reversalKey, &[businessRevision+sequenceInCommit]',
  ledgerEntries: 'id, transactionId, accountId, &[transactionId+lineNumber]',
  chipSets: 'id, chipSetId, &[chipSetId+version], previousVersionId',
  chipMovements: 'id, &movementKey, operationId, sessionId, chipColorId, chipSetVersionId, transactionId, operationIntentId, &reversalKey, [sessionId+chipColorId], &[businessRevision+sequenceInCommit]',
  gameDrafts: 'gameId, &draftId, state, updatedAt',
  settings: 'key',
  metadata: 'id',
  migrationHistory: 'id, migrationKey, &successKey, migrationType, status, toSchemaVersion, startedAt',
  auditEvents: 'id, &eventKey, eventType, sessionId, playerId, operationIntentId, correlationId, &[technicalRevision+sequenceInCommit], &[requestScope+requestKey], &[transitionIndexId+transitionIndexStage], occurredAt',
  operationIntents: 'id, &idempotencyKey, &activeSlot, status, sessionId, playerId, createdAt',
  cashReconciliations: 'id, sessionId, status, trigger, businessRevision, createdAt',
  chipInventories: 'id, chipSetId, chipSetVersionId, sessionId, status, createdAt',
  backupHistory: 'id, backupType, status, businessRevision, createdAt, verifiedAt',
} satisfies Record<TableName, string>;

export const tableNames = Object.keys(stores) as TableName[];
export const localKey = 'authority';
export const localStores = { installation: '' };
