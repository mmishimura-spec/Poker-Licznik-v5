import { useEffect, useRef, useState } from 'react';
import { cents, count, money } from './commands';
import type { Workspace } from './commands';
import { Counts, Field, Form, fromCounts, Tile } from './forms';
import type { OperationProps } from './operations';
import { dealPending, freshPreparation } from './recovery';

// UI2-06/07: presentation of the game table. Every action below issues the same commands and payloads as before; the engine
// keeps all gates (DEC-578–582), CAS, receipts and the physical PREPARED → PHYSICAL_CONFIRMED → FINAL flow.
export const stageNames = ['Przygotowanie', 'Rozdanie', 'Gra', 'Podliczanie', 'Rozliczenie', 'Zakończenie'] as const;

export function fundingOf(work: Workspace) {
  const closed = new Set(work.intents.flatMap(intent => intent.fundingClosures.map(row => row.fundingId)));
  return work.intents.filter(intent => intent.status === 'COMMITTED' || intent.status === 'RESOLVED_PARTIAL')
    .flatMap(intent => intent.terminalFundingEvents).filter(row => !closed.has(row.fundingId));
}
// AS07 UX-06/07: a compliant settlement needs no routine inventory. An open or mismatched inventory always blocks; only a
// required control (the gate) needs a current one: the game's chip-set version and final counts equal to the current stock
// of every colour (a later chip movement makes it stale, UI-02C-REVIEW). The engine remains the gate.
export function openInventory(work: Workspace) {
  return work.inventories.some(row => row.dataGenerationId === work.root.dataGenerationId &&
    (row.status === 'PENDING' || row.status === 'MISMATCH'));
}
export function inventoryReady(work: Workspace) {
  const game = work.game;
  if (!game || openInventory(work)) return false;
  if (!work.root.safetyGates.chipInventoryRequired) return true;
  return work.inventories.filter(row => row.sessionId === game.sessionId).some(row => (row.status === 'MATCHED' || row.status === 'RESOLVED') && row.chipSetVersionId === game.chipSetVersionId &&
      work.colors.every(({ colorId, stock }) => row.finalCounts?.some(item => item.colorId === colorId &&
        item.available === stock.available && item.inGame === stock.inGame && item.disabled === stock.disabled && item.missing === stock.missing)));
}
export function countingProgress(work: Workspace) {
  const draft = work.draft, active = work.roster.filter(row => row.status === 'SELECTED');
  const counts = draft?.payload.kind === 'COUNTING' ? draft.payload.counts : [];
  const rows = active.map(row => {
    const saved = counts.find(item => item.participantId === row.id)?.counts ?? [];
    const missing = work.colors.filter(color => {
      const value = saved.find(item => item.colorId === color.colorId)?.quantity;
      return value === null || value === undefined;
    });
    return { participant: row, missing, value: saved.reduce((sum, item) => sum + (item.quantity ?? 0) *
      (work.colors.find(color => color.colorId === item.colorId)?.denominationCents ?? 0), 0) };
  });
  return { rows, done: rows.filter(row => !row.missing.length).length, total: rows.length };
}

// UI-02C-REVIEW: an open intent is described by the same predicates as the sheet below it. Only a fresh preparation from this
// view is an instruction to act; after a restart the operator establishes the real effect and never repeats the physical step.
function intentNext(work: Workspace, preparation?: OperationProps['preparation']) {
  const intent = work.intent!, fresh = freshPreparation(work, preparation);
  const step = intent.recoverySteps.find(row => row.status === 'PREPARED');
  const instruction = (intent.status === 'PREPARED' && !intent.observations.length && !intent.recoverySteps.length &&
    fresh?.stepId === null && fresh.planHash === intent.planHash) || (step !== undefined && fresh?.stepId === step.stepId);
  if (instruction) return intent.operationType === 'GAME_SETTLEMENT' ? 'Wykonaj plan rozliczenia z arkusza poniżej i potwierdź wykonanie.' :
    'Wykonaj czynność z arkusza poniżej i potwierdź wykonanie.';
  if (dealPending(intent)) return 'Rozdanie czeka na potwierdzenie. Zatwierdź je, jeśli wykonano całość; nie powtarzaj rozdania.';
  if (intent.status === 'PHYSICAL_CONFIRMED' && !intent.recoverySteps.length)
    return 'Czynność fizyczna jest już potwierdzona. Dokończ zapis w księdze w arkuszu poniżej; nie powtarzaj jej.';
  return 'Operacja została przerwana. W arkuszu poniżej ustal rzeczywisty skutek; nie powtarzaj czynności fizycznej.';
}

export function stageOf(work: Workspace, preparation?: OperationProps['preparation']): { index: number; next: string } {
  const game = work.game, draft = work.draft, intent = work.intent;
  if (intent && intent.operationType !== 'GAME_SETTLEMENT')
    return { index: game ? (game.status === 'PREPARATION' ? 1 : game.status === 'IN_PROGRESS' ? 2 : 3) : -1,
      next: intentNext(work, preparation) };
  if (!game) {
    if (!work.initialStockConfirmed) return { index: -1, next: 'Potwierdź zapas początkowy w Kasetce.' };
    const open = work.controls.some(row => row.status === 'PENDING' || row.status === 'MISMATCH');
    // UX-23 R2: no routine cash count before a game; only a started control or a required one comes first.
    return { index: -1, next: open ? 'Zakończ rozpoczętą kontrolę gotówki w Kasie.' : work.root.safetyGates.cashCheckRequired ?
      'Wykonaj wymaganą kontrolę gotówki w Kasie.' : 'Zaznacz graczy, wpisz wpłaty i rozdziel żetony.' };
  }
  if (game.status === 'PREPARATION') {
    const plan = draft?.payload.kind === 'PREPARATION' ? draft.payload.startExecutionPlan : null;
    const selected = work.roster.filter(row => row.status === 'SELECTED').length;
    if (!plan) return { index: 0, next: selected < 2 ? 'Zaznacz co najmniej dwóch graczy.' :
      'Sprawdź wpłaty i rozdziel żetony.' };
    const funded = new Set(fundingOf(work).map(row => row.fundingId));
    const done = plan.players.filter(row => funded.has(row.fundingId)).length;
    return { index: 1, next: !done ? 'Przygotuj rozdanie, wykonaj je i zatwierdź jednym potwierdzeniem.' :
      done < plan.players.length ? 'Dokończ rozdanie: ' + done + ' z ' + plan.players.length + ' uczestników.' :
        'Całe rozdanie zaksięgowano. Rozpocznij grę.' };
  }
  if (game.status === 'IN_PROGRESS') return { index: 2,
    next: 'Gra trwa. Dokupienie, wymiana i zwrot są na karcie uczestnika. Po zakończeniu rozpocznij podliczanie.' };
  if (game.status === 'COUNTING') {
    if (intent) return { index: 4, next: intentNext(work, preparation) };
    const progress = countingProgress(work);
    if (progress.done < progress.total) return { index: 3, next: 'Policz żetony uczestników: ' + progress.done + ' z ' + progress.total + '.' };
    if (!inventoryReady(work)) return { index: 3, next: openInventory(work) ? 'Zakończ rozpoczętą inwentaryzację kolorów.' :
      'Wykonaj wymaganą inwentaryzację kolorów.' };
    return { index: 4, next: 'Wszystko policzone. Przygotuj rozliczenie.' };
  }
  const open = work.controls.some(row => row.status === 'PENDING' || row.status === 'MISMATCH');
  return { index: 5, next: open ? 'Zakończ rozpoczętą kontrolę gotówki.' : work.root.safetyGates.cashCheckRequired ?
    'Wykonaj wymaganą kontrolę gotówki.' : 'Gra rozliczona. Wróć do gotowości.' };
}

export function StageGuide({ work, preparation }: { work: Workspace; preparation?: OperationProps['preparation'] }) {
  const { index, next } = stageOf(work, preparation);
  return <section className="tile guide" aria-label="Przebieg gry">
    <ol className="stages">{stageNames.map((name, i) => <li key={name} aria-current={i === index ? 'step' : undefined}
      className={i < index ? 'done' : i === index ? 'current' : ''}><span>{i + 1}</span>{name}</li>)}</ol>
    <p className="next" role="note"><strong>Następna czynność:</strong> {next}</p>
  </section>;
}

type Participant = Workspace['roster'][number];
export function ParticipantCards(props: OperationProps & { actor: string | null; select: (id: string | null) => void }) {
  const { work, actor, select, disabled } = props;
  const game = work.game!;
  const funding = fundingOf(work);
  const blocked = disabled || Boolean(work.intent);
  const rows = work.roster.filter(row => row.status !== 'REMOVED');
  return <Tile title={'Uczestnicy · gra ' + game.gameNumber + ' · ' + rows.filter(row => row.status === 'SELECTED').length + ' aktywnych'}>
    <div className="roster">
      {rows.map(row => {
        const paid = funding.filter(item => item.playerId === row.playerId).reduce((sum, item) => sum + item.allocatedCents, 0);
        return <div key={row.id} className={'card' + (actor === row.id ? ' selected' : '') + (row.status === 'EXITED' ? ' exited' : '')}>
          <strong>{row.playerNameSnapshot}</strong>
          <small>{row.status === 'EXITED' ? 'Zakończył udział' : 'W grze'} · wkład {money(paid)} · rezerwa {money(work.reserves.get(row.playerId) ?? 0)}</small>
          {game.status === 'IN_PROGRESS' && row.status === 'SELECTED' &&
            <button disabled={blocked} aria-expanded={actor === row.id} onClick={() => select(actor === row.id ? null : row.id)}>
              {'Akcje · ' + row.playerNameSnapshot}</button>}
        </div>;
      })}
      {!rows.length && <p>Wybierz graczy do tej rozgrywki.</p>}
    </div>
  </Tile>;
}

type Kind = 'REBUY' | 'EXCHANGE' | 'REDEMPTION' | 'EXIT';
const kinds: [Kind, string][] = [['REBUY', 'Dokupienie'], ['EXCHANGE', 'Wymiana'], ['REDEMPTION', 'Zwrot żetonów'], ['EXIT', 'Zakończenie udziału']];
// DEC-580–582: the action sheet of one participant. No per-player chip possession is tracked; quantities come from the
// operator. With two active participants a full return or an exit is routed by the engine to the standard settlement.
export function PlayerActions(props: OperationProps & { participant: Participant; close: () => void; cancel: () => void;
  rebuy: (participant: Participant, targetCents: number, source: 'CASH' | 'RESERVE') => Promise<unknown> }) {
  const { work, run, exec, disabled, participant, close, cancel, rebuy } = props;
  const [kind, setKind] = useState<Kind>('REBUY');
  const game = work.game!;
  const blocked = disabled || Boolean(work.intent);
  const active = work.roster.filter(row => row.status === 'SELECTED').length;
  const name = participant.playerNameSnapshot;
  return <Tile title={'Akcje gracza · ' + name} className="actions">
    <div className="segmented" role="tablist" aria-label="Rodzaj akcji">{kinds.map(([value, label]) =>
      <button key={value} role="tab" aria-selected={kind === value} onClick={() => setKind(value)}>{label}</button>)}</div>
    {kind === 'REBUY' && <Form label="Przygotuj dokupienie" run={run} disabled={blocked} action={d =>
      rebuy(participant, cents(d.get('amount')), d.get('source') === 'RESERVE' ? 'RESERVE' : 'CASH')}>
      <Field name="amount" label="Kwota dokupienia (zł)" mode="decimal" />
      <label>Źródło<select name="source"><option value="CASH">Gotówka</option>
        <option value="RESERVE">Rezerwa ({money(work.reserves.get(participant.playerId) ?? 0)})</option></select></label>
    </Form>}
    {kind === 'REBUY' && <button onClick={cancel}>Anuluj obliczenia przydziału</button>}
    {kind === 'EXCHANGE' && <Form label="Przygotuj wymianę" run={run} disabled={blocked} after={close} action={d => exec({
      type: 'CHIP_EXCHANGE', sessionId: game.sessionId, playerId: participant.playerId,
      issued: fromCounts(d, work.colors, 'out', true).filter(row => row.quantity > 0),
      returned: fromCounts(d, work.colors, 'in', true).filter(row => row.quantity > 0) })}>
      <h3>Oddawane przez gracza</h3><Counts colors={work.colors} prefix="in" required={false} />
      <h3>Wydawane graczowi</h3><Counts colors={work.colors} prefix="out" required={false} />
    </Form>}
    {kind === 'REDEMPTION' && <Form label="Przygotuj zwrot do rezerwy" run={run} disabled={blocked} after={close} action={d => exec({
      type: 'CHIP_REDEMPTION', sessionId: game.sessionId, playerId: participant.playerId, playerConsentConfirmed: true,
      returnMode: d.get('mode') === 'FULL' ? 'FULL' : 'PARTIAL',
      returnedChips: fromCounts(d, work.colors, 'return', true).filter(row => row.quantity > 0) })}>
      <label>Rodzaj zwrotu<select name="mode"><option value="PARTIAL">Częściowy — gracz zostaje w grze</option>
        <option value="FULL">Pełny — wszystkie żetony, koniec udziału</option></select></label>
      {active <= 2 && <p className="hint">Przy dwóch aktywnych uczestnikach pełny zwrot prowadzi do standardowego rozliczenia gry.</p>}
      <Counts colors={work.colors} prefix="return" required={false} />
      <label className="check"><input type="checkbox" required /> {name} zgadza się na zwrot żetonów do rezerwy.</label>
    </Form>}
    {kind === 'EXIT' && <Form label="Zakończ udział bez żetonów" run={run} disabled={blocked} after={close} action={() => exec({
      type: 'CHIP_REDEMPTION', sessionId: game.sessionId, playerId: participant.playerId, playerConsentConfirmed: true,
      returnMode: 'EXIT_WITHOUT_CHIPS', zeroChipsConfirmed: true })}>
      <p>Uczestnik kończy grę bez żetonów. Nie może ponownie dołączyć ani dokupić w tej grze; jego wynik pozostaje w rozliczeniu.</p>
      {active <= 2 && <p className="hint">Przy dwóch aktywnych uczestnikach zakończenie udziału prowadzi do standardowego rozliczenia gry.</p>}
      <label className="check"><input type="checkbox" required /> {name} zdecydował o zakończeniu udziału.</label>
      <label className="check"><input type="checkbox" required /> Potwierdzam, że {name} nie ma żadnych żetonów.</label>
    </Form>}
    <button onClick={close}>Zamknij akcje gracza</button>
  </Tile>;
}

// UI2-07: counting per participant. One autosaved draft (DRAFT_SAVE_COUNTING) as before; an empty field stays null and is
// shown as missing, never as zero. Settlement needs every active participant counted and a reconciled colour inventory.
export function Counting(props: OperationProps) {
  const { work, run, exec, disabled } = props;
  const form = useRef<HTMLFormElement>(null);
  const pending = useRef(false);
  // Runs after every render: sends a save queued while another one was running (flush returns at once when nothing is queued).
  useEffect(() => flush());
  const game = work.game!, draft = work.draft!;
  if (draft.payload.kind !== 'COUNTING') return null;
  const payload = draft.payload;
  const blocked = disabled || Boolean(work.intent);
  const selected = work.roster.filter(row => row.status === 'SELECTED');
  const progress = countingProgress(work);
  const inventory = inventoryReady(work);
  const complete = payload.completedPlayerIds.length === selected.length && progress.done === progress.total;
  const onTable = work.colors.reduce((sum, color) => sum + color.onTable * color.denominationCents, 0);
  const counted = progress.rows.reduce((sum, row) => sum + row.value, 0);
  const saved = (participantId: string, colorId: string) =>
    payload.counts.find(item => item.participantId === participantId)?.counts.find(item => item.colorId === colorId)?.quantity;
  // Autosave keeps the fields editable while a save runs: a blur during a running save is queued and saved right after it,
  // so focus and typing on the iPad are not interrupted and no entered value is dropped. One save at a time through run().
  const locked = Boolean(work.intent);
  function flush() {
    if (!pending.current || disabled || !form.current) return;
    pending.current = false;
    const data = new FormData(form.current), fields = Array.from(form.current.querySelectorAll('input'));
    const values = fields.map(field => field.value);
    run(async () => {
      const counts = selected.map(row => ({ participantId: row.id, counts: work.colors.map(({ colorId }) => ({
        colorId, quantity: data.get(row.id + colorId) ? count(data.get(row.id + colorId)) : null,
      })) }));
      await exec({ type: 'DRAFT_SAVE_COUNTING', sessionId: game.sessionId, draft: { ...payload, counts,
        completedPlayerIds: counts.filter(row => row.counts.every(color => color.quantity !== null)).map(row => row.participantId) } });
      fields.forEach((field, i) => { if (field.value === values[i]) field.defaultValue = values[i]!; });
    });
  }
  // UI-02C-REVIEW: settlement uses the saved draft only when every visible field equals it (a refused save, an invalid value or
  // a field not yet left — e.g. on iPadOS, where tapping a button does not blur it — must not settle an older draft).
  function unsaved() {
    const element = form.current;
    if (!element) return true;
    return selected.some(row => work.colors.some(({ colorId }) => {
      const field = element.elements.namedItem(row.id + colorId);
      if (!(field instanceof HTMLInputElement)) return true;
      const text = field.value, stored = saved(row.id, colorId) ?? null;
      return text === '' ? stored !== null : !/^\d{1,6}$/u.test(text) || Number(text) !== stored;
    }));
  }

  return <Tile title="Podliczanie uczestników">
    <p className="progress" aria-live="polite">Policzono {progress.done} z {progress.total} uczestników ·
      {' '}żetony policzone {money(counted)} z {money(onTable)} w grze</p>
    <progress max={progress.total || 1} value={progress.done} aria-label="Postęp podliczania" />
    <form ref={form} onSubmit={event => { event.preventDefault(); pending.current = true; flush(); }} onBlur={event => {
      const field = event.target;
      if (field instanceof HTMLInputElement && field.value !== field.defaultValue) { pending.current = true; flush(); }
    }}>
      <div className="count-cards">{progress.rows.map(({ participant, missing, value }) =>
        <fieldset key={participant.id} disabled={locked} className={'count-card' + (missing.length ? ' missing' : ' complete')}>
          <legend>{participant.playerNameSnapshot} · {missing.length ? 'brak: ' + missing.map(color => color.displayName).join(', ') : 'policzono ' + money(value)}</legend>
          <div className="field-grid">{work.colors.map(color => <Field key={color.colorId} name={participant.id + color.colorId}
            label={participant.playerNameSnapshot + ' · ' + color.displayName} mode="numeric" required={false}
            initial={saved(participant.id, color.colorId) ?? ''} />)}</div>
        </fieldset>)}</div>
      <button className="primary" type="submit" disabled={locked}>Zapisz szkic liczenia</button>
    </form>
    <p className="hint">Puste pole oznacza brak danych, nie zero. Wpisz 0, jeśli uczestnik nie ma żetonów danego koloru. Szkic zapisuje się po opuszczeniu pola.</p>
    {!complete && <p role="note">Rozliczenie będzie dostępne po policzeniu wszystkich uczestników.</p>}
    {complete && !inventory && <p role="note">Przed rozliczeniem zakończ i uzgodnij wymaganą inwentaryzację kolorów.</p>}
    <Form label="Przygotuj rozliczenie zapisanego szkicu" run={run} disabled={blocked || !complete || !inventory}
      action={() => {
        if (unsaved()) throw new Error('Pola liczenia różnią się od zapisanego szkicu. Zapisz szkic liczenia, a potem przygotuj rozliczenie.');
        return exec({ type: 'GAME_SETTLEMENT', sessionId: game.sessionId, counts: payload.counts });
      }}>
      <label className="check"><input type="checkbox" required /> Potwierdzam zapisane liczby każdego uczestnika.</label>
    </Form>
    <button disabled={blocked} onClick={() => run(() => exec({ type: 'COUNTING_RETURN_TO_PLAY', sessionId: game.sessionId }))}>Wróć do gry</button>
  </Tile>;
}
