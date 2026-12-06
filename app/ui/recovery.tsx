import { useState } from 'react';
import { contractSchemas } from '../contracts';
import { recoveryStepPlanHash } from '../game/physical';
import { cents, count, id, money } from './commands';
import { Counts, Field, Form, fromCounts, Tile } from './forms';
import type { OperationProps } from './operations';

type Intent = NonNullable<OperationProps['work']['intent']>;
type Scope = ReturnType<typeof contractSchemas.Scope.parse>;
type Input = ReturnType<typeof contractSchemas.PhysicalObservationInput.parse>;
export function Recovery(props: OperationProps) {
  const intent = props.work.intent;
  return intent ? <RecoveryScope key={intent.id} {...props} intent={intent} /> : null;
}

function RecoveryScope({ work, run, exec, disabled, intent }: OperationProps & { intent: Intent }) {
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
  return <Tile title="Operacja oczekuje na rozliczenie" className="danger">
    <p>Sprawdź, co rzeczywiście wykonano. Po ponownym uruchomieniu nie powtarzaj wypłaty ani wydania żetonów.</p>
    <dl><dt>Operacja</dt><dd>{intent.operationType}</dd><dt>Stan</dt><dd>{intent.status}</dd></dl>
    {intent.status === 'PHYSICAL_CONFIRMED' && !intent.recoverySteps.length ? <button className="primary" disabled={disabled}
      onClick={() => run(() => exec({ type: 'INTENT_COMMIT', intentId: intent.id }))}>Zatwierdź zapis w księdze</button> : <>
      <label>Zakres obserwacji<select value={key(scope)} onChange={event => setScope(event.target.value)}>
        {scopes.map(row => <option key={key(row.scope)} value={key(row.scope)}>{row.label}</option>)}
      </select></label>
      <h3>Trwały plan wybranego zakresu</h3>
      <ul className="details">{plan.cashMovements.map(row => <li key={row.movementPlanId}>
        {row.direction === 'CASH_IN' ? 'Przyjąć' : 'Wydać'} {money(row.amountCents)}</li>)}
        {plan.chipMovements.map(row => <li key={row.movementPlanId}>{work.set?.colors.find(color => color.colorId === row.colorId)?.displayName ??
          row.colorId} · {row.quantity} · {row.source} → {row.destination}</li>)}</ul>
      {active.observations.length > 0 && <details><summary>Zapisane obserwacje tego zakresu</summary>
        <ol>{active.observations.map(row => <li key={row.observationId}>{new Date(row.observedAt).toLocaleString('pl-PL')} · {row.effect}
          {row.reason ? ' · ' + row.reason : ''} · gotówka {row.cashInCents === null ? '—' : money(row.cashInCents)} / {row.cashOutCents === null ? '—' : money(row.cashOutCents)}</li>)}</ol>
      </details>}
      {(step?.status === 'PREPARED' || !step && intent.status === 'PREPARED') && !active.observations.length &&
        <Form label="Potwierdź wykonanie planu" run={run} disabled={disabled} action={async () => confirmScope({
          kind: 'PLAN_CONFIRMED', planHash: step ? await recoveryStepPlanHash(intent.id, step) : intent.planHash,
          observationId: id(), confirmedByOperator: true,
        })}><label className="check"><input type="checkbox" required /> Potwierdzam pełne wykonanie wskazanego planu.</label></Form>}
      {mayRecord && <div className="buttons"><button disabled={disabled} onClick={() => run(() => observe('NONE'))}>Nie wykonano żadnego ruchu</button>
        <button disabled={disabled} onClick={() => run(() => observe('UNKNOWN'))}>Skutek nieznany</button></div>}
      {mayRecord && <details><summary>Zapisz rzeczywiste wykonanie</summary>
        <Form key={key(scope)} label="Zapisz zaobserwowany skutek" run={run} disabled={disabled} action={d => observe(d.get('effect') === 'FULL' ? 'FULL' : 'PARTIAL', d)}>
          <label>Zakres wykonania<select name="effect"><option value="PARTIAL">Częściowy</option><option value="FULL">Pełny</option></select></label>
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
              {new Date(observation.observedAt).toLocaleString('pl-PL')} · {observation.effect}
            </option>)}
          </select></label>)}
          <label>Wynik uzgodnienia<select name="action"><option value="COMMIT_PARTIAL">Częściowy</option><option value="COMMIT_FULL">Pełny</option>
            <option value="CANCEL_NO_NET_EFFECT">Bez skutku netto</option></select></label><Field name="reason" label="Uzasadnienie" />
        </Form>
      </>}
    </>}
  </Tile>;
}
