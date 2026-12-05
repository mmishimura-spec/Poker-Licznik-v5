import type { Uuid } from '../contracts';
import { locked, requireRootCas } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Stores } from '../storage/internal/schema';
import { authorityOf, checkReceipt, readLocal, readRoot, same } from '../storage/internal/state';
import { readBackup } from './format';

export async function inspectObligations(db: Stores, owner: Uuid, expected: RootToken,
  candidates: readonly { type: 'LOCAL' | 'EXTERNAL'; file: Blob }[]) {
  return locked(db, true, async () => {
    const local = await readLocal(db);
    const { root, events, history } = await db.main.transaction('r',
      ['metadata', 'auditEvents', 'backupHistory'].map((name) => db.main.table(name)), async () => {
        const root = await readRoot(db);
        requireRootCas(root, expected);
        requireState(local && !local.transition && !root.transition && same(local.context, authorityOf(root)) &&
          root.authorityStatus === 'ACTIVE' && root.lease?.ownerId === owner && Date.parse(root.lease.expiresAt) > Date.now(),
        'AUTHORITY_DENIED', 'Backup obligations require current authority');
        const [events, history] = await Promise.all([
          db.main.getStore('auditEvents').toArray(), db.main.getStore('backupHistory').toArray(),
        ]);
        return { root, events, history };
      });
    const inBranch = events.filter((event) => event.databaseId === root.databaseId);
    const commits = new Map(inBranch.filter(({ receipt }) => receipt?.kind === 'STANDARD' &&
      receipt.phase === 'FINAL' && receipt.outcome.kind === 'COMMITTED')
      .map((event) => [event.correlationId, event]));
    const settlements = inBranch.filter((event) => {
      if (event.payload.action !== 'SESSION_SETTLED') return false;
      const commit = commits.get(event.correlationId);
      if (!commit || commit.technicalRevision !== event.technicalRevision ||
        commit.dataGenerationId !== event.dataGenerationId || commit.installationId !== event.installationId) return false;
      checkReceipt(commit);
      return true;
    });
    const covered = new Set<Uuid>();
    const current = new Set<'LOCAL' | 'EXTERNAL'>();
    const stableRoot = !root.pendingMigrationId && !root.appProcess && !root.activeOperationIntentId &&
      !root.safetyGates.locks.length && !root.safetyGates.cashCheckRequired && !root.safetyGates.chipInventoryRequired;
    for (const { type, file } of candidates) {
      // Damaged or unavailable files do not discharge any obligation.
      const copy = await readBackup(file, db.environment, type).catch(() => undefined);
      if (!copy) continue;
      const { snapshot, checksum } = copy;
      const technicalRevision = snapshot.data.metadata[0]!.technicalRevision;
      const record = history.find((row) => row.id === snapshot.backupId);
      if (snapshot.databaseId !== root.databaseId || !record || record.status !== 'VERIFIED' || !record.verifiedAt ||
        record.backupType !== type || record.checksum !== checksum || record.fileSize !== file.size ||
        record.databaseId !== snapshot.databaseId || record.environment !== snapshot.environment ||
        record.sourceInstallationId !== snapshot.sourceInstallationId || record.dataGenerationId !== snapshot.dataGenerationId ||
        record.schemaVersion !== snapshot.schemaVersion || record.businessRevision !== snapshot.businessRevision ||
        record.recoveryRevision !== snapshot.recoveryRevision || record.technicalRevision !== technicalRevision) continue;
      const verification = inBranch.find((event) => event.dataGenerationId === snapshot.dataGenerationId &&
        event.installationId === snapshot.sourceInstallationId && event.technicalRevision > technicalRevision &&
        event.payload.action === 'BACKUP_VERIFIED' && event.payload.backupId === snapshot.backupId &&
        event.payload.checksum === checksum && event.receipt?.kind === 'STANDARD' &&
        event.receipt.outcome.kind === 'COMMITTED');
      if (!verification) continue;
      checkReceipt(verification);
      if (type === 'EXTERNAL') {
        const byId = new Map(snapshot.data.auditEvents.map((event) => [event.id, event]));
        for (const settlement of settlements) if (same(settlement, byId.get(settlement.id))) covered.add(settlement.id);
      }
      if (stableRoot && snapshot.dataGenerationId === root.dataGenerationId && snapshot.sourceInstallationId === root.installationId &&
        snapshot.schemaVersion === root.schemaVersion && snapshot.businessRevision === root.businessRevision &&
        snapshot.recoveryRevision === root.recoveryRevision) current.add(type);
    }
    const after = await readRoot(db);
    requireRootCas(after, expected);
    requireState(after.lease?.ownerId === owner && Date.parse(after.lease.expiresAt) > Date.now(),
      'AUTHORITY_DENIED', 'Backup proof outlived its authority');
    return { pendingSettlementIds: settlements.filter((event) => !covered.has(event.id)).map((event) => event.id),
      missingCurrent: (['LOCAL', 'EXTERNAL'] as const).filter((type) => !current.has(type)) };
  });
}
