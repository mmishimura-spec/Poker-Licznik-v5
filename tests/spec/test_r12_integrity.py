"""Semantic witnesses for the retained-branch data integrity oracle."""

from copy import deepcopy
from hashlib import sha256
import unittest

import contracts
from capacity import DEPTH_LIMIT, RECORD_LIMIT, compact, none_envelope
from backup import model_backup_errors
from coins import stock_errors
from domain import check_database, check_per_record, history_errors, intent_errors, observation_errors
from integrity import (audit_continuity_errors, canonical, domain_hash, draft_write_errors, ordinary_request,
                       plan_hash, retained_settlement_errors, settlement_request_errors, startup_errors)
from schemas import DEFS, RECORDS, SAFE, validator
from test_continuation import event
from test_domain import minimal_database
from test_funding import ident
from test_structure import H, TS, synthesize


def request(data, payload):
    root = data["metadata"][0]
    authority = {key: root[key] for key in ("databaseId", "installationId", "dataGenerationId", "authorityEpoch", "environment")}
    authority["fencingToken"] = root["writerFencingToken"]
    return {"contractVersion": 1, "commandId": ident(177), "idempotencyKey": "r12",
            "issuedAt": TS, "commandHash": H, "authority": authority, "payload": payload, "revisions": {
                "expectedBusinessRevision": root["businessRevision"], "expectedDraftId": None,
                "expectedDraftRevision": None, "expectedIntentRevision": None,
            }}


def color(n, denomination):
    return {**synthesize(DEFS["ColorDefinition"]), "colorId": ident(n), "displayName": f"Kolor {n}",
            "denominationCents": denomination, "status": "ACTIVE", "archivedAt": None}


def session(data, n, *, status="PREPARATION", number=1, origin="OPERATIONAL"):
    root = data["metadata"][0]
    game = {**synthesize(RECORDS["games"]), "id": ident(n), "sessionId": ident(n + 1), "gameNumber": number,
            "status": status, "origin": origin, "currentRevisionId": None, "completedAt": None,
            "startedAt": None, "chipSetVersionId": None, "chipSetSnapshot": None, "startingLimitCents": None}
    data["games"].append(game)
    if origin == "OPERATIONAL":
        pool = {**data["accounts"][1], "id": ident(n + 2), "ownerId": game["sessionId"],
                "type": "GAME_POOL", "accountKey": "POOL:" + game["sessionId"]}
        data["accounts"].append(pool)
        row = event("SESSION_CREATED", 1, {"session": {
            "gameId": game["id"], "sessionId": game["sessionId"], "gameNumber": number,
        }}, player=None)
        row.update(id=ident(n + 3), eventKey=f"created-{n}", databaseId=root["databaseId"],
                   installationId=root["installationId"], dataGenerationId=root["dataGenerationId"],
                   sessionId=game["sessionId"], authorityEpoch=root["authorityEpoch"],
                   sequenceInCommit=len(data["auditEvents"]))
        data["auditEvents"].append(row)
        root["activeGameId"] = game["id"]
    return game


def posting(data, n, revision, cents, *, kind="CASH_WITHDRAWAL", original=None):
    tx = {**data["ledgerTransactions"][0], "id": ident(n), "idempotencyKey": f"r12-{n}",
          "type": kind, "businessRevision": revision, "reversalOf": original, "sequenceInCommit": n}
    if original is not None:
        tx["reversalKey"] = "reversal-" + str(n)
    data["ledgerTransactions"].append(tx)
    for position, account in enumerate(data["accounts"][:2]):
        data["ledgerEntries"].append({"id": ident(n + position + 1), "transactionId": tx["id"],
                                      "accountId": account["id"], "signedAmountCents": cents * (-1)**position,
                                      "lineNumber": position})
    return tx


class IntegrityTests(unittest.TestCase):
    def assertRule(self, errors, rule):
        self.assertTrue(any(rule in item if isinstance(item, tuple) else rule == item for item in errors), rule)

    def test_v0_raw_admission_and_inclusive_limits(self):
        data, local = minimal_database()
        raw = compact(data).encode()
        self.assertEqual(list(startup_errors(raw, local, "TEST")), [])
        for bad in (b'{"x":{"a":1,"a":2}}', b'{"a":NaN}', b'{"a":Infinity}', b'{"a":undefined}',
                    b'{"a":"\\ud800"}', b'{"a":"\xff"}', b'{"a":01}'):
            with self.subTest(bad=bad):
                self.assertEqual(list(startup_errors(bad, local, "TEST")), [("V0", "invalid_input")])
        exact_depth = b"[" * DEPTH_LIMIT + b"0" + b"]" * DEPTH_LIMIT
        self.assertEqual(list(startup_errors(exact_depth, local, "TEST")), [("V1", "table_set")])
        self.assertEqual(list(startup_errors(b"[" + exact_depth + b"]", local, "TEST")), [("V0", "invalid_input")])
        token = compact(data["players"][0]).encode()
        exact_record = raw.replace(token, token[:-1] + b" " * (RECORD_LIMIT - len(token)) + b"}")
        self.assertEqual(list(startup_errors(exact_record, local, "TEST")), [])
        self.assertEqual(list(startup_errors(exact_record.replace(b"  }", b"   }"), local, "TEST")), [("V0", "invalid_input")])

    def test_v1_known_type_money_shape_environment_and_table_set(self):
        data, local = minimal_database()
        self.assertEqual(list(startup_errors(compact(data).encode(), local, "TEST")), [])
        self.assertRule(list(startup_errors(compact(data).encode(), local, "PROD")), "DBI-26")
        for bad in ("1", True, None, 1.1, SAFE + 1, 0):
            with self.subTest(bad=bad):
                self.assertFalse(validator("Nonzero").is_valid(bad))
        for good in (1, -1, SAFE, -SAFE):
            self.assertTrue(validator("Nonzero").is_valid(good))
        for edit in (lambda image: image.pop("players"), lambda image: image.update(extra=[]),
                     lambda image: image["players"][0].update(extra=True)):
            instance = deepcopy(data)
            edit(instance)
            self.assertRule(list(check_database(instance, local=local)), "V1")
        data["metadata"][0]["schemaVersion"] = 2
        self.assertRule(list(check_database(data, local=local)), "unknown_schema")

    def test_v6_singletons_and_reserve_cardinality(self):
        data, local = minimal_database()
        self.assertEqual(list(check_database(data, local=local)), [])
        variants = (("metadata", "DBI-01"), ("accounts", "DBI-02"), ("players", "DBI-03"))
        for table, rule in variants:
            with self.subTest(rule=rule):
                broken = deepcopy(data)
                broken[table].pop(0)
                self.assertRule(list(check_database(broken, local=local)), rule)
        game = session(data, 500)
        errors = list(check_database(data, local=local))
        self.assertFalse(any("DBI-04" in error or "DBI-09" in error or "DBI-28" in error for error in errors))
        data["metadata"][0]["activeGameId"] = None
        self.assertRule(list(check_database(data, local=local)), "DBI-28")
        data["accounts"].pop()
        self.assertRule(list(check_database(data, local=local)), "DBI-04")
        session(data, 510, number=game["gameNumber"])
        errors = list(check_database(data, local=local))
        self.assertRule(errors, "DBI-09")
        self.assertRule(errors, "DBI-22")

    def test_v6_draft_and_intent_singletons(self):
        data, local = minimal_database()
        game = session(data, 500)
        draft = synthesize(RECORDS["gameDrafts"])
        draft.update(gameId=game["id"], draftId=ident(601), lastWrite=None)
        data["gameDrafts"] = [draft]
        data["metadata"][0]["activeDraftId"] = draft["draftId"]
        intent = synthesize(RECORDS["operationIntents"])
        data["operationIntents"] = [intent]
        data["metadata"][0]["activeOperationIntentId"] = intent["id"]
        errors = list(check_database(data, local=local))
        for rule in ("DBI-10", "DBI-11", "DBI-28", "V1"):
            self.assertFalse(any(rule in record for record in errors), errors)
        data["operationIntents"].append({**intent, "id": ident(602)})
        data["gameDrafts"].append({**draft, "draftId": ident(603)})
        errors = list(check_database(data, local=local))
        self.assertRule(errors, "DBI-10")
        self.assertRule(errors, "DBI-11")

    def test_finance_at_commit_boundaries_and_exact_reversal(self):
        data, local = minimal_database()
        data["metadata"][0].update(businessRevision=4, technicalRevision=4, recoveryRevision=4)
        opening = data["ledgerTransactions"][0]
        posting(data, 90, 2, -1000, kind="REVERSAL", original=opening["id"])["cashEffectType"] = "RECORD_CORRECTION"
        self.assertEqual(list(check_database(data, local=local)), [])
        # Synthetic offsetting accounting entries isolate the atomic balance boundary.
        for n, cents in ((100, -1), (110, 1)):
            posting(data, n, 3, cents, kind="CORRECTION")["cashEffectType"] = "RECORD_CORRECTION"
        self.assertEqual(list(check_database(data, local=local)), [])
        data["ledgerTransactions"][-1]["businessRevision"] = 4
        self.assertRule(list(check_database(data, local=local)), "DBI-06")
        data["ledgerTransactions"][1]["businessRevision"] = 1
        self.assertRule(list(check_database(data, local=local)), "ledger_reversal_not_exact")
        data["ledgerEntries"][2]["signedAmountCents"] = -999
        self.assertRule(list(check_database(data, local=local)), "DBI-05")
        self.assertRule(list(check_database(data, local=local)), "DBI-07")

    def test_closed_pool_zero_and_terminal_pool_status(self):
        data, local = minimal_database()
        game = session(data, 500)
        pool = data["accounts"][-1]
        pool.update(status="CLOSED", closedAt=TS)
        self.assertFalse(any("DBI-08" in row for row in check_database(data, local=local)))
        data["ledgerEntries"][1]["accountId"] = pool["id"]
        self.assertRule(list(check_database(data, local=local)), "DBI-08")
        data["ledgerEntries"][1]["accountId"] = data["accounts"][1]["id"]
        pool.update(status="ACTIVE", closedAt=None)
        data["games"].clear()
        data["metadata"][0]["activeGameId"] = None
        row = event("SESSION_CANCELLED", 1, {"sessionId": game["sessionId"], "formerGameId": game["id"]}, player=None, sequence=1)
        row["sessionId"] = game["sessionId"]
        data["auditEvents"].append(row)
        self.assertRule(list(check_database(data, local=local)), "DBI-08")
        pool.update(status="CLOSED", closedAt=TS)
        session(data, 510, number=game["gameNumber"])
        self.assertFalse(any("DBI-22" in error for error in check_database(data, local=local)))

    def test_chip_color_bounds_and_denomination_history(self):
        row = synthesize(RECORDS["chipSets"])
        row["colors"] = [color(60, 5)]
        self.assertEqual(list(check_per_record("chipSets", row, {})), [])
        row["colors"] = [color(60 + n, 5 + n) for n in range(12)]
        row["colors"][-1]["denominationCents"] = 10000
        self.assertEqual(list(check_per_record("chipSets", row, {})), [])
        self.assertTrue(validator("chipSets").is_valid(row))
        movement = {**synthesize(RECORDS["chipMovements"]), "chipColorId": ident(71), "denominationCents": 10000}
        self.assertEqual(list(check_per_record("chipMovements", movement, {"chipSets": {row["id"]: row}})), [])
        movement["denominationCents"] = 9999
        self.assertRule(list(check_per_record("chipMovements", movement, {"chipSets": {row["id"]: row}})), "DBI-19")
        row["colors"].append(color(99, 5))
        self.assertRule(list(check_per_record("chipSets", row, {})), "DBI-16")
        self.assertRule(list(check_per_record("chipSets", row, {})), "DBI-18")
        row["colors"] = []
        self.assertRule(list(check_per_record("chipSets", row, {})), "DBI-16")
        for bad in (4, 10001, 5.5):
            self.assertFalse(validator("Denomination").is_valid(bad))

    def test_no_second_chip_reversal_and_no_overissue(self):
        data, local = minimal_database()
        game = session(data, 500)
        version = {**synthesize(RECORDS["chipSets"]), "id": ident(700), "previousVersionId": None, "colors": [color(701, 5)]}
        data["chipSets"] = [version]
        base = {**synthesize(RECORDS["chipMovements"]), "chipColorId": ident(701), "chipSetVersionId": version["id"],
                "denominationCents": 5, "quantity": 1, "transactionId": None, "playerId": None, "operationIntentId": None}
        edges = (("INITIAL_STOCK", "EXTERNAL", "AVAILABLE"), ("INITIAL_DEAL", "AVAILABLE", "IN_GAME"),
                 ("REVERSAL", "IN_GAME", "AVAILABLE"), ("REVERSAL", "IN_GAME", "AVAILABLE"))
        for n, (kind, source, destination) in enumerate(edges, 1):
            row = {**base, "id": ident(710 + n), "movementKey": f"r12-movement-{n}", "type": kind,
                   "source": source, "destination": destination, "sessionId": game["sessionId"] if n > 1 else None,
                   "businessRevision": n, "reversalOf": ident(712) if n > 2 else None}
            if n > 2:
                row["reversalKey"] = f"r12-move-reversal-{n}"
            data["chipMovements"].append(row)
        rows = data["chipMovements"]
        self.assertEqual(list(stock_errors(rows[:-1], {row["id"]: row for row in rows[:-1]})), [])
        self.assertRule(list(check_database(data, local=local)), "DBI-14")
        self.assertRule(list(check_database(data, local=local)), "DBI-15")

    def test_generation_environment_retirement_and_receipt_before_cas(self):
        data, local = minimal_database()
        root = data["metadata"][0]
        player = data["players"][0]
        cmd = request(data, {"type": "PLAYER_RENAME", "playerId": player["id"], "displayName": "Ela",
                             "expectedPlayerRevision": 0})
        self.assertEqual(ordinary_request(cmd, data, local), ("CAS_MATCHED", ()))
        player["revision"] += 1
        self.assertEqual(ordinary_request(cmd, data, local), ("REJECTED", ("revision_conflict",)))
        row = event("PLAYER_RENAMED", 1, {}, receipt_phase="NON_PHYSICAL")
        row.update(databaseId=root["databaseId"], installationId=root["installationId"], authorityEpoch=root["authorityEpoch"],
                   dataGenerationId=root["dataGenerationId"], requestKey=cmd["idempotencyKey"],
                   requestScope=f"G:{root['installationId']}:{root['dataGenerationId']}")
        row["receipt"].update(dataGenerationId=root["dataGenerationId"], commandKey=cmd["idempotencyKey"],
                              commandId=cmd["commandId"], commandHash=cmd["commandHash"])
        data["auditEvents"] = [row]
        self.assertEqual(ordinary_request(cmd, data, local), ("ALREADY_COMMITTED", row["id"]))
        keys = {"dataGenerationId": (ident(901), "NC-I19"), "environment": ("PROD", "DBI-26"),
                "fencingToken": (1, "authority_fence"), "authorityEpoch": (1, "authority_context")}
        for key, (value, error) in keys.items():
            altered = {**cmd, "authority": {**cmd["authority"], key: value}}
            self.assertRule(ordinary_request(altered, data, local)[1], error)
        self.assertEqual(ordinary_request({**cmd, "commandHash": "1" * 64}, data, local),
                         ("REJECTED", ("idempotency_conflict",)))
        root.update(authorityStatus="RETIRED", transferId=ident(910))
        local["context"].update(authorityStatus="RETIRED", transferId=ident(910))
        local.update(retiredTransferId=ident(910), retiredBackupId=ident(911), retiredChecksum=H)
        self.assertRule(ordinary_request(cmd, data, local)[1], "DBI-25")

    def test_draft_autosave_does_not_add_or_edit_bookings(self):
        before, _ = minimal_database()
        game = session(before, 500)
        draft = synthesize(RECORDS["gameDrafts"])
        draft.update(gameId=game["id"], draftId=ident(601), lastWrite=None)
        before["gameDrafts"] = [draft]
        before["metadata"][0]["activeDraftId"] = draft["draftId"]
        after = deepcopy(before)
        after["metadata"][0].update(recoveryRevision=2, technicalRevision=2)
        after["gameDrafts"][0]["draftRevision"] += 1
        self.assertEqual(list(draft_write_errors(before, after)), [])
        posting(after, 90, 2, 1)
        self.assertRule(list(draft_write_errors(before, after)), "NC-I13")
        after = deepcopy(before)
        after["metadata"][0].update(recoveryRevision=2, technicalRevision=2, businessRevision=2)
        after["gameDrafts"][0]["draftRevision"] += 1
        self.assertRule(list(draft_write_errors(before, after)), "NC-I13")

    def test_audit_no_gap_inside_commit_and_legal_gap_between_commits(self):
        db, _ = minimal_database()
        root = db["metadata"][0]
        root.update(technicalRevision=9, businessRevision=4)
        base = {"id": ident(700), "databaseId": root["databaseId"], "installationId": root["installationId"],
                "dataGenerationId": root["dataGenerationId"], "authorityEpoch": 0}
        first = {**base, "businessRevision": 1, "technicalRevision": 1, "sequenceInCommit": 0}
        second = {**base, "businessRevision": 4, "technicalRevision": 9, "sequenceInCommit": 0}
        tail = {**second, "id": ident(701), "sequenceInCommit": 1}
        self.assertEqual(list(audit_continuity_errors([tail, first, second], root)), [])
        self.assertRule(list(audit_continuity_errors([tail, first], root)), "DBI-29")
        self.assertRule(list(audit_continuity_errors([first, {**second, "technicalRevision": 10}], root)), "DBI-29")
        self.assertRule(list(audit_continuity_errors([first, second, {**tail, "businessRevision": 3}], root)), "DBI-29")

    def test_unknown_physical_effect_is_not_zero(self):
        plan = {"cashMovements": [], "chipMovements": []}
        observation = {"cashMovements": None, "chipMovements": None, "cashInCents": None,
                       "cashOutCents": None, "effect": "UNKNOWN"}
        self.assertEqual(list(observation_errors(observation, plan)), [])
        self.assertRule(list(observation_errors({**observation, "effect": "NONE"}, plan)), "DBI-27")
        known = {"cashMovements": [], "chipMovements": [], "cashInCents": 0, "cashOutCents": 0, "effect": "NONE"}
        self.assertEqual(list(observation_errors(known, plan)), [])

    def test_canonical_utf16_order_and_domain_separation(self):
        document = {"\ufffd": 0, "\U0001f600": [{"b": -0.0, "a": 0.0001}], "A": "Ż\n"}
        expected = '{"A":"Ż\\n","😀":[{"a":0.0001,"b":0}],"�":0}'
        self.assertEqual(canonical(document), expected)
        self.assertEqual(canonical(dict(reversed(list(document.items())))), expected)
        digest = sha256(("PL5:OPERATION_PLAN:1\n" + expected).encode()).hexdigest()
        self.assertEqual(domain_hash("OPERATION_PLAN", document), digest)
        self.assertNotEqual(domain_hash("GAME_SNAPSHOT", document), digest)
        self.assertNotEqual(domain_hash("OPERATION_PLAN", {"a": [1, 2]}), domain_hash("OPERATION_PLAN", {"a": [2, 1]}))
        with self.assertRaises(ValueError):
            canonical({"a": SAFE + 1})

    def test_operation_plan_digest_ignores_lifecycle_and_binds_financial_content(self):
        plan = {"cashInCents": 0, "cashOutCents": 0, "cashMovements": [], "chipMovements": []}
        intent = {**synthesize(RECORDS["operationIntents"]), "plan": plan, "status": "PREPARED",
                  "resolutionEvidence": None, "resolvedAt": None, "resolutionType": None}
        intent["operationType"] = intent["payload"]["kind"]
        intent["planHash"] = plan_hash(intent)
        self.assertNotIn("intent_plan_hash", list(intent_errors(intent)))
        intent["intentRevision"] += 1
        self.assertNotIn("intent_plan_hash", list(intent_errors(intent)))
        intent["plan"]["cashInCents"] = 1
        self.assertIn("intent_plan_hash", list(intent_errors(intent)))

    def test_full_backup_rejects_missing_table_and_private_keys(self):
        data, _ = minimal_database()
        root = data["metadata"][0]
        del root["lease"]
        del root["writerFencingToken"]
        head = {key: root[key] for key in ("appVersion", "schemaVersion", "environment", "databaseId", "dataGenerationId",
                                          "businessRevision", "recoveryRevision")}
        backup = {"backupId": ident(999), "backupType": "EXTERNAL", **head, "createdAt": TS,
                  "sourceInstallationId": root["installationId"], "data": data}
        def verify():
            return list(model_backup_errors(compact(none_envelope(compact(backup))).encode(), {1}, "TEST"))
        self.assertEqual(verify(), [])
        data["deviceTransfers"] = []
        root["privateKey"] = "synthetic"
        self.assertRule(verify(), "V1")
        del root["privateKey"]
        del data["deviceTransfers"]
        self.assertRule(verify(), "V1")

    def test_revision_lineage_historical_exclusion_and_frozen_snapshot(self):
        data, _ = minimal_database()
        game = session(data, 500, status="COMPLETED", origin="HISTORICAL")
        historical = DEFS["GameSnapshotV1"]["oneOf"][1]
        snapshot = {**synthesize(historical), "gameId": game["id"], "sessionId": game["sessionId"],
                    "chipSet": None, "fundingEvents": None, "ledgerTransactionIds": [], "chipMovementIds": [],
                    "participants": [], "totals": {field: None for field in DEFS["Totals"]["properties"]}}
        snapshot["verification"].update(status="UNVERIFIED", source="HISTORICAL_MANUAL", verifiedAt=None)
        snapshot["totals"]["participantCount"] = 0
        # The empty known participant set has zero additive totals.
        snapshot["totals"].update({field: 0 for field in snapshot["totals"]})
        revision = {"id": ident(400), "gameId": game["id"], "revisionType": "HISTORICAL", "revisionNumber": 1,
                    "previousRevisionId": None, "snapshot": snapshot, "snapshotHash": domain_hash("GAME_SNAPSHOT", snapshot)}
        game.update(currentRevisionId=revision["id"], revisionNumber=1, completedAt=TS)
        idx = {"games": {game["id"]: game}, "gameRevisions": {revision["id"]: revision}}
        self.assertEqual(list(check_per_record("games", game, idx)), [])
        self.assertEqual(list(check_per_record("gameRevisions", revision, idx)), [])
        changed = {**revision, "gameId": ident(401)}
        self.assertRule(list(check_per_record("games", game, {**idx, "gameRevisions": {revision["id"]: changed}})), "DBI-20")
        self.assertRule(list(check_per_record("gameRevisions", {**revision, "previousRevisionId": revision["id"]}, idx)), "DBI-21")
        snapshot["ledgerTransactionIds"].append(ident(11))
        broken = list(check_per_record("gameRevisions", revision, idx))
        self.assertRule(broken, "DBI-23")
        self.assertRule(broken, "snapshot_hash")
        data["gameRevisions"] = [revision]
        after = deepcopy(data)
        after["gameRevisions"][0]["snapshot"]["gameNumber"] += 1
        self.assertEqual(list(history_errors(data, after)), [("DBI-30", "gameRevisions")])

    def test_settlement_checks_journals_at_cut_with_real_recovery(self):
        data, _ = minimal_database()
        game = session(data, 500, status="COUNTING")
        session_id = game["sessionId"]
        colors = [color(601, 5), color(602, 10)]
        small, large = (item["colorId"] for item in colors)
        game["chipSetSnapshot"] = {"colors": colors}
        data["gameParticipants"] = [{"id": ident(n), "gameId": game["id"], "status": "SELECTED"} for n in (620, 621)]
        pool = data["accounts"][-1]
        before_id, terminal_id = ident(630), ident(631)
        data["ledgerTransactions"] = [{"id": before_id, "businessRevision": 1, "type": "BUY_IN", "sessionId": session_id},
                                      {"id": terminal_id, "businessRevision": 3, "type": "GAME_SETTLEMENT", "sessionId": session_id}]
        data["ledgerEntries"] = [{"transactionId": before_id, "accountId": pool["id"], "signedAmountCents": -20}]
        def movement(chip, source, destination, amount, n, kind):
            return {"sessionId": session_id, "source": source, "destination": destination, "chipColorId": chip,
                    "quantity": amount, "businessRevision": n, "type": kind}
        data["chipMovements"] = [movement(small, "AVAILABLE", "IN_GAME", 2, 1, "INITIAL_DEAL"),
                                 movement(large, "AVAILABLE", "IN_GAME", 1, 1, "INITIAL_DEAL")]
        counts = [{"participantId": ident(620 + i), "counts": [
            {"colorId": small, "quantity": two}, {"colorId": large, "quantity": ten},
        ]} for i, (two, ten) in enumerate(((2, 0), (0, 1)))]
        cmd = {"sessionId": session_id, "counts": counts}
        self.assertEqual(list(settlement_request_errors(cmd, data)), [])
        substitute = deepcopy(counts)
        substitute[0]["counts"][0]["quantity"] = 0
        substitute[0]["counts"][1]["quantity"] = 1
        self.assertRule(list(settlement_request_errors({**cmd, "counts": substitute}, data)), "DBI-24")

        revision_id = ident(640)
        revision = {"revisionType": "INITIAL", "revisionNumber": 1, "snapshotHash": H,
                    "snapshot": {"origin": "OPERATIONAL", "sessionId": session_id, "chipSet": game["chipSetSnapshot"],
                                 "participants": [{"finalChips": row["counts"]} for row in substitute]}}
        row = event("SESSION_SETTLED", 3, {"session": {"sessionId": session_id, "gameId": game["id"], "gameNumber": 1},
                    "revision": {"revisionId": revision_id, "revisionNumber": 1, "snapshotHash": H}})
        data["auditEvents"].append(row)
        data["ledgerEntries"].append({"transactionId": terminal_id, "accountId": pool["id"], "signedAmountCents": 20})
        data["chipMovements"] += [movement(small, "IN_GAME", "AVAILABLE", 2, 3, "EXCHANGE_IN"),
                                  movement(large, "AVAILABLE", "IN_GAME", 1, 3, "EXCHANGE_OUT"),
                                  movement(large, "IN_GAME", "AVAILABLE", 2, 3, "SETTLEMENT_RETURN")]
        indexes = {"gameRevisions": {revision_id: revision}, "ledgerTransactions": {row["id"]: row for row in data["ledgerTransactions"]}}
        self.assertEqual(list(retained_settlement_errors(data, indexes)), [])
        data["chipMovements"].pop(-2)
        self.assertRule(list(retained_settlement_errors(data, indexes)), "DBI-24")

    def test_audit_revision_cannot_substitute_other_existing_revision(self):
        from collections import defaultdict
        from audit_relations import audit_relation_errors

        identity, game_id = ident(761), ident(762)
        row = event("HISTORICAL_GAME_RECORDED", 1, {
            "gameId": game_id, "revision": {"revisionId": identity, "revisionNumber": 1, "snapshotHash": H},
        }, player=None)
        index = defaultdict(dict)
        index["gameRevisions"][identity] = {"gameId": game_id, "revisionNumber": 1, "snapshotHash": H}
        self.assertEqual(list(audit_relation_errors([row], index)), [])
        index["gameRevisions"][identity]["gameId"] = ident(763)
        self.assertRule(list(audit_relation_errors([row], index)), "audit_revision_projection")
        index["gameRevisions"].clear()
        self.assertRule(list(audit_relation_errors([row], index)), "DBI-12")

    def test_v6_empty_database_with_unassigned_local_is_distinct_from_missing_root(self):
        data, local = minimal_database()
        empty = {table: [] for table in data}
        self.assertEqual(list(check_database(empty)), [])
        self.assertRule(list(check_database(empty, local=local)), "DBI-01")
        local["context"].update(authorityStatus="UNASSIGNED", authorityEpoch=0, databaseId=None, dataGenerationId=None)
        self.assertEqual(list(check_database(empty, local=local)), [])


    def test_autosave_same_draft_cas_replay_and_stale_request(self):
        data, local = minimal_database()
        game = session(data, 500)
        draft = synthesize(RECORDS["gameDrafts"])
        draft.update(gameId=game["id"], draftId=ident(601), lastWrite=None)
        data["gameDrafts"] = [draft]
        cmd = request(data, {"type": "DRAFT_SAVE_PREPARATION", "sessionId": game["sessionId"], "draft": draft["payload"]})
        cmd["revisions"].update(expectedDraftId=draft["draftId"], expectedDraftRevision=draft["draftRevision"])
        self.assertEqual(ordinary_request(cmd, data, local), ("CAS_MATCHED", ()))
        draft["draftRevision"] += 1
        draft["lastWrite"] = {"commandId": cmd["commandId"], "commandHash": cmd["commandHash"],
                              "committedRevision": draft["draftRevision"]}
        self.assertEqual(ordinary_request(cmd, data, local), ("ALREADY_COMMITTED", draft["draftRevision"]))
        different = {**cmd, "commandId": ident(604)}
        self.assertEqual(ordinary_request(different, data, local), ("REJECTED", ("revision_conflict",)))
        data["gameDrafts"] = []
        self.assertEqual(ordinary_request(cmd, data, local), ("REJECTED", ("revision_conflict",)))

    def test_receipt_replays_recovery_required_as_historical_error(self):
        data, local = minimal_database()
        root = data["metadata"][0]
        intent_id = ident(815)
        cmd = request(data, {"type": "INTENT_CONFIRM", "intentId": intent_id,
                             "observation": synthesize(DEFS["PhysicalObservationInput"])})
        row = event("INTENT_RECOVERY_REQUIRED", 1, {"intentId": intent_id}, intent=intent_id, receipt_phase="PREPARED")
        row.update(databaseId=root["databaseId"], installationId=root["installationId"], authorityEpoch=root["authorityEpoch"],
                   dataGenerationId=root["dataGenerationId"], requestKey=cmd["idempotencyKey"],
                   requestScope=f"G:{root['installationId']}:{root['dataGenerationId']}")
        error = {"code": "RECOVERY_REQUIRED", "errorSchemaVersion": 1, "severity": "ERROR",
                 "messageKey": "error.RECOVERY_REQUIRED", "correlationId": row["correlationId"], "retryable": False,
                 "recoveryRequired": True, "details": {"intentId": intent_id}}
        row["receipt"].update(dataGenerationId=root["dataGenerationId"], commandKey=cmd["idempotencyKey"],
                              commandId=cmd["commandId"], commandHash=cmd["commandHash"],
                              outcome={"kind": "RECOVERY_REQUIRED", "error": error})
        original = deepcopy(row)
        data["auditEvents"] = [row]
        self.assertEqual(ordinary_request(cmd, data, local), ("RECOVERY_REQUIRED", error))
        self.assertEqual(row, original)
        data["auditEvents"].append(deepcopy(row))
        self.assertEqual(ordinary_request(cmd, data, local), ("REJECTED", ("receipt_integrity",)))
        data["auditEvents"].pop()
        error["retryable"] = True
        self.assertEqual(ordinary_request(cmd, data, local), ("REJECTED", ("receipt_integrity",)))

    def test_count_audits_bound_to_actual_observation_and_historical_ledger(self):
        from audit_relations import retained_count_errors

        data, _ = minimal_database()
        cash_control_id, chip_control_id, cash_obs_id, chip_obs_id = map(ident, range(815, 819))
        observations = {"businessRevision": 1, "technicalRevision": 2, "dataGenerationId": ident(901)}
        cash_observation = {**observations, "observationId": cash_obs_id, "expectedCashCents": 1000,
                            "count": {"totalCents": 999}, "differenceCents": -1}
        chip_observation = {**observations, "observationId": chip_obs_id}
        data["cashReconciliations"] = [{"id": cash_control_id, "trigger": "MANUAL", "observations": [cash_observation]}]
        data["chipInventories"] = [{"id": chip_control_id, "trigger": "MANUAL", "observations": [chip_observation]}]
        cash_count = event("CASH_COUNT_RECORDED", 2, {"controlId": cash_control_id, "observationId": cash_obs_id,
                          "actualCashCents": 999, "differenceCents": -1})
        chip_count = event("CHIP_INVENTORY_COUNT_RECORDED", 2, {"inventoryId": chip_control_id,
                           "observationId": chip_obs_id}, sequence=1)
        cash_count.update(observations)
        chip_count.update(observations)
        data["auditEvents"] = [cash_count, chip_count]
        indexes = {"ledgerTransactions": {row["id"]: row for row in data["ledgerTransactions"]}}
        self.assertEqual(list(retained_count_errors(data, indexes)), [])
        cash_observation["expectedCashCents"] = 999
        self.assertRule(list(retained_count_errors(data, indexes)), "cash_observation_historical_balance")
        cash_count["payload"]["actualCashCents"] = 1000
        self.assertRule(list(retained_count_errors(data, indexes)), "count_audit_projection")
        data["auditEvents"].remove(chip_count)
        self.assertRule(list(retained_count_errors(data, indexes)), "DBI-29")
        data["auditEvents"].append(chip_count)
        chip_count["payload"]["observationId"] = cash_obs_id
        self.assertRule(list(retained_count_errors(data, indexes)), "DBI-12")

    def test_initialization_history_cannot_be_a_live_schema_migration(self):
        data, local = minimal_database()
        game = session(data, 500)
        history = {**synthesize(RECORDS["migrationHistory"]), "historicalGameId": game["id"], "id": ident(602)}
        data["migrationHistory"] = [history]
        self.assertEqual(list(check_per_record("migrationHistory", history, {
            "games": {game["id"]: {"origin": "HISTORICAL"}},
        })), [])
        self.assertRule(list(check_database(data, local=local)), "historical_initialization_game")
        data["metadata"][0]["pendingMigrationId"] = history["id"]
        self.assertRule(list(check_database(data, local=local)), "invalid_pending_migration")
        history.update(historicalGameId=ident(603), toSchemaVersion=2)
        errors = list(check_database(data, local=local))
        self.assertRule(errors, "historical_initialization_version")
        self.assertRule(errors, "DBI-12")


    def test_historical_verification_preserves_raw_balances(self):
        data, _ = minimal_database()
        game = session(data, 500, status="COMPLETED", origin="HISTORICAL")
        historical = DEFS["GameSnapshotV1"]["oneOf"][1]
        person = synthesize(DEFS["HistoricalParticipant"])
        fields = ("openingContributionCents", "rebuyContributionCents", "totalContributionCents",
                  "openingCashReceivedCents", "openingCarryCents", "rebuyCount", "finalChips",
                  "finalValueCents", "netResultCents")
        person.update(dict.fromkeys(fields))
        person["historicalBalances"] = {"openingBalanceCents": -SAFE, "closingBalanceCents": SAFE}
        snapshot = {**synthesize(historical), "gameId": game["id"], "sessionId": game["sessionId"],
                    "chipSet": None, "fundingEvents": None, "ledgerTransactionIds": [], "chipMovementIds": [],
                    "participants": [person], "totals": {field: None for field in DEFS["Totals"]["properties"]}}
        snapshot["verification"].update(status="UNVERIFIED", source="HISTORICAL_MANUAL", verifiedAt=None)
        snapshot["totals"]["participantCount"] = 1
        previous = {"id": ident(400), "gameId": game["id"], "revisionType": "HISTORICAL", "revisionNumber": 1,
                    "previousRevisionId": None, "snapshot": snapshot, "snapshotHash": domain_hash("GAME_SNAPSHOT", snapshot)}
        current = deepcopy(previous)
        current.update(id=ident(401), revisionNumber=2, previousRevisionId=previous["id"])
        current["snapshot"]["verification"]["reason"] = "Dodatkowe ustalenie bez zmiany surowych danych"
        current["snapshotHash"] = domain_hash("GAME_SNAPSHOT", current["snapshot"])
        indexes = {"games": {game["id"]: game}, "gameRevisions": {previous["id"]: previous}}
        self.assertEqual(list(check_per_record("gameRevisions", current, indexes)), [])
        current["snapshot"]["participants"][0]["historicalBalances"]["closingBalanceCents"] -= 1
        current["snapshotHash"] = domain_hash("GAME_SNAPSHOT", current["snapshot"])
        self.assertRule(list(check_per_record("gameRevisions", current, indexes)), "historical_balances_changed")

    def test_local_and_main_agree_at_each_durable_transition_cut(self):
        data, local = minimal_database()
        root = data["metadata"][0]
        source = deepcopy(local["context"])
        target = {**source, "authorityStatus": "TRANSFER_PENDING", "authorityEpoch": source["authorityEpoch"] + 1,
                  "transferId": ident(933)}
        binding = {**synthesize(DEFS["TransitionBinding"]), "kind": "TRANSFER_LOCK", "from": source, "to": target,
                   "sourceBackupId": None, "frozenChecksum": None, "acceptedLocalRevision": None, "protectedBranch": None}
        root["transition"] = {"phase": "PREPARED", "binding": binding}
        self.assertEqual(list(check_database(data, local=local)), [])
        local["transition"] = binding
        self.assertEqual(list(check_database(data, local=local)), [])
        local["context"] = target
        self.assertRule(list(check_database(data, local=local)), "transition_prepared_context")
        local["context"] = source
        root.update(target)
        root["transition"]["phase"] = "MAIN_COMMITTED"
        self.assertRule(list(check_database(data, local=local)), "transition_main_receipt_required")
        row = event("TRANSFER_LOCKED", 1, {
            "transferId": target["transferId"], "sourceEpoch": source["authorityEpoch"],
            "targetEpoch": target["authorityEpoch"], "transitionId": binding["transitionId"], "transitionStage": "MAIN_COMMITTED",
        }, player=None)
        receipt = synthesize(DEFS["MainTransitionReceipt"])
        receipt.update(commandId=binding["commandId"], commandKey=binding["commandKey"], commandHash=binding["commandHash"],
                       transitionId=binding["transitionId"], requestInstallationId=source["installationId"],
                       requestGenerationId=source["dataGenerationId"], committedGenerationId=target["dataGenerationId"],
                       businessRevision=1, technicalRevision=1, recoveryRevision=1)
        row.update(transitionIndexId=binding["transitionId"], transitionIndexStage="MAIN_COMMITTED", receipt=receipt,
                   databaseId=root["databaseId"], installationId=root["installationId"], dataGenerationId=root["dataGenerationId"],
                   authorityEpoch=target["authorityEpoch"], requestKey=binding["commandKey"],
                   requestScope=f"G:{source['installationId']}:{source['dataGenerationId']}", sessionId=None)
        data["auditEvents"] = [row]
        self.assertEqual(list(check_database(data, local=local)), [])
        receipt["commandHash"] = "2" * 64
        self.assertRule(list(check_database(data, local=local)), "transition_main_receipt_binding")
        receipt["commandHash"] = binding["commandHash"]
        local["transition"] = None
        local["context"] = target
        self.assertRule(list(check_database(data, local=local)), "transition_local_not_final")
        local["lastCompletedTransitionId"] = binding["transitionId"]
        self.assertEqual(list(check_database(data, local=local)), [])
        root["transition"] = None
        self.assertEqual(list(check_database(data, local=local)), [])


    def test_historical_statement_does_not_invent_amounts_or_context(self):
        from integrity import historical_statement_errors

        game_id, player = ident(937), ident(938)
        raw = {"openingBalanceCents": 10, "closingBalanceCents": 15}
        person = {**synthesize(DEFS["HistoricalParticipant"]), "playerId": player, "historicalBalances": raw,
                  "netResultCents": 5, "totalContributionCents": 10, "finalValueCents": 15}
        candidate = next(item for item in DEFS["ManualEvidenceV1"]["oneOf"]
                         if item["properties"]["scope"]["const"] == "HISTORICAL_RESULT")
        statement = {**synthesize(candidate), **raw, "gameId": game_id, "playerId": player, "confirmedNetCents": 5,
                     "knownOpeningContributionCents": None, "knownRebuyContributionCents": None,
                     "knownTotalContributionCents": 10, "knownFinalValueCents": 15, "knownRebuyCount": None}
        snapshot = {"gameId": game_id, "participants": [person], "verification": {
            "status": "VERIFIED", "reason": "Udokumentowane wyjaśnienie rozbieżności",
            "evidenceItems": [{"kind": "MANUAL", "statement": statement}],
        }}
        self.assertEqual(list(historical_statement_errors(snapshot)), [])
        snapshot["verification"]["reason"] = None
        self.assertRule(list(historical_statement_errors(snapshot)), "historical_verification_without_discrepancy_explanation")
        statement["knownFinalValueCents"] = 16
        self.assertRule(list(historical_statement_errors(snapshot)), "historical_statement_known_amount")
        statement["gameId"] = ident(939)
        self.assertRule(list(historical_statement_errors(snapshot)), "historical_statement_scope")
