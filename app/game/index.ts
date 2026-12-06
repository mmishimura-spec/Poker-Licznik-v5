import { readWorkspace } from './workspace';
import { readAllocationInput } from '../analysis/allocation-source';
import { readStatistics } from '../analysis/statistics';
import { activateImported } from '../backup/activation';
import type { TransitionOptions } from '../backup/activation';
import { importSnapshot, stageAudit } from '../backup/importer';
import type { ImportOptions } from '../backup/importer';
import { backupCoordinator } from '../backup/coordinator';
import { contractSchemas } from '../contracts';
import type { CommandEnvelope, Uuid } from '../contracts';
import { recoveryReserveBytes } from '../storage/internal/capacity-budget';
import { rootToken } from '../storage/internal/guards';
import type { RootToken } from '../storage/internal/guards';
import { openStores, requireState } from '../storage/internal/schema';
import type { Environment, Root, Stores } from '../storage/internal/schema';
import { cancelBootstrap, continueCommittedTransition, inspect, reserveInstallation } from '../storage/internal/transition';
import { commandHash, createInternalWriter, takeLease } from '../storage/internal/writer';
import { readRoot } from '../storage/internal/state';
import type { WriteResult } from '../storage/internal/writer';
import { estimateSpace, openingBalance, openingControlId } from './bootstrap';
import { closureRules } from './closures';
import { controlRules, recoveryControlRules } from './controls';
import { operationRules } from './operations';
import { recoveryStepPlanHash } from './physical';
import type { PhysicalPlan } from './physical';
import { playerRules } from './players';
import { commandResult, recoveryAfterWriteFailure } from './result';
import { pendingRedemptionBackups } from './redemption-backup';
import { redemptionRules } from './redemption';
import { recoveryRules } from './recovery';
import { revisionRules } from './revisions';
import { addSetupPlayer, readSetup, replaceSetup, saveSetupColors } from './setup';
import type { Setup } from '../storage/internal/setup';
import { readSetupBackup } from '../backup/setup';
import { sessionRules } from './sessions';

export { RedemptionRequiresSettlement } from './redemption';

export const gameRules = Object.freeze({ ...playerRules, ...sessionRules, ...controlRules, ...operationRules, ...closureRules,
  ...recoveryRules, ...redemptionRules, ...revisionRules });

export async function signGameCommand(input: unknown): Promise<CommandEnvelope> {
  const command = contractSchemas.CommandEnvelopeV1.parse(input);
  return { ...command, commandHash: await commandHash(command) };
}

export function gameDispatcher(db: Stores) {
  const dispatch = createInternalWriter(db, gameRules);
  return async (command: unknown, owner: Uuid, expected: RootToken): Promise<WriteResult & {
    instruction?: { intentId: Uuid; stepId: Uuid | null; planHash: string; plan: PhysicalPlan };
  }> => {
    const parsed = contractSchemas.CommandEnvelopeV1.parse(command);
    const availableStorageEstimateBytes = await estimateSpace().catch(() => null);
    // Staging and recovery have separate space budgets. The writer also checks the actual records against both.
    const mebibyte = 1024 ** 2;
    const result = await dispatch({ command: parsed, owner, expected, preflight: { status: 'PASS', context: expected,
      commandHash: parsed.commandHash, availableStorageEstimateBytes, requiredBytes: recoveryReserveBytes,
      reservedStorageBytes: recoveryReserveBytes, largestRecordBytes: 2 * mebibyte, estimatedBackupBytes: 256 * mebibyte } });
    if (result.status !== 'COMMITTED' || !result.auditEventId) return result;
    const eventId = result.auditEventId;
    const prepared = await db.main.transaction('r', [db.main.getStore('metadata'), db.main.getStore('operationIntents'), db.main.getStore('auditEvents')], async () => {
      const root = await db.main.getStore('metadata').get('ROOT');
      const event = await db.main.getStore('auditEvents').get(eventId);
      if (!root || root.technicalRevision !== result.revisions.technicalRevision || root.lease?.ownerId !== owner ||
        Date.parse(root.lease.expiresAt) <= Date.now() || !root.activeOperationIntentId ||
        event?.receipt?.kind !== 'STANDARD' || event.receipt.phase !== 'PREPARED' || event.operationIntentId !== root.activeOperationIntentId) return;
      const intent = await db.main.getStore('operationIntents').get(root.activeOperationIntentId);
      if (!intent) return;
      const stepId = event.payload.action === 'RECOVERY_STEP_PREPARED' && event.payload.stepId;
      const step = stepId ? intent.recoverySteps.find((item) => item.stepId === stepId && item.status === 'PREPARED') : undefined;
      const plan = event.payload.action === 'INTENT_PREPARED' && intent.status === 'PREPARED' ? intent.plan : step?.plannedEffect;
      return plan ? { intent, step, plan } : undefined;
    });
    if (!prepared) return result;
    const { intent, step, plan } = prepared;
    const planHash = step ? await recoveryStepPlanHash(intent.id, step) : intent.planHash;
    return { ...result, instruction: { intentId: intent.id, stepId: step?.stepId ?? null, planHash, plan } };
  };
}

export async function openGame(environment: Environment) {
  const db = await openStores(environment);
  const send = gameDispatcher(db);
  const backup = backupCoordinator(db);
  const resumeAuto = (owner: Uuid) => backup.flushAuto(owner).then(
    (completed) => ({ completed }),
    (error: unknown) => ({ error: error instanceof Error && 'code' in error ? error.code : 'TRANSACTION_ABORTED' }),
  );
  return {
    inspect: () => inspect(db),
    continueInstallation: async (transitionId: Uuid) => {
      const state = await inspect(db);
      const { binding, root, local } = state;
      if (state.stage === 'FINAL' && local?.lastCompletedTransitionId === transitionId) return 'FINAL' as const;
      requireState(binding?.transitionId === transitionId && root && local, 'AUTHORITY_DENIED', 'No matching committed installation');
      return continueCommittedTransition(db, binding, rootToken(root), local.revision, (next, main) => {
        const payload = main.payload;
        if (payload.action === 'OPENING_BALANCE_COMMITTED') {
          return stageAudit(next, binding, { action: 'DATABASE_INITIALIZED', transitionId,
            transitionStage: 'FINAL', cashReconciliationId: payload.cashReconciliationId,
            chipInventoryId: payload.openingMode ? null : openingControlId(binding, '1'), ledger: payload.ledger }, Date.now(), main);
        }
        requireState(payload.action === 'RESTORE_COMPLETED' || payload.action === 'EMERGENCY_TAKEOVER' ||
          payload.action === 'DEVICE_ACTIVATED', 'DATA_INVALID', 'Unexpected MAIN receipt');
        return stageAudit(next, binding, { ...payload, transitionStage: 'FINAL' }, Date.now(), main);
      });
    },
    cancelUncommittedBootstrap: async (transitionId: Uuid) => {
      const { binding, local } = await inspect(db);
      requireState(binding?.transitionId === transitionId && local, 'AUTHORITY_DENIED', 'No matching bootstrap');
      return cancelBootstrap(db, binding, local.revision);
    },
    workspace: () => readWorkspace(db),
    setup: () => readSetup(db),
    addSetupPlayer: (expected: Setup, input: unknown) => addSetupPlayer(db, expected, input),
    saveSetupColors: (expected: Setup, input: unknown) => saveSetupColors(db, expected, input),
    restoreSetup: async (expected: Setup, file: Blob) => {
      const restored = await readSetupBackup(file, db.environment);
      requireState(restored, 'VALIDATION_FAILED', 'Expected a pre-opening configuration backup');
      return replaceSetup(db, expected, restored);
    },
    backup,
    allocationInput: (...args: Parameters<typeof readAllocationInput> extends [Stores, ...infer Rest] ? Rest : never) =>
      readAllocationInput(db, ...args),
    statistics: (filter?: Parameters<typeof readStatistics>[1], rank?: Parameters<typeof readStatistics>[2]) =>
      readStatistics(db, filter, rank),
    activateImport: (command: unknown, options: TransitionOptions) => activateImported(db, command, options),
    importBackup: (command: unknown, options: ImportOptions, build: Root['activeBuild']) => importSnapshot(db, command, options, build),
    recoveryControl: (command: unknown, owner: Uuid, expected: RootToken) =>
      createInternalWriter(db, recoveryControlRules, { requireWebLocks: true, recoveryControl: true })({ command, owner, expected }),
    reserveInstallation: (installationId: Uuid) => reserveInstallation(db, installationId),
    openingBalance: async (input: unknown, build: Root['activeBuild']) => {
      const command = contractSchemas.CommandEnvelopeV1.parse(input);
      if (command.payload.type === 'OPENING_BALANCE' && !command.payload.openingMode) {
        const state = await inspect(db);
        requireState(state.binding?.kind === 'INITIALIZE' || state.stage === 'FINAL',
          'VALIDATION_FAILED', 'Select zero or historical opening');
      }
      return openingBalance(db, command, build);
    },
    lease: async (owner: Uuid, durationMs: number) => {
      const { root } = await inspect(db);
      requireState(root, 'AUTHORITY_DENIED', 'Opening must finish before taking the writer lease');
      await takeLease(db, rootToken(root), owner, durationMs, root.authorityStatus === 'RECOVERY_PENDING');
      await resumeAuto(owner);
      const current = await readRoot(db);
      requireState(current?.lease?.ownerId === owner, 'AUTHORITY_DENIED', 'Lease changed during backup recovery');
      return rootToken(current);
    },
    dispatch: async (input: unknown, owner: Uuid, expected: RootToken) => {
      const command = contractSchemas.CommandEnvelopeV1.parse(input);
      try {
        const raw = await send(command, owner, expected);
        const response = await commandResult(db, command, raw);
        const backupResult = raw.status === 'COMMITTED' && !raw.instruction ? await resumeAuto(owner) : undefined;
        return { response, ...(raw.instruction && { instruction: raw.instruction }), ...(backupResult && { backup: backupResult }) };
      } catch (error) {
        return { response: await recoveryAfterWriteFailure(db, command, error) };
      }
    },
    pendingRedemptionBackups: (owner: Uuid, expected: RootToken) => pendingRedemptionBackups(db, owner, expected),
    pendingRecovery: async () => {
      const { root } = await inspect(db);
      if (!root?.activeOperationIntentId) return null;
      const record = await db.main.getStore('operationIntents').get(root.activeOperationIntentId);
      return record ? { intentId: record.id, status: record.status, needsReview: true, intentRevision: record.intentRevision } : null;
    },
    close: () => { db.main.close(); db.local.close(); },
  };
}
