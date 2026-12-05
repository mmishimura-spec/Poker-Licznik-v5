import { locked } from '../storage/internal/guards';
import type { Stores } from '../storage/internal/schema';
import { authorityOf, checkReceipt, readLocal, readRoot, same } from '../storage/internal/state';

// Stable work is derived from committed events rather than dispatch responses.
// The file writer must use backupId as its idempotency key and verify the file before rotation.
export async function pendingRedemptionBackups(db: Stores) {
  return locked(db, true, async () => {
    const local = await readLocal(db);
    const main = db.main;
    return main.transaction('r', [main.getStore('metadata'), main.getStore('auditEvents'), main.getStore('backupHistory'),
      main.getStore('cashReconciliations'), main.getStore('chipInventories')], async () => {
      const root = await readRoot(db);
      if (!root || !local || !same(authorityOf(root), local.context) || root.authorityStatus !== 'ACTIVE' ||
        root.transition || local.transition || root.pendingMigrationId || root.appProcess || root.activeOperationIntentId ||
        root.safetyGates.locks.length || root.safetyGates.cashCheckRequired || root.safetyGates.chipInventoryRequired) return [];
      const [events, backups, cash, chips] = await Promise.all([
        main.getStore('auditEvents').toArray(), main.getStore('backupHistory').toArray(),
        main.getStore('cashReconciliations').toArray(), main.getStore('chipInventories').toArray(),
      ]);
      if ([...cash, ...chips].some((row) => row.dataGenerationId === root.dataGenerationId &&
        (row.status === 'PENDING' || row.status === 'MISMATCH'))) return [];
      const completed = new Set(backups.filter((backup) => backup.backupType === 'LOCAL' && backup.status === 'VERIFIED' &&
        backup.dataGenerationId === root.dataGenerationId && events.some((event) =>
          event.payload.action === 'BACKUP_VERIFIED' && event.payload.backupId === backup.id &&
          event.payload.checksum === backup.checksum && event.dataGenerationId === root.dataGenerationId)).map(({ id }) => id));
      return events.flatMap((event) => {
        if (event.payload.action !== 'CHIP_REDEMPTION_COMMITTED' || event.dataGenerationId !== root.dataGenerationId ||
          completed.has(event.id)) return [];
        const commit = event.payload.kind === 'EXIT_WITHOUT_CHIPS' ? event : events.find((candidate) =>
          candidate.operationIntentId === event.operationIntentId && candidate.correlationId === event.correlationId &&
          candidate.technicalRevision === event.technicalRevision && candidate.dataGenerationId === event.dataGenerationId &&
          (candidate.payload.action === 'INTENT_COMMITTED' || candidate.payload.action === 'INTENT_RESOLVED_PARTIAL'));
        if (commit?.receipt?.kind !== 'STANDARD' || commit.receipt.outcome.kind !== 'COMMITTED' ||
          commit.receipt.phase !== (event.payload.kind === 'EXIT_WITHOUT_CHIPS' ? 'NON_PHYSICAL' : 'FINAL')) return [];
        checkReceipt(commit);
        return [{ backupId: event.id, kind: 'OPERATING' as const, trigger: 'AUTO' as const,
          dataGenerationId: event.dataGenerationId, businessRevision: event.businessRevision }];
      });
    });
  });
}
