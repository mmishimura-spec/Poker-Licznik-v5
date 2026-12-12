import { applySolverContracts } from './solver-contracts.mjs';
import { applyRestoreContracts } from './restore-contracts.mjs';
import { extendRedemptionContracts } from './redemption-contracts.mjs';
import { extendStartDealContracts } from './start-deal-contracts.mjs';
import { log } from 'node:console';
import { pid } from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { URL } from 'node:url';
import { readFile, rename, writeFile } from 'node:fs/promises';

const file = new URL('../spec/schemas/final-05.schema.json', import.meta.url);
const output = new URL('../app/contracts/generated.ts', import.meta.url);
const { $schema, $defs: definitions } = JSON.parse(await readFile(file, 'utf8'));

const activeFile = new URL('../spec/schemas/dec-578-active-input.schema.json', import.meta.url);
const activeDefinitions = JSON.parse(await readFile(activeFile, 'utf8'));
if (activeDefinitions.$schema !== $schema) throw new Error('Unsupported active contract format');
const activeCorrections = Object.entries(activeDefinitions.$defs).map(([name, schema]) => {
  const command = name.slice('Active_'.length);
  if (!name.startsWith('Active_') || Object.hasOwn(definitions, name) ||
      schema.$ref !== `final-05.schema.json#/$defs/Command_${command}`) {
    throw new Error('Invalid active contract reference');
  }
  definitions[name] = { ...schema, $ref: `#/$defs/Command_${command}` };
  return [command, name];
});

// Extend only the two runtime inputs. The archived graph and persisted observations stay unchanged.
const confirmationFile = new URL('../spec/schemas/dec-579-confirmation-input.schema.json', import.meta.url);
const confirmation = JSON.parse(await readFile(confirmationFile, 'utf8'));
if (confirmation.$schema !== $schema) throw new Error('Unsupported confirmation contract format');
const confirmationDefinitions = JSON.parse(JSON.stringify(confirmation.$defs),
  (key, value) => key === '$ref' && typeof value === 'string' && value.startsWith('final-05.schema.json#/$defs/')
    ? value.slice('final-05.schema.json'.length) : value);
const { PlanConfirmationInput, Command_INTENT_CONFIRM, Command_RECOVERY_STEP_CONFIRM } = confirmationDefinitions;
if (!PlanConfirmationInput || Object.hasOwn(definitions, 'PlanConfirmationInput') ||
    Object.keys(confirmationDefinitions).length !== 3) throw new Error('Unexpected confirmation definitions');
for (const [name, extended] of Object.entries({ Command_INTENT_CONFIRM, Command_RECOVERY_STEP_CONFIRM })) {
  const base = definitions[name];
  const observation = extended?.properties?.observation;
  if (!isDeepStrictEqual(observation, { oneOf: [base.properties.observation, { $ref: '#/$defs/PlanConfirmationInput' }] }) ||
      !isDeepStrictEqual({ ...extended, properties: { ...extended.properties, observation: base.properties.observation } }, base)) {
    throw new Error('Unexpected changes to ' + name);
  }
  definitions[name] = extended;
}
definitions.PlanConfirmationInput = PlanConfirmationInput;

if ($schema !== 'https://json-schema.org/draft/2020-12/schema') {
  throw new Error('Unsupported contract format');
}

await extendRedemptionContracts(definitions, $schema);
await extendStartDealContracts(definitions, $schema);
applyRestoreContracts(definitions);
applySolverContracts(definitions);

const setupFile = new URL('../spec/schemas/dec-594-pre-opening-snapshot.schema.json', import.meta.url);
const setup = JSON.parse(await readFile(setupFile, 'utf8'));
if (setup.$schema !== $schema || Object.keys(setup.$defs).join() !== 'PreOpeningSnapshotV1' ||
    Object.hasOwn(definitions, 'PreOpeningSnapshotV1')) throw new Error('Invalid pre-opening snapshot definition');
definitions.PreOpeningSnapshotV1 = setup.$defs.PreOpeningSnapshotV1;

// DEC-595 extends the live bootstrap and its receipts while retaining the historical archive.
definitions.Command_OPENING_BALANCE.properties.openingMode = { enum: ['ZERO', 'HISTORICAL'] };
definitions.Audit_OPENING_BALANCE_COMMITTED.properties.openingMode = { enum: ['ZERO', 'HISTORICAL'] };
definitions.Audit_DATABASE_INITIALIZED.properties.chipInventoryId = { oneOf: [{ $ref: '#/$defs/U' }, { type: 'null' }] };
// AS07 / GAP-AS07-01 D: a compliant settlement without a required control records no inventory. This widening is not
// readable by schema 2 readers, so the persisted data contract is explicitly versioned as MetadataV3 (schemaVersion 3).
definitions.Audit_SESSION_SETTLED.properties.inventoryId = { oneOf: [{ $ref: '#/$defs/U' }, { type: 'null' }] };

// V1 remains available for source backup validation and historical fixtures.
const cloneSchema = schema => JSON.parse(JSON.stringify(schema));

function withoutFields(schema, fields) {
  for (const field of fields) delete schema.properties[field];
  schema.required = schema.required.filter(field => !fields.includes(field));
  return schema;
}

definitions.MetadataV2 = withoutFields(cloneSchema(definitions.metadata), ['lease', 'writerFencingToken']);
definitions.MetadataV2.properties.schemaVersion = { const: 2 };
definitions.MetadataV3 = cloneSchema(definitions.MetadataV2);
definitions.MetadataV3.properties.schemaVersion = { const: 3 };
// SIMPLIFY-UX / GAP-AS07-01 D: START_DEAL is not readable by schema 3 readers; the persisted contract is MetadataV4.
definitions.MetadataV4 = cloneSchema(definitions.MetadataV2);
definitions.MetadataV4.properties.schemaVersion = { const: 4 };
definitions.InstallationAuthorityRecordV2 = cloneSchema(definitions.InstallationAuthorityRecordV1);
definitions.InstallationAuthorityRecordV2.properties.recordVersion = { const: 2 };
definitions.ActiveCommandAuthorityV2 = withoutFields(cloneSchema(definitions.ActiveCommandAuthority), ['fencingToken']);
definitions.CommandEnvelopeV2 = cloneSchema(definitions.CommandEnvelopeV1);
for (const branch of definitions.CommandEnvelopeV2.oneOf) branch.properties.contractVersion = { const: 2 };
definitions.CommandEnvelopeV2.oneOf[0].properties.authority = { $ref: '#/$defs/ActiveCommandAuthorityV2' };

const prefix = '#/$defs/';
const keywords = new Set([
  '$ref', 'type', 'const', 'enum', 'properties', 'required', 'additionalProperties',
  'oneOf', 'allOf', 'not', 'if', 'then', 'else', 'items', 'uniqueItems',
  'minimum', 'maximum', 'minItems', 'maxItems', 'minLength', 'maxLength', 'pattern', 'format',
]);
const complete = new Map();
const visiting = new Set();
const quote = JSON.stringify;

function demand(condition, where, reason) {
  if (!condition) throw new Error(`${where}: ${reason}`);
}

function referenceName(ref) {
  const name = ref?.startsWith(prefix) ? ref.slice(prefix.length) : '';
  demand(/^[A-Za-z0-9_]+$/.test(name) && Object.hasOwn(definitions, name), ref, 'unknown local reference');
  return name;
}

function declaration(name) {
  if (!complete.has(name)) {
    demand(!visiting.has(name), name, 'cyclic contract');
    visiting.add(name);
    let parser = expression(definitions[name], name);
    if (name === 'U') parser += '.brand<"UUID">()';
    visiting.delete(name);
    complete.set(name, parser);
  }
  return `v_${name}`;
}

function objectExpression(node, where, predicate) {
  const fields = node.properties ?? {};
  const required = new Set(node.required ?? []);
  const shape = Object.entries(fields).map(([field, definition]) => {
    demand(field !== '__proto__', where, 'invalid object property name');
    const parser = expression(definition, `${where}.${field}`, predicate);
    return `${quote(field)}: ${required.has(field) ? parser : `${parser}.optional()`}`;
  });

  if (node.additionalProperties === false) {
    demand([...required].every((field) => Object.hasOwn(fields, field)), where, 'required field missing from object shape');
    const parser = `z.strictObject({ ${shape.join(', ')} })`;
    return required.size === shape.length
      ? parser
      : parser + '.refine((value) => Object.values(value).every((item) => item !== undefined), "Omit absent fields")';
  }

  // Applicators use open predicates against an already closed object.
  demand(predicate && node.additionalProperties === undefined, where, 'object is not closed');
  const parser = `z.looseObject({ ${shape.join(', ')} })`;
  return required.size ? parser + `.refine((value) => ${quote([...required])}.every((key) => Object.hasOwn(value, key)))` : parser;
}

function stringExpression(node, where) {
  let parser = 'jsonString';
  if (node.minLength !== undefined) parser += `.refine((value) => codePoints(value) >= ${node.minLength}, "String is too short")`;
  if (node.maxLength !== undefined) parser += `.refine((value) => codePoints(value) <= ${node.maxLength}, "String is too long")`;
  if (node.pattern !== undefined) {
    new RegExp(node.pattern, 'u');
    parser += `.regex(new RegExp(${quote(node.pattern)}, "u"))`;
  }
  if (node.format === 'date') return parser + '.refine(isCivilDate, "Invalid date")';
  if (node.format === 'utc-timestamp') return parser + '.refine(isUtcTimestamp, "Invalid UTC timestamp")';
  demand(node.format === undefined, where, 'unsupported string format');
  return parser;
}

function expression(node, where, predicate = false) {
  if (node === false) return 'z.never()';
  demand(node && typeof node === 'object' && !Array.isArray(node), where, 'invalid schema');
  for (const key of Object.keys(node)) demand(keywords.has(key), where, `unsupported keyword ${key}`);
  const allowed = new Set(['allOf', 'not', 'if', 'then', 'else']);
  let base;
  if (node.$ref !== undefined) {
    allowed.add('$ref');
    base = declaration(referenceName(node.$ref));
  } else if (node.oneOf !== undefined) {
    allowed.add('oneOf');
    base = `z.xor([${node.oneOf.map((item, index) => expression(item, `${where}.oneOf[${index}]`, predicate)).join(', ')}])`;
  } else if (Object.hasOwn(node, 'const')) {
    allowed.add('const');
    base = `z.literal(${quote(node.const)})`;
  } else if (node.enum !== undefined) {
    allowed.add('enum');
    base = node.enum.every((value) => typeof value === 'string') ? `z.enum(${quote(node.enum)})` : `z.literal(${quote(node.enum)})`;
  } else if (node.type === 'object' || node.properties || node.required) {
    for (const key of ['type', 'additionalProperties', 'properties', 'required']) allowed.add(key);
    base = objectExpression(node, where, predicate);
  } else if (node.type === 'string') {
    for (const key of ['type', 'minLength', 'maxLength', 'format', 'pattern']) allowed.add(key);
    base = stringExpression(node, where);
  } else if (node.type === 'integer' || node.type === 'number') {
    for (const key of ['type', 'minimum', 'maximum']) allowed.add(key);
    base = node.type === 'integer' ? 'z.int()' : 'z.number()';
    if (node.minimum !== undefined) base += `.min(${node.minimum})`;
    if (node.maximum !== undefined) base += `.max(${node.maximum})`;
  } else if (node.type === 'array') {
    for (const key of ['type', 'items', 'minItems', 'maxItems', 'uniqueItems']) allowed.add(key);
    base = `z.array(${expression(node.items, `${where}.items`, predicate)})`;
    if (node.minItems !== undefined) base += `.min(${node.minItems})`;
    if (node.maxItems !== undefined) base += `.max(${node.maxItems})`;
    if (node.uniqueItems) base += '.refine(hasUniqueJsonItems, "Duplicate array item")';
  } else if (node.type === 'boolean' || node.type === 'null') {
    allowed.add('type');
    base = `z.${node.type}()`;
  } else {
    demand(node.type === undefined, where, `unsupported type ${node.type}`);
    demand(node.allOf?.length || node.not || node.if, where, 'unrestricted schema');
  }

  for (const key of Object.keys(node)) demand(allowed.has(key), where, `unexpected keyword combination: ${key}`);
  const components = [...(node.allOf ?? [])];
  if (!base) base = components.length ? expression(components.shift(), `${where}.allOf[0]`, predicate) : 'z.unknown()';
  const inputs = [];
  const match = (schema, path) => {
    const index = inputs.push(expression(schema, path, true)) - 1;
    return `check${index}.safeParse(value).success`;
  };
  const checks = components.map((item, index) => match(item, `${where}.allOf.check[${index}]`));
  if (node.not) checks.push(`!${match(node.not, `${where}.not`)}`);
  if (node.if) {
    const condition = match(node.if, `${where}.if`);
    const outcome = (key) => node[key] === undefined ? 'true' : match(node[key], `${where}.${key}`);
    checks.push(`(${condition} ? ${outcome('then')} : ${outcome('else')})`);
  } else {
    demand(node.then === undefined && node.else === undefined, where, 'conditional without an if');
  }

  // Construct auxiliary predicates once, rather than recompiling them on every parse.
  if (!checks.length) return base;
  const params = inputs.map((_parser, index) => `check${index}: z.ZodType`).join(', ');
  return `${base}.refine(((${params}) => (value: unknown) => ${checks.join(' && ')})(${inputs.join(', ')}), ${quote(`Constraint violated: ${where}`)})`;
}

for (const name of Object.keys(definitions)) declaration(name);

const names = (union, discriminator) => definitions[union].oneOf.map(({ $ref }) => {
  const name = referenceName($ref);
  return [name.slice(discriminator.length), name];
});
const records = Object.keys(definitions.HomeSnapshotV1.properties.data.properties).map((name) => [name, name === 'metadata' ? 'MetadataV4' : name]);
const commands = names('CommandPayload', 'Command_');
const actions = names('AuditPayload', 'Audit_');
const auditTypes = definitions.AuditType.enum;
const auditTypeByAction = Object.fromEntries(definitions.AuditEventV1.allOf[1].oneOf.map(({ properties }) => [
  referenceName(properties.payload.$ref).slice('Audit_'.length),
  properties.eventType.const,
]));

function catalogue(name, entries) {
  return `export const ${name} = Object.freeze({\n${entries.map(([key, def]) => `  ${key}: v_${def},`).join('\n')}\n});`;
}

const generated = [
  '// Generated by scripts/generate-contracts.mjs. Edit the source contract graph.',
  "import { z } from 'zod';",
  "import { codePoints, hasUniqueJsonItems, isCivilDate, isUtcTimestamp, jsonString } from './structural';",
  '',
  ...Array.from(complete, ([name, parser]) => `const v_${name} = ${parser};`),
  '',
  catalogue('contractSchemas', Array.from(complete.keys(), (name) => [name, name])),
  catalogue('recordSchemas', records),
  catalogue('commandSchemas', commands),
  catalogue('activeCorrectionSchemas', activeCorrections),
  catalogue('auditActionSchemas', actions),
  `export const auditTypes = Object.freeze(${quote(auditTypes)} as const);`,
  `export const auditTypeByAction = Object.freeze(${quote(auditTypeByAction)} as const);`,
  '',
].join('\n');

const temporary = new URL(`./generated.${pid}.tmp`, output);
await writeFile(temporary, generated);
await rename(temporary, output);
log(`Generated ${complete.size} definitions: ${records.length} tables, ${commands.length} commands, ${actions.length} audit actions.`);
