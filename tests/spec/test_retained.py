"""Additional semantic probes for retained stock, recovery and model capacity."""

from copy import deepcopy
import unittest

import contracts
from capacity import Version, preflight
from closure_capacity import closing_final_image
from coins import stock_errors
from domain import check_database, history_errors
from schemas import DEFS, validator
from test_continuation import removal, snapshot_fixture, close, FIRST, SECOND, INTENT, SESSION
from test_domain import minimal_database
from test_funding import ident
from test_structure import synthesize


class RetainedTests(unittest.TestCase):
    def test_dec550_exact_movement_edges_and_reversal(self):
        def movement(n, kind, source, destination, amount=10, reversal=None):
            return {"id": ident(n), "type": kind, "source": source, "destination": destination, "quantity": amount,
                    "denominationCents": 500, "chipColorId": ident(55), "chipSetVersionId": ident(56),
                    "businessRevision": n, "sequenceInCommit": 0, "sessionId": SESSION, "playerId": None,
                    "reason": "Dowód syntetyczny", "reversalOf": reversal}

        opening = movement(1, "INITIAL_STOCK", "EXTERNAL", "AVAILABLE")
        deal = movement(2, "INITIAL_DEAL", "AVAILABLE", "IN_GAME")
        reversal = movement(3, "REVERSAL", "IN_GAME", "AVAILABLE", reversal=deal["id"])
        retained = [opening, deal, reversal]
        self.assertEqual(list(stock_errors(retained, {row["id"]: row for row in retained})), [])
        reversal["quantity"] = 11
        errors = list(stock_errors(retained, {row["id"]: row for row in retained}))
        self.assertIn(("DEC-550", "invalid_reversal", reversal["id"]), errors)
        self.assertIn(("DBI-15", "negative_stock"), errors)
        illegal = movement(4, "INVENTORY_ADJUSTMENT", "IN_GAME", "MISSING")
        self.assertIn(("DEC-550", "undocumented_edge", illegal["id"]), list(stock_errors([illegal], {})))

    def test_funding_history_and_recovery_cannot_rewrite_plans_or_observations(self):
        before, _ = minimal_database()
        plan = {"cashInCents": 100}
        intent = {"id": INTENT, "status": "PREPARED", "plan": plan, "payload": {}, "operationType": "BUY_IN",
                  "createdAt": "a", "planHash": "b", "idempotencyKey": "c", "dataGenerationId": "d", "authorityEpoch": 1,
                  "observations": [{"observationId": ident(5)}], "recoverySteps": []}
        before["operationIntents"] = [intent]
        after = deepcopy(before)
        after["operationIntents"][0]["observations"].append({"observationId": ident(6)})
        self.assertEqual(list(history_errors(before, after)), [])
        after["operationIntents"][0]["plan"]["cashInCents"] = 200
        after["operationIntents"][0]["observations"].pop(0)
        self.assertTrue({("NC-I11", INTENT), ("NC-I12", INTENT)} <= set(history_errors(before, after)))

    def test_restored_branch_session_identity_never_reused(self):
        data, local = minimal_database()
        from test_continuation import event, SESSION_REF

        for revision in (2, 3):
            row = event("SESSION_CREATED", revision, {"session": SESSION_REF})
            row["eventKey"] = str(revision)
            data["auditEvents"].append(row)
        self.assertIn(("V6", "DBI-22", "session_id_reused"), list(check_database(data, local=local)))

    def test_dec554_preflight_full_19_table_images_reject_missing_intent_copy(self):
        snapshot = snapshot_fixture()
        audit = removal(5, [close(FIRST), close(SECOND)])
        # Synthetic fields are structural projections; semantic closure evidence is tested separately.
        keep = closing_final_image(snapshot, audit, None, {})
        assert validator("auditEvents").is_valid(audit)
        base_intent = synthesize(contracts.RECORDS["operationIntents"])
        base_intent["id"] = INTENT
        snapshot["data"]["operationIntents"].append(base_intent)
        physical_audit = removal(5, [close(FIRST), close(SECOND)], intent=INTENT)
        physical_intent = {**base_intent, "status": "COMMITTED", "fundingClosures": [close(FIRST), close(SECOND)]}
        del physical_intent["activeSlot"]
        physical = closing_final_image(snapshot, physical_audit, physical_intent, {})
        self.assertGreater(physical.none_bytes, keep.none_bytes)
        self.assertEqual(physical.count, keep.count + 1)
        with self.assertRaisesRegex(ValueError, "audit/intent"):
            closing_final_image(snapshot, physical_audit, {**physical_intent, "fundingClosures": []}, {})
        version = Version("source", 1, 2, 3)
        stages = {"record_final", "physical_final"}
        self.assertEqual(preflight(version, version, stages, {"record_final": keep}, 10**8, 10**7).status, "RESTRICTED")
        result = preflight(version, version, stages, {"record_final": keep, "physical_final": physical}, 10**8, 10**7)
        self.assertEqual(result.status, "PASS")
        self.assertEqual(result.peak.password_bytes, physical.password_bytes)

    def test_dec554_control_freshness_uses_real_effects_and_generation_not_equal_total(self):
        from freshness import ControlProof, control_is_current

        cash = ControlProof("new", 5, True, 900, "RESOLVED", "BEFORE_GAME")
        args = {"generation": "new", "revision": 7, "current": 900, "expected_trigger": "BEFORE_GAME"}
        self.assertTrue(control_is_current("CASH", cash, **args, effects={6: {"BACKUP"}, 7: {"LOCK"}}))
        for effects in ({6: {"CASH_LEDGER"}, 7: {"BACKUP"}}, {6: {"UNKNOWN"}, 7: {"LEASE"}}, {7: {"LOCK"}}):
            self.assertFalse(control_is_current("CASH", cash, **args, effects=effects))
        self.assertFalse(control_is_current("CASH", cash, **{**args, "generation": "stale"}, effects={6: {"AUDIT"}, 7: {"LOCK"}}))
        chips = ControlProof("new", 5, True, {"green": 1, "blue": 0}, "MATCHED", "BEFORE_GAME")
        self.assertFalse(control_is_current("CHIPS", chips, **{**args, "current": {"green": 0, "blue": 1}},
                                           effects={6: {"BACKUP"}, 7: {"LOCK"}}))

    def test_dec551_audit_stages_require_batch_or_new_observation_and_terminal_receipt(self):
        from audit_relations import audit_relation_errors
        from collections import defaultdict
        from test_continuation import event

        control, batch, observation = (ident(951), ident(952), ident(953))
        index = defaultdict(dict)
        index["cashReconciliations"][control] = {
            "observations": [{"observationId": observation, "differenceCents": 0, "technicalRevision": 5,
                              "dataGenerationId": event("SESSION_CREATED", 1, {})["dataGenerationId"]}],
            "resolutionEvidence": [{"batchId": batch, "technicalRevision": 3, "dataGenerationId": event("SESSION_CREATED", 1, {})["dataGenerationId"]}],
        }
        entry = event("CASH_MISMATCH_RESOLVED", 3, {
            "stage": "RECORD_COMMITTED", "controlId": control, "batchId": batch, "observationId": observation,
        }, receipt_phase="NON_PHYSICAL")
        self.assertEqual(list(audit_relation_errors([entry], index)), [])
        index["cashReconciliations"][control]["resolutionEvidence"][0]["technicalRevision"] = 4
        self.assertIn(("audit_cash_batch_commit", entry["id"]), list(audit_relation_errors([entry], index)))
        final = event("CASH_MISMATCH_RESOLVED", 5, {
            "stage": "FINAL_RECONCILED", "controlId": control, "observationId": observation,
        })
        complete = event("CASH_RECONCILIATION_COMPLETED", 5, {"controlId": control},
                         sequence=1, receipt_phase="NON_PHYSICAL")
        self.assertEqual(list(audit_relation_errors([final, complete], index)), [])
        complete["receipt"] = None
        self.assertIn(("audit_cash_missing_terminal_receipt_or_count", final["id"]), list(audit_relation_errors([final, complete], index)))

    def test_dec554_conditional_matrix_preparation_and_terminal_writes_differ(self):
        from closure_paths import CLOSURE_PATHS

        for command, contract in CLOSURE_PATHS.items():
            branches = contract["branches"]
            with self.subTest(command=command):
                record = branches["record_final"]
                self.assertEqual(record["closureOwner"], "audit")
                self.assertEqual(record["deltaBRT"], (1, 1, 1))
                self.assertNotIn("operationIntents", record["writeSet"])
                prepared = branches["physical_prepared"]
                self.assertEqual(set(prepared["writeSet"]), {"metadata", "operationIntents", "auditEvents"})
                self.assertEqual(prepared["deltaBRT"], (0, 1, 1))
                self.assertEqual(prepared["phase"], "PREPARED")
                terminal = branches["physical_final"]
                self.assertIn("operationIntents", terminal["writeSet"])
                self.assertEqual(terminal["companionAudit"], record["receipt"])
                self.assertIn("intentRevision", terminal["additionalCas"])
                self.assertEqual(terminal["deltaBRT"], (1, 1, 1))
                self.assertEqual(terminal["closureOwner"], "terminal_intent")

    def test_backup_measures_received_json_whitespace_and_unicode_inside_each_record(self):
        from backup import read_snapshot
        from capacity import compact, none_envelope, RECORD_LIMIT

        fixed = '{ "name": "Świat 😃 \u005b" }'
        size = len(fixed.encode("utf-8"))
        for over in (0, 1):
            # Put trailing whitespace inside the first record; spacing between
            # records is independent from the per-record budget.
            padded = fixed[:-1] + " " * (RECORD_LIMIT - size + over) + "}"
            payload = ' { "notice": ["}"], "data": {"players": [' + padded + ', {"id":"two"}], "metadata":[]}}'
            raw = compact(none_envelope(payload)).encode()
            if over:
                with self.assertRaisesRegex(ValueError, "RECORD_BYTES"):
                    read_snapshot(raw)
            else:
                self.assertEqual(len(read_snapshot(raw)["data"]["players"]), 2)

    def test_control_observations_require_generation_and_order_from_their_actual_commit(self):
        from controls import observation_order_errors

        first = {"dataGenerationId": "source", "businessRevision": 5, "technicalRevision": 11}
        next_ = {"dataGenerationId": "source", "businessRevision": 8, "technicalRevision": 12}
        data = {"dataGenerationId": "source", "businessRevision": 5, "observations": [first, next_]}
        self.assertEqual(list(observation_order_errors(data)), [])
        next_.update(dataGenerationId="restored", technicalRevision=10)
        self.assertEqual(set(observation_order_errors(data)), {"control_observation_generation", "control_observation_order"})
        observation = synthesize(DEFS["CashObservation"])
        self.assertTrue(validator("CashObservation").is_valid(observation))
        del observation["technicalRevision"]
        self.assertFalse(validator("CashObservation").is_valid(observation))

    def test_recovery_step_observation_requires_an_unambiguous_scoped_step(self):
        from commands import command_context_errors

        request = synthesize(DEFS["Command_RECOVERY_OBSERVE"])
        step_ref = {"kind": "STEP", "intentId": request["intentId"], "stepId": ident(75)}
        request["scope"] = step_ref
        engine = validator("Command_RECOVERY_OBSERVE")
        self.assertTrue(engine.is_valid(request))
        self.assertFalse(engine.is_valid({**request, "scope": "STEP"}))
        index = {"operationIntents": {request["intentId"]: {"recoverySteps": [{"stepId": ident(74)}, {"stepId": ident(75)}]}}}
        self.assertEqual(list(command_context_errors(request, index)), [])
        step_ref["stepId"] = ident(76)
        self.assertEqual(list(command_context_errors(request, index)), ["recovery_observation_step"])
        step_ref["intentId"] = ident(77)
        self.assertEqual(list(command_context_errors(request, index)), ["recovery_observation_intent"])
