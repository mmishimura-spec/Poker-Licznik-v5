import { contractSchemas } from '../contracts';
import type { CommandEnvelope, Uuid } from '../contracts';
import type { Stores } from '../storage/internal/schema';
import Dexie from 'dexie';
import { StorageError } from '../storage/internal/schema';
import type { WriteResult } from '../storage/internal/writer';

export async function commandResult(db: Stores, command: CommandEnvelope, reply: WriteResult) {
  const identity = { contractVersion: 1, commandId: command.commandId, correlationId: command.commandId };
  if ('error' in reply) return contractSchemas.CommandResultV1.parse({
    ...identity, status: reply.status, error: reply.error,
    ...(reply.status === 'RECOVERY_REQUIRED' && { intentId: reply.intentId }),
  });
  const result = await db.main.transaction('r', db.main.getStore('metadata'), db.main.getStore('auditEvents'), async () => {
    const event = reply.auditEventId ? await db.main.getStore('auditEvents').get(reply.auditEventId) : undefined;
    const standard = event?.receipt?.kind === 'STANDARD' ? event.receipt : null;
    const audit = event ? await db.main.getStore('auditEvents').where('[technicalRevision+sequenceInCommit]')
      .between([event.technicalRevision, Dexie.minKey], [event.technicalRevision, Dexie.maxKey], true, true).toArray() : [];
    const scope = audit.filter((row) => row.correlationId === command.commandId && row.dataGenerationId === command.authority.dataGenerationId)
      .sort((a, b) => a.sequenceInCommit - b.sequenceInCommit);
    const tx = new Set<Uuid>(), moves = new Set<Uuid>();
    for (const { payload } of scope) {
      if ('ledger' in payload) for (const id of payload.ledger.transactionIds) tx.add(id);
      if ('chips' in payload) for (const id of payload.chips.movementIds) moves.add(id);
      if ('transactionIds' in payload) for (const id of payload.transactionIds) tx.add(id);
      if ('movementIds' in payload) for (const id of payload.movementIds) moves.add(id);
    }
    return { ...reply.revisions, dataGenerationId: command.authority.dataGenerationId, phase: standard?.phase ?? 'NON_PHYSICAL',
      intentId: standard?.intentId ?? null, auditEventIds: scope.map((row) => row.id), changed: reply.changed,
      transactionIds: [...tx], movementIds: [...moves] };
  });
  return contractSchemas.CommandResultV1.parse({ ...identity, status: reply.status, result });
}

export async function recoveryAfterWriteFailure(db: Stores, command: CommandEnvelope, error: unknown) {
  if (!(error instanceof StorageError) || !['STORAGE_QUOTA_EXCEEDED', 'TRANSACTION_ABORTED'].includes(error.code) ||
    !['INTENT_CONFIRM', 'INTENT_COMMIT', 'RECOVERY_STEP_CONFIRM', 'RECOVERY_RESOLVE'].includes(command.payload.type) ||
    !('intentId' in command.payload)) throw error;
  const root = await db.main.getStore('metadata').get('ROOT');
  if (!root || root.dataGenerationId !== command.authority.dataGenerationId ||
    root.activeOperationIntentId !== command.payload.intentId) throw error;
  return contractSchemas.CommandResultV1.parse({ contractVersion: 1, commandId: command.commandId, correlationId: command.commandId,
    status: 'RECOVERY_REQUIRED', intentId: command.payload.intentId, error: { code: 'RECOVERY_REQUIRED',
      correlationId: command.commandId, details: { intentId: command.payload.intentId }, errorSchemaVersion: 1,
      messageKey: 'error.RECOVERY_REQUIRED', recoveryRequired: true, retryable: false, severity: 'ERROR' } });
}
