"""Acceptance and fail-closed tests for the three evidence guards."""

from collections import defaultdict
from copy import deepcopy
from itertools import product
import unittest

import contracts
from blocker_guards import VerifiedEvidence, exchange_boundary_errors, reconstruction_identity_errors
from domain import review_candidate
from funding_partition import assignment_status, funding_partition_errors, partition_status
from integrity import plan_hash
from schemas import DEFS, RECORDS, validator
from test_continuation import event
from test_domain import minimal_database
from test_funding import ident
from test_r13_finance import CASH, INTENT, PLAYER1, POOL, RES1, SESSION, index, tx
from test_r14a_blockers import carry_image, carry_splits, exchange_image, second_reconstruction, single_receipt
from test_structure import TS, synthesize


def reconstruction_branch(*batches):
    data = {"operationIntents": [], "cashReconciliations": [], "ledgerEntries": []}
    lookup = defaultdict(dict)
    for control, batch, _, accounts, entries, transactions, movements in batches:
        data["cashReconciliations"].append({"id": control, "resolutionEvidence": [batch]})
        data["ledgerEntries"].extend({"id": identity, **row} for identity, row in entries.items())
        for table, rows in (("accounts", accounts), ("ledgerTransactions", transactions), ("chipMovements", movements)):
            lookup[table].update(rows)
        for ref in batch["references"]:
            lookup["chipInventories"][ref["id"]] = {"id": ref["id"]}
    return data, lookup


def observed_exchange():
    data, proof, facts = exchange_image()
    data["auditEvents"] = []
    intent = data["operationIntents"][0]
    intent["observations"][0].update(effect="PARTIAL", technicalRevision=2, cashMovements=[],
                                     cashInCents=0, cashOutCents=0, observedAt=TS, reason=None)
    keys = [(proof["selectedObservations"][0]["observationId"], fact["observationMovementId"]) for fact in facts]
    return data, keys


class BlockerGuardTests(unittest.TestCase):
    def assertRule(self, errors, rule):
        self.assertTrue(any(rule in item for item in errors), errors)

    def test_b03_requires_independently_keyed_facts_even_with_valid_postings(self):
        original = single_receipt()
        data, lookup = reconstruction_branch(original)
        before = deepcopy(data)
        key = original[1]["batchId"]
        self.assertRule(list(reconstruction_identity_errors(data, lookup, {})), "missing_independently_verified_context")
        self.assertEqual(list(reconstruction_identity_errors(data, lookup, {key: original[2]})), [])
        self.assertEqual(data, before)

    def test_b03_refuses_reconstructed_duplicate_across_retained_generations(self):
        from dataclasses import replace

        old, new = single_receipt(), second_reconstruction()
        new[1].update(technicalRevision=old[1]["technicalRevision"] + 1, dataGenerationId=ident(3666))
        data, lookup = reconstruction_branch(old, new)
        before = deepcopy(data)
        person, context = next(iter(old[2].items()))
        new_fact = new[1]["facts"][0]["factId"]
        ids = {old[1]["batchId"]: old[2],
               new[1]["batchId"]: {person: replace(context, physical_fact_identity={
                   new_fact: next(iter(context.physical_fact_identity.values())),
               })}}
        self.assertRule(list(reconstruction_identity_errors(data, lookup, ids)), "funding_fact_reuse_or_identity_unknown")
        ids[new[1]["batchId"]][person] = replace(context, physical_fact_identity={new_fact: "verified-second-receipt"})
        self.assertEqual(list(reconstruction_identity_errors(data, lookup, ids)), [])
        self.assertEqual(data, before)

    def test_b03_denial_leaves_control_lock_projections_and_receipts_untouched(self):
        current, local = minimal_database()
        root = current["metadata"][0]
        root["safetyGates"].update(cashCheckRequired=True, locks=[{
            "lock": "CASH_MISMATCH", "reason": "Niejednoznaczna tożsamość", "activatedAt": TS,
        }])
        control_id, batch, *_ = single_receipt()
        control = synthesize(RECORDS["cashReconciliations"])
        control.update(id=control_id, resolutionEvidence=[], sessionId=batch["fundingSessionId"],
                       status="MISMATCH", operationIntentIds=[], resolutionTransactionIds=[])
        current["cashReconciliations"] = [control]
        candidate = deepcopy(current)
        proposed_control = candidate["cashReconciliations"][0]
        proposed_control.update(resolutionEvidence=[batch], resolutionTransactionIds=batch["transactionIds"])
        candidate["metadata"][0]["safetyGates"].update(cashCheckRequired=False, locks=[])
        self.assertTrue(validator("cashReconciliations").is_valid(proposed_control))
        snapshot = deepcopy(current)
        status, retained, findings = review_candidate(current, candidate, local=local)
        self.assertEqual(status, "REJECTED")
        self.assertRule(findings, "B03")
        self.assertIs(retained, current)
        self.assertEqual(retained, snapshot)
        self.assertTrue(retained["metadata"][0]["safetyGates"]["cashCheckRequired"])
        self.assertEqual(retained["cashReconciliations"][0]["resolutionEvidence"], [])
        self.assertEqual(retained["cashReconciliations"][0]["status"], "MISMATCH")
        self.assertEqual(retained["auditEvents"], [])

    def test_b04_refuses_ambiguous_mixed_partition_after_exact_cash_split(self):
        data, intent, proof, _ = carry_image()
        data["operationIntents"] = [{**intent, "resolutionEvidence": proof}]
        before = deepcopy(data)
        self.assertRule(list(funding_partition_errors(data, index(data))), "AMBIGUOUS")
        self.assertEqual(data, before)

    def test_b04_each_explicit_funding_can_remain_in_its_own_transaction(self):
        data, _, proof, _ = carry_image()
        rows = data["gameRevisions"][0]["snapshot"]["fundingEvents"]
        books = [tx(720 + n, "BUY_IN", 2, [(CASH, 5), (RES1, 5), (POOL, -10)], player=PLAYER1, effect="CASH_IN")
                 for n in range(2)]
        data["ledgerTransactions"] = [book[0] for book in books]
        data["ledgerEntries"] = [row for book in books for row in book[1]]
        for funding, book, split in zip(rows, books, proof["cashSourceAllocations"]):
            funding["transactionIds"] = [book[0]["id"]]
            split["cashEntryId"] = book[1][0]["id"]
            split["counterparts"][0]["entryId"] = book[1][-1]["id"]
        self.assertEqual({row["businessRevision"] for row in data["ledgerTransactions"]}, {2})
        self.assertEqual(partition_status(rows, SESSION, data["ledgerEntries"], index(data)["accounts"],
                                          proof["cashSourceAllocations"]), "UNIQUE")
        data["ledgerEntries"][1]["signedAmountCents"] += 1
        self.assertEqual(partition_status(rows, SESSION, data["ledgerEntries"], index(data)["accounts"],
                                          proof["cashSourceAllocations"]), "IMPOSSIBLE")

    def test_b04_accepts_a_shared_transaction_with_a_unique_residual(self):
        data, intent, proof, _ = carry_image()
        data["operationIntents"] = [{**intent, "resolutionEvidence": proof}]
        sources = data["gameRevisions"][0]["snapshot"]["fundingEvents"]
        sources[1].update(reserveUsedCents=0, cashReceivedCents=10)
        data["ledgerEntries"][0]["signedAmountCents"] = 15
        del data["ledgerEntries"][2]
        split = proof["cashSourceAllocations"][1]
        split["amountCents"] = 10
        split["counterparts"][0]["amountCents"] = 10
        self.assertEqual(list(funding_partition_errors(data, index(data))), [])
        proof["cashSourceAllocations"][1]["counterparts"][0]["amountCents"] -= 1
        self.assertRule(list(funding_partition_errors(data, index(data))), "IMPOSSIBLE")

    def test_b04_denial_keeps_ledger_and_revisions_in_existing_image(self):
        from test_funding import fixture

        current, local = minimal_database()
        candidate = deepcopy(current)
        data, _, _, _ = carry_image()
        replacement = data["ledgerTransactions"][0]
        book = candidate["ledgerTransactions"][0]
        candidate["ledgerTransactions"].append({**book, **replacement, "idempotencyKey": "r14b-mixed-candidate"})
        accounts = []
        for account in data["accounts"]:
            kind, owner = account["type"], account["ownerId"]
            key = "CASH:PLN" if kind == "CASH" else ("POOL:" if kind == "GAME_POOL" else "RESERVE:") + owner
            accounts.append({**candidate["accounts"][0], **account, "accountKey": key})
        candidate["accounts"] = accounts
        for seq, row in enumerate(data["ledgerEntries"], 1):
            candidate["ledgerEntries"].append({**row, "lineNumber": seq})
        revision = synthesize(RECORDS["gameRevisions"])
        revision["snapshot"] = synthesize(DEFS["GameSnapshotV1"]["oneOf"][0])
        revision["snapshot"]["sessionId"] = SESSION
        prototype = fixture()[1]["fundingEvents"][0]
        revision["snapshot"]["fundingEvents"] = [
            {**prototype, **funding} for funding in data["gameRevisions"][0]["snapshot"]["fundingEvents"]
        ]
        candidate["gameRevisions"] = [revision]
        self.assertTrue(validator("gameRevisions").is_valid(revision))
        snapshot = deepcopy(current)
        status, retained, findings = review_candidate(current, candidate, local=local)
        self.assertEqual(status, "REJECTED")
        self.assertRule(findings, "B04")
        self.assertIs(retained, current)
        self.assertEqual(retained, snapshot)
        self.assertEqual(retained["auditEvents"], [])
        self.assertEqual(retained["gameRevisions"], [])

    def test_b04_integral_flow_agrees_with_exhaustive_small_partitions(self):
        self.assertEqual(assignment_status({}, {}, ()), ("UNIQUE", {}))
        nodes = list(product(range(2), repeat=2))
        full = range(4)
        for all_amounts in product(full, repeat=4):
            requirements, capacity = all_amounts[:2], all_amounts[2:]
            for mask in range(16):
                edges = {node for i, node in enumerate(nodes) if mask & (1 << i)}
                possibilities = carry_splits(requirements, capacity, edges)
                expected = "IMPOSSIBLE" if not possibilities else "UNIQUE" if len(possibilities) == 1 else "AMBIGUOUS"
                actual, _ = assignment_status(dict(enumerate(requirements)), dict(enumerate(capacity)), edges)
                self.assertEqual(actual, expected, (all_amounts, edges))

    def test_b05_refuses_unwitnessed_exchange_and_proves_documented_boundaries(self):
        data, keys = observed_exchange()
        before = deepcopy(data)
        self.assertRule(list(exchange_boundary_errors(data, index(data), {})), "exchange_boundary_unproven")
        witnesses = {INTENT: [{keys[0], keys[2]}, {keys[1], keys[3]}]}
        self.assertEqual(list(exchange_boundary_errors(data, index(data), witnesses)), [])
        crossed = {INTENT: [{keys[0], keys[3]}, {keys[1], keys[2]}]}
        self.assertRule(list(exchange_boundary_errors(data, index(data), crossed)), "exchange_boundary_unbalanced")
        duplicate = {INTENT: [{keys[0], keys[2]}, {keys[0], keys[3]}]}
        self.assertRule(list(exchange_boundary_errors(data, index(data), duplicate)), "invalid_exchange_boundary")
        self.assertEqual(data, before)

    def test_b05_candidate_audit_cannot_certify_its_own_exchange_boundary(self):
        data, keys = observed_exchange()
        intent = data["operationIntents"][0]
        intent["operationType"] = "CHIP_EXCHANGE"
        keep = {keys[0], keys[2]}
        proof = intent["resolutionEvidence"]
        proof["chipAssignments"] = [row for row in proof["chipAssignments"]
                                     if (row["fact"]["observationId"], row["fact"]["observationMovementId"]) in keep]
        wanted = {row["movementId"] for row in proof["chipAssignments"]}
        for row in data["chipMovements"]:
            row["type"] = "EXCHANGE_IN" if row["source"] == "IN_GAME" else "EXCHANGE_OUT"
        document = event("CHIP_EXCHANGE_COMMITTED", 3, {"chips": {"movementIds": sorted(wanted)}}, intent=INTENT, player=PLAYER1)
        document["sessionId"] = SESSION
        data["auditEvents"] = [document]
        self.assertRule(list(exchange_boundary_errors(data, index(data), {})), "exchange_boundary_unproven")
        self.assertEqual(list(exchange_boundary_errors(data, index(data), {INTENT: [keep]})), [])

    def test_b05_unbound_in_game_adjustment_cannot_be_used_as_accounting_only(self):
        data, _ = observed_exchange()
        data["operationIntents"].clear()
        self.assertRule(list(exchange_boundary_errors(data, index(data), {})), "adjustment_without_verified_exchange")
        for row in data["chipMovements"]:
            row.update(source="AVAILABLE", destination="DISABLED", sessionId=None)
        self.assertEqual(list(exchange_boundary_errors(data, index(data), {})), [])

    def test_b05_refusal_keeps_active_recovery_without_financial_side_effects(self):
        current, local = minimal_database()
        root = current["metadata"][0]
        root["activeOperationIntentId"] = INTENT
        root["safetyGates"].update(chipInventoryRequired=True, locks=[{
            "lock": "RECOVERY_REQUIRED", "reason": "Nieznana granica wymiany", "activatedAt": TS,
        }])
        raw, _ = observed_exchange()
        modeled = raw["operationIntents"][0]
        source_proof = modeled["resolutionEvidence"]
        intent = synthesize(RECORDS["operationIntents"])
        observation = {**modeled["observations"][0], "dataGenerationId": root["dataGenerationId"]}
        payload = synthesize(next(branch for branch in DEFS["OperationPayload"]["oneOf"]
                              if branch["properties"]["kind"]["const"] == "GAME_SETTLEMENT"))
        payload["sessionId"] = SESSION
        intent.update(id=INTENT, operationType="GAME_SETTLEMENT", sessionId=SESSION, status="RECOVERY_REQUIRED",
                      dataGenerationId=root["dataGenerationId"], payload=payload, observations=[observation],
                      selectedObservations=[], resolutionEvidence=None, committedTransactionIds=[],
                      committedMovementIds=[], terminalFundingEvents=[], fundingClosures=[], resolvedAt=None,
                      resolutionType=None)
        intent["planHash"] = plan_hash(intent)
        current["operationIntents"] = [intent]
        candidate = deepcopy(current)
        terminal = candidate["operationIntents"][0]
        terminal.pop("activeSlot")
        terminal.update(status="RESOLVED_PARTIAL", selectedObservations=source_proof["selectedObservations"],
                        resolutionEvidence={**synthesize(DEFS["ResolutionEvidence"]), **source_proof},
                        resolvedAt=TS, resolutionType="COMMIT_PARTIAL",
                        committedMovementIds=source_proof["chipMovementIds"])
        candidate["chipMovements"] = raw["chipMovements"]
        candidate["metadata"][0].update(activeOperationIntentId=None, businessRevision=3, recoveryRevision=3, technicalRevision=3)
        candidate["metadata"][0]["safetyGates"].update(chipInventoryRequired=False, locks=[])
        snapshot = deepcopy(current)
        self.assertTrue(validator("operationIntents").is_valid(terminal))
        status, retained, findings = review_candidate(current, candidate, local=local, verified=VerifiedEvidence())
        self.assertEqual(status, "RECOVERY_REQUIRED")
        self.assertRule(findings, "exchange_boundary_unproven")
        self.assertIs(retained, current)
        self.assertEqual(retained, snapshot)
        self.assertTrue(retained["metadata"][0]["safetyGates"]["chipInventoryRequired"])
        self.assertEqual(retained["operationIntents"][0]["status"], "RECOVERY_REQUIRED")
        self.assertEqual(retained["chipMovements"], [])
        self.assertEqual(retained["auditEvents"], [])
