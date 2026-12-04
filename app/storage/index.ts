import { openStores } from './internal/schema';
import type { Environment } from './internal/schema';
import { inspect } from './internal/transition';

export { StorageError } from './internal/schema';
export { openGame, signGameCommand } from '../game';

export async function inspectStorage(environment: Environment) {
  const db = await openStores(environment);
  try {
    const { stage } = await inspect(db);
    return stage;
  } finally {
    db.main.close();
    db.local.close();
  }
}
