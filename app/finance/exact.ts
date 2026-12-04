export function financialCheck(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new FinanceError(detail);
}

export class FinanceError extends Error {}

export function exact(value: number, minimum = 0): bigint {
  financialCheck(Number.isSafeInteger(value) && value >= minimum, 'Invalid integer amount or quantity');
  return BigInt(value);
}

export function persisted(value: bigint, minimum = 0): number {
  const result = Number(value);
  exact(result, minimum);
  return result;
}

export function unique<T, K>(rows: Iterable<T>, key: (row: T) => K): Map<K, T> {
  const index = new Map<K, T>();
  for (const row of rows) {
    const id = key(row);
    financialCheck(!index.has(id), 'Duplicate financial key');
    index.set(id, row);
  }
  return index;
}

export function add<K>(totals: Map<K, bigint>, key: K, amount: bigint) {
  totals.set(key, (totals.get(key) ?? 0n) + amount);
}
