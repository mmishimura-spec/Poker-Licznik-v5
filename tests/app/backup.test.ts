import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { readBackup } from '../../app/backup/format';
import { fileLimit, parseStrictJson } from '../../app/backup/strict-json';

const checksum = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const envelope = (payload: string) => ({
  format: 'POKER_LICZNIK_HOME_BACKUP', backupVersion: 1, protection: 'NONE', payload, checksum: checksum(payload),
});
const file = (value: unknown) => new Blob([JSON.stringify(value)]);
const read = (blob: Blob) => readBackup(blob, 'TEST', 'LOCAL');

test('NONE reader rejects unsupported envelopes, invalid encoding and corrupted bytes before examining payload', async () => {
  const validEnvelope = envelope('{"malformed":');
  const malformed: [Blob, string][] = [
    [file({ ...validEnvelope, checksum: '0'.repeat(64) }), 'BACKUP_CHECKSUM_MISMATCH'],
    [file(validEnvelope), 'VALIDATION_FAILED'],
    [file({ ...validEnvelope, backupVersion: 2 }), 'UNKNOWN_CONTRACT_VERSION'],
    [file({ ...validEnvelope, protection: 'PASSWORD' }), 'VALIDATION_FAILED'],
    [file({ ...validEnvelope, unexpected: true }), 'VALIDATION_FAILED'],
    [file({ format: 'POKER_LICZNIK_DIAGNOSTIC', payload: '{}' }), 'VALIDATION_FAILED'],
    [new Blob([new Uint8Array([0xc3, 0x28])]), 'VALIDATION_FAILED'],
    [new Blob(['\ufeff', JSON.stringify(validEnvelope)]), 'VALIDATION_FAILED'],
    [new Blob(['{"payload":"a","pay\\u006coad":"b"}']), 'VALIDATION_FAILED'],
    [file(envelope('{"data": {}, "data": {}}')), 'VALIDATION_FAILED'],
    [file(envelope('{"unpaired":"\\ud800"}')), 'VALIDATION_FAILED'],
  ];
  for (const [input, code] of malformed) await assert.rejects(read(input), { code });
});

test('NONE limits apply to input bytes, structural depth and exact record token including whitespace', async () => {
  class OversizedFile extends Blob {
    override get size() { return fileLimit + 1; }
    override arrayBuffer(): Promise<ArrayBuffer> { throw new Error('Must reject before reading'); }
  }
  await assert.rejects(read(new OversizedFile()), { code: 'BACKUP_LIMIT_EXCEEDED' });
  assert.doesNotThrow(() => parseStrictJson('['.repeat(32) + '0' + ']'.repeat(32)));
  assert.throws(() => parseStrictJson('['.repeat(33) + '0' + ']'.repeat(33)), { code: 'BACKUP_LIMIT_EXCEEDED' });
  const recordLimit = 2 * 1024 ** 2;
  const record = (size: number) => '{"data":{"settings":[{' + ' '.repeat(size - 2) + '}]}}';
  assert.doesNotThrow(() => parseStrictJson(record(recordLimit), true));
  assert.throws(() => parseStrictJson(record(recordLimit + 1), true), { code: 'BACKUP_LIMIT_EXCEEDED' });
  assert.deepEqual(parseStrictJson('{"gracz":"Żółć 🌟"}'), { gracz: 'Żółć 🌟' });
});

test('backup space preserves the entire admitted financial reserve after file, temporary write and history', async () => {
  const { backupRequiredBytes, recoveryReserveBytes, recordBytesLimit } = await import('../../app/storage/internal/capacity-budget');
  assert.equal(recoveryReserveBytes, 16 * 1024 ** 2);
  for (const size of [1, recordBytesLimit, fileLimit]) {
    const required = backupRequiredBytes(size);
    const spent = 2 * size + 3 * recordBytesLimit;
    assert.equal(required - spent, recoveryReserveBytes);
    assert.ok(required - 1 - spent < recoveryReserveBytes);
  }
});
