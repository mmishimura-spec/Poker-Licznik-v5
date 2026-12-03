"""Executed coverage and write boundaries for DEC-556–558."""

PREFIX = "test_r14d_durable_contracts.DurableContractTests.test_"
MAIN = "f450589e38cded0d6207e018f398998b6d8537fc"
BASELINE = "ba93136bc9460ed696a2814077060d2fee99b803"

CASES = {
    "DEC-556": (
        "dec556_revalidation_rejects_evidence_removed_from_checksummed_backup",
        "dec556_transfer_checks_frozen_source_and_installs_only_pending_authority",
        "dec556_restore_preserves_a_valid_but_differently_renamed_boundary",
        "dec556_transfer_and_standard_restore_are_disjoint",
        "dec556_observation_and_terminal_effects_are_atomic_in_fault_probe",
        "dec556_preflight_counts_boundary_fields_in_snapshot_and_envelopes",
    ),
    "DEC-557": (
        "dec557_strict_reference_and_locator_shape",
        "dec557_valid_shape_and_existing_reference_cannot_authorize_funding",
        "dec557_requires_full_scope_real_reference_and_unique_source_across_generations",
    ),
    "DEC-558": (
        "dec558_observation_and_resolution_contracts_are_strict",
        "dec558_retained_boundaries_admit_two_exchanges_through_cold_restore",
        "dec558_rejects_retroactive_groups_even_if_postings_balance",
        "dec558_refuses_missing_duplicate_unowned_and_crossed_membership",
        "dec558_reverification_must_preserve_physical_groups_as_well_as_totals",
        "dec558_cancelled_exchange_still_requires_a_group_for_compensated_facts",
    ),
}

WRITE_DELTAS = {
    "CASH_CONTROL_RESOLVE/RECORD_COMMITTED": {
        "read": ["ROOT", "cashReconciliations", "operationIntents", "fundingSources", "ledger", "chipMovements"],
        "atomic": ["cashReconciliations.resolutionEvidence", "ledgerTransactions", "ledgerEntries", "chipMovements",
                   "metadata", "auditEvents/receipt"],
        "condition": "BLOCKED_FOR_RECONSTRUCTION_UNTIL_TRUST_APPROVED",
    },
    "INTENT_CONFIRM/RECOVERY_OBSERVE/RECOVERY_STEP_CONFIRM": {
        "read": ["ROOT", "operationIntents", "applicablePhysicalPlan"],
        "atomic": ["operationIntents.observations_or_recoveryStep.observations", "metadata", "auditEvents/receipt"],
    },
    "INTENT_COMMIT/INTENT_CANCEL/RECOVERY_RESOLVE": {
        "read": ["ROOT", "operationIntents/retained selected observations", "ledger", "chipMovements"],
        "atomic": ["operationIntents.resolutionEvidence", "applicable ledgerTransactions/ledgerEntries",
                   "applicable chipMovements", "metadata", "auditEvents/receipt"],
    },
    "RESTORE/STANDARD_OR_TRANSFER": {
        "read": ["checked full HomeSnapshotV1", "protected target", "ROOT/LOCAL binding"],
        "atomic": ["all 19 snapshot tables at MAIN_COMMITTED", "ROOT/RESTORE_COMPLETED receipt"],
        "followup": "Separate LOCAL and FINAL stages, mandatory cash and chip checks before activation",
    },
}


def r14d_evidence(observed):
    tests = {
        decision: [{"test": PREFIX + case, "status": observed[PREFIX + case]} for case in names]
        for decision, names in CASES.items()
    }
    return {
        "scope": "FINAL-05-R1.4D",
        "mainApproval": MAIN,
        "baselineCommit": BASELINE,
        "baselineCases": 659,
        "report": "docs/75-final-05-r14d-durable-contracts.md",
        "tests": tests,
        "execution": "PASS" if all(row["status"] == "PASS" for group in tests.values() for row in group) else "NOT_EVALUATED",
        "findings": {
            "B03": "TRUST_POLICY_REQUIRES_OWNER_APPROVAL",
            "B04": "EXISTING_UNIQUE_ALLOCATIONS_ONLY",
            "B05": "RETAINED_POSTED_GROUPS_VALIDATED_IN_MODEL",
            "B06": "OPEN",
        },
        "coverage": {key: "PARTIAL" for key in ("V2", "V3", "V4", "V5", "V6", "DBI-12", "DBI-24")},
        "gaps": {key: "OPEN" for key in ("GAP-001", "GAP-002", "GAP-003", "GAP-011")},
        "writeContractDeltas": WRITE_DELTAS,
    }
