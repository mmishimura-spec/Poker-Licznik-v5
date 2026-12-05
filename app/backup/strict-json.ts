import { requireState } from '../storage/internal/schema';

export const fileLimit = 256 * 1024 ** 2;
const recordLimit = 2 * 1024 ** 2;
const countLimit = 5_000_000;
const encoder = new TextEncoder();
const whitespace = /[ \r\n\t]*/y;
const primitive = /(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/y;
const stringMarker = /["\\]/g;

export function decodeJsonBytes(bytes: Uint8Array): string {
  requireState(bytes.byteLength <= fileLimit, 'BACKUP_LIMIT_EXCEEDED', 'Backup JSON exceeds byte limit');
  requireState(!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf), 'VALIDATION_FAILED', 'Unexpected BOM');
  let decoded: string | undefined;
  try { decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* reported below */ }
  requireState(decoded !== undefined, 'VALIDATION_FAILED', 'Backup contains invalid UTF-8');
  return decoded;
}

// Scan before native decoding, so duplicate keys and input byte sizes cannot be hidden by normalization.
export function parseStrictJson(text: string, snapshot = false): unknown {
  let index = 0;
  let records = 0;
  const skip = () => {
    whitespace.lastIndex = index;
    whitespace.exec(text);
    index = whitespace.lastIndex;
  };
  const requireJson = (valid: unknown) => requireState(valid, 'VALIDATION_FAILED', 'Invalid backup JSON');
  const string = () => {
    requireJson(text[index] === '"');
    const start = index++;
    stringMarker.lastIndex = index;
    while (true) {
      const match = stringMarker.exec(text);
      requireState(match, 'VALIDATION_FAILED', 'Invalid JSON string');
      if (match[0] === '"') {
        index = stringMarker.lastIndex;
        break;
      }
      stringMarker.lastIndex++;
    }
    let value: string;
    try { value = JSON.parse(text.slice(start, index)); }
    catch { requireState(false, 'VALIDATION_FAILED', 'Invalid JSON escape'); }
    requireJson(!/[\uD800-\uDFFF]/u.test(value));
    return value;
  };

  function value(depth: number, position: 'root' | 'data' | 'table' | 'nested') {
    skip();
    const marker = text[index];
    if (marker === '{' || marker === '[') {
      requireState(depth <= 32, 'BACKUP_LIMIT_EXCEEDED', 'Backup JSON nesting exceeds limit');
      index++;
      skip();
      const object = marker === '{';
      const end = object ? '}' : ']';
      const keys = new Set<string>();
      if (text[index] !== end) {
        while (true) {
          if (object) {
            const key = string();
            requireJson(!keys.has(key));
            keys.add(key);
            skip();
            requireJson(text[index++] === ':');
            value(depth + 1, position === 'root' && key === 'data' ? 'data' : position === 'data' ? 'table' : 'nested');
          } else {
            const start = index;
            value(depth + 1, 'nested');
            if (position === 'table') {
              requireState(++records <= countLimit && index - start <= recordLimit &&
                encoder.encode(text.slice(start, index)).byteLength <= recordLimit,
              'BACKUP_LIMIT_EXCEEDED', 'Backup record count or size exceeds limit');
            }
          }
          skip();
          if (text[index] === end) break;
          requireJson(text[index++] === ',');
          skip();
        }
      }
      index++;
      return;
    }
    if (marker === '"') {
      string();
      return;
    }
    primitive.lastIndex = index;
    const match = primitive.exec(text);
    requireState(match && (/[tfn]/.test(match[0][0]!) || Number.isFinite(Number(match[0]))),
      'VALIDATION_FAILED', 'Invalid JSON primitive');
    index = primitive.lastIndex;
  }
  value(1, snapshot ? 'root' : 'nested');
  skip();
  requireJson(index === text.length);
  return JSON.parse(text);
}
