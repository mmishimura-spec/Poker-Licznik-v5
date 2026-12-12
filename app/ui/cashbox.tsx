import { useEffect, useState } from 'react';
import type { Setup } from '../storage/internal/setup';
import type { Environment } from '../storage/internal/schema';
import { cents, count, id, money } from './commands';
import type { Api, Workspace } from './commands';
import { Field, Form, Tile } from './forms';
import type { Run } from './forms';
import type { OperationProps } from './operations';

// UI-02D: the initial quantity is a local draft of the operator's count before the opening balance. It is not a chip
// definition attribute, not part of the PRE_OPENING data or the financial balance (DEC-594/595), and it is never applied
// automatically: after the opening it only pre-fills the existing CHIP_STOCK_CHANGE (or an all-zero inventory), which the
// operator confirms in the plan sheet. Restart cannot duplicate stock: an existing intent blocks a new one and an
// initialised family (stockInitialized) hides the form; the draft is removed once the stock is initialised.
// The draft is bound to the exact saved definition version: a draft left over from an earlier version (for example after
// a refused write) is never offered for a newer one.
type Draft = { chipSetId: string; versionId: string; counts: Record<string, number>; confirmed: boolean };
type Version = { chipSetId: string; id: string } | null | undefined;
const draftKey = (environment: Environment) => 'poker-initial-stock-' + environment;
export function readDraft(environment: Environment, set: Version): Draft | null {
  if (!set) return null;
  try {
    const value = JSON.parse(localStorage.getItem(draftKey(environment)) ?? 'null') as Draft | null;
    return value && value.chipSetId === set.chipSetId && value.versionId === set.id && typeof value.counts === 'object' ? value : null;
  } catch { return null; }
}
// Returns whether the browser storage accepted the change; a refusal is reported to the operator, never ignored.
function writeDraft(environment: Environment, draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(draftKey(environment), JSON.stringify(draft));
    else localStorage.removeItem(draftKey(environment));
    return true;
  } catch {
    try { localStorage.removeItem(draftKey(environment)); } catch { /* Version binding already excludes a stale draft. */ }
    return false;
  }
}
export function draftComplete(draft: Draft | null, colorIds: readonly string[]) {
  return Boolean(draft?.confirmed && colorIds.length && colorIds.every(colorId => Number.isSafeInteger(draft.counts[colorId])));
}
// Empty is "no data", not zero: every colour needs an explicit non-negative whole number.
function quantity(value: FormDataEntryValue | null, name: string) {
  if (String(value ?? '').trim() === '') throw new Error('Wpisz ilość żetonów koloru ' + name + ' (0, jeśli kasetka ich nie zawiera).');
  return count(String(value).trim());
}

// quantity: number (0 included), null = empty field (no data), undefined = not a whole number; the same for the denomination.
type SummaryRow = { quantity: number | null | undefined; denominationCents: number | null | undefined };
function Summary({ rows }: { rows: SummaryRow[] }) {
  const known = rows.filter(row => typeof row.quantity === 'number' && typeof row.denominationCents === 'number');
  const chips = known.reduce((sum, row) => sum + row.quantity!, 0);
  const value = known.reduce((sum, row) => sum + BigInt(row.quantity!) * BigInt(row.denominationCents!), 0n);
  const notes = [
    [rows.filter(row => row.quantity === null).length, 'brak ilości'],
    [rows.filter(row => row.quantity === undefined).length, 'niepoprawna ilość'],
    [rows.filter(row => typeof row.denominationCents !== 'number').length, 'brak lub niepoprawny nominał'],
  ].filter(([n]) => n).map(([n, text]) => text + ': ' + n);
  return <p className="summary" role="status">Razem: {chips} żetonów · wartość nominalna {money(value)}
    {notes.length > 0 && ' · nieuwzględnione — ' + notes.join(', ')}. Wartość nominalna nie jest gotówką.</p>;
}
const parseQuantity = (text: string | undefined) => !text?.trim() ? null : /^\d{1,6}$/u.test(text.trim()) ? Number(text.trim()) : undefined;
const parseDenomination = (text: string | undefined) => {
  if (!text?.trim()) return null;
  try { const value = cents(text); return value > 0 ? value : undefined; } catch { return undefined; }
};

type SetupProps = { api: Api; setup: Setup; run: Run; disabled: boolean; environment: Environment };
async function reserveIfAbsent(api: Api) {
  if ((await api.inspect()).stage === 'ABSENT') await api.reserveInstallation(id());
}

// Pre-opening Kasetka: name, look, denomination and initial quantity on one screen (GAP-UI-03 B for edits and removal).
export function SetupCashbox({ api, setup, run, disabled, environment }: SetupProps) {
  const saved = setup.chipSet?.colors ?? [];
  const [rows, setRows] = useState(() => saved.map(color => ({ key: color.colorId as string, color })));
  const [extra, setExtra] = useState(saved.length ? 0 : 1);
  const fromSaved = (colors: typeof saved, current: Draft | null) => ({
    values: Object.fromEntries(colors.map(color => [color.colorId,
      current && Number.isSafeInteger(current.counts[color.colorId]) ? String(current.counts[color.colorId]) : ''])),
    denoms: Object.fromEntries(colors.map(color => [color.colorId, String(color.denominationCents / 100).replace('.', ',')])),
  });
  const [state, setState] = useState(() => fromSaved(saved, readDraft(environment, setup.chipSet)));
  const version = setup.chipSet?.id;
  useEffect(() => {
    // After a durable save the rows take the saved colour identities and the draft just written (if it was accepted).
    const colors = setup.chipSet?.colors ?? [];
    setRows(colors.map(color => ({ key: color.colorId as string, color })));
    setState(fromSaved(colors, readDraft(environment, setup.chipSet)));
  }, [version]);
  const total = rows.length + extra;
  const keys = [...rows.map(row => row.key), ...Array.from({ length: extra }, (_, j) => 'new' + j)];
  // Live summary over every row, new and edited ones included.
  const summary = keys.map(key => ({ quantity: parseQuantity(state.values[key]), denominationCents: parseDenomination(state.denoms[key]) }));
  const edit = (field: 'values' | 'denoms', key: string, value: string) =>
    setState(before => ({ ...before, [field]: { ...before[field], [key]: value } }));
  const quantityField = (key: string, label: string) => <label>{label}<input name={'qty-' + key} inputMode="numeric" autoComplete="off"
    required value={state.values[key] ?? ''} onChange={event => edit('values', key, event.target.value)} /></label>;
  const denominationField = (key: string, i: number) => <label>{'Nominał (zł) ' + (i + 1)}<input name={'denom' + i} inputMode="decimal"
    autoComplete="off" required value={state.denoms[key] ?? ''} onChange={event => edit('denoms', key, event.target.value)} /></label>;
  return <Tile title="Definicje i zapas początkowy">
    <p>Dla każdego koloru podaj nazwę, wygląd, nominał i rzeczywistą liczbę żetonów w kasetce. Puste pole oznacza brak danych;
      wpisz 0, jeśli żetonów tego koloru nie ma. Ilości zapiszesz w księdze żetonów po bilansie otwarcia, jednym potwierdzeniem w Kasetce.</p>
    <Form label="Zapisz definicje i ilości" run={run} disabled={disabled || total === 0} action={async d => {
      const now = new Date().toISOString();
      const definitions = Array.from({ length: total }, (_, i) => {
        const current = rows[i]?.color;
        return { colorId: current?.colorId ?? id(), denominationCents: cents(d.get('denom' + i)),
          displayName: String(d.get('color' + i)).trim(), displayOrder: i + 1, displayColor: String(d.get('hex' + i)),
          lowStockThreshold: current?.lowStockThreshold ?? { kind: 'PERCENT', percent: 20 },
          status: 'ACTIVE', archivedAt: null, createdAt: current?.createdAt ?? now };
      });
      const names = definitions.map(row => row.displayName.normalize('NFC').toLowerCase());
      const duplicate = names.find((name, i) => names.indexOf(name) !== i);
      if (duplicate) throw new Error('Kolor o nazwie „' + duplicate + '” występuje dwa razy. Nadaj kolorom różne nazwy.');
      const counts = Object.fromEntries(definitions.map((row, i) =>
        [row.colorId, quantity(d.get('qty-' + (rows[i]?.key ?? 'new' + (i - rows.length))), row.displayName || 'nr ' + (i + 1))]));
      await reserveIfAbsent(api);
      await api.saveSetupColors(setup, definitions);
      const set = (await api.setup())?.chipSet;
      if (set && !writeDraft(environment, { chipSetId: set.chipSetId, versionId: set.id, counts, confirmed: true })) {
        throw new Error('Zapisano definicje żetonów, ale nie zapisano ilości: pamięć przeglądarki odmówiła zapisu szkicu. ' +
          'Wpisz ilości ponownie i potwierdź je; zapas początkowy możesz też wpisać w Kasetce po bilansie otwarcia.');
      }
    }} after={() => setExtra(0)}>
      {rows.map(({ key, color }, i) => <fieldset key={key} className="color-row removable"><div className="field-grid">
        <Field name={'color' + i} label={'Nazwa koloru ' + (i + 1)} initial={color.displayName} />
        {denominationField(key, i)}
        <Field name={'hex' + i} label={'Wygląd ' + (i + 1)} type="color" initial={color.displayColor} />
        {quantityField(key, 'Ilość w kasetce ' + (i + 1))}</div>
        {/* UX-30: a narrow icon column; the accessible name stays explicit and the touch target is 48 px. */}
        <button type="button" className="icon-button" aria-label={'Usuń kolor ' + color.displayName} title={'Usuń kolor ' + color.displayName}
          disabled={rows.length + extra <= 1} onClick={() => setRows(rows.filter(row => row.key !== key))}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor"
            d="M9 3h6l1 2h4v2H4V5h4l1-2zm-3 6h12l-1 12H7L6 9zm4 2v8h2v-8h-2zm4 0v8h2v-8h-2z" /></svg></button>
      </fieldset>)}
      {Array.from({ length: extra }, (_, j) => {
        const i = rows.length + j, key = 'new' + j;
        return <fieldset key={key} className="field-grid color-row">
          <Field name={'color' + i} label={'Nazwa koloru ' + (i + 1)} initial="" />
          {denominationField(key, i)}
          <Field name={'hex' + i} label={'Wygląd ' + (i + 1)} type="color" initial="#2c718f" />
          {quantityField(key, 'Ilość w kasetce ' + (i + 1))}
        </fieldset>;
      })}
      <button type="button" disabled={total >= 12} onClick={() => setExtra(extra + 1)}>Dodaj kolor</button>
      {total > 0 && <Summary rows={summary} />}
    </Form>
  </Tile>;
}

// Post-opening: the draft (or the operator's correction) becomes the existing confirmed stock operation, never applied silently.
export function InitialStock({ work, run, exec, api, disabled }: OperationProps) {
  const set = work.set;
  const environment = work.root.environment;
  const draft = readDraft(environment, set);
  const initialised = work.initialStockConfirmed;
  useEffect(() => { if (initialised && draft) writeDraft(environment, null); }, [initialised, draft, environment]);
  if (!set || initialised || work.game) return null;
  const open = work.inventories.some(row => row.status === 'PENDING' || row.status === 'MISMATCH');
  return <Tile title="Zapas początkowy" className="warning">
    <p>Sprawdź liczbę żetonów w kasetce i zapisz ją jednym potwierdzeniem. Gra nie może się rozpocząć przed tym zapisem.
      {draft ? ' Ilości przeniesiono z konfiguracji; sprawdź je przed potwierdzeniem.' : ''}</p>
    <Form label="Zapisz zapas początkowy" run={run} disabled={disabled || Boolean(work.intent) || open} action={async d => {
      const counts = work.colors.map(color => ({ colorId: color.colorId, quantity: quantity(d.get('init' + color.colorId), color.displayName) }));
      if (counts.some(row => row.quantity > 0)) {
        // UX-17/19: the stock already exists physically, so the one conscious confirmation above covers it. The durable
        // stages stay separate (PREPARED, PHYSICAL_CONFIRMED, COMMITTED) and are run in this one action; any change in
        // between is refused by CAS and the intent stays in Uzgodnienia, never re-applied automatically.
        await exec({ type: 'CHIP_STOCK_CHANGE', versionId: set.id, action: 'STOCK_ADD', reason: 'Zapas początkowy',
          counts: counts.filter(row => row.quantity > 0).map(row => ({ ...row, source: 'EXTERNAL', destination: 'AVAILABLE' })) });
        const prepared = (await api.workspace())?.intent;
        if (!prepared || prepared.operationType !== 'CHIP_STOCK_CHANGE' || prepared.status !== 'PREPARED')
          throw new Error('Plan zapasu nie jest już aktualny. Dokończ go w Uzgodnieniach.');
        await exec({ type: 'INTENT_CONFIRM', intentId: prepared.id,
          observation: { kind: 'PLAN_CONFIRMED', planHash: prepared.planHash, observationId: id(), confirmedByOperator: true } });
        return exec({ type: 'INTENT_COMMIT', intentId: prepared.id });
      }
      // An empty cashbox is confirmed by a real count of zeros, not by a fictitious movement.
      const inventoryId = id();
      await exec({ type: 'CHIP_CONTROL_START', versionId: set.id, inventoryId, sessionId: null, trigger: 'MANUAL' });
      return exec({ type: 'CHIP_COUNT_RECORD', inventoryId, observationId: id(), reason: 'Pusta kasetka przy zapasie początkowym',
        counts: work.colors.map(({ colorId }) => ({ colorId, available: 0, inGame: 0, disabled: 0, missing: 0 })) });
    }}>
      <div className="field-grid">{work.colors.map(color => <Field key={color.colorId} name={'init' + color.colorId} mode="numeric"
        label={color.displayName + ' · ' + money(color.denominationCents)} initial={draft?.counts[color.colorId] ?? ''} />)}</div>
      <label className="check"><input type="checkbox" required /> Potwierdzam, że to rzeczywista zawartość kasetki.</label>
    </Form>
    {work.intent && <p role="note">Dokończ rozpoczętą operację w arkuszu poniżej. Nie dodawaj żetonów ponownie.</p>}
    {open && <p role="note">Dokończ rozpoczętą inwentaryzację poniżej.</p>}
  </Tile>;
}

export function CashboxState({ work }: { work: Workspace }) {
  const physical = (stock: Workspace['colors'][number]['stock']) => stock.available + stock.inGame + stock.disabled;
  return <Tile title="Stan kasetki">
    <div className="table-scroll"><table><thead><tr><th>Kolor</th><th>Nominał</th><th>Dostępne</th><th>W grze</th><th>Wył.</th><th>Brak</th></tr></thead>
      <tbody>{work.colors.map(color => <tr key={color.colorId}><td><span className="swatch" style={{ backgroundColor: color.displayColor }} />{color.displayName}</td>
        <td>{money(color.denominationCents)}</td><td>{color.stock.available}</td><td>{color.stock.inGame}</td><td>{color.stock.disabled}</td><td>{color.stock.missing}</td></tr>)}</tbody></table></div>
    <Summary rows={work.colors.map(color => ({ quantity: physical(color.stock), denominationCents: color.denominationCents }))} />
  </Tile>;
}

type Step = { label: string; done: boolean; where: 'Gracze' | 'Kasetka' | 'Kasa' | 'Rozgrywka' };
export function SetupChecklist({ steps, open }: { steps: Step[]; open?: (section: Step['where']) => void }) {
  const next = steps.find(step => !step.done);
  return <Tile title="Pierwsza konfiguracja">
    <ol className="checklist">{steps.map(step => <li key={step.label} className={step.done ? 'done' : step === next ? 'current' : ''}>
      <span aria-hidden="true">{step.done ? '✓' : '•'}</span><span>{step.label}<small>{step.done ? 'Wykonano' : 'Do wykonania · ' + step.where}</small></span>
    </li>)}</ol>
    {next ? <p className="next" role="note"><strong>Następna czynność:</strong> {next.label} ({next.where}).</p> : null}
    {next && open && <button className="primary" onClick={() => open(next.where)}>Przejdź do: {next.where}</button>}
    {next ? null :
      <p className="next" role="note">Konfiguracja zakończona.</p>}
  </Tile>;
}
export function setupSteps(input: { players: number; definitions: boolean; quantities: boolean; opened: boolean; stock: boolean; ready: boolean }): Step[] {
  return [
    { label: 'Dodaj co najmniej dwóch graczy', done: input.players >= 2, where: 'Gracze' },
    { label: 'Zdefiniuj żetony i wpisz ich ilości', done: input.definitions && (input.quantities || input.opened), where: 'Kasetka' },
    { label: 'Zatwierdź bilans otwarcia', done: input.opened, where: 'Kasa' },
    { label: 'Zapisz zapas początkowy', done: input.stock, where: 'Kasetka' },
    { label: 'Wybierz graczy, wpisz wpłaty i rozdaj żetony', done: input.ready, where: 'Rozgrywka' },
  ];
}
