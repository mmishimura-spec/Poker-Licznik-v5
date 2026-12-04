"""Filesystem, durable audit and storage-bound validation for ARCH-SIMPLIFY-04B."""

from copy import deepcopy
from dataclasses import replace
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

import contracts
from backup import model_backup_errors, read_snapshot
from backup_evidence import (diagnostic_projection, read_diagnostic, read_import_source, settlement_coverage,
                             verified_copy)
from backup_policy import missing_required_copies
from capacity import (COUNT_LIMIT, DEPTH_LIMIT, FAMILIES, FILE_LIMIT, RECORD_LIMIT, Version, compact,
                      measure, none_envelope, parse_strict)
from capacity_evidence import StorageCut, measured_preflight
from domain import check_database
from integrity import domain_hash, ordinary_request, plan_hash
from raw_records import check_received_records
from rotation_evidence import RotationModel
from schemas import DEFS, RECORDS, ROOT, validator
from test_domain import minimal_database
from test_funding import ident
from test_r12_integrity import request, session
from test_r14c_lifecycle import audited, b04_images, books, chip, chip_intent, close_chip_intent
from test_r14d_durable_contracts import documented_exchange, transfer_images
from test_r14_history import restore_images
from test_structure import TS, synthesize
from versions import SUPPORTED_SCHEMA_VERSIONS as VERSIONS


def pack(image):
    return compact(none_envelope(compact(image))).encode()


def snapshot(data=None, local=None, *, identity=9500, kind="LOCAL"):
    image, *_ = restore_images(data, local)
    image.update(backupId=ident(identity), backupType=kind)
    return image


def record(image, raw, *, status="VERIFIED"):
    keys = ("backupType", "createdAt", "databaseId", "sourceInstallationId", "dataGenerationId", "businessRevision",
            "recoveryRevision", "schemaVersion", "environment")
    return {
        **{key: image[key] for key in keys}, "id": image["backupId"], "formatVersion": 1,
        "technicalRevision": image["data"]["metadata"][0]["technicalRevision"], "checksum": json.loads(raw)["checksum"],
        "protection": "NONE", "fileSize": len(raw), "fileName": None, "status": status, "errorCode": None,
        "exportedAt": TS if status == "EXPORTED" else None, "verifiedAt": TS if status == "VERIFIED" else None,
    }


def settlement_image(*, cash_checked=True):
    _, data, local, _ = b04_images()
    game = data["games"][0]
    root = data["metadata"][0]
    session_id, first = game["sessionId"], data["players"][0]
    other = {**first, "id": ident(9501), "displayName": "Marek", "normalizedName": "marek"}
    data["players"].append(other)
    _, reserve, pool = data["accounts"]
    other_reserve = {**reserve, "id": ident(9502), "ownerId": other["id"], "accountKey": f"RESERVE:{other['id']}"}
    data["accounts"].append(other_reserve)
    # A balanced opening reserve for the second participant precedes their funding.
    books(data, ident(9518), "OPENING_BALANCE", 1, [(ident(9519), data["accounts"][0]["id"], 1000),
          (ident(9520), other_reserve["id"], -1000)], sequence=1)
    participant = data["gameParticipants"][0]
    second = {**participant, "id": ident(9503), "playerId": other["id"], "playerNameSnapshot": "Marek", "position": 1}
    data["gameParticipants"].append(second)
    scope = {key: game[key] for key in ("sessionId", "gameNumber")}
    scope["gameId"] = game["id"]
    audited(data, "SESSION_PLAYER_ADDED", 2, {"playerId": other["id"], "participantId": second["id"], "session": scope},
            player=other["id"], session_id=session_id, sequence=1)
    # Reassign the fixture's second admitted funding, with all of its durable links.
    intent = data["operationIntents"][1]
    fund = intent["terminalFundingEvents"][0]
    intent["playerId"] = other["id"]
    intent["payload"].update(playerId=other["id"], participantId=second["id"])
    intent["observations"][0]["chipMovements"][0]["playerId"] = other["id"]
    intent["planHash"] = plan_hash(intent)
    fund["playerId"] = other["id"]
    tx = next(row for row in data["ledgerTransactions"] if row["id"] == fund["transactionIds"][0])
    tx["playerId"] = other["id"]
    next(row for row in data["ledgerEntries"] if row["transactionId"] == tx["id"]
         and row["accountId"] == reserve["id"])["accountId"] = other_reserve["id"]
    next(row for row in data["chipMovements"] if row["id"] == fund["movementIds"][0])["playerId"] = other["id"]
    issue = next(row for row in data["auditEvents"] if row["payload"].get("fundingId") == fund["fundingId"])
    issue["payload"]["playerId"] = issue["playerId"] = other["id"]

    root.update(businessRevision=5, recoveryRevision=5, technicalRevision=5, nextGameNumber=2)
    revision_id, payout_id, settlement_id, inventory_id = map(ident, range(9504, 9508))
    books(data, payout_id, "GAME_SETTLEMENT", 5, [(ident(9508), pool["id"], 15),
          (ident(9509), reserve["id"], -5), (ident(9510), other_reserve["id"], -10)], game=session_id)
    data["ledgerTransactions"][-1].update(revisionId=revision_id, operationIntentId=settlement_id)
    definition = data["chipSets"][0]["colors"][0]
    returned = chip(data, ident(9511), definition, ("IN_GAME", "AVAILABLE"), "SETTLEMENT_RETURN", 3, 5, 0,
                    game=session_id, intent=settlement_id)
    finals = [{"participantId": row["id"], "counts": [{"colorId": definition["colorId"], "quantity": quantity}]}
              for row, quantity in ((participant, 1), (second, 2))]
    settled, observation = chip_intent(data, "GAME_SETTLEMENT", settlement_id, session_id, None, [returned], technical=5,
                                      payload_fields={"sessionId": session_id, "counts": finals})
    close_chip_intent(settled, observation, [returned], [payout_id])
    root["activeOperationIntentId"] = None
    funds = [row["terminalFundingEvents"][0] for row in data["operationIntents"][:2]]
    rows = []
    for selected, amount, final in zip((participant, second), (5, 10), finals, strict=True):
        rows.append({
            **synthesize(DEFS["OperationalParticipant"]), "playerId": selected["playerId"],
            "playerNameSnapshot": selected["playerNameSnapshot"], "openingContributionCents": 0,
            "openingCashReceivedCents": 0, "openingCarryCents": 0, "rebuyContributionCents": amount,
            "totalContributionCents": amount, "finalValueCents": amount, "rebuyCount": 1, "netResultCents": 0,
            "finalChips": final["counts"], "dataCompleteness": dict.fromkeys(DEFS["DataCompleteness"]["properties"], True),
        })
    summary = {
        "snapshotSchemaVersion": 1, "gameId": game["id"], "sessionId": session_id, "origin": "OPERATIONAL", "gameNumber": 1,
        "gameDate": game["gameDate"], "chipSet": game["chipSetSnapshot"], "startingLimitCents": game["startingLimitCents"],
        "startedAt": TS, "completedAt": TS, "participants": rows, "fundingEvents": funds,
        "verification": {"source": "OPERATIONAL_LEDGER", "status": "VERIFIED", "verifiedAt": TS,
                         "reason": None, "evidenceItems": []},
        "totals": {field: sum(row[field] for row in rows) for field in DEFS["OperationalTotals"]["properties"]
                   if field != "participantCount"} | {"participantCount": 2},
        "ledgerTransactionIds": sorted([payout_id, *(fund["transactionIds"][0] for fund in funds)]),
        "chipMovementIds": sorted([returned["id"], *(fund["movementIds"][0] for fund in funds)]),
    }
    digest = domain_hash("GAME_SNAPSHOT", summary)
    data["gameRevisions"] = [{"id": revision_id, "gameId": game["id"], "revisionNumber": 1, "previousRevisionId": None,
                              "revisionType": "INITIAL", "snapshot": summary, "snapshotHash": digest, "snapshotSchemaVersion": 1,
                              "correctionBatchId": None, "createdAt": TS, "reason": None}]
    game.update(status="COMPLETED", completedAt=TS, revisionNumber=1, currentRevisionId=revision_id,
                verificationStatus="VERIFIED")
    pool.update(status="CLOSED", closedAt=TS)
    color_cut = {"colorId": definition["colorId"], "available": 10, "inGame": 0, "disabled": 0, "missing": 0}
    inv = {**synthesize(RECORDS["chipInventories"]), "id": inventory_id, "chipSetId": data["chipSets"][0]["chipSetId"],
           "chipSetVersionId": data["chipSets"][0]["id"], "sessionId": session_id, "trigger": "AFTER_GAME",
           "businessRevision": 5, "dataGenerationId": root["dataGenerationId"], "status": "MATCHED",
           "expectedCounts": [color_cut], "actualCounts": [color_cut], "differences": [{**color_cut, "available": 0}],
           "finalCounts": [color_cut],
           "causeCodes": [], "movementIds": [], "operationIntentIds": [], "reason": None, "completedAt": TS,
           "observations": [{"observationId": ident(9512), "chipSetVersionId": data["chipSets"][0]["id"], "countedAt": TS,
                             "counts": [color_cut], "expectedCounts": [color_cut], "reason": None,
                             "dataGenerationId": root["dataGenerationId"], "technicalRevision": 6, "businessRevision": 5}]}
    data["chipInventories"].append(inv)
    audited(data, "INTENT_RESOLVED_PARTIAL", 5, {"intentId": settlement_id}, intent=settlement_id,
            phase="FINAL", session_id=session_id)
    audited(data, "SESSION_SETTLED", 5, {"session": scope,
            "revision": {"revisionId": revision_id, "revisionNumber": 1, "snapshotHash": digest},
            "ledger": {"transactionIds": [payout_id], "balanceChanges": []},
            "chips": {"movementIds": [returned["id"]], "quantityChanges": []},
            "inventoryId": inventory_id, "cashCheckRequired": True, "closedPoolBalanceCents": 0},
            intent=settlement_id, session_id=session_id, sequence=1)
    root["technicalRevision"] = 6
    audited(data, "CHIP_INVENTORY_COUNT_RECORDED", 6, {"inventoryId": inventory_id, "observationId": ident(9512)},
            business=5, phase="NON_PHYSICAL", session_id=session_id)
    audited(data, "CHIP_INVENTORY_COMPLETED", 6, {"inventoryId": inventory_id, "observationId": ident(9512)},
            business=5, sequence=1, session_id=session_id)
    root["safetyGates"]["cashCheckRequired"] = True
    if cash_checked:
        cash_checked_after_game(data)
    return data, local


class BackupFilesTests(unittest.TestCase):
    def assertModel(self, image):
        self.assertEqual(list(model_backup_errors(pack(image), VERSIONS, "TEST")), [])

    def test_strict_full_image_and_independent_sha256(self):
        image = snapshot()
        self.assertModel(image)
        self.assertEqual(set(read_snapshot(pack(image))["data"]), set(RECORDS))
        self.assertEqual(len(image["data"]), 19)
        payload = ' { "unicode":"ż😀", "escape":"\\u0041" }\n'
        reference = subprocess.check_output(
            ["node", "-e", "process.stdout.write(require('crypto').createHash('sha256').update(require('fs').readFileSync(0)).digest('hex'))"],
            input=payload.encode()).decode()
        self.assertEqual(none_envelope(payload)["checksum"], reference)
        self.assertEqual(none_envelope("abc")["checksum"],
                         "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        pretty = json.dumps(image, indent=1, ensure_ascii=False)
        self.assertEqual(read_snapshot(b" \n" + compact(none_envelope(pretty)).encode() + b"\n"), image)
        wrong = none_envelope(pretty)
        wrong["payload"] = compact(image)
        with self.assertRaisesRegex(ValueError, "BACKUP_CHECKSUM_MISMATCH"):
            read_snapshot(compact(wrong).encode())

    def test_parser_refuses_invalid_utf8_bom_surrogates_duplicates_and_nonfinite(self):
        raw = pack(snapshot())
        payload = compact(snapshot())
        for incoming in (b"\xef\xbb\xbf"+raw, raw+b"\xff", raw.replace(b'{"format"', b'{"format":0,"format"', 1),
                         compact(none_envelope("\ufeff" + payload)).encode(),
                         compact(none_envelope(payload.replace('{"backupId"', '{"\\u0062ackupId":0,"backupId"', 1))).encode(),
                         compact(none_envelope('{"extra":"\\udc00"}')).encode(),
                         compact(none_envelope('{"extra":1e999}')).encode(),
                         raw.replace(b'{"format"', b'{"\\ud800":0,"format"', 1)):
            with self.subTest(prefix=incoming[:36]), self.assertRaises(ValueError):
                read_snapshot(incoming)

    def test_envelope_snapshot_and_record_reject_unknown_fields_versions_and_compression(self):
        base = snapshot()
        for patch in ({"backupVersion": 2}, {"backupVersion": True}, {"extra": 0}, {"protection": "PASSWORD"},
                      {"compression": "NONE"}, {"compression": "GZIP"}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                read_snapshot(compact({**none_envelope(compact(base)), **patch}).encode())
        for patch in ({"schemaVersion": 2}, {"unknown": 1}, {"backupType": "DIAGNOSTIC"}):
            with self.subTest(patch=patch):
                self.assertTrue(list(model_backup_errors(pack({**base, **patch}), VERSIONS, "TEST")))
        for key in ("metadata", "players", "auditEvents"):
            image = deepcopy(base)
            del image["data"][key]
            self.assertIn(("V1", "snapshot"), list(model_backup_errors(pack(image), VERSIONS, "TEST")))
        image = deepcopy(base)
        image["data"]["players"][0]["secret"] = "must not pass"
        self.assertTrue(list(model_backup_errors(pack(image), VERSIONS, "TEST")))

    def test_file_validation_checks_cross_record_finance_authority_and_stability(self):
        _, live, local = documented_exchange()
        current = snapshot(live, local)
        self.assertModel(current)
        negatives = [
            ("snapshot_root", lambda x: x.update(databaseId=ident(9980))),
            ("DBI-12", lambda x: x["data"]["ledgerEntries"][0].update(transactionId=ident(9981))),
            ("root_build_identity", lambda x: x["data"]["metadata"][0]["activeBuild"].update(environment="PROD")),
            ("DBI-05", lambda x: x["data"]["ledgerEntries"][0].update(signedAmountCents=999)),
            ("unstable_backup_controls", lambda x: x["data"]["metadata"][0]["safetyGates"].update(cashCheckRequired=True)),
        ]
        for error, mutate in negatives:
            image = deepcopy(current)
            mutate(image)
            with self.subTest(error=error):
                self.assertTrue(any(error in row for row in model_backup_errors(pack(image), VERSIONS, "TEST")), error)
        pending, _, local = documented_exchange()
        self.assertIn(("V6", "unstable_backup_intent"),
                      list(model_backup_errors(pack(snapshot(pending, local)), VERSIONS, "TEST")))
        self.assertIn(("V4", "DBI-26"), list(model_backup_errors(pack(current), VERSIONS, "PROD")))

    def test_three_import_entry_points_reject_diagnostics_before_main(self):
        report = {"format": "POKER_LICZNIK_DIAGNOSTIC", "diagnosticVersion": 1, "environment": "TEST",
                  "createdAt": TS, "issues": [{"area": "BACKUP", "code": "VALIDATION_FAILED", "count": 2}]}
        clues = [
            {"area": "BACKUP", "code": "VALIDATION_FAILED", "participantName": "Żaneta", "password": "do-not-export"},
            {"area": "BACKUP", "code": "VALIDATION_FAILED", "details": {"payload": snapshot()}},
        ]
        self.assertEqual(diagnostic_projection("TEST", TS, clues), report)
        self.assertNotIn("do-not-export", compact(report))
        self.assertNotIn("Żaneta", compact(report))
        with self.assertRaisesRegex(ValueError, "VALIDATION_FAILED"):
            diagnostic_projection("TEST", TS, [{"area": "DATA", "code": "literal user name or secret"}])
        with TemporaryDirectory() as temp:
            path = Path(temp)
            main = path / "main"
            original = pack(snapshot())
            main.write_bytes(original)
            incoming = path / "operator-diagnostic.json"
            incoming.write_bytes(compact(report).encode())
            self.assertEqual(read_diagnostic(incoming.read_bytes()), report)
            transfer, *_ = transfer_images()
            for mode in ("STANDARD", "TRANSFER", "EMERGENCY"):
                valid = {"TRANSFER": compact(transfer).encode(), "STANDARD": original,
                         "EMERGENCY": pack(snapshot(kind="EXTERNAL"))}[mode]
                self.assertIsNotNone(read_import_source(valid, mode, VERSIONS, "TEST"))
                with self.assertRaisesRegex(ValueError, "VALIDATION_FAILED"):
                    read_import_source(incoming.read_bytes(), mode, VERSIONS, "TEST")
                self.assertEqual(main.read_bytes(), original)
                self.assertEqual(list(path.glob("*")), [main, incoming])
            self.assertEqual(read_snapshot(main.read_bytes())["data"]["backupHistory"], [])
        for patch in ({"payload": "{}"}, {"players": []}, {"secret": "secret"}, {"diagnosticVersion": 2},
                      {"issues": [{**report["issues"][0], "playerId": ident(9979)}]}, {"issues": [
                          {**report["issues"][0], "count": 0}]}):
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, "VALIDATION_FAILED"):
                read_diagnostic(compact({**report, **patch}).encode())


def add_verified(data, row, *, status="VERIFIED"):
    """Register a model A4 from test readback, using the existing audit owner."""
    root = data["metadata"][0]
    key = row["id"]
    data["backupHistory"] = [old for old in data["backupHistory"] if old["id"] != key]
    data["backupHistory"].append(row)
    if status == "VERIFIED":
        root["technicalRevision"] += 1
        event = audited(data, "BACKUP_VERIFIED", root["technicalRevision"], {"backupId": key, "checksum": row["checksum"]},
                        business=root["businessRevision"], phase="NON_PHYSICAL")
        event["receipt"].update(recoveryRevision=root["recoveryRevision"],
                                commandId=ident(9900 + root["technicalRevision"]))


def write_data(path, data):
    path.write_bytes(compact(data).encode())


def cash_checked_after_game(data):
    """Apply the existing mandatory post-settlement cash control."""
    from controls import CASH_DENOMINATIONS

    root = data["metadata"][0]
    prev = data["games"][0]
    amount = 2000
    count = {"kind": "DENOMINATIONS", "totalCents": amount, "denominations": [
        {"denominationCents": denomination, "quantity": int(denomination == amount)} for denomination in CASH_DENOMINATIONS]}
    cash_id, counted = ident(9650), ident(9651)
    data["cashReconciliations"].append({
        "id": cash_id, "sessionId": prev["sessionId"], "trigger": "AFTER_GAME", "businessRevision": 5,
        "dataGenerationId": root["dataGenerationId"], "expectedCashCents": amount, "actualCashCents": amount,
        "differenceCents": 0, "count": count, "status": "MATCHED", "causeCode": None, "reason": None,
        "resolutionType": None, "resolutionTransactionIds": [], "operationIntentIds": [], "resolutionEvidence": [],
        "finalExpectedCashCents": amount, "finalActualCashCents": amount, "createdAt": TS, "resolvedAt": TS,
        "observations": [{"observationId": counted, "countedAt": TS, "count": count, "expectedCashCents": amount,
                          "differenceCents": 0, "reason": None, "dataGenerationId": root["dataGenerationId"],
                          "businessRevision": 5, "technicalRevision": 7}],
    })
    audited(data, "CASH_COUNT_RECORDED", 7, {"controlId": cash_id, "observationId": counted,
            "actualCashCents": amount, "differenceCents": 0}, business=5, phase="NON_PHYSICAL", session_id=prev["sessionId"])
    audited(data, "CASH_RECONCILIATION_COMPLETED", 7, {"controlId": cash_id,
            "finalExpectedCashCents": amount, "finalActualCashCents": amount},
            business=5, sequence=1, session_id=prev["sessionId"])
    root["technicalRevision"] = 7
    root["safetyGates"]["cashCheckRequired"] = False


def ready_next_game(data):
    """Apply the existing two-player opening contracts for a second session."""
    root = data["metadata"][0]
    prev = data["games"][0]
    game = session(data, 9700, number=2)
    created = data["auditEvents"][-1]
    created.update(technicalRevision=8, businessRevision=6, sequenceInCommit=0)
    pool = data["accounts"][-1]
    game.update(chipSetVersionId=prev["chipSetVersionId"], chipSetSnapshot=prev["chipSetSnapshot"], startingLimitCents=5)
    definition = game["chipSetSnapshot"]["colors"][0]
    color_id = definition["colorId"]
    people = [{**row, "id": ident(9652 + i), "gameId": game["id"]} for i, row in enumerate(data["gameParticipants"])]
    data["gameParticipants"].extend(people)
    scope = {"sessionId": game["sessionId"], "gameId": game["id"], "gameNumber": 2}
    for i, person in enumerate(people):
        audited(data, "SESSION_PLAYER_ADDED", 9+i, {"session": scope, "playerId": person["playerId"],
                "participantId": person["id"], "position": i}, business=7+i, player=person["playerId"],
                session_id=game["sessionId"], phase="NON_PHYSICAL")
    allocations = [{"playerId": person["playerId"], "chips": [{"colorId": color_id, "count": 1}],
                    "allocatedCents": 5, "unallocatedCents": 0} for person in people]
    context = {key: root[key] for key in ("databaseId", "dataGenerationId", "installationId", "authorityEpoch")}
    solver = {**synthesize(DEFS["SolverInputV1"]), **context, "sessionId": game["sessionId"], "gameNumber": 2,
              "businessRevision": 8, "draftRevision": 0, "chipSetVersionId": game["chipSetVersionId"],
              "players": [{"playerId": person["playerId"], "targetCents": 5} for person in people],
              "colors": [{"colorId": color_id, "denominationCents": 5, "availableCount": 10, "workingStockCount": 10,
                          "reserveThresholdCount": 0}]}
    solver["inputHash"] = domain_hash("SOLVER_INPUT", {k: v for k, v in solver.items() if k not in {
        "requestId", "inputHash", "budget"}})
    allocation = {"source": "MANUAL", "solverVersion": None, "solverStatus": None, "allocationId": ident(9654),
                  "inputHash": solver["inputHash"], "allocation": allocations, "partialAccepted": False,
                  "partialAcceptanceReason": None, "acceptedAt": TS}
    allocation["planHash"] = domain_hash("ALLOCATION_PLAN", {k: allocation[k] for k in ("inputHash", "allocation")})
    planned_people = [{"participantId": person["id"], "playerId": person["playerId"], "fundingId": ident(9655+i),
              "reserveBeforeCents": 1000, "cashOfferedCents": 0, "targetCents": 5, "allocatedCents": 5,
              "issuedChips": [{"colorId": color_id, "quantity": 1}]} for i, person in enumerate(people)]
    plan = {"version": 1, "sessionId": game["sessionId"], "allocation": allocation, "input": solver, "players": planned_people}
    plan_ref = {"kind": "FIRST", "startExecutionPlan": plan}
    for i, item in enumerate(planned_people):
        player, intent_id, tx_id = item["playerId"], ident(9660+i), ident(9662+i)
        reserve = next(row["id"] for row in data["accounts"] if row["type"] == "PLAYER_RESERVE" and row["ownerId"] == player)
        business, technical = 9+i, 12+i*2
        books(data, tx_id, "BUY_IN", business, [(ident(9670+2*i), reserve, 5), (ident(9671+2*i), pool["id"], -5)],
              player=player, game=game["sessionId"])
        data["ledgerTransactions"][-1]["operationIntentId"] = intent_id
        move = chip(data, ident(9680+i), definition, ("AVAILABLE", "IN_GAME"), "INITIAL_DEAL", 1, business, 0,
                    player=player, game=game["sessionId"], intent=intent_id)
        opening, observation = chip_intent(data, "BUY_IN", intent_id, game["sessionId"], player, [move], technical=technical,
            business=business-1, payload_fields={"sessionId": game["sessionId"], "playerId": player,
                "participantId": item["participantId"], "fundingId": item["fundingId"], "cashOfferedCents": 0,
                "reserveBeforeCents": 1000, "targetCents": 5, "allocation": allocation, "startPlanRef": plan_ref})
        fund = {"fundingId": item["fundingId"], "playerId": player, "type": "OPENING", "cashReceivedCents": 0,
                "reserveUsedCents": 5, "allocatedCents": 5, "cashAddedToReserveCents": 0, "cashReturnedCents": 0,
                "issuedChips": item["issuedChips"], "transactionIds": [tx_id], "movementIds": [move["id"]],
                "confirmedAt": TS, "operationIntentId": intent_id, "provenance": {"kind": "ORIGINAL"}}
        close_chip_intent(opening, observation, [move], [tx_id], [fund])
        plan_ref = {"kind": "CONTINUATION", "firstIntentId": ident(9660), "firstPlanHash": opening["planHash"]}
        audited(data, "INTENT_RESOLVED_PARTIAL", technical, {"intentId": intent_id}, intent=intent_id, phase="FINAL",
                session_id=game["sessionId"], business=business)
        audited(data, "BUY_IN_COMMITTED", technical, {"session": scope, "playerId": player, "fundingId": item["fundingId"],
                "allocationId": allocation["allocationId"], "provenance": "ORIGINAL",
                "ledger": {"transactionIds": [tx_id], "balanceChanges": []},
                "chips": {"movementIds": [move["id"]], "quantityChanges": []}}, intent=intent_id, session_id=game["sessionId"],
                player=player, business=business, sequence=1)
    root.update(technicalRevision=14, businessRevision=10, recoveryRevision=12, nextGameNumber=3, activeOperationIntentId=None)
    return game, people, scope


class OutcomeTests(unittest.TestCase):
    def setUp(self):
        self.data, self.local = settlement_image()
        self.settlement_id = next(row["id"] for row in self.data["auditEvents"] if row["payload"]["action"] == "SESSION_SETTLED")
        self.assertEqual(list(check_database(self.data, local=self.local)), [])
        self.supported = VERSIONS

    def test_dec565_cold_process_no_outbox_and_actual_external_coverage(self):
        with TemporaryDirectory() as temp:
            path = Path(temp)
            main = path / "MAIN.json"
            image = snapshot(self.data, self.local, identity=9600, kind="EXTERNAL")
            raw = pack(image)
            external = path / image["backupId"]
            exported = record(image, raw, status="EXPORTED")
            self.assertIsNone(verified_copy(exported, raw, VERSIONS, "TEST"))
            add_verified(self.data, exported, status="EXPORTED")
            external.write_bytes(raw)

            script = """
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path.cwd() / "tools/spec-validation"))
import contracts
from backup_evidence import settlement_coverage
from domain import check_database
main = Path(sys.argv[1])
state = json.loads(main.read_bytes())
def read(key):
    path = main.parent / key
    return path.read_bytes() if path.exists() else None
hits, current = settlement_coverage(state['data'], read, {1})
print(json.dumps([sorted(hits[sys.argv[2]]), sorted(current),
                  list(check_database(state['data'], local=state['local']))]))
"""
            def cold():
                write_data(main, {"data": self.data, "local": self.local})
                return json.loads(subprocess.check_output([sys.executable, "-c", script, str(main), self.settlement_id], cwd=ROOT))

            self.assertEqual(cold(), [[], [], []])
            verified = record(image, raw)
            self.assertEqual(verified_copy(verified, external.read_bytes(), VERSIONS, "TEST"), image)
            add_verified(self.data, verified)
            self.assertEqual(cold(), [[image["backupId"]], [image["backupId"]], []])
            external.unlink()
            self.assertEqual(cold(), [[], [], []])
            external.write_bytes(raw + b"\n")
            self.assertEqual(cold(), [[], [], []])
            external.write_bytes(raw)
            self.data["metadata"][0].update(recoveryRevision=6, technicalRevision=9)
            self.assertEqual(cold(), [[image["backupId"]], [], []])
            self.assertEqual(set(self.data), set(RECORDS))
            self.assertFalse(any(row["payload"]["action"] == "BACKUP_EXPORTED"
                                 for row in self.data["auditEvents"]))

    def test_dec565_stale_copy_covers_only_retained_settlements_and_never_current_cut(self):
        before = snapshot(identity=9601, kind="EXTERNAL")
        raw = pack(before)
        row = record(before, raw)
        add_verified(self.data, row)
        hits, current = settlement_coverage(self.data, {row["id"]: raw}.get, VERSIONS)
        self.assertEqual((hits[self.settlement_id], current), (set(), set()))
        # A true readback can cover the retained settlement after B/R
        # advances. It cannot satisfy a gate for the current cut.
        stale = snapshot(self.data, self.local, identity=9602, kind="EXTERNAL")
        stale_raw = pack(stale)
        root = self.data["metadata"][0]
        root.update(recoveryRevision=root["recoveryRevision"] + 1, technicalRevision=root["technicalRevision"] + 1)
        add_verified(self.data, record(stale, stale_raw))
        self.assertEqual(settlement_coverage(self.data, {stale["backupId"]: stale_raw}.get, VERSIONS),
                         ({self.settlement_id: {stale["backupId"]}}, set()))
        fresh = snapshot(self.data, self.local, identity=9603, kind="EXTERNAL")
        fresh_raw = pack(fresh)
        add_verified(self.data, record(fresh, fresh_raw))
        self.assertEqual(settlement_coverage(self.data, {fresh["backupId"]: fresh_raw}.get, VERSIONS),
                         ({self.settlement_id: {fresh["backupId"]}}, {fresh["backupId"]}))

    def test_dec565_start_cas_has_no_backup_dependency_and_preserves_safety_controls(self):
        from backup_evidence import session_start_backup_gate

        root = self.data["metadata"][0]
        game, people, scope = ready_next_game(self.data)
        self.assertEqual(list(check_database(self.data, local=self.local)), [])
        self.assertEqual(settlement_coverage(self.data, {}.get, VERSIONS), ({self.settlement_id: set()}, set()))
        cmd = request(self.data, {"type": "SESSION_START", "sessionId": game["sessionId"]})
        self.assertEqual(ordinary_request(cmd, self.data, self.local), ("CAS_MATCHED", ()))
        self.assertEqual(session_start_backup_gate(self.data, self.local, cmd), ("CAS_MATCHED", ()))
        for flag in ("cashCheckRequired", "chipInventoryRequired"):
            root["safetyGates"][flag] = True
            self.assertEqual(session_start_backup_gate(self.data, self.local, cmd),
                             ("REJECTED", ("start_existing_safety_controls",)))
            root["safetyGates"][flag] = False
        self.assertEqual([row["terminalFundingEvents"][0]["allocatedCents"]
                          for row in self.data["operationIntents"][-2:]], [5, 5])
        game.update(status="IN_PROGRESS", startedAt=TS)
        root.update(technicalRevision=15, businessRevision=11, recoveryRevision=13)
        started = audited(self.data, "SESSION_STARTED", 15, {"session": scope, "participantIds": [row["id"] for row in people],
                "poolCents": 10}, business=11, phase="NON_PHYSICAL", session_id=game["sessionId"])
        started["requestKey"] = cmd["idempotencyKey"]
        started["receipt"].update(commandId=cmd["commandId"], commandKey=cmd["idempotencyKey"],
                                  commandHash=cmd["commandHash"], recoveryRevision=13)
        self.assertEqual(list(check_database(self.data, local=self.local)), [])
        self.assertEqual(list(model_backup_errors(pack(snapshot(self.data, self.local)), VERSIONS, "TEST")), [])
        self.assertEqual(session_start_backup_gate(self.data, self.local, cmd), ("ALREADY_COMMITTED", started["id"]))
        stale = {**cmd, "idempotencyKey": "stale-start"}
        self.assertEqual(session_start_backup_gate(self.data, self.local, stale), ("REJECTED", ("revision_conflict",)))
        cut = {**root, "sourceInstallationId": root["installationId"]}
        self.assertEqual(settlement_coverage(self.data, {}.get, VERSIONS), ({self.settlement_id: set()}, set()))
        for command in ("MIGRATION", "TRANSFER_BEGIN"):
            self.assertEqual(missing_required_copies(command, [], cut), {"LOCAL", "EXTERNAL"})
        later = snapshot(self.data, self.local, identity=9705, kind="EXTERNAL")
        raw = pack(later)
        row = record(later, raw)
        add_verified(self.data, row)
        self.assertEqual(settlement_coverage(self.data, {row["id"]: raw}.get, VERSIONS),
                         ({self.settlement_id: {row["id"]}}, {row["id"]}))



def inject(point, error=RuntimeError):
    def fail(stage):
        if stage == point:
            raise error(stage)
    return fail


def never(_):
    pass


class RotationTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.path = self.directory / "artifacts"
        self.model = RotationModel(self.path, VERSIONS, "TEST")
        self.history = []
        self.root, self.local = minimal_database()
        self.cut = Version(self.root["metadata"][0]["dataGenerationId"], 1, 1, 1)
        for offset in range(3):
            self.add_copy(offset)
        self.original = {row["id"]: self.model.read(row["id"]) for row in self.history}
        self.proof = {"backupId": ident(9803), "removedBackupIds": [ident(9800)], "commandId": ident(9820),
                      "commandKey": "rotate-9803", "commandHash": "1"*64}

    def add_copy(self, offset, fault=never, status="VERIFIED"):
        image = snapshot(self.root, self.local, identity=9800 + offset)
        image["createdAt"] = f"2026-12-02T18:0{offset}:00.000Z"
        raw = pack(image)
        self.model.stage(image["backupId"], raw, fault)
        row = record(image, raw, status=status)
        self.history.append(row)
        return row

    def assert_original(self, model=None):
        model = model or self.model
        for key, raw in self.original.items():
            self.assertEqual(model.read(key), raw)
            self.assertIsNotNone(verified_copy(next(row for row in self.history if row["id"] == key),
                                               raw, VERSIONS, "TEST"))

    def rotate(self, model=None, *, cas=None, fault=never):
        (model or self.model).rotate(self.proof, self.history, self.cut, cas or (lambda: self.cut), fault)

    def rotation_audit(self):
        main = self.directory / "main"
        if not main.exists():
            self.root["backupHistory"] = self.history
            self.root["metadata"][0]["technicalRevision"] = 2
            row = audited(self.root, "LOCAL_BACKUP_ROTATED", 2, {
                "backupId": self.proof["backupId"], "removedBackupIds": self.proof["removedBackupIds"],
            }, business=1, phase="NON_PHYSICAL")
            row["requestKey"] = self.proof["commandKey"]
            row["receipt"].update({key: self.proof[key] for key in ("commandId", "commandKey", "commandHash")})
            row["receipt"]["recoveryRevision"] = 1
            self.assertEqual(list(check_database(self.root, local=self.local)), [])
            write_data(main, self.root)
        return parse_strict(main.read_bytes())["auditEvents"]

    def test_local_five_plus_one_readback_before_eviction_and_history_retained(self):
        # A local settlement image occupies an independent retention slot.
        settled, local = settlement_image()
        first = snapshot(settled, local, identity=9890)
        first_raw = pack(first)
        self.model.stage(first["backupId"], first_raw, never, settlement=True)
        first_row = record(first, first_raw)
        self.model.replace_settlement(None, first_row, self.cut, lambda: self.cut, never)
        row = self.add_copy(3, status="GENERATED")
        self.assertEqual(len(self.model.load()), 5)
        self.assert_original()
        with self.assertRaisesRegex(ValueError, "rotation_needs_verified"):
            self.rotate()
        self.assert_original()
        raw = self.model.read(row["id"])
        self.assertEqual(list(model_backup_errors(raw, VERSIONS, "TEST")), [])
        row.update(status="VERIFIED", verifiedAt=TS)
        self.assertIsNotNone(verified_copy(row, raw, VERSIONS, "TEST"))
        self.rotate()
        self.assertEqual(len(self.model.load()), 4)
        self.assertIsNone(self.model.read(ident(9800)))
        self.assertEqual(len(self.history), 4)
        self.assertEqual(self.model.load()[row["id"]]["rotationProof"], self.proof)
        with self.assertRaisesRegex(ValueError, "rotation_needs_main_receipt"):
            self.model.cleanup(self.proof, [], never)
        self.model.cleanup(self.proof, self.rotation_audit(), never)
        self.assertIsNone(self.model.load()[row["id"]]["rotationProof"])
        self.assertEqual(self.model.read(first["backupId"]), first_raw)
        later = {**first, "backupId": ident(9891)}
        later_raw = pack(later)
        self.model.stage(later["backupId"], later_raw, never, settlement=True)
        pending = record(later, later_raw, status="GENERATED")
        with self.assertRaisesRegex(ValueError, "rotation_needs_verified"):
            self.model.replace_settlement(first["backupId"], pending, self.cut, lambda: self.cut, never)
        self.assertEqual(self.model.read(first["backupId"]), first_raw)
        self.model.replace_settlement(first["backupId"], record(later, later_raw), self.cut, lambda: self.cut, never)
        self.assertIsNone(self.model.read(first["backupId"]))
        self.assertEqual(self.model.read(later["backupId"]), later_raw)


    def test_fault_before_after_a1_and_enospc_survive_restart(self):
        for point, ex in (("before_technical_commit", RuntimeError), ("before_technical_commit", OSError),
                          ("after_technical_commit", RuntimeError)):
            with self.subTest(point=point, error=ex.__name__):
                self.path.unlink()
                for offset in range(3):
                    self.model.stage(ident(9800 + offset), self.original[ident(9800 + offset)], never)
                if ex is OSError:
                    from errno import ENOSPC

                    def fault(stage):
                        if stage == point:
                            raise OSError(ENOSPC, "modelo: brak miejsca")
                else:
                    fault = inject(point, ex)
                with self.assertRaises(ex) as raised:
                    self.add_copy(3, fault)
                if ex is OSError:
                    self.assertEqual(raised.exception.errno, ENOSPC)
                restarted = RotationModel(self.path, VERSIONS, "TEST")
                self.assert_original(restarted)
                self.assertEqual(len(restarted.load()), 4 if point.startswith("after") else 3)
                before = restarted.read(ident(9803))
                created = self.add_copy(3)
                if before is not None:
                    self.assertEqual(restarted.read(created["id"]), before)
                self.history.pop()

    def test_fault_during_readback_and_invalid_a4_never_delete_previous_copy(self):
        row = self.add_copy(3)
        raw = self.model.read(row["id"])
        for bad in (None, raw[:-1], raw + b"\n", raw.replace(b"123", b"zyx", 1) if b"123" in raw else b"{}"):
            with self.subTest(size=0 if bad is None else len(bad)):
                self.assertIsNone(verified_copy(row, bad, VERSIONS, "TEST"))
                self.assert_original()
        # A failed technical A4 carries no permission to delete.
        row.update(status="FAILED", errorCode="VALIDATION_FAILED")
        with self.assertRaisesRegex(ValueError, "rotation_needs_verified"):
            self.rotate()
        self.assertEqual(len(self.model.load()), 4)
        self.assert_original()

    def test_rotate_cas_race_generation_revisions_and_atomic_marker(self):
        newest = self.add_copy(3)
        for rewrite in ({"generation": ident(9899)}, {"business": 2}, {"recovery": 2}, {"technical": 2}):
            with self.subTest(rewrite=rewrite), self.assertRaisesRegex(ValueError, "rotation_stale_cas"):
                self.rotate(cas=lambda: replace(self.cut, **rewrite))
            self.assert_original()
        with self.assertRaisesRegex(RuntimeError, "before_technical_commit"):
            self.rotate(fault=inject("before_technical_commit"))
        self.assert_original()
        self.assertIsNone(self.model.load()[newest["id"]]["rotationProof"])
        with self.assertRaisesRegex(RuntimeError, "after_technical_commit"):
            self.rotate(fault=inject("after_technical_commit"))
        restarted = RotationModel(self.path, VERSIONS, "TEST")
        self.assertEqual(restarted.load()[newest["id"]]["rotationProof"], self.proof)
        self.assertIsNone(restarted.read(ident(9800)))
        self.rotate(restarted, cas=lambda: replace(self.cut, technical=99))
        self.assertEqual(len(restarted.load()), 3)
        for point in ("before_technical_commit", "after_technical_commit"):
            with self.subTest(point=point), self.assertRaises(RuntimeError):
                restarted.cleanup(self.proof, self.rotation_audit(), inject(point))
            self.assertEqual(len(restarted.load()), 3)
            self.assertEqual(restarted.load()[newest["id"]]["rotationProof"],
                             self.proof if point.startswith("before") else None)
        self.assertEqual(len(self.history), 4)

    def test_abrupt_rotation_process_exit_reopens_exact_durable_marker(self):
        newest = self.add_copy(3)
        image = self.directory / "fixture"
        write_data(image, {"proof": self.proof, "history": self.history, "cut": self.cut.__dict__})
        worker = """
import os
from pathlib import Path
import sys
sys.path.insert(0, str(Path.cwd() / "tools/spec-validation"))
import contracts
from capacity import parse_strict, Version
from rotation_evidence import RotationModel
image = parse_strict(Path(sys.argv[1]).read_bytes())
model = RotationModel(Path(sys.argv[2]), {1}, 'TEST')
cut = Version(**image['cut'])
def fault(stage):
    if stage == 'after_technical_commit':
        os._exit(79)
model.rotate(image['proof'], image['history'], cut, lambda: cut, fault)
"""
        result = subprocess.run([sys.executable, "-c", worker, str(image), str(self.path)], cwd=ROOT, check=False)
        self.assertEqual(result.returncode, 79)
        cold = RotationModel(self.path, VERSIONS, "TEST")
        self.assertEqual(len(cold.load()), 3)
        self.assertEqual(cold.load()[newest["id"]]["rotationProof"], self.proof)
        self.assertIsNone(cold.read(self.proof["removedBackupIds"][0]))
        self.rotate(cold)
        self.assertIsNotNone(verified_copy(newest, cold.read(newest["id"]), VERSIONS, "TEST"))
        cold.cleanup(self.proof, self.rotation_audit(), never)
        self.assertIsNone(cold.load()[newest["id"]]["rotationProof"])

    def test_external_operator_rotation_is_independent_and_lost_export_response_requires_readback(self):
        external = self.directory / "operator"
        external.mkdir()
        entries = []
        for offset in range(3):
            image = snapshot(identity=9840 + offset, kind="EXTERNAL")
            raw = pack(image)
            row = record(image, raw, status="GENERATED")
            (external / row["id"]).write_bytes(raw)
            entries.append(row)
        last = entries[-1]
        newest = external / last["id"]
        self.assertEqual(len(list(external.iterdir())), 3)
        self.assertIsNone(verified_copy(last, newest.read_bytes(), VERSIONS, "TEST"))
        last.update(status="VERIFIED", verifiedAt=TS)
        self.assertIsNotNone(verified_copy(last, newest.read_bytes(), VERSIONS, "TEST"))
        (external / entries[0]["id"]).unlink()  # operator choice
        self.assertEqual(len(list(external.iterdir())), 2)
        self.assertEqual(len(entries), 3)
        self.assert_original()
        self.assertEqual(len(self.model.load()), 3)


class CapacityEvidenceTests(unittest.TestCase):
    def test_actual_file_and_payload_byte_boundaries(self):
        raw = pack(snapshot())
        # Allocate once per case. Whitespace is outside the envelope checksum.
        padded = b" " * (FILE_LIMIT - len(raw)) + raw
        self.assertEqual(read_snapshot(padded[1:])["backupId"], ident(9500))
        self.assertEqual(read_snapshot(padded)["backupId"], ident(9500))
        with self.assertRaisesRegex(ValueError, "FILE_BYTES"):
            read_snapshot(padded + b" ")
        del padded
        # The independent payload parser accepts the exact bound. This byte
        # count cannot fit in a valid NONE envelope with nonzero overhead.
        payload = b" " * (FILE_LIMIT - 2) + b"{}"
        self.assertEqual(parse_strict(payload[1:]), {})
        self.assertEqual(parse_strict(payload), {})
        with self.assertRaisesRegex(ValueError, "FILE_BYTES"):
            parse_strict(payload + b" ")
        del payload

    def test_received_record_byte_boundaries_include_utf8_and_escaping(self):
        image = snapshot()
        player = image["data"]["players"][0]
        self.assertIn("Ż", player["displayName"])
        contents = compact(image).encode()
        record_token = compact(player).encode()
        token = record_token.replace("Ż".encode(), b"\\u017b")
        for size in (RECORD_LIMIT - 1, RECORD_LIMIT, RECORD_LIMIT + 1):
            with self.subTest(size=size):
                padded = token[:-1] + b" " * (size - len(token)) + b"}"
                payload = contents.replace(record_token, padded)
                incoming = compact(none_envelope(payload.decode())).encode()
                if size > RECORD_LIMIT:
                    with self.assertRaisesRegex(ValueError, "RECORD_BYTES"):
                        read_snapshot(incoming)
                else:
                    self.assertEqual(read_snapshot(incoming), image)
                    self.assertEqual(list(model_backup_errors(incoming, VERSIONS, "TEST")), [])

    def test_received_count_and_depth_boundaries(self):
        for number in (COUNT_LIMIT - 1, COUNT_LIMIT, COUNT_LIMIT + 1):
            with self.subTest(count=number):
                # Empty objects are record tokens for V0; their semantics are deliberately invalid.
                wire = b'{"data":{"players":[' + b'{},' * (number - 1) + b'{}]}}'
                if number == COUNT_LIMIT + 1:
                    with self.assertRaisesRegex(ValueError, "RECORD_COUNT"):
                        check_received_records(wire)
                else:
                    self.assertIsNone(check_received_records(wire))
        for depth in (DEPTH_LIMIT - 1, DEPTH_LIMIT, DEPTH_LIMIT + 1):
            with self.subTest(depth=depth):
                wire = b"[" * depth + br'"not [ ] or \"{"' + b"]" * depth
                if depth > DEPTH_LIMIT:
                    with self.assertRaisesRegex(ValueError, "DEPTH"):
                        parse_strict(wire)
                else:
                    self.assertIsInstance(parse_strict(wire), list)

    def test_actual_complete_alternatives_quota_staging_five_plus_one_and_recovery_under_cas(self):
        data, local = settlement_image()
        stable = snapshot(data, local)
        _, financed, live_local, _ = b04_images()
        live = snapshot(financed, live_local)
        copies = tuple(len(pack(snapshot(identity=9910 + offset))) for offset in range(4))
        with TemporaryDirectory() as temp:
            path = Path(temp)
            staging, reserve = path / "staging", path / "reserve"
            staging.write_bytes(pack(live))
            reserve.write_bytes(b"R" * len(compact(stable).encode()))
            before = reserve.read_bytes()
            baseline = StorageCut(len(compact(stable).encode()), staging.stat().st_size, 4096, 125,
                                  copies, len(pack(stable)), reserve.stat().st_size)
            alternative = replace(baseline, main=len(compact(live).encode()), candidate_file=len(pack(live)))
            images = {"final": (stable, baseline), "controls": (live, alternative)}
            version = Version(stable["dataGenerationId"], 5, 5, 6)
            need = max(baseline.bytes_required(), alternative.bytes_required())
            for delta, result in ((-1, "BLOCKED"), (0, "PASS"), (1, "PASS")):
                self.assertEqual(measured_preflight(version, version, images.keys(), images, need + delta).status, result)
            self.assertEqual(measured_preflight(version, version, images.keys(), images, None).status, "RESTRICTED")
            self.assertEqual(measured_preflight(version, replace(version, technical=7), images.keys(), images, need).status,
                             "RESTRICTED")
            self.assertEqual(measured_preflight(version, version, {"final", "controls"}, {"final": images["final"]}, need).status,
                             "RESTRICTED")
            self.assertEqual(reserve.read_bytes(), before)
            # Mandatory recovery consumes the actual reserve instead of allocating it twice.
            reserved_image = compact(stable).encode()
            self.assertLessEqual(len(reserved_image), reserve.stat().st_size)
            with reserve.open("r+b") as out:
                out.write(reserved_image)
                out.truncate()
            self.assertEqual(parse_strict(reserve.read_bytes()), stable)

    def test_all_59_required_labels_restrict_when_images_missing(self):
        data, local = minimal_database()
        root = data["metadata"][0]
        version = Version(root["dataGenerationId"], 1, 1, 1)
        image = snapshot(data, local)
        cut = StorageCut(len(compact(image).encode()), 0, 0, 0, (), len(pack(image)), 0)
        self.assertEqual(len(FAMILIES), 13)
        self.assertEqual(sum(map(len, FAMILIES.values())), 59)
        for family, labels in FAMILIES.items():
            for absent in labels:
                with self.subTest(family=family, label=absent):
                    # Only omission and explicit unknown are asserted here;
                    # reused placeholder blobs are never reported as proofs.
                    self.assertEqual(measured_preflight(version, version, labels, {}, 10**8).status, "RESTRICTED")
                    unknown = dict.fromkeys(labels, (image, cut))
                    unknown[absent] = None
                    self.assertEqual(measured_preflight(version, version, labels, unknown, 10**8).status, "RESTRICTED")


def terminal_samples():
    """Each image has concrete durable records, rather than a label reused as an oracle."""
    final, final_local = settlement_image(cash_checked=False)
    controlled, controlled_local = settlement_image()
    funded_before, funded_after, funded_local, _ = b04_images()
    _, exchange_after, exchange_local = documented_exchange()
    _, _, imported, imported_local, _ = restore_images()
    yield "funding/partial", funded_after, funded_local
    yield "recovery/partial", exchange_after, exchange_local
    yield "settlement/final", final, final_local
    yield "settlement/controls", controlled, controlled_local
    yield "controls/counted", controlled, controlled_local
    yield "transition/main_committed", imported, imported_local

    # Exercise complete backup bookkeeping images. A1 is still outside MAIN,
    # while A2 through A4 have the matching main status and proper audit.
    image = snapshot(funded_before, funded_local, kind="EXTERNAL")
    raw = pack(image)
    main = deepcopy(funded_before)
    root = main["metadata"][0]
    with TemporaryDirectory() as temp:
        file = Path(temp) / "external"
        file.write_bytes(raw)
        assert tuple(model_backup_errors(file.read_bytes(), VERSIONS, "TEST")) == ()
        yield "backup/A1", deepcopy(main), funded_local
        for stage, status in (("A2", "GENERATED"), ("A3", "EXPORTED"), ("A4", "VERIFIED")):
            row = record(image, file.read_bytes(), status=status)
            if status == "VERIFIED":
                assert verified_copy(row, file.read_bytes(), VERSIONS, "TEST") is not None
                add_verified(main, row)
            else:
                add_verified(main, row, status=status)
                root["technicalRevision"] += 1
                event = audited(main, "BACKUP_" + status, root["technicalRevision"],
                                {"backupId": row["id"], "checksum": row["checksum"]}, phase="NON_PHYSICAL",
                                business=root["businessRevision"])
                event["receipt"].update(recoveryRevision=root["recoveryRevision"],
                                        commandId=ident(9900 + root["technicalRevision"]))
                if status == "GENERATED":
                    event["payload"]["recoveryRevision"] = row["recoveryRevision"]
            yield f"backup/{stage}", deepcopy(main), funded_local
        yield "backup/after_bookkeeping", deepcopy(main), funded_local
        row.update(status="FAILED", errorCode="VALIDATION_FAILED")
        root["technicalRevision"] += 1
        audited(main, "BACKUP_FAILED", root["technicalRevision"],
                          {"backupId": row["id"], "error": synthesize(DEFS["ErrorRef"])},
                          business=root["businessRevision"])
        yield "backup/AF", main, funded_local

    settlement_snapshot = snapshot(controlled, controlled_local, kind="EXTERNAL")
    settlement_raw = pack(settlement_snapshot)
    settlement_record = record(settlement_snapshot, settlement_raw)
    assert verified_copy(settlement_record, settlement_raw, VERSIONS, "TEST") is not None
    add_verified(controlled, settlement_record)
    yield "settlement/backup", controlled, controlled_local


class TerminalImageTests(unittest.TestCase):
    def test_complete_supplied_terminal_images_are_measured_without_dropping_history(self):
        from evidence_arch04b import MEASURED_LABELS

        results = set()
        for key, main, local in terminal_samples():
            with self.subTest(key=key):
                self.assertEqual(list(check_database(main, local=local)), [])
                image = snapshot(main, local)
                # Round-trip all retained bytes before using the metrics.
                raw = pack(image)
                self.assertEqual(read_snapshot(raw), image)
                measured = measure(image)
                self.assertEqual(measured.none_bytes, len(raw))
                self.assertEqual(measured.payload_bytes, len(json.loads(raw)["payload"].encode()))
                self.assertEqual(measured.count, sum(map(len, main.values())))
                self.assertEqual(image["data"]["ledgerEntries"], main["ledgerEntries"])
                root = main["metadata"][0]
                cut = StorageCut(len(compact(main).encode()), len(raw), 0, 0, (), len(raw), 1024)
                version = Version(root["dataGenerationId"], root["businessRevision"], root["recoveryRevision"],
                                  root["technicalRevision"])
                self.assertEqual(measured_preflight(version, version, {key}, {key: (image, cut)},
                                                    cut.bytes_required()).status, "PASS")
                results.add(key)
        self.assertEqual(results, set(MEASURED_LABELS))
