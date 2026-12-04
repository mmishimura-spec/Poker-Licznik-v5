import { z } from 'zod';

const isoDate = z.iso.date();
const isoDateTime = z.iso.datetime();
const utcSeconds = /T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?Z(?![\s\S])/u;

export function isCivilDate(value: string): boolean {
  return !value.startsWith('0000-') && isoDate.safeParse(value).success;
}

export function isUtcTimestamp(value: string): boolean {
  return !value.startsWith('0000-') && utcSeconds.test(value) && isoDateTime.safeParse(value).success;
}

export const jsonString = z.string().refine(
  (value) => !/[\uD800-\uDFFF]/u.test(value),
  'Unpaired Unicode surrogate',
);

export function codePoints(value: string): number {
  return Array.from(value).length;
}

function jsonKey(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(jsonKey).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : Number(a > b)));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${jsonKey(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function hasUniqueJsonItems(items: unknown[]): boolean {
  return new Set(items.map(jsonKey)).size === items.length;
}
