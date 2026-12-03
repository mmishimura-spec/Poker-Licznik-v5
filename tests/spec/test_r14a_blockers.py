"""Finite counterexamples and executable witnesses for R1.4A.

These are analytical projections. An alternative interpretation varies only
the externally observed event, the carry-to-entry relation or the exchange
boundary. No interpretation is added to the persisted contract.
"""

from collections import Counter, defaultdict
from copy import deepcopy
from dataclasses import replace
from itertools import permutations
import unittest

import contracts
from effect_proofs import cash_assignment_errors, chip_assignment_errors
from finance import entries_by_transaction, funding_booking_errors
from funding import reconstruction_errors, reference_exists
from recovery_history import settlement_recovery_errors
from retained_funding import retained_proof_errors
from schemas import validator
from test_funding import fixture, ident
from test_r13_finance import CASH, INTENT, PLAYER1, POOL, RES1, SESSION, data_for, index, move, tx
from test_r14_history import reconstruction


def single_receipt():
    control, batch, contexts, accounts, entries, transactions, movements = fixture()
    proof = batch["fundingProofs"][0]
    source = batch["fundingEvents"][0]
    omitted = proof["returnedFactIds"].pop()
    batch["facts"] = [row for row in batch["facts"] if row["factId"] != omitted]
    batch["assignments"] = [row for row in batch["assignments"] if row["factId"] != omitted]
    omitted_tx = batch["transactionIds"].pop()
    source.update(cashReturnedCents=0, cashAddedToReserveCents=500)
    source["transactionIds"].remove(omitted_tx)
    proof["cashAddedToReserveCents"] = 500
    entries = {key: row for key, row in entries.items() if row["transactionId"] != omitted_tx}
    del transactions[omitted_tx]
    contexts = {key: replace(value, physical_fact_identity={
        fact: token for fact, token in value.physical_fact_identity.items() if fact != omitted
    }) for key, value in contexts.items()}
    return control, batch, contexts, accounts, entries, transactions, movements


def second_reconstruction():
    control_id, batch, contexts, accounts, entries, transactions, movements = single_receipt()
    source = batch["fundingEvents"][0]
    remap = {
        key: ident(3000 + position) for position, key in enumerate(
            [control_id, batch["batchId"], source["fundingId"], *entries, *transactions, *movements,
             *(row["factId"] for row in batch["facts"])]
        )
    }

    def new_ids(value):
        if isinstance(value, dict):
            return {remap.get(key, key): new_ids(child) for key, child in value.items()}
        if isinstance(value, list):
            return [new_ids(child) for child in value]
        if isinstance(value, str):
            return remap.get(value, value)
        return value

    return [new_ids(value) for value in (control_id, batch)] + [
        contexts, accounts, new_ids(entries), new_ids(transactions), new_ids(movements),
    ]


def carry_image():
    book = tx(101, "CORRECTION", 2, [(CASH, 10), (RES1, 5), (RES1, 5), (POOL, -10), (POOL, -10)],
              player=PLAYER1, intent=INTENT, effect="CASH_IN")
    data = data_for([book])
    entry = book[1]
    incoming, pool = entry[0], entry[3:]
    funding = [ident(1600), ident(1601)]
    observation = ident(1610)
    facts = {}
    allocations = []
    splits = []
    for position, (key, destination) in enumerate(zip(funding, pool)):
        movement = ident(1620 + position)
        ref = {"observationId": observation, "observationMovementId": movement}
        facts[observation, movement] = (1, {"direction": "CASH_IN", "playerId": PLAYER1, "fundingId": key, "amountCents": 5})
        allocations.append({"kind": "LEDGER", "fact": ref, "amountCents": 5, "entryId": incoming["id"]})
        splits.append({"fact": ref, "cashEntryId": incoming["id"], "amountCents": 5, "playerId": PLAYER1,
                       "fundingId": key, "counterparts": [{"entryId": destination["id"], "amountCents": 5}]})
    sources = [{"fundingId": key, "playerId": PLAYER1, "allocatedCents": 10, "reserveUsedCents": 5,
                "cashReceivedCents": 5, "cashAddedToReserveCents": 0, "cashReturnedCents": 0,
                "transactionIds": [book[0]["id"]], "movementIds": [], "issuedChips": []} for key in funding]
    # The source records are projections of the mixed correction. Chip issue
    # and phase checks are outside this isolated accounting projection.
    data["gameRevisions"] = [{"id": ident(1630), "snapshot": {"sessionId": SESSION, "fundingEvents": sources}}]
    intent = {"id": INTENT, "operationType": "CORRECTION", "sessionId": SESSION, "terminalFundingEvents": []}
    proof = {"ledgerTransactionIds": [book[0]["id"]], "cashAssignments": allocations, "cashSourceAllocations": splits}
    return data, intent, proof, facts


def carry_splits(requirements, capacity, allowed):
    """Enumerate 2-by-2 integer assignments with exact rows, columns and bounds."""
    result = []
    for first in range(min(requirements[0], capacity[0]) + 1):
        matrix = ((first, requirements[0] - first), (capacity[0] - first, requirements[1] - (capacity[0] - first)))
        if (all(value >= 0 and (not value or (r, c) in allowed)
                for r, row in enumerate(matrix) for c, value in enumerate(row))
            and tuple(map(sum, zip(*matrix))) == capacity):
            result.append(matrix)
    return result


def exchange_image():
    observation = ident(1800)
    version = ident(1801)
    operation = ident(1802)
    rows = []
    facts = []
    assignments = []
    for position, (value, units, entering) in enumerate(((5, 2, False), (5, 4, False), (10, 1, True), (20, 1, True))):
        source, destination = ("AVAILABLE", "IN_GAME") if entering else ("IN_GAME", "AVAILABLE")
        row = move(1811 + position, "INVENTORY_ADJUSTMENT", 3, ident(1830 + value), units, source, destination, intent=INTENT)
        row.update(denominationCents=value, operationId=operation, chipSetVersionId=version,
                   movementKey=f"r14a-{position}", createdAt="2026-12-02T18:00:00.000Z",
                   reason="Potwierdzony ruch podczas uzgodnienia")
        rows.append(row)
        fact_id = ident(1820 + position)
        facts.append({"kind": "UNPLANNED", "observationMovementId": fact_id, "movementPlanId": None,
                      "reason": row["reason"], "colorId": row["chipColorId"], "chipSetVersionId": version,
                      "quantity": units, "denominationCents": value, "source": source, "destination": destination,
                      "playerId": PLAYER1})
        assignments.append({"fact": {"observationId": observation, "observationMovementId": fact_id},
                            "movementId": row["id"], "quantity": units})
    proof = {"selectedObservations": [{"scope": {"kind": "ORIGINAL", "intentId": INTENT}, "observationId": observation}],
             "chipAssignments": assignments, "chipMovementIds": [row["id"] for row in rows]}
    intent = {"id": INTENT, "operationType": "GAME_SETTLEMENT", "sessionId": SESSION, "recoverySteps": [],
              "committedMovementIds": proof["chipMovementIds"], "resolutionEvidence": proof,
              "observations": [{"observationId": observation, "confirmedByOperator": True, "chipMovements": facts}]}
    return {"operationIntents": [intent], "chipMovements": rows}, proof, facts


def exchange_values(rows, pairs):
    values = {row["id"]: row["quantity"] * row["denominationCents"] for row in rows}
    return [(values[first], values[second]) for first, second in pairs]


class BlockerTests(unittest.TestCase):
    def test_b03_same_records_can_describe_repeat_or_distinct_physical_facts(self):
        _, old_batch, old_contexts, _, old_entries, _, old_moves = single_receipt()
        args = second_reconstruction()
        batch = args[1]
        old_ids = [row["factId"] for row in old_batch["facts"]]
        ids = [row["factId"] for row in batch["facts"]]
        self.assertTrue(set(old_ids).isdisjoint(ids))
        self.assertEqual([row["referenceIds"] for row in old_batch["facts"]],
                         [row["referenceIds"] for row in batch["facts"]])
        self.assertTrue(validator("CashControlEvidenceBatch").is_valid(old_batch))
        self.assertTrue(validator("CashControlEvidenceBatch").is_valid(batch))
        frozen = deepcopy(batch)
        player, context = next(iter(old_contexts.items()))
        options = {"previous_funding_ids": [row["fundingId"] for row in old_batch["fundingEvents"]],
                   "previous_fact_ids": old_ids, "previous_identities": context.physical_fact_identity.values(),
                   "previous_entry_ids": old_entries, "previous_movements": old_moves}

        def verify(identities):
            args[2] = {player: replace(context, physical_fact_identity=identities)}
            return list(reconstruction_errors(*args, **options))

        repeated = {new: context.physical_fact_identity[old] for old, new in zip(old_ids, ids)}
        distinct = {new: f"separately-verified-{n}" for n, new in enumerate(ids)}
        self.assertIn("funding_fact_reuse_or_identity_unknown", verify(repeated))
        self.assertEqual(verify(distinct), [])
        self.assertEqual(batch, frozen)

    def test_b03_explicit_prior_intent_evidence_disambiguates(self):
        _, lookup, batch = reconstruction()
        proof = batch["fundingProofs"][0]
        self.assertEqual(list(retained_proof_errors(batch, lookup)), [])
        ref = {"kind": "PHYSICAL_OBSERVATION", "intentId": INTENT, "observationId": ident(1639)}
        batch["facts"][0]["referenceIds"].append(ref)
        lookup["operationIntents"][INTENT] = {"sessionId": proof["sessionId"], "playerId": proof["playerId"],
                                              "operationType": "REBUY", "payload": {"fundingId": ident(1638)},
                                              "observations": [{"observationId": ref["observationId"]}], "recoverySteps": []}
        self.assertTrue(reference_exists(ref, lookup))
        self.assertTrue(any("funding_fact_already_belongs_to_intent" in row for row in retained_proof_errors(batch, lookup)))

    def test_b04_same_durable_cash_links_leave_six_exact_carry_splits(self):
        data, intent, proof, facts = carry_image()
        self.assertEqual(sum(row["signedAmountCents"] for row in data["ledgerEntries"]), 0)
        self.assertEqual(list(cash_assignment_errors(intent, proof, facts, index(data),
                                                    entries_by_transaction(data["ledgerEntries"]), Counter())), [])
        self.assertEqual(list(funding_booking_errors(data, index(data))), [])
        sources = data["gameRevisions"][0]["snapshot"]["fundingEvents"]
        carry = tuple(row["reserveUsedCents"] for row in sources)
        by_value = defaultdict(int)
        for split in proof["cashSourceAllocations"]:
            for row in split["counterparts"]:
                by_value[row["entryId"]] += row["amountCents"]
        residual = tuple(-row["signedAmountCents"] - by_value[row["id"]] for row in data["ledgerEntries"]
                         if row["accountId"] == POOL)
        self.assertEqual(sorted(by_value.values()), [5, 5])
        candidates = carry_splits(carry, residual, {(0, 0), (0, 1), (1, 0), (1, 1)})
        self.assertEqual(len(candidates), 6)
        self.assertIn(((5, 0), (0, 5)), candidates)
        self.assertIn(((0, 5), (5, 0)), candidates)

    def test_b04_existing_exclusive_transactions_make_the_split_unique(self):
        first, first_lines = tx(141, "CARRY_IN", 2, [(RES1, 5), (POOL, -5)], player=PLAYER1)
        second, second_lines = tx(142, "CARRY_IN", 2, [(RES1, 5), (POOL, -5)], player=PLAYER1)
        existing = [(first["id"],), (second["id"],)]
        destinations = [first_lines[1], second_lines[1]]
        allowed = {(r, c) for r, tx_ids in enumerate(existing) for c, item in enumerate(destinations)
                   if item["transactionId"] in tx_ids}
        self.assertEqual(carry_splits((5, 5), tuple(-row["signedAmountCents"] for row in destinations), allowed),
                         [((5, 0), (0, 5))])
        self.assertEqual(carry_splits((5, 5), (4, 6), allowed), [])

    def test_b05_identical_movements_allow_valid_and_invalid_exchange_histories(self):
        data, proof, facts = exchange_image()
        rows = data["chipMovements"]
        self.assertTrue(all(validator("chipMovements").is_valid(row) for row in rows))
        self.assertTrue(all(validator("ObservedChipMovement").is_valid(row) for row in facts))
        timestamps = {(proof["selectedObservations"][0]["observationId"], row["observationMovementId"]): (2, row)
                      for row in facts}
        self.assertEqual(list(chip_assignment_errors(data["operationIntents"][0], proof, timestamps, index(data), Counter())), [])
        self.assertEqual(list(settlement_recovery_errors(data, index(data))), [])
        issued = [row["id"] for row in rows[2:]]
        returned = [row["id"] for row in rows[:2]]
        outcomes = [exchange_values(rows, zip(returned, pairing)) for pairing in permutations(issued)]
        self.assertEqual(outcomes, [[(10, 10), (20, 20)], [(10, 20), (20, 10)]])
        self.assertEqual([all(a == b for a, b in result) for result in outcomes], [True, False])

    def test_b05_an_independently_identified_exchange_must_balance_on_its_own(self):
        data, _, _ = exchange_image()
        rows = data["chipMovements"]
        # These projections model separately established boundaries. Neither
        # adjacency nor denomination matching identifies the real boundary.
        for pair, allowed in (((rows[0], rows[2]), True), ((rows[0], rows[3]), False)):
            scoped = deepcopy(data)
            identities = {row["id"] for row in pair}
            scoped["chipMovements"] = list(pair)
            intent = scoped["operationIntents"][0]
            intent["committedMovementIds"] = list(identities)
            intent["resolutionEvidence"]["chipAssignments"] = [
                row for row in intent["resolutionEvidence"]["chipAssignments"] if row["movementId"] in identities
            ]
            self.assertEqual(not list(settlement_recovery_errors(scoped, index(scoped))), allowed)
