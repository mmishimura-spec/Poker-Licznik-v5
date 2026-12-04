import type { TableRecord, Uuid } from '../contracts';

type Intent = TableRecord<'operationIntents'>;

// A selected fact belongs to the original intent or to a specifically identified recovery step.
export function selectedObservation(intent: Intent, id: Uuid) {
  const match = intent.resolutionEvidence?.selectedObservations.filter((row) => row.observationId === id);
  if (match?.length !== 1 || match[0]!.scope.intentId !== intent.id) return;
  const { scope } = match[0]!;
  const step = scope.kind === 'STEP' ? intent.recoverySteps.find((row) => row.stepId === scope.stepId) : undefined;
  if (scope.kind === 'STEP' && !step) return;
  const entries = (step?.observations ?? intent.observations).filter((row) => row.observationId === id);
  const observation = entries.length === 1 ? entries[0] : undefined;
  if (!observation?.confirmedByOperator || observation.effect === 'UNKNOWN' || observation.effect === 'NONE' ||
    observation.dataGenerationId !== intent.dataGenerationId) return;
  return { observation, plan: step?.plannedEffect ?? intent.plan };
}
