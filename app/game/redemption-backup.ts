import { recordSchemas } from '../contracts';
import type { Uuid } from '../contracts';
import { locked, requireRootCas, rootToken } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Stores } from '../storage/internal/schema';
import { authorityOf, checkReceipt, readLocal, readRoot, same } from '../storage/internal/state';

// Stable work is derived from committed events rather than dispatch responses.
// A future file writer must bind its readback and acknowledgement to the same job and capture context.
export async function pendingRedemptionBackups(db: Stores, owner: Uuid, expected: RootToken, includeVerified = false) {
  return locked(db, true, async () => {
    const local = await readLocal(db);
    const main = db.main;
    return main.transaction('r', [main.getStore('metadata'), main.getStore('auditEvents'), main.getStore('backupHistory'),
      main.getStore('cashReconciliations'), main.getStore('chipInventories'), main.getStore('operationIntents'),
      main.getStore('gameParticipants'), main.getStore('games')], async () => {
      const root = await readRoot(db);
      requireRootCas(root, expected);
      requireState(local && same(authorityOf(root), local.context) && root.authorityStatus === 'ACTIVE' &&
        root.lease?.ownerId === owner && Date.parse(root.lease.expiresAt) > Date.now(),
      'AUTHORITY_DENIED', 'Backup discovery requires current ROOT/LOCAL authority and writer lease');
      if (root.transition || local.transition || root.pendingMigrationId || root.appProcess || root.activeOperationIntentId ||
        root.safetyGates.locks.length || root.safetyGates.cashCheckRequired || root.safetyGates.chipInventoryRequired) return [];
      const [audit, backups, cash, chips] = await Promise.all([
        main.getStore('auditEvents').toArray(), main.getStore('backupHistory').toArray(),
        main.getStore('cashReconciliations').toArray(), main.getStore('chipInventories').toArray(),
      ]);
      if ([...cash, ...chips].some((row) => row.dataGenerationId === root.dataGenerationId &&
        (row.status === 'PENDING' || row.status === 'MISMATCH'))) return [];
      const capture = rootToken(root);
      const events = audit.filter((event) => event.dataGenerationId === capture.dataGenerationId &&
        event.databaseId === capture.databaseId && event.installationId === capture.installationId);
      const work = [];
      const seen = new Set<Uuid>();
      for (const event of events) {
        const payload = event.payload;
        if (payload.action !== 'CHIP_REDEMPTION_COMMITTED') continue;
        const zero = payload.kind === 'EXIT_WITHOUT_CHIPS';
        if (zero) {
          const participant = await main.getStore('gameParticipants').get(payload.participantId);
          const game = participant && await main.getStore('games').get(participant.gameId);
          requireState(participant?.status === 'EXITED' && participant.playerId === payload.playerId &&
            participant.exitedAt === event.occurredAt && participant.exitEvidence.kind === 'EXIT_WITHOUT_CHIPS' &&
            participant.exitEvidence.auditEventId === event.id && game?.sessionId === payload.sessionId &&
            event.operationIntentId === null, 'DATA_INVALID', 'AUTO exit evidence is incomplete');
        } else {
          const intent = await main.getStore('operationIntents').get(payload.redemption.operationIntentId);
          requireState(intent?.payload.kind === 'CHIP_REDEMPTION' && intent.id === event.operationIntentId &&
            intent.dataGenerationId === event.dataGenerationId &&
            (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL') &&
            same(intent.terminalRedemption, payload.redemption) && event.receipt === null,
          'DATA_INVALID', 'AUTO redemption evidence is incomplete');
        }
        const commits = zero ? [event] : events.filter((candidate) =>
          candidate.operationIntentId === event.operationIntentId && candidate.correlationId === event.correlationId &&
          candidate.technicalRevision === event.technicalRevision && candidate.businessRevision === event.businessRevision &&
          candidate.authorityEpoch === event.authorityEpoch &&
          (candidate.payload.action === 'INTENT_COMMITTED' || candidate.payload.action === 'INTENT_RESOLVED_PARTIAL'));
        const [commit] = commits;
        const receipt = commit?.receipt;
        requireState(commits.length === 1 && commit && receipt?.kind === 'STANDARD' && receipt.outcome.kind === 'COMMITTED' &&
          receipt.phase === (zero ? 'NON_PHYSICAL' : 'FINAL') && receipt.intentId === event.operationIntentId &&
          receipt.commandId === event.correlationId && event.technicalRevision <= capture.technicalRevision &&
          receipt.recoveryRevision <= capture.recoveryRevision && event.businessRevision <= capture.businessRevision &&
          !seen.has(commit.id), 'DATA_INVALID', 'AUTO requires exactly one committed source receipt');
        checkReceipt(commit);
        seen.add(commit.id);

        const backup = backups.find(({ id }) => id === event.id);
        const verifiedAt = backup?.verifiedAt;
        const completed = backup && verifiedAt && recordSchemas.backupHistory.safeParse(backup).success &&
          backup.backupType === 'LOCAL' && backup.status === 'VERIFIED' && backup.fileName && backup.fileSize > 0 && backup.errorCode === null &&
          backup.environment === capture.environment && backup.dataGenerationId === capture.dataGenerationId &&
          backup.databaseId === capture.databaseId && backup.sourceInstallationId === capture.installationId &&
          backup.schemaVersion === root.schemaVersion &&
          backup.businessRevision >= receipt.businessRevision && backup.recoveryRevision >= receipt.recoveryRevision &&
          backup.technicalRevision >= receipt.technicalRevision &&
          backup.businessRevision <= backup.recoveryRevision && backup.recoveryRevision <= backup.technicalRevision &&
          events.some((marker) => marker.payload.action === 'BACKUP_VERIFIED' && marker.payload.backupId === backup.id &&
          recordSchemas.auditEvents.safeParse(marker).success &&
            marker.payload.checksum === backup.checksum &&
            marker.businessRevision >= backup.businessRevision && marker.businessRevision <= capture.businessRevision &&
            marker.technicalRevision > backup.technicalRevision && marker.technicalRevision <= capture.technicalRevision);
        if (includeVerified || !completed) work.push({
          backupId: event.id, kind: 'OPERATING' as const, trigger: 'AUTO' as const,
          dataGenerationId: event.dataGenerationId, businessRevision: event.businessRevision,
          source: { auditEventId: event.id, receiptEventId: commit.id, technicalRevision: receipt.technicalRevision,
            recoveryRevision: receipt.recoveryRevision, occurredAt: event.occurredAt },
          capture,
        });
      }
      return work;
    });
  });
}
