// DEC-590 is applied only to the active graph. The FINAL-05 archive remains reproducible.
const withdrawn = new Set([
  'TRANSFER', 'TRANSFER_PENDING', 'PLANNED_TRANSFER', 'RETIRED', 'RETIRE', 'TRANSFER_LOCK',
  'TRANSFER_BEGIN', 'TRANSFER_CANCEL', 'TRANSFER_RETIRE', 'TRANSFER_LOCKED', 'TRANSFER_CANCELLED',
  'DEVICE_RETIRED', 'TRANSFER_TARGET_MISMATCH', 'DEVICE_TRANSFER_CHANGED', 'deviceTransfers',
]);
const fields = new Set(['deviceTransfers', 'transferId', 'lastTransferAt', 'retiredTransferId', 'retiredBackupId', 'retiredChecksum']);
const retiredDefinitions = new Set(['deviceTransfers', 'Command_TRANSFER_BEGIN', 'Command_TRANSFER_CANCEL', 'Command_TRANSFER_RETIRE',
  'Audit_DEVICE_RETIRED', 'Audit_TRANSFER_CANCELLED', 'Audit_TRANSFER_LOCKED']);

function retiredBranch(branch) {
  return retiredDefinitions.has(branch.$ref?.split('/').at(-1)) ||
    ['mode', 'reason', 'authorityStatus', 'code'].some((key) => withdrawn.has(branch.properties?.[key]?.const)) ||
    retiredDefinitions.has(branch.properties?.payload?.$ref?.split('/').at(-1));
}

function narrow(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(narrow);
  const output = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === 'properties') output[key] = Object.fromEntries(
      Object.entries(child).filter(([field]) => !fields.has(field)).map(([field, schema]) => [field, narrow(schema)]));
    else if (key === 'required') output[key] = child.filter((field) => !fields.has(field));
    else if (key === 'enum') output[key] = child.filter((literal) => !withdrawn.has(literal));
    else if (key === 'oneOf') output[key] = child.filter((branch) => !retiredBranch(branch)).map(narrow);
    else if (key === '$ref' && child === '#/$defs/Command_TRANSFER_ACTIVATE') output[key] = '#/$defs/Command_RESTORE_ACTIVATE';
    else if (key === 'const' && child === 'TRANSFER_ACTIVATE') output[key] = 'RESTORE_ACTIVATE';
    else if (key === 'const' && child === 'DEVICE_TRANSFER_CHANGED') output[key] = 'RESTORE_STATUS_CHANGED';
    else output[key] = narrow(child);
  }
  if (Object.keys(output).length === 1 && output.oneOf?.length === 1) return output.oneOf[0];
  return output;
}

export function applyRestoreContracts(definitions) {
  definitions.Command_RESTORE_ACTIVATE = definitions.Command_TRANSFER_ACTIVATE.oneOf[0];
  delete definitions.Command_TRANSFER_ACTIVATE;
  definitions.Audit_DEVICE_ACTIVATED = definitions.Audit_DEVICE_ACTIVATED.oneOf[0];
  for (const definition of ['Audit_EMERGENCY_TAKEOVER', 'RecoveryAuthorityBinding']) {
    const row = definition === 'RecoveryAuthorityBinding'
      ? definitions[definition].oneOf.find(({ properties }) => properties.reason.const === 'EMERGENCY')
      : definitions[definition];
    row.properties.restoreId = row.properties.transferId;
    row.required = row.required.map((field) => field === 'transferId' ? 'restoreId' : field);
  }
  for (const name of Object.keys(definitions)) {
    if (retiredDefinitions.has(name)) delete definitions[name];
    else definitions[name] = narrow(definitions[name]);
  }
}
