"""Map ARCH-SIMPLIFY-04A claims to actually executed model cases."""

from collections import Counter
import hashlib

BASE = "13f95e58e76360a6988b232e4e4a0bed56066f41"
MAIN = "f450589e38cded0d6207e018f398998b6d8537fc"
PREFIX = "test_arch_simplify_04a.PolicyTests.test_"
REPORT = "docs/78-arch-simplify-04a.md"
ARTIFACT = "docs/traceability/arch-simplify-04a-results.json"
BASELINE_TEST_IDS_SHA256 = "8c43e16cfa195095b81aab30992c74c8a869a263289dcef1ddd1c64b434a4182"
BACKUP = "docs/30-home-backup-and-restore.md"
ATOMIC = "docs/62-final-03-atomic-write-and-recovery-contracts.md"
FILES = "docs/63-final-03-technical-process-contracts.md"

EVENTS = {
    "PREPARE_GAME": ("NONE", "NONE", "prepare"),
    "START_GAME": ("AUTO", "RECOMMENDED", "start"),
    "REBUY": ("AUTO", "NONE", "rebuy"),
    "WITHDRAWAL": ("AUTO", "NONE", "withdrawal"),
    "RESERVE_CHANGE": ("AUTO", "NONE", "reserve"),
    "CHIP_EXCHANGE": ("AUTO", "NONE", "exchange"),
    "SETTLE_GAME": ("AUTO", "REQUIRED", "settlement"),
    "CANCEL_GAME": ("NONE", "NONE", "cancel"),
    "CANCEL_GAME_WITH_REFUND": ("AUTO", "NONE", "refund"),
    "FINANCIAL_CORRECTION": ("AUTO", "RECOMMENDED", "correction"),
    "BEFORE_MIGRATION": ("REQUIRED", "REQUIRED", "before_migration"),
    "BEFORE_TRANSFER": ("REQUIRED", "REQUIRED", "before_transfer"),
}
FAULTS = {
    "before_financial_commit": ("rolls_back_financial_transaction_before_commit",),
    "after_financial_commit": ("after_commit_restarts_before_backup",),
    "generating": ("fault_during_generation",),
    "writing": ("fault_during_partial_write",),
    "readback": ("fault_during_readback",),
    "after_write_before_result": ("fault_after_write_before_record", "process_exit_after_write_preserves_previous_copy_and_has_no_result"),
    "after_process_restart": ("new_process_after_commit_and_failed_readback",),
}
REQUIREMENTS = {
    "stable_active_game_and_deferred_backup": ([BACKUP, ATOMIC], ("stable_active_game_defers_until_controls_are_complete",
                                                                 "complete_rebuy_and_exchange_images_supply_committed_effects")),
    "refusal_pending_unknown": ([BACKUP, ATOMIC], ("refuses_pending_intent_and_unknown",)),
    "refusal_discrepancy_incomplete_process": ([BACKUP, FILES], ("refuses_open_discrepancy_and_incomplete_technical_process",)),
    "single_copy_for_one_commit_and_no_receipt_replay": ([BACKUP, ATOMIC], ("one_local_artifact_for_multiple_effects_in_one_commit",
                                                                          "after_commit_restarts_before_backup")),
    "required_obligation_after_settlement": ([BACKUP, FILES], ("settlement_external_obligation_survives_failure_restart_and_export",)),
    "recommended_is_not_required": ([BACKUP], ("start_and_financial_correction_recommend_without_mandating_export",)),
    "stale_exported_absent_or_wrong_scope_copy": ([BACKUP, FILES], ("before_migration", "before_transfer",
                                                                   "missing_file_cannot_satisfy_gate_even_with_verified_record",
                                                                   "readback_race_rejects_stale_candidate_for_current_cut")),
    "no_time_prompt_or_manual_local_confirmation": ([BACKUP, "docs/40-p1-settings-errors-commands.md"],
                                                     ("no_backup_by_time_or_extra_setting_and_no_local_confirmation",
                                                      "prepare", "cancel", "rebuy")),
    "reserve_and_refund_discrimination": ([BACKUP, "docs/15-financial-scenarios.md"], ("cancel", "refund", "reserve",
                                                                                     "refund_requires_cash_out_linked_to_the_refund_closure")),
    "metadata_only_correction": ([BACKUP, ATOMIC], ("metadata_correction_does_not_schedule_financial_backup",)),
}
BLOCKER = {
    "id": "A04A-NEXT-GAME", "status": "BLOCKED",
    "decision": "DEC-560", "source": [BACKUP, "docs/19-operational-recovery-and-reconciliation.md", ATOMIC],
    "missingDecision": "Contract keeps the overdue settlement export obligation but does not state whether it gates the next game.",
    "effect": "No new start gate in the model. Existing cash and chip safety controls are retained.",
    "test": PREFIX + "unsettled_recovery_or_missing_copy_remains_distinct_from_start_policy",
}


def arch04a_evidence(executed):
    observed = {row["test"]: row["status"] for row in executed}
    old_ids = sorted(name for name in observed if not name.startswith(PREFIX))
    digest = hashlib.sha256('\n'.join(old_ids).encode()).hexdigest()
    new_rows = {name: result for name, result in observed.items() if name.startswith(PREFIX)}

    def executed_proof(names, sources):
        tests = [{"id": PREFIX + name, "result": observed.get(PREFIX + name, "NOT_EVALUATED")} for name in names]
        return {
            "decision": "DEC-560", "contracts": sources, "tests": tests,
            "modelResult": "PASS" if all(row["result"] == "PASS" for row in tests) else "PARTIAL",
        }

    events = {
        event: {"local": local, "external": external, **executed_proof((test,), [BACKUP, ATOMIC])}
        for event, (local, external, test) in EVENTS.items()
    }
    faults = {stage: executed_proof(names, [BACKUP, ATOMIC, FILES]) for stage, names in FAULTS.items()}
    new_totals = Counter(new_rows.values())
    suite_totals = Counter(observed.values())
    return {
        "formatVersion": 1, "scope": "ARCH-SIMPLIFY-04A", "baseCommit": BASE, "mainAtStart": MAIN, "report": REPORT,
        "regression": {
            "baselineCount": 652, "priorTestsInCurrentSuite": len(old_ids),
            "baselineOrderedIdsSHA256": BASELINE_TEST_IDS_SHA256, "retainedOrderedIdsSHA256": digest,
            "allBaselineIdsPreserved": len(old_ids) == 652 and digest == BASELINE_TEST_IDS_SHA256,
            "currentCount": len(observed), "newCount": len(new_rows),
            "suite": {key: suite_totals[key] for key in ("PASS", "FAIL", "NOT_EVALUATED")},
            "new": {key: new_totals[key] for key in ("PASS", "FAIL", "NOT_EVALUATED")},
        },
        "events": events, "eventsPassedInModel": sum(row["modelResult"] == "PASS" for row in events.values()),
        "faults": faults, "faultStagesPassedInModel": sum(row["modelResult"] == "PASS" for row in faults.values()),
        "requirements": {name: executed_proof(cases, sources) for name, (sources, cases) in REQUIREMENTS.items()},
        "blockers": [{**BLOCKER, "modelResult": observed.get(BLOCKER["test"], "NOT_EVALUATED")}],
        "scopeLimits": {
            "settlementObligationAsNextGameGate": "BLOCKED",
            "productionSchedulerAndUI": "PARTIAL",
            "completeFileCapacityIntegrityRotationAndDiagnostics": "DEFERRED_04B",
            "fullRestoreAndTransfer": "DEFERRED_04C",
        },
        "status": {"R1.4E": "PAUSED", "B06": "OPEN", "FINAL-05": "OPEN", "G1": "BLOCKED"},
    }
