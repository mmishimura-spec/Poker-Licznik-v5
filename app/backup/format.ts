import { contractSchemas } from '../contracts';
import type { AuditEvent, TableName } from '../contracts';
import { projectChips } from '../finance/chips';
import { FinanceError } from '../finance/exact';
import { hashDomain } from '../game/context';
import { snapshotHash } from '../game/bootstrap';
import { validateFunding } from '../finance/funding';
import { validateLedger } from '../finance/ledger';
import { baseline, requireState, stores, StorageError, tableNames } from '../storage/internal/schema';
import type { Environment } from '../storage/internal/schema';
import { checkReceipt, same } from '../storage/internal/state';
import { checkMonetaryOpening } from './opening';
import { decodeJsonBytes, fileLimit, parseStrictJson } from './strict-json';

export type Snapshot = ReturnType<typeof contractSchemas.HomeSnapshotV1.parse>;
export type BackupType = Snapshot['backupType'];
const encoder = new TextEncoder();
export const terminalIntents = new Set(['COMMITTED', 'CANCELLED', 'RESOLVED_PARTIAL']);

async function sha256(bytes: Uint8Array<ArrayBuffer>) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function checkKeys(data: Snapshot['data'], table: TableName) {
  const definitions = stores[table].split(',').map((field) => field.trim());
  for (const [index, definition] of definitions.entries()) {
    if (index && !definition.startsWith('&')) continue;
    const field = definition.replace(/^&/, '');
    const columns = field.startsWith('[') ? field.slice(1, -1).split('+') : [field];
    const keys = new Set<string>();
    for (const row of data[table]) {
      const fields: Record<string, unknown> = row;
      const parts = columns.map((column) => fields[column]);
      if (index && parts.some((part) => part === null || part === undefined)) continue;
      const key = JSON.stringify(parts);
      requireState(!keys.has(key), 'DATA_INVALID', `Duplicate backup key in ${table}`);
      keys.add(key);
    }
  }
}

async function checkSnapshot(snapshot: Snapshot, environment: Environment, backupType: BackupType) {
  const { data } = snapshot;
  const [root] = data.metadata;
  requireState(root && data.metadata.length === 1 && snapshot.backupType === backupType && snapshot.environment === environment,
    'VALIDATION_FAILED', 'Backup type or environment does not match');
  // GAP-AS07-01 D: only the current schema is restored; older TEST copies are refused before any mutation.
  requireState(snapshot.schemaVersion === baseline && root.schemaVersion === snapshot.schemaVersion, 'UNKNOWN_CONTRACT_VERSION', 'Unsupported backup schema');
  const matching = ['databaseId', 'dataGenerationId', 'businessRevision', 'recoveryRevision', 'environment', 'appVersion'] as const;
  requireState(matching.every((field) => root[field] === snapshot[field]) && root.installationId === snapshot.sourceInstallationId &&
    root.activeBuild.environment === environment && root.activeBuild.minSchemaVersion <= snapshot.schemaVersion &&
    root.activeBuild.maxSchemaVersion >= snapshot.schemaVersion && root.businessRevision <= root.recoveryRevision && root.recoveryRevision <= root.technicalRevision,
  'DATA_INVALID', 'Backup header and ROOT disagree');
  requireState(!root.transition && !root.pendingMigrationId && !root.appProcess && !root.activeOperationIntentId &&
    !root.safetyGates.locks.length && !root.safetyGates.cashCheckRequired && !root.safetyGates.chipInventoryRequired &&
    root.authorityStatus === 'ACTIVE' &&
    data.operationIntents.every((intent) => intent.activeSlot === undefined && terminalIntents.has(intent.status)) &&
    [...data.cashReconciliations, ...data.chipInventories].every((row) =>
      row.dataGenerationId !== root.dataGenerationId || (row.status !== 'PENDING' && row.status !== 'MISMATCH')),
  'RECOVERY_REQUIRED', 'Backup image is unstable');

  for (const table of tableNames) checkKeys(data, table);
  const games = new Map(data.games.map((game) => [game.id, game]));
  const revisions = new Map(data.gameRevisions.map((revision) => [revision.id, revision]));
  const players = new Set(data.players.map((player) => player.id));
  const liveSessions = new Set(data.games.filter((game) => game.status === 'PREPARATION' || game.status === 'IN_PROGRESS' || game.status === 'COUNTING')
    .map((game) => game.sessionId));
  requireState((!root.activeGameId || games.get(root.activeGameId)?.origin === 'OPERATIONAL') &&
    (!root.activeDraftId || data.gameDrafts.some((draft) => draft.gameId === root.activeGameId && draft.draftId === root.activeDraftId)) &&
    data.gameDrafts.every((draft) => games.has(draft.gameId)) &&
    data.gameParticipants.every((participant) => games.has(participant.gameId) && players.has(participant.playerId)) &&
    data.games.every((game) => !game.currentRevisionId || revisions.get(game.currentRevisionId)?.gameId === game.id) &&
    data.gameRevisions.every((revision) => games.has(revision.gameId) && (!revision.previousRevisionId ||
      revisions.get(revision.previousRevisionId)?.gameId === revision.gameId)),
  'DATA_INVALID', 'Backup contains missing game references');
  for (const item of data.auditEvents) {
    checkReceipt(item as AuditEvent);
    requireState(item.databaseId === root.databaseId && item.technicalRevision <= root.technicalRevision &&
      item.businessRevision <= root.businessRevision, 'DATA_INVALID', 'Backup audit is outside its history');
  }
  requireState(data.accounts.filter((account) => account.type === 'CASH').length === 1,
    'DATA_INVALID', 'Backup must have one cash account');
  const transactions = new Map(data.ledgerTransactions.map((row) => [row.id, row]));
  const movements = new Map(data.chipMovements.map((row) => [row.id, row]));
  const sessions = new Map<Snapshot['data']['games'][number]['sessionId'], { gameId: string; gameNumber: number }>();
  for (const { payload } of data.auditEvents) {
    if (payload.action !== 'SESSION_CREATED') continue;
    const { sessionId } = payload.session;
    requireState(!sessions.has(sessionId), 'DATA_INVALID', 'Backup reuses a session identity');
    sessions.set(sessionId, payload.session);
  }
  for (const game of data.games) {
    if (game.origin !== 'OPERATIONAL') continue;
    const source = sessions.get(game.sessionId);
    requireState(source?.gameId === game.id && source.gameNumber === game.gameNumber,
      'DATA_INVALID', 'Backup game does not match its original session');
  }
  const intents = new Map(data.operationIntents.map((intent) => [intent.id, intent]));
  for (const { id, operationType, sessionId, playerId, amountCents, payload, plan, planHash, committedTransactionIds,
    committedMovementIds } of data.operationIntents) {
    requireState((sessionId === null || sessions.has(sessionId)) && (playerId === null || players.has(playerId)) &&
      committedTransactionIds.every((key) => transactions.get(key)?.operationIntentId === id) &&
      committedMovementIds.every((key) => movements.get(key)?.operationIntentId === id) &&
      planHash === await hashDomain('OPERATION_PLAN', { operationType, sessionId, playerId, amountCents, payload, plan }),
    'DATA_INVALID', 'Backup intent does not match its durable plan and effects');
  }
  for (const revision of data.gameRevisions) {
    const { snapshot: game, gameId } = revision;
    requireState(game.gameId === gameId && game.sessionId === games.get(gameId)?.sessionId &&
      game.ledgerTransactionIds.every((key) => transactions.get(key)?.sessionId === game.sessionId) &&
      game.chipMovementIds.every((key) => movements.get(key)?.sessionId === game.sessionId) &&
      revision.snapshotHash === await snapshotHash(game), 'DATA_INVALID', 'Backup revision differs from its frozen history');
  }
  const audit = new Map(data.auditEvents.map((event) => [event.id, event]));
  const participants = new Map(data.gameParticipants.map((row) => [row.id, row]));
  for (const row of data.auditEvents) {
    requireState(row.operationIntentId === null || intents.has(row.operationIntentId), 'DATA_INVALID', 'Missing audit intent');
    const payload = row.payload;
    if (payload.action !== 'CHIP_REDEMPTION_COMMITTED') continue;
    if (payload.kind === 'EXIT_WITHOUT_CHIPS') {
      const participant = participants.get(payload.participantId);
      const receipt = row.receipt;
      requireState(participant?.status === 'EXITED' && participant.playerId === payload.playerId &&
        participant.exitEvidence.kind === 'EXIT_WITHOUT_CHIPS' && participant.exitEvidence.auditEventId === row.id &&
        participant.exitedAt === row.occurredAt && games.get(participant.gameId)?.sessionId === payload.sessionId &&
        row.operationIntentId === null && receipt?.kind === 'STANDARD' && receipt.phase === 'NON_PHYSICAL' &&
        receipt.outcome.kind === 'COMMITTED' && receipt.intentId === null,
      'DATA_INVALID', 'Backup contains an invalid zero-chip exit');
    } else {
      const intent = intents.get(payload.redemption.operationIntentId);
      requireState(intent?.payload.kind === 'CHIP_REDEMPTION' && intent.id === row.operationIntentId &&
        intent.dataGenerationId === row.dataGenerationId && same(intent.terminalRedemption, payload.redemption) &&
        (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL') &&
        data.auditEvents.some((commit) => commit.operationIntentId === intent.id &&
          commit.correlationId === row.correlationId && commit.technicalRevision === row.technicalRevision &&
          commit.dataGenerationId === row.dataGenerationId && commit.receipt?.kind === 'STANDARD' &&
          commit.receipt.phase === 'FINAL' && commit.receipt.outcome.kind === 'COMMITTED' && commit.receipt.intentId === intent.id),
      'DATA_INVALID', 'Backup contains a redemption without its terminal intent and receipt');
    }
  }
  for (const participant of data.gameParticipants) {
    if (participant.status !== 'EXITED') continue;
    const evidence = participant.exitEvidence;
    if (evidence.kind === 'EXIT_WITHOUT_CHIPS') {
      const event = audit.get(evidence.auditEventId);
      requireState(event?.payload.action === 'CHIP_REDEMPTION_COMMITTED' && event.payload.kind === 'EXIT_WITHOUT_CHIPS' &&
        event.payload.participantId === participant.id, 'DATA_INVALID', 'Backup EXITED is missing its zero-chip audit');
    } else {
      const intent = intents.get(evidence.operationIntentId);
      requireState(intent?.payload.kind === 'CHIP_REDEMPTION' && intent.payload.participantId === participant.id &&
        intent.terminalRedemption?.participationEnded && intent.terminalRedemption.playerId === participant.playerId &&
        intent.terminalRedemption.sessionId === games.get(participant.gameId)?.sessionId,
      'DATA_INVALID', 'Backup EXITED is missing its full redemption');
    }
  }
  try {
    const ledger = validateLedger({ accounts: data.accounts, transactions: data.ledgerTransactions, entries: data.ledgerEntries,
      playerIds: players, liveSessions });
    const chips = projectChips(data.chipSets, data.chipMovements, data.operationIntents);
    checkMonetaryOpening(data);
    validateFunding(ledger, data.ledgerTransactions, data.chipMovements, data.operationIntents, data.gameRevisions, data.auditEvents);
    for (const game of data.games) {
      if (!liveSessions.has(game.sessionId) || !game.chipSetSnapshot) continue;
      const value = game.chipSetSnapshot.colors.reduce((sum, color) =>
        sum + BigInt(color.denominationCents) * BigInt(chips.sessionCount(game.sessionId, color.colorId)), 0n);
      const pool = data.accounts.find((account) => account.type === 'GAME_POOL' && account.ownerId === game.sessionId);
      requireState(value === BigInt((pool && ledger.balances.get(pool.id)) ?? 0),
        'DATA_INVALID', 'Backup pool and chip value differ');
    }
  } catch (error) {
    if (error instanceof FinanceError) throw new StorageError('DATA_INVALID', 'Backup financial history is invalid', { cause: error });
    throw error;
  }
}

export async function encodePayload(snapshot: object) {
  const payload = JSON.stringify(snapshot);
  const payloadBytes = encoder.encode(payload);
  requireState(payloadBytes.byteLength <= fileLimit, 'BACKUP_LIMIT_EXCEEDED', 'Backup payload exceeds byte limit');
  const checksum = await sha256(payloadBytes);
  const bytes = encoder.encode(JSON.stringify({
    format: 'POKER_LICZNIK_HOME_BACKUP', backupVersion: 1, protection: 'NONE', checksum, payload,
  }));
  requireState(bytes.byteLength <= fileLimit, 'BACKUP_LIMIT_EXCEEDED', 'Backup file exceeds byte limit');
  return bytes;
}

export async function encodeBackup(snapshot: Snapshot, environment: Environment, type: BackupType) {
  const bytes = await encodePayload(snapshot);
  await readBackup(new Blob([bytes]), environment, type);
  return bytes;
}

export async function readPayload(file: Blob) {
  requireState(file.size <= fileLimit, 'BACKUP_LIMIT_EXCEEDED', 'Backup file exceeds byte limit');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const raw = parseStrictJson(decodeJsonBytes(bytes));
  if (typeof raw === 'object' && raw && 'format' in raw && raw.format === 'POKER_LICZNIK_HOME_BACKUP' &&
    'backupVersion' in raw && raw.backupVersion !== 1) {
    throw new StorageError('UNKNOWN_CONTRACT_VERSION', 'Unsupported backup format version');
  }
  const envelope = contractSchemas.HomeBackupV1.safeParse(raw);
  requireState(envelope.success, 'VALIDATION_FAILED', 'Invalid NONE backup envelope');
  const payload = encoder.encode(envelope.data.payload);
  requireState(payload.byteLength <= fileLimit, 'BACKUP_LIMIT_EXCEEDED', 'Backup payload exceeds byte limit');
  requireState(await sha256(payload) === envelope.data.checksum, 'BACKUP_CHECKSUM_MISMATCH', 'Backup payload does not match checksum');
  return { payload: parseStrictJson(decodeJsonBytes(payload), true), checksum: envelope.data.checksum, bytes };
}

export async function readBackup(file: Blob, environment: Environment, type: BackupType) {
  return validateBackupPayload(await readPayload(file), environment, type);
}

export async function validateBackupPayload({ payload, checksum, bytes }: Awaited<ReturnType<typeof readPayload>>,
  environment: Environment, type: BackupType) {
  const snapshot = contractSchemas.HomeSnapshotV1.safeParse(payload);
  requireState(snapshot.success, 'VALIDATION_FAILED', 'Invalid backup snapshot');
  await checkSnapshot(snapshot.data, environment, type);
  return { snapshot: snapshot.data, checksum, bytes };
}
