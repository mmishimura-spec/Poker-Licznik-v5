"""Fresh-process lifecycle witnesses for B06. All data is synthetic."""

from copy import deepcopy
from dataclasses import replace
import inspect
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

import contracts
from backup import model_backup_errors, model_restore_funding_errors
from blocker_guards import VerifiedEvidence
from capacity import compact
from domain import check_database, check_snapshot, review_candidate, review_oracle_candidate
from integrity import plan_hash, startup_errors
from schemas import DEFS, RECORDS, ROOT
from test_continuation import event
from test_domain import minimal_database
from test_funding import fixture, ident
from test_r12_integrity import color, session
from test_r14_history import restore_images
from test_structure import H, TS, synthesize


EMPTY_EFFECT = {"cashInCents": 0, "cashOutCents": 0, "cashMovements": [], "chipMovements": []}


def audited(data, action, technical, payload, *, business=None, player=None, intent=None, phase=None, sequence=0, session_id=None):
    row = event(action, technical, payload, intent=intent, player=player, receipt_phase=phase, sequence=sequence)
    root = data["metadata"][0]
    row.update(databaseId=root["databaseId"], installationId=root["installationId"], dataGenerationId=root["dataGenerationId"],
               authorityEpoch=root["authorityEpoch"], businessRevision=technical if business is None else business,
               eventKey=f"r14c-{technical}-{sequence}", sessionId=session_id)
    if row["receipt"]:
        row["receipt"].update(dataGenerationId=row["dataGenerationId"], businessRevision=row["businessRevision"])
        row["requestScope"] = f"G:{row['installationId']}:{row['dataGenerationId']}"
        row["requestKey"] = row["receipt"]["commandKey"] = row["eventKey"]
    data["auditEvents"].append(row)
    return row


def books(data, identity, kind, business, lines, *, player=None, game=None, effect="NONE", sequence=0):
    template = data["ledgerTransactions"][0]
    data["ledgerTransactions"].append({
        **template, "id": identity, "type": kind, "sessionId": game, "playerId": player,
        "businessRevision": business, "sequenceInCommit": sequence, "idempotencyKey": "r14c-" + identity,
        "cashEffectType": effect,
    })
    for offset, (entry, account, amount) in enumerate(lines):
        data["ledgerEntries"].append({"id": entry, "accountId": account, "transactionId": identity,
                                      "signedAmountCents": amount, "lineNumber": offset})


def live_image(denominations, *, state="IN_PROGRESS"):
    data, local = minimal_database()
    root = data["metadata"][0]
    game = session(data, 630, status=state)
    player = data["players"][0]["id"]
    participant = {"id": ident(637), "gameId": game["id"], "playerId": player, "playerNameSnapshot": "Żaneta",
                   "position": 0, "createdAt": TS, "status": "SELECTED", "removedAt": None}
    data["gameParticipants"].append(participant)
    scope = {"gameId": game["id"], "sessionId": game["sessionId"], "gameNumber": 1}
    audited(data, "SESSION_PLAYER_ADDED", 2, {"playerId": player, "participantId": participant["id"], "session": scope},
            player=player, session_id=game["sessionId"])
    colors = [color(650 + position, value) for position, value in enumerate(denominations)]
    version = {**synthesize(RECORDS["chipSets"]), "id": ident(640), "chipSetId": ident(641), "previousVersionId": None,
               "colors": colors}
    data["chipSets"] = [version]
    game.update(chipSetVersionId=version["id"], chipSetSnapshot={"chipSetId": version["chipSetId"],
                "chipSetVersionId": version["id"], "configurationHash": version["configurationHash"], "colors": colors},
                startedAt=TS if state == "IN_PROGRESS" else None, startingLimitCents=1000)
    root.update(businessRevision=2, technicalRevision=2, recoveryRevision=2)
    return data, local, game, participant, scope, version


def chip(data, identity, definition, route, kind, quantity, business, seq, *, player=None, game=None, intent=None):
    version = data["chipSets"][0]["id"]
    row = {**synthesize(RECORDS["chipMovements"]), "id": identity, "operationId": ident(670 + business),
           "movementKey": f"r14c-{identity}", "type": kind, "source": route[0], "destination": route[1], "quantity": quantity,
           "chipColorId": definition["colorId"], "chipSetVersionId": version, "denominationCents": definition["denominationCents"],
           "playerId": player, "sessionId": game, "operationIntentId": intent, "transactionId": None,
           "businessRevision": business, "sequenceInCommit": seq, "reversalOf": None}
    data["chipMovements"].append(row)
    return row


def b03_images():
    current, local, game, participant, scope, version = live_image([500])
    definition = version["colors"][0]
    chip(current, ident(680), definition, ("EXTERNAL", "AVAILABLE"), "INITIAL_STOCK", 10, 1, 0)
    control_id, batch, contexts, _, entries, transactions, movements = fixture()
    original_proof = batch["fundingProofs"][0]
    context = contexts[original_proof["participantId"]]
    root = current["metadata"][0]
    account_cash, account_reserve, account_pool = [row["id"] for row in current["accounts"]]
    member, player, game_id = participant["id"], participant["playerId"], game["sessionId"]
    inventory_id = original_proof["references"][0]["id"]
    inventory = {**synthesize(RECORDS["chipInventories"]), "id": inventory_id, "chipSetId": version["chipSetId"],
                 "chipSetVersionId": version["id"], "sessionId": game_id, "dataGenerationId": root["dataGenerationId"],
                 "businessRevision": 2, "actualCounts": None, "differences": None, "finalCounts": None, "completedAt": None,
                 "status": "PENDING"}
    current["chipInventories"].append(inventory)
    observed = {"observationId": ident(690), "countedAt": TS, "count": {"kind": "TOTAL", "totalCents": 2500},
                "expectedCashCents": 1000, "differenceCents": 1500, "reason": None,
                "businessRevision": 2, "technicalRevision": 3, "dataGenerationId": root["dataGenerationId"]}
    control = {**synthesize(RECORDS["cashReconciliations"]), "id": control_id, "sessionId": game_id,
               "trigger": "MANUAL", "businessRevision": 2, "dataGenerationId": root["dataGenerationId"],
               "status": "MISMATCH", "count": observed["count"], "expectedCashCents": 1000, "actualCashCents": 2500,
               "differenceCents": 1500, "causeCode": None, "resolutionType": None, "finalExpectedCashCents": None,
               "finalActualCashCents": None, "resolvedAt": None, "observations": [observed]}
    current["cashReconciliations"].append(control)
    audited(current, "CASH_COUNT_RECORDED", 3, {"controlId": control_id, "observationId": observed["observationId"],
            "actualCashCents": 2500, "differenceCents": 1500}, business=2, phase="NON_PHYSICAL", session_id=game_id)
    root.update(technicalRevision=3, recoveryRevision=3)
    root["safetyGates"].update(cashCheckRequired=True, locks=[{"lock": "CASH_MISMATCH", "reason": "Kontrola kasowa", "activatedAt": TS}])
    after = deepcopy(current)
    after["metadata"][0].update(businessRevision=4, technicalRevision=4, recoveryRevision=4)

    batch.update(fundingSessionId=game_id, technicalRevision=4, dataGenerationId=root["dataGenerationId"])
    for fact in batch["facts"]:
        fact["playerId"] = player
    original_proof.update(sessionId=game_id, participantId=member, playerId=player,
                          issuedChips=[{"colorId": definition["colorId"], "quantity": 3}])
    funding = batch["fundingEvents"][0]
    funding.update(playerId=player, issuedChips=original_proof["issuedChips"])
    booked = after["cashReconciliations"][0]
    booked.update(causeCode="CR03", resolutionEvidence=[batch], resolutionTransactionIds=batch["transactionIds"])
    remap_accounts = {ident(15): account_cash, ident(16): account_pool, ident(17): account_reserve}
    for seq, key in enumerate(transactions):
        lines = [(entry_id, remap_accounts[entry["accountId"]], entry["signedAmountCents"])
                 for entry_id, entry in entries.items() if entry["transactionId"] == key]
        books(after, key, "REBUY" if seq == 0 else "REFUND", 4, lines, player=player, game=game_id,
              effect="RECORD_CORRECTION", sequence=seq)
    chip(after, next(iter(movements)), definition, ("AVAILABLE", "IN_GAME"), "REBUY_ISSUE", 3, 4, 0,
         player=player, game=game_id)
    audited(after, "CASH_MISMATCH_RESOLVED", 4, {"stage": "RECORD_COMMITTED", "batchId": batch["batchId"],
            "observationId": observed["observationId"], "controlId": control_id}, phase="NON_PHYSICAL", session_id=game_id)
    audited(after, "REBUY_COMMITTED", 4, {"source": "CASH", "session": scope, "playerId": player, "fundingId": funding["fundingId"],
            "ledger": {"transactionIds": funding["transactionIds"], "balanceChanges": []},
            "chips": {"movementIds": funding["movementIds"], "quantityChanges": []}}, player=player, sequence=1, session_id=game_id)
    verified = VerifiedEvidence(reconstruction={batch["batchId"]: {member: replace(
        context, participant=member, player=player, session=game_id, chip_version=version["id"],
        denominations={definition["colorId"]: 500}, shipped_chips={definition["colorId"]: 3},
    )}})
    return current, after, local, verified


def chip_intent(data, operation, identity, game_id, player, movements, *, technical, payload_fields, business=None):
    """Build the active side of a chip intent with actual selected observations."""
    root = data["metadata"][0]
    payload = synthesize(next(branch for branch in DEFS["OperationPayload"]["oneOf"]
                              if branch["properties"]["kind"]["const"] == operation))
    payload.update(payload_fields)
    plan = deepcopy(EMPTY_EFFECT)
    observed = []
    for i, move in enumerate(movements):
        observation = {
            "observationMovementId": ident(710 + i), "kind": "UNPLANNED", "movementPlanId": None,
            "reason": "Ruch stwierdzony podczas recovery", "playerId": player,
            "colorId": move["chipColorId"], "chipSetVersionId": move["chipSetVersionId"],
            "denominationCents": move["denominationCents"], "quantity": move["quantity"],
            "source": move["source"], "destination": move["destination"],
        }
        observed.append(observation)
    reading = {**EMPTY_EFFECT, "observationId": ident(720), "observedAt": TS, "chipMovements": observed,
               "effect": "PARTIAL", "confirmedByOperator": True, "reason": "Ustalony skutek fizyczny",
               "dataGenerationId": root["dataGenerationId"], "technicalRevision": technical}
    scope = {"kind": "ORIGINAL", "intentId": identity}
    selected = [{"scope": scope, "observationId": reading["observationId"]}]
    intent = {**synthesize(RECORDS["operationIntents"]), "id": identity, "idempotencyKey": "r14c-" + identity,
              "operationType": operation, "sessionId": game_id, "playerId": player, "status": "RECOVERY_REQUIRED",
              "dataGenerationId": root["dataGenerationId"], "authorityEpoch": root["authorityEpoch"],
              "expectedBusinessRevision": root["businessRevision"] if business is None else business, "payload": payload,
              "plan": plan, "observations": [reading], "recoverySteps": [], "selectedObservations": selected,
              "resolutionEvidence": None, "committedTransactionIds": [], "committedMovementIds": [],
              "terminalFundingEvents": [], "fundingClosures": [], "resolutionType": None, "resolutionReason": None,
              "resolvedAt": None, "confirmedAt": None}
    intent["planHash"] = plan_hash(intent)
    data["operationIntents"].append(intent)
    root["activeOperationIntentId"] = identity
    return intent, reading


def close_chip_intent(intent, reading, movements, transactions=(), funds=()):
    transfers = [{"fact": {"observationId": reading["observationId"], "observationMovementId": fact["observationMovementId"]},
                  "quantity": fact["quantity"], "movementId": move["id"]}
                 for fact, move in zip(reading["chipMovements"], movements)]
    effects = {"ledgerTransactionIds": list(transactions), "chipMovementIds": [move["id"] for move in movements]}
    proof = {"selectedObservations": intent["selectedObservations"], "cashInCents": 0, "cashOutCents": 0,
             "cashCompensations": [], "chipCompensations": [], "cashAssignments": [], "chipAssignments": transfers,
             "cashSourceAllocations": [], **effects}
    intent.pop("activeSlot")
    intent.update(status="RESOLVED_PARTIAL", intentRevision=intent["intentRevision"] + 1, resolutionEvidence=proof,
                  terminalFundingEvents=list(funds), committedTransactionIds=effects["ledgerTransactionIds"],
                  committedMovementIds=effects["chipMovementIds"], resolutionType="COMMIT_PARTIAL", resolvedAt=TS)
    return [(reading["observationId"], fact["observationMovementId"]) for fact in reading["chipMovements"]]


def b05_images(*, adjustments=True):
    current, local, game, player_row, _, version = live_image([5, 10, 20])
    blue, red, gold = version["colors"]
    player, game_id, intent_id = player_row["playerId"], game["sessionId"], ident(730)
    for position, item in enumerate((blue, red, gold)):
        chip(current, ident(731 + position), item, ("EXTERNAL", "AVAILABLE"), "INITIAL_STOCK", 10, 1, position)
    chip(current, ident(734), blue, ("AVAILABLE", "IN_GAME"), "INITIAL_DEAL", 6, 2, 0,
         player=player, game=game_id)
    _, reserve, pool = [row["id"] for row in current["accounts"]]
    books(current, ident(735), "CARRY_IN", 2, [(ident(736), reserve, 30), (ident(737), pool, -30)], player=player, game=game_id)
    candidate = deepcopy(current)
    moves = [chip(candidate, ident(740 + n), item, route, "INVENTORY_ADJUSTMENT" if adjustments else kind, number, 4, n,
                  player=player, game=game_id, intent=intent_id)
             for n, (item, route, kind, number) in enumerate((
                 (blue, ("IN_GAME", "AVAILABLE"), "EXCHANGE_IN", 2),
                 (blue, ("IN_GAME", "AVAILABLE"), "EXCHANGE_IN", 4),
                 (red, ("AVAILABLE", "IN_GAME"), "EXCHANGE_OUT", 1),
                 (gold, ("AVAILABLE", "IN_GAME"), "EXCHANGE_OUT", 1),
             ))]
    intent, reading = chip_intent(current, "CHIP_EXCHANGE", intent_id, game_id, player, moves, technical=3,
                                  payload_fields={"sessionId": game_id, "playerId": player, "returned": [], "issued": []})
    root = current["metadata"][0]
    root.update(technicalRevision=3, recoveryRevision=3)
    root["safetyGates"].update(chipInventoryRequired=True, locks=[{
        "lock": "RECOVERY_REQUIRED", "reason": "Udokumentowane fakty wymagają weryfikacji", "activatedAt": TS,
    }])
    candidate["operationIntents"] = [deepcopy(intent)]
    keys = close_chip_intent(candidate["operationIntents"][0], reading, moves)
    active = candidate["metadata"][0]
    active.update(businessRevision=4, technicalRevision=4, recoveryRevision=4, activeOperationIntentId=None)
    audited(candidate, "INTENT_RESOLVED_PARTIAL", 4, {"intentId": intent_id}, intent=intent_id,
            phase="FINAL", session_id=game_id)
    audited(candidate, "CHIP_EXCHANGE_COMMITTED", 4, {"chips": {"movementIds": [row["id"] for row in moves],
            "quantityChanges": []}}, player=player, intent=intent_id, sequence=1, session_id=game_id)
    evidence = VerifiedEvidence(exchanges={intent_id: [{keys[0], keys[2]}, {keys[1], keys[3]}]})
    return current, candidate, local, evidence


def b04_images():
    current, local, game, participant, scope, version = live_image([5])
    item = version["colors"][0]
    player, game_id = participant["playerId"], game["sessionId"]
    chip(current, ident(790), item, ("EXTERNAL", "AVAILABLE"), "INITIAL_STOCK", 10, 1, 0)
    candidate = deepcopy(current)
    _, reserve, pool = [row["id"] for row in current["accounts"]]
    first = deepcopy(current)
    for n, amount in enumerate((5, 10)):
        technical = 3 + n
        tx_id, intent_id, funding_id = ident(800 + n), ident(810 + n), ident(820 + n)
        books(candidate, tx_id, "REBUY", technical, [(ident(830 + 2*n), reserve, amount),
              (ident(831 + 2*n), pool, -amount)], player=player, game=game_id)
        candidate["ledgerTransactions"][-1]["operationIntentId"] = intent_id
        move = chip(candidate, ident(840 + n), item, ("AVAILABLE", "IN_GAME"), "REBUY_ISSUE", amount // 5, technical, 0,
                    player=player, game=game_id, intent=intent_id)
        intent, reading = chip_intent(candidate, "REBUY", intent_id, game_id, player, [move], technical=technical,
                                      payload_fields={"sessionId": game_id, "playerId": player, "fundingId": funding_id,
                                                      "source": "RESERVE", "participantId": participant["id"]})
        # Distinct retained observation IDs can repeat across separate intents.
        funding = {"fundingId": funding_id, "playerId": player, "type": "REBUY", "cashReceivedCents": 0,
                   "cashReturnedCents": 0, "reserveUsedCents": amount, "allocatedCents": amount,
                   "cashAddedToReserveCents": 0, "issuedChips": [{"colorId": item["colorId"], "quantity": amount // 5}],
                   "transactionIds": [tx_id], "movementIds": [move["id"]], "confirmedAt": TS,
                   "operationIntentId": intent_id, "provenance": {"kind": "ORIGINAL"}}
        close_chip_intent(intent, reading, [move], [tx_id], [funding])
        root = candidate["metadata"][0]
        root.update(businessRevision=technical, technicalRevision=technical, recoveryRevision=technical,
                    activeOperationIntentId=None)
        audited(candidate, "INTENT_RESOLVED_PARTIAL", technical, {"intentId": intent_id}, intent=intent_id,
                phase="FINAL", session_id=game_id)
        audited(candidate, "REBUY_COMMITTED", technical, {"source": "RESERVE", "session": scope, "playerId": player,
                "fundingId": funding_id, "ledger": {"transactionIds": [tx_id], "balanceChanges": []},
                "chips": {"movementIds": [move["id"]], "quantityChanges": []}}, player=player, intent=intent_id,
                sequence=1, session_id=game_id)
        if n == 0:
            first = deepcopy(candidate)
    return first, candidate, local, None


COLD_CYCLE = """
from copy import deepcopy
import json
from pathlib import Path
import sqlite3
import sys
from uuid import UUID

import contracts
from backup import model_backup_errors, model_restore_funding_errors
from capacity import compact
from integrity import startup_errors

db_path, backup_path, target_path = sys.argv[1:]
request = json.loads(Path(target_path).read_text())
raw = Path(backup_path).read_bytes()
with sqlite3.connect(db_path) as db:
    stored = json.loads(db.execute("SELECT payload FROM images WHERE id = 'committed'").fetchone()[0])
    output = {"startup": list(startup_errors(compact(stored["data"]).encode(), stored["local"], "TEST")),
              "backup": list(model_backup_errors(raw, {1}, "TEST")),
              "restore": list(model_restore_funding_errors(raw, request["data"], request["local"],
                                                           request["transition"], {1}, "TEST"))}
    # Also inspect the proposed target from persisted bytes without installing
    # a denied restore into the test store.
    output["target_candidate"] = list(startup_errors(compact(request["data"]).encode(), request["local"], "TEST"))
    if not output["restore"]:
        db.execute("INSERT INTO images VALUES (?, ?)", ("main", compact(request)))

with sqlite3.connect(db_path) as db:
    main_row = db.execute("SELECT payload FROM images WHERE id = 'main'").fetchone()
    if main_row:
        installed = json.loads(main_row[0])
        main = installed["data"]["auditEvents"][-1]
        final = deepcopy(main)
        final_id = str(UUID(int=999991, version=4))
        root = installed["data"]["metadata"][0]
        local = installed["local"]
        local.update(context=root["transition"]["binding"]["to"], transition=None,
                     lastCompletedTransitionId=request["transition"], revision=local["revision"] + 1)
        root.update(transition=None, technicalRevision=root["technicalRevision"] + 1,
                    recoveryRevision=root["recoveryRevision"] + 1)
        final.pop("requestKey")
        final.pop("requestScope")
        final.update(id=final_id, eventKey="r14c-final", transitionIndexStage="FINAL", technicalRevision=root["technicalRevision"])
        final["payload"]["transitionStage"] = "FINAL"
        final["receipt"].update(transitionStage="FINAL", mainEventId=main["id"],
                                technicalRevision=root["technicalRevision"], recoveryRevision=root["recoveryRevision"])
        installed["data"]["auditEvents"].append(final)
        output["final"] = list(startup_errors(compact(installed["data"]).encode(), local, "TEST"))
        if not output["final"]:
            db.execute("INSERT INTO images VALUES (?, ?)", ("restored", compact(installed)))
    else:
        output["final"] = None
print(json.dumps(output))
"""

COLD_RESTART = """
import json
import sqlite3
import sys

import contracts
from capacity import compact
from integrity import startup_errors

with sqlite3.connect(sys.argv[1]) as db:
    row = db.execute("SELECT payload FROM images WHERE id = 'restored'").fetchone()
    if row:
        restored = json.loads(row[0])
        print(json.dumps(list(startup_errors(compact(restored["data"]).encode(), restored["local"], "TEST"))))
    else:
        print("null")
"""


def run_lifecycle(committed, local):
    """Persist exactly the admitted image, then start a separate Python process."""
    source, envelope, target, target_local, transition = restore_images(committed, local)
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        db_path, backup, target_path = (root / key for key in ("model.sqlite", "backup.json", "target.json"))
        raw_committed = compact({"data": committed, "local": local})
        with sqlite3.connect(db_path) as db:
            db.execute("CREATE TABLE images (id TEXT PRIMARY KEY, payload TEXT NOT NULL)")
            db.execute("INSERT INTO images VALUES (?, ?)", ("committed", raw_committed))
        # Package the bytes independently of the export verdict. A valid
        # transport checksum alone does not authorize backup or restore.
        backup.write_bytes(compact(envelope).encode())
        target_path.write_text(compact({"data": target, "local": target_local, "transition": transition}))
        options = {"cwd": ROOT / "tools/spec-validation", "capture_output": True, "text": True, "check": True, "timeout": 30}
        cycle = subprocess.run(
            [sys.executable, "-c", COLD_CYCLE, str(db_path), str(backup), str(target_path)], **options
        )
        restart = subprocess.run([sys.executable, "-c", COLD_RESTART, str(db_path)], **options)
        with sqlite3.connect(db_path) as db:
            stored = db.execute("SELECT payload FROM images WHERE id = 'committed'").fetchone()[0]
            applied = db.execute("SELECT payload FROM images WHERE id = 'restored'").fetchone()
            installed = json.loads(applied[0])["data"] if applied else target
    stages = {**json.loads(cycle.stdout), "restored_startup": json.loads(restart.stdout)}
    return stages, stored == raw_committed, bool(applied), source, installed


class LifecycleTests(unittest.TestCase):
    def assertColdDenial(self, builder, guard):
        current, candidate, local, verified = builder()
        self.assertEqual(list(check_database(current, local=local)), [])
        baseline = deepcopy((current, candidate))
        self.assertEqual(review_oracle_candidate(current, candidate, local=local, verified=verified), ("VALIDATED", candidate, ()))
        status, retained, findings = review_candidate(current, candidate, local=local)
        self.assertEqual(status, "REJECTED" if guard == "B03" else "RECOVERY_REQUIRED")
        self.assertIs(retained, current)
        self.assertTrue(all(guard in finding for finding in findings))
        self.assertEqual((current, candidate), baseline)
        results, unchanged, applied, source, target = run_lifecycle(candidate, local)
        for stage in ("startup", "backup", "restore", "target_candidate"):
            self.assertTrue(results[stage], stage)
            self.assertTrue(all(guard in issue for issue in results[stage]), (stage, results[stage]))
        self.assertTrue(unchanged)
        self.assertFalse(applied)
        self.assertIsNone(results["final"])
        self.assertIsNone(results["restored_startup"])
        self.assertNotEqual(source["dataGenerationId"], target["metadata"][0]["dataGenerationId"])
        self.assertTrue(target["metadata"][0]["safetyGates"]["cashCheckRequired"])
        self.assertTrue(target["metadata"][0]["safetyGates"]["chipInventoryRequired"])
        return current, candidate, local, verified

    def test_b03_oracle_accepts_but_restart_and_restore_have_no_physical_identity(self):
        current, candidate, local, verified = self.assertColdDenial(b03_images, "B03")
        source_batch = candidate["cashReconciliations"][0]["resolutionEvidence"][0]
        self.assertNotIn("physical_fact_identity", compact(source_batch))
        batch_id = source_batch["batchId"]
        participant, context = next(iter(verified.reconstruction[batch_id].items()))
        different = VerifiedEvidence(reconstruction={batch_id: {participant: replace(context, physical_fact_identity={})}})
        status, retained, findings = review_oracle_candidate(current, candidate, local=local, verified=different)
        self.assertEqual(status, "REJECTED")
        self.assertIs(retained, current)
        self.assertTrue(any("funding_fact_reuse_or_identity_unknown" in row for row in findings))

    def test_b04_separate_durable_links_pass_full_cold_lifecycle(self):
        current, candidate, local, _ = b04_images()
        self.assertEqual(list(check_database(current, local=local)), [])
        self.assertEqual(review_candidate(current, candidate, local=local), ("VALIDATED", candidate, ()))
        results, unchanged, applied, source, target = run_lifecycle(candidate, local)
        self.assertTrue(unchanged)
        self.assertTrue(applied)
        self.assertTrue(all(value == [] for value in results.values()), results)
        self.assertEqual(target["auditEvents"][-1]["receipt"]["transitionStage"], "FINAL")
        self.assertTrue(target["metadata"][0]["safetyGates"]["cashCheckRequired"])
        self.assertTrue(target["metadata"][0]["safetyGates"]["chipInventoryRequired"])
        for table in ("ledgerTransactions", "ledgerEntries", "operationIntents", "chipMovements"):
            self.assertEqual(source["data"][table], target[table])
        for intent in target["operationIntents"]:
            self.assertEqual(intent["terminalFundingEvents"][0]["transactionIds"], intent["committedTransactionIds"])

    def test_b05_oracle_accepts_but_cold_paths_have_no_exchange_boundary(self):
        current, candidate, local, verified = self.assertColdDenial(b05_images, "B05")
        intent_id, groups = next(iter(verified.exchanges.items()))
        inside = {fact["observationMovementId"]: fact["source"] for fact in candidate["operationIntents"][0]["observations"][0]["chipMovements"]}
        first, second = [sorted(group, key=lambda key: inside[key[1]]) for group in groups]
        crossed = VerifiedEvidence(exchanges={intent_id: [{first[0], second[1]}, {second[0], first[1]}]})
        status, retained, findings = review_oracle_candidate(current, candidate, local=local, verified=crossed)
        self.assertEqual(status, "RECOVERY_REQUIRED")
        self.assertIs(retained, current)
        self.assertTrue(retained["metadata"][0]["safetyGates"]["chipInventoryRequired"])
        self.assertTrue(any("exchange_boundary_unbalanced" in row for row in findings))

    def test_retained_interfaces_have_no_oracle_argument(self):
        for entry in (check_database, check_snapshot, startup_errors, model_backup_errors, model_restore_funding_errors):
            with self.subTest(entry=entry.__name__):
                self.assertNotIn("verified", inspect.signature(entry).parameters)
        self.assertNotIn("verified", inspect.signature(review_candidate).parameters)
        self.assertIn("verified", inspect.signature(review_oracle_candidate).parameters)

    def test_b05_documented_planned_exchange_can_survive_cold_restore(self):
        current, candidate, local, _ = b05_images(adjustments=False)
        for data in (current, candidate):
            intent = data["operationIntents"][0]
            moves = intent["observations"][0]["chipMovements"]
            for n, observed in enumerate(moves):
                fields = ("colorId", "chipSetVersionId", "denominationCents", "quantity", "source", "destination", "playerId")
                planned = {name: observed[name] for name in fields}
                planned["movementPlanId"] = ident(865 + n)
                if n == 0:
                    planned["quantity"] += 2
                if n == 2:
                    planned["quantity"] += 1
                observed.update(kind="PLANNED", movementPlanId=planned["movementPlanId"])
                intent["plan"]["chipMovements"].append(planned)
            intent["payload"]["returned"] = [{"colorId": moves[0]["colorId"], "quantity": 8}]
            intent["payload"]["issued"] = [{"colorId": moves[2]["colorId"], "quantity": 2},
                                        {"colorId": moves[3]["colorId"], "quantity": 1}]
            intent["planHash"] = plan_hash(intent)
        self.assertEqual(list(check_database(current, local=local)), [])
        self.assertEqual(review_candidate(current, candidate, local=local), ("VALIDATED", candidate, ()))
        results, unchanged, applied, source, target = run_lifecycle(candidate, local)
        self.assertTrue(unchanged)
        self.assertTrue(applied)
        self.assertTrue(all(value == [] for value in results.values()), results)
        self.assertEqual(source["data"]["operationIntents"], target["operationIntents"])

    def test_b04_shared_partition_verdict_survives_byte_roundtrip(self):
        from test_r14a_blockers import carry_image

        data, intent, proof, _ = carry_image()
        data["operationIntents"] = [{**intent, "resolutionEvidence": proof}]
        unique = deepcopy(data)
        sources = unique["gameRevisions"][0]["snapshot"]["fundingEvents"]
        sources[1].update(reserveUsedCents=0, cashReceivedCents=10)
        unique["ledgerEntries"][0]["signedAmountCents"] = 15
        del unique["ledgerEntries"][2]
        split = unique["operationIntents"][0]["resolutionEvidence"]["cashSourceAllocations"][1]
        split["amountCents"] = split["counterparts"][0]["amountCents"] = 10
        reader = """
import json
import sys
import contracts
from domain import INDEXES, same_index
from funding_partition import funding_partition_errors

output = []
for data in json.load(sys.stdin):
    indexes = {table: same_index(rows, INDEXES[table][0]) for table, rows in data.items() if table in INDEXES}
    output.append(list(funding_partition_errors(data, indexes)))
print(json.dumps(output))
"""
        rows = [data, unique]
        # Only the projection of tables read by this rule is used here, not a
        # complete second restore fixture for communal correction.
        for image in rows:
            image["metadata"] = []
        result = subprocess.run([sys.executable, "-c", reader], input=compact(rows), cwd=ROOT / "tools/spec-validation",
                                capture_output=True, text=True, check=True, timeout=30)
        ambiguous, admitted = json.loads(result.stdout)
        self.assertEqual(len(ambiguous), 1)
        self.assertEqual(ambiguous[0][2:4], ["B04", "AMBIGUOUS"])
        self.assertEqual(admitted, [])
