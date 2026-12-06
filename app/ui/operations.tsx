import { useState } from 'react';
import { SolverController, acceptSolver } from '../analysis/solver-client';
import type { SolverResult } from '../analysis/solver-client';
import type { Uuid } from '../contracts';
import { hashDomain } from '../game/context';
import { recoveryStepPlanHash } from '../game/physical';
import { cents, count, gameDate, id, money } from './commands';
import type { Api, Workspace } from './commands';
import { Counts, Field, Form, fromCounts, Tile } from './forms';
import type { Command, Run } from './forms';

export interface OperationProps { api: Api; owner: Uuid; work: Workspace; run: Run; exec: Command; disabled: boolean }
function PlayerSelect({ work, roster = true }: { work: Workspace; roster?: boolean }) {
  const values = roster ? work.roster.filter(row => row.status === 'SELECTED').map(row => [row.playerId, row.playerNameSnapshot]) :
    work.players.filter(row => row.status === 'ACTIVE').map(row => [row.id, row.displayName]);
  return <label>Gracz<select name="player" required defaultValue=""><option value="" disabled>Wybierz gracza</option>
    {values.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>;
}

export function CashControl({ work, run, exec, disabled }: OperationProps) {
  const game = work.game;
  const restore = work.root.authorityStatus === 'RECOVERY_PENDING';
  const open = work.controls.find(row => row.status === 'PENDING' || row.status === 'MISMATCH');
  const label = restore ? 'Kontrola po odtworzeniu' : game?.status === 'COMPLETED' ? 'Kontrola po grze' : !game ? 'Kontrola przed grą' : 'Kontrola w trakcie sesji';
  return <Tile title="Kontrola gotówki">
    <p>Stan według księgi <strong>{money(work.cash)}</strong></p>
    {open ? <>
      {open.status === 'MISMATCH' && <p role="alert">Rozbieżność: {money(open.observations.at(-1)?.differenceCents ?? 0)}.</p>}
      <Form label="Zapisz rzeczywiste liczenie" run={run} disabled={disabled} action={d => exec({ type: 'CASH_COUNT_RECORD', controlId: open.id,
        count: { kind: 'TOTAL', totalCents: cents(d.get('amount')) }, observationId: id(), reason: String(d.get('reason') || '') || null })}>
        <Field name="amount" label="Policzona gotówka (zł)" mode="decimal" />
        <Field name="reason" label="Uwagi do liczenia" required={false} />
      </Form>
      {open.status === 'MISMATCH' && open.observations.at(-1)?.differenceCents === 0 && <Form label="Zakończ uzgodnienie" run={run} disabled={disabled} action={d =>
        exec({ type: 'CASH_CONTROL_RESOLVE', controlId: open.id, stage: 'FINAL_RECONCILED', cause: d.get('cause'),
          evidence: null, reason: d.get('reason') })}>
        <label>Przyczyna<select name="cause"><option value="CR01">Ponowne liczenie</option><option value="CR07">Uzupełniony niedobór</option></select></label>
        <Field name="reason" label="Uzasadnienie" />
      </Form>}
      {!restore && open.status === 'MISMATCH' && (open.observations.at(-1)?.differenceCents ?? 0) < 0 && <Form label="Przygotuj uzupełnienie niedoboru" run={run} disabled={disabled}
        action={d => exec({ type: 'CASH_SHORTAGE_REPLENISH', controlId: open.id, amountCents: cents(d.get('amount')), reason: d.get('reason') })}>
        <Field name="amount" label="Kwota uzupełnienia (zł)" mode="decimal" /><Field name="reason" label="Przyczyna" />
      </Form>}
    </> : <button disabled={disabled} onClick={() => run(() => exec({ type: 'CASH_CONTROL_START', controlId: id(),
      trigger: restore ? 'RESTORE' : !game ? 'BEFORE_GAME' : game.status === 'COMPLETED' ? 'AFTER_GAME' : 'MANUAL',
      sessionId: restore ? null : game?.sessionId ?? null }))}>{label}</button>}
  </Tile>;
}

export function ChipControl({ work, run, exec, disabled }: OperationProps) {
  const restore = work.root.authorityStatus === 'RECOVERY_PENDING';
  const open = work.inventories.find(row => row.status === 'PENDING' || row.status === 'MISMATCH');
  return <Tile title="Inwentaryzacja żetonów">
    {open ? <>
      {open.status === 'MISMATCH' && <p role="alert">Niezgodność liczby żetonów. Sprawdź każdy kolor i kategorię.</p>}
      <Form label="Zapisz rzeczywiste ilości" run={run} disabled={disabled} action={d => exec({ type: 'CHIP_COUNT_RECORD', inventoryId: open.id,
        observationId: id(), reason: String(d.get('reason') || '') || null, counts: open.expectedCounts.map(({ colorId }) =>
          ({ colorId, available: count(d.get(colorId + 'a')), inGame: count(d.get(colorId + 'g')),
            disabled: count(d.get(colorId + 'd')), missing: count(d.get(colorId + 'm')) })) })}>
        {open.expectedCounts.map(row => <div key={row.colorId} className="field-grid">
          <h3>{work.set?.colors.find(color => color.colorId === row.colorId)?.displayName ?? row.colorId}</h3>
          <Field name={row.colorId + 'a'} label={'Dostępne · oczekiwane ' + row.available} mode="numeric" />
          <Field name={row.colorId + 'g'} label={'W grze · oczekiwane ' + row.inGame} mode="numeric" />
          <Field name={row.colorId + 'd'} label={'Wyłączone · oczekiwane ' + row.disabled} mode="numeric" />
          <Field name={row.colorId + 'm'} label={'Brakujące · oczekiwane ' + row.missing} mode="numeric" />
        </div>)}
        <Field name="reason" label="Uwagi do liczenia" required={false} />
      </Form>
      {open.status === 'MISMATCH' && <Form label="Zakończ uzgodnienie" run={run} disabled={disabled} action={d =>
        exec({ type: 'CHIP_CONTROL_RESOLVE', inventoryId: open.id, reason: d.get('reason') })}><Field name="reason" label="Uzasadnienie" /></Form>}
    </> : work.set && <button disabled={disabled} onClick={() => run(() => exec({ type: 'CHIP_CONTROL_START',
      versionId: work.set!.id, inventoryId: id(), sessionId: restore ? null : work.game?.sessionId ?? null,
      trigger: restore ? 'RESTORE' : 'MANUAL' }))}>Rozpocznij liczenie kolorów</button>}
  </Tile>;
}

export function Recovery({ work, run, exec, disabled }: OperationProps) {
  const intent = work.intent;
  if (!intent) return null;
  const step = intent.recoverySteps.find(row => row.status === 'PREPARED');
  const plan = step?.plannedEffect ?? intent.plan;
  const scope = step ? { kind: 'STEP', intentId: intent.id, stepId: step.stepId } : { kind: 'ORIGINAL', intentId: intent.id };
  const last = intent.observations.at(-1);
  const selectedFacts = [
    ...(last && last.effect !== 'UNKNOWN' ? [{ scope: { kind: 'ORIGINAL', intentId: intent.id },
      observationId: last.observationId }] : []),
    ...intent.recoverySteps.flatMap(row => {
      const latest = row.observations.at(-1);
      return latest && latest.effect !== 'UNKNOWN' ? [{ scope: { kind: 'STEP', intentId: intent.id, stepId: row.stepId },
        observationId: latest.observationId }] : [];
    }),
  ];
  const observe = (effect: 'NONE' | 'UNKNOWN' | 'PARTIAL' | 'FULL', data?: FormData) => {
    const known = effect !== 'UNKNOWN', detailed = effect === 'PARTIAL' || effect === 'FULL';
    const unplanned = detailed && data?.get('unplanned') === 'on' && intent.operationType === 'CHIP_EXCHANGE' && !step;
    const cashMovements = detailed ? plan.cashMovements.flatMap((row, i) => {
      const amountCents = cents(data!.get('cash' + i));
      return amountCents ? [{ ...row, amountCents, kind: 'PLANNED', observationMovementId: id(), reason: null }] : [];
    }) : [];
    const chipMovements = detailed ? plan.chipMovements.flatMap((row, i) => {
      const quantity = count(data!.get('chip' + i));
      return quantity ? [{ ...row, quantity, kind: unplanned ? 'UNPLANNED' : 'PLANNED',
        movementPlanId: unplanned ? null : row.movementPlanId, observationMovementId: id(),
        reason: unplanned ? data!.get('reason') : null }] : [];
    }) : [];
    const total = (direction: string) => cashMovements.filter(row => row.direction === direction).reduce((sum, row) => sum + row.amountCents, 0);
    const observation = { observationId: id(), observedAt: new Date().toISOString(), effect, confirmedByOperator: known,
      cashInCents: known ? total('CASH_IN') : null, cashOutCents: known ? total('CASH_OUT') : null,
      cashMovements: known ? cashMovements : null, chipMovements: known ? chipMovements : null,
      ...(unplanned ? { exchangeBoundaries: [{ exchangeId: id(), movementIds: chipMovements.map(row => row.observationMovementId) }] } : {}),
      reason: data?.get('reason') || (known ? 'Wynik rzeczywistej kontroli' : 'Nieznany skutek fizyczny') };
    if (known && step) return exec({ type: 'RECOVERY_STEP_CONFIRM', intentId: intent.id, stepId: step.stepId, observation });
    if (known && !intent.recoverySteps.length) return exec({ type: 'INTENT_CONFIRM', intentId: intent.id, observation });
    return exec({ type: 'RECOVERY_OBSERVE', intentId: intent.id, scope, observation });
  };
  return <Tile title="Operacja oczekuje na rozliczenie" className="danger">
    <p>Sprawdź, co rzeczywiście wykonano. Po ponownym uruchomieniu nie powtarzaj wypłaty ani wydania żetonów.</p>
    <dl><dt>Operacja</dt><dd>{intent.operationType}</dd><dt>Stan</dt><dd>{intent.status}</dd>
      <dt>Gotówka w planie</dt><dd>{money(plan.cashInCents)} wejście · {money(plan.cashOutCents)} wyjście</dd></dl>
    <ul className="details">{plan.cashMovements.map((row, i) => <li key={i}>{row.direction === 'CASH_IN' ? 'Przyjąć' : 'Wydać'} {money(row.amountCents)}</li>)}
      {plan.chipMovements.map((row, i) => <li key={'chip' + i}>{work.set?.colors.find(color => color.colorId === row.colorId)?.displayName ?? row.colorId} · {row.quantity} · {row.source} → {row.destination}</li>)}</ul>
    {intent.status === 'PHYSICAL_CONFIRMED' && !step ? <button className="primary" disabled={disabled} onClick={() =>
      run(() => exec({ type: 'INTENT_COMMIT', intentId: intent.id }))}>Zatwierdź zapis w księdze</button> : <>
      {(step || intent.status === 'PREPARED') && <Form label="Potwierdź wykonanie planu" run={run} disabled={disabled} action={async () => {
        const planHash = step ? await recoveryStepPlanHash(intent.id, step) : intent.planHash;
        return exec({ type: step ? 'RECOVERY_STEP_CONFIRM' : 'INTENT_CONFIRM', intentId: intent.id,
          ...(step ? { stepId: step.stepId } : {}), observation: { kind: 'PLAN_CONFIRMED', planHash,
            observationId: id(), confirmedByOperator: true } });
      }}><label className="check"><input type="checkbox" required /> Sprawdziłem i potwierdzam pełne wykonanie wskazanego planu.</label></Form>}
      <div className="buttons"><button disabled={disabled} onClick={() => run(() => observe('NONE'))}>Nie wykonano żadnego ruchu</button>
        <button disabled={disabled} onClick={() => run(() => observe('UNKNOWN'))}>Skutek nieznany</button></div>
      {(plan.cashMovements.length > 0 || plan.chipMovements.length > 0) && <details><summary>Zapisz rzeczywiste wykonanie</summary>
        <Form label="Zapisz zaobserwowany skutek" run={run} disabled={disabled} action={d => observe(d.get('effect') === 'FULL' ? 'FULL' : 'PARTIAL', d)}>
          <label>Zakres wykonania<select name="effect"><option value="PARTIAL">Częściowy</option><option value="FULL">Pełny</option></select></label>
          {intent.operationType === 'CHIP_EXCHANGE' && !step && <label className="check"><input name="unplanned" type="checkbox" />
            Ilości dotyczą jednej rzeczywistej wymiany poza planem. Potwierdzam obie strony tej samej wymiany.</label>}
          {plan.cashMovements.map((row, i) => <Field key={i} name={'cash' + i} label={'Faktyczna kwota ' + row.direction + ' (zł)'} mode="decimal" />)}
          {plan.chipMovements.map((row, i) => <Field key={i} name={'chip' + i} label={'Faktyczne żetony · ' +
            (work.set?.colors.find(color => color.colorId === row.colorId)?.displayName ?? row.colorId) + ' · ' + row.destination} mode="numeric" />)}
          <Field name="reason" label="Uzasadnienie" />
        </Form></details>}
      {last?.effect === 'NONE' && !intent.recoverySteps.length && <Form label="Anuluj potwierdzony brak skutku" run={run} disabled={disabled}
        action={d => exec({ type: 'INTENT_CANCEL', intentId: intent.id, reason: d.get('reason') })}><Field name="reason" label="Uzasadnienie" /></Form>}
      {intent.status === 'RECOVERY_REQUIRED' && !step && intent.selectedObservations.length > 0 &&
        <Form label="Przygotuj fizyczny krok recovery" run={run} disabled={disabled}
          action={d => exec({ type: 'RECOVERY_STEP_PREPARE', intentId: intent.id, stepId: id(), action: d.get('action'),
            reason: d.get('reason') })}>
          <label>Krok<select name="action"><option value="FINISH">Dokończ plan</option><option value="REVERSE_PHYSICAL">Kompensuj skutki</option></select></label>
          <Field name="reason" label="Uzasadnienie kroku" />
        </Form>}
      {intent.status === 'RECOVERY_REQUIRED' && selectedFacts.length > 0 &&
        <Form label="Rozlicz wybrane fakty" run={run} disabled={disabled} action={d => exec({ type: 'RECOVERY_RESOLVE', intentId: intent.id,
          action: d.get('action'), reason: d.get('reason'), selectedObservations: selectedFacts })}>
          <label>Wynik uzgodnienia<select name="action"><option value="COMMIT_PARTIAL">Częściowy</option><option value="COMMIT_FULL">Pełny</option>
            <option value="CANCEL_NO_NET_EFFECT">Bez skutku netto</option></select></label><Field name="reason" label="Uzasadnienie" />
        </Form>}
    </>}
  </Tile>;
}

const stockOperations = [
  ['STOCK_ADD', 'EXTERNAL', 'AVAILABLE', 'Dodaj do zapasu'],
  ['STOCK_REMOVE', 'AVAILABLE', 'EXTERNAL', 'Usuń z zapasu dostępnego'],
  ['STOCK_REMOVE', 'DISABLED', 'EXTERNAL', 'Usuń z zapasu wyłączonego'],
  ['STOCK_DISABLE', 'AVAILABLE', 'DISABLED', 'Wyłącz z obiegu'],
  ['STOCK_ENABLE', 'DISABLED', 'AVAILABLE', 'Przywróć do obiegu'],
  ['STOCK_MISSING', 'AVAILABLE', 'MISSING', 'Odnotuj brak w zapasie dostępnym'],
  ['STOCK_MISSING', 'DISABLED', 'MISSING', 'Odnotuj brak w zapasie wyłączonym'],
  ['STOCK_FOUND', 'MISSING', 'AVAILABLE', 'Odnaleziono dostępne'],
  ['STOCK_FOUND', 'MISSING', 'DISABLED', 'Odnaleziono wyłączone'],
] as const;
export function StockChanges({ work, run, exec, disabled }: OperationProps) {
  if (!work.set || (work.game && work.game.status !== 'COMPLETED')) return null;
  return <Tile title="Zmiana zapasu">
    <Form label="Przygotuj zmianę zapasu" run={run} disabled={disabled || Boolean(work.intent)} action={data => {
      const row = stockOperations[Number(data.get('action'))];
      if (!row) throw new Error('Wybierz rodzaj zmiany.');
      return exec({ type: 'CHIP_STOCK_CHANGE', versionId: work.set!.id, action: row[0], reason: data.get('reason'),
        counts: fromCounts(data, work.colors, 'stock', true).filter(color => color.quantity > 0)
          .map(color => ({ ...color, source: row[1], destination: row[2] })) });
    }}><label>Rodzaj zmiany<select name="action">{stockOperations.map((row, i) => <option key={i} value={i}>{row[3]}</option>)}</select></label>
      <Counts colors={work.colors} prefix="stock" required={false} /><Field name="reason" label="Uzasadnienie zmiany" />
    </Form>
  </Tile>;
}

function Cancellation({ work, run, exec, disabled }: OperationProps) {
  const game = work.game;
  if (!game || game.status === 'COMPLETED') return null;
  const closed = new Set(work.intents.flatMap(intent => intent.fundingClosures.map(row => row.fundingId)));
  const funds = work.intents.flatMap(intent => intent.terminalFundingEvents).filter(row => !closed.has(row.fundingId));
  const blocked = work.roster.some(row => row.status === 'EXITED') || work.intents.some(intent => intent.terminalRedemption);
  if (blocked) return <Tile title="Anulowanie gry"><p>Anulowanie jest niedostępne po zwrocie lub trwałym zakończeniu udziału. Użyj standardowego rozliczenia.</p></Tile>;
  return <Tile title="Anulowanie gry"><details><summary>Przygotuj anulowanie</summary>
    <Form label="Sprawdź i przygotuj anulowanie" run={run} disabled={disabled || Boolean(work.intent)} action={data => exec({
      type: 'GAME_CANCELLATION', sessionId: game.sessionId, reason: data.get('reason'),
      refundChoices: funds.map(row => ({ fundingId: row.fundingId, action: data.get(row.fundingId) })),
      returnedChips: fromCounts(data, work.colors, 'cancel', work.colors.every(color => color.onTable === 0)).filter(row => row.quantity > 0),
    })}>
      {funds.map(row => <label key={row.fundingId}>{work.players.find(player => player.id === row.playerId)?.displayName} · {money(row.allocatedCents)}
        <select name={row.fundingId} required defaultValue=""><option value="" disabled>Wybierz dyspozycję</option>
          <option value="KEEP">Zachowaj w rezerwie</option><option value="REFUND">Zwrot gotówki</option></select></label>)}
      {work.colors.some(color => color.onTable > 0) && <Counts colors={work.colors} prefix="cancel" />}
      <Field name="reason" label="Powód anulowania" />
    </Form>
    </details></Tile>;
}

export function GamePanel(props: OperationProps) {
  const { work, exec, disabled, run, api, owner } = props;
  const [solver] = useState(() => new SolverController());
  const [preview, show] = useState<{ input: Awaited<ReturnType<Api['allocationInput']>>; result: SolverResult;
    target: Parameters<Api['allocationInput']>[2] } | null>(null);
  const game = work.game, draft = work.draft;
  const selected = work.roster.filter(row => row.status === 'SELECTED');
  async function solve(target: Parameters<Api['allocationInput']>[2]) {
    show(null);
    const input = await api.allocationInput(id(), owner, target);
    show({ input, target, result: await solver.solve(input) });
  }
  const actionsBlocked = disabled || Boolean(work.intent);
  const view = preview?.result.allocation ? <Tile title="Podgląd przydziału">
    <p>{preview.result.status.startsWith('PARTIAL_') ? 'Przydział częściowy' : 'Cel osiągnięty'}</p>
    <ul className="details">{preview.result.allocation.map(row => <li key={row.playerId}>
      <strong>{work.players.find(player => player.id === row.playerId)?.displayName}</strong> · {money(row.allocatedCents)} · pozostało {money(row.unallocatedCents)}
      <small>{row.chips.map(chip => (work.colors.find(color => color.colorId === chip.colorId)?.displayName ?? '') + ': ' + chip.count).join(' · ')}</small></li>)}</ul>
    <Form label="Akceptuj przydział" run={run} disabled={actionsBlocked} action={async d => {
      const { input, result, target } = preview;
      const allocation = await acceptSolver(input, result, String(d.get('reason') || '') || null,
        () => api.allocationInput(input.requestId, owner, target));
      if (target.mode === 'START') await exec({ type: 'ALLOCATION_ACCEPT', sessionId: game!.sessionId, allocation });
      else await exec({ type: 'REBUY', sessionId: game!.sessionId, participantId: target.participantId, source: target.source,
        requestedCents: target.targetCents, allocation });
    }} after={() => show(null)}>
      {preview.result.status.startsWith('PARTIAL_') && <Field name="reason" label="Powód akceptacji częściowej" />}
    </Form>
  </Tile> : preview && <p role="status">Rozdział nie dał dostępnego przydziału ({preview.result.status}).</p>;
  return <div className="stack">
    <Recovery {...props} />
    {!game ? <div className="cards"><Tile title="Nowa rozgrywka">
      <Form label="Przygotuj grę" run={run} disabled={actionsBlocked} action={d => exec({
        type: 'SESSION_CREATE', gameDate: d.get('gameDate'), gameId: id(), sessionId: id(),
      })}><Field name="gameDate" label="Data gry" initial={gameDate()} type="date" /></Form>
      <p>Przed rozpoczęciem wykonaj kontrolę gotówki w Kasie.</p>
    </Tile><CashControl {...props} /></div> : <>
    <Tile title={'Uczestnicy · gra ' + game.gameNumber}><div className="roster">
      {work.roster.filter(row => row.status !== 'REMOVED').map(row => <div key={row.id}><strong>{row.playerNameSnapshot}</strong>
        <small>{row.status === 'EXITED' ? 'Zakończył udział' : 'W składzie'} · Rezerwa {money(work.reserves.get(row.playerId) ?? 0)}</small></div>)}
      {!work.roster.length && <p>Wybierz graczy do tej rozgrywki.</p>}</div>
    </Tile>
    {game.status === 'PREPARATION' && draft?.state === 'PREPARATION' && <div className="cards">
      {!draft.payload.startExecutionPlan ? <>
        <Tile title="Skład i wpisowe"><Form label="Dodaj uczestnika" run={run} disabled={actionsBlocked}
          action={d => exec({ type: 'SESSION_PLAYER_ADD', playerId: d.get('player'), sessionId: game.sessionId })}><PlayerSelect work={work} roster={false} /></Form>
          {selected.map(row => <button key={row.id} disabled={actionsBlocked} onClick={() => run(() => exec({
            type: 'SESSION_PLAYER_REMOVE', sessionId: game.sessionId, participantId: row.id, refundChoices: [],
          }))}>Usuń: {row.playerNameSnapshot}</button>)}
        </Tile>
        <Tile title="Przydział żetonów"><Form label="Zapisz dopłaty i oblicz" run={run} disabled={actionsBlocked || selected.length < 2}
          action={async d => {
            await exec({ type: 'DRAFT_SAVE_PREPARATION', sessionId: game.sessionId, draft: { ...draft.payload,
              fundingProposals: selected.map(row => ({ playerId: row.playerId,
                proposedCashCents: cents(d.get(row.playerId)), proposedTargetCents: null })) } });
            await solve({ mode: 'START' });
          }}>
          {selected.map(row => <Field key={row.id} name={row.playerId} label={row.playerNameSnapshot + ' · dopłata (zł)'} mode="decimal"
            initial={(draft.payload.fundingProposals.find(item => item.playerId === row.playerId)?.proposedCashCents ?? 0) / 100} />)}
        </Form><button onClick={() => solver.cancel()}>Anuluj obliczenia</button>
        <details><summary>Przydział ręczny dla zapisanych dopłat</summary>
          <Form label="Akceptuj ręczny przydział" run={run} disabled={actionsBlocked} action={async d => {
            const input = await api.allocationInput(id(), owner, { mode: 'START' });
            const allocation = input.players.map(player => {
              const chips = input.colors.map(color => ({ colorId: color.colorId, count: count(d.get(player.playerId + color.colorId)) }));
              const allocatedCents = chips.reduce((total, chip, i) => total + chip.count * input.colors[i]!.denominationCents, 0);
              return { playerId: player.playerId, chips, allocatedCents, unallocatedCents: player.targetCents - allocatedCents };
            });
            const partialAccepted = allocation.some(row => row.unallocatedCents > 0);
            await exec({ type: 'ALLOCATION_ACCEPT', sessionId: game.sessionId, allocation: {
              allocationId: id(), allocation, source: 'MANUAL', solverVersion: null, solverStatus: null, inputHash: input.inputHash,
              planHash: await hashDomain('ALLOCATION_PLAN', { inputHash: input.inputHash, allocation }),
              partialAccepted, partialAcceptanceReason: partialAccepted ? d.get('reason') : null, acceptedAt: new Date().toISOString(),
            } });
          }}>{selected.map(row => <div key={row.id}><h3>{row.playerNameSnapshot}</h3><Counts colors={work.colors} prefix={row.playerId} /></div>)}
            <Field name="reason" label="Uzasadnienie, jeśli przydział jest częściowy" required={false} />
          </Form>
        </details></Tile>
      </> : <Tile title="Rozdaj przygotowane żetony">
        {draft.payload.startExecutionPlan.players.map(row => {
          const funded = work.intents.some(intent => intent.payload.kind === 'BUY_IN' && intent.payload.fundingId === row.fundingId &&
            (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL'));
          return <div key={row.playerId} className="row"><span>{work.players.find(player => player.id === row.playerId)?.displayName}</span>
            <button disabled={actionsBlocked || funded} onClick={() => run(() => exec({ type: 'BUY_IN', sessionId: game.sessionId,
              participantId: row.participantId, allocation: draft.payload.startExecutionPlan!.allocation,
              cashOfferedCents: row.cashOfferedCents, targetCents: row.targetCents }))}>{funded ? 'Zaksięgowano' : 'Przygotuj wydanie'}</button></div>;
        })}
        <button className="primary" disabled={actionsBlocked} onClick={() => run(() => exec({ type: 'SESSION_START', sessionId: game.sessionId }))}>Rozpocznij grę</button>
      </Tile>}
    </div>}
    {game.status === 'IN_PROGRESS' && <div className="cards">
      <Tile title="Dokupienie"><Form label="Oblicz przydział" run={run} disabled={actionsBlocked} action={d => {
        const participant = selected.find(row => row.playerId === d.get('player'));
        if (!participant) throw new Error('Wybierz aktywnego gracza.');
        return solve({ mode: 'REBUY', participantId: participant.id, targetCents: cents(d.get('amount')),
          source: d.get('source') === 'RESERVE' ? 'RESERVE' : 'CASH' });
      }}><PlayerSelect work={work} /><Field name="amount" label="Kwota dokupienia (zł)" mode="decimal" />
        <label>Źródło<select name="source"><option value="CASH">Gotówka</option><option value="RESERVE">Rezerwa</option></select></label>
      </Form><button onClick={() => solver.cancel()}>Anuluj obliczenia</button></Tile>
      <Tile title="Zwrot żetonów">
        <Form label="Przygotuj zwrot do rezerwy" run={run} disabled={actionsBlocked} action={d => {
          const returnMode = d.get('mode');
          return exec({ type: 'CHIP_REDEMPTION', sessionId: game.sessionId, playerId: d.get('player'), playerConsentConfirmed: true, returnMode,
            ...(returnMode === 'EXIT_WITHOUT_CHIPS' ? { zeroChipsConfirmed: true } :
              { returnedChips: fromCounts(d, work.colors, 'return', true).filter(row => row.quantity > 0) }) });
        }}><PlayerSelect work={work} /><label>Rodzaj zwrotu<select name="mode"><option value="PARTIAL">Częściowy</option>
          <option value="FULL">Pełny</option><option value="EXIT_WITHOUT_CHIPS">Zakończenie bez żetonów</option></select></label>
          <Counts colors={work.colors} prefix="return" required={false} />
          <label className="check"><input type="checkbox" required /> Gracz wyraził zgodę. Przy wyjściu bez żetonów potwierdzam zerowy stan.</label>
        </Form>
      </Tile>
      <Tile title="Wymiana żetonów"><Form label="Przygotuj wymianę" run={run} disabled={actionsBlocked}
        action={d => exec({ type: 'CHIP_EXCHANGE', sessionId: game.sessionId, playerId: d.get('player'),
          issued: fromCounts(d, work.colors, 'out', true).filter(row => row.quantity > 0),
          returned: fromCounts(d, work.colors, 'in', true).filter(row => row.quantity > 0) })}>
        <PlayerSelect work={work} /><h3>Oddawane przez gracza</h3><Counts colors={work.colors} prefix="in" required={false} />
        <h3>Wydawane graczowi</h3><Counts colors={work.colors} prefix="out" required={false} />
      </Form></Tile>
      <Tile title="Zakończenie gry"><button className="primary" disabled={actionsBlocked} onClick={() =>
        run(() => exec({ type: 'COUNTING_START', sessionId: game.sessionId }))}>Rozpocznij podliczanie</button></Tile>
    </div>}
    {game.status === 'COUNTING' && draft?.state === 'COUNTING' && <div className="cards"><ChipControl {...props} />
      <Tile title="Rozliczenie końcowe">
        <Form label="Zapisz szkic liczenia" autosave run={run} disabled={actionsBlocked} action={d => {
          const counts = selected.map(row => ({ participantId: row.id, counts: work.colors.map(({ colorId }) => ({
            colorId, quantity: d.get(row.id + colorId) ? count(d.get(row.id + colorId)) : null,
          })) }));
          return exec({ type: 'DRAFT_SAVE_COUNTING', sessionId: game.sessionId, draft: { ...draft.payload, counts,
            completedPlayerIds: counts.filter(row => row.counts.every(color => color.quantity !== null)).map(row => row.participantId) } });
        }}>
          {selected.map(row => <div key={row.id}><h3>{row.playerNameSnapshot}</h3><div className="field-grid">
            {work.colors.map(color => <Field key={color.colorId} name={row.id + color.colorId} label={color.displayName}
              mode="numeric" required={false} initial={draft.payload.counts.find(item => item.participantId === row.id)
                ?.counts.find(item => item.colorId === color.colorId)?.quantity ?? ''} />)}
          </div></div>)}
        </Form>
        <Form label="Przygotuj rozliczenie zapisanego szkicu" run={run}
          disabled={actionsBlocked || draft.payload.completedPlayerIds.length !== selected.length}
          action={() => exec({ type: 'GAME_SETTLEMENT', sessionId: game.sessionId, counts: draft.payload.counts })}>
          <label className="check"><input type="checkbox" required /> Potwierdzam zapisane liczby i aktualną inwentaryzację.</label>
        </Form>
        <button disabled={actionsBlocked} onClick={() =>
          run(() => exec({ type: 'COUNTING_RETURN_TO_PLAY', sessionId: game.sessionId }))}>Wróć do gry</button></Tile>
    </div>}
    {game.status === 'COMPLETED' && <div className="cards"><CashControl {...props} /><Tile title="Zakończono">
      <button disabled={actionsBlocked} onClick={() => run(() => exec({ type: 'COMPLETED_RETURN_READY', gameId: game.id }))}>Wróć do gotowości</button>
    </Tile></div>}
    </>}
    {view}
    <Cancellation {...props} />
  </div>;
}

export function Withdrawal({ work, run, exec, disabled }: OperationProps) {
  return <Tile title="Wypłata z rezerwy"><Form label="Przygotuj wypłatę" run={run} disabled={disabled || Boolean(work.intent)}
    action={d => exec({ type: 'CASH_WITHDRAWAL', playerId: d.get('player'), requestedCents: cents(d.get('amount')) })}>
    <PlayerSelect work={work} roster={false} /><Field name="amount" label="Kwota wypłaty (zł)" mode="decimal" />
  </Form></Tile>;
}
