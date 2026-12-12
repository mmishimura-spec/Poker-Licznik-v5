import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { z } from 'zod';
import {
  auditActionSchemas,
  auditTypeByAction,
  auditTypes,
  commandSchemas,
  contractSchemas,
  recordSchemas,
} from '../../app/contracts';
import type { Command, TableRecord, Uuid } from '../../app/contracts';

type Sample = Record<string, unknown>;
type Samples = {
  records: Record<string, Sample>;
  commands: Record<string, Sample>;
  audit: Record<string, Sample>;
  commandVariants: Record<string, Sample[]>;
  auditVariants: Record<string, Sample[]>;
  backup: Sample;
  funding: Sample;
  envelope: Sample;
};

const samples: Samples = JSON.parse(readFileSync(
  new URL('./.synthetic-contract-fixtures.json', import.meta.url), 'utf8',
));

function fixture(inputs: Record<string, Sample>, name: string): Sample {
  const value = inputs[name];
  assert.ok(value, name);
  return value;
}

function rejects(schema: z.ZodType, input: unknown): void {
  assert.equal(schema.safeParse(input).success, false);
}

function acceptsStrictly(schema: z.ZodType, input: Sample): void {
  const parsed = schema.safeParse(input);
  assert.ok(parsed.success, parsed.error?.message);
  assert.deepEqual(parsed.data, input);
  rejects(schema, { ...input, unexpected: true });
  const [first, ...others] = Object.entries(input);
  assert.ok(first);
  rejects(schema, Object.fromEntries(others));
}

test('published inventories match independently parsed specification tables', () => {
  const sameKeys = (left: object, right: object) =>
    assert.deepEqual(Object.keys(left).sort(), Object.keys(right).sort());
  sameKeys(recordSchemas, samples.records);
  sameKeys(commandSchemas, samples.commands);
  sameKeys(auditActionSchemas, samples.audit);
  sameKeys(auditTypeByAction, samples.audit);
  assert.equal(Object.keys(recordSchemas).length, 18);
  assert.equal(Object.keys(commandSchemas).length, 54);
  assert.equal(Object.keys(auditActionSchemas).length, 83);
  assert.equal(auditTypes.length, 23);
  assert.deepEqual([...new Set(Object.values(auditTypeByAction))].sort(), [...auditTypes].sort());
  for (const [action, type] of Object.entries(auditTypeByAction)) {
    assert.equal(fixture(samples.audit, action).eventType, type);
  }
});

for (const [name, schema] of Object.entries(recordSchemas)) {
  test(`record ${name} enforces shape and required fields`, () => {
    const record = fixture(samples.records, name);
    if (name === 'metadata') {
      acceptsStrictly(contractSchemas.metadata, record);
      rejects(schema, record);
      const { lease, writerFencingToken, ...fields } = record;
      void [lease, writerFencingToken];
      acceptsStrictly(schema, { ...fields, schemaVersion: 4 });
      // GAP-AS07-01 D: the current reader refuses older ROOTs (schema 3 lacks START_DEAL); versioned, never migrated.
      for (const schemaVersion of [2, 3]) rejects(schema, { ...fields, schemaVersion });
    } else acceptsStrictly(schema, record);
  });
}

for (const [name, schema] of Object.entries(commandSchemas)) {
  test(`command ${name} enforces shape and required fields`, () => {
    const input = fixture(samples.commands, name);
    if (name === 'MIGRATION') {
      rejects(schema, input);
      rejects(contractSchemas.CommandPayload, input);
      return;
    }
    acceptsStrictly(schema, input);
    assert.ok(contractSchemas.CommandPayload.safeParse(input).success);
    rejects(contractSchemas.CommandPayload, { ...input, type: 'UNKNOWN_COMMAND' });
    for (const variant of samples.commandVariants[name] ?? []) {
      acceptsStrictly(schema, variant);
      assert.ok(contractSchemas.CommandPayload.safeParse(variant).success);
    }
  });
}

for (const [action, schema] of Object.entries(auditActionSchemas)) {
  test(`audit action ${action} enforces payload and event type`, () => {
    const event = fixture(samples.audit, action);
    const payload = event.payload as Sample;
    acceptsStrictly(schema, payload);
    assert.equal(payload.action, action);
    assert.ok(recordSchemas.auditEvents.safeParse(event).success);
    rejects(recordSchemas.auditEvents, {
      ...event,
      eventType: auditTypes.find((type) => type !== event.eventType),
    });
    rejects(recordSchemas.auditEvents, { ...event, payload: { ...payload, unexpected: true } });
    for (const variant of samples.auditVariants[action] ?? []) {
      acceptsStrictly(schema, variant);
      assert.ok(recordSchemas.auditEvents.safeParse({ ...event, payload: variant }).success);
    }
  });
}

test('strict types, inference and UUID branding', () => {
  const player: TableRecord<'players'> = recordSchemas.players.parse(samples.records.players);
  const playerId: Uuid = player.id;
  const command: Command<'PLAYER_CREATE'> = commandSchemas.PLAYER_CREATE.parse(samples.commands.PLAYER_CREATE);
  assert.equal(command.type, 'PLAYER_CREATE');
  assert.equal(contractSchemas.U.parse(playerId), playerId);
  rejects(recordSchemas.players, { ...player, id: 'plain-text' });
  rejects(recordSchemas.players, { ...player, archivedAt: undefined });
  rejects(recordSchemas.players, { ...player, archivedAt: player.createdAt });
});

test('integer bounds and numeric enumerations use exact values', () => {
  assert.equal(contractSchemas.N.parse(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
  assert.equal(contractSchemas.S.parse(Number.MIN_SAFE_INTEGER), Number.MIN_SAFE_INTEGER);
  for (const value of [-1, 0.1, '1', true, null, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    rejects(contractSchemas.N, value);
  }
  for (const amount of [5, 10_000]) assert.equal(contractSchemas.Denomination.parse(amount), amount);
  for (const amount of [4, 10_001, '5']) rejects(contractSchemas.Denomination, amount);
  assert.equal(contractSchemas.Nonzero.parse(-1), -1);
  rejects(contractSchemas.Nonzero, 0);
});

test('UTC, calendar dates and Unicode follow the formal contract', () => {
  const leap = '2024-02-29T23:59:59.123456789Z';
  assert.equal(contractSchemas.UTC.parse(leap), leap);
  for (const value of ['0000-01-01T00:00:00Z', '2026-02-29T00:00:00Z',
    '2024-01-01T24:00:00Z', '2024-01-01T00:00:60Z', '2024-01-01T00:00Z',
    '2024-01-01T00:00:00+00:00', '2024-01-01T00:00:00Z\n']) {
    rejects(contractSchemas.UTC, value);
  }
  assert.equal(contractSchemas.Date.parse('2000-02-29'), '2000-02-29');
  rejects(contractSchemas.Date, '1900-02-29');
  assert.equal(contractSchemas.Name.parse('♠️'.repeat(40)).length, 80);
  assert.equal(contractSchemas.Name.parse('🂡'.repeat(80)).length, 160);
  rejects(contractSchemas.Name, '🂡'.repeat(81));
  rejects(contractSchemas.Name, '\uD800');
  for (const value of ['.', '..', 'a/b', '\\b']) rejects(contractSchemas.FileName, value);
});

test('conditional fields depend on reversal, terminal intent and original provenance', () => {
  for (const name of ['chipMovements', 'ledgerTransactions'] as const) {
    const base = fixture(samples.records, name);
    const schema = recordSchemas[name];
    const reversed = { ...base, type: 'REVERSAL', reversalOf: base.id, reversalKey: base.id };
    assert.ok(schema.safeParse(reversed).success);
    rejects(schema, { ...reversed, reversalOf: null });
    rejects(schema, { ...reversed, reversalKey: undefined });
    rejects(schema, { ...base, type: 'REVERSAL', reversalOf: base.id });
    rejects(schema, { ...base, reversalKey: base.id });
  }
  const intent = fixture(samples.records, 'operationIntents');
  const { activeSlot, ...body } = intent;
  assert.equal(activeSlot, 'ACTIVE');
  rejects(recordSchemas.operationIntents, body);
  assert.ok(recordSchemas.operationIntents.safeParse({ ...body, status: 'COMMITTED' }).success);
  rejects(recordSchemas.operationIntents, { ...intent, status: 'COMMITTED' });
  rejects(contractSchemas.FundingEvent, { ...samples.funding, confirmedAt: null });
  rejects(contractSchemas.FundingEvent, { ...samples.funding, operationIntentId: null });
});

test('recursive uniqueItems catches equal JSON objects with different key order', () => {
  const payload = fixture(samples.audit, 'CASH_COUNT_RECORDED').payload as Sample;
  assert.ok(auditActionSchemas.CASH_COUNT_RECORDED.safeParse(payload).success);
  const rule = contractSchemas.DomainErrorV1;
  const event = fixture(samples.records, 'auditEvents');
  const issue = { path: 'a', rule: 'REQUIRED' };
  const error = {
    code: 'VALIDATION_FAILED',
    correlationId: event.id,
    errorSchemaVersion: 1,
    messageKey: 'error.VALIDATION_FAILED',
    severity: 'ERROR',
    recoveryRequired: false,
    retryable: false,
    details: { issues: [issue] },
  };
  assert.ok(rule.safeParse(error).success);
  rejects(rule, { ...error, details: { issues: [issue, { rule: 'REQUIRED', path: 'a' }] } });
  assert.ok(rule.safeParse({ ...error, details: { issues: [issue, { ...issue, path: 'c' }] } }).success);
});

test('backup and command envelope reject crossed versions and extra fields', () => {
  const backup = samples.backup;
  acceptsStrictly(contractSchemas.HomeBackupV1, backup);
  rejects(contractSchemas.HomeBackupV1, { ...backup, protection: 'PASSWORD' });
  rejects(contractSchemas.HomeBackupV1, { ...backup, backupVersion: 2 });
  const envelope = samples.envelope;
  acceptsStrictly(contractSchemas.CommandEnvelopeV1, envelope);
  rejects(contractSchemas.CommandEnvelopeV1, { ...envelope, contractVersion: 2 });
  rejects(contractSchemas.CommandEnvelopeV1, { ...envelope, authority: { environment: 'TEST' } });
});

test('plan confirmation is explicit and disjoint from recorded observations', () => {
  for (const type of ['INTENT_CONFIRM', 'RECOVERY_STEP_CONFIRM'] as const) {
    const detailed = fixture(samples.commands, type);
    const schema = commandSchemas[type];
    const declaration = { kind: 'PLAN_CONFIRMED', observationId: detailed.intentId,
      planHash: 'a'.repeat(64), confirmedByOperator: true };
    acceptsStrictly(schema, { ...detailed, observation: declaration });
    acceptsStrictly(schema, detailed);
    for (const observation of [
      { ...declaration, confirmedByOperator: false },
      { ...declaration, cashOutCents: 0 },
      { ...declaration, planHash: 'bad' },
      { ...declaration, effect: 'PARTIAL' },
    ]) rejects(schema, { ...detailed, observation });
    rejects(commandSchemas.RECOVERY_OBSERVE, { ...fixture(samples.commands, 'RECOVERY_OBSERVE'), observation: declaration });
  }
});

test('emergency and CR04 wire shapes do not represent authorization', () => {
  const activation = fixture(samples.commands, 'RESTORE_ACTIVATE');
  assert.ok(commandSchemas.RESTORE_ACTIVATE.safeParse(activation).success);
  rejects(contractSchemas.CommandPayload, { ...activation, type: 'TRANSFER_ACTIVATE' });
  rejects(commandSchemas.RESTORE_ACTIVATE, { ...activation, mode: 'EMERGENCY' });
  rejects(commandSchemas.RESTORE, { ...fixture(samples.commands, 'RESTORE'), mode: 'TRANSFER' });
  const cash = fixture(samples.commands, 'CASH_CONTROL_RESOLVE');
  assert.ok(commandSchemas.CASH_CONTROL_RESOLVE.safeParse({ ...cash, cause: 'CR04' }).success);
});
