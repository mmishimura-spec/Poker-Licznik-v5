"""Cross-table tests with explicit financial and authority expectations."""

from copy import deepcopy
import unittest

import contracts
from domain import check_database, check_snapshot, history_errors, settlement_errors
from schemas import DEFS, RECORDS
from test_funding import ident
from test_structure import H, TS, synthesize


def minimal_database():
    data = dict.fromkeys(RECORDS)
    data = {key: [] for key in data}
    root = synthesize(RECORDS["metadata"])
    root.update(
        activeGameId=None, activeDraftId=None, activeOperationIntentId=None, pendingMigrationId=None,
        recoveryAuthorityBinding=None, transferId=None, lease=None, transition=None, appProcess=None,
        lastRestoreId=None, lastWrite=None, businessRevision=1, technicalRevision=1, recoveryRevision=1,
    )
    data["metadata"] = [root]
    player, cash, reserve, transaction = map(ident, range(1, 5))
    data["players"] = [{
        "id": player, "displayName": "Żaneta", "normalizedName": "żaneta", "createdAt": TS, "updatedAt": TS,
        "archivedAt": None, "status": "ACTIVE", "revision": 0,
    }]
    data["accounts"] = [
        {"id": cash, "accountKey": "CASH:PLN", "type": "CASH", "ownerId": None, "currency": "PLN", "status": "ACTIVE",
         "createdAt": TS, "closedAt": None},
        {"id": reserve, "accountKey": f"RESERVE:{player}", "type": "PLAYER_RESERVE", "ownerId": player,
         "currency": "PLN", "status": "ACTIVE", "createdAt": TS, "closedAt": None},
    ]
    data["ledgerTransactions"] = [{
        "id": transaction, "type": "OPENING_BALANCE", "sessionId": None, "playerId": None, "revisionId": None,
        "operationIntentId": None, "idempotencyKey": "opening", "payloadHash": H, "businessRevision": 1,
        "sequenceInCommit": 0, "createdAt": TS, "effectiveAt": TS, "reversalOf": None,
        "correctionBatchId": None, "reason": None, "cashEffectType": "NONE",
    }]
    data["ledgerEntries"] = [
        {"id": ident(5), "transactionId": transaction, "accountId": cash, "signedAmountCents": 1000, "lineNumber": 1},
        {"id": ident(6), "transactionId": transaction, "accountId": reserve, "signedAmountCents": -1000, "lineNumber": 2},
    ]
    fields = ("databaseId", "installationId", "dataGenerationId", "authorityEpoch", "authorityStatus", "transferId",
              "environment", "recoveryAuthorityBinding")
    local = {"recordVersion": 1, "context": {name: root[name] for name in fields}, "revision": 1,
             "transition": None, "lastCompletedTransitionId": None, "retiredTransferId": None,
             "retiredBackupId": None, "retiredChecksum": None}
    return data, local


class DomainTests(unittest.TestCase):
    def test_valid_opening_and_bad_balances_or_orphan_entries(self):
        data, local = minimal_database()
        self.assertEqual(list(check_database(data, local=local)), [])
        data["ledgerEntries"][1]["signedAmountCents"] = 100
        self.assertTrue({("V4", "DBI-05"), ("V4", "DBI-06"), ("V4", "DBI-07")} <= set(check_database(data, local=local)))
        data["ledgerEntries"][1]["accountId"] = ident(501)
        self.assertIn(("V3", "DBI-12", "ledgerEntries", "accountId"), list(check_database(data, local=local)))

    def test_missing_root_when_nonempty_and_missing_local_when_root_exists(self):
        data, _ = minimal_database()
        self.assertIn(("V5", "local_required"), list(check_database(data)))
        data["metadata"] = []
        self.assertIn(("V6", "DBI-01"), list(check_database(data)))

    def test_data_and_local_mismatch_detects_generation_and_retired(self):
        data, local = minimal_database()
        local["context"]["dataGenerationId"] = ident(501)
        self.assertIn(("V5", "root_local_conflict"), list(check_database(data, local=local)))
        local["context"].update(authorityStatus="RETIRED", transferId=ident(502))
        errors = list(check_database(data, local=local))
        self.assertIn(("V5", "root_local_conflict"), errors)
        self.assertIn(("V5", "retired_artifact_required"), errors)

    def test_player_normalization_and_duplicate_index(self):
        data, local = minimal_database()
        data["players"].append({**data["players"][0], "id": ident(500), "displayName": "Inna"})
        errors = list(check_database(data, local=local))
        self.assertIn(("V3", "duplicate_index", "players", ("normalizedName",)), errors)
        self.assertIn(("V2", "player_normalized_name", "players", 1), errors)

    def test_double_reversal_detected_even_with_distinct_sparse_keys(self):
        data, local = minimal_database()
        original = data["ledgerTransactions"][0]
        for n in (10, 11):
            data["ledgerTransactions"].append({**original, "id": ident(n), "type": "REVERSAL",
                "reversalOf": original["id"], "reversalKey": f"test-rev-{n}", "idempotencyKey": f"a-{n}", "sequenceInCommit": n,
            })
        self.assertIn(("V6", "DBI-13"), list(check_database(data, local=local)))

    def test_immutable_entry_history_and_missing_proof_cannot_be_silently_removed(self):
        data, _ = minimal_database()
        after = deepcopy(data)
        after["ledgerEntries"][0]["signedAmountCents"] += 1
        self.assertEqual(list(history_errors(data, after)), [("DBI-30", "ledgerEntries")])

    def test_settlement_different_colors_equal_total_and_unknown_zero_are_rejected(self):
        self.assertEqual(list(settlement_errors({"b": 2, "c": 1}, {"b": 2, "c": 1}, {"b": 5, "c": 10}, 20)), [])
        self.assertEqual(list(settlement_errors({"b": 0, "c": 2}, {"b": 2, "c": 1}, {"b": 5, "c": 10}, 20)), ["DBI-24"])
        self.assertEqual(list(settlement_errors({"b": None, "c": 2}, {"b": 0, "c": 2}, {"b": 5, "c": 10}, 20)), ["DBI-27"])

    def test_snapshot_identity_no_local_fields_no_cross_environment_and_unknown_schema(self):
        data, _ = minimal_database()
        root = data["metadata"][0]
        del root["lease"]
        del root["writerFencingToken"]
        head = {key: root[key] for key in ("appVersion", "schemaVersion", "environment", "databaseId", "dataGenerationId",
                                          "businessRevision", "recoveryRevision")}
        backup = {"backupId": ident(999), "backupType": "EXTERNAL", **head, "createdAt": TS,
                  "sourceInstallationId": root["installationId"], "data": data}
        self.assertEqual(list(check_snapshot(backup, {1}, "TEST")), [])
        self.assertIn(("V4", "DBI-26"), list(check_snapshot(backup, {1}, "PROD")))
        self.assertIn(("V1", "unknown_schema"), list(check_snapshot(backup, {2}, "TEST")))
        backup["businessRevision"] += 1
        self.assertIn(("V2", "snapshot_root", "businessRevision"), list(check_snapshot(backup, {1}, "TEST")))

    def test_cash_final_requires_a_real_new_observation_of_zero_difference(self):
        data, local = minimal_database()
        control = synthesize(RECORDS["cashReconciliations"])
        count = {"kind": "TOTAL", "totalCents": 500}
        control.update(
            sessionId=None, trigger="MANUAL", causeCode="CR01", reason="Błąd liczenia", resolutionType="RECOUNT", status="RESOLVED",
            resolvedAt=TS, finalExpectedCashCents=1000, finalActualCashCents=1000, expectedCashCents=1000, actualCashCents=500,
            differenceCents=-500, count=count, observations=[{
                "observationId": ident(301), "countedAt": TS, "count": count, "expectedCashCents": 1000,
                "differenceCents": -500, "reason": None, "businessRevision": 1, "technicalRevision": 1,
                "dataGenerationId": control["dataGenerationId"],
            }],
        )
        data["cashReconciliations"] = [control]
        self.assertIn(("V2", "cash_terminal_not_matched", "cashReconciliations", 0), list(check_database(data, local=local)))
        control["observations"].append({"observationId": ident(302), "countedAt": TS,
            "count": {"kind": "TOTAL", "totalCents": 1000}, "expectedCashCents": 1000, "differenceCents": 0, "reason": None,
            "businessRevision": 1, "technicalRevision": 2, "dataGenerationId": control["dataGenerationId"]})
        from test_continuation import event

        root = data["metadata"][0]
        root.update(technicalRevision=2, recoveryRevision=2)
        for obs in control["observations"]:
            row = event("CASH_COUNT_RECORDED", obs["technicalRevision"], {
                "controlId": control["id"], "observationId": obs["observationId"],
                "actualCashCents": obs["count"]["totalCents"], "differenceCents": obs["differenceCents"],
            }, player=None)
            row.update(businessRevision=obs["businessRevision"], dataGenerationId=obs["dataGenerationId"],
                       databaseId=root["databaseId"], installationId=root["installationId"], sessionId=None,
                       eventKey=f'cash-count-{obs["technicalRevision"]}')
            data["auditEvents"].append(row)
        self.assertEqual(list(check_database(data, local=local)), [])
        event_to_restore = data["auditEvents"].pop()
        self.assertIn(("V6", "DBI-29", "count_commit_not_proven", "cashReconciliations", control["id"], ident(302)),
                      list(check_database(data, local=local)))
        data["auditEvents"].append(event_to_restore)
        control["causeCode"] = "CR10"
        self.assertIn(("V2", "cash_invalid_resolution", "cashReconciliations", 0), list(check_database(data, local=local)))
