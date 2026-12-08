import type { z } from 'zod';
import { auditActionSchemas, commandSchemas, contractSchemas, recordSchemas } from './generated';

export {
  activeCorrectionSchemas,
  auditActionSchemas,
  auditTypeByAction,
  auditTypes,
  commandSchemas,
  contractSchemas,
  recordSchemas,
} from './generated';

export type TableName = keyof typeof recordSchemas;
export type TableRecord<Name extends TableName> = z.infer<(typeof recordSchemas)[Name]>;
export type CommandName = keyof typeof commandSchemas;
export type Command<Name extends CommandName> = z.infer<(typeof commandSchemas)[Name]>;
export type AuditAction = keyof typeof auditActionSchemas;
export type AuditPayload<Action extends AuditAction> = z.infer<(typeof auditActionSchemas)[Action]>;
export type CommandEnvelope = z.infer<typeof contractSchemas.CommandEnvelopeV2>;
export type AuditEvent = z.infer<typeof contractSchemas.AuditEventV1>;
export type Uuid = z.infer<typeof contractSchemas.U>;
