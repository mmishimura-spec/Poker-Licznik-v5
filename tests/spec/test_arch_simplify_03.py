"""Executable consolidation probes. ARCH-SIMPLIFY-04 supplies lifecycle acceptance."""

from copy import deepcopy
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import contracts
from atomicity import Experiment
from backup import model_backup_errors, model_restore_funding_errors, read_snapshot
from backup_policy import POLICY
from capacity import compact, none_envelope
from domain import INDEXES, check_database, same_index
from effect_proofs import cash_control_booking_errors
from schemas import DEFS, RECORDS, validator
from test_funding import ident
from test_r14_history import restore_images
from test_r14c_lifecycle import b05_images
from test_r14d_durable_contracts import documented_exchange, transfer_images
from test_structure import synthesize


class ArchitectureTests(unittest.TestCase):
    def test_dec559_only_none_and_no_legacy_adapter(self):
        _, envelope, *_ = restore_images()
        self.assertEqual(list(model_backup_errors(compact(envelope).encode(), {1}, "TEST")), [])
        for patch in ({"protection": "PASSWORD"}, {"backupVersion": 2}, {"compression": "GZIP"}):
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, "VALIDATION_FAILED"):
                read_snapshot(compact({**envelope, **patch}).encode())
        self.assertTrue({"Salt", "IV", "Ciphertext"}.isdisjoint(DEFS))

    def test_dec560_all_twelve_event_policies_and_no_reminder_setting(self):
        expected = (
            ("PREPARE_GAME", "NONE", "NONE"), ("START_GAME", "AUTO", "RECOMMENDED"),
            ("REBUY", "AUTO", "NONE"), ("WITHDRAWAL", "AUTO", "NONE"),
            ("RESERVE_CHANGE", "AUTO", "NONE"), ("CHIP_EXCHANGE", "AUTO", "NONE"),
            ("SETTLE_GAME", "AUTO", "REQUIRED"), ("CANCEL_GAME", "NONE", "NONE"),
            ("CANCEL_GAME_WITH_REFUND", "AUTO", "NONE"), ("FINANCIAL_CORRECTION", "AUTO", "RECOMMENDED"),
            ("BEFORE_MIGRATION", "REQUIRED", "REQUIRED"), ("BEFORE_TRANSFER", "REQUIRED", "REQUIRED"),
        )
        self.assertEqual(tuple((name, *policy) for name, policy in POLICY.items()), expected)
        self.assertFalse(validator("settings").is_valid({"key": "backup.reminders", "value": True}))

    def test_dec560_local_recovery_survives_but_never_enters_operational_backup(self):
        current, _, local, _ = b05_images()
        self.assertEqual(list(check_database(current, local=local)), [])
        _, envelope, target, target_local, transition = restore_images(current, local)
        raw = compact(envelope).encode()
        findings = list(model_backup_errors(raw, {1}, "TEST"))
        self.assertIn(("V6", "unstable_backup_intent"), findings)
        self.assertEqual(list(model_restore_funding_errors(raw, target, target_local, transition, {1}, "TEST")), findings)
        self.assertTrue(current["metadata"][0]["safetyGates"]["chipInventoryRequired"])
        self.assertEqual(current["operationIntents"][0]["status"], "RECOVERY_REQUIRED")
        self.assertNotIn("Command_RECOVERY_AUTHORIZE", DEFS)
        stable = documented_exchange()
        source, envelope, *_ = restore_images(stable[1], stable[2])
        self.assertEqual(source["data"]["games"][0]["status"], "IN_PROGRESS")
        self.assertEqual(list(model_backup_errors(compact(envelope).encode(), {1}, "TEST")), [])

    def test_dec560_failed_backup_cannot_reverse_a_committed_financial_effect(self):
        with TemporaryDirectory() as temp:
            model = Experiment(Path(temp) / "finance.sqlite")
            try:
                intent = ident(938)
                model.prepare(model.context(), intent)
                model.physical_action(intent, "FULL")
                model.observe(model.context(), intent, "FULL")
                model.finish(model.context(), intent)
                committed = model.projection()
                with self.assertRaisesRegex(ValueError, "VALIDATION_FAILED"):
                    read_snapshot(b'{"protection":"PASSWORD"}')
                self.assertEqual(model.projection(), committed)
                self.assertEqual(model.finish(model.context(), intent), ("REPLAY", "FINAL"))
                self.assertEqual(model.projection(), committed)
            finally:
                model.db.close()

    def test_dec561_standard_and_transfer_share_the_same_fail_closed_import(self):
        source, envelope, target, local, identity = restore_images()
        self.assertEqual(list(model_restore_funding_errors(compact(envelope).encode(), target, local, identity, {1}, "TEST")), [])
        source["backupType"] = "TRANSFER"
        mixed = compact(none_envelope(compact(source))).encode()
        self.assertIn(("V6", "unstable_backup_authority"),
                      list(model_restore_funding_errors(mixed, target, local, identity, {1}, "TEST")))
        target["metadata"][0]["transition"]["binding"]["protectedBranch"] = None
        self.assertIn(("V5", "B06", "restore_protected_branch_binding"),
                      list(model_restore_funding_errors(compact(envelope).encode(), target, local, identity, {1}, "TEST")))
        frozen, target, local, identity = transfer_images()
        self.assertEqual(list(model_restore_funding_errors(compact(frozen).encode(), target, local, identity, {1}, "TEST")), [])
        self.assertEqual(target["metadata"][0]["authorityStatus"], "RECOVERY_PENDING")

    def test_dec562_rejects_reconstruction_shapes_and_new_funding_from_cash_control(self):
        required = {"FundingProof", "FundingBinding", "FundingFactSource"}
        self.assertTrue(required.isdisjoint(DEFS))
        batch = synthesize(DEFS["CashControlEvidenceBatch"])
        for field in ("fundingEvents", "fundingProofs", "fundingBindings", "fundingFactSources", "fundingSessionId"):
            self.assertFalse(validator("CashControlEvidenceBatch").is_valid({**batch, field: []}))
        self.assertFalse(validator("FundingCorrectionProposal").is_valid({"action": "RECONSTRUCT", "values": {}}))

        current, _, _, _ = b05_images()
        txn = current["ledgerTransactions"][-1]
        txn["type"] = "REBUY"
        batch.update(kind="RECORD_CORRECTION", transactionIds=[txn["id"]], operationIntentId=None)
        control = synthesize(RECORDS["cashReconciliations"])
        control["resolutionEvidence"] = [batch]
        current["cashReconciliations"] = [control]
        index = {name: same_index(rows, INDEXES[name][0]) for name, rows in current.items()}
        baseline = deepcopy(current)
        self.assertIn(("V4", "B03", "new_funding_requires_prior_intent", batch["batchId"]),
                      list(cash_control_booking_errors(current, index)))
        self.assertEqual(current, baseline)

    def test_dec563_emergency_requires_real_confirmation_and_keeps_finances_locked(self):
        source, envelope, target, local, identity = restore_images()
        before, after = source["data"]["metadata"][0], target["metadata"][0]
        transfer_id = ident(937)
        binding = after["transition"]["binding"]
        recovery = {"reason": "EMERGENCY", "transferId": transfer_id, "backupId": source["backupId"],
                    "checksum": envelope["checksum"], "newGenerationId": after["dataGenerationId"]}
        after.update(recoveryAuthorityBinding=recovery, transferId=transfer_id)
        binding["kind"] = "EMERGENCY"
        binding["to"].update(recoveryAuthorityBinding=recovery, transferId=transfer_id)
        audit = target["auditEvents"][-1]
        emergency = {
            "action": "EMERGENCY_TAKEOVER", "transitionId": identity, "transitionStage": "MAIN_COMMITTED",
            "transferId": transfer_id, "sourceBackupId": source["backupId"], "checksum": envelope["checksum"],
            "newGenerationId": after["dataGenerationId"], "targetEpoch": after["authorityEpoch"],
            "sourceUnavailableConfirmed": True, "noOtherActiveTargetConfirmed": True, "reason": "Utracone źródło",
        }
        audit["eventType"], audit["payload"] = "DEVICE_TRANSFER_CHANGED", emergency
        target["deviceTransfers"] = [{
            **synthesize(RECORDS["deviceTransfers"]), "id": transfer_id, "databaseId": before["databaseId"],
            "sourceInstallationId": before["installationId"], "targetInstallationId": after["installationId"],
            "sourceEpoch": before["authorityEpoch"], "targetEpoch": after["authorityEpoch"],
            "backupId": source["backupId"], "checksum": envelope["checksum"], "transferType": "EMERGENCY",
            "status": "RECOVERY_PENDING", "sourceBusinessRevision": source["businessRevision"],
            "sourceRecoveryRevision": source["recoveryRevision"], "sourceDataGenerationId": before["dataGenerationId"],
            "sourceRetiredAt": None, "cashReconciliationId": None, "chipInventoryId": None,
        }]
        raw = compact(envelope).encode()
        self.assertEqual(list(model_restore_funding_errors(raw, target, local, identity, {1}, "TEST")), [])
        self.assertTrue(after["safetyGates"]["cashCheckRequired"])
        self.assertTrue(after["safetyGates"]["chipInventoryRequired"])
        self.assertEqual(source["data"]["ledgerEntries"], target["ledgerEntries"])
        emergency["noOtherActiveTargetConfirmed"] = False
        self.assertTrue(list(model_restore_funding_errors(raw, target, local, identity, {1}, "TEST")))

    def test_dec564_diagnostic_is_typed_but_restore_rejects_it(self):
        diagnostic = synthesize(DEFS["DiagnosticExportV1"])
        self.assertTrue(validator("DiagnosticExportV1").is_valid(diagnostic))
        self.assertFalse(validator("DiagnosticExportV1").is_valid({**diagnostic, "payload": "raw"}))
        _, _, target, local, identity = restore_images()
        with self.assertRaisesRegex(ValueError, "VALIDATION_FAILED"):
            list(model_restore_funding_errors(compact(diagnostic).encode(), target, local, identity, {1}, "TEST"))
