import { useMemo, useState } from 'react';
import { acceptSolver } from '../analysis/solver-client';
import type { SolverController, SolverResult } from '../analysis/solver-client';
import { cents, gameDate, id, money } from './commands';
import type { Api, Workspace } from './commands';
import { Tile } from './forms';
import type { OperationProps } from './operations';
import { stageOf } from './table';

// SIMPLIFY-UX UX-24–28, after LEGACY 4.7.13 "Start gry i wpłaty": one table of players with their reserves, a common
// deposit with individual corrections, the amount that goes to the table under the starting limit and the reserve that
// remains. Absent players' reserves are untouched. One action prepares the session, the frozen plan and the durable
// START_DEAL intent; the physical deal is confirmed once in the plan sheet (UX-29).
type Row = { playerId: string; name: string; reserve: number };

export function startingLimit(work: Workspace) {
  return work.settings.find(row => row.key === 'finance.startingLimitCents')?.value as number | undefined ?? 0;
}
// The previous game's participants are proposed; the operator may change the composition freely.
function previousPlayers(work: Workspace) {
  const last = [...work.games].filter(row => row.status === 'COMPLETED' && row.origin === 'OPERATIONAL')
    .sort((a, b) => b.gameNumber - a.gameNumber)[0];
  const revision = last && work.revisions.find(row => row.id === last.currentRevisionId);
  const snapshot = revision?.snapshot;
  return new Set(snapshot && 'participants' in snapshot ? snapshot.participants
    .filter(row => !('participation' in row) || row.participation?.status !== 'EXITED').map(row => row.playerId as string) : []);
}
export function split(reserve: number, deposit: number, limit: number) {
  const available = reserve + deposit, table = Math.min(available, limit);
  return { table, remaining: available - table };
}
const parse = (text: string) => { try { return text.trim() === '' ? 0 : cents(text); } catch { return null; } };

export function StartTable(props: OperationProps & { solver: SolverController; partial: (preview: Preview) => void }) {
  const { work, run, exec, api, disabled, solver } = props;
  const limit = startingLimit(work);
  const players: Row[] = useMemo(() => work.players.filter(row => row.status === 'ACTIVE')
    .map(row => ({ playerId: row.id as string, name: row.displayName, reserve: work.reserves.get(row.id) ?? 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pl')), [work.players, work.reserves]);
  const draft = work.draft?.payload.kind === 'PREPARATION' ? work.draft.payload : null;
  const roster = new Set(work.roster.filter(row => row.status === 'SELECTED').map(row => row.playerId as string));
  const [chosen, choose] = useState<Set<string>>(() => roster.size ? roster : previousPlayers(work));
  const [common, setCommon] = useState('0');
  const [own, setOwn] = useState<Record<string, string>>(() => Object.fromEntries((draft?.fundingProposals ?? [])
    .filter(row => row.proposedCashCents !== null).map(row => [row.playerId, String(row.proposedCashCents! / 100).replace('.', ',')])));
  const deposit = (playerId: string) => parse(own[playerId] ?? common);
  const rows = players.map(row => ({ ...row, selected: chosen.has(row.playerId), deposit: deposit(row.playerId) }));
  const picked = rows.filter(row => row.selected);
  const invalid = picked.some(row => row.deposit === null);
  const totals = picked.reduce((sum, row) => {
    const part = split(row.reserve, row.deposit ?? 0, limit);
    return { cash: sum.cash + (row.deposit ?? 0), pool: sum.pool + part.table };
  }, { cash: 0, pool: 0 });
  const reservesAfter = players.reduce((sum, row) => sum + row.reserve, 0) + totals.cash - totals.pool;
  const toggle = (playerId: string) => choose(before => {
    const next = new Set(before);
    if (next.has(playerId)) next.delete(playerId); else next.add(playerId);
    return next;
  });
  async function prepareDeal() {
    if (picked.length < 2) throw new Error('Wybierz co najmniej dwóch graczy.');
    if (invalid) throw new Error('Popraw kwoty wpłat (np. 100 albo 12,50).');
    if (!work.game) await exec({ type: 'SESSION_CREATE', gameDate: gameDate(), gameId: id(), sessionId: id() });
    let current = await api.workspace();
    const session = current?.game?.sessionId;
    if (!current || !session) throw new Error('Nie udało się przygotować gry.');
    for (const member of current.roster.filter(row => row.status === 'SELECTED' && !chosen.has(row.playerId)))
      await exec({ type: 'SESSION_PLAYER_REMOVE', sessionId: session, participantId: member.id, refundChoices: [] });
    current = (await api.workspace())!;
    const present = new Set(current.roster.filter(row => row.status === 'SELECTED').map(row => row.playerId as string));
    for (const row of picked) if (!present.has(row.playerId)) await exec({ type: 'SESSION_PLAYER_ADD', playerId: row.playerId, sessionId: session });
    current = (await api.workspace())!;
    if (current.draft?.payload.kind !== 'PREPARATION') throw new Error('Szkic przygotowania jest niedostępny.');
    await exec({ type: 'DRAFT_SAVE_PREPARATION', sessionId: session, draft: { ...current.draft.payload,
      fundingProposals: picked.map(row => ({ playerId: row.playerId, proposedCashCents: row.deposit!, proposedTargetCents: null })) } });
    const input = await api.allocationInput(id(), { mode: 'START' });
    const result = await solver.solve(input);
    if (!result.allocation) throw new Error('Nie można rozdzielić żetonów z dostępnego zapasu. Sprawdź stan kasetki.');
    if (result.status.startsWith('PARTIAL_')) { props.partial({ input, result, target: { mode: 'START' } }); return; }
    const allocation = await acceptSolver(input, result, null, () => api.allocationInput(input.requestId, { mode: 'START' }));
    await exec({ type: 'ALLOCATION_ACCEPT', sessionId: session, allocation });
    await exec({ type: 'START_DEAL', sessionId: session, allocation });
  }
  return <Tile title="Start gry i wpłaty" className="start-table">
    {!work.game && <p className="next" role="note"><strong>Następna czynność:</strong> {stageOf(work, props.preparation).next}</p>}
    <p>Zaznacz uczestników i wpisz wpłaty gotówki. Do gry trafia najwyżej {money(limit)} na osobę (rezerwa i wpłata), nadwyżka zostaje w rezerwie.
      Rezerwy nieobecnych nie zmieniają się.</p>
    <label>Wspólna wpłata (zł)<input inputMode="decimal" autoComplete="off" value={common} onChange={event => setCommon(event.target.value)} /></label>
    <div className="table-scroll"><table className="start"><thead><tr><th>Gra</th><th>Gracz</th><th>Rezerwa</th><th>Wpłata (zł)</th><th>Do gry</th><th>Zostaje</th></tr></thead>
      <tbody>{rows.map(row => {
        const part = row.selected && row.deposit !== null ? split(row.reserve, row.deposit, limit) : null;
        return <tr key={row.playerId} className={row.selected ? '' : 'muted'}>
          <td><input type="checkbox" aria-label={'Gra: ' + row.name} checked={row.selected} disabled={disabled} onChange={() => toggle(row.playerId)} /></td>
          <td>{row.name}</td><td>{money(row.reserve)}</td>
          <td><input aria-label={'Wpłata: ' + row.name} inputMode="decimal" autoComplete="off" disabled={!row.selected || disabled}
            value={own[row.playerId] ?? common} onChange={event => setOwn(before => ({ ...before, [row.playerId]: event.target.value }))} /></td>
          <td>{part ? money(part.table) : '—'}</td><td>{part ? money(part.remaining) : money(row.reserve)}</td>
        </tr>;
      })}</tbody></table></div>
    <p className="summary" aria-live="polite">Graczy: {picked.length} · wpłaty do kasy {money(totals.cash)} · pula {money(totals.pool)} · rezerwy po rozdaniu {money(reservesAfter)}
      {invalid && ' · popraw kwoty wpłat'}</p>
    <button className="primary" disabled={disabled || Boolean(work.intent) || !work.initialStockConfirmed || picked.length < 2 || invalid}
      onClick={() => run(prepareDeal)}>Rozdziel żetony</button>
    {!work.initialStockConfirmed && <p role="note">Najpierw zapisz zapas początkowy w Kasetce.</p>}
  </Tile>;
}
type Preview = { input: Awaited<ReturnType<Api['allocationInput']>>; result: SolverResult; target: { mode: 'START' } };

// The frozen plan without an active deal: prepare the durable deal again (e.g. after "Nie wykonano") or change the
// composition, which reopens the table by the existing removal path (no funding yet, so the plan is reset).
export function DealReady({ work, run, exec, disabled }: OperationProps) {
  const game = work.game!, draft = work.draft?.payload.kind === 'PREPARATION' ? work.draft.payload : null;
  const plan = draft?.startExecutionPlan;
  if (!plan) return null;
  const first = work.roster.find(row => row.status === 'SELECTED');
  return <Tile title="Rozdanie przygotowane">
    <p>Skład i przydział żetonów są zapisane. Przygotuj rozdanie, aby zobaczyć dokładny plan, wykonaj je i potwierdź jednym zatwierdzeniem.</p>
    <div className="buttons">
      <button className="primary" disabled={disabled || Boolean(work.intent)} onClick={() => run(() =>
        exec({ type: 'START_DEAL', sessionId: game.sessionId, allocation: plan.allocation }))}>Przygotuj rozdanie</button>
      {first && <button disabled={disabled || Boolean(work.intent)} onClick={() => run(async () => {
        await exec({ type: 'SESSION_PLAYER_REMOVE', sessionId: game.sessionId, participantId: first.id, refundChoices: [] });
        await exec({ type: 'SESSION_PLAYER_ADD', playerId: first.playerId, sessionId: game.sessionId });
      })}>Zmień skład lub wpłaty</button>}
    </div>
  </Tile>;
}
