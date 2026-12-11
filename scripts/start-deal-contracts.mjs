import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';

// SIMPLIFY-UX UX-29: the starting deal of the frozen plan as one physical intent. Additive to the archived graph.
export async function extendStartDealContracts(definitions, schemaVersion) {
  const file = new URL('../spec/schemas/simplify-ux-start-deal.schema.json', import.meta.url);
  const { $schema, $defs } = JSON.parse(await readFile(file, 'utf8'));
  if ($schema !== schemaVersion || Object.keys($defs).join() !== 'Command_START_DEAL,StartDealOperation' ||
      Object.keys($defs).some((name) => Object.hasOwn(definitions, name))) throw new Error('Invalid start deal extension');
  const local = JSON.parse(JSON.stringify($defs), (key, value) => key === '$ref' && typeof value === 'string' &&
    value.startsWith('final-05.schema.json#/$defs/') ? value.slice('final-05.schema.json'.length) : value);
  Object.assign(definitions, local);
  const ref = (name) => ({ $ref: '#/$defs/' + name });
  definitions.CommandPayload.oneOf.push(ref('Command_START_DEAL'));
  definitions.OrdinaryCommandPayload.oneOf.push(ref('Command_START_DEAL'));
  definitions.OperationPayload.oneOf.push(ref('StartDealOperation'));
  definitions.OperationType.enum.push('START_DEAL');
}
