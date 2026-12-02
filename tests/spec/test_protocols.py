"""Durable protocol cut-point assertions, separate from runtime PWA tests."""

from dataclasses import replace
import unittest

import contracts
from audit import STAGES, receipt_errors
from processes import MIGRATION_CHECKS, comparison_errors
from protocols import TRANSITION_KINDS, TransitionCut, next_app_step, next_migration_step, next_transition_step
from schemas import DEFS, validator
from test_funding import ident
from test_structure import audit_event, synthesize


class ProtocolTests(unittest.TestCase):
    def test_root_local_each_transition_is_fail_closed_and_final_is_not_main_replay(self):
        for kind in sorted(TRANSITION_KINDS):
            initial = TransitionCut(kind, "STABLE", None, None, False, None, False, False)
            local = replace(initial, local_binding="accepted")
            prepared = replace(local, root_phase="PREPARED", root_binding="accepted")
            main = replace(prepared, root_phase="MAIN_COMMITTED", main_receipt=True)
            after_local = replace(main, local_binding=None, local_matches_target=True, last_completed="accepted")
            completed = replace(after_local, root_phase="STABLE", root_binding=None, final_receipt=True)
            with self.subTest(kind=kind):
                path = (initial, local, prepared, main, after_local, completed)
                self.assertEqual(list(map(next_transition_step, path)),
                    ["LOCAL_PREPARE", "ROOT_PREPARE", "COMMIT_MAIN", "COMMIT_LOCAL", "FINALIZE_ROOT", "READ_FINAL"])
                self.assertEqual(next_transition_step(replace(main, local_binding="other")), "BLOCKED")
                self.assertEqual(next_transition_step(replace(after_local, last_completed="other")), "BLOCKED")
                self.assertEqual(next_transition_step(replace(completed, local_matches_target=False)), "BLOCKED")
        bootstrap = TransitionCut("INITIALIZE", "ABSENT", None, "accepted", False, None, False, False)
        self.assertEqual(next_transition_step(bootstrap), "VALIDATE_BOOTSTRAP")
        self.assertEqual(next_transition_step(replace(bootstrap, main_receipt=True)), "BLOCKED")

    def test_migration_m2_success_never_runs_adapter_again_or_downgrades(self):
        self.assertEqual(next_migration_step("STARTED", 1, 1, 2, proof=False), "VALIDATE_M2")
        self.assertEqual(next_migration_step("COMMITTED", 2, 1, 2, proof=True), "FINALIZE_M3")
        self.assertEqual(next_migration_step("COMMITTED", 2, 1, 2, proof=True, terminal_receipt=True), "READ_FINAL")
        self.assertEqual(next_migration_step("COMMITTED", 1, 1, 2, proof=True), "BLOCKED")
        self.assertEqual(next_migration_step("COMMITTED", 2, 1, 2, proof=False), "BLOCKED")
        self.assertEqual(next_migration_step("STARTED", 2, 1, 2, proof=False), "BLOCKED")
        self.assertEqual(next_migration_step("STARTED", 2, 2, 1, proof=True), "BLOCKED")

    def test_migration_terminal_failure_requires_actual_abort_and_own_receipt(self):
        self.assertEqual(next_migration_step("STARTED", 1, 1, 2, proof=False, abort_proven=True), "RECORD_FAILURE")
        self.assertEqual(next_migration_step("FAILED", 1, 1, 2, proof=False, terminal_receipt=True), "BLOCKED")
        self.assertEqual(next_migration_step("FAILED", 1, 1, 2, proof=False, terminal_receipt=True, abort_proven=True), "READ_FAILURE")
        event = audit_event("MIGRATION_FAILED")
        receipt = synthesize(DEFS["StandardReceipt"])
        error = synthesize(DEFS["DomainErrorV1"]["oneOf"][0])
        error["retryable"] = False
        receipt.update(phase="NON_PHYSICAL", intentId=None, outcome={"kind": "PROCESS_FAILED", "error": error})
        event.update(receipt=receipt, requestScope=f"G:{event['installationId']}:{event['dataGenerationId']}",
                     requestKey=receipt["commandKey"])
        event["payload"]["error"] = {"code": error["code"], "correlationId": error["correlationId"]}
        self.assertEqual(list(receipt_errors(event, {})), [])
        receipt.update(outcome={"kind": "COMMITTED", "error": None})
        self.assertIn("required_process_failure", list(receipt_errors(event, {})))

    def test_update_or_rollback_failure_requires_exact_source_build_and_v6(self):
        checks = {"compatible": True, "offline_boot": True, "full_validation": True, "operator": True, "rollback_confirmed": True}
        self.assertEqual(next_app_step("before", "before", "target", **checks), "TERMINAL_PROCESS_FAILED")
        self.assertEqual(next_app_step("target", "before", "target", **checks), "FINALIZE_SUCCESS")
        self.assertEqual(next_app_step("other", "before", "target", **checks), "BLOCKED")
        for key in checks:
            with self.subTest(key=key):
                self.assertEqual(next_app_step("before", "before", "target", **{**checks, key: False}), "BLOCKED")

    def test_full_migration_comparison_detects_mismatched_individual_values(self):
        works = {"sourceCount": 2, "targetCount": 2, "comparedCount": 2, "mismatchCount": 0}
        report = {"checks": [{"checkId": key, "status": "PASS", **works, "firstMismatch": None} for key in MIGRATION_CHECKS],
                  "valid": True, "financialComparison": {"cashBeforeCents": 1000, "cashAfterCents": 1000}}
        for field in ("accountBalances", "sessionBalances", "playerResults", "colorCounts"):
            report["financialComparison"][field] = {**works, "complete": True}
        self.assertEqual(list(comparison_errors(report)), [])
        report["financialComparison"]["accountBalances"]["mismatchCount"] = 2
        self.assertIn("migration_false_valid", list(comparison_errors(report)))
        report["checks"][0]["comparedCount"] = 1
        self.assertIn("migration_false_pass", list(comparison_errors(report)))

    def test_transition_final_points_at_real_earlier_main_receipt(self):
        first = audit_event("RESTORE_COMPLETED")
        following = audit_event("RESTORE_COMPLETED")
        rcpt, final = [synthesize(branch) for branch in DEFS["TransitionReceipt"]["oneOf"]]
        identity, first_id, final_id = map(ident, range(500, 503))
        first.update(id=first_id, receipt=rcpt, requestKey=rcpt["commandKey"],
                     requestScope=f"G:{rcpt['requestInstallationId']}:{rcpt['requestGenerationId']}",
                     transitionIndexId=identity, transitionIndexStage="MAIN_COMMITTED")
        first["payload"].update(transitionId=identity, transitionStage="MAIN_COMMITTED")
        rcpt["transitionId"] = identity
        following.update(id=final_id, receipt=final, technicalRevision=1, transitionIndexId=identity, transitionIndexStage="FINAL")
        following["payload"].update(transitionId=identity, transitionStage="FINAL")
        final.update(mainEventId=first_id, transitionId=identity, technicalRevision=1)
        self.assertEqual(list(receipt_errors(first, {})), [])
        self.assertEqual(list(receipt_errors(following, {first_id: first})), [])
        self.assertIn("transition_main_link", list(receipt_errors(following, {})))
        following["payload"]["sourceBackupId"] = ident(555)
        self.assertIn("transition_context_changed", list(receipt_errors(following, {first_id: first})))

    def test_no_terminal_cash_reconciliation_receipt_for_record_stage(self):
        event = audit_event("CASH_RECONCILIATION_COMPLETED")
        event["payload"]["action"] = "CASH_MISMATCH_RESOLVED"
        event["payload"]["stage"] = "FINAL_RECONCILED"
        self.assertFalse(validator("auditEvents").is_valid(event))
