import { contractSchemas } from '../../contracts';
import { readSetupBackup } from '../../backup/setup';
import { acceptsOrigin, environments } from '../../environment';
import { baseline, checkPhysicalLayout, localKey, localStores, requireState, stores, tableNames } from './schema';

// The V1 pre-opening cutover targets the current physical layout. A schema 2 pair is not a cutover source (GAP-AS07-01 D).
const current = baseline * 10;
import { parseSetup } from './setup';
import type { Setup } from './setup';
import { same } from './state';

function openExisting(name: string, layout: Record<string, string>) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => request.transaction!.abort();
    let refused = false;
    request.onblocked = () => { refused = true; reject(new Error('Zamknij pozostałe karty aplikacji.')); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (refused) { db.close(); return; }
      db.onversionchange = () => db.close();
      try {
        requireState(db.version === 10 || db.version === current, 'UNKNOWN_CONTRACT_VERSION', 'Unexpected cutover version');
        checkPhysicalLayout(db, layout, db.version / 10);
        resolve(db);
      } catch (error) { db.close(); reject(error); }
    };
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function inspectRows<T>(db: IDBDatabase, names: string | string[], verify: (tx: IDBTransaction) => Promise<T>) {
  const tx = db.transaction(names, 'readonly');
  const settled = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  const [result] = await Promise.all([verify(tx), settled]);
  return result;
}

async function verifyMain(tx: IDBTransaction, backup: Setup) {
  const others = tableNames.filter(name => name !== 'players' && name !== 'chipSets');
  const [players, sets, ...counts] = await Promise.all([
    requestResult(tx.objectStore('players').getAll()), requestResult(tx.objectStore('chipSets').getAll()),
    ...others.map(name => requestResult(tx.objectStore(name).count())),
  ]);
  requireState(sets.length <= 1 && counts.every(n => n === 0) &&
    same(parseSetup({ players, chipSet: sets[0] ?? null }), backup),
  'DATA_INVALID', 'Cutover needs an exact backup of stable pre-opening data');
}

async function verifyLocal(tx: IDBTransaction, version: number) {
  const table = tx.objectStore('installation');
  const [keys, rows] = await Promise.all([requestResult(table.getAllKeys()), requestResult(table.getAll())]);
  const schema = version === 10 ? contractSchemas.InstallationAuthorityRecordV1 : contractSchemas.InstallationAuthorityRecordV2;
  const local = schema.parse(rows[0]);
  requireState(keys.length === 1 && keys[0] === localKey && local.context.environment === 'TEST' &&
    local.context.authorityStatus === 'UNASSIGNED' && local.context.authorityEpoch === 0 &&
    !local.transition && !local.lastCompletedTransitionId, 'AUTHORITY_DENIED', 'Cutover refuses assigned or interrupted LOCAL');
  return local;
}

function advanceLayout(name: string, update: (tx: IDBTransaction) => Promise<void>) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(name, current);
    let refused = false;
    let advanced = false;
    request.onblocked = () => {
      refused = true;
      reject(new Error('Zamknij pozostałe karty starej aplikacji i ponów próbę.'));
    };
    request.onupgradeneeded = (event) => {
      const tx = request.transaction!;
      if (refused || event.oldVersion !== 10) { tx.abort(); return; }
      advanced = true;
      void update(tx).catch(error => { tx.abort(); reject(error); });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      request.result.close();
      if (!advanced) reject(new Error('Wersja zmieniła się podczas przejścia.'));
      else resolve();
    };
  });
}

// Read-only diagnosis of the physical MAIN version; never creates, upgrades or deletes a database.
export function installedVersion(name: string) {
  return new Promise<number | null>((resolve, reject) => {
    const request = indexedDB.open(name);
    let absent = false;
    request.onupgradeneeded = () => { absent = true; request.transaction!.abort(); };
    request.onerror = () => absent ? resolve(null) : reject(request.error);
    request.onsuccess = () => { const version = request.result.version; request.result.close(); resolve(version); };
  });
}

export async function cutoverPreOpening(file: File) {
  requireState(acceptsOrigin('TEST', location.origin) && navigator.locks, 'AUTHORITY_DENIED', 'Only TEST with Web Locks supports cutover');
  const backup = await readSetupBackup(file, 'TEST');
  requireState(backup, 'VALIDATION_FAILED', 'Select a verified PRE_OPENING file');
  const mainName = environments.TEST.databaseName, localName = mainName + '-local';
  await navigator.locks.request(mainName + ':writer', { mode: 'exclusive' }, async lock => {
    requireState(lock, 'AUTHORITY_DENIED', 'Cutover lock not granted');
    const main = await openExisting(mainName, stores);
    const mainVersion = main.version;
    try { await inspectRows(main, tableNames, tx => verifyMain(tx, backup)); } finally { main.close(); }
    const local = await openExisting(localName, localStores);
    const localVersion = local.version;
    try { await inspectRows(local, 'installation', tx => verifyLocal(tx, localVersion)); } finally { local.close(); }
    requireState(mainVersion === current || localVersion === 10, 'DATA_INVALID', 'Unrecognized mixed database versions');
    if (mainVersion === 10) await advanceLayout(mainName, async tx => {
      await verifyMain(tx, backup);
      // The confirmed file is the source of the V2 configuration. The versionchange is atomic.
      const players = tx.objectStore('players'), chipSets = tx.objectStore('chipSets');
      await Promise.all([requestResult(players.clear()), requestResult(chipSets.clear())]);
      await Promise.all([...backup.players.map(row => requestResult(players.add(row))),
        ...(backup.chipSet ? [requestResult(chipSets.add(backup.chipSet))] : [])]);
    });
    if (localVersion === 10) await advanceLayout(localName, async tx => {
      const current = await verifyLocal(tx, 10);
      await requestResult(tx.objectStore('installation').put(
        contractSchemas.InstallationAuthorityRecordV2.parse({ ...current, recordVersion: 2 }), localKey));
    });
  });
}
