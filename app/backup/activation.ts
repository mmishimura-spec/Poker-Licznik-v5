import { contractSchemas } from '../contracts';
import type { AuditEvent, Uuid } from '../contracts';
import { advance } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { requireState } from '../storage/internal/schema';
import type { Binding, Root, Stores } from '../storage/internal/schema';
import { authorityOf, nextRevision, same } from '../storage/internal/state';
import { advanceTransition, inspect } from '../storage/internal/transition';
import { commandHash } from '../storage/internal/writer';
import { stageAudit } from './importer';

export interface TransitionOptions { owner: Uuid; expected: RootToken; localRevision: number }

export async function activateImported(db: Stores, input: unknown, { owner, expected, localRevision }: TransitionOptions) {
  const command = contractSchemas.CommandEnvelopeV1.parse(input);
  const { payload } = command;
  requireState(payload.type === 'TRANSFER_ACTIVATE' && await commandHash(command) === command.commandHash,
    'VALIDATION_FAILED', 'Invalid activation command');
  requireState(payload.mode !== 'EMERGENCY', 'AUTHORITY_DENIED', 'DEC-574 requires evidence of individual obligations');
  const state = await inspect(db);
  const root = state.root;
  requireState(root && state.local, 'AUTHORITY_DENIED', 'Activation requires initialized ROOT/LOCAL');
  if (state.stage === 'FINAL' && state.local.lastCompletedTransitionId === command.commandId) {
    const event = await db.main.getStore('auditEvents').where('[transitionIndexId+transitionIndexStage]')
      .equals([command.commandId, 'FINAL']).first();
    requireState(event?.payload.action === 'DEVICE_ACTIVATED' && event.receipt?.kind === 'TRANSITION' &&
      event.receipt.commandHash === command.commandHash && event.receipt.commandKey === command.idempotencyKey &&
      event.receipt.requestInstallationId === command.authority.installationId &&
      event.receipt.requestGenerationId === command.authority.dataGenerationId && command.authority.environment === root.environment,
    'IDEMPOTENCY_CONFLICT', 'Activation retry has a different identity');
    return 'FINAL';
  }
  const existing = state.binding;
  const from = existing?.from ?? authorityOf(root);
  const provenance = from.recoveryAuthorityBinding;
  requireState(provenance && provenance.backupId === payload.backupId &&
    (payload.mode === 'STANDARD' ? provenance.reason === 'RESTORE' && provenance.restoreId === payload.restoreId :
      provenance.reason === 'PLANNED_TRANSFER' && provenance.transferId === payload.transferId),
  'AUTHORITY_DENIED', 'Activation differs from imported provenance');
  const now = Date.now(), stamp = new Date(now).toISOString();
  const binding: Binding = existing ?? contractSchemas.TransitionBinding.parse({
    transitionId: command.commandId, kind: 'ACTIVATE', commandId: command.commandId, commandKey: command.idempotencyKey,
    commandHash: command.commandHash, from, to: { ...from, authorityStatus: 'ACTIVE',
      authorityEpoch: nextRevision(from.authorityEpoch), recoveryAuthorityBinding: null },
    sourceBackupId: provenance.backupId, frozenChecksum: provenance.checksum,
    acceptedLocalRevision: null, protectedBranch: null, createdAt: stamp,
  });
  const result = (next: Root, main?: AuditEvent) => {
    const { type, ...details } = payload;
    void type;
    return stageAudit(next, binding, { ...details, action: 'DEVICE_ACTIVATED',
      checksum: provenance.checksum, newGenerationId: next.dataGenerationId, transitionId: binding.transitionId,
      transitionStage: main ? 'FINAL' : 'MAIN_COMMITTED' }, now, main);
  };
  const transfer = payload.mode === 'TRANSFER' ? await db.main.getStore('deviceTransfers').get(payload.transferId) : undefined;
  if (payload.mode === 'TRANSFER' && !existing) {
    requireState(transfer?.status === 'RECOVERY_PENDING' && transfer.targetInstallationId === root.installationId &&
      transfer.backupId === provenance.backupId && transfer.checksum === provenance.checksum,
    'AUTHORITY_DENIED', 'Target does not own imported transfer');
  }
  return advanceTransition(db, binding, command, expected, localRevision, {
    preflight: async (current) => {
      if (current.binding) return;
      const live = current.root;
      requireState(live && same(authorityOf(live), from) && live.lease?.ownerId === owner &&
        Date.parse(live.lease.expiresAt) > Date.now() && !live.safetyGates.locks.length &&
        !live.safetyGates.cashCheckRequired && !live.safetyGates.chipInventoryRequired,
      'AUTHORITY_DENIED', 'Physical verification is incomplete');
      await requireCurrentControls(db, live, payload.cashReconciliationId, payload.chipInventoryId,
        payload.mode === 'STANDARD' ? 'RESTORE' : 'TRANSFER');
    },
    main: (current) => {
      requireState(current, 'DATA_INVALID', 'Activation lost ROOT');
      const next = advance(contractSchemas.metadata.parse({ ...current, ...binding.to, activatedAt: stamp }), 'R', now);
      return { root: next, event: result(next), ...(transfer && { transfer: {
        ...transfer, status: 'ACTIVATED', activatedAt: stamp, updatedAt: stamp,
        cashReconciliationId: payload.cashReconciliationId, chipInventoryId: payload.chipInventoryId,
      } }) };
    },
    final: result,
    ...(transfer && { finalizeTransferId: transfer.id }),
  }, now);
}

export async function requireCurrentControls(db: Stores, root: Root, cashId: Uuid, inventoryId: Uuid, trigger: 'RESTORE' | 'TRANSFER') {
  const [cash, chips] = await Promise.all([db.main.getStore('cashReconciliations').get(cashId),
    db.main.getStore('chipInventories').get(inventoryId)]);
  const game = root.activeGameId ? await db.main.getStore('games').get(root.activeGameId) : undefined;
  const setting = await db.main.getStore('settings').get('chips.activeChipSetVersionId');
  const expectedVersion = game?.status === 'IN_PROGRESS' || game?.status === 'COUNTING' ?
    game.chipSetVersionId : setting?.value;
  requireState(cash && chips && cash.trigger === trigger && chips.trigger === trigger &&
    cash.dataGenerationId === root.dataGenerationId && chips.dataGenerationId === root.dataGenerationId &&
    cash.businessRevision === root.businessRevision && chips.businessRevision === root.businessRevision &&
    (cash.status === 'MATCHED' || cash.status === 'RESOLVED') && cash.finalExpectedCashCents !== null &&
    cash.finalExpectedCashCents === cash.finalActualCashCents &&
    (chips.status === 'MATCHED' || chips.status === 'RESOLVED') && chips.chipSetVersionId === expectedVersion &&
    chips.finalCounts && same(chips.finalCounts, chips.observations.at(-1)?.expectedCounts),
  'AUTHORITY_DENIED', 'Authority transition requires matched current physical controls');
}
