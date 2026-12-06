import { useState } from 'react';
import { readBackup } from '../backup/format';
import { hashDomain } from '../game/context';
import { contractSchemas } from '../contracts';
import type { Uuid } from '../contracts';
import type { Environment } from '../storage/internal/schema';
import { rootToken } from '../storage/internal/guards';
import { cents, count, id, prepareTransition, prepare } from './commands';
import type { Api, Workspace } from './commands';
import { Field, Form, Tile } from './forms';
import type { Run } from './forms';

async function buildFor(environment: Environment) {
  return { buildId: await hashDomain('BUILD', { environment, version: 1 }), version: '5.0.0', environment,
    minSchemaVersion: 1, maxSchemaVersion: 1 };
}
const continuationKey = (environment: Environment) => 'poker-pending-' + environment;
function keepCommand(environment: Environment, command: unknown) {
  sessionStorage.setItem(continuationKey(environment), JSON.stringify(command));
}
function clearCommand(environment: Environment) { sessionStorage.removeItem(continuationKey(environment)); }

export function ContinueInstallation({ api, environment, owner, run, disabled }: {
  api: Api; environment: Environment; owner: Uuid; run: Run; disabled: boolean;
}) {
  const saved = sessionStorage.getItem(continuationKey(environment));
  return <Tile title="Dokończ zapis instalacji">
    {!saved ? <p>Brak polecenia w tej karcie. Poprzedni stan pozostaje zabezpieczony. Możesz wznowić z karty, na której rozpoczęto operację.</p> :
      <Form label="Wznów zapisane polecenie" run={run} disabled={disabled} action={async d => {
        const command = contractSchemas.CommandEnvelopeV1.parse(JSON.parse(saved));
        const build = await buildFor(environment);
        const file = d.get('file'), type = d.get('format') === 'LOCAL' ? 'LOCAL' : 'EXTERNAL';
        for (let i = 0; i < 5; i++) {
          const state = await api.inspect();
          if (!state.local) throw new Error('Brak potwierdzonej instalacji.');
          const expected = state.root ? rootToken(state.root) : null;
          let result;
          if (command.payload.type === 'OPENING_BALANCE') result = await api.openingBalance(command, build);
          else if (command.payload.type === 'RESTORE_ACTIVATE' && expected) result = await api.activateImport(command,
            { owner, expected, localRevision: state.local.revision });
          else {
            const protection = state.stage === 'MAIN_COMMITTED' || state.stage === 'LOCAL_COMMITTED' ? null : state.binding?.protectedBranch;
            const source = protection ? await (await (await navigator.storage.getDirectory())
              .getDirectoryHandle('poker-backups-' + environment)).getFileHandle(protection.backupId + '.json') : undefined;
            result = await api.importBackup(command, { type, owner, expected, localRevision: state.local.revision,
              ...(file instanceof File && file.size ? { file } : {}), ...(source ? { protection: source } : {}) }, build);
          }
          if (result === 'FINAL') { clearCommand(environment); return; }
        }
        throw new Error('Przejście nadal wymaga dokończenia.');
      }}><label>Kopia źródłowa (gdy MAIN jeszcze nie został zatwierdzony)<input name="file" type="file" accept=".json" /></label>
        <label>Rodzaj kopii<select name="format"><option value="EXTERNAL">Zewnętrzna</option><option value="LOCAL">Lokalna</option></select></label>
      </Form>}
  </Tile>;
}

export function Install({ api, environment, run, disabled }: { api: Api; environment: Environment; run: Run; disabled: boolean }) {
  const [playerCount, setPlayers] = useState(0);
  const [colorCount, setColors] = useState(1);
  return <Tile title="Konfiguracja instalacji"><p>Wprowadź policzoną gotówkę, przypisane rezerwy i stan kasetki. Używaj jednej aktywnej instalacji.</p>
    <Form label="Zatwierdź bilans otwarcia" run={run} disabled={disabled} action={async d => {
      const timestamp = new Date().toISOString();
      const colors = Array.from({ length: colorCount }, (_, i) => ({ colorId: id(), denominationCents: cents(d.get('denom' + i)),
        displayName: String(d.get('color' + i)), displayOrder: i + 1, displayColor: String(d.get('hex' + i)),
        lowStockThreshold: { kind: 'PERCENT', percent: 20 }, status: 'ACTIVE', archivedAt: null, createdAt: timestamp,
      }));
      let state = await api.inspect();
      if (state.stage === 'ABSENT') { await api.reserveInstallation(id()); state = await api.inspect(); }
      const payload = {
        type: 'OPENING_BALANCE', cash: { kind: 'TOTAL', totalCents: cents(d.get('cash')) },
        players: Array.from({ length: playerCount }, (_, i) => ({ playerId: id(), displayName: String(d.get('player' + i)),
          reserveCents: cents(d.get('reserve' + i)) })),
        chipSet: { chipSetId: id(), versionId: id(), colors },
        inventory: colors.map(({ colorId }, i) => ({ colorId, available: count(d.get('qty' + i)), inGame: 0, disabled: 0, missing: 0 })), historicalGame: null,
      };
      const command = await prepareTransition(state, payload);
      const build = await buildFor(environment);
      keepCommand(environment, command);
      for (let i = 0; i < 5; i++) if (await api.openingBalance(command, build) === 'FINAL') { clearCommand(environment); return; }
      throw new Error('Bilans otwarcia czeka na dokończenie.');
    }}>
      <Field name="cash" label="Rzeczywista gotówka (zł)" mode="decimal" />
      {Array.from({ length: playerCount }, (_, i) => <div key={i} className="field-grid">
        <Field name={'player' + i} label={'Gracz ' + (i + 1)} /><Field name={'reserve' + i} label="Rezerwa (zł)" mode="decimal" />
      </div>)}<button type="button" onClick={() => setPlayers(playerCount + 1)}>Dodaj rezerwę gracza</button>
      {Array.from({ length: colorCount }, (_, i) => <div key={i} className="field-grid">
        <Field name={'color' + i} label={'Nazwa koloru ' + (i + 1)} /><Field name={'denom' + i} label="Nominał (zł)" mode="decimal" />
        <Field name={'hex' + i} label="Wygląd" type="color" initial={i === 0 ? '#b65341' : '#2c718f'} />
        <Field name={'qty' + i} label="Policzona liczba żetonów" mode="numeric" />
      </div>)}
      <button type="button" disabled={colorCount >= 12} onClick={() => setColors(colorCount + 1)}>Dodaj kolor</button>
      <label className="check"><input type="checkbox" required /> Potwierdzam rzeczywiste ilości oraz przypisanie rezerw.</label>
    </Form>
  </Tile>;
}

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function BackupPanel({ api, work, environment, owner, run, disabled }: {
  api: Api; work: Workspace | null; environment: Environment; owner: Uuid; run: Run; disabled: boolean;
}) {
  const [exported, select] = useState<Uuid>();
  const root = work?.root;
  const last = work?.backups.filter(row => row.status === 'VERIFIED').sort((a, b) => b.verifiedAt!.localeCompare(a.verifiedAt!))[0];
  const opfs = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('poker-backups-' + environment, { create: true });
  const request = async (backupId: Uuid, type: 'LOCAL' | 'EXTERNAL') => {
    const current = (await api.inspect()).root;
    if (!current) throw new Error('Brak aktywnej bazy.');
    return { backupId, type, commandId: id(), owner, expected: rootToken(current) };
  };
  return <div className="stack">
    {root?.authorityStatus === 'ACTIVE' && <Tile title="Kopie zapasowe">
      <p>Ostatni wynik weryfikacji: {last ? 'rewizja ' + last.businessRevision : 'brak'}. Zewnętrzną kopię zachowaj w Plikach i wybierz ją ponownie do weryfikacji.</p>
      <div className="buttons"><button disabled={disabled} onClick={() => run(async () => {
        const backupId = id();
        await api.backup.generate(await request(backupId, 'LOCAL'));
        await api.backup.verify(await request(backupId, 'LOCAL'));
      })}>Zapisz i sprawdź kopię lokalną</button>
      <button disabled={disabled} onClick={() => run(async () => {
        const backupId = id();
        await api.backup.generate(await request(backupId, 'EXTERNAL'));
        const folder = await opfs();
        const staged = await folder.getFileHandle('export-' + backupId + '.json', { create: true });
        await api.backup.export(await request(backupId, 'EXTERNAL'), staged);
        download(await staged.getFile(), 'Poker-' + backupId + '.json');
        await folder.removeEntry(staged.name);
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
    <Tile title="Odtwórz bazę">
      <p>STANDARD służy do odtworzenia ze znanego kompletnego punktu. Po utracie urządzenia wybierz EMERGENCY; blokada finansowa pozostanie.</p>
      <Form label="Sprawdź i odtwórz wskazany plik" run={run} disabled={Boolean(work?.intent) || root?.authorityStatus === 'RECOVERY_PENDING' || Boolean(root && disabled)}
        action={async d => {
          const file = d.get('file');
          if (!(file instanceof File) || !file.size) throw new Error('Wskaż pełną kopię JSON.');
          const external = d.get('format') === 'EXTERNAL';
          const type = external ? 'EXTERNAL' : 'LOCAL';
          const mode = d.get('mode');
          const copy = await readBackup(file, environment, type);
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
          keepCommand(environment, command);
          for (let i = 0; i < 5; i++) {
            state = await api.inspect();
            const result = await api.importBackup(command, { file, type, owner, localRevision: state.local!.revision,
              expected: state.root ? rootToken(state.root) : null, ...(protection ? { protection } : {}) }, build);
            if (result === 'FINAL') { clearCommand(environment); return; }
          }
          throw new Error('Import jest rozpoczęty i wymaga dokończenia.');
        }}>
        <label>Kopia JSON<input name="file" type="file" accept=".json" required /></label>
        <label>Rodzaj kopii<select name="format"><option value="EXTERNAL">Zewnętrzna</option><option value="LOCAL">Lokalna</option></select></label>
        <label>Tryb<select name="mode"><option value="STANDARD">STANDARD</option><option value="EMERGENCY">Utrata urządzenia</option></select></label>
        <Field name="reason" label="Przyczyna odtworzenia" />
        <label className="check"><input type="checkbox" required /> Potwierdzam właściwy tryb, pochodzenie kopii i używanie jednej aktywnej instalacji.</label>
      </Form>
    </Tile>
  </div>;
}

export function Activate({ api, work, owner, disabled, run }: {
  api: Api; work: Workspace; owner: Uuid; disabled: boolean; run: Run;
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
      keepCommand(work.root.environment, command);
      for (let i = 0; i < 5; i++) {
        const state = await api.inspect();
        if (await api.activateImport(command, { owner, expected: rootToken(state.root!), localRevision: state.local!.revision }) === 'FINAL') { clearCommand(work.root.environment); return; }
      }
    }}><label className="check"><input type="checkbox" required /> Kontrole fizyczne są aktualne.</label></Form>
  </Tile>;
}
