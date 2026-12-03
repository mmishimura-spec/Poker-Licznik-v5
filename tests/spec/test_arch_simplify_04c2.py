"""STANDARD restore specification witnesses on durable MAIN, LOCAL and NONE files."""

from collections import Counter
from copy import deepcopy
from dataclasses import replace
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from backup_evidence import read_import_source, session_start_backup_gate, settlement_coverage, verified_copy
from backup_policy import missing_required_copies
from capacity import CapacityResult, compact, limit_errors, measure, parse_strict, preflight
from capacity_evidence import StorageCut
from controls import CASH_DENOMINATIONS, CHIP_COLUMNS
from domain import check_database
from import_coordinator import (Coordinator, Cut, Gate, ImportQuote, STAGES, model_command_hash,
                                ordinary_finance_allowed, project, remaining_stages)
from integrity import domain_hash, ordinary_request
from schemas import DEFS, ROOT
from test_arch_simplify_04b import add_verified, ready_next_game, record, settlement_image, snapshot
from test_arch_simplify_04c1 import SQLiteStores, extent, pack, proposal_files, write
from test_funding import ident
from test_r12_integrity import request
from test_r14_history import restore_images
from test_r14c_lifecycle import audited, b04_images, books, chip, chip_intent, close_chip_intent
from test_r14d_durable_contracts import documented_exchange
from standard_controls import control_values
from test_structure import TS, synthesize
from versions import SUPPORTED_SCHEMA_VERSIONS as VERSIONS


def rebind(proposal, source, target, protected=None):
    raw = pack(source)
    digest = parse_strict(raw)["checksum"]
    binding = deepcopy(proposal.binding)
    if protected is not None:
        binding["protectedBranch"] = {key: protected["id" if key == "backupId" else key]
                                     for key in binding["protectedBranch"]}
    origin = source["data"]["metadata"][0]
    binding.update(sourceBackupId=source["backupId"], frozenChecksum=digest)
    authority = binding["to"]
    authority.update(databaseId=origin["databaseId"],
                     authorityEpoch=max(origin["authorityEpoch"], binding["from"]["authorityEpoch"]) + 1)
    authority["recoveryAuthorityBinding"].update(backupId=source["backupId"], checksum=digest)
    cmd = deepcopy(proposal.command)
    cmd["payload"].update(backupId=source["backupId"], checksum=digest)
    cmd["commandHash"] = binding["commandHash"] = model_command_hash(cmd)
    target["metadata"][0].update(authority, transition={"phase": "MAIN_COMMITTED", "binding": binding},
                                 activatedAt=None)
    event = target["auditEvents"][-1]
    event.update(installationId=authority["installationId"], authorityEpoch=authority["authorityEpoch"])
    event["payload"].update(sourceBackupId=source["backupId"], checksum=digest,
                            previousGenerationId=binding["from"]["dataGenerationId"],
                            previousBranchBackupId=binding["protectedBranch"]["backupId"] if binding["protectedBranch"] else None)
    event["receipt"].update(commandHash=cmd["commandHash"], requestGenerationId=binding["from"]["dataGenerationId"],
                            requestInstallationId=binding["from"]["installationId"])
    event["requestKey"] = binding["commandKey"]
    installation = binding["from"]["installationId"]
    generation = binding["from"]["dataGenerationId"]
    event["requestScope"] = f"G:{installation}:{generation}" if generation else f"B:{installation}"
    proposal.source_path.write_bytes(raw)
    return replace(proposal, command=cmd, binding=binding, main_image=target)


def active_image():
    data, local = settlement_image()
    _, original, _, _ = b04_images()
    # Select the actual two-participant prefix before settlement.
    data["games"] = original["games"]
    data["accounts"] = [original["accounts"][-1] if row["type"] == "GAME_POOL" else row for row in data["accounts"]]
    for name in ("gameRevisions", "cashReconciliations", "chipInventories"):
        data[name] = []
    data["operationIntents"] = data["operationIntents"][:2]
    data["auditEvents"] = [row for row in data["auditEvents"] if row["technicalRevision"] <= 4]
    data["ledgerTransactions"] = [row for row in data["ledgerTransactions"] if row["businessRevision"] <= 4]
    ids = {row["id"] for row in data["ledgerTransactions"]}
    data["ledgerEntries"] = [row for row in data["ledgerEntries"] if row["transactionId"] in ids]
    data["chipMovements"] = [row for row in data["chipMovements"] if row["businessRevision"] <= 4]
    data["metadata"] = original["metadata"]
    return data, local


def corrected_image():
    data, local = settlement_image()
    root = data["metadata"][0]
    prior = data["gameRevisions"][0]
    game = data["games"][0]
    revision, batch, reversal, payout = map(ident, range(17200, 17204))
    old = next(row for row in data["ledgerTransactions"] if row["type"] == "GAME_SETTLEMENT")
    lines = [row for row in data["ledgerEntries"] if row["transactionId"] == old["id"]]
    for txid, kind, amounts, offset in (
        (reversal, "REVERSAL", [-row["signedAmountCents"] for row in lines], 17210),
        (payout, "CORRECTION", [15, -10, -5], 17220),
    ):
        books(data, txid, kind, 6, [(ident(offset+i), row["accountId"], cents)
                                   for i, (row, cents) in enumerate(zip(lines, amounts, strict=True))],
              game=game["sessionId"], sequence=int(txid == payout))
        data["ledgerTransactions"][-1].update(revisionId=revision, correctionBatchId=batch, reason="Korekta wyniku")
    data["ledgerTransactions"][-2].update(reversalOf=old["id"], reversalKey=old["id"], cashEffectType="RECORD_CORRECTION")
    changed = deepcopy(prior)
    changed.update(id=revision, revisionNumber=2, previousRevisionId=prior["id"], correctionBatchId=batch,
                   reason="Korekta wyniku", revisionType="CORRECTION")
    snap = changed["snapshot"]
    participants = snap["participants"]
    participants[0]["finalChips"], participants[1]["finalChips"] = participants[1]["finalChips"], participants[0]["finalChips"]
    for row, cents in zip(participants, (10, 5), strict=True):
        row.update(finalValueCents=cents, netResultCents=cents-row["totalContributionCents"])
    snap["ledgerTransactionIds"] = sorted(payout if key == old["id"] else key for key in snap["ledgerTransactionIds"])
    changed["snapshotHash"] = domain_hash("GAME_SNAPSHOT", snap)
    data["gameRevisions"].append(changed)
    game.update(revisionNumber=2, currentRevisionId=revision)
    root.update(businessRevision=6, recoveryRevision=6, technicalRevision=8)

    def reference(row):
        return {"revisionId": row["id"], "revisionNumber": row["revisionNumber"], "snapshotHash": row["snapshotHash"]}

    audited(data, "CORRECTION_COMMITTED", 8, {
        "gameId": game["id"], "previousRevision": reference(prior), "newRevision": reference(changed),
        "mode": "RECORD_CORRECTION", "correctionBatchId": batch, "ledger": {
            "transactionIds": [reversal, payout], "balanceChanges": []},
        "chips": {"movementIds": [], "quantityChanges": []},
    }, business=6, phase="NON_PHYSICAL", session_id=game["sessionId"])
    return data, local


def cancelled_image():
    data, local = active_image()
    controls, _ = settlement_image()
    root = data["metadata"][0]
    game = data["games"][0]
    session_id = game["sessionId"]
    pool = next(row for row in data["accounts"] if row["type"] == "GAME_POOL")
    reserves = {row["ownerId"]: row["id"] for row in data["accounts"] if row["type"] == "PLAYER_RESERVE"}
    funds = [row["terminalFundingEvents"][0] for row in data["operationIntents"]]
    tx, intent = ident(17500), ident(17501)
    books(data, tx, "GAME_CANCELLATION", 5, [(ident(17502), pool["id"], 15)] + [
        (ident(17503+i), reserves[fund["playerId"]], -fund["allocatedCents"]) for i, fund in enumerate(funds)
    ], game=session_id)
    data["ledgerTransactions"][-1]["operationIntentId"] = intent
    color = data["chipSets"][0]["colors"][0]
    returned = chip(data, ident(17505), color, ("IN_GAME", "AVAILABLE"), "CANCELLATION_RETURN", 3, 5, 0,
                    game=session_id, intent=intent)
    closed, observation = chip_intent(data, "GAME_CANCELLATION", intent, session_id, None, [returned], technical=5,
                                      payload_fields={"sessionId": session_id, "gameId": game["id"],
                                      "returnedChips": [{"colorId": color["colorId"], "quantity": 3}],
                                      "refundChoices": [{"fundingId": fund["fundingId"], "action": "KEEP"} for fund in funds]})
    close_chip_intent(closed, observation, [returned], [tx])
    closures = [{"fundingId": fund["fundingId"], "action": "KEEP", "refundedCashCents": 0,
                 "transactionIds": [tx], "movementIds": [returned["id"]]} for fund in funds]
    closed["fundingClosures"] = closures
    for table in ("cashReconciliations", "chipInventories"):
        data[table] = controls[table]
    people = [{key: row[key] for key in ("id", "playerId", "playerNameSnapshot", "position", "status")}
              for row in data["gameParticipants"]]
    pool.update(status="CLOSED", closedAt=TS)
    root.update(activeGameId=None, activeOperationIntentId=None, businessRevision=5, recoveryRevision=7, technicalRevision=7)
    audited(data, "INTENT_RESOLVED_PARTIAL", 5, {"intentId": intent}, intent=intent, phase="FINAL", session_id=session_id)
    audited(data, "SESSION_CANCELLED", 5, {"sessionId": session_id, "formerGameId": game["id"],
            "gameNumber": 1, "participants": people, "transactionIds": [tx], "movementIds": [returned["id"]],
            "closedPoolBalanceCents": 0, "cashReconciliationId": data["cashReconciliations"][0]["id"],
            "chipInventoryId": data["chipInventories"][0]["id"], "numberReleased": True,
            "reason": "Anulowanie gry", "fundingClosures": closures}, business=5, intent=intent,
            session_id=session_id, sequence=1)
    data["auditEvents"].extend(event for event in controls["auditEvents"] if event["technicalRevision"] >= 6)
    data["games"] = []
    data["gameParticipants"] = []
    return data, local


def measure_cut(before, after, source, proposal, *, stage, reserve, copies=(), candidate=0):
    image = extent(after, source)
    metrics = measure(image or {"data": after.main})
    rows = {name: [len(compact(row).encode()) for row in table] for name, table in after.main.items()}
    coexisting = len(compact(before.main).encode()) if stage == "main_committed" and before.root else 0
    main = len(compact(after.main).encode())
    local = len(compact(after.local).encode())
    staging = proposal.source_path.stat().st_size if proposal.source_path else 0
    protection = proposal.protected_path.stat().st_size if proposal.protected_path else 0
    storage = StorageCut(main + coexisting, staging, 0, local + protection, copies, candidate, reserve)
    return metrics, {
        "stage": stage, "records": metrics.count, "depth": metrics.depth if image else None,
        "maxRecordBytes": max((value for table in rows.values() for value in table), default=0),
        "recordBytesByTable": {key: {"count": len(sizes), "max": max(sizes, default=0), "total": sum(sizes)}
                               for key, sizes in rows.items()},
        "payloadBytes": metrics.payload_bytes if image else None, "noneBytes": metrics.none_bytes if image else None,
        "rootBytes": len(compact(after.root).encode()) if after.root else 0, "localBytes": local,
        "mainBytes": main, "oldCoexistingMainBytes": coexisting, "stagingFileBytes": staging,
        "protectedFileBytes": protection, "recoveryReserveBytes": reserve, "retainedLocalFilesBytes": list(copies),
        "candidateFileBytes": candidate, "requiredBytes": storage.bytes_required(),
        "mainSHA256": sha256(compact(after.main).encode()).hexdigest(),
        "localSHA256": sha256(compact(after.local).encode()).hexdigest(),
    }


def plan(before, proposal, **allocation):
    if proposal.activation:
        source = snapshot(before.main, before.local)
    else:
        source, _ = read_import_source(proposal.source_path.read_bytes(), "STANDARD", VERSIONS,
                                       before.local["context"]["environment"])
    initial = before
    metrics, sizes, images = {}, {}, {}
    for step in remaining_stages(before, proposal):
        after, _ = project(before, proposal, step, VERSIONS)
        metrics[step], sizes[step] = measure_cut(before, after, source, proposal, stage=step, **allocation)
        images[step] = after
        before = after
    return initial.stamp(), metrics, sizes, images


def quote(proposal, planned, quota, *, current=None, omit=None):
    stamp, metrics, sizes, _ = planned
    supplied = {key: value for key, value in metrics.items() if key != omit}
    required = max(item["requiredBytes"] for item in sizes.values())
    result = preflight(stamp[0], current or stamp[0], sizes, supplied, quota, required)
    return ImportQuote(stamp, proposal.capacity_identity(), result)


def control_cut(cut, *, cash_delta=0, chip_delta=0, omitted=False, cash_only=False):
    """Build durable independent observations and their existing audit owners."""
    result = deepcopy(cut)
    data, root = result.main, result.root
    version = data["chipSets"][0]
    game = next(row for row in data["games"] if row["id"] == root["activeGameId"])
    session_id = game["sessionId"]
    cash, stock = control_values(data, version)
    b, t = root["businessRevision"], root["technicalRevision"] + 1
    generation = root["dataGenerationId"]
    cash_id, cash_obs, inv_id, inv_obs = map(ident, range(17400, 17404))
    context = {"technicalRevision": t, "businessRevision": b, "dataGenerationId": generation}
    actual_cash = cash + cash_delta
    count = {"kind": "DENOMINATIONS", "totalCents": actual_cash, "denominations": [
        {"denominationCents": denomination, "quantity": actual_cash if denomination == 1 else 0}
        for denomination in CASH_DENOMINATIONS]}
    data["cashReconciliations"].append({
        "id": cash_id, "sessionId": session_id, "trigger": "RESTORE",
        "businessRevision": b, "dataGenerationId": generation, "expectedCashCents": cash,
        "actualCashCents": actual_cash, "differenceCents": cash_delta, "count": count,
        "status": "MISMATCH" if cash_delta else "MATCHED", "causeCode": None, "reason": None,
        "resolutionType": None, "resolutionTransactionIds": [], "operationIntentIds": [], "resolutionEvidence": [],
        "finalExpectedCashCents": None if cash_delta else cash, "finalActualCashCents": None if cash_delta else cash,
        "createdAt": TS, "resolvedAt": None if cash_delta else TS,
        "observations": [{"observationId": cash_obs, "countedAt": TS, "count": count, "expectedCashCents": cash,
                          "differenceCents": cash_delta, "reason": None, **context}],
    })
    audited(data, "CASH_COUNT_RECORDED", t, {"controlId": cash_id, "observationId": cash_obs,
            "actualCashCents": actual_cash, "differenceCents": cash_delta},
            business=b, phase="NON_PHYSICAL", session_id=session_id)
    if not cash_delta:
        audited(data, "CASH_RECONCILIATION_COMPLETED", t, {"controlId": cash_id, "finalExpectedCashCents": cash,
                "finalActualCashCents": cash}, business=b, sequence=1, session_id=session_id)
    root["safetyGates"]["cashCheckRequired"] = bool(cash_delta)
    root.update(technicalRevision=t, recoveryRevision=root["recoveryRevision"]+1)
    if cash_only:
        return result

    t += 1
    context["technicalRevision"] = t
    expected = [{"colorId": color, **dict(zip(CHIP_COLUMNS, quantities, strict=True))}
                for color, quantities in stock.items()]
    if omitted:
        expected = expected[:-1]
    observed = deepcopy(expected)
    if chip_delta:
        color = next(row for row in observed if row["inGame"] >= chip_delta)
        color["inGame"] -= chip_delta
        color["available"] += chip_delta
    differences = [{"colorId": row["colorId"], **{key: row[key]-wanted[key] for key in CHIP_COLUMNS}}
                   for row, wanted in zip(observed, expected, strict=True)]
    data["chipInventories"].append({
        "id": inv_id, "chipSetId": version["chipSetId"], "chipSetVersionId": version["id"], "sessionId": session_id,
        "trigger": "RESTORE", "businessRevision": b, "dataGenerationId": generation,
        "expectedCounts": expected, "actualCounts": observed, "differences": differences,
        "finalCounts": None if chip_delta else observed, "status": "MISMATCH" if chip_delta else "MATCHED",
        "causeCodes": [], "reason": None, "movementIds": [], "operationIntentIds": [],
        "createdAt": TS, "completedAt": None if chip_delta else TS,
        "observations": [{"observationId": inv_obs, "countedAt": TS, "counts": observed, "expectedCounts": expected,
                          "chipSetVersionId": version["id"], "reason": None, **context}],
    })
    audited(data, "CHIP_INVENTORY_COUNT_RECORDED", t, {"inventoryId": inv_id, "observationId": inv_obs},
            business=b, phase="NON_PHYSICAL", session_id=session_id)
    if not chip_delta:
        audited(data, "CHIP_INVENTORY_COMPLETED", t, {"inventoryId": inv_id, "observationId": inv_obs},
                business=b, sequence=1, session_id=session_id)
    root["safetyGates"]["chipInventoryRequired"] = bool(chip_delta)
    root.update(technicalRevision=t, recoveryRevision=root["recoveryRevision"]+1)
    return result


def activation_proposal(cut, restore):
    root, local = cut.root, cut.local
    cmd = request(cut.main, {"type": "TRANSFER_ACTIVATE", "mode": "STANDARD",
                  "restoreId": restore.binding["transitionId"], "backupId": restore.binding["sourceBackupId"],
                  "cashReconciliationId": ident(17400), "chipInventoryId": ident(17402), "confirmed": True})
    cmd.update(commandId=ident(17406), idempotencyKey="04c2-activate")
    cmd["commandHash"] = model_command_hash(cmd)
    binding = {**deepcopy(restore.binding), "kind": "ACTIVATE", "transitionId": ident(17407),
               "commandId": cmd["commandId"], "commandKey": cmd["idempotencyKey"], "commandHash": cmd["commandHash"],
               "from": local["context"], "to": {**local["context"], "authorityStatus": "ACTIVE",
               "recoveryAuthorityBinding": None}, "acceptedLocalRevision": None, "protectedBranch": None}
    target = deepcopy(cut.main)
    revision = root["technicalRevision"] + 2
    payload = {key: value for key, value in cmd["payload"].items() if key != "type"}
    payload.update(transitionId=binding["transitionId"], transitionStage="MAIN_COMMITTED",
                   newGenerationId=root["dataGenerationId"], checksum=binding["frozenChecksum"])
    event = audited(target, "DEVICE_ACTIVATED", revision, payload, business=root["businessRevision"])
    event.update(transitionIndexId=binding["transitionId"], transitionIndexStage="MAIN_COMMITTED",
                 requestKey=binding["commandKey"], requestScope=f"G:{root['installationId']}:{root['dataGenerationId']}")
    event["receipt"] = {**synthesize(DEFS["MainTransitionReceipt"]), "commandId": binding["commandId"],
                        "commandKey": binding["commandKey"], "commandHash": binding["commandHash"],
                        "transitionId": binding["transitionId"], "requestInstallationId": root["installationId"],
                        "requestGenerationId": root["dataGenerationId"], "committedGenerationId": root["dataGenerationId"],
                        "businessRevision": root["businessRevision"], "technicalRevision": revision,
                        "recoveryRevision": root["recoveryRevision"] + 2}
    return replace(restore, binding=binding, command=cmd, main_image=target, source_path=None, protected_path=None,
                   final_event_id=ident(17408))


class StandardTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)

    def install(self, *, empty=False, source_factory=None, kind="EXTERNAL", older=False, current_source=False):
        self.initial, self.proposal = proposal_files(self.directory, empty=empty)
        if current_source:
            source, _, target, _, _ = restore_images(self.initial.main, self.initial.local)
        elif source_factory:
            main, local = source_factory()
            source, _, target, _, _ = restore_images(main, local)
        else:
            source, _ = read_import_source(self.proposal.source_path.read_bytes(), "STANDARD", VERSIONS, "TEST")
            target = deepcopy(self.proposal.main_image)
        source.update(backupType=kind)
        if empty:
            # Use a recipient distinct from the original installation.
            self.initial.local["context"]["installationId"] = ident(17256)
            self.proposal.binding["from"]["installationId"] = ident(17256)
            self.proposal.binding["to"]["installationId"] = ident(17256)
            self.proposal.command["authority"]["installationId"] = ident(17256)
        self.proposal = rebind(self.proposal, source, target)
        if current_source:
            raw = self.proposal.source_path.read_bytes()
            history = record(source, raw)
            add_verified(self.initial.main, history)
            self.proposal.protected_path.write_bytes(raw)
            self.proposal = rebind(self.proposal, source, target, history)
        if older:
            # A legal rename advances the source installation after the frozen point.
            current = deepcopy(self.initial)
            player = current.main["players"][0]
            player.update(displayName="Anna", normalizedName="anna", revision=player["revision"]+1)
            r, t = current.root["recoveryRevision"]+1, current.root["technicalRevision"]+1
            current.root.update(businessRevision=2, recoveryRevision=r, technicalRevision=t)
            entry = audited(current.main, "PLAYER_RENAMED", t, {
                "playerId": player["id"], "previousName": "Żaneta", "newName": "Anna",
            }, business=2, player=player["id"], phase="NON_PHYSICAL")
            entry["receipt"]["recoveryRevision"] = r
            protection = snapshot(current.main, current.local, identity=17250)
            raw = pack(protection)
            history = record(protection, raw)
            add_verified(current.main, history)
            self.proposal.protected_path.write_bytes(raw)
            cmd = deepcopy(self.proposal.command)
            cmd["revisions"]["expectedBusinessRevision"] = 2
            self.proposal = rebind(replace(self.proposal, command=cmd), source, target, history)
            self.initial = current
        self.source = source
        self.store = SQLiteStores(self.directory, self.initial)
        self.gate = Gate()
        self.coordinator = Coordinator(self.store, self.gate, VERSIONS)
        return source

    def advance(self, step, *, bound=None, expected=None, proposal=None):
        before = self.store.read()
        proposal = proposal or self.proposal
        if bound is None and step in STAGES:
            bound = ImportQuote(before.stamp(), proposal.capacity_identity(), CapacityResult("PASS", ()))
        with self.gate.hold() as token:
            return self.coordinator.advance(proposal, step, token=token, expected=expected or before.stamp(), quote=bound)

    def deny(self, step, reason, **arguments):
        before = self.store.bytes()
        with self.assertRaisesRegex((ValueError, FileNotFoundError), reason):
            self.advance(step, **arguments)
        self.assertEqual(self.store.bytes(), before)

    def assert_restored(self, after, *, final=True):
        self.assertEqual(list(check_database(after.main, local=after.local)), [])
        self.assertEqual(set(after.main), set(self.source["data"]))
        self.assertEqual(len(after.main), 19)
        for name, original in self.source["data"].items():
            if name in {"metadata", "auditEvents"}:
                continue
            expected = deepcopy(original)
            if name in {"gameDrafts", "settings"}:
                for row in expected:
                    row["lastWrite"] = None
            self.assertEqual(after.main[name], expected, name)
        original = self.source["data"]["auditEvents"]
        self.assertEqual(after.main["auditEvents"][:len(original)], original)
        added = after.main["auditEvents"][len(original):]
        for record_ in added:
            self.assertEqual(record_["payload"]["action"], "RESTORE_COMPLETED")
        self.assertEqual([row["transitionIndexStage"] for row in added], ["MAIN_COMMITTED", "FINAL"] if final else ["MAIN_COMMITTED"])
        self.assertEqual(after.root["authorityStatus"], "RECOVERY_PENDING")
        self.assertEqual(after.root["installationId"], self.initial.local["context"]["installationId"])
        self.assertNotEqual(after.root["dataGenerationId"], self.source["dataGenerationId"])
        self.assertNotEqual(after.root["dataGenerationId"], self.initial.local["context"]["dataGenerationId"])
        self.assertGreater(after.root["authorityEpoch"], max(self.initial.local["context"]["authorityEpoch"],
                                 self.source["data"]["metadata"][0]["authorityEpoch"]))
        self.assertEqual(after.root["lastRestoreId"], self.proposal.binding["transitionId"])
        self.assertEqual(after.root["businessRevision"], self.source["businessRevision"])
        self.assertIsNone(after.root["lease"])
        self.assertIsNone(after.root["lastWrite"])
        self.assertEqual(after.root["writerFencingToken"], 0)
        self.assertEqual(after.root["safetyGates"], {"cashCheckRequired": True, "chipInventoryRequired": True, "locks": []})
        for key in ("databaseId", "environment", "schemaVersion", "nextGameNumber", "activeGameId", "activeDraftId",
                    "activeOperationIntentId"):
            self.assertEqual(after.root[key], self.source["data"]["metadata"][0][key])
        if final:
            self.assertEqual(after.local["context"], self.proposal.binding["to"])
            self.assertIsNone(after.root["transition"])
            self.assertIsNone(after.local["transition"])
            self.assertEqual(added[1]["receipt"]["mainEventId"], added[0]["id"])
        self.assertFalse(ordinary_finance_allowed(after))
        return {name: {"sourceCount": len(rows), "targetCount": len(after.main[name]),
                       "sourceSHA256": domain_hash("RESTORE_TABLE", rows),
                       "targetSHA256": domain_hash("RESTORE_TABLE", after.main[name])}
                for name, rows in self.source["data"].items()}

    def cold_read(self):
        script = """
import json
from pathlib import Path
import sys
from test_arch_simplify_04c1 import SQLiteStores
state = SQLiteStores(Path(sys.argv[1])).read()
print(json.dumps([state.main, state.local]))
"""
        result = subprocess.check_output([sys.executable, "-B", "-c", script, str(self.directory)], cwd=ROOT,
                                         env={"PYTHONPATH": "tools/spec-validation:tests/spec"}, text=True)
        return Cut(*json.loads(result))

    def resume_in_new_process(self, step, space, reserve):
        path = self.directory / "resume.json"
        path.write_text(compact({
            "command": self.proposal.command, "binding": self.proposal.binding, "main_image": self.proposal.main_image,
            "source_path": str(self.proposal.source_path), "protected_path": str(self.proposal.protected_path),
            "final_event_id": self.proposal.final_event_id, "started_event_id": self.proposal.started_event_id,
        }), encoding="utf-8")
        script = """
from pathlib import Path
import sys
from test_arch_simplify_04c2 import Coordinator, Gate, SQLiteStores, VERSIONS, parse_strict, plan, quote
from import_coordinator import Proposal
path = Path(sys.argv[1])
document = parse_strict(path.read_bytes())
for name in "source_path", "protected_path":
    document[name] = Path(document[name])
proposal = Proposal(**document)
store = SQLiteStores(path.parent)
cut = store.read()
gate = Gate()
planned = plan(cut, proposal, reserve=int(sys.argv[4]))
with gate.hold() as token:
    Coordinator(store, gate, VERSIONS).advance(proposal, sys.argv[2], expected=cut.stamp(), token=token,
                                               quote=quote(proposal, planned, int(sys.argv[3])))
"""
        subprocess.run([sys.executable, "-B", "-c", script, str(path), step, str(space), str(reserve)], check=True,
                       cwd=ROOT, env={"PYTHONPATH": "tools/spec-validation:tests/spec"})

    def run_restore(self, *, restart=False):
        before = self.store.read()
        initial_files = {"sqliteMainFileBytes": self.store.main_path.stat().st_size,
                         "sqliteLocalFileBytes": self.store.local_path.stat().st_size}
        stages = remaining_stages(before, self.proposal)
        projected = plan(before, self.proposal, reserve=0)
        final = projected[3]["final"]
        # Model a terminal reserve with the actual largest serialized cut still needed after MAIN.
        terminal = max((projected for key, projected in projected[3].items()
                        if key in {"local_committed", "final"}),
                       key=lambda item: len(compact(item.main).encode()) + len(compact(item.local).encode()))
        reserve_raw = compact({"main": terminal.main, "local": terminal.local}).encode()
        reserve = write(self.directory / "reserved.json", reserve_raw).stat().st_size
        allocation = {"reserve": reserve}
        measured = (projected[0], projected[1], {
            step: {**size, "requiredBytes": size["requiredBytes"] + reserve, "recoveryReserveBytes": reserve}
            for step, size in projected[2].items()
        }, projected[3])
        source_metrics = measure(self.source)
        self.assertEqual(limit_errors(source_metrics), [])
        self.assertEqual(source_metrics.none_bytes, self.proposal.source_path.stat().st_size)
        self.assertEqual(len(measured[2]), len(stages))
        self.assertEqual(set(measured[2]), set(stages))
        for step in stages:
            current = self.store.read()
            if step == "main_committed":
                planned = plan(current, self.proposal, **allocation)
            else:
                pending = stages[stages.index(step):]
                planned = (current.stamp(), *({key: table[key] for key in pending} for table in measured[1:]))
            need = max(row["requiredBytes"] for row in planned[2].values())
            admitted = quote(self.proposal, planned, need)
            self.assertEqual(admitted.result.status, "PASS")
            if step in {stages[0], "main_committed", "local_committed"}:
                for value, status in ((need-1, "BLOCKED"), (None, "RESTRICTED")):
                    denied = quote(self.proposal, planned, value)
                    self.assertEqual(denied.result.status, status)
                    self.deny(step, "capacity_not_admitted", bound=denied)
                stale = quote(self.proposal, planned, need, current=replace(current.stamp()[0], technical=999))
                self.deny(step, "capacity_not_admitted", bound=stale)
                incomplete = quote(self.proposal, planned, need, omit=step)
                self.deny(step, "capacity_not_admitted", bound=incomplete)
            if restart and step == "local_committed":
                self.resume_in_new_process(step, need, reserve)
            else:
                self.advance(step, bound=admitted)
            committed = self.store.read()
            self.assertEqual(committed, planned[3][step])
            measured[2][step]["sqliteMainFileBytes"] = self.store.main_path.stat().st_size
            measured[2][step]["sqliteLocalFileBytes"] = self.store.local_path.stat().st_size
            if step == "main_committed":
                self.assertEqual(committed, self.cold_read())
                self.assert_restored(committed, final=False)
                if self.proposal.protected_path:
                    row = self.initial.main["backupHistory"][-1]
                    self.assertIsNotNone(verified_copy(row, self.proposal.protected_path.read_bytes(), VERSIONS, "TEST"))
            elif step in {"root_prepared", "local_prepared"}:
                for name in self.initial.main.keys() - {"metadata", "auditEvents"}:
                    self.assertEqual(committed.main[name], self.initial.main[name], name)
        actual = self.cold_read()
        self.assertEqual(actual, final)
        reservation = self.directory / "reserved.json"
        with reservation.open("r+b") as output:
            output.write(reserve_raw)
            output.truncate()
        self.assertEqual(reservation.stat().st_size, reserve)
        self.assertEqual(parse_strict(reservation.read_bytes()), {"main": terminal.main, "local": terminal.local})
        tables = self.assert_restored(actual)
        persisted = self.store.bytes()
        self.assertEqual(self.advance("read_final")["transitionStage"], "FINAL")
        self.assertEqual(self.store.bytes(), persisted)
        self.import_measurements = {
            "initial": {**measure_cut(before, before, self.source, self.proposal, stage="before", **allocation)[1],
                        **initial_files},
            "importCuts": measured[2], "source": source_metrics._asdict(), "tableComparison": tables,
            "reservedTerminalSHA256": sha256(reserve_raw).hexdigest(), "resumedInNewProcess": restart,
        }
        return actual

    def test_empty_external_and_model_quota(self):
        self.install(empty=True)
        self.assertTrue(all(not table for table in self.initial.main.values()))
        self.assertIsNone(self.proposal.protected_path)
        self.assertIsNone(self.proposal.binding["protectedBranch"])
        self.deny("root_prepared", "invalid_transition_order")
        self.run_restore()

    def test_replace_with_current_local_and_five_plus_one(self):
        self.install(kind="LOCAL", current_source=True)
        cuts = []
        for i in range(4):
            copy = {**self.source, "backupId": ident(17600+i)}
            path = write(self.directory/f"rotation-{i}.none", pack(copy))
            self.assertEqual(read_import_source(path.read_bytes(), "STANDARD", VERSIONS, "TEST")[0], copy)
            cuts.append(path.stat().st_size)
        self.run_restore()
        # A separate rotation cut. The protected LOCAL occupies one of the
        # four retained local slots (3 operational and 1 settlement); its bytes are counted once.
        before = self.initial
        size = measure_cut(before, before, self.source, self.proposal, stage="before", reserve=0,
                           copies=tuple(cuts[:3]), candidate=cuts[3])[1]
        size["retainedIncludesProtection"] = True
        self.assertEqual(len(size["retainedLocalFilesBytes"])+1, 4)
        self.assertEqual(size["requiredBytes"] - self.import_measurements["initial"]["requiredBytes"]
                         + self.import_measurements["initial"]["recoveryReserveBytes"], sum(cuts[:4]))
        self.import_measurements["conditionalFourPlusOne"] = size

    def test_replace_with_current_external(self):
        self.install(current_source=True)
        self.run_restore(restart=True)

    def test_replace_with_older_stable_external(self):
        self.install(older=True, current_source=True)
        self.assertLess(self.source["businessRevision"], self.initial.root["businessRevision"])
        self.assertLess(self.source["recoveryRevision"], self.initial.root["recoveryRevision"])
        self.run_restore()

    def test_active_two_participants_and_individual_obligations(self):
        self.install(source_factory=active_image, kind="LOCAL")
        before = self.store.read()
        for step in STAGES[:2]:
            self.advance(step)
        prepared = self.store.read()
        tampered = deepcopy(self.proposal.main_image)
        funds = [row["terminalFundingEvents"][0] for row in tampered["operationIntents"]]
        funds[0]["playerId"], funds[1]["playerId"] = funds[1]["playerId"], funds[0]["playerId"]
        self.assertEqual(sum(fund["allocatedCents"] for fund in funds), 15)
        self.deny("main_committed", "funding|DBI", proposal=replace(self.proposal, main_image=tampered))
        # Replay the successful path on its original seed to capture all cuts.
        other = self.directory / "measured"
        other.mkdir()
        self.store = self.coordinator.store = SQLiteStores(other, before)
        self.directory = other
        after = self.run_restore()
        self.assertEqual(prepared.main["ledgerEntries"], before.main["ledgerEntries"])
        self.assertEqual(after.main["games"][0]["status"], "IN_PROGRESS")
        fund = {row["playerId"]: row["terminalFundingEvents"][0]["allocatedCents"] for row in after.main["operationIntents"]}
        self.assertEqual(fund, {ident(1): 5, ident(9501): 10})
        balances = Counter()
        for row in after.main["ledgerEntries"]:
            balances[row["accountId"]] += row["signedAmountCents"]
        self.assertEqual({row["ownerId"]: -balances[row["id"]] for row in after.main["accounts"]
                          if row["type"] == "PLAYER_RESERVE"}, {ident(1): 995, ident(9501): 990})
        self.assertEqual([-balances[row["id"]] for row in after.main["accounts"] if row["type"] == "GAME_POOL"], [15])

    def test_dec558_two_documented_exchange_boundaries(self):
        def source():
            _, data, local = documented_exchange()
            return data, local

        self.install(source_factory=source)
        after = self.run_restore()
        proof = after.main["operationIntents"][0]["observations"][0]["exchangeBoundaries"]
        self.assertEqual([row["exchangeId"] for row in proof], [ident(891), ident(892)])

    def test_completed_and_corrected_image(self):
        self.install(source_factory=corrected_image)
        after = self.run_restore()
        self.assertEqual(len(after.main["gameRevisions"]), 2)
        self.assertEqual(after.main["games"][0]["status"], "COMPLETED")
        self.assertEqual([row["type"] for row in after.main["ledgerTransactions"][-2:]], ["REVERSAL", "CORRECTION"])

    def test_ineligible_targets_and_false_empty(self):
        self.install()
        for status in ("RETIRED", "TRANSFER_PENDING", "RECOVERY_PENDING"):
            with self.subTest(status=status):
                before = self.store.read()
                after = deepcopy(before)
                destination = after.local["context"]
                destination.update(authorityStatus=status)
                if status in {"RETIRED", "TRANSFER_PENDING"}:
                    destination["transferId"] = ident(17304)
                    if status == "RETIRED":
                        after.local.update(retiredTransferId=ident(17304), retiredBackupId=ident(17305), retiredChecksum="e"*64)
                    else:
                        from test_r14d_durable_contracts import transfer_images
                        frozen, _, _, _ = transfer_images()
                        row = parse_strict(frozen["payload"].encode())["data"]["deviceTransfers"][0]
                        destination["transferId"] = row["id"]
                        after.main["deviceTransfers"] = [row]
                else:
                    destination.update(recoveryAuthorityBinding={
                        "reason": "RESTORE", "restoreId": ident(17306), "backupId": ident(17307),
                        "checksum": "e"*64, "newGenerationId": after.root["dataGenerationId"],
                    })
                after.root.update(destination)
                self.store.compare_and_commit(before, Cut(after.main, before.local))
                self.store.compare_and_commit(Cut(after.main, before.local), after)
                changed = replace(self.proposal, binding={**self.proposal.binding, "from": destination})
                self.deny("root_prepared", "authority_denied|DBI", proposal=changed)
                self.store.compare_and_commit(after, Cut(after.main, before.local))
                self.store.compare_and_commit(Cut(after.main, before.local), before)

        sub = self.directory / "bootstrap"
        sub.mkdir()
        empty, bootstrap = proposal_files(sub, empty=True)
        stray = deepcopy(empty)
        stray.main["players"] = deepcopy(self.initial.main["players"])
        self.store = self.coordinator.store = SQLiteStores(sub, stray)
        self.deny("local_prepared", "DBI-01", proposal=bootstrap)

    def test_wrong_environment_wire_versions_nonterminal_and_unstable_sources(self):
        self.install()
        original = self.proposal.source_path.read_bytes()
        wire = parse_strict(original)
        pending, _, local = documented_exchange()
        prod = deepcopy(self.source)
        prod["environment"] = prod["data"]["metadata"][0]["environment"] = "PROD"
        prod["data"]["metadata"][0]["activeBuild"]["environment"] = "PROD"
        self.assertEqual(read_import_source(pack(prod), "STANDARD", VERSIONS, "PROD")[0], prod)
        cases = {
            "nonterminal": (pack(snapshot(pending, local)), "unstable_backup_(intent|incomplete_operation|controls)"),
            "wrong_environment": (pack(prod), "DBI-26|environment"),
            "unknown_protocol": (compact({**wire, "backupVersion": 2}).encode(), "UNKNOWN_CONTRACT_VERSION|VALIDATION_FAILED"),
        }
        future = deepcopy(self.source)
        future["schemaVersion"] = future["data"]["metadata"][0]["schemaVersion"] = 2
        cases["unknown_schema"] = (pack(future), "unknown_schema|schema|SCHEMA|VERSION")
        unstable = deepcopy(self.source)
        unstable["data"]["metadata"][0]["safetyGates"]["cashCheckRequired"] = True
        cases["unfinished_control"] = (pack(unstable), "unstable_backup_controls")
        for label, (raw, error) in cases.items():
            with self.subTest(label=label):
                self.proposal.source_path.write_bytes(raw)
                self.deny("root_prepared", error)
        self.proposal.source_path.write_bytes(original)

    def test_protection_readback_corruption_and_preflight_race(self):
        self.install()
        backup = self.proposal.protected_path
        raw = backup.read_bytes()
        backup.unlink()
        self.deny("root_prepared", "No such file")
        backup.write_bytes(raw[:len(raw)-1] + b"!")
        self.deny("root_prepared", "previous_branch_not_verified")
        backup.write_bytes(raw)
        self.advance("root_prepared")
        self.advance("local_prepared")
        cut = self.store.read()
        planned = plan(cut, self.proposal, reserve=1000)
        good = quote(self.proposal, planned, max(row["requiredBytes"] for row in planned[2].values()))
        corrupted = raw.replace(b"NONE", b"FAKE", 1)
        backup.write_bytes(corrupted)
        self.deny("main_committed", "previous_branch_not_verified", bound=good)
        backup.write_bytes(raw)
        staged = self.proposal.source_path
        source_bytes = staged.read_bytes()
        staged.write_bytes(source_bytes + b" ")
        self.deny("main_committed", "capacity_not_admitted", bound=good)
        staged.write_bytes(source_bytes)

        changed = deepcopy(cut)
        changed.main["players"][0].update(displayName="Inny", normalizedName="inny")
        self.store.compare_and_commit(cut, changed)
        self.deny("main_committed", "previous_branch_changed", bound=good)
        self.store.compare_and_commit(changed, cut)
        moved = deepcopy(cut)
        moved.root["technicalRevision"] += 1
        self.store.compare_and_commit(cut, moved)
        self.deny("main_committed", "stale_cas", expected=cut.stamp(), bound=good)
        self.deny("main_committed", "capacity_not_admitted", bound=good)
        self.store.compare_and_commit(moved, cut)
        self.run_restore()

    def test_verified_older_backup_is_not_protection(self):
        self.install(older=True, current_source=True)
        path = self.proposal.source_path
        archived = self.source
        matching = next(row for row in self.initial.main["backupHistory"] if row["id"] == archived["backupId"])
        self.assertIsNotNone(verified_copy(matching, path.read_bytes(), VERSIONS, "TEST"))
        stale_binding = {key: matching["id" if key == "backupId" else key] for key in self.proposal.binding["protectedBranch"]}
        stale = replace(self.proposal, binding={**self.proposal.binding, "protectedBranch": stale_binding}, protected_path=path)
        self.deny("root_prepared", "previous_branch_stale", proposal=stale)

        stable, _ = read_import_source(self.proposal.protected_path.read_bytes(), "STANDARD", VERSIONS, "TEST")
        for field, root_field, value in (
            ("recoveryRevision", "recoveryRevision", stable["recoveryRevision"]+1),
            ("dataGenerationId", "dataGenerationId", ident(17312)),
            ("sourceInstallationId", "installationId", ident(17313)),
        ):
            with self.subTest(field=field):
                foreign = deepcopy(stable)
                # Isolate one stale header binding with a complete clean image.
                # Prior paperwork belongs to the branch that produced it.
                foreign["data"]["auditEvents"] = []
                foreign["data"]["backupHistory"] = []
                foreign["backupId"] = ident(17314)
                foreign[field] = foreign["data"]["metadata"][0][root_field] = value
                raw = pack(foreign)
                row = record(foreign, raw)
                self.assertIsNotNone(verified_copy(row, raw, VERSIONS, "TEST"))
                new_path = write(self.directory/"foreign-protection.none", raw)
                cut = self.store.read()
                with_row = deepcopy(cut)
                add_verified(with_row.main, row)
                self.store.compare_and_commit(cut, with_row)
                binding = {key: row["id" if key == "backupId" else key] for key in stale_binding}
                alternate = replace(self.proposal, protected_path=new_path,
                                    binding={**self.proposal.binding, "protectedBranch": binding})
                self.deny("root_prepared", "previous_branch_stale", proposal=alternate)
                self.store.compare_and_commit(with_row, cut)

    def test_receipt_replay_old_request_and_generation_fence(self):
        self.install(current_source=True)
        old = request(self.initial.main, {"type": "PLAYER_RENAME", "playerId": self.initial.main["players"][0]["id"],
                                         "displayName": "Ewa", "expectedPlayerRevision": 0})
        historic = self.initial.main["auditEvents"][0]
        old.update(idempotencyKey=historic["receipt"]["commandKey"], commandId=historic["receipt"]["commandId"],
                   commandHash=historic["receipt"]["commandHash"])
        after = self.run_restore()
        self.assertIn(historic, after.main["auditEvents"])
        reply, _ = ordinary_request(old, after.main, after.local)
        self.assertEqual(reply, "REJECTED")
        self.deny("local_committed", "stale_cas", expected=self.initial.stamp())
        bad = replace(self.proposal, binding={**self.proposal.binding, "commandHash": "e"*64})
        self.deny("read_final", "transition_receipt_conflict", proposal=bad)

    def test_bootstrap_abandon_then_reject_old_local_cas(self):
        self.install(empty=True)
        self.advance("local_prepared")
        before = self.cold_read()
        self.assertIsNone(before.root)
        with self.gate.hold() as token:
            with self.assertRaisesRegex(ValueError, "bootstrap_abandon_denied"):
                self.coordinator.abandon_bootstrap(self.proposal, token=token, expected=before.stamp(), confirmed=False)
            self.coordinator.abandon_bootstrap(self.proposal, token=token, expected=before.stamp(), confirmed=True)
        after = self.cold_read()
        self.assertEqual(after.main, before.main)
        self.assertEqual(after.local, {**before.local, "transition": None, "revision": before.local["revision"]+1})
        self.deny("local_prepared", "bootstrap_cas")
        row = measure_cut(before, after, self.source, self.proposal, stage="pre_main_abandon", reserve=0)[1]
        row.update(sqliteMainFileBytes=self.store.main_path.stat().st_size, sqliteLocalFileBytes=self.store.local_path.stat().st_size)
        self.import_measurements = {"abandon": row}

    def activate(self, cut, *, check_intervening=False):
        proposal = activation_proposal(cut, self.proposal)
        planned = plan(cut, proposal, reserve=0)
        for step in STAGES:
            self.assertFalse(ordinary_finance_allowed(self.store.read()))
            need = max(row["requiredBytes"] for row in planned[2].values())
            current = self.store.read()
            pending = STAGES[STAGES.index(step):]
            stamp = (current.stamp(), *({key: table[key] for key in pending} for table in planned[1:]))
            bound = quote(proposal, stamp, need)
            self.assertEqual(bound.result.status, "PASS")
            if check_intervening and step in {"main_committed", "final"}:
                changed = deepcopy(current)
                changed.root["technicalRevision"] += 1
                self.store.compare_and_commit(current, changed)
                self.deny(step, "activation_stale_or_mismatched", proposal=proposal)
                self.store.compare_and_commit(changed, current)
            self.advance(step, proposal=proposal, bound=bound)
        after = self.cold_read()
        self.assertTrue(ordinary_finance_allowed(after))
        self.assertEqual(after, planned[3]["final"])
        for table in cut.main.keys() - {"metadata", "auditEvents"}:
            self.assertEqual(after.main[table], cut.main[table])
        self.assertEqual(after.main["auditEvents"][:-2], cut.main["auditEvents"])
        first, final = after.main["auditEvents"][-2:]
        self.assertEqual(final["receipt"]["mainEventId"], first["id"])
        self.assertEqual(first["payload"]["action"], "DEVICE_ACTIVATED")
        self.assertEqual(after.root["dataGenerationId"], cut.root["dataGenerationId"])
        self.assertIsNone(after.root["recoveryAuthorityBinding"])
        self.assertIsNone(after.root["transferId"])
        self.import_measurements["activationCuts"] = planned[2]
        return after

    def test_physical_controls_exact_fresh_and_explicit_activation(self):
        def source():
            _, data, local = documented_exchange()
            return data, local

        self.install(source_factory=source)
        cut = self.run_restore()
        self.deny("root_prepared", "activation_unresolved", proposal=activation_proposal(cut, self.proposal))
        cases = (
            ({"cash_delta": 1}, "activation_unresolved"),
            ({"chip_delta": 1}, "activation_unresolved"),
            ({"omitted": True}, "activation_stale_or_mismatched_chips|color"),
            ({"cash_only": True}, "activation_unresolved"),
        )
        for options, error in cases:
            with self.subTest(options=options):
                refused = control_cut(cut, **options)
                self.store.compare_and_commit(cut, refused)
                self.deny("root_prepared", error, proposal=activation_proposal(refused, self.proposal))
                self.store.compare_and_commit(refused, cut)
        counted = control_cut(cut, cash_only=True)
        self.store.compare_and_commit(cut, counted)
        self.assertEqual(list(check_database(counted.main, local=counted.local)), [])
        ready = control_cut(cut)
        self.store.compare_and_commit(counted, ready)
        self.assertEqual(list(check_database(ready.main, local=ready.local)), [])
        stale = deepcopy(ready)
        stale.root["technicalRevision"] += 1
        self.store.compare_and_commit(ready, stale)
        self.deny("root_prepared", "activation_stale_or_mismatched", proposal=activation_proposal(stale, self.proposal))
        self.store.compare_and_commit(stale, ready)
        self.assertEqual(len(ready.main["chipInventories"][-1]["finalCounts"]), 3)
        self.import_measurements["controls"] = {
            "cashCounted": measure_cut(cut, counted, self.source, self.proposal, stage="counted", reserve=0)[1],
            "matched": measure_cut(counted, ready, self.source, self.proposal, stage="matched", reserve=0)[1],
        }
        candidate = activation_proposal(ready, self.proposal)
        no_confirmation = deepcopy(candidate.command)
        no_confirmation["payload"]["confirmed"] = False
        self.deny("root_prepared", "invalid_import_command", proposal=replace(candidate, command=no_confirmation))
        self.activate(ready, check_intervening=True)

    def test_terminal_funding_closures_survive_without_second_cancellation(self):
        self.install(source_factory=cancelled_image)
        after = self.run_restore()
        cancellations = [row for row in after.main["auditEvents"] if row["payload"]["action"] == "SESSION_CANCELLED"]
        self.assertEqual(len(cancellations), 1)
        closure = after.main["operationIntents"][-1]["fundingClosures"]
        self.assertEqual(cancellations[0]["payload"]["fundingClosures"], closure)
        self.assertEqual(len({row["fundingId"] for row in closure}), 2)
        self.assertEqual(sum(row["type"] == "GAME_CANCELLATION" for row in after.main["ledgerTransactions"]), 1)

    def test_dec565_historical_copy_can_cover_settlement_without_current_status(self):
        def source():
            main, local = settlement_image()
            historic = snapshot(main, local, identity=17508, kind="EXTERNAL")
            raw = pack(historic)
            self.historical_path = write(self.directory/"settlement.none", raw)
            self.historical_row = record(historic, raw)
            add_verified(main, self.historical_row)
            return main, local

        self.install(source_factory=source)
        after = self.run_restore()
        settlement = next(row["id"] for row in after.main["auditEvents"] if row["payload"]["action"] == "SESSION_SETTLED")
        history = self.historical_row
        self.assertIn(history, after.main["backupHistory"])
        self.assertNotIn(self.source["backupId"], {row["id"] for row in after.main["backupHistory"]})

        def read_external(key):
            return self.historical_path.read_bytes() if key == history["id"] else None

        self.assertEqual(settlement_coverage(self.cold_read().main, read_external, VERSIONS),
                         ({settlement: {history["id"]}}, set()))
        self.historical_path.unlink()
        self.assertEqual(settlement_coverage(self.cold_read().main, read_external, VERSIONS), ({settlement: set()}, set()))
        ready = control_cut(after)
        self.store.compare_and_commit(after, ready)
        active = self.activate(ready)
        # Rebuild the live backup gate from actual files and retained history.
        when = {**active.root, "sourceInstallationId": active.root["installationId"]}
        admitted = []
        for i, kind in enumerate(("LOCAL", "EXTERNAL")):
            current = self.store.read()
            image = snapshot(current.main, current.local, kind=kind, identity=17530+i)
            path = write(self.directory/f"destination-{i}.none", pack(image))
            row = record(image, path.read_bytes())
            with_a4 = deepcopy(current)
            add_verified(with_a4.main, row)
            self.store.compare_and_commit(current, with_a4)
            self.assertIsNotNone(verified_copy(row, path.read_bytes(), VERSIONS, "TEST"))
            admitted.append(row)
        for command in ("MIGRATION", "TRANSFER_BEGIN"):
            self.assertEqual(missing_required_copies(command, [history], when), {"LOCAL", "EXTERNAL"})
            self.assertEqual(missing_required_copies(command, admitted[:1], when), {"EXTERNAL"})
            self.assertEqual(missing_required_copies(command, admitted, when), set())

    def test_dec565_no_added_gate_after_restore_and_activation(self):
        def source():
            main, local = settlement_image()
            ready_next_game(main)
            return main, local

        self.install(source_factory=source)
        after = self.run_restore()
        # Controls are performed against the full current stock, including the
        # active draft's issued chips. The retained settlement stays unresolved.
        ready = control_cut(after)
        self.store.compare_and_commit(after, ready)
        active = self.activate(ready)
        game = active.main["games"][-1]
        settlement, current = settlement_coverage(active.main, {}.get, VERSIONS)
        self.assertEqual(list(settlement.values()), [set()])
        self.assertEqual(current, set())
        cmd = request(active.main, {"type": "SESSION_START", "sessionId": game["sessionId"]})
        self.assertEqual(session_start_backup_gate(active.main, active.local, cmd), ("CAS_MATCHED", ()))
        self.assertEqual([row["terminalFundingEvents"][0]["allocatedCents"] for row in active.main["operationIntents"][-2:]], [5, 5])
