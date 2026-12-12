import { useEffect, useState } from 'react';
import { contractSchemas } from '../contracts';
import { recoveryStepPlanHash } from '../game/physical';
import { cents, count, id, money } from './commands';
import { Counts, Field, Form, fromCounts, Tile } from './forms';
import type { OperationProps } from './operations';

type Intent = NonNullable<OperationProps['work']['intent']>;
type Scope = ReturnType<typeof contractSchemas.Scope.parse>;
type Input = ReturnType<typeof contractSchemas.PhysicalObservationInput.parse>;
type Plan = Intent['plan'];
export type FreshPreparation = Pick<Intent, 'planHash' | 'intentRevision' | 'dataGenerationId'> & {
  intentId: Intent['id']; stepId: Intent['id'] | null;
  authorityEpoch: OperationProps['work']['root']['authorityEpoch'];
  recoveryRevision: OperationProps['work']['root']['recoveryRevision'];
};
export function freshPreparation(work: OperationProps['work'], preparation?: FreshPreparation) {
  const { root, intent } = work;
  return intent && preparation?.intentId === intent.id && preparation.intentRevision === intent.intentRevision &&
    preparation.dataGenerationId === root.dataGenerationId && preparation.authorityEpoch === root.authorityEpoch &&
    preparation.recoveryRevision === root.recoveryRevision ? preparation : undefined;
}
const operationNames: Record<string, string> = {
  BUY_IN: 'Wydanie wpisowego', START_DEAL: 'Rozdanie startowe', REBUY: 'Dokupienie', CASH_WITHDRAWAL: 'Wypłata z rezerwy', GAME_SETTLEMENT: 'Rozliczenie gry',
  GAME_CANCELLATION: 'Anulowanie gry', SESSION_PLAYER_REMOVE: 'Usunięcie uczestnika', CORRECTION: 'Korekta', CHIP_EXCHANGE: 'Wymiana żetonów',
  CHIP_STOCK_CHANGE: 'Zmiana zapasu żetonów', CASH_SHORTAGE_REPLENISH: 'Uzupełnienie niedoboru gotówki', CASH_CONTROL_RESOLVE: 'Uzgodnienie gotówki',
  CHIP_CONTROL_RESOLVE: 'Uzgodnienie żetonów', CHIP_REDEMPTION: 'Zwrot żetonów',
};
const statusNames: Record<string, string> = {
  PREPARED: 'przygotowana, czeka na wykonanie', PHYSICAL_CONFIRMED: 'wykonanie potwierdzone, czeka na zapis w księdze',
  RECOVERY_REQUIRED: 'wymaga uzgodnienia skutku', COMMITTED: 'zapisana', CANCELLED: 'anulowana', RESOLVED_PARTIAL: 'rozliczona częściowo',
};
const places: Record<string, string> = { AVAILABLE: 'zapas dostępny', IN_GAME: 'w grze', DISABLED: 'wyłączone', MISSING: 'brakujące', EXTERNAL: 'poza kasetką' };
// UX-34: the four results of a physical operation, in the operator's words.
const effectNames: Record<string, string> = { FULL: 'pełne wykonanie', PARTIAL: 'częściowe wykonanie', NONE: 'brak skutku', UNKNOWN: 'skutek nieznany' };
export const effectName = (effect: string) => effectNames[effect] ?? effect;
export const operationName = (type: string) => operationNames[type] ?? type;
// UX-35: an untouched starting deal is the planned step of the start, not an interruption. Its sheet survives screen lock,
// app switching and restart; only the wording changes when the in-memory preparation is gone (never an automatic result).
export const dealPending = (intent: Intent | undefined) => Boolean(intent && intent.payload.kind === 'START_DEAL' &&
  intent.status === 'PREPARED' && !intent.observations.length && !intent.recoverySteps.length);
export const intentStatusName = (status: string) => statusNames[status] ?? status;

// UI2-04: one durable plan rendered as explicit operator instructions: who, which direction, how much, which colour and
// nominal, from where to where. The instruction is shown only for a stored intent, i.e. after the durable PREPARED.
export function PlanSteps({ work, plan, reference = false }: { work: OperationProps['work']; plan: Plan; reference?: boolean }) {
  const person = (playerId: string | null) => playerId ? work.players.find(row => row.id === playerId)?.displayName ?? 'gracz' : null;
  const color = (colorId: string) => work.set?.colors.find(row => row.colorId === colorId) ?? work.colors.find(row => row.colorId === colorId);
  const cashIn = plan.cashMovements.filter(row => row.direction === 'CASH_IN').reduce((sum, row) => sum + row.amountCents, 0);
  const cashOut = plan.cashMovements.filter(row => row.direction === 'CASH_OUT').reduce((sum, row) => sum + row.amountCents, 0);
  const chipValue = plan.chipMovements.reduce((sum, row) => sum + row.quantity * row.denominationCents, 0);
  return <>
    <ol className="plan">
      {plan.cashMovements.map(row => <li key={row.movementPlanId}>
        <strong>{reference ? (row.direction === 'CASH_IN' ? 'Planowana wpłata do kasy' : 'Planowana wypłata z kasy') :
          (row.direction === 'CASH_IN' ? 'Przyjmij do kasy' : 'Wydaj z kasy')} {money(row.amountCents)}</strong>
        {person(row.playerId) && <> · {row.direction === 'CASH_IN' ? 'od' : 'dla'} {person(row.playerId)}</>}</li>)}
      {plan.chipMovements.map(row => <li key={row.movementPlanId}>
        <strong><span className="swatch" style={{ backgroundColor: color(row.colorId)?.displayColor }} />{color(row.colorId)?.displayName ?? 'Kolor'} ·
          {' '}{row.quantity} szt. × {money(row.denominationCents)}</strong>
        {' '}· {places[row.source] ?? row.source} → {places[row.destination] ?? row.destination}
        {person(row.playerId) && <> · {person(row.playerId)}</>}</li>)}
      {!plan.cashMovements.length && !plan.chipMovements.length && <li>Plan nie wymaga ruchu gotówki ani żetonów.</li>}
    </ol>
    <p className="plan-total">Gotówka: {reference ? 'planowana wpłata' : 'przyjąć'} {money(cashIn)}, {reference ? 'planowana wypłata' : 'wydać'} {money(cashOut)} · Żetony: {plan.chipMovements.reduce((sum, row) => sum + row.quantity, 0)} szt.
      o wartości {money(chipValue)}</p>
  </>;
}
// UX-28: the starting deal as one table per player (cash received and chips by colour) with totals per colour, the
// pool and the cashbox afterwards. It is the same durable plan as PlanSteps, only grouped.
export function DealPlan({ work, plan }: { work: OperationProps['work']; plan: Plan }) {
  const colors = (work.set?.colors ?? []).filter(color => plan.chipMovements.some(row => row.colorId === color.colorId));
  // UX-32: the order of the player list.
  const planned = new Set(plan.chipMovements.map(row => row.playerId).concat(plan.cashMovements.map(row => row.playerId)));
  const players = work.players.map(row => row.id as string).filter(playerId => planned.has(playerId as never));
  const name = (playerId: string) => work.players.find(row => row.id === playerId)?.displayName ?? 'gracz';
  const chips = (playerId: string | null, colorId: string) => plan.chipMovements.filter(row =>
    (playerId === null || row.playerId === playerId) && row.colorId === colorId).reduce((sum, row) => sum + row.quantity, 0);
  const value = (playerId: string) => plan.chipMovements.filter(row => row.playerId === playerId)
    .reduce((sum, row) => sum + row.quantity * row.denominationCents, 0);
  const cash = (playerId: string) => plan.cashMovements.filter(row => row.playerId === playerId && row.direction === 'CASH_IN')
    .reduce((sum, row) => sum + row.amountCents, 0);
  const after = (playerId: string) => (work.reserves.get(playerId as never) ?? 0) + cash(playerId) - value(playerId);
  const stock = (colorId: string) => work.colors.find(row => row.colorId === colorId)?.stock.available ?? 0;
  return <div className="table-scroll"><table className="deal"><thead><tr><th>Gracz</th><th>Wpłata</th>
    {colors.map(color => <th key={color.colorId}><span className="swatch" style={{ backgroundColor: color.displayColor }} />{color.displayName}</th>)}
    <th>Do gry</th><th>Rezerwa po</th></tr></thead>
    <tbody>{players.map(playerId => <tr key={playerId}><td>{name(playerId)}</td><td>{money(cash(playerId))}</td>
      {colors.map(color => <td key={color.colorId}>{chips(playerId, color.colorId)}</td>)}
      <td>{money(value(playerId))}</td><td>{money(after(playerId))}</td></tr>)}</tbody>
    <tfoot><tr><th>Razem</th><th>{money(plan.cashInCents)}</th>{colors.map(color => <th key={color.colorId}>{chips(null, color.colorId)}</th>)}
      <th>{money(players.reduce((sum, row) => sum + value(row), 0))}</th><th>{money(players.reduce((sum, row) => sum + after(row), 0))}</th></tr>
      <tr><th>W kasetce po</th><th />{colors.map(color => <th key={color.colorId}>{stock(color.colorId) - chips(null, color.colorId)}</th>)}<th /><th /></tr></tfoot>
  </table></div>;
}

// UX-34: a summary of the deal in one line; the per-player table is available on demand.
function DealSummary({ work, plan }: { work: OperationProps['work']; plan: Plan }) {
  const players = new Set(plan.chipMovements.map(row => row.playerId)).size;
  const chips = plan.chipMovements.reduce((sum, row) => sum + row.quantity * row.denominationCents, 0);
  return <>
    <p className="summary">Graczy: {players} · wpłaty {money(plan.cashInCents)} · żetony do gry {money(chips)}</p>
    <details><summary>Szczegóły per gracz</summary><DealPlan work={work} plan={plan} /></details>
  </>;
}

export function Recovery(props: OperationProps) {
  const intent = props.work.intent;
  return intent ? <RecoveryScope key={intent.id} {...props} intent={intent} /> : null;
}

function RecoveryScope({ work, run, exec, api, disabled, intent, preparation }: OperationProps & { intent: Intent }) {
  const [scopeKey, setScope] = useState('');
  const [groups, setGroups] = useState(1);
  const scopes = [{ label: 'Operacja podstawowa', scope: { kind: 'ORIGINAL', intentId: intent.id } as Scope,
    observations: intent.observations, step: undefined },
  ...intent.recoverySteps.map(step => ({
    label: 'Krok ' + step.sequence + (step.action === 'FINISH' ? ' · dokończenie' : ' · kompensacja'),
    scope: { kind: 'STEP', intentId: intent.id, stepId: step.stepId } as Scope, observations: step.observations, step,
  }))];
  const key = (scope: Scope) => scope.kind === 'ORIGINAL' ? 'original' : scope.stepId;
  const active = scopes.find(row => key(row.scope) === scopeKey) ??
    scopes.find(row => row.step?.status === 'PREPARED' || row.step?.status === 'RECOVERY_REQUIRED') ?? scopes[0]!;
  const { step, scope } = active, plan = step?.plannedEffect ?? intent.plan;
  const latest = (row: typeof active) => row.observations.at(-1);
  const usable = (row: typeof active) => {
    const observation = latest(row);
    return observation && observation.effect !== 'UNKNOWN' && observation.confirmedByOperator &&
      observation.dataGenerationId === intent.dataGenerationId ? observation : null;
  };
  const selectable = scopes.every(row => usable(row));
  const readyForStep = selectable && !intent.recoverySteps.some(row => row.status === 'PREPARED') &&
    scopes.every(row => intent.selectedObservations.some(selected =>
      key(selected.scope) === key(row.scope) && selected.observationId === usable(row)!.observationId));
  const mayRecord = step?.status !== 'CANCELLED';
  const confirmScope = (observation: unknown) => step
    ? exec({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId: step.stepId, observation })
    : exec({ type: 'INTENT_CONFIRM', intentId: intent.id, observation });
  const observeScope = (observation: Input) => {
    const stepCanConfirm = step && step === intent.recoverySteps.at(-1) && step.status !== 'PHYSICAL_CONFIRMED';
    if (observation.effect !== 'UNKNOWN' && (stepCanConfirm || (!step && !intent.recoverySteps.length))) return confirmScope(observation);
    return exec({ type: 'RECOVERY_OBSERVE', intentId: intent.id, scope, observation });
  };
  const observe = (effect: Input['effect'], data?: FormData) => {
    const detailed = effect === 'FULL' || effect === 'PARTIAL';
    const cash: NonNullable<Input['cashMovements']> = detailed ? plan.cashMovements.flatMap((row, i) => {
      const amountCents = cents(data!.get('cash' + i));
      return amountCents ? [{ ...row, amountCents, kind: 'PLANNED' as const, observationMovementId: id(), reason: null }] : [];
    }) : [];
    if (data && intent.payload.kind === 'REBUY' && intent.payload.source === 'CASH' && data.get('refund')) {
      const amountCents = cents(data.get('refund'));
      if (amountCents) cash.push({ amountCents, direction: 'CASH_OUT', fundingId: intent.payload.fundingId,
        playerId: intent.payload.playerId, observationMovementId: id(), kind: 'UNPLANNED', movementPlanId: null,
        reason: String(data.get('reason') ?? '') });
    }
    const chips: NonNullable<Input['chipMovements']> = detailed ? plan.chipMovements.flatMap((row, i) => {
      const quantity = count(data!.get('chip' + i));
      return quantity ? [{ ...row, quantity, kind: 'PLANNED' as const, observationMovementId: id(), reason: null }] : [];
    }) : [];
    const sum = (direction: string) => cash.filter(row => row.direction === direction).reduce((total, row) => total + row.amountCents, 0);
    return observeScope({
      observationId: id(), observedAt: new Date().toISOString(), effect, confirmedByOperator: effect !== 'UNKNOWN',
      cashInCents: effect === 'UNKNOWN' ? null : sum('CASH_IN'), cashOutCents: effect === 'UNKNOWN' ? null : sum('CASH_OUT'),
      cashMovements: effect === 'UNKNOWN' ? null : cash, chipMovements: effect === 'UNKNOWN' ? null : chips,
      reason: String(data?.get('reason') || (effect === 'UNKNOWN' ? 'Nieznany skutek fizyczny' : 'Rzeczywista kontrola')),
    });
  };
  async function exchange(data: FormData) {
    if (intent.payload.kind !== 'CHIP_EXCHANGE' || step || !work.set) throw new Error('Wymiana wymaga właściwego zakresu i zestawu kolorów.');
    const { playerId } = intent.payload, version = work.set.id;
    const reason = String(data.get('reason') ?? '');
    const movements = Array.from({ length: groups }, (_, index) => {
      const side = (returned: boolean) => fromCounts(data, work.colors, (returned ? 'return' : 'issue') + index, true)
        .filter(row => row.quantity > 0).map(row => ({
          ...row, observationMovementId: id(), chipSetVersionId: version, playerId, reason,
          kind: 'UNPLANNED' as const, movementPlanId: null, denominationCents: work.colors.find(color => color.colorId === row.colorId)!.denominationCents,
          source: returned ? 'IN_GAME' as const : 'AVAILABLE' as const, destination: returned ? 'AVAILABLE' as const : 'IN_GAME' as const,
        }));
      const incoming = side(true), outgoing = side(false);
      if (!incoming.length || !outgoing.length) throw new Error('Wskaż obie strony każdej rzeczywistej wymiany.');
      return [...incoming, ...outgoing];
    });
    await observeScope({ observationId: id(), observedAt: new Date().toISOString(), effect: 'PARTIAL', confirmedByOperator: true,
      cashInCents: 0, cashOutCents: 0, cashMovements: [], chipMovements: movements.flat(), reason,
      exchangeBoundaries: movements.map(rows => ({ exchangeId: id(), movementIds: rows.map(row => row.observationMovementId) })),
    });
  }
  const untouched = intent.status === 'PREPARED' && !intent.observations.length && !intent.recoverySteps.length;
  const fresh = freshPreparation(work, preparation);
  const normal = untouched && fresh?.stepId === null && fresh.planHash === intent.planHash;
  const freshStep = step?.status === 'PREPARED' && fresh?.stepId === step.stepId;
  const committing = intent.status === 'PHYSICAL_CONFIRMED' && !intent.recoverySteps.length;
  const observationForPlan = (planHash: Intent['planHash'], observationId = id()) =>
    ({ kind: 'PLAN_CONFIRMED', planHash, observationId, confirmedByOperator: true });
  // UX-29: after the starting deal is booked, the game starts in the same action (the engine checks every funding again).
  // UX-23 R2: after a settlement no cash count follows, so the view returns to readiness unless a control is required.
  const startAfter = async () => {
    if (intent.payload.kind === 'START_DEAL') await exec({ type: 'SESSION_START', sessionId: intent.payload.sessionId });
    if (intent.payload.kind === 'GAME_SETTLEMENT') {
      const after = await api.workspace();
      if (after?.game?.status === 'COMPLETED' && !after.root.safetyGates.cashCheckRequired && !after.intent &&
        !after.controls.some(row => row.status === 'PENDING' || row.status === 'MISMATCH'))
        await exec({ type: 'COMPLETED_RETURN_READY', gameId: intent.payload.gameId });
    }
  };
  async function confirmAndCommit() {
    const observationId = id();
    const response = await exec({ type: 'INTENT_CONFIRM', intentId: intent.id,
      observation: observationForPlan(intent.planHash, observationId) });
    await exec({ type: 'INTENT_COMMIT', intentId: intent.id }, ({ root, intent: after }) => {
      // This is the exact snapshot used to sign COMMIT. CAS rejects a write between this check and dispatch.
      if (response.status !== 'COMMITTED' || !('result' in response) || response.result.phase !== 'PHYSICAL_CONFIRMED' ||
        response.result.intentId !== intent.id || !response.result.auditEventIds.length ||
        response.result.dataGenerationId !== work.root.dataGenerationId ||
        root.installationId !== work.root.installationId || root.databaseId !== work.root.databaseId ||
        root.dataGenerationId !== work.root.dataGenerationId || root.authorityEpoch !== work.root.authorityEpoch ||
        root.authorityStatus !== work.root.authorityStatus || root.businessRevision !== response.result.businessRevision ||
        root.recoveryRevision !== response.result.recoveryRevision || root.technicalRevision !== response.result.technicalRevision ||
        !after || after.id !== intent.id || after.planHash !== intent.planHash || after.status !== 'PHYSICAL_CONFIRMED' ||
        after.recoverySteps.length || after.observations.at(-1)?.observationId !== observationId ||
        after.selectedObservations.length !== 1 || after.selectedObservations[0]?.observationId !== observationId ||
        after.selectedObservations[0]?.scope.kind !== 'ORIGINAL' || after.selectedObservations[0]?.scope.intentId !== intent.id)
        throw new Error('PLAN_CONFIRMED_STATE_CHANGED');
    });
    await startAfter();
  }
  // UX-17: an established full execution after a restart is confirmed and booked in one action; no separate COMMIT step.
  async function establishedAndCommit() {
    await confirmScope(observationForPlan(intent.planHash));
    await exec({ type: 'INTENT_COMMIT', intentId: intent.id });
    await startAfter();
  }
  const deal = intent.payload.kind === 'START_DEAL';
  const dealOpen = deal && untouched;
  // UX-34: the deal's own outcomes in one action each. FULL books and starts the game; NONE cancels without effect;
  // PARTIAL books only the players who received everything (they are chosen explicitly); UNKNOWN is recorded for recovery.
  const dealRows = (players: Set<string>) => ({
    cash: intent.plan.cashMovements.filter(row => row.playerId && players.has(row.playerId))
      .map(row => ({ ...row, kind: 'PLANNED' as const, observationMovementId: id(), reason: null })),
    chips: intent.plan.chipMovements.filter(row => row.playerId && players.has(row.playerId))
      .map(row => ({ ...row, kind: 'PLANNED' as const, observationMovementId: id(), reason: null })),
  });
  async function partialDeal(data: FormData) {
    const all = [...new Set(intent.plan.chipMovements.map(row => row.playerId as string))];
    const dealt = new Set(all.filter(playerId => data.get('dealt-' + playerId)));
    if (!dealt.size) throw new Error('Nie zaznaczono żadnego gracza. Jeśli nic nie wydano, wybierz „Nic nie wydano”.');
    if (dealt.size === all.length) throw new Error('Zaznaczono wszystkich graczy. Pełne rozdanie zatwierdź przyciskiem „Zatwierdź rozdanie”.');
    const { cash, chips } = dealRows(dealt);
    const observationId = id(), reason = String(data.get('reason') ?? '');
    // A confirmed PARTIAL observation is stored and answered with RECOVERY_REQUIRED; the explicit resolution follows.
    await confirmScope({ observationId, observedAt: new Date().toISOString(), effect: 'PARTIAL', confirmedByOperator: true,
      cashInCents: cash.filter(row => row.direction === 'CASH_IN').reduce((sum, row) => sum + row.amountCents, 0),
      cashOutCents: 0, cashMovements: cash, chipMovements: chips, reason }).catch((error: unknown) => {
      if (!(error instanceof Error) || error.message !== 'RECOVERY_REQUIRED') throw error;
    });
    const stored = (await api.workspace())?.intent;
    if (stored?.id !== intent.id || stored.observations.at(-1)?.observationId !== observationId) throw new Error('PLAN_CONFIRMED_STATE_CHANGED');
    await exec({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'COMMIT_PARTIAL', reason,
      selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId }] });
  }
  async function noDeal() {
    const observationId = id(), reason = 'Rozdania nie wykonano';
    await confirmScope({ observationId, observedAt: new Date().toISOString(), effect: 'NONE', confirmedByOperator: true,
      cashInCents: 0, cashOutCents: 0, cashMovements: [], chipMovements: [], reason }).catch((error: unknown) => {
      if (!(error instanceof Error) || error.message !== 'RECOVERY_REQUIRED') throw error;
    });
    const stored = (await api.workspace())?.intent;
    if (stored?.id !== intent.id || stored.observations.at(-1)?.observationId !== observationId) throw new Error('PLAN_CONFIRMED_STATE_CHANGED');
    await exec({ type: 'RECOVERY_RESOLVE', intentId: intent.id, action: 'CANCEL_NO_NET_EFFECT', reason,
      selectedObservations: [{ scope: { kind: 'ORIGINAL', intentId: intent.id }, observationId }] });
  }
  const title = dealOpen ? (normal ? 'Rozdaj żetony i przyjmij wpłaty' : 'Rozdanie czeka na potwierdzenie') :
    normal || freshStep ? 'Wykonaj czynność fizyczną' : committing ? 'Dokończ zapis w księdze' : 'Operacja oczekuje na rozliczenie';
  // UI-02C: a fresh instruction prepared from a participant card further down is brought into view; nothing else changes.
  const instruction = normal || freshStep || dealOpen;
  useEffect(() => {
    if (instruction) document.getElementById('intent-' + intent.id)?.scrollIntoView?.({ block: 'start' });
  }, [instruction, intent.id]);
  return <Tile id={'intent-' + intent.id} title={title} className={normal || freshStep ? 'plan-sheet' : committing || dealOpen ? 'warning' : 'danger'}>
    <dl><div><dt>Operacja</dt><dd>{operationName(intent.operationType)}</dd></div><div><dt>Stan</dt><dd>{dealOpen && !normal ?
      'przygotowane, czeka na potwierdzenie wyniku' : untouched && !normal ? 'przygotowana wcześniej, ustal rzeczywisty skutek' : intentStatusName(intent.status)}</dd></div></dl>
    {normal && !deal && <>
      <p>Plan jest zapisany. Wykonaj dokładnie poniższe czynności, a potem potwierdź pełne wykonanie. Jeśli wykonano inaczej, wybierz właściwy skutek niżej.</p>
      <PlanSteps work={work} plan={intent.plan} />
      <Form label="Potwierdź wykonanie i zapisz" run={run} disabled={disabled} action={confirmAndCommit}>
        <label className="check"><input type="checkbox" required /> Potwierdzam pełne wykonanie wskazanego planu.</label>
      </Form>
      <h3>Wykonanie inne niż plan</h3>
    </>}
    {dealOpen && <>
      {normal ? <>
        <p>Plan rozdania jest zapisany. Przyjmij wpłaty i wydaj żetony zgodnie z tabelą, a potem zatwierdź całe rozdanie jednym potwierdzeniem.</p>
        <DealPlan work={work} plan={intent.plan} />
      </> : <>
        <p>Rozdanie przygotowano wcześniej, a widok odczytano ponownie (np. po wygaszeniu ekranu lub ponownym uruchomieniu).
          Nie powtarzaj rozdania. Zatwierdź je, jeśli wykonano całość; w przeciwnym razie wybierz rzeczywisty wynik niżej.</p>
        <DealSummary work={work} plan={intent.plan} />
      </>}
      <Form label="Zatwierdź rozdanie" run={run} disabled={disabled} action={normal ? confirmAndCommit : establishedAndCommit}>
        <label className="check"><input type="checkbox" required /> Potwierdzam, że wszystkie wpłaty przyjęto, a żetony wydano zgodnie z tabelą.</label>
      </Form>
      <h3>Rozdanie niepełne lub nieustalone</h3>
      <p>Wybierz rzeczywisty wynik. Nie powtarzaj już wydanych ruchów.</p>
      <details><summary>Częściowe — tylko część graczy otrzymała żetony</summary>
        <Form label="Zapisz częściowe rozdanie" run={run} disabled={disabled} action={partialDeal}>
          {work.players.filter(player => intent.plan.chipMovements.some(row => row.playerId === player.id)).map(player =>
            <label key={player.id} className="check"><input type="checkbox" name={'dealt-' + player.id} /> Otrzymał(a) żetony i wpłacił(a): {player.displayName}</label>)}
          <Field name="reason" label="Uzasadnienie" />
        </Form>
      </details>
      <div className="buttons"><button disabled={disabled} onClick={() => run(noDeal)}>Nic nie wydano — anuluj rozdanie</button>
        <button disabled={disabled} onClick={() => run(() => observe('UNKNOWN'))}>Skutek nieznany</button></div>
    </>}
    {!normal && !committing && !freshStep && !dealOpen && <p>Ustal, co rzeczywiście wykonano. Nie wykonuj ponownie czynności z zapisanego planu. Jeśli skutku nie da się ustalić, wybierz „Skutek nieznany”.</p>}
    {committing ? <>
      <p>Pełne wykonanie planu jest już potwierdzone i zapisane. Nie powtarzaj czynności fizycznej; dokończ wyłącznie zapis w księdze.</p>
      <button className="primary" disabled={disabled}
        onClick={() => run(async () => { await exec({ type: 'INTENT_COMMIT', intentId: intent.id }); await startAfter(); })}>Zatwierdź zapis w księdze</button></> : <>
      {!normal && !dealOpen && <label>Zakres obserwacji<select value={key(scope)} onChange={event => setScope(event.target.value)}>
        {scopes.map(row => <option key={key(row.scope)} value={key(row.scope)}>{row.label}</option>)}
      </select></label>}
      {!normal && !dealOpen && <><h3>{freshStep ? 'Wykonaj zapisany krok' : 'Zapisany plan do porównania z rzeczywistym skutkiem'}</h3>
        {deal && !step ? <DealSummary work={work} plan={plan} /> : <PlanSteps work={work} plan={plan} reference={!freshStep} />}</>}
      {active.observations.length > 0 && <details><summary>Zapisane obserwacje tego zakresu</summary>
        <ol>{active.observations.map(row => <li key={row.observationId}>{new Date(row.observedAt).toLocaleString('pl-PL')} · {effectName(row.effect)}
          {row.reason ? ' · ' + row.reason : ''} · gotówka {row.cashInCents === null ? '—' : money(row.cashInCents)} / {row.cashOutCents === null ? '—' : money(row.cashOutCents)}</li>)}</ol>
      </details>}
      {untouched && !normal && !dealOpen && <Form label="Zapisz ustalone pełne wykonanie" run={run} disabled={disabled}
        action={establishedAndCommit}>
        <label className="check"><input type="checkbox" required /> Ustaliłem, że zapisany plan wykonano w całości.</label>
      </Form>}
      {step?.status === 'PREPARED' && !active.observations.length &&
        <Form label="Potwierdź wykonanie planu" run={run} disabled={disabled} action={async () => confirmScope({
          kind: 'PLAN_CONFIRMED', planHash: step ? await recoveryStepPlanHash(intent.id, step) : intent.planHash,
          observationId: id(), confirmedByOperator: true,
        })}><label className="check"><input type="checkbox" required /> {freshStep ? 'Potwierdzam pełne wykonanie wskazanego planu.' : 'Ustaliłem, że zapisany krok wykonano w całości.'}</label></Form>}
      {mayRecord && !dealOpen && <div className="buttons"><button disabled={disabled} onClick={() => run(() => observe('NONE'))}>Nie wykonano żadnego ruchu</button>
        <button disabled={disabled} onClick={() => run(() => observe('UNKNOWN'))}>Skutek nieznany</button></div>}
      {mayRecord && <details><summary>{dealOpen ? 'Szczegóły: inne kwoty lub ilości' : 'Zapisz rzeczywiste wykonanie'}</summary>
        <Form key={key(scope)} label="Zapisz zaobserwowany skutek" run={run} disabled={disabled} action={d => observe(d.get('effect') === 'FULL' ? 'FULL' : 'PARTIAL', d)}>
          <label>Zakres wykonania<select name="effect"><option value="PARTIAL">Częściowe wykonanie</option><option value="FULL">Pełne wykonanie</option></select></label>
          {plan.cashMovements.map((row, i) => <Field key={row.movementPlanId} name={'cash' + i} label={'Faktyczna kwota ' + row.direction + ' (zł)'} mode="decimal" />)}
          {plan.chipMovements.map((row, i) => <Field key={row.movementPlanId} name={'chip' + i} label={'Faktyczne żetony · ' +
            (work.set?.colors.find(color => color.colorId === row.colorId)?.displayName ?? row.colorId) + ' · ' + row.destination} mode="numeric" />)}
          {intent.payload.kind === 'REBUY' && intent.payload.source === 'CASH' &&
            <Field name="refund" label="Rzeczywisty zwrot gotówki z tego samego dokupienia (zł)" mode="decimal" required={false} />}
          <Field name="reason" label="Uzasadnienie" />
        </Form>
      </details>}
      {!step && intent.payload.kind === 'CHIP_EXCHANGE' && <details><summary>Zapisz zaobserwowane wymiany poza planem</summary>
        <Form label="Zapisz obie strony wymian" run={run} disabled={disabled} action={exchange}>
          {Array.from({ length: groups }, (_, i) => <div key={i}><h3>Wymiana {i + 1}</h3>
            <p>Przyjęte od gracza</p><Counts colors={work.colors} prefix={'return' + i} required={false} />
            <p>Wydane graczowi</p><Counts colors={work.colors} prefix={'issue' + i} required={false} />
          </div>)}
          <button type="button" onClick={() => setGroups(groups + 1)}>Dodaj odrębną wymianę</button>
          {groups > 1 && <button type="button" onClick={() => setGroups(groups - 1)}>Usuń ostatnią wymianę z formularza</button>}
          <Field name="reason" label="Uzasadnienie rzeczywistych wymian" />
          <label className="check"><input type="checkbox" required /> Potwierdzam, że każda grupa obejmuje dwie strony tej samej fizycznej wymiany.</label>
        </Form>
      </details>}
      {usable(active)?.effect === 'NONE' && (step ? step.status !== 'CANCELLED' : !intent.recoverySteps.length) &&
        <Form label={step ? 'Anuluj krok bez skutku' : 'Anuluj potwierdzony brak skutku'} run={run} disabled={disabled}
          action={d => exec({ type: step ? 'RECOVERY_STEP_CANCEL' : 'INTENT_CANCEL', intentId: intent.id,
            ...(step ? { stepId: step.stepId } : {}), reason: d.get('reason') })}><Field name="reason" label="Uzasadnienie" /></Form>}
      {intent.status === 'RECOVERY_REQUIRED' && <>
        {readyForStep && <Form label="Przygotuj fizyczny krok recovery" run={run} disabled={disabled}
          action={d => exec({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, stepId: id(), action: d.get('action'),
            reason: d.get('reason') })}>
          <label>Krok<select name="action"><option value="FINISH">Dokończ plan</option><option value="REVERSE_PHYSICAL">Kompensuj skutki</option></select></label>
          <Field name="reason" label="Uzasadnienie kroku" />
        </Form>}
        <Form key={intent.intentRevision} label="Rozlicz wybrane fakty" run={run} disabled={disabled || !selectable} action={d => exec({
          type: 'RECOVERY_RESOLVE', intentId: intent.id, action: d.get('action'), reason: d.get('reason'),
          selectedObservations: scopes.map(row => ({ scope: row.scope, observationId: d.get(key(row.scope)) })),
        })}>
          {scopes.map(row => <label key={key(row.scope)}>{row.label}<select name={key(row.scope)} required defaultValue="">
            <option value="" disabled>{usable(row) ? 'Wybierz potwierdzoną obserwację' : 'Brak aktualnej potwierdzonej obserwacji'}</option>
            {row.observations.map(observation => <option key={observation.observationId} value={observation.observationId}
              disabled={usable(row)?.observationId !== observation.observationId}>
              {new Date(observation.observedAt).toLocaleString('pl-PL')} · {effectName(observation.effect)}
            </option>)}
          </select></label>)}
          <label>Wynik uzgodnienia<select name="action"><option value="COMMIT_PARTIAL">Częściowy</option><option value="COMMIT_FULL">Pełny</option>
            <option value="CANCEL_NO_NET_EFFECT">Bez skutku netto</option></select></label><Field name="reason" label="Uzasadnienie" />
        </Form>
      </>}
    </>}
  </Tile>;
}
