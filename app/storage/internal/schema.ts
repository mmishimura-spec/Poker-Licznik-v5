import Dexie from 'dexie';
import type { Table } from 'dexie';
import { contractSchemas, recordSchemas } from '../../contracts';
import type { TableName, TableRecord } from '../../contracts';
import { acceptsOrigin, environments } from '../../environment';

import { baseline, localStores, stores } from './layout';
export { baseline, localKey, localStores, stores, tableNames } from './layout';

export type Root = TableRecord<'metadata'>;
export type Installation = ReturnType<typeof contractSchemas.InstallationAuthorityRecordV2.parse>;
export type Binding = NonNullable<Installation['transition']>;
export type Context = Installation['context'];
export type Environment = keyof typeof environments;
export type Code = ReturnType<typeof contractSchemas.DomainErrorCode.parse>;

export class StorageError extends Error {
  constructor(readonly code: Code, detail: string, options?: ErrorOptions) {
    super(detail, options);
    this.name = 'StorageError';
  }
}

export function requireState(assertion: unknown, code: Code, detail: string): asserts assertion {
  if (!assertion) throw new StorageError(code, detail);
}

export class Main extends Dexie {
  constructor(name: string) {
    super(name);
    this.version(baseline).stores(stores);
  }

  getStore<N extends TableName>(name: N): Table<TableRecord<N>, string> {
    return this.table(name);
  }
}

export class Local extends Dexie {
  readonly installation: Table<Installation, string>;

  constructor(name: string) {
    super(name);
    this.version(baseline).stores(localStores);
    this.installation = this.table('installation');
  }
}

export function checkPhysicalLayout(database: IDBDatabase, declarations: Record<string, string>, version = baseline) {
  requireState(database.version === version * 10, 'UNKNOWN_CONTRACT_VERSION', 'Unexpected IndexedDB version');
  const actual = Array.from(database.objectStoreNames).sort();
  const expected = Object.keys(declarations).sort();
  requireState(JSON.stringify(actual) === JSON.stringify(expected), 'DATA_INVALID', 'Unexpected object stores');
  const tx = database.transaction(actual, 'readonly');
  for (const [name, declaration] of Object.entries(declarations)) {
    const [key, ...indexes] = declaration.split(',').map((field) => field.trim());
    const store = tx.objectStore(name);
    requireState(store.keyPath === (key || null) && !store.autoIncrement, 'DATA_INVALID', `Wrong primary key: ${name}`);
    const indexName = (index: string) => index.replace(/^&/, '');
    requireState(JSON.stringify(Array.from(store.indexNames).sort()) === JSON.stringify(indexes.map(indexName).sort()),
      'DATA_INVALID', `Wrong indexes: ${name}`);
    for (const definition of indexes) {
      const field = indexName(definition);
      const path = field.startsWith('[') ? field.slice(1, -1).split('+') : field;
      const index = store.index(field);
      requireState(index.unique === definition.startsWith('&') && !index.multiEntry &&
        JSON.stringify(index.keyPath) === JSON.stringify(path), 'DATA_INVALID', `Wrong index definition: ${name}.${field}`);
    }
  }
}

function inspectExisting(name: string, declarations: Record<string, string>): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let absent = false;
    request.onupgradeneeded = () => {
      absent = true;
      request.transaction?.abort();
    };
    request.onblocked = () => reject(new StorageError('AUTHORITY_DENIED', 'IndexedDB open blocked'));
    request.onerror = () => {
      if (absent && request.error?.name === 'AbortError') resolve(false);
      else reject(request.error);
    };
    request.onsuccess = () => {
      const database = request.result;
      try {
        checkPhysicalLayout(database, declarations);
        resolve(true);
      } catch (error) {
        reject(error);
      } finally {
        database.close();
      }
    };
  });
}

export interface Stores {
  main: Main;
  local: Local;
  environment: Environment;
  lockName: string;
}

export async function openStores(environment: Environment): Promise<Stores> {
  requireState(acceptsOrigin(environment, location.origin), 'AUTHORITY_DENIED', 'Wrong environment origin');
  const name = environments[environment].databaseName;
  const localName = `${name}-local`;
  const manager = navigator.locks;
  requireState(typeof manager?.request === 'function', 'AUTHORITY_DENIED', 'Web Locks required to open installation');
  const lockName = `${name}:writer`;
  return manager.request(lockName, { mode: 'exclusive' }, async (lock) => {
    requireState(lock, 'AUTHORITY_DENIED', 'Installation lock refused');
    const [mainExists, localExists] = await Promise.all([
      inspectExisting(name, stores), inspectExisting(localName, localStores),
    ]);
    requireState(mainExists === localExists, 'DATA_INVALID', 'MAIN and LOCAL must exist together');
    const main = new Main(name);
    const local = new Local(localName);
    try {
      await main.open();
      checkPhysicalLayout(main.backendDB(), stores);
      await local.open();
      checkPhysicalLayout(local.backendDB(), localStores);
      return { main, local, environment, lockName };
    } catch (error) {
      main.close();
      local.close();
      if (error instanceof Error && error.name === 'VersionError') {
        throw new StorageError('UNKNOWN_CONTRACT_VERSION', 'Database version changed', { cause: error });
      }
      throw error;
    }
  });
}

export function parseRecord<N extends TableName>(name: N, value: unknown): TableRecord<N> {
  const result = recordSchemas[name].safeParse(value);
  requireState(result.success, 'DATA_INVALID', `Invalid record in ${name}`);
  return result.data as TableRecord<N>;
}

export function rowKey(name: TableName, value: object): string {
  const [key] = stores[name].split(',');
  const primary = Reflect.get(value, key!);
  requireState(typeof primary === 'string', 'DATA_INVALID', `Invalid primary key in ${name}`);
  return primary;
}
