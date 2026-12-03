"""DEC-560 transaction and restart probes. SQLite and files are test-only."""

from copy import deepcopy
from dataclasses import replace
import os
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import contracts
from atomicity import Experiment, InjectedFailure, Rejected, connect
from backup import model_backup_errors
from backup_policy import (BACKUP_BINDING_FIELDS, POLICY, backup_is_current, committed_effects,
                           missing_required_copies, stability_errors)
from capacity import compact, none_envelope
from domain import review_candidate
from finance import entries_by_transaction
from schemas import DEFS, ROOT, validator
from test_funding import ident
from test_r14_history import restore_images
from test_r14c_lifecycle import b04_images, b05_images
from test_r14d_durable_contracts import documented_exchange
from test_structure import synthesize


CASH, POOL, RESERVE = "CASH", "GAME_POOL", "PLAYER_RESERVE"
TX, MOVE = ident(950), ident(951)

# Expected policy is independent of the model projection. The postings follow
# the signed examples in doc 15, with cents and exact doubles per transaction.
CASES = {
    "prepare": ("PREPARE_GAME", "SESSION_CREATED", (), "NONE", "NONE"),
    "start": ("START_GAME", "SESSION_STARTED", (), "AUTO", "RECOMMENDED"),
    "rebuy": ("REBUY", "REBUY_COMMITTED", ((CASH, 2000), (POOL, -2000)), "AUTO", "NONE"),
    "withdrawal": ("WITHDRAWAL", "CASH_WITHDRAWAL_COMMITTED", ((RESERVE, 3000), (CASH, -3000)), "AUTO", "NONE"),
    "reserve": ("RESERVE_CHANGE", "RESERVE_TRANSFER_COMMITTED", ((POOL, 500), (RESERVE, -500)), "AUTO", "NONE"),
    "exchange": ("CHIP_EXCHANGE", "CHIP_EXCHANGE_COMMITTED", (), "AUTO", "NONE"),
    "settlement": ("SETTLE_GAME", "SESSION_SETTLED", ((POOL, 10000), (RESERVE, -10000)), "AUTO", "REQUIRED"),
    "cancel": ("CANCEL_GAME", "SESSION_CANCELLED", ((POOL, 3000), (RESERVE, -3000)), "NONE", "NONE"),
    "refund": ("CANCEL_GAME_WITH_REFUND", "SESSION_CANCELLED",
               ((POOL, 3000), (RESERVE, -1000), (CASH, -2000)), "AUTO", "NONE"),
    "correction": ("FINANCIAL_CORRECTION", "CORRECTION_COMMITTED",
                   ((RESERVE + ":A", 500), (RESERVE + ":B", -500)), "AUTO", "RECOMMENDED"),
}


def payload_for(action, lines, *, refund=False, transaction_id=TX):
    payload = synthesize(DEFS["Audit_" + action])
    if "ledger" in payload:
        payload["ledger"]["transactionIds"] = [transaction_id] if lines else []
    if action == "SESSION_CANCELLED":
        payload["transactionIds"] = [transaction_id]
        payload["fundingClosures"] = [
            {"fundingId": ident(953), "action": "REFUND" if refund else "KEEP", "refundedCashCents": 2000 if refund else 0,
             "transactionIds": [TX], "movementIds": []},
        ]
    if action == "CORRECTION_COMMITTED":
        payload["mode"] = "RECORD_CORRECTION" if lines else "METADATA_ONLY"
    if action == "CHIP_EXCHANGE_COMMITTED":
        payload["chips"]["movementIds"] = [MOVE]
    return payload


class BackupExperiment(Experiment):
    """Reuse the SQLite transaction oracle. No new logical records or commands.

    The receipt outbox here is an experiment transport for the validated audit
    projections; it is not a proposed change to the application's receipt.
    """

    def __init__(self, directory):
        self.directory = Path(directory)
        path = self.directory / "probe.sqlite"
        if path.exists():
            self.db = connect(path)
        else:
            super().__init__(path)

    def cut(self):
        context = self.context()
        return dict(zip(BACKUP_BINDING_FIELDS, (
            "database", "TEST", "installation", context.generation, 1, context.business, context.recovery,
        ), strict=True))

    def apply_effect(self, name, *, fault=None, context=None, companion=None):
        names = [name] if companion is None else [name, companion]
        payloads, transactions = [], {}
        for offset, label in enumerate(names):
            _, action, lines, _, _ = CASES[label]
            transaction = ident(950 + offset)
            payloads.append(payload_for(action, lines, refund=label == "refund", transaction_id=transaction))
            transactions[transaction] = lines
        key = "event:" + "+".join(names)
        before = context or self.context()
        digest = compact(payloads)

        def change(now):
            for payload in payloads:
                if not validator("Audit_" + payload["action"]).is_valid(payload):
                    raise Rejected("schema")
            for transaction, lines in transactions.items():
                if sum(cents for _, cents in lines) != 0:
                    raise Rejected("unbalanced journal")
                self.db.executemany("INSERT INTO ledger VALUES (?,?)", [
                    (f"{key}/{transaction}/{n}/{account}", cents) for n, (account, cents) in enumerate(lines)
                ])
            if "exchange" in names:
                self.db.executemany("INSERT INTO movement VALUES (?,?)",
                                    [(key + "/in", -2), (key + "/out", 1)])
            return compact({"payloads": payloads, "revision": now.recovery + 1})

        return self.request(before, key, digest, payloads[0]["action"], change, "B", fault)

    def technical(self, key, action, outcome, *, context=None):
        value = compact(outcome)
        return self.request(context or self.context(), key, value, action, lambda _: value, "T")

    def financial_rows(self):
        return {
            table: [list(row) for row in self.db.execute(f"SELECT * FROM {table} ORDER BY 1")]
            for table in ("ledger", "movement")
        }

    def effects(self):
        values = []
        generation = self.context().generation
        for request, outcome in self.db.execute(
            "SELECT request, outcome FROM receipt WHERE generation=? AND request LIKE 'event:%' ORDER BY request", (generation,)
        ):
            committed = json.loads(outcome)
            batches = {}
            for identity, cents in self.db.execute(
                "SELECT event, signed_cents FROM ledger WHERE event LIKE ? ORDER BY event", (request + "/%",)
            ):
                _, key, _, account = identity.split("/")
                batches.setdefault(key, []).append((account, cents))
            values.append((committed["revision"], committed_effects(committed["payloads"], batches)))
        return sorted(values, key=lambda row: row[0])

    def set_stability(self, snapshot, key):
        self.request(self.context(), "cut:" + key, compact(snapshot), "CASH_COUNT_RECORDED",
                     lambda _: compact(snapshot), "R")

    def current_snapshot(self):
        row = self.db.execute(
            """SELECT receipt.outcome FROM receipt JOIN audit
               ON audit.request=receipt.generation || ':' || receipt.request
               WHERE receipt.generation=? AND receipt.request LIKE 'cut:%' ORDER BY audit.technical DESC LIMIT 1""",
            (self.context().generation,),
        ).fetchone()
        return json.loads(row[0]) if row else restore_images()[0]

    def current_copy_records(self):
        outcomes = self.db.execute(
            "SELECT outcome FROM receipt WHERE generation=? AND request LIKE 'artifact:%'", (self.context().generation,)
        )
        return [json.loads(row[0]) for row in outcomes]

    def pending(self, kind, value):
        key = "local" if kind == "LOCAL" else "external"
        to_cover = {revision for revision, effects in self.effects()
                    if any(POLICY[effect][0 if key == "local" else 1] == value for effect in effects)}
        covered = {revision for record in self.current_copy_records()
                   if record["backupType"] == kind and record["status"] == "VERIFIED"
                   and self.artifact_readable(record) for revision in record["covered"]}
        return to_cover - covered

    def artifact_path(self, proof):
        return self.directory / (proof["artifact"] + ".none")

    def artifact_readable(self, proof):
        if proof["status"] != "VERIFIED":
            return False
        try:
            envelope = json.loads(self.artifact_path(proof).read_bytes())
            return proof["checksum"] == envelope["checksum"] == hashlib.sha256(envelope["payload"].encode()).hexdigest()
        except (OSError, ValueError, KeyError, TypeError):
            return False

    def create_copy(self, kind, *, readback=True, fault=None, after_write=None):
        snapshot = self.current_snapshot()
        problems = tuple(stability_errors(snapshot))
        if problems:
            return problems
        token = self.context()
        cut = self.cut()
        marker = f"{kind}-{cut['dataGenerationId']}-{cut['businessRevision']}-{cut['recoveryRevision']}"
        proof = {**cut, "backupType": kind, "artifact": marker, "covered": [], "status": "GENERATED"}
        artifact = self.artifact_path(proof)
        try:
            payload = compact({"cut": cut, **self.financial_rows()})
            self.fault("generation", fault)
            raw = compact(none_envelope(payload)).encode()
            if not artifact.exists():
                staging = artifact.with_suffix(".tmp")
                with staging.open("wb") as file:
                    midpoint = len(raw) // 2
                    file.write(raw[:midpoint])
                    self.fault("write", fault)
                    file.write(raw[midpoint:])
                staging.replace(artifact)
            self.fault("after_write", fault)
            if after_write:
                after_write()
            if not readback:
                if kind != "EXTERNAL":
                    raise Rejected("local automatic backup requires readback")
                proof["status"] = "EXPORTED"
            else:
                stored = artifact.read_bytes()
                self.fault("readback", fault)
                if stored != raw or json.loads(stored)["checksum"] != hashlib.sha256(
                    json.loads(stored)["payload"].encode()
                ).hexdigest():
                    raise Rejected("artifact readback")
                proof["status"] = "VERIFIED"
                proof["checksum"] = json.loads(stored)["checksum"]
                for revision, _ in self.effects():
                    if revision <= cut["recoveryRevision"]:
                        proof["covered"].append(revision)
            self.technical(f"artifact:{marker}:{proof['status']}", "BACKUP_" + proof["status"], proof,
                           context=token)
        except InjectedFailure:
            self.technical(f"backup-error:{marker}:{fault}", "BACKUP_FAILED", {"step": fault})
            raise
        return proof

    def run_local(self, fault=None):
        if self.pending("LOCAL", "AUTO"):
            return self.create_copy("LOCAL", fault=fault)
        return None

    def admit_protected(self, command, *, context=None):
        def change(now):
            if tuple(stability_errors(self.current_snapshot())):
                raise Rejected("unstable")
            records = [row for row in self.current_copy_records() if self.artifact_readable(row)]
            missing = missing_required_copies(command, records, self.cut())
            if missing:
                raise Rejected(",".join(sorted(missing)))
            return "ADMITTED"

        action = {"MIGRATION": "MIGRATION_STARTED", "TRANSFER_BEGIN": "TRANSFER_LOCKED"}[command]
        return self.request(context or self.context(), "protected:" + command, command, action, change, "R")


class PolicyTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.model = BackupExperiment(self.directory)
        self.addCleanup(lambda: self.model.close())

    def restart(self):
        self.model.close()
        self.model = BackupExperiment(self.directory)

    def verify_committed_effect(self, name):
        effect, _, lines, local, external = CASES[name]
        requested_at = self.model.context()
        baseline = self.model.projection()
        with self.assertRaisesRegex(Rejected, "authority"):
            self.model.apply_effect(name, context=replace(requested_at, epoch=requested_at.epoch + 1))
        self.assertEqual(self.model.projection(), baseline)
        self.assertIsNone(self.model.run_local())
        self.assertFalse(self.model.effects())

        self.assertEqual(self.model.apply_effect(name)[0], "WRITTEN")
        revision = self.model.context().recovery
        effects = {effect}
        if name in {"withdrawal", "settlement", "correction"}:
            effects.add("RESERVE_CHANGE")
        self.assertEqual(self.model.effects(), [(revision, effects)])
        self.assertEqual([amount for _, amount in self.model.financial_rows()["ledger"]], [amount for _, amount in lines])
        self.assertEqual(sum(amount for _, amount in self.model.financial_rows()["ledger"]), 0)
        if name == "exchange":
            self.assertEqual([quantity for _, quantity in self.model.financial_rows()["movement"]], [-2, 1])
        self.assertEqual(self.model.pending("LOCAL", "AUTO"), {revision} if local == "AUTO" else set())
        for value in ("RECOMMENDED", "REQUIRED"):
            self.assertEqual(self.model.pending("EXTERNAL", value), {revision} if external == value else set())

        backup = self.model.run_local()
        if local == "AUTO":
            self.assertEqual(backup["status"], "VERIFIED")
            self.assertEqual(backup["businessRevision"], self.model.context().business)
        else:
            self.assertIsNone(backup)
        stable = self.model.projection()
        files = sorted(self.directory.glob("*.none"))
        self.assertEqual(len(files), int(local == "AUTO"))
        self.assertTrue(all(path.name.startswith("LOCAL-") for path in files))
        self.assertEqual(self.model.apply_effect(name, context=requested_at)[0], "REPLAY")
        self.assertIsNone(self.model.run_local())
        self.assertEqual(self.model.projection(), stable)
        self.assertEqual(sorted(self.directory.glob("*.none")), files)

    def test_prepare(self):
        self.verify_committed_effect("prepare")

    def test_start(self):
        self.verify_committed_effect("start")

    def test_rebuy(self):
        self.verify_committed_effect("rebuy")

    def test_withdrawal(self):
        self.verify_committed_effect("withdrawal")

    def test_reserve(self):
        self.verify_committed_effect("reserve")

    def test_exchange(self):
        self.verify_committed_effect("exchange")

    def test_settlement(self):
        self.verify_committed_effect("settlement")

    def test_cancel(self):
        self.verify_committed_effect("cancel")

    def test_refund(self):
        self.verify_committed_effect("refund")

    def test_correction(self):
        self.verify_committed_effect("correction")

    def verify_precondition(self, command, first_kind):
        baseline = self.model.projection()
        with self.assertRaisesRegex(Rejected, "EXTERNAL,LOCAL"):
            self.model.admit_protected(command)
        self.assertEqual(self.model.projection(), baseline)
        self.assertIsNone(self.model.run_local())
        self.model.create_copy(first_kind)
        missing = "EXTERNAL" if first_kind == "LOCAL" else "LOCAL"
        with self.assertRaisesRegex(Rejected, missing):
            self.model.admit_protected(command)
        self.model.create_copy(missing)
        self.model.apply_effect("prepare")
        with self.assertRaisesRegex(Rejected, "EXTERNAL,LOCAL"):
            self.model.admit_protected(command)
        self.model.create_copy("LOCAL")
        self.model.create_copy("EXTERNAL", readback=False)
        with self.assertRaisesRegex(Rejected, "EXTERNAL"):
            self.model.admit_protected(command)
        self.model.create_copy("EXTERNAL")
        token = self.model.context()
        self.assertEqual(self.model.admit_protected(command, context=token), ("WRITTEN", "ADMITTED"))
        committed = self.model.projection()
        self.assertEqual(self.model.admit_protected(command, context=token), ("REPLAY", "ADMITTED"))
        self.assertEqual(self.model.projection(), committed)
        self.assertEqual(self.model.financial_rows(), {"ledger": [], "movement": []})

    def test_before_migration(self):
        self.verify_precondition("MIGRATION", "LOCAL")

    def test_before_transfer(self):
        self.verify_precondition("TRANSFER_BEGIN", "EXTERNAL")

    def test_stable_active_game_defers_until_controls_are_complete(self):
        _, complete, local = documented_exchange()
        snapshot = restore_images(complete, local)[0]
        self.assertEqual(snapshot["data"]["games"][0]["status"], "IN_PROGRESS")
        lost = deepcopy(snapshot)
        lost["data"]["metadata"][0]["safetyGates"]["cashCheckRequired"] = True
        self.model.apply_effect("rebuy")
        self.model.set_stability(lost, "open-controls")
        self.assertIn(("V6", "unstable_backup_controls"), self.model.run_local())
        self.assertFalse(list(self.directory.glob("*.none")))
        self.restart()
        self.assertTrue(self.model.pending("LOCAL", "AUTO"))
        self.model.set_stability(snapshot, "controlled")
        self.assertEqual(self.model.run_local()["status"], "VERIFIED")
        self.assertIsNone(self.model.run_local())
        self.assertEqual(len(list(self.directory.glob("*.none"))), 1)

    def test_refuses_pending_intent_and_unknown(self):
        current, _, local, _ = b05_images()
        pending = restore_images(current, local)[0]
        unknown = deepcopy(pending)
        intent = unknown["data"]["operationIntents"][0]
        intent["observations"][0]["effect"] = "UNKNOWN"
        intent["selectedObservations"] = []
        self.model.apply_effect("rebuy")
        for key, snapshot in (("pending", pending), ("unknown", unknown)):
            with self.subTest(key=key):
                self.model.set_stability(snapshot, key)
                self.assertIn(("V6", "unstable_backup_intent"), self.model.run_local())
                self.assertFalse(list(self.directory.glob("*.none")))

    def test_refuses_open_discrepancy_and_incomplete_technical_process(self):
        original = restore_images()[0]
        self.model.apply_effect("rebuy")
        for key, table in (("cashReconciliations", "cashReconciliations"), ("chipInventories", "chipInventories")):
            snapshot = deepcopy(original)
            snapshot["data"][table].append({"status": "MISMATCH"})
            self.model.set_stability(snapshot, key)
            self.assertIn(("V6", "unstable_backup_reconciliation"), self.model.run_local())
        for field in ("transition", "pendingMigrationId", "appProcess"):
            snapshot = deepcopy(original)
            snapshot["data"]["metadata"][0][field] = {"pending": True}
            self.model.set_stability(snapshot, field)
            self.assertIn(("V6", "unstable_backup_incomplete_operation"), self.model.run_local())
        self.assertFalse(list(self.directory.glob("*.none")))

    def test_one_local_artifact_for_multiple_effects_in_one_commit(self):
        self.model.apply_effect("rebuy", companion="reserve")
        self.assertEqual(sorted(cents for _, cents in self.model.financial_rows()["ledger"]), [-2000, -500, 500, 2000])
        self.assertEqual(self.model.effects(), [(1, {"REBUY", "RESERVE_CHANGE"})])
        self.assertEqual(self.model.run_local()["covered"], [1])
        self.assertIsNone(self.model.run_local())
        self.assertEqual(len(list(self.directory.glob("*.none"))), 1)

    def test_rolls_back_financial_transaction_before_commit(self):
        self.model.create_copy("LOCAL")
        before_files = {file: file.read_bytes() for file in self.directory.glob("*.none")}
        before = self.model.projection()
        with self.assertRaisesRegex(InjectedFailure, "before_commit"):
            self.model.apply_effect("rebuy", fault="before_commit")
        self.assertEqual(self.model.projection(), before)
        self.assertIsNone(self.model.run_local())
        self.assertEqual({file: file.read_bytes() for file in self.directory.glob("*.none")}, before_files)

    def test_after_commit_restarts_before_backup(self):
        before = self.model.context()
        prior = self.model.create_copy("LOCAL")
        with self.assertRaisesRegex(InjectedFailure, "after_commit"):
            self.model.apply_effect("rebuy", fault="after_commit")
        posted = self.model.financial_rows()
        old_bytes = self.model.artifact_path(prior).read_bytes()
        self.assertEqual(len(posted["ledger"]), 2)
        self.restart()
        self.assertEqual(self.model.apply_effect("rebuy", context=before)[0], "REPLAY")
        self.assertEqual(self.model.financial_rows(), posted)
        self.assertEqual(list(self.directory.glob("*.none")), [self.model.artifact_path(prior)])
        self.assertTrue(self.model.pending("LOCAL", "AUTO"))
        self.assertEqual(self.model.run_local()["status"], "VERIFIED")
        self.assertEqual(self.model.artifact_path(prior).read_bytes(), old_bytes)

    def verify_backup_fault(self, fault):
        before = self.model.context()
        prior = self.model.create_copy("LOCAL")
        old_path = self.model.artifact_path(prior)
        old_bytes = old_path.read_bytes()
        self.model.apply_effect("rebuy")
        posted = self.model.financial_rows()
        with self.assertRaisesRegex(InjectedFailure, fault):
            self.model.run_local(fault)
        self.assertEqual(self.model.financial_rows(), posted)
        self.assertEqual(old_path.read_bytes(), old_bytes)
        self.assertTrue(self.model.pending("LOCAL", "AUTO"))
        self.assertEqual(
            self.model.db.execute("SELECT COUNT(*) FROM audit WHERE action='BACKUP_FAILED'").fetchone()[0], 1,
        )
        self.restart()
        self.assertEqual(self.model.apply_effect("rebuy", context=before)[0], "REPLAY")
        self.assertEqual(self.model.run_local()["status"], "VERIFIED")
        self.assertIsNone(self.model.run_local())
        self.assertEqual(self.model.financial_rows(), posted)
        self.assertEqual(old_path.read_bytes(), old_bytes)
        self.assertEqual(len(list(self.directory.glob("*.none"))), 2)

    def test_fault_during_generation(self):
        self.verify_backup_fault("generation")

    def test_fault_during_partial_write(self):
        self.verify_backup_fault("write")

    def test_fault_during_readback(self):
        self.verify_backup_fault("readback")

    def test_fault_after_write_before_record(self):
        self.verify_backup_fault("after_write")

    def test_new_process_after_commit_and_failed_readback(self):
        prior = self.model.create_copy("LOCAL")
        old_path = self.model.artifact_path(prior)
        old_bytes = old_path.read_bytes()
        self.model.apply_effect("rebuy")
        posted = self.model.financial_rows()
        self.model.close()
        worker = """
from pathlib import Path
import sys
from atomicity import InjectedFailure
from test_arch_simplify_04a import BackupExperiment
model = BackupExperiment(Path(sys.argv[1]))
assert model.pending("LOCAL", "AUTO") == {1}
try:
    result = model.run_local(sys.argv[2] or None)
    print(result["status"])
except InjectedFailure:
    print("INJECTED")
finally:
    model.close()
"""
        environment = {**os.environ, "PYTHONPATH": os.pathsep.join(
            str(ROOT / folder) for folder in ("tools/spec-validation", "tests/spec")
        )}
        try:
            for fault, expected in (("readback", "INJECTED"), ("", "VERIFIED")):
                run = subprocess.run([sys.executable, "-c", worker, str(self.directory), fault],
                                     cwd=ROOT, env=environment, capture_output=True, text=True, check=True, timeout=30)
                self.assertEqual(run.stdout.strip(), expected)
        finally:
            self.model = BackupExperiment(self.directory)
        self.assertEqual(self.model.financial_rows(), posted)
        self.assertEqual(old_path.read_bytes(), old_bytes)
        self.assertIsNone(self.model.run_local())

    def test_settlement_external_obligation_survives_failure_restart_and_export(self):
        self.model.apply_effect("settlement")
        posted = self.model.financial_rows()
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), {1})
        with self.assertRaisesRegex(InjectedFailure, "write"):
            self.model.create_copy("EXTERNAL", fault="write")
        self.restart()
        self.assertEqual(self.model.financial_rows(), posted)
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), {1})
        self.assertEqual(self.model.pending("EXTERNAL", "RECOMMENDED"), set())
        exported = self.model.create_copy("EXTERNAL", readback=False)
        self.assertFalse(backup_is_current(exported, self.model.cut()))
        self.restart()
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), {1})
        self.assertEqual(self.model.create_copy("EXTERNAL")["status"], "VERIFIED")
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), set())
        self.assertEqual(self.model.financial_rows(), posted)

    def test_readback_race_rejects_stale_candidate_for_current_cut(self):
        self.model.apply_effect("settlement")
        with self.assertRaisesRegex(Rejected, "CAS"):
            self.model.create_copy("EXTERNAL", after_write=lambda: self.model.apply_effect("prepare"))
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), {1})
        self.assertEqual(self.model.current_copy_records(), [])
        verified = self.model.create_copy("EXTERNAL")
        self.assertTrue(backup_is_current(verified, self.model.cut()))
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), set())
        for field in BACKUP_BINDING_FIELDS:
            with self.subTest(field=field):
                self.assertFalse(backup_is_current({**verified, field: None}, self.model.cut()))

    def test_start_and_financial_correction_recommend_without_mandating_export(self):
        self.model.apply_effect("start")
        self.model.apply_effect("correction")
        self.assertEqual(self.model.pending("EXTERNAL", "RECOMMENDED"), {1, 2})
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), set())
        self.assertEqual(self.model.run_local()["covered"], [1, 2])
        self.assertFalse(list(self.directory.glob("EXTERNAL-*.none")))

    def test_no_backup_by_time_or_extra_setting_and_no_local_confirmation(self):
        setting = validator("Command_SETTING_CHANGE")
        for key in ("backup.reminders", "backup.interval", "backup.schedule", "backup.timer"):
            self.assertFalse(setting.is_valid({"type": "SETTING_CHANGE", "key": key,
                                              "expectedSettingRevision": 0, "value": True}))
        before = self.model.projection()
        for _ in range(3):
            self.restart()
            self.assertIsNone(self.model.run_local())
        self.assertEqual(self.model.projection(), before)
        self.model.apply_effect("rebuy")
        self.assertEqual(self.model.run_local()["status"], "VERIFIED")
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), set())
        self.assertFalse(list(self.directory.glob("EXTERNAL-*.none")))

    def test_metadata_correction_does_not_schedule_financial_backup(self):
        payload = payload_for("CORRECTION_COMMITTED", ())
        self.assertEqual(committed_effects((payload,), {}), set())

    def test_complete_rebuy_and_exchange_images_supply_committed_effects(self):
        for builder, effect in ((b04_images, "REBUY"), (documented_exchange, "CHIP_EXCHANGE")):
            with self.subTest(effect=effect):
                current, candidate, local, *_ = builder()
                self.assertEqual(review_candidate(current, candidate, local=local), ("VALIDATED", candidate, ()))
                technical = candidate["metadata"][0]["technicalRevision"]
                events = [row["payload"] for row in candidate["auditEvents"] if row["technicalRevision"] == technical]
                accounts = {row["id"]: row for row in candidate["accounts"]}
                by_transaction = entries_by_transaction(candidate["ledgerEntries"])
                actual = {
                    txn["id"]: [(accounts[row["accountId"]]["type"] + ":" + row["accountId"], row["signedAmountCents"])
                                for row in by_transaction[txn["id"]]]
                    for txn in candidate["ledgerTransactions"]
                    if txn["businessRevision"] == candidate["metadata"][0]["businessRevision"]
                }
                self.assertIn(effect, committed_effects(events, actual))
                _, envelope, *_ = restore_images(candidate, local)
                self.assertEqual(list(model_backup_errors(compact(envelope).encode(), {1}, "TEST")), [])

    def test_missing_file_cannot_satisfy_gate_even_with_verified_record(self):
        local = self.model.create_copy("LOCAL")
        self.model.create_copy("EXTERNAL")
        self.model.artifact_path(local).unlink()
        with self.assertRaisesRegex(Rejected, "LOCAL"):
            self.model.admit_protected("TRANSFER_BEGIN")

    def test_process_exit_after_write_preserves_previous_copy_and_has_no_result(self):
        old = self.model.create_copy("LOCAL")
        old_path = self.model.artifact_path(old)
        old_bytes = old_path.read_bytes()
        self.model.apply_effect("rebuy")
        committed = self.model.financial_rows()
        worker = """
import os
from pathlib import Path
import sys
from test_arch_simplify_04a import BackupExperiment

class AbruptExit(BackupExperiment):
    @staticmethod
    def fault(point, requested):
        if point == requested:
            os._exit(47)

model = AbruptExit(Path(sys.argv[1]))
model.run_local("after_write")
"""
        env = {**os.environ, "PYTHONPATH": os.pathsep.join(
            str(ROOT / folder) for folder in ("tools/spec-validation", "tests/spec")
        )}
        run = subprocess.run([sys.executable, "-c", worker, str(self.directory)],
                             cwd=ROOT, env=env, capture_output=True, timeout=30)
        self.assertEqual(run.returncode, 47)
        self.restart()
        self.assertEqual(self.model.financial_rows(), committed)
        self.assertEqual(old_path.read_bytes(), old_bytes)
        self.assertEqual(self.model.current_copy_records(), [old])
        self.assertEqual(len(list(self.directory.glob("*.none"))), 2)
        self.assertEqual(self.model.pending("LOCAL", "AUTO"), {1})
        self.assertEqual(self.model.run_local()["status"], "VERIFIED")
        self.assertEqual(self.model.financial_rows(), committed)
        self.assertEqual(old_path.read_bytes(), old_bytes)

    def test_unsettled_recovery_or_missing_copy_remains_distinct_from_start_policy(self):
        self.model.apply_effect("settlement")
        self.assertEqual(self.model.pending("EXTERNAL", "REQUIRED"), {1})
        with self.assertRaisesRegex(ValueError, "no DEC-560 pre-operation gate"):
            missing_required_copies("SESSION_START", [], self.model.cut())
        self.assertEqual(len(self.model.financial_rows()["ledger"]), 2)

    def test_refund_requires_cash_out_linked_to_the_refund_closure(self):
        lines = CASES["refund"][2]
        payload = payload_for("SESSION_CANCELLED", lines, refund=True)
        postings = {TX: lines}
        self.assertEqual(committed_effects((payload,), postings), {"CANCEL_GAME_WITH_REFUND"})
        payload["fundingClosures"][0]["transactionIds"] = [ident(955)]
        self.assertEqual(committed_effects((payload,), postings), {"CANCEL_GAME"})
