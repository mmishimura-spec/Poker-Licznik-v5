import { engineVersion } from '../build-info';
import { useEffect, useState } from 'react';
import { writeFile } from '../backup/coordinator';
import { encodeSetupBackup, readRestoreSource } from '../backup/setup';
import type { Setup } from '../storage/internal/setup';
import { readBackup } from '../backup/format';
import { estimateSpace } from '../game/bootstrap';
import { recoveryReserveBytes } from '../storage/internal/capacity-budget';
import { hashDomain } from '../game/context';
import { contractSchemas } from '../contracts';
import type { CommandEnvelope, Uuid } from '../contracts';
import { baseline } from '../storage/internal/schema';
import type { Environment } from '../storage/internal/schema';
import { environments } from '../environment';
import { rootToken } from '../storage/internal/guards';
import { cents, gameDate, id, money, prepareTransition, prepare } from './commands';
import type { Api, Workspace } from './commands';
import { Field, Form, Tile } from './forms';
import type { Run } from './forms';

// UX-32: the player list order (Polish collation), the same as in the installed views.
const sortedPlayers = <T extends { displayName: string }>(rows: readonly T[]) =>
  [...rows].sort((a, b) => a.displayName.localeCompare(b.displayName, 'pl'));

async function buildFor(environment: Environment) {
  return { buildId: await hashDomain('BUILD', { environment, version: 2 }), version: engineVersion, environment,
    minSchemaVersion: baseline, maxSchemaVersion: baseline };
}
const continuationKey = (environment: Environment) => 'poker-pending-' + environment;
async function withWriterLock<T>(environment: Environment, action: () => Promise<T>) {
  if (!navigator.locks) throw new Error('AUTHORITY_DENIED');
  return navigator.locks.request(environments[environment].databaseName + ':writer', { mode: 'exclusive' }, lock => {
    if (!lock) throw new Error('AUTHORITY_DENIED');
    return action();
  });
}

async function pendingFolder(environment: Environment, create = false) {
  return (await navigator.storage.getDirectory()).getDirectoryHandle('poker-transitions-' + environment, { create });
}

async function keepCommand(environment: Environment, command: CommandEnvelope) {
  const serialized = JSON.stringify(command);
  const bytes = new TextEncoder().encode(serialized);
  if (bytes.length > 2 * 1024 ** 2) throw new Error('Zbyt duże polecenie instalacji.');
  const available = await estimateSpace().catch(() => null);
  if (available === null || available < recoveryReserveBytes + bytes.length * 2) throw new Error('STORAGE_QUOTA_EXCEEDED');
  await withWriterLock(environment, async () => {
    const folder = await pendingFolder(environment, true);
    const file = await folder.getFileHandle(command.commandId + '.json', { create: true });
    await writeFile(file, bytes);
    if (await (await file.getFile()).text() !== serialized) throw new Error('Nie można bezpiecznie zapisać wznowienia.');
  });
}

async function readCommand(environment: Environment, commandId: Uuid) {
  let durable: string | null = null;
  try {
    const folder = await pendingFolder(environment);
    const file = await (await folder.getFileHandle(commandId + '.json')).getFile();
    if (file.size > 2 * 1024 ** 2) throw new Error('Zbyt duży plik wznowienia.');
    durable = await file.text();
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
  }
  const saved = durable ?? sessionStorage.getItem(continuationKey(environment));
  return saved ? contractSchemas.CommandEnvelopeV2.parse(JSON.parse(saved)) : null;
}

async function clearCommand(environment: Environment, commandId: Uuid) {
  sessionStorage.removeItem(continuationKey(environment));
  try {
    await withWriterLock(environment, async () => (await pendingFolder(environment)).removeEntry(commandId + '.json'));
  } catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
  }
}

export function ContinueInstallation({ api, environment, run, disabled }: {
  api: Api; environment: Environment; run: Run; disabled: boolean;
}) {
  const [state, setState] = useState<Awaited<ReturnType<Api['inspect']>>>();
  const [command, setCommand] = useState<CommandEnvelope | null>();
  const [error, setError] = useState('');
  useEffect(() => {
    let open = true;
    api.inspect().then(async current => {
      if (!open) return;
      setState(current);
      if (current.binding && current.stage !== 'MAIN_COMMITTED' && current.stage !== 'LOCAL_COMMITTED') {
        const saved = await readCommand(environment, current.binding.commandId);
        if (open) setCommand(saved?.commandId === current.binding.commandId &&
          saved.commandHash === current.binding.commandHash ? saved : null);
      }
    }).catch(error => { if (open) { setCommand(null); setError(error instanceof Error ? error.message : String(error)); } });
    return () => { open = false; };
  }, [api, environment, disabled]);
  const binding = state?.binding;
  if (!binding) return <Tile title="Dokończ zapis instalacji"><p role="status">{error || 'Sprawdzanie trwałego etapu…'}</p></Tile>;
  if (state.stage === 'MAIN_COMMITTED' || state.stage === 'LOCAL_COMMITTED') return <Tile title="Dokończ zapis instalacji">
    <p>Baza główna została zatwierdzona. Pozostało uzgodnienie lokalnego zapisu instalacji i zapis końcowego potwierdzenia.</p>
    <button className="primary" disabled={disabled} onClick={() => run(async () => {
      for (let i = 0; i < 2; i++) if (await api.continueInstallation(binding.transitionId) === 'FINAL') {
        await clearCommand(environment, binding.commandId);
        return;
      }
    })}>Dokończ zatwierdzone przejście</button>
  </Tile>;
  return <Tile title="Dokończ zapis instalacji">
    {error && <p role="alert">{error}</p>}
    {command === undefined ? <p role="status">Odczyt zapisanego polecenia…</p> : command === null ?
      <p>Brak zgodnego pierwotnego polecenia przed zatwierdzeniem bazy głównej. Zapis finansowy pozostaje zablokowany.</p> :
      <Form label="Wznów zapisane polecenie" run={run} disabled={disabled} action={async d => {
        const build = await buildFor(environment);
        const file = d.get('file'), type = d.get('format') === 'LOCAL' ? 'LOCAL' : 'EXTERNAL';
        for (let i = 0; i < 5; i++) {
          const current = await api.inspect();
          if (!current.local) throw new Error('Brak potwierdzonej instalacji.');
          const expected = current.root ? rootToken(current.root) : null;
          let result;
          if (current.stage === 'MAIN_COMMITTED' || current.stage === 'LOCAL_COMMITTED') {
            result = await api.continueInstallation(binding.transitionId);
          } else if (command.payload.type === 'OPENING_BALANCE') result = await api.openingBalance(command, build);
          else if (command.payload.type === 'RESTORE_ACTIVATE' && expected) result = await api.activateImport(command,
            { expected, localRevision: current.local.revision });
          else {
            const protection = current.binding?.protectedBranch;
            const source = protection ? await (await (await navigator.storage.getDirectory())
              .getDirectoryHandle('poker-backups-' + environment)).getFileHandle(protection.backupId + '.json') : undefined;
            result = await api.importBackup(command, { type, expected, localRevision: current.local.revision,
              ...(file instanceof File && file.size ? { file } : {}), ...(source ? { protection: source } : {}) }, build);
          }
          if (result === 'FINAL') { await clearCommand(environment, binding.commandId); return; }
        }
        throw new Error('Przejście nadal wymaga dokończenia.');
      }}>{(binding.kind === 'RESTORE' || binding.kind === 'EMERGENCY') && <>
        <label>Pierwotna kopia źródłowa<input name="file" type="file" accept=".json" required /></label>
        <label>Rodzaj kopii<select name="format"><option value="EXTERNAL">Zewnętrzna</option><option value="LOCAL">Lokalna</option></select></label>
      </>}</Form>}
    {!state.root && state.stage === 'LOCAL_PREPARED' && <button disabled={disabled} onClick={() => run(async () => {
      await api.cancelUncommittedBootstrap(binding.transitionId);
      await clearCommand(environment, binding.commandId);
    })}>Anuluj przygotowane przejście</button>}
  </Tile>;
}

type SetupProps = { api: Api; setup: Setup; run: Run; disabled: boolean };

async function reserveIfAbsent(api: Api) {
  if ((await api.inspect()).stage === 'ABSENT') await api.reserveInstallation(id());
}

// UX-01: a duplicate name is named concretely instead of a generic inconsistency (the engine still enforces uniqueness).
export function duplicateName(names: readonly string[], name: string) {
  const key = name.normalize('NFC').trim().toLowerCase();
  if (!key) throw new Error('Wpisz nazwę gracza.');
  if (names.some(existing => existing.normalize('NFC').trim().toLowerCase() === key)) {
    throw new Error('Gracz o nazwie „' + name.trim() + '” już istnieje. Wybierz inną nazwę.');
  }
}

// GAP-UI-03 B: before the opening balance players can be renamed or removed; afterwards only the existing operations apply.
export function SetupPlayers({ api, setup, run, disabled }: SetupProps) {
  return <div className="cards"><Tile title="Dodaj gracza">
    <Form key={setup.players.length} label="Dodaj gracza" run={run} disabled={disabled} action={async d => {
      const name = String(d.get('name') ?? '');
      duplicateName(setup.players.map(row => row.displayName), name);
      await reserveIfAbsent(api);
      await api.addSetupPlayer(setup, { type: 'PLAYER_CREATE', playerId: id(), displayName: name });
    }}>
      <Field name="name" label="Nazwa gracza" />
    </Form>
  </Tile><Tile title={'Lista graczy · ' + setup.players.length}>
    {!setup.players.length && <p>Nie dodano jeszcze graczy. Do gry potrzeba co najmniej dwóch.</p>}
    <ul className="plain">{sortedPlayers(setup.players).map(player => <li key={player.id}><details><summary>{player.displayName}</summary>
      <Form label="Zmień nazwę" run={run} disabled={disabled} action={async d => {
        const name = String(d.get('name') ?? '');
        duplicateName(setup.players.filter(row => row.id !== player.id).map(row => row.displayName), name);
        await api.renameSetupPlayer(setup, player.id, name);
      }}><Field name="name" label={'Nowa nazwa — ' + player.displayName} initial={player.displayName} /></Form>
      <Form label={'Usuń gracza ' + player.displayName} run={run} disabled={disabled} action={() => api.removeSetupPlayer(setup, player.id)}>
        <label className="check"><input type="checkbox" required /> Potwierdzam usunięcie gracza {player.displayName} przed bilansem otwarcia.</label>
      </Form>
    </details></li>)}</ul>
  </Tile></div>;
}

function historicalOpening(date: string, players: { playerId: Uuid; displayName: string; entry: number; final: number }[]) {
  const gameId = id(), sessionId = id(), commandId = id();
  return { commandId, idempotencyKey: commandId, payload: { type: 'HISTORICAL_GAME_RECORD', gameId, sessionId,
    snapshot: { origin: 'HISTORICAL', snapshotSchemaVersion: 1, gameId, sessionId, gameNumber: 1, gameDate: date,
      verification: { status: 'PENDING', source: 'HISTORICAL_MANUAL', verifiedAt: null, reason: null, evidenceItems: [] },
      ledgerTransactionIds: [], chipMovementIds: [], chipSet: null, startingLimitCents: null, fundingEvents: null,
      startedAt: null, completedAt: null,
      totals: { participantCount: players.length, openingContributionCents: null, rebuyContributionCents: null,
        totalContributionCents: null, finalValueCents: null, netResultCents: null, rebuyCount: null },
      participants: players.map(({ playerId, displayName, entry, final }) => ({
        playerId, playerNameSnapshot: displayName, historicalBalances: { openingBalanceCents: entry, closingBalanceCents: final },
        openingContributionCents: null, openingCarryCents: null, openingCashReceivedCents: null, rebuyContributionCents: null,
        totalContributionCents: null, rebuyCount: null, finalValueCents: null, finalChips: null, netResultCents: null,
        dataCompleteness: { openingKnown: false, rebuyKnown: false, totalContributionKnown: false, finalValueKnown: false,
          finalChipsKnown: false, netResultKnown: false, fundingDetailsKnown: false },
      })),
    } } };
}

export function Install({ api, setup, environment, run, disabled }: SetupProps & { environment: Environment }) {
  const set = setup.chipSet;
  const [historical, setHistorical] = useState(false);
  const [rows, setRows] = useState(new Map<Uuid, { entry: string; final: string }>());
  const update = (playerId: Uuid, field: 'entry' | 'final', value: string) => setRows(before =>
    new Map(before).set(playerId, { entry: '', final: '', ...before.get(playerId), [field]: value }));
  const participants = setup.players.filter(player => rows.has(player.id));
  const preview = (value: string | undefined) => {
    try { return value ? BigInt(cents(value)) : null; } catch { return null; }
  };
  const expectedCash = participants.reduce<bigint | null>((total, player) => {
    const final = preview(rows.get(player.id)?.final);
    return total === null || final === null ? null : total + final;
  }, 0n);
  return <Tile title="Bilans otwarcia"><p>Bilans obejmuje tylko gotówkę i rezerwy graczy. Ilości żetonów nie są częścią bilansu; po jego zatwierdzeniu potwierdzisz je jednym zapisem w Kasetce.</p>
    {set ? <Form label="Zatwierdź bilans otwarcia" run={run} disabled={disabled} action={async d => {
      if (historical && participants.length < 2) throw new Error('Wybierz co najmniej dwóch uczestników.');
      const actual = cents(d.get('cash'));
      const members = historical ? participants.map(({ id: playerId, displayName }) =>
        ({ playerId, displayName, entry: cents(d.get('entry-' + playerId)), final: cents(d.get('final-' + playerId)) })) : [];
      if (BigInt(actual) !== members.reduce((sum, player) => sum + BigInt(player.final), 0n)) {
        throw new Error('Rzeczywista gotówka nie zgadza się z wyliczoną kwotą.');
      }
      const payload = {
        type: 'OPENING_BALANCE', openingMode: historical ? 'HISTORICAL' : 'ZERO',
        cash: { kind: 'TOTAL', totalCents: actual },
        players: setup.players.map(player => ({ playerId: player.id, displayName: player.displayName,
          reserveCents: members.find(row => row.playerId === player.id)?.final ?? 0 })),
        chipSet: { chipSetId: set.chipSetId, versionId: set.id, colors: set.colors },
        inventory: set.colors.map(({ colorId }) => ({ colorId, available: 0, inGame: 0, disabled: 0, missing: 0 })),
        historicalGame: historical ? historicalOpening(String(d.get('date')), members) : null,
      };
      const command = await prepareTransition(await api.inspect(), payload);
      const build = await buildFor(environment);
      await keepCommand(environment, command);
      for (let i = 0; i < 5; i++) if (await api.openingBalance(command, build) === 'FINAL') {
        await clearCommand(environment, command.commandId);
        return;
      }
      throw new Error('Bilans otwarcia czeka na dokończenie.');
    }}>
      <label>Wariant otwarcia<select value={historical ? 'HISTORICAL' : 'ZERO'} onChange={event => setHistorical(event.target.value === 'HISTORICAL')}>
        <option value="ZERO">Start od zera</option><option value="HISTORICAL">Start z jedną historyczną rozgrywką</option>
      </select></label>
      {historical && <>
        <label>Data gry<input name="date" type="date" required max={gameDate()} /></label>
        <p>Wybierz od 2 do 12 uczestników z listy graczy.</p>
        {sortedPlayers(setup.players).map(player => {
          const row = rows.get(player.id);
          const entry = preview(row?.entry), final = preview(row?.final);
          return <div key={player.id}>
            <label className="check"><input type="checkbox" checked={Boolean(row)} disabled={!row && participants.length >= 12}
              onChange={event => {
                const next = new Map(rows);
                if (event.target.checked) next.set(player.id, { entry: '', final: '' });
                else next.delete(player.id);
                setRows(next);
              }} />{player.displayName}</label>
            {row && <div className="field-grid">
              <label>Łączne wpisowe — {player.displayName}<input name={'entry-' + player.id} inputMode="decimal" required
                value={row.entry} onChange={event => update(player.id, 'entry', event.target.value)} /></label>
              <label>Bilans końcowy — {player.displayName}<input name={'final-' + player.id} inputMode="decimal" required
                value={row.final} onChange={event => update(player.id, 'final', event.target.value)} /></label>
              {entry !== null && final !== null && <p>Rezerwa {money(final)} · Wynik {money(final - entry)}</p>}
            </div>}
          </div>;
        })}
      </>}
      <p>Wyliczona gotówka: {historical ? expectedCash === null ? '—' : money(expectedCash) : money(0)}.</p>
      <Field name="cash" label="Rzeczywista gotówka (zł)" mode="decimal" />
      <label className="check"><input type="checkbox" required /> Potwierdzam zgodność rzeczywistej gotówki z wyliczoną kwotą.</label>
    </Form> : <p>Aby zatwierdzić bilans, zapisz definicje żetonów w Kasetce.</p>}
  </Tile>;
}

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function BackupPanel({ api, work, setup, environment, run, disabled }: {
  api: Api; work: Workspace | null; setup?: Setup; environment: Environment; run: Run; disabled: boolean;
}) {
  const [exported, select] = useState<Uuid>();
  const root = work?.root;
  const last = work?.backups.filter(row => row.status === 'VERIFIED').sort((a, b) => b.verifiedAt!.localeCompare(a.verifiedAt!))[0];
  const opfs = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-' + environment);
  const request = async (backupId: Uuid, type: 'LOCAL' | 'EXTERNAL') => {
    const current = (await api.inspect()).root;
    if (!current) throw new Error('Brak aktywnej bazy.');
    return { backupId, type, commandId: id(), expected: rootToken(current) };
  };
  return <div className="stack">
    {root?.authorityStatus === 'ACTIVE' && <Tile title="Kopie zapasowe">
      <p>Model 2+1+1: dwie operacyjne kopie lokalne, jedna chroniona kopia ostatniej rozliczonej gry i jedna kopia zewnętrzna w Plikach.
        Kopie lokalne chronią przed błędem zapisu, zewnętrzna — przed utratą urządzenia. Każda kopia jest sprawdzana ponownym odczytem.</p>
      <p>Ostatnia sprawdzona kopia: {last ? (last.backupType === 'EXTERNAL' ? 'zewnętrzna' : 'lokalna') + ' · rewizja ' + last.businessRevision : 'brak'}.
        Zewnętrzną kopię zachowaj w Plikach i wybierz ją ponownie do weryfikacji.</p>
      <p className="hint">Miejsce zapisu pliku wybiera przeglądarka lub system (na iPadzie zwykle Pliki → Pobrane albo okno „Zachowaj w Plikach”).
        Aplikacja nie kontroluje tej lokalizacji; kopia jest uznana za sprawdzoną dopiero po ponownym wskazaniu pliku.</p>
      <div className="buttons"><button disabled={disabled} onClick={() => run(async () => {
        const backupId = id();
        await api.backup.generate(await request(backupId, 'LOCAL'));
        await api.backup.verify(await request(backupId, 'LOCAL'));
      })}>Zapisz i sprawdź kopię lokalną</button>
      <button disabled={disabled} onClick={() => run(async () => {
        const backupId = id();
        await api.backup.generate(await request(backupId, 'EXTERNAL'));
        const { folder, staged } = await withWriterLock(environment, async () => {
          const folder = await opfs();
          return { folder, staged: await folder.getFileHandle('export-' + backupId + '.json', { create: true }) };
        });
        await api.backup.export(await request(backupId, 'EXTERNAL'), staged);
        const file = await staged.getFile();
        const contents = new Blob([await file.arrayBuffer()], { type: 'application/json' });
        download(contents, 'Poker-' + backupId + '.json');
        await withWriterLock(environment, async () => {
          const actual = await folder.getFileHandle(staged.name);
          if (await actual.isSameEntry(staged)) await folder.removeEntry(staged.name);
        });
        select(backupId);
      })}>Pobierz kopię zewnętrzną</button></div>
      {(exported || work?.backups.some(row => row.backupType === 'EXTERNAL' && row.status !== 'GENERATED')) &&
        <Form label="Sprawdź zapisaną kopię z Plików" run={run} disabled={disabled} action={async d => {
          const file = d.get('file');
          if (!(file instanceof File) || !file.size) throw new Error('Wskaż zapisany plik.');
          const copy = await readBackup(file, environment, 'EXTERNAL');
          await api.backup.verify(await request(copy.snapshot.backupId, 'EXTERNAL'), file);
        }}><label>Zapisany plik<input name="file" type="file" accept=".json" required /></label></Form>}
    </Tile>}
    {setup && <Tile title="Kopia konfiguracji">
      <p>Obejmuje graczy i definicje żetonów. W Plikach zachowaj najnowszą kopię konfiguracji.</p>
      <button disabled={disabled || (!setup.players.length && !setup.chipSet)} onClick={() => run(async () => {
        const bytes = await encodeSetupBackup(setup, environment);
        download(new Blob([bytes], { type: 'application/json' }), 'Poker-konfiguracja.json');
      })}>Pobierz kopię konfiguracji</button>
    </Tile>}
    <Tile title="Odtwórz bazę">
      <p><strong>STANDARD</strong> odtwarza dane ze znanego, kompletnego punktu na tym lub nowym urządzeniu; po kontroli gotówki i wszystkich kolorów
        baza zostaje aktywowana. <strong>EMERGENCY</strong> służy wyłącznie po utracie urządzenia: dane są dostępne do odczytu, a finanse pozostają zablokowane.</p>
      <p>Kopia lokalna pochodzi z pamięci tej aplikacji, zewnętrzna — z pliku zapisanego w Plikach. Przed odtworzeniem istniejącej bazy powstaje chroniona kopia lokalna.</p>
      <Form label="Sprawdź i odtwórz wskazany plik" run={run} disabled={Boolean(work?.intent) || root?.authorityStatus === 'RECOVERY_PENDING' || disabled}
        action={async d => {
          const file = d.get('file');
          if (!(file instanceof File) || !file.size) throw new Error('Wskaż pełną kopię JSON.');
          const external = d.get('format') === 'EXTERNAL';
          const type = external ? 'EXTERNAL' : 'LOCAL';
          const mode = d.get('mode');
          const source = await readRestoreSource(file, environment, type);
          if (source.kind === 'PRE_OPENING') {
            if (!setup || mode !== 'STANDARD') throw new Error('Kopię konfiguracji można odtworzyć przed bilansem otwarcia w trybie STANDARD.');
            await reserveIfAbsent(api);
            await api.restoreSetup(setup, file);
            return;
          }
          const { copy } = source;
          let state = await api.inspect();
          if (state.stage === 'ABSENT') { await api.reserveInstallation(id()); state = await api.inspect(); }
          let protection: FileSystemFileHandle | undefined;
          if (state.root) {
            const backupId = id();
            await api.backup.generate(await request(backupId, 'LOCAL'));
            await api.backup.verify(await request(backupId, 'LOCAL'));
            protection = await (await opfs()).getFileHandle(backupId + '.json');
            state = await api.inspect();
          }
          const reason = String(d.get('reason') ?? '');
          const payload = { backupId: copy.snapshot.backupId, checksum: copy.checksum, reason,
            ...(mode === 'EMERGENCY' ? { type: 'EMERGENCY_TAKEOVER', sourceUnavailableConfirmed: true, noOtherActiveTargetConfirmed: true } :
              { type: 'RESTORE', mode: 'STANDARD' }) };
          const current = await api.workspace();
          const command = current ? (await prepare(current, payload)).command : await prepareTransition(state, payload);
          const build = await buildFor(environment);
          await keepCommand(environment, command);
          for (let i = 0; i < 5; i++) {
            state = await api.inspect();
            const result = await api.importBackup(command, { file, type, localRevision: state.local!.revision,
              expected: state.root ? rootToken(state.root) : null, ...(setup && { expectedSetup: setup }), ...(protection ? { protection } : {}) }, build);
            if (result === 'FINAL') { await clearCommand(environment, command.commandId); return; }
          }
          throw new Error('Import jest rozpoczęty i wymaga dokończenia.');
        }}>
        <label>Kopia JSON<input name="file" type="file" accept=".json" required /></label>
        <label>Rodzaj kopii<select name="format"><option value="EXTERNAL">Zewnętrzna</option><option value="LOCAL">Lokalna</option></select></label>
        <label>Tryb<select name="mode"><option value="STANDARD">STANDARD — znany kompletny punkt</option><option value="EMERGENCY">EMERGENCY — utrata urządzenia</option></select></label>
        <Field name="reason" label="Przyczyna odtworzenia" />
        <label className="check"><input type="checkbox" required /> Potwierdzam pochodzenie kopii, zastąpienie bieżących danych oraz używanie jednej aktywnej instalacji.</label>
      </Form>
    </Tile>
  </div>;
}

export function Activate({ api, work, disabled, run }: {
  api: Api; work: Workspace; disabled: boolean; run: Run;
}) {
  const binding = work.root.recoveryAuthorityBinding;
  if (binding?.reason !== 'RESTORE') return <Tile title="Finanse zablokowane"><p>Odtworzono obraz do odczytu. Brak dowodu kompletności zobowiązań wyklucza aktywację awaryjną.</p></Tile>;
  const cash = work.controls.filter(row => row.trigger === 'RESTORE' && ['MATCHED', 'RESOLVED'].includes(row.status)).at(-1);
  const chips = work.inventories.filter(row => row.trigger === 'RESTORE' && ['MATCHED', 'RESOLVED'].includes(row.status)).at(-1);
  return <Tile title="Aktywacja odtworzonej bazy">
    <p>Potrzebne są aktualne kontrole gotówki oraz wszystkich kolorów.</p>
    <Form label="Aktywuj po kontrolach" run={run} disabled={disabled || !cash || !chips} action={async () => {
      const { command } = await prepare(work, { type: 'RESTORE_ACTIVATE', mode: 'STANDARD', restoreId: binding.restoreId,
        backupId: binding.backupId, cashReconciliationId: cash!.id, chipInventoryId: chips!.id, confirmed: true });
      await keepCommand(work.root.environment, command);
      for (let i = 0; i < 5; i++) {
        const state = await api.inspect();
        if (await api.activateImport(command, { expected: rootToken(state.root!), localRevision: state.local!.revision }) === 'FINAL') { await clearCommand(work.root.environment, command.commandId); return; }
      }
    }}><label className="check"><input type="checkbox" required /> Kontrole fizyczne są aktualne.</label></Form>
  </Tile>;
}
