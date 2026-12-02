"""DEC-553 fixtures sourced from separate facts, entries and movement projections."""

from dataclasses import replace
from copy import deepcopy
import unittest
from uuid import UUID

import contracts
from funding import VerifiedOpeningContext, active_projection, financial_errors, reconstruction_errors, stored_funding_errors
from schemas import RECORDS, validator

NOW = "2026-12-02T18:00:00.000Z"


def ident(n):
    return str(UUID(int=n, version=4))


def reference(value):
    return {"kind": "CHIP_INVENTORY", "id": value}


def fixture():
    control_id, batch_id, session_id, player_id, participant_id, chip_version, chip_color, check = map(ident, range(1, 9))
    receipt, returned, funding, movement, tx_in, tx_out, cash, pool, reserve, e1, e2, e3, e4, e5, generation = map(ident, range(9, 24))
    raw = [(receipt, "OMITTED_RECEIPT", 2000), (returned, "OMITTED_WITHDRAWAL", 500)]
    facts = [{"factId": key, "kind": kind, "amountCents": amount, "playerId": player_id, "occurredAt": None,
              "observedAt": NOW, "basis": f"Obserwacja operatora {kind}", "referenceIds": [reference(check)]}
             for key, kind, amount in raw]
    proof = {
        "sessionId": session_id, "participantId": participant_id, "playerId": player_id, "type": "REBUY", "source": "CASH",
        "receivedFactIds": [receipt], "returnedFactIds": [returned], "reserveUsedCents": 0, "allocatedCents": 1500,
        "cashAddedToReserveCents": 0, "issuedChips": [{"colorId": chip_color, "quantity": 3}], "occurredAt": None,
        "basis": "Trzy żetony po 500 i zwrot 500", "references": [reference(check)],
    }
    event = {
        "fundingId": funding, "type": "REBUY", "playerId": player_id, "cashReceivedCents": 2000, "cashReturnedCents": 500,
        "reserveUsedCents": 0, "allocatedCents": 1500, "cashAddedToReserveCents": 0, "issuedChips": proof["issuedChips"],
        "transactionIds": [tx_in, tx_out], "movementIds": [movement], "confirmedAt": None, "operationIntentId": None,
        "provenance": {"kind": "RECONSTRUCTED", "controlId": control_id, "batchId": batch_id},
    }
    batch = {
        "batchId": batch_id, "cause": "CR03", "kind": "RECORD_CORRECTION", "facts": facts, "references": [reference(check)],
        "assignments": [{"factId": receipt, "entryId": e1, "amountCents": 2000},
                        {"factId": returned, "entryId": e4, "amountCents": 500}],
        "fundingSessionId": session_id, "fundingEvents": [event], "fundingProofs": [proof],
        "fundingBindings": [{"proofIndex": 0, "fundingId": funding}], "transactionIds": [tx_in, tx_out], "operationIntentId": None,
        "reason": "Pominięte, udokumentowane dokupienie", "confirmedAt": NOW, "technicalRevision": 3, "dataGenerationId": generation,
    }
    accounts = {
        cash: {"type": "CASH", "ownerId": None},
        pool: {"type": "GAME_POOL", "ownerId": session_id},
        reserve: {"type": "PLAYER_RESERVE", "ownerId": player_id},
    }
    entries = {row_id: {"transactionId": tx, "accountId": account, "signedAmountCents": amount}
               for row_id, tx, account, amount in (
                   (e1, tx_in, cash, 2000), (e2, tx_in, pool, -1500), (e3, tx_in, reserve, -500),
                   (e4, tx_out, cash, -500), (e5, tx_out, reserve, 500),
               )}
    transactions = {key: {"id": key, "cashEffectType": "RECORD_CORRECTION", "playerId": player_id} for key in (tx_in, tx_out)}
    movements = {movement: {
        "chipColorId": chip_color, "quantity": 3, "playerId": player_id, "source": "AVAILABLE", "destination": "IN_GAME",
        "chipSetVersionId": chip_version, "sessionId": session_id, "denominationCents": 500, "operationIntentId": None,
    }}
    contexts = {participant_id: VerifiedOpeningContext(
        participant=participant_id, player=player_id, session=session_id, chip_version=chip_version,
        denominations={chip_color: 500}, reserve_before=0, starting_limit=1000, funded_before=True, may_open=False, may_rebuy=True,
        physical_fact_identity={receipt: "observed-receipt-1", returned: "observed-change-1"},
        shipped_chips={chip_color: 3}, verified_references=frozenset({("CHIP_INVENTORY", check, None, None)}),
    )}
    return control_id, batch, contexts, accounts, entries, transactions, movements


class FundingTests(unittest.TestCase):
    def test_partial_rebuy_reconstruction_uses_both_in_and_out_entries(self):
        parameters = fixture()
        batch = parameters[1]
        self.assertTrue(validator("CashControlEvidenceBatch").is_valid(batch))
        self.assertEqual(list(reconstruction_errors(*parameters)), [])
        self.assertEqual(sum(row["signedAmountCents"] for row in parameters[4].values()), 0)
        self.assertEqual(batch["fundingEvents"][0]["cashReceivedCents"] - batch["fundingEvents"][0]["cashReturnedCents"], 1500)

    def test_rejects_repeated_reconstruction_by_funding_fact_entry_and_physical_identity(self):
        parameters = fixture()
        batch = parameters[1]
        kwargs = {
            "previous_funding_ids": [batch["fundingEvents"][0]["fundingId"]],
            "previous_fact_ids": [batch["facts"][0]["factId"]],
            "previous_identities": ["observed-receipt-1"],
            "previous_entry_ids": [batch["assignments"][0]["entryId"]],
            "previous_movements": batch["fundingEvents"][0]["movementIds"],
        }
        errors = set(reconstruction_errors(*parameters, **kwargs))
        self.assertTrue({"duplicated_funding_id", "duplicated_batch_fact", "funding_fact_reuse_or_identity_unknown",
                         "assignment_invalid_reference_or_reuse", "funding_movement_reuse_or_missing"} <= errors)

    def test_reconstruct_bijection_and_no_fictional_intent(self):
        parameters = fixture()
        batch = parameters[1]
        batch["fundingBindings"][0]["proofIndex"] = 1
        self.assertIn("funding_binding_bijection", list(reconstruction_errors(*parameters)))
        batch["fundingBindings"][0]["proofIndex"] = 0
        batch["fundingEvents"][0]["operationIntentId"] = ident(501)
        self.assertIn("fictional_intent", list(reconstruction_errors(*parameters)))
        contexts = parameters[2]
        key, context = next(iter(contexts.items()))
        contexts[key] = replace(context, matching_intent=True)
        self.assertIn("existing_intent_requires_recovery", list(reconstruction_errors(*parameters)))

    def test_rejects_equal_net_cash_using_unproven_gross_or_identity(self):
        parameters = fixture()
        batch = parameters[1]
        batch["fundingEvents"][0].update(cashReceivedCents=1500, cashReturnedCents=0)
        errors = list(reconstruction_errors(*parameters))
        self.assertIn("proof_event_gross_disagreement", errors)
        contexts = parameters[2]
        key, context = next(iter(contexts.items()))
        contexts[key] = replace(context, physical_fact_identity={})
        self.assertIn("funding_fact_reuse_or_identity_unknown", list(reconstruction_errors(*parameters)))

    def test_wrong_owner_and_same_value_different_color_fail(self):
        parameters = fixture()
        batch, movements = parameters[1], parameters[-1]
        batch["facts"][0]["playerId"] = ident(500)
        next(iter(movements.values()))["chipColorId"] = ident(600)
        errors = list(reconstruction_errors(*parameters))
        self.assertIn("funding_fact_owner_or_direction", errors)
        self.assertIn("funding_movement_context", errors)
        self.assertIn("funding_movement_quantity", errors)

    def test_funding_closure_applies_to_original_and_reconstructed_exactly_once(self):
        event = fixture()[1]["fundingEvents"][0]
        original = {**event, "fundingId": ident(502), "provenance": {"kind": "ORIGINAL"}, "operationIntentId": ident(503), "confirmedAt": NOW}
        refund = {"fundingId": event["fundingId"], "action": "REFUND", "refundedCashCents": 1500}
        keep = {"fundingId": original["fundingId"], "action": "KEEP", "refundedCashCents": 0}
        self.assertEqual(len(active_projection([original], [event], [])), 2)
        self.assertEqual(active_projection([original], [event], [refund, keep]), {})
        with self.assertRaisesRegex(ValueError, "duplicated"):
            active_projection([original], [event], [refund, refund])
        with self.assertRaisesRegex(ValueError, "exceeds"):
            active_projection([original], [event], [{**refund, "refundedCashCents": 2000}])

    def test_financial_identity_uses_exact_large_integer_intermediates(self):
        event = deepcopy(fixture()[1]["fundingEvents"][0])
        color = event["issuedChips"][0]["colorId"]
        maximum = (2**53 - 1)
        event.update(cashReceivedCents=maximum, reserveUsedCents=20, allocatedCents=15,
                     cashAddedToReserveCents=maximum, cashReturnedCents=5)
        self.assertEqual(list(financial_errors(event, {color: 5})), [])
        event["cashReturnedCents"] = 6
        self.assertIn("funding_balanced_gross", list(financial_errors(event, {color: 5})))

    def test_retained_batch_identity_and_snapshot_copies_are_checked_separately(self):
        control, batch, _, _, _, transactions, movements = fixture()
        event = batch["fundingEvents"][0]
        scope = {"id": control, "resolutionEvidence": [batch]}
        snapshot = {"id": ident(502), "snapshot": {"fundingEvents": [deepcopy(event)], "sessionId": batch["fundingSessionId"]}}
        data = {key: [] for key in RECORDS}
        data["cashReconciliations"] = [scope]
        data["gameRevisions"] = [snapshot]
        index = {key: {} for key in RECORDS}
        index["ledgerTransactions"] = transactions
        index["chipMovements"] = movements
        index["chipInventories"][batch["references"][0]["id"]] = {}
        index["cashReconciliations"][control] = scope
        version = next(iter(movements.values()))["chipSetVersionId"]
        data["chipSets"] = [{"id": version, "colors": [
            {"colorId": event["issuedChips"][0]["colorId"], "denominationCents": 500},
        ]}]
        self.assertEqual(list(stored_funding_errors(data, index)), [])
        snapshot["snapshot"]["fundingEvents"][0]["cashReceivedCents"] -= 500
        self.assertIn(("source_snapshot_funding_disagreement", event["fundingId"]), set(stored_funding_errors(data, index)))
        repeat = deepcopy(batch)
        scope["resolutionEvidence"].append(repeat)
        failures = set(stored_funding_errors(data, index))
        self.assertIn(("duplicate_cash_batch", batch["batchId"]), failures)
        self.assertIn(("duplicate_funding_id", event["fundingId"]), failures)
        self.assertIn(("reused_reconstruction_entry", batch["batchId"]), failures)
