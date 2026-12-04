"""Machine-readable DEC-554 deltas to the 56-command write matrix."""

ROOT_CAS = ("dataGenerationId", "authorityEpoch", "writerFencingToken",
            "businessRevision", "recoveryRevision", "technicalRevision")
READ_SET = (
    "metadata", "games", "gameParticipants", "gameDrafts", "operationIntents", "cashReconciliations",
    "chipInventories", "accounts", "ledgerTransactions", "ledgerEntries", "chipMovements", "auditEvents",
)
DOMAIN_WRITES = ("ledgerTransactions", "ledgerEntries", "chipMovements", "cashReconciliations", "chipInventories")


def paths(action, states, state_writes, record_phase):
    roots = ("metadata", "auditEvents")
    return {
        "states": states,
        "readSet": READ_SET,
        "cas": ROOT_CAS + ("draftId", "draftRevision"),
        "local": "ROOT/LOCAL concordant, current exclusive authority; ordinary write leaves LOCAL unchanged",
        "branches": {
            "no_effect": {
                "predicate": "No effective funding or physical effect",
                "writeSet": roots + state_writes,
                "deltaBRT": (1, 1, 1),
                "closureOwner": "audit", "receipt": action, "phase": record_phase,
            },
            "record_final": {
                "predicate": "All closing sources are resolved and a legal nonphysical pattern applies",
                "writeSet": roots + state_writes,
                "effectDependentWrites": DOMAIN_WRITES,
                "deltaBRT": (1, 1, 1),
                "closureOwner": "audit", "receipt": action, "phase": record_phase,
            },
            "physical_prepared": {
                "predicate": "Known plan, current controls and revalidated reserve",
                "writeSet": roots + ("operationIntents",),
                "deltaBRT": (0, 1, 1),
                "receipt": "INTENT_PREPARED", "phase": "PREPARED",
            },
            "physical_confirmed": {
                "predicate": "Full matching physical observation",
                "writeSet": roots + ("operationIntents",),
                "deltaBRT": (0, 1, 1),
                "receipt": "INTENT_PHYSICAL_CONFIRMED", "phase": "PHYSICAL_CONFIRMED",
            },
            "physical_final": {
                "predicate": "Known legally reconciled facts, current controls, CAS and preflight",
                "additionalCas": ("intentId", "intentRevision"),
                "writeSet": roots + state_writes + ("operationIntents",),
                "effectDependentWrites": DOMAIN_WRITES,
                "deltaBRT": (1, 1, 1),
                "closureOwner": "terminal_intent", "companionAudit": action,
                "receipt": ("INTENT_COMMITTED", "INTENT_RESOLVED_PARTIAL"), "phase": "FINAL",
            },
            "recovery_required": {
                "predicate": "Partially known, unknown or conflicting observation",
                "writeSet": roots + ("operationIntents",),
                "deltaBRT": {"new_lock": (1, 1, 1), "already_locked": (0, 1, 1)},
                "receipt": ("INTENT_RECOVERY_REQUIRED", "RECOVERY_OBSERVATION_RECORDED"), "phase": "PREPARED",
            },
        },
        "abort": "No write or receipt; external effects are not rolled back; durable intent survives",
        "retry": "Current authority first, immutable receipt before stale revision CAS, no physical replay",
        "restore": "Preserve both historical proofs and only reactivate existing recovery under current generation",
    }


CLOSURE_PATHS = {
    "SESSION_PLAYER_REMOVE": paths("SESSION_PLAYER_REMOVED", ("PREPARATION",), ("gameParticipants", "gameDrafts"), "NON_PHYSICAL"),
    "GAME_CANCELLATION": paths(
        "SESSION_CANCELLED", ("PREPARATION", "IN_PROGRESS", "COUNTING"),
        ("games", "gameParticipants", "gameDrafts", "accounts"), "FINAL",
    ),
}
