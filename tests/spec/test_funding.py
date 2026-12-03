"""Funding evidence retained by the active architecture."""
import unittest
from uuid import UUID

from funding import financial_errors


def ident(n):
    return str(UUID(int=n, version=4))



def funding_example():
    return {
        "fundingId": ident(31), "playerId": ident(32), "type": "REBUY", "cashReceivedCents": 2000,
        "cashReturnedCents": 500, "reserveUsedCents": 0, "allocatedCents": 1500,
        "cashAddedToReserveCents": 0, "issuedChips": [{"colorId": ident(33), "quantity": 3}],
        "transactionIds": [ident(34)], "movementIds": [ident(35)], "confirmedAt": "2026-12-02T18:00:00.000Z",
        "operationIntentId": ident(36), "provenance": {"kind": "ORIGINAL"},
    }


class FundingTests(unittest.TestCase):
    def test_financial_identity_uses_exact_large_integer_intermediates(self):
        from schemas import SAFE

        funding = funding_example()
        funding.update(cashReceivedCents=SAFE, reserveUsedCents=SAFE, allocatedCents=SAFE,
                       cashAddedToReserveCents=SAFE, cashReturnedCents=0,
                       issuedChips=[{"colorId": ident(33), "quantity": 1}])
        self.assertEqual(list(financial_errors(funding, {ident(33): SAFE})), [])
        funding["cashAddedToReserveCents"] -= 1
        self.assertIn("funding_balanced_gross", list(financial_errors(funding, {ident(33): SAFE})))
