import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';

export async function extendRedemptionContracts(definitions, schemaVersion) {
  const file = new URL('../spec/schemas/dec-580-582-redemption.schema.json', import.meta.url);
  const { $schema, $defs } = JSON.parse(await readFile(file, 'utf8'));
  if ($schema !== schemaVersion || Object.keys($defs).some((name) => Object.hasOwn(definitions, name))) {
    throw new Error('Invalid redemption extension');
  }
  Object.assign(definitions, $defs);
  const ref = (name) => ({ $ref: '#/$defs/' + name });
  const addAlternative = (name, variant) => definitions[name].oneOf.push(ref(variant));
  addAlternative('CommandPayload', 'Command_CHIP_REDEMPTION');
  addAlternative('OrdinaryCommandPayload', 'Command_CHIP_REDEMPTION');
  addAlternative('OperationPayload', 'RedemptionOperation');
  addAlternative('AuditPayload', 'Audit_CHIP_REDEMPTION_COMMITTED');
  definitions.OperationType.enum.push('CHIP_REDEMPTION');
  definitions.ChipMovementType.enum.push('CHIP_REDEMPTION_RETURN');
  definitions.AuditEventV1.allOf[1].oneOf.push({
    properties: { eventType: { const: 'FINANCIAL_OPERATION_COMMITTED' }, payload: ref('Audit_CHIP_REDEMPTION_COMMITTED') },
    required: ['eventType', 'payload'],
  });
  const selected = definitions.gameParticipants.oneOf[0];
  definitions.gameParticipants.oneOf.push({
    ...selected,
    properties: { ...selected.properties, status: { const: 'EXITED' }, exitedAt: ref('UTC'), exitEvidence: ref('ExitEvidence') },
    required: [...selected.required, 'exitedAt', 'exitEvidence'],
  });
  definitions.operationIntents.properties.terminalRedemption = { oneOf: [ref('RedemptionEventV1'), ref('Null')] };
  definitions.operationIntents.allOf = [{
    if: { properties: { payload: { properties: { kind: { const: 'CHIP_REDEMPTION' } } } } },
    then: {
      required: ['terminalRedemption'],
      if: { properties: { status: { enum: ['COMMITTED', 'RESOLVED_PARTIAL'] } } },
      then: { properties: { terminalRedemption: ref('RedemptionEventV1') } },
      else: { properties: { terminalRedemption: ref('Null') } },
    },
    else: { not: { required: ['terminalRedemption'] } },
  }];
  for (const name of ['OperationalParticipant', 'OperationalTotals']) {
    Object.assign(definitions[name].properties, {
      redemptionCount: ref('N'), redemptionValueCents: ref('M'), netContributionCents: ref('S'),
    });
  }
  definitions.OperationalParticipant.properties.participation = ref('ParticipationAtSettlement');
  definitions.GameSnapshotV1.oneOf[0].properties.redemptions = {
    type: 'array', uniqueItems: true, items: ref('RedemptionEventV1'),
  };
}
