import { contractSchemas } from '../contracts';
import { checkSetupHash } from '../game/setup';
import { requireState } from '../storage/internal/schema';
import type { Environment } from '../storage/internal/schema';
import { parseSetup } from '../storage/internal/setup';
import type { Setup } from '../storage/internal/setup';
import { encodePayload, readPayload, validateBackupPayload } from './format';

import type { BackupType } from './format';

export async function readSetupBackup(file: Blob, environment: Environment) {
  return parseSetupPayload((await readPayload(file)).payload, environment);
}

async function parseSetupPayload(payload: unknown, environment: Environment) {
  if (!payload || typeof payload !== 'object' || !('kind' in payload) || payload.kind !== 'PRE_OPENING') return null;
  const parsed = contractSchemas.PreOpeningSnapshotV1.safeParse(payload);
  requireState(parsed.success && parsed.data.environment === environment, 'VALIDATION_FAILED', 'Invalid pre-opening backup');
  const setup = parseSetup({ players: parsed.data.players, chipSet: parsed.data.chipSet });
  await checkSetupHash(setup);
  return setup;
}

export async function encodeSetupBackup(setup: Setup, environment: Environment) {
  const bytes = await encodePayload({ kind: 'PRE_OPENING', configurationVersion: 1, environment, ...setup });
  await readSetupBackup(new Blob([bytes]), environment);
  return bytes;
}

export async function readRestoreSource(file: Blob, environment: Environment, type: BackupType) {
  const source = await readPayload(file);
  const setup = await parseSetupPayload(source.payload, environment);
  return setup ? { kind: 'PRE_OPENING' as const } :
    { kind: 'FINANCIAL' as const, copy: await validateBackupPayload(source, environment, type) };
}
