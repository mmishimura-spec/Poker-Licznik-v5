import { contractVersion } from '../build-info';
import { contractSchemas } from '../contracts';
import type { Uuid } from '../contracts';
import { signGameCommand } from '../game';
import type { openGame } from '../game';
import { rootToken } from '../storage/internal/guards';

export type Api = Awaited<ReturnType<typeof openGame>>;
export type Workspace = NonNullable<Awaited<ReturnType<Api['workspace']>>>;
export const id = () => contractSchemas.U.parse(crypto.randomUUID());
export const money = (cents: number | bigint) => {
  const exact = BigInt(cents), magnitude = exact < 0n ? -exact : exact;
  return (exact < 0n ? '−' : '') + (magnitude / 100n).toLocaleString('pl-PL') + ',' + String(magnitude % 100n).padStart(2, '0') + ' zł';
};
export function cents(value: FormDataEntryValue | null) {
  const text = String(value ?? '').trim().replace(',', '.');
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) throw new Error('Wpisz kwotę w złotych z maksymalnie dwoma miejscami po przecinku.');
  const [whole, fraction = ''] = text.split('.');
  return Number(BigInt(whole!) * 100n + BigInt(fraction.padEnd(2, '0')));
}
export function count(value: FormDataEntryValue | null) {
  if (!/^\d{1,6}$/.test(String(value ?? ''))) throw new Error('Wpisz całkowitą liczbę żetonów.');
  return Number(value);
}
export function gameDate() {
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' });
  return parts.format(new Date());
}

const commandBase = (commandId: Uuid) => ({ commandId, commandHash: '0'.repeat(64), contractVersion,
  idempotencyKey: commandId, issuedAt: new Date().toISOString() });
export async function prepare(work: Workspace, payload: unknown) {
  const expected = rootToken(work.root);
  const { installationId, databaseId, dataGenerationId, authorityEpoch, environment } = expected;
  return { expected, command: await signGameCommand({
    ...commandBase(id()), authority: { installationId, databaseId, dataGenerationId, authorityEpoch, environment },
    revisions: { expectedBusinessRevision: work.root.businessRevision, expectedDraftId: work.draft?.draftId ?? null,
      expectedDraftRevision: work.draft?.draftRevision ?? null, expectedIntentRevision: work.intent?.intentRevision ?? null }, payload,
  }) };
}

export async function send(api: Api, work: Workspace, payload: unknown) {
  const { command, expected } = await prepare(work, payload);
  if (work.root.authorityStatus === 'RECOVERY_PENDING') {
    const response = await api.recoveryControl(command, expected);
    if ('error' in response) throw new Error(response.error.code);
    return { response, instruction: undefined } as const;
  }
  const result = await api.dispatch(command, expected);
  const { response } = result;
  if ('error' in response) throw new Error(response.error.code);
  return { response, instruction: result.instruction } as const;
}

export async function prepareTransition(state: Awaited<ReturnType<Api['inspect']>>, payload: unknown) {
  const local = state.local;
  if (!local) throw new Error('Brak lokalnej tożsamości instalacji.');
  const commandId = id();
  const { installationId, authorityEpoch, authorityStatus, databaseId, dataGenerationId, environment } = local.context;
  return signGameCommand({ ...commandBase(commandId), expectedLocalRevision: local.revision,
    authority: { installationId, authorityEpoch, authorityStatus, databaseId, dataGenerationId, environment }, payload,
    revisions: { expectedBusinessRevision: state.root?.businessRevision ?? null,
      expectedDraftId: null, expectedDraftRevision: null, expectedIntentRevision: null } });
}
