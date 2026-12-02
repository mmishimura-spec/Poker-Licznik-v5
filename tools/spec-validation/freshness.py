"""Freshness checks for DEC-554/62 using verified, ordered commit effects."""

from dataclasses import dataclass

INVALIDATORS = {
    "CASH": {"CASH_LEDGER", "CASH_PLAN", "CASH_OBSERVED", "CASH_MISMATCH", "RECOUNT_REQUIRED_CASH", "UNKNOWN", "GENERATION"},
    "CHIPS": {"CHIP_MOVEMENT", "CHIP_PLAN", "CHIP_OBSERVED", "CHIP_MISMATCH", "CHIP_CONFIGURATION", "RECOUNT_REQUIRED_CHIPS",
              "UNKNOWN", "GENERATION"},
}
NON_PHYSICAL = {"BACKUP", "AUDIT", "LEASE", "LOCK", "PRESENTATION"}
ALL_EFFECTS = set.union(*INVALIDATORS.values(), NON_PHYSICAL)


@dataclass(frozen=True)
class ControlProof:
    generation: str
    completion_revision: int
    completion_audited: bool
    last_observation: object
    status: str
    trigger: str


def control_is_current(kind, proof, *, generation, revision, current, expected_trigger, effects):
    """Only proven semantic effects may be passed; missing commits fail closed."""
    if (proof.generation != generation or not proof.completion_audited or not 0 <= proof.completion_revision <= revision
        or proof.status not in {"MATCHED", "RESOLVED"} or proof.trigger != expected_trigger
        or proof.last_observation is None or current is None or proof.last_observation != current):
        return False
    for sequence in range(proof.completion_revision + 1, revision + 1):
        committed = effects.get(sequence)
        if committed is None or committed - ALL_EFFECTS or committed & INVALIDATORS[kind]:
            return False
    return True
