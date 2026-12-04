"""Cross-layer witnesses for the retained-branch funding and recovery contracts."""

from copy import deepcopy
import unittest

import contracts
from backup import model_restore_funding_errors
from capacity import compact, none_envelope
from closures import closure_errors
from effect_proofs import residual_funding_errors
from finance import entries_by_transaction
from recovery_history import recovery_history_errors, restore_funding_witness_errors, settlement_recovery_errors
from retained_funding import funding_history_errors, funding_projection_errors
from settlements import same_batch
from schemas import DEFS
from test_continuation import (event, history, removal, close, FIRST, SECOND, SESSION_REF,
                               CASH as CLOSURE_CASH, INTENT as CLOSURE_INTENT, PLAYER as CLOSURE_PLAYER,
                               SESSION as CLOSURE_SESSION, TX as CLOSURE_TX)
from test_domain import minimal_database
from test_funding import funding_example, ident
from test_r13_finance import index, terminal_fixture, move, SESSION, INTENT, PLAYER1, BLUE, RED, POOL, RES1, tx
from test_structure import H, TS, synthesize






def original_funding_history():
    from test_r14c_lifecycle import b04_images

    _, data, _, _ = b04_images()
    intent = data["operationIntents"][0]
    # One reserve funding before the later settlement/removal scenarios.
    data["operationIntents"] = [intent]
    data["auditEvents"] = [event for event in data["auditEvents"] if event["technicalRevision"] <= 3]
    return data, index(data), intent["terminalFundingEvents"][0]


def restore_images(data=None, local=None):
    if data is None:
        data, local = minimal_database()
    else:
        data, local = deepcopy((data, local))
    root = data["metadata"][0]
    business = root["businessRevision"]
    recovery = root["recoveryRevision"] + 1
    technical = root["technicalRevision"] + 1
    source_root = {key: value for key, value in root.items() if key not in {"lease", "writerFencingToken"}}
    header = {key: root[key] for key in ("appVersion", "databaseId", "dataGenerationId", "schemaVersion", "environment",
                                       "businessRevision", "recoveryRevision")}
    source = {"backupId": ident(810), "backupType": "EXTERNAL", **header, "sourceInstallationId": root["installationId"],
              "createdAt": TS, "data": {**deepcopy(data), "metadata": [deepcopy(source_root)]}}
    envelope = none_envelope(compact(source))
    digest = envelope["checksum"]
    start = deepcopy(local["context"])
    generation, transition = ident(811), ident(812)
    target = {**start, "dataGenerationId": generation, "authorityEpoch": start["authorityEpoch"] + 1,
              "authorityStatus": "RECOVERY_PENDING", "recoveryAuthorityBinding": {
                  "reason": "RESTORE", "restoreId": transition, "backupId": source["backupId"], "checksum": digest,
                  "newGenerationId": generation,
              }}
    prior_snapshot = {**source, "backupId": ident(813)}
    prior_backup = none_envelope(compact(prior_snapshot))
    protected = {key: prior_snapshot[key] for key in ("backupId", "databaseId", "sourceInstallationId", "dataGenerationId",
                                                       "environment", "schemaVersion", "businessRevision", "recoveryRevision")}
    protected["checksum"] = prior_backup["checksum"]
    binding = {**synthesize(DEFS["TransitionBinding"]), "kind": "RESTORE", "transitionId": transition,
               "from": start, "to": target, "sourceBackupId": source["backupId"], "frozenChecksum": digest,
               "acceptedLocalRevision": None, "protectedBranch": protected}
    root.update(target)
    root.update(transition={"phase": "MAIN_COMMITTED", "binding": binding}, recoveryRevision=recovery, technicalRevision=technical,
                writerFencingToken=0, lease=None, lastRestoreId=transition)
    root["safetyGates"].update(cashCheckRequired=True, chipInventoryRequired=True)
    local["transition"] = binding
    audit = event("RESTORE_COMPLETED", technical, {
        "restoreId": transition, "transitionId": transition, "sourceBackupId": source["backupId"], "checksum": digest,
        "previousGenerationId": start["dataGenerationId"], "previousBranchBackupId": protected["backupId"], "newGenerationId": generation,
        "transitionStage": "MAIN_COMMITTED",
    }, player=None)
    receipt = {**synthesize(DEFS["MainTransitionReceipt"]), "commandId": binding["commandId"],
               "commandKey": binding["commandKey"], "commandHash": binding["commandHash"],
               "transitionId": transition, "requestInstallationId": start["installationId"],
               "requestGenerationId": start["dataGenerationId"], "committedGenerationId": generation,
               "businessRevision": business, "technicalRevision": technical, "recoveryRevision": recovery}
    audit.update(databaseId=root["databaseId"], installationId=root["installationId"], dataGenerationId=generation,
                 authorityEpoch=target["authorityEpoch"], businessRevision=business, sessionId=None, receipt=receipt,
                 eventKey=f"r14-restore-{technical}",
                 transitionIndexId=transition, transitionIndexStage="MAIN_COMMITTED",
                 requestKey=binding["commandKey"], requestScope=f"G:{start['installationId']}:{start['dataGenerationId']}")
    data["auditEvents"].append(audit)
    return source, envelope, data, local, transition


class HistoryTests(unittest.TestCase):
    def assertRule(self, errors, name):
        self.assertTrue(any(name in row for row in errors), name)




    def test_original_funding_has_one_terminal_receipt_and_frozen_funding_id(self):
        data, idx, funding = original_funding_history()
        intent = data["operationIntents"][0]
        issue = data["auditEvents"][-1]
        self.assertEqual(list(funding_history_errors(data, idx)), [])
        intent["payload"]["fundingId"] = ident(930)
        self.assertRule(list(funding_history_errors(data, idx)), "funding_original_commit")
        data["auditEvents"].append(deepcopy(issue))
        self.assertRule(list(funding_history_errors(data, idx)), "funding_issue_audit")
        data["auditEvents"].pop()
        data["operationIntents"].append(deepcopy(intent))
        self.assertRule(list(funding_history_errors(data, idx)), "funding_id_reused")

    def test_closed_source_cannot_reappear_in_settlement_after_reselection(self):
        data, idx, source = original_funding_history()
        session = data["operationIntents"][0]["sessionId"]
        joined = next(row for row in data["auditEvents"] if row["payload"]["action"] == "SESSION_PLAYER_ADDED")
        closing = event("SESSION_PLAYER_REMOVED", 4, {
            "session": joined["payload"]["session"], "playerId": source["playerId"],
            "participantId": joined["payload"]["participantId"], "fundingClosures": [close(source["fundingId"])],
        }, player=source["playerId"], receipt_phase="NON_PHYSICAL")
        closing["sessionId"] = session
        again = {**joined, "id": ident(431), "technicalRevision": 5}
        revision_id = ident(440)
        end = event("SESSION_SETTLED", 6, {"revision": {"revisionId": revision_id}})
        idx["gameRevisions"][revision_id] = {"id": revision_id, "snapshot": {
            "origin": "OPERATIONAL", "sessionId": session, "fundingEvents": [],
            "chipSet": {"colors": [{"colorId": source["issuedChips"][0]["colorId"], "denominationCents": 5}]},
        }}
        data["auditEvents"] += [closing, again, end]
        self.assertEqual(list(funding_history_errors(data, idx)), [])
        idx["gameRevisions"][revision_id]["snapshot"]["fundingEvents"].append(source)
        self.assertRule(list(funding_history_errors(data, idx)), "settlement_effective_funding_projection")

    def test_closure_cannot_duplicate_effect_reference_inside_audit(self):
        data, index_map, sources = history(("ORIGINAL",))
        applied = removal(8, [close(FIRST)])
        data["auditEvents"].append(applied)
        self.assertEqual(list(closure_errors(data, index_map, sources)), [])
        applied["payload"]["fundingClosures"][0]["movementIds"] = [ident(130), ident(130)]
        self.assertRule(list(closure_errors(data, index_map, sources)), "FC-06")

    def test_restore_witness_verifies_received_bytes_and_unchanged_book(self):
        source, envelope, target, local, identity = restore_images()
        raw = compact(envelope).encode()
        self.assertEqual(list(model_restore_funding_errors(raw, target, local, identity, {1}, "TEST")), [])
        self.assertRule(list(model_restore_funding_errors(raw, target, local, ident(961), {1}, "TEST")), "restore_funding_context")
        target["ledgerEntries"][0]["signedAmountCents"] += 1
        self.assertRule(list(restore_funding_witness_errors(source, target, identity, digest=envelope["checksum"])), "DBI-30")
        with self.assertRaisesRegex(ValueError, "BACKUP_CHECKSUM_MISMATCH"):
            list(model_restore_funding_errors(compact({**envelope, "checksum": H}).encode(), target, local, identity, {1}, "TEST"))

    def test_restore_witness_catches_changes_to_closed_funding_and_revision(self):
        source, envelope, target, _, identity = restore_images()
        evidence = removal(1, [close(FIRST)])
        revision = {"id": ident(950), "snapshot": {"fundingEvents": [{"fundingId": FIRST}]}}
        for image in (source["data"], target):
            image["auditEvents"].insert(0, deepcopy(evidence))
            image["gameRevisions"].append(deepcopy(revision))
        self.assertEqual(list(restore_funding_witness_errors(source, target, identity, digest=envelope["checksum"])), [])
        target["auditEvents"][0]["payload"]["fundingClosures"].clear()
        target["gameRevisions"][0]["snapshot"]["fundingEvents"].clear()
        errors = list(restore_funding_witness_errors(source, target, identity, digest=envelope["checksum"]))
        self.assertIn(("V4", "DBI-30", "restore_retained_funding_changed", "auditEvents"), errors)
        self.assertIn(("V4", "DBI-30", "restore_retained_funding_changed", "gameRevisions"), errors)


    def test_settlement_does_not_accept_unplanned_unequal_value_exchange(self):
        old = move(981, "EXCHANGE_IN", 3, BLUE, 2, "IN_GAME", "AVAILABLE", intent=INTENT)
        replacement = move(982, "EXCHANGE_OUT", 3, RED, 1, "AVAILABLE", "IN_GAME", intent=INTENT)
        selected = ident(983)
        facts = [{"kind": "UNPLANNED", "observationMovementId": ident(984), "reason": "Udokumentowana zamiana"}]
        intent = {"id": INTENT, "operationType": "GAME_SETTLEMENT", "sessionId": SESSION, "recoverySteps": [],
                  "committedMovementIds": [old["id"], replacement["id"]],
                  "observations": [{"observationId": selected, "confirmedByOperator": True, "chipMovements": facts}],
                  "resolutionEvidence": {
                      "chipAssignments": [{"fact": {"observationId": selected, "observationMovementId": facts[0]["observationMovementId"]},
                                           "movementId": old["id"], "quantity": 2}],
                      "selectedObservations": [{"scope": {"kind": "ORIGINAL", "intentId": INTENT}, "observationId": selected}],
                  }}
        data = {"operationIntents": [intent], "chipMovements": [old, replacement]}
        self.assertEqual(list(settlement_recovery_errors(data, index(data))), [])
        replacement["quantity"] += 1
        self.assertRule(list(settlement_recovery_errors(data, index(data))), "unplanned_exchange_changes_pool_value")
        replacement["quantity"] -= 1
        replacement["playerId"] = ident(988)
        self.assertRule(list(settlement_recovery_errors(data, index(data))), "unplanned_exchange_changes_pool_value")
        old["destination"] = "MISSING"
        self.assertRule(list(settlement_recovery_errors(data, index(data))), "unplanned_settlement_edge")
        old["destination"] = "AVAILABLE"
        old["type"] = "CANCELLATION_RETURN"
        self.assertRule(list(settlement_recovery_errors(data, index(data))), "unplanned_settlement_movement_type")

    def test_mixed_correction_compares_record_only_and_physical_parts_same_commit(self):
        batch, revision = ident(999), ident(998)
        correction = {"id": revision, "correctionBatchId": batch, "snapshot": {"sessionId": SESSION}}
        pool = {"ownerId": SESSION}
        event = {"sessionId": SESSION, "operationIntentId": INTENT, "businessRevision": 3, "payload": {
            "action": "CORRECTION_COMMITTED", "mode": "PHYSICAL_CORRECTION", "correctionBatchId": batch,
            "ledger": {"transactionIds": [ident(991), ident(992)]}, "chips": {"movementIds": [ident(993)]},
        }}
        records = [
            tx(991, "REVERSAL", 3, [], effect="RECORD_CORRECTION", batch=batch, rev=revision)[0],
            tx(992, "REFUND", 3, [], intent=INTENT, effect="CASH_OUT", batch=batch, rev=revision)[0],
        ]
        chips = [move(993, "SETTLEMENT_RETURN", 3, RED, 1, "IN_GAME", "AVAILABLE", intent=INTENT)]
        self.assertTrue(same_batch(event, records, chips, correction, pool))
        records[1]["operationIntentId"] = None
        self.assertFalse(same_batch(event, records, chips, correction, pool))
        records[1]["operationIntentId"] = INTENT
        records[0]["businessRevision"] -= 1
        self.assertFalse(same_batch(event, records, chips, correction, pool))

    def test_cash_split_preserves_explicit_non_cash_carry(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        proof = intent["resolutionEvidence"]
        transaction = data["ledgerTransactions"][0]["id"]
        player_reserve = {"id": ident(10001), "transactionId": transaction, "accountId": RES1, "signedAmountCents": 5}
        data["ledgerEntries"].append(player_reserve)
        pool = next(row for row in data["ledgerEntries"] if row["accountId"] == POOL)
        pool["signedAmountCents"] = -15
        intent["terminalFundingEvents"] = [{"transactionIds": [transaction], "playerId": PLAYER1, "reserveUsedCents": 5}]
        def verify(paired):
            return list(residual_funding_errors(intent, proof, index(data), entries_by_transaction(data["ledgerEntries"]),
                                               {pool["id"]: paired, player_reserve["id"]: 0}))
        self.assertEqual(verify(10), [])
        self.assertRule(verify(9), "funding_non_cash_carry_residual")

    def test_corrected_funding_has_new_id_and_exact_manual_evidence(self):
        data, idx, old = original_funding_history()
        scope = data["auditEvents"][-1]["payload"]["session"]
        session, game_id = scope["sessionId"], scope["gameId"]
        initial_id, corrected_id, correction_batch, new_funding = map(ident, range(1010, 1014))
        denominations = {"colors": [{"colorId": old["issuedChips"][0]["colorId"], "denominationCents": 5}]}
        initial = {"id": initial_id, "snapshot": {"origin": "OPERATIONAL", "sessionId": session, "gameId": game_id,
                                                 "chipSet": denominations, "fundingEvents": [old]}}
        row = deepcopy(old)
        row.update(fundingId=new_funding, cashReceivedCents=10, reserveUsedCents=0, cashReturnedCents=5)
        claim = {key: row[key] for key in ("cashReceivedCents", "reserveUsedCents", "allocatedCents",
                 "cashAddedToReserveCents", "cashReturnedCents", "issuedChips")}
        claim.update(scope="FUNDING_CORRECTION", gameId=game_id, playerId=row["playerId"],
                     baseRevisionId=initial_id, previousFundingId=old["fundingId"],
                     fundingType=row["type"], actualConfirmedAt=row["confirmedAt"])
        row["provenance"] = {"kind": "CORRECTED", "previousRevisionId": initial_id,
                             "correctionBatchId": correction_batch, "physicalIntentId": None,
                             "previousFundingId": old["fundingId"], "evidence": [{"kind": "MANUAL", "statement": claim}]}
        corrected = {"id": corrected_id, "previousRevisionId": initial_id,
                     "snapshot": {**initial["snapshot"], "fundingEvents": [row]}}
        idx["gameRevisions"].update({initial_id: initial, corrected_id: corrected})
        settled = event("SESSION_SETTLED", 4, {"revision": {"revisionId": initial_id}})
        correction = event("CORRECTION_COMMITTED", 5, {"newRevision": {"revisionId": corrected_id},
                           "correctionBatchId": correction_batch})
        data["auditEvents"].extend((settled, correction))
        def verify():
            return list(funding_projection_errors(data["auditEvents"], {old["fundingId"]: (old, session)}, idx))
        self.assertEqual(verify(), [])
        claim["cashReceivedCents"] += 1
        self.assertRule(verify(), "funding_correction_statement_values")
        claim["cashReceivedCents"] -= 1
        row["provenance"]["evidence"] = [{"kind": "INTERNAL", "reference": {"kind": "CHIP_MOVEMENT", "id": ident(1080)}}]
        self.assertRule(verify(), "funding_correction_evidence_reference")
        row["fundingId"] = old["fundingId"]
        self.assertRule(verify(), "funding_retained_id_mutated")

    def test_removed_historical_terminal_action_is_detected(self):
        data, idx, _ = original_funding_history()
        data["auditEvents"] = [row for row in data["auditEvents"] if row["payload"]["action"] != "INTENT_RESOLVED_PARTIAL"]
        self.assertRule(list(recovery_history_errors(data, idx)), "intent_terminal_audit_cardinality")

    def test_refund_original_remainder_and_keep_other_in_one_commit(self):
        data, idx, sources = history()
        closures = [close(FIRST), close(SECOND, "REFUND", 800, [CLOSURE_TX])]
        row = removal(5, closures, intent=CLOSURE_INTENT)
        terminal = event("INTENT_COMMITTED", 5, {"intentId": CLOSURE_INTENT}, intent=CLOSURE_INTENT,
                         receipt_phase="FINAL", sequence=1)
        data["auditEvents"].extend([row, terminal])
        entry = {"id": ident(1680), "transactionId": CLOSURE_TX, "accountId": CLOSURE_CASH, "signedAmountCents": -800}
        allocations = [{"fundingId": SECOND, "playerId": CLOSURE_PLAYER, "cashEntryId": entry["id"], "amountCents": 800}]
        intent = {"id": CLOSURE_INTENT, "operationType": "SESSION_PLAYER_REMOVE", "sessionId": CLOSURE_SESSION,
                  "playerId": CLOSURE_PLAYER, "status": "COMMITTED", "fundingClosures": deepcopy(closures),
                  "committedTransactionIds": [CLOSURE_TX], "committedMovementIds": [],
                  "resolutionEvidence": {"cashSourceAllocations": allocations}}
        data["operationIntents"].append(intent)
        data["ledgerEntries"].append(entry)
        idx["accounts"][CLOSURE_CASH] = {"type": "CASH"}
        idx["ledgerEntries"][entry["id"]] = entry
        idx["ledgerTransactions"][CLOSURE_TX] = {"sessionId": CLOSURE_SESSION, "businessRevision": 5,
                                                "operationIntentId": CLOSURE_INTENT, "playerId": CLOSURE_PLAYER,
                                                "cashEffectType": "CASH_OUT"}
        idx["operationIntents"][CLOSURE_INTENT] = intent
        self.assertEqual(list(closure_errors(data, idx, sources)), [])
        # The arithmetic boundary is 1000 received less the prior 200 returned.
        sources[SECOND][0]["cashReturnedCents"] += 1
        self.assertRule(list(closure_errors(data, idx, sources)), "FC-05")
        sources[SECOND][0]["cashReturnedCents"] -= 1
        idx["ledgerTransactions"][CLOSURE_TX]["cashEffectType"] = "RECORD_CORRECTION"
        self.assertRule(list(closure_errors(data, idx, sources)), "FC-06")
        idx["ledgerTransactions"][CLOSURE_TX]["cashEffectType"] = "CASH_OUT"
        terminal["authorityEpoch"] += 1
        self.assertRule(list(closure_errors(data, idx, sources)), "FC-13")
