import { useState } from 'react';
import { SolverController, acceptSolver } from '../analysis/solver-client';
import type { SolverResult } from '../analysis/solver-client';
import { hashDomain } from '../game/context';
import { Recovery } from './recovery';
import type { FreshPreparation } from './recovery';
import { cents, count, id, money } from './commands';
import type { Api, Workspace } from './commands';
import { Counts, Field, Form, fromCounts, Tile } from './forms';
import { Counting, ParticipantCards, PlayerActions, StageGuide } from './table';
import { DealReady, StartTable } from './start';
import type { Command, Run } from './forms';

export interface OperationProps { api: Api; work: Workspace; run: Run; exec: Command; disabled: boolean; preparation?: FreshPreparation | undefined }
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
  // UX-23 R2: routine counts are gone; a required control (restore, mismatch, unknown cash effect) keeps its trigger,
  // a voluntary one is MANUAL and can be started at any time.
  const required = restore || work.root.safetyGates.cashCheckRequired;
  const label = restore ? 'Kontrola po odtworzeniu' : required ? 'Wykonaj wymaganą kontrolę gotówki' : 'Dobrowolna kontrola gotówki';
  return <Tile title="Kontrola gotówki" className={required ? 'warning' : ''}>
    <p>Stan według księgi <strong>{money(work.cash)}</strong></p>
    {!open && !required && <p>Liczenie nie jest wymagane przy zgodnych, zapisanych przepływach. Możesz je wykonać w dowolnej chwili.</p>}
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
      trigger: restore ? 'RESTORE' : !required ? 'MANUAL' : !game ? 'BEFORE_GAME' : game.status === 'COMPLETED' ? 'AFTER_GAME' : 'MANUAL',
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
      versionId: work.set!.id, inventoryId: id(), sessionId: restore || work.game?.status === 'COMPLETED' ? null : work.game?.sessionId ?? null,
      trigger: restore ? 'RESTORE' : 'MANUAL' }))}>Rozpocznij liczenie kolorów</button>}
  </Tile>;
}

export { Recovery } from './recovery';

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
    <p>Dodanie, zmniejszenie, wyłączenie, brak lub odnalezienie żetonów zapisuje się jako potwierdzony ruch; stany nie są nadpisywane.</p>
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
  const { work, exec, disabled, run, api } = props;
  const [solver] = useState(() => new SolverController());
  const [actor, select] = useState<string | null>(null);
  const [preview, show] = useState<{ input: Awaited<ReturnType<Api['allocationInput']>>; result: SolverResult;
    target: Parameters<Api['allocationInput']>[1] } | null>(null);
  const game = work.game, draft = work.draft;
  const selected = work.roster.filter(row => row.status === 'SELECTED');
  const startPlan = draft?.payload.kind === 'PREPARATION' ? draft.payload.startExecutionPlan : null;
  const hasFunding = (fundingId: string) => work.intents.some(intent =>
    (intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL') &&
    intent.terminalFundingEvents.some(event => event.fundingId === fundingId)) &&
    !work.intents.some(intent => intent.fundingClosures.some(closure => closure.fundingId === fundingId));
  const fundedStart = startPlan && startPlan.players.every(row => hasFunding(row.fundingId));
  // SIMPLIFY-UX: a complete rebuy allocation is accepted and prepared in the same action; only a partial one asks first.
  async function rebuyNow(target: Extract<Parameters<Api['allocationInput']>[1], { mode: 'REBUY' }>) {
    show(null);
    const input = await api.allocationInput(id(), target);
    const result = await solver.solve(input);
    if (!result.allocation || result.status.startsWith('PARTIAL_')) { show({ input, target, result }); return; }
    const allocation = await acceptSolver(input, result, null, () => api.allocationInput(input.requestId, target));
    await exec({ type: 'REBUY', sessionId: game!.sessionId, participantId: target.participantId, source: target.source,
      requestedCents: target.targetCents, allocation });
    select(null);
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
        () => api.allocationInput(input.requestId, target));
      if (target.mode === 'START') {
        const session = (await api.workspace())?.game?.sessionId;
        if (!session) throw new Error('Gra nie jest już przygotowywana.');
        await exec({ type: 'ALLOCATION_ACCEPT', sessionId: session, allocation });
        await exec({ type: 'START_DEAL', sessionId: session, allocation });
      }
      else await exec({ type: 'REBUY', sessionId: game!.sessionId, participantId: target.participantId, source: target.source,
        requestedCents: target.targetCents, allocation });
    }} after={() => { show(null); select(null); }}>
      {preview.result.status.startsWith('PARTIAL_') && <Field name="reason" label="Powód akceptacji częściowej" />}
    </Form>
  </Tile> : preview && <p role="status">Rozdział nie dał dostępnego przydziału ({preview.result.status}).</p>;
  const participant = work.roster.find(row => row.id === actor && row.status === 'SELECTED');
  return <div className="stack">
    {game && <StageGuide work={work} preparation={props.preparation} />}
    <Recovery {...props} />
    {!game ? <StartTable {...props} solver={solver} partial={show} /> : <>
    <ParticipantCards {...props} actor={participant ? actor : null} select={select} />
    {participant && game.status === 'IN_PROGRESS' && <PlayerActions {...props} participant={participant} close={() => select(null)} cancel={() => solver.cancel()}
      rebuy={(row, targetCents, source) => rebuyNow({ mode: 'REBUY', participantId: row.id, targetCents, source })} />}
    {view}
    {game.status === 'PREPARATION' && draft?.state === 'PREPARATION' && <div className="cards">
      {!draft.payload.startExecutionPlan ? <>
        <StartTable {...props} solver={solver} partial={show} />
        <Tile title="Przydział ręczny"><details><summary>Przydział ręczny dla zapisanych wpłat</summary>
          <Form label="Akceptuj ręczny przydział" run={run} disabled={actionsBlocked} action={async d => {
            const input = await api.allocationInput(id(), { mode: 'START' });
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
      </> : !work.intent && !draft.payload.startExecutionPlan.players.some(row => hasFunding(row.fundingId)) ?
        <DealReady {...props} /> : !work.intent && <Tile title="Dokończ rozdanie">
        <p>Część rozdania jest już zaksięgowana. Pozostałym graczom wydaj wpisowe pojedynczo albo rozpocznij grę, gdy wszyscy mają wpisowe.</p>
        <div className="issue-list">{[...draft.payload.startExecutionPlan.players].sort((a, b) => work.players.findIndex(player => player.id === a.playerId) -
          work.players.findIndex(player => player.id === b.playerId)).map(row => {
          const funded = hasFunding(row.fundingId);
          return <div key={row.playerId} className="row"><span>{work.players.find(player => player.id === row.playerId)?.displayName}</span>
            <small className="grow">{money(row.targetCents)}{row.cashOfferedCents ? ', w tym gotówka ' + money(row.cashOfferedCents) : ''}</small>
            <button disabled={actionsBlocked || funded} onClick={() => run(() => exec({ type: 'BUY_IN', sessionId: game.sessionId,
              participantId: row.participantId, allocation: draft.payload.startExecutionPlan!.allocation,
              cashOfferedCents: row.cashOfferedCents, targetCents: row.targetCents }))}>{funded ? 'Zaksięgowano' : 'Przygotuj wydanie'}</button></div>;
        })}</div>
        <button className="primary" disabled={actionsBlocked || !fundedStart} onClick={() => run(() => exec({ type: 'SESSION_START', sessionId: game.sessionId }))}>Rozpocznij grę</button>
      </Tile>}
    </div>}
    {game.status === 'IN_PROGRESS' && <div className="cards">
      <Tile title="Zakończenie gry"><p>Po ostatnim rozdaniu rozpocznij podliczanie. Do gry można jeszcze wrócić przed rozliczeniem.</p>
        <button className="primary" disabled={actionsBlocked} onClick={() =>
        run(() => exec({ type: 'COUNTING_START', sessionId: game.sessionId }))}>Rozpocznij podliczanie</button></Tile>
    </div>}
    {game.status === 'COUNTING' && draft?.state === 'COUNTING' && <div className="stack"><Counting {...props} /><ChipControl {...props} /></div>}
    {game.status === 'COMPLETED' && <div className="cards">{(work.root.safetyGates.cashCheckRequired ||
      work.controls.some(row => row.status === 'PENDING' || row.status === 'MISMATCH')) && <CashControl {...props} />}<Tile title="Zakończono">
      <button disabled={actionsBlocked} onClick={() => run(() => exec({ type: 'COMPLETED_RETURN_READY', gameId: game.id }))}>Wróć do gotowości</button>
    </Tile></div>}
    </>}
    {!game && view}
    {game && game.status !== 'COMPLETED' && <details className="more"><summary>Więcej akcji</summary><Cancellation {...props} /></details>}
  </div>;
}

// UI2-10: reserves of every player, kept apart from cash and from the nominal value of chips.
export function Reserves({ work }: { work: Workspace }) {
  const rows = [...work.players].sort((a, b) => a.displayName.localeCompare(b.displayName, 'pl'));
  const total = rows.reduce((sum, player) => sum + BigInt(work.reserves.get(player.id) ?? 0), 0n);
  return <Tile title="Rezerwy graczy">
    <p>Gotówka w kasie według księgi: <strong>{money(work.cash)}</strong>. Rezerwy to należności graczy; wartość żetonów jest liczona osobno w Kasetce.</p>
    <div className="table-scroll"><table><thead><tr><th>Gracz</th><th>Rezerwa</th></tr></thead>
      <tbody>{rows.map(player => <tr key={player.id}><td>{player.displayName}{player.status !== 'ACTIVE' ? ' (archiwalny)' : ''}</td>
        <td>{money(work.reserves.get(player.id) ?? 0)}</td></tr>)}</tbody>
      <tfoot><tr><th>Razem rezerwy</th><th>{money(total)}</th></tr></tfoot></table></div>
  </Tile>;
}
export function Withdrawal({ work, run, exec, disabled }: OperationProps) {
  return <Tile title="Wypłata z rezerwy"><Form label="Przygotuj wypłatę" run={run} disabled={disabled || Boolean(work.intent)}
    action={d => exec({ type: 'CASH_WITHDRAWAL', playerId: d.get('player'), requestedCents: cents(d.get('amount')) })}>
    <PlayerSelect work={work} roster={false} /><Field name="amount" label="Kwota wypłaty (zł)" mode="decimal" />
  </Form></Tile>;
}
