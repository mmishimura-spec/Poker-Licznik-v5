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
from recovery_history import settlement_recovery_errors
from schemas import validator
from test_funding import ident
from test_r13_finance import CASH, INTENT, PLAYER1, POOL, RES1, SESSION, data_for, index, move, tx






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
