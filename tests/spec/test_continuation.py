"""Approved closure and version contracts, including audit and persisted snapshots."""

from collections import defaultdict
from copy import deepcopy
import unittest

import contracts
from backup import model_backup_errors
from capacity import compact, measure, none_envelope, RECORD_LIMIT, limit_errors
from closures import closure_errors
from domain import check_database, check_snapshot, history_errors
from schemas import DEFS, validator
from test_domain import minimal_database
from test_funding import ident
from test_structure import audit_event, synthesize
from versions import BASE_SCHEMA_VERSION, GATES, gate_error

SESSION, GAME, PLAYER, PARTICIPANT, GENERATION, INTENT, TX, CASH = map(ident, range(700, 708))
FIRST, SECOND = map(ident, range(710, 712))
SESSION_REF = {"sessionId": SESSION, "gameId": GAME, "gameNumber": 1}


def event(action, technical, payload, *, intent=None, player=PLAYER, receipt_phase=None, sequence=0):
    row = audit_event(action)
    row.update(id=ident(800 + technical * 2 + sequence), technicalRevision=technical, businessRevision=technical,
               sequenceInCommit=sequence, sessionId=SESSION, playerId=player, operationIntentId=intent,
               dataGenerationId=GENERATION)
    row["payload"].update(payload)
    if receipt_phase:
        receipt = synthesize(DEFS["StandardReceipt"])
        receipt.update(technicalRevision=technical, businessRevision=technical, recoveryRevision=technical,
                       phase=receipt_phase, intentId=intent, dataGenerationId=GENERATION, resultReferenceIds=[row["id"]])
        row.update(receipt=receipt, requestKey=receipt["commandKey"], requestScope=f"G:{row['installationId']}:{GENERATION}")
    return row


def close(key, action="KEEP", cash=0, transactions=()):
    return {"fundingId": key, "action": action, "refundedCashCents": cash,
            "transactionIds": list(transactions), "movementIds": []}


def removal(technical, closures, *, intent=None):
    return event("SESSION_PLAYER_REMOVED", technical, {
        "session": SESSION_REF, "playerId": PLAYER, "participantId": PARTICIPANT, "fundingClosures": closures,
        "ledger": {"transactionIds": [TX] if intent else [], "balanceChanges": []},
        "chips": {"movementIds": [], "quantityChanges": []},
    }, intent=intent, receipt_phase=None if intent else "NON_PHYSICAL")


def history(provenances=("ORIGINAL", "RECONSTRUCTED")):
    created = event("SESSION_CREATED", 1, {"session": SESSION_REF})
    added = event("SESSION_PLAYER_ADDED", 2, {"session": SESSION_REF, "playerId": PLAYER, "participantId": PARTICIPANT})
    history = [created, added]
    sources, revisions = {}, {}
    for number, (key, kind) in enumerate(zip((FIRST, SECOND), provenances), 3):
        original = ident(number) if kind == "ORIGINAL" else None
        sources[key] = ({"fundingId": key, "playerId": PLAYER, "operationIntentId": original,
                         "provenance": {"kind": kind}, "cashReceivedCents": 1000, "cashReturnedCents": 200}, SESSION)
        history.append(event("REBUY_COMMITTED", number, {
            "session": SESSION_REF, "playerId": PLAYER, "fundingId": key,
        }, intent=original))
        if not original:
            revisions[key] = number
    data = {"auditEvents": history, "operationIntents": [], "ledgerEntries": []}
    index = defaultdict(dict)
    return data, index, sources, revisions


class ClosureTests(unittest.TestCase):
    def test_both_existing_actions_require_the_exact_nested_field(self):
        for action in ("SESSION_PLAYER_REMOVED", "SESSION_CANCELLED"):
            engine = validator("Audit_" + action)
            payload = audit_event(action)["payload"]
            self.assertTrue(engine.is_valid(payload))
            missing = dict(payload)
            del missing["fundingClosures"]
            self.assertFalse(engine.is_valid(missing))
            self.assertTrue(engine.is_valid({**payload, "fundingClosures": [close(FIRST)]}))
            self.assertFalse(engine.is_valid({**payload, "fundingClosures": [{**close(FIRST), "unknown": 1}]}))

    def test_multiple_keep_include_original_and_reconstructed_without_intent(self):
        args = history()
        args[0]["auditEvents"].append(removal(5, [close(FIRST), close(SECOND)]))
        self.assertEqual(list(closure_errors(*args)), [])
        # Re-adding the same participant creates no new funding.
        args[0]["auditEvents"].extend([
            event("SESSION_PLAYER_ADDED", 6, {"session": SESSION_REF, "playerId": PLAYER, "participantId": PARTICIPANT}),
            removal(7, []),
        ])
        self.assertEqual(list(closure_errors(*args)), [])
        args[0]["auditEvents"][-1]["payload"]["fundingClosures"] = [close(FIRST)]
        self.assertTrue({"FC-01", "FC-12"} <= {rule for rule, _ in closure_errors(*args)})

    def test_no_funding_is_the_only_reason_for_an_empty_list(self):
        args = history(())
        args[0]["auditEvents"].append(removal(5, []))
        self.assertEqual(list(closure_errors(*args)), [])
        args = history()
        args[0]["auditEvents"].append(removal(5, []))
        self.assertIn("FC-12", {rule for rule, _ in closure_errors(*args)})

    def test_no_intent_cancellation_uses_audited_roster_after_game_removal(self):
        args = history()
        cancelled = event("SESSION_CANCELLED", 5, {
            "sessionId": SESSION, "formerGameId": GAME, "fundingClosures": [close(FIRST), close(SECOND)],
            "participants": [{"id": PARTICIPANT, "playerId": PLAYER, "playerNameSnapshot": "Ada", "position": 0, "status": "SELECTED"}],
        }, player=None, receipt_phase="FINAL")
        args[0]["auditEvents"].append(cancelled)
        # No game row is present. The session and roster are independent retained audit proofs.
        self.assertEqual(list(closure_errors(*args)), [])
        cancelled["payload"]["participants"][0]["id"] = ident(555)
        self.assertIn("FC-03", {rule for rule, _ in closure_errors(*args)})

    def test_physical_refund_matches_terminal_intent_without_double_counting(self):
        data, index, sources, revisions = history(("ORIGINAL",))
        evidence = [close(FIRST, "REFUND", 800, [TX])]
        row = removal(5, evidence, intent=INTENT)
        data["auditEvents"].extend([
            row, event("INTENT_COMMITTED", 5, {"intentId": INTENT}, intent=INTENT, receipt_phase="FINAL", sequence=1),
        ])
        intent = {"id": INTENT, "status": "COMMITTED", "sessionId": SESSION, "operationType": "SESSION_PLAYER_REMOVE",
                  "playerId": PLAYER, "fundingClosures": deepcopy(evidence), "committedTransactionIds": [TX], "committedMovementIds": [],
                  "resolutionEvidence": {"cashSourceAllocations": [{"fundingId": FIRST, "playerId": PLAYER,
                                                                   "cashEntryId": ident(621), "amountCents": 800}]}}
        data["operationIntents"].append(intent)
        index["operationIntents"][INTENT] = intent
        index["ledgerTransactions"][TX] = {"sessionId": SESSION, "businessRevision": 5, "operationIntentId": INTENT,
                                           "playerId": PLAYER, "cashEffectType": "CASH_OUT"}
        index["accounts"][CASH] = {"type": "CASH"}
        cash_entry = {"id": ident(621), "accountId": CASH, "transactionId": TX, "signedAmountCents": -800}
        data["ledgerEntries"].append(cash_entry)
        index["ledgerEntries"][ident(621)] = cash_entry
        self.assertEqual(list(closure_errors(data, index, sources, revisions)), [])
        intent["resolutionEvidence"]["cashSourceAllocations"][0]["fundingId"] = SECOND
        self.assertIn("FC-05", {rule for rule, _ in closure_errors(data, index, sources, revisions)})
        intent["resolutionEvidence"]["cashSourceAllocations"][0]["fundingId"] = FIRST
        row["payload"]["fundingClosures"][0]["refundedCashCents"] = 801
        self.assertTrue({"FC-05", "FC-07"} <= {rule for rule, _ in closure_errors(data, index, sources, revisions)})
        data["auditEvents"][-1]["dataGenerationId"] = ident(900)
        self.assertIn("FC-13", {rule for rule, _ in closure_errors(data, index, sources, revisions)})

    def test_fictional_refund_or_missing_effect_reference_is_rejected(self):
        args = history(("ORIGINAL",))
        row = removal(5, [close(FIRST, "REFUND", 500, [TX])])
        args[0]["auditEvents"].append(row)
        self.assertTrue({"FC-05", "FC-06"} <= {rule for rule, _ in closure_errors(*args)})
        row["payload"]["fundingClosures"] = [close(FIRST, "KEEP", 5)]
        self.assertIn("FC-04", {rule for rule, _ in closure_errors(*args)})

    def test_unordered_or_unknown_source_and_wrong_receipt_fail_closed(self):
        args = history(("ORIGINAL",))
        args[0]["auditEvents"].pop()
        row = removal(5, [close(FIRST)])
        row["receipt"]["phase"] = "PREPARED"
        args[0]["auditEvents"].append(row)
        self.assertTrue({"FC-02", "FC-11", "FC-13"} <= {rule for rule, _ in closure_errors(*args)})

    def test_audit_and_terminal_intent_history_remain_immutable(self):
        before, _ = minimal_database()
        before["auditEvents"] = [removal(5, [close(FIRST)])]
        before["operationIntents"] = [{"id": INTENT, "status": "COMMITTED", "fundingClosures": [close(FIRST)]}]
        after = deepcopy(before)
        after["auditEvents"][0]["payload"]["fundingClosures"] = []
        after["operationIntents"][0]["fundingClosures"] = []
        errors = set(history_errors(before, after))
        self.assertIn(("DBI-30", "auditEvents"), errors)
        self.assertIn(("FC-09", INTENT), errors)

    def test_closure_footprint_is_counted_once_or_twice_as_actually_persisted(self):
        # Economical fixture: near-limit audit then the analogous physical copy in the intent.
        rows = [close(ident(10000 + n), transactions=(ident(80000 + n),)) for n in range(12000)]
        base = {"data": {"auditEvents": [removal(5, [])], "operationIntents": []}}
        no_intent = deepcopy(base)
        no_intent["data"]["auditEvents"][0]["payload"]["fundingClosures"] = rows
        physical = deepcopy(no_intent)
        physical["data"]["operationIntents"].append({"fundingClosures": rows})
        measured = [measure(x) for x in (base, no_intent, physical)]
        self.assertLess(measured[0].payload_bytes, measured[1].payload_bytes)
        self.assertLess(measured[1].payload_bytes, measured[2].payload_bytes)
        self.assertEqual(measured[1].count, 1)
        self.assertEqual(measured[2].count, 2)
        cancelled = event("SESSION_CANCELLED", 5, {
            "sessionId": SESSION, "formerGameId": GAME, "participants": [],
            "reason": "a", "fundingClosures": [],
        }, player=None, receipt_phase="FINAL")
        closure_size = len(compact(rows[0]).encode("utf-8")) + 1
        unsigned_size = len(compact(cancelled).encode("utf-8"))
        count = (RECORD_LIMIT - unsigned_size) // closure_size
        cancelled["payload"]["fundingClosures"] = [
            close(ident(10000 + n), transactions=(ident(80000 + n),)) for n in range(count)
        ]
        fixed_size = len(compact(cancelled).encode("utf-8")) - 1
        for size in (RECORD_LIMIT - 1, RECORD_LIMIT, RECORD_LIMIT + 1):
            with self.subTest(size=size):
                count_reason = size - fixed_size
                self.assertGreaterEqual(count_reason, 1)
                self.assertLessEqual(count_reason, 2000)
                cancelled["payload"]["reason"] = "a" * count_reason
                snapshot = {"data": {"auditEvents": [cancelled]}}
                outcome = measure(snapshot)
                self.assertEqual(outcome.record_bytes, size)
                self.assertEqual("record_bytes" in limit_errors(outcome), size > RECORD_LIMIT)


def snapshot_fixture():
    data, _ = minimal_database()
    root = data["metadata"][0]
    del root["lease"]
    del root["writerFencingToken"]
    return {
        **{key: root[key] for key in ("appVersion", "schemaVersion", "environment", "databaseId", "dataGenerationId",
                                      "businessRevision", "recoveryRevision")},
        "backupId": ident(901), "backupType": "EXTERNAL", "createdAt": root["createdAt"],
        "sourceInstallationId": root["installationId"], "data": data,
    }


class VersionTests(unittest.TestCase):
    def test_distinct_catalogs_and_types_for_all_24_version_gates(self):
        self.assertEqual(len(GATES), 24)
        for contract, gate in GATES.items():
            value = 12 if gate.policy == "STATISTICS_CATALOG" else BASE_SCHEMA_VERSION if gate.policy == "DB" else int(gate.policy)
            with self.subTest(contract=contract):
                self.assertIsNone(gate_error(contract, {gate.field: value}, statistics_versions={12}))
                self.assertEqual(gate_error(contract, {gate.field: 77}, statistics_versions={12}), "UNKNOWN_CONTRACT_VERSION")
                for invalid in ("1", True, None, -1):
                    self.assertEqual(gate_error(contract, {gate.field: invalid}), "VALIDATION_FAILED")
        self.assertEqual(gate_error("StatisticsDefinition", {"statisticsDefinitionVersion": 1}), "UNKNOWN_CONTRACT_VERSION")

    def test_clean_baseline_backup_requires_no_fictional_migration(self):
        backup = snapshot_fixture()
        self.assertEqual(backup["schemaVersion"], BASE_SCHEMA_VERSION)
        self.assertEqual(backup["data"]["migrationHistory"], [])
        original = deepcopy(backup)
        raw = compact(none_envelope(compact(backup))).encode()
        self.assertEqual(list(model_backup_errors(raw, {BASE_SCHEMA_VERSION}, "TEST")), [])
        self.assertEqual(backup, original)
        stale = deepcopy(backup)
        stale["schemaVersion"] = stale["data"]["metadata"][0]["schemaVersion"] = 2
        before = deepcopy(stale)
        self.assertIn(("V1", "unknown_schema"), list(check_snapshot(stale, {2}, "TEST")))
        self.assertEqual(stale, before)

    def test_legacy_fields_and_unknown_direct_root_version_fail_without_mutation(self):
        data, local = minimal_database()
        data["metadata"][0]["schemaVersion"] = 8
        self.assertIn(("V1", "unknown_schema"), list(check_database(data, local=local)))
        backup = snapshot_fixture()
        backup["data"]["metadata"][0]["cashCheckRequired"] = False
        persisted = deepcopy(backup)
        self.assertIn(("V1", "snapshot"), list(check_snapshot(backup, {BASE_SCHEMA_VERSION}, "TEST")))
        self.assertEqual(backup, persisted)

    def test_unknown_adapter_rejects_migration_but_historical_bootstrap_record_stays_supported(self):
        migration = {"type": "MIGRATION", "migrationKey": "unregistered-1-to-2"}
        self.assertFalse(validator("Command_MIGRATION").is_valid(migration))
        engine = validator("migrationHistory")
        history = synthesize(contracts.RECORDS["migrationHistory"])
        self.assertTrue(engine.is_valid(history))
        self.assertFalse(engine.is_valid({**history, "successKey": "fake"}))
        self.assertFalse(engine.is_valid({**history, "migrationType": "SCHEMA"}))


class ClosureAtomicityTests(unittest.TestCase):
    def setUp(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from atomicity import connect
        from closure_experiment import ClosureExperiment

        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name) / "closure.sqlite"
        self.model = ClosureExperiment(path)
        self.addCleanup(self.model.close)
        self.reader = connect(path)
        self.addCleanup(self.reader.close)
        self.model.db.execute("INSERT INTO session VALUES (?,1)", (SESSION,))
        self.model.db.execute("INSERT INTO roster VALUES (?,?,1)", (PARTICIPANT, SESSION))
        self.model.db.executemany("INSERT INTO funding VALUES (?,?,?,0)",
                                  ((key, SESSION, PARTICIPANT) for key in (FIRST, SECOND)))

    def test_record_only_closure_rollback_includes_roster_and_audit(self):
        from atomicity import InjectedFailure

        args = (self.model.context(), "remove", SESSION, PARTICIPANT, [close(FIRST), close(SECOND)])
        old = self.model.closing_projection()
        for phase in ("before_write", "after_funding_before_roster", "after_effect_before_receipt", "before_commit"):
            with self.subTest(phase=phase), self.assertRaises(InjectedFailure):
                self.model.close_scope(*args, fault=phase)
            self.assertEqual(self.model.closing_projection(), old)
            self.assertEqual(self.reader.execute("SELECT SUM(closed) FROM funding").fetchone(), (0,))
        self.assertEqual(self.model.close_scope(*args), ("WRITTEN", "NON_PHYSICAL"))
        self.assertEqual(self.reader.execute("SELECT SUM(closed) FROM funding").fetchone(), (2,))
        self.assertEqual(self.reader.execute("SELECT intent_projection FROM closure_proof").fetchone(), (None,))
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM intent").fetchone(), (0,))

    def test_cancel_reply_loss_replays_no_new_ledger_and_generation_fences_old_receipt(self):
        from atomicity import InjectedFailure, Rejected

        args = (self.model.context(), "cancel", SESSION, None, [close(FIRST), close(SECOND)])
        with self.assertRaises(InjectedFailure):
            self.model.close_scope(*args, fault="after_commit")
        committed = self.model.closing_projection()
        self.assertEqual(self.model.close_scope(*args), ("REPLAY", "FINAL"))
        self.assertEqual(self.model.closing_projection(), committed)
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM session").fetchone(), (0,))
        self.assertEqual(self.reader.execute("SELECT COUNT(*) FROM ledger").fetchone(), (0,))
        self.model.new_generation("restored")
        with self.assertRaisesRegex(Rejected, "authority"):
            self.model.close_scope(*args)
        with self.assertRaisesRegex(Rejected, "missing session"):
            self.model.close_scope(self.model.context(), *args[1:])

    def test_physical_closure_commits_one_evidence_source_and_one_audit_copy(self):
        from atomicity import InjectedFailure, Rejected

        closures = [close(FIRST, "REFUND", 800, [TX]), close(SECOND)]
        self.model.prepare(self.model.context(), INTENT)
        self.model.physical_action(INTENT, "FULL")
        with self.assertRaises(Rejected):
            self.model.close_scope(self.model.context(), "physical", SESSION, PARTICIPANT, closures, intent=INTENT)
        self.model.observe(self.model.context(), INTENT, "FULL")
        current = self.model.context()
        args = (current, "physical", SESSION, PARTICIPANT, closures)
        before = self.model.closing_projection()
        with self.assertRaises(InjectedFailure):
            self.model.close_scope(*args, intent=INTENT, fault="after_funding_before_roster")
        self.assertEqual(self.model.closing_projection(), before)
        self.assertEqual(self.model.close_scope(*args, intent=INTENT), ("WRITTEN", "FINAL"))
        payload, original = self.reader.execute("SELECT audit_payload,intent_projection FROM closure_proof").fetchone()
        self.assertEqual(payload, original)
        self.assertEqual(self.reader.execute("SELECT COUNT(*),SUM(signed_cents) FROM ledger").fetchone(), (2, 0))
        self.assertEqual(self.model.close_scope(*args, intent=INTENT), ("REPLAY", "FINAL"))
