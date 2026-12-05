import { contractSchemas } from '../contracts';
import type { AuditEvent, Uuid } from '../contracts';
import { pendingRedemptionBackups } from '../game/redemption-backup';
import { locked, requireRootCas } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Stores } from '../storage/internal/schema';
import { authorityOf, checkReceipt, readLocal, readRoot, same } from '../storage/internal/state';

export type BackupSource = { auditEventId: Uuid; receiptEventId: Uuid };
export type AutoJob = BackupSource & { backupId: Uuid; kind: 'OPERATING' | 'SETTLEMENT' };
const triggerActions = ['SESSION_SETTLED', 'SESSION_STARTED', 'REBUY_COMMITTED',
  'CASH_WITHDRAWAL_COMMITTED', 'CHIP_EXCHANGE_COMMITTED'] as const;

export async function stageId(id: Uuid, label: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`PL5:BACKUP:1:${id}:${label}`)));
  digest[6] = (digest[6]! & 0x0f) | 0x40;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = Array.from(digest.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return contractSchemas.U.parse(hex.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5'));
}

function committedReceipt(events: AuditEvent[]) {
  return events.find(({ receipt }) => receipt?.kind === 'STANDARD' && receipt.outcome.kind === 'COMMITTED' &&
    (receipt.phase === 'FINAL' || receipt.phase === 'NON_PHYSICAL'));
}

function groupBy<T, K>(rows: readonly T[], key: (row: T) => K) {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }
  return groups;
}

export async function listAutoJobs(db: Stores, owner: Uuid, expected: RootToken) {
  const redemptions = await pendingRedemptionBackups(db, owner, expected);
  const jobs: AutoJob[] = redemptions.map(({ backupId, kind, source }) => ({ backupId, kind, ...source }));
  const main = db.main;
  const projected = await locked(db, true, async () => {
    const local = await readLocal(db);
    const names = ['metadata', 'auditEvents', 'backupHistory', 'accounts', 'ledgerEntries', 'ledgerTransactions',
      'cashReconciliations', 'chipInventories'] as const;
    return main.transaction('r', names.map((name) => main.getStore(name)), async () => {
      const root = await readRoot(db);
      requireRootCas(root, expected);
      requireState(local && same(authorityOf(root), local.context) && root.authorityStatus === 'ACTIVE' &&
        root.lease?.ownerId === owner && Date.parse(root.lease.expiresAt) > Date.now(),
      'AUTHORITY_DENIED', 'Backup discovery requires current authority');
      if (root.transition || local.transition || root.pendingMigrationId || root.appProcess || root.activeOperationIntentId ||
        root.safetyGates.locks.length || root.safetyGates.cashCheckRequired || root.safetyGates.chipInventoryRequired) return;
      const [audit, history, accounts, entries, transactions, cash, chips] = await Promise.all([
        main.getStore('auditEvents').toArray(), main.getStore('backupHistory').toArray(), main.getStore('accounts').toArray(),
        main.getStore('ledgerEntries').toArray(), main.getStore('ledgerTransactions').toArray(),
        main.getStore('cashReconciliations').toArray(), main.getStore('chipInventories').toArray(),
      ]);
      if ([...cash, ...chips].some((row) => row.dataGenerationId === root.dataGenerationId &&
        (row.status === 'PENDING' || row.status === 'MISMATCH'))) return;
      const current = audit.filter((event) => event.dataGenerationId === root.dataGenerationId &&
        event.databaseId === root.databaseId && event.installationId === root.installationId);
      const groups = new Map<number, AuditEvent[]>();
      for (const event of current) {
        const batch = groups.get(event.technicalRevision) ?? [];
        batch.push(event);
        groups.set(event.technicalRevision, batch);
      }
      const accountTypes = new Map(accounts.map((account) => [account.id, account.type]));
      const transactionsByRevision = groupBy(transactions, (row) => row.businessRevision);
      const entriesByTransaction = groupBy(entries, (row) => row.transactionId);
      const sources: { source: AuditEvent; commit: AuditEvent }[] = [];
      for (const events of groups.values()) {
        const commit = committedReceipt(events);
        if (!commit || events.some((row) => row.payload.action === 'CHIP_REDEMPTION_COMMITTED')) continue;
        checkReceipt(commit);
        const cancellation = events.find((row) => row.payload.action === 'SESSION_CANCELLED');
        const payload = cancellation?.payload;
        let source = events.find((row) => triggerActions.some((action) => row.payload.action === action));
        if (payload?.action === 'SESSION_CANCELLED') {
          const refunds = new Set(payload.fundingClosures.filter((row) => row.action === 'REFUND' && row.refundedCashCents > 0)
            .flatMap((row) => row.transactionIds));
          const cashPaid = payload.transactionIds.some((id) => refunds.has(id) && entriesByTransaction.get(id)?.some((entry) =>
            accountTypes.get(entry.accountId) === 'CASH' && entry.signedAmountCents < 0));
          if (cashPaid) source = cancellation;
        } else if (!source && 'ledger' in commit.payload && 'transactionIds' in commit.payload.ledger) {
          const ids = new Set(commit.payload.ledger.transactionIds);
          const deltas = new Map<Uuid, bigint>();
          for (const tx of transactionsByRevision.get(commit.businessRevision) ?? []) {
            if (!ids.has(tx.id)) continue;
            for (const entry of entriesByTransaction.get(tx.id) ?? []) {
              if (accountTypes.get(entry.accountId) === 'PLAYER_RESERVE') {
                deltas.set(entry.accountId, (deltas.get(entry.accountId) ?? 0n) + BigInt(entry.signedAmountCents));
              }
            }
          }
          if ([...deltas.values()].some((delta) => delta !== 0n)) source = commit;
        }
        if (source) sources.push({ source, commit });
      }
      return { sources, history, current };
    });
  });
  if (!projected) return [];
  const { sources, history, current } = projected;
  for (const { source, commit } of sources.sort((a, b) => a.source.technicalRevision - b.source.technicalRevision)) {
    const candidates: AutoJob[] = [{ backupId: source.id, kind: 'OPERATING', auditEventId: source.id, receiptEventId: commit.id }];
    if (source.payload.action === 'SESSION_SETTLED') {
      candidates.push({ ...candidates[0]!, backupId: await stageId(source.id, 'SETTLEMENT'), kind: 'SETTLEMENT' });
    }
    for (const job of candidates) {
      const row = history.find(({ id }) => id === job.backupId);
      if (!row || row.status !== 'VERIFIED' || row.backupType !== 'LOCAL' || row.databaseId !== expected.databaseId ||
        row.dataGenerationId !== expected.dataGenerationId || row.sourceInstallationId !== expected.installationId ||
        row.technicalRevision < source.technicalRevision || !current.some(({ payload }) =>
          payload.action === 'BACKUP_VERIFIED' && payload.backupId === job.backupId && payload.checksum === row.checksum)) jobs.push(job);
    }
  }
  return jobs;
}
