"""Accounting and chip evidence examples with independent expected amounts."""

from collections import defaultdict
from copy import deepcopy
import unittest

import contracts
from domain import check_database
from effect_proofs import cash_control_booking_errors, terminal_effect_errors
from finance import exchange_errors, funding_booking_errors, posting_errors, snapshot_booking_reference_errors
from settlements import terminal_projection_errors
from test_continuation import event
from test_domain import minimal_database
from test_funding import ident
from test_structure import H
from schemas import SAFE

PLAYER1, PLAYER2, GAME, SESSION, CASH, RES1, RES2, POOL, INTENT, FUNDING = map(ident, range(1000, 1010))
BLUE, RED, VERSION = map(ident, range(1020, 1023))


def index(data):
    return defaultdict(dict, {table: {row["id"]: row for row in rows if "id" in row} for table, rows in data.items()})


def accounts():
    return [{"id": key, "type": kind, "ownerId": owner, "status": "ACTIVE"} for key, kind, owner in (
        (CASH, "CASH", None), (RES1, "PLAYER_RESERVE", PLAYER1), (RES2, "PLAYER_RESERVE", PLAYER2),
        (POOL, "GAME_POOL", SESSION),
    )]


def tx(n, kind, revision, postings, *, session_id=SESSION, player=None, intent=None, effect="NONE", reversal=None, batch=None, rev=None):
    key = ident(n)
    rows = [{"id": ident(n * 10 + k), "accountId": account, "transactionId": key, "signedAmountCents": amount}
            for k, (account, amount) in enumerate(postings)]
    return {"id": key, "type": kind, "businessRevision": revision, "sessionId": session_id, "playerId": player,
            "revisionId": rev, "operationIntentId": intent, "reversalOf": reversal, "cashEffectType": effect,
            "correctionBatchId": batch}, rows


def move(n, kind, revision, color, quantity, source, destination, *, intent=None, reversal=None):
    return {"id": ident(n), "type": kind, "businessRevision": revision, "sessionId": SESSION, "playerId": PLAYER1,
            "operationIntentId": intent, "transactionId": None, "reversalOf": reversal, "chipColorId": color, "sequenceInCommit": n,
            "chipSetVersionId": VERSION, "denominationCents": 5 if color == BLUE else 10, "quantity": quantity,
            "source": source, "destination": destination}


def data_for(books=(), movements=(), audits=()):
    return {"accounts": accounts(), "metadata": [{"businessRevision": 9}], "gameParticipants": [],
            "games": [], "gameRevisions": [], "operationIntents": [], "cashReconciliations": [], "chipInventories": [],
            "ledgerTransactions": [row for row, _ in books], "ledgerEntries": [line for _, lines in books for line in lines],
            "chipMovements": list(movements), "auditEvents": list(audits)}


def person(player, opening, rebuy, blue, red):
    return {"playerId": player, "openingContributionCents": opening, "rebuyContributionCents": rebuy,
            "rebuyCount": int(rebuy > 0), "finalValueCents": blue * 5 + red * 10,
            "finalChips": [{"colorId": BLUE, "quantity": blue}, {"colorId": RED, "quantity": red}]}


def snapshot(participants, funding, ledger_ids, movement_ids):
    return {"origin": "OPERATIONAL", "sessionId": SESSION, "gameId": GAME, "participants": participants,
            "chipSet": {"colors": [{"colorId": BLUE, "denominationCents": 5, "status": "ACTIVE"},
                                   {"colorId": RED, "denominationCents": 10, "status": "ACTIVE"}]},
            "fundingEvents": funding, "totals": {}, "ledgerTransactionIds": ledger_ids, "chipMovementIds": movement_ids}


def reference(revision):
    return {"revisionId": revision["id"], "revisionNumber": revision["revisionNumber"], "snapshotHash": H}


def settlement_fixture():
    first = tx(101, "BUY_IN", 1, [(CASH, 10), (POOL, -10)], player=PLAYER1, effect="CASH_IN")
    second = tx(102, "BUY_IN", 1, [(CASH, 10), (POOL, -10)], player=PLAYER2, effect="CASH_IN")
    settle = tx(103, "GAME_SETTLEMENT", 2, [(POOL, 20), (RES1, -5), (RES2, -15)], rev=ident(1070))
    opening_moves = [move(201, "INITIAL_DEAL", 1, BLUE, 2, "AVAILABLE", "IN_GAME"),
                     move(202, "INITIAL_DEAL", 1, RED, 1, "AVAILABLE", "IN_GAME")]
    returns = [move(203, "SETTLEMENT_RETURN", 2, BLUE, 2, "IN_GAME", "AVAILABLE"),
               move(204, "SETTLEMENT_RETURN", 2, RED, 1, "IN_GAME", "AVAILABLE")]
    funding = [{"fundingId": ident(n), "type": "OPENING", "playerId": player, "allocatedCents": 10}
               for n, player in ((1200, PLAYER1), (1201, PLAYER2))]
    revision = {"id": ident(1070), "gameId": GAME, "revisionNumber": 1, "previousRevisionId": None, "correctionBatchId": None,
                "snapshot": snapshot([person(PLAYER1, 10, 0, 1, 0), person(PLAYER2, 10, 0, 1, 1)],
                                     funding, [book[0]["id"] for book in (first, second, settle)],
                                     [row["id"] for row in opening_moves + returns])}
    audit = event("SESSION_SETTLED", 2, {"revision": reference(revision), "session": {"sessionId": SESSION, "gameId": GAME,
        "gameNumber": 1}, "ledger": {"transactionIds": [settle[0]["id"]]},
        "chips": {"movementIds": [row["id"] for row in returns]}}, player=None)
    audit["sessionId"] = SESSION
    data = data_for((first, second, settle), opening_moves + returns, [audit])
    data["gameRevisions"] = [revision]
    return data


def apply_correction(data, *, mode="RECORD_CORRECTION", alter_payout=True):
    old = data["gameRevisions"][-1]
    revision, batch = ident(1071), ident(1072)
    old_payout = ident(103)
    reversal = tx(111, "REVERSAL", 3, [(POOL, -20), (RES1, 5), (RES2, 15)], effect="RECORD_CORRECTION",
                  reversal=old_payout, batch=batch, rev=revision)
    new_payout = tx(112, "CORRECTION", 3, [(POOL, 20), (RES1, -15), (RES2, -5)], batch=batch, rev=revision)
    new = deepcopy(old)
    new.update(id=revision, revisionNumber=2, previousRevisionId=old["id"], correctionBatchId=batch)
    books = (reversal, new_payout) if alter_payout else ()
    if alter_payout:
        new["snapshot"]["participants"] = [person(PLAYER1, 10, 0, 1, 1), person(PLAYER2, 10, 0, 1, 0)]
        new["snapshot"]["ledgerTransactionIds"].remove(old_payout)
        new["snapshot"]["ledgerTransactionIds"].append(new_payout[0]["id"])
    data["gameRevisions"].append(new)
    data["ledgerTransactions"] += [row for row, _ in books]
    data["ledgerEntries"] += [row for _, lines in books for row in lines]
    row = event("CORRECTION_COMMITTED", 3, {"gameId": GAME, "previousRevision": reference(old), "newRevision": reference(new),
        "mode": mode, "correctionBatchId": batch, "ledger": {"transactionIds": [book[0]["id"] for book in books]},
        "chips": {"movementIds": []}}, player=None)
    row["sessionId"] = SESSION
    data["auditEvents"].append(row)
    return new


class FinanceTests(unittest.TestCase):
    def assertRule(self, errors, name):
        self.assertTrue(any(name in row for row in errors), name)

    def test_posting_patterns_enforce_account_and_cash_direction(self):
        cases = [
            ("OPENING_BALANCE", ((CASH, 20), (RES1, -20)), "NONE", None, None),
            ("BUY_IN", ((CASH, 20), (RES1, 5), (POOL, -25)), "CASH_IN", SESSION, PLAYER1),
            ("REBUY", ((CASH, 20), (POOL, -15), (RES1, -5)), "CASH_IN", SESSION, PLAYER1),
            ("REBUY", ((RES1, 5), (POOL, -5)), "NONE", SESSION, PLAYER1),
            ("CARRY_IN", ((RES1, 5), (POOL, -5)), "NONE", SESSION, PLAYER1),
            ("RESERVE_TRANSFER", ((POOL, 5), (RES1, -5)), "NONE", SESSION, None),
            ("GAME_SETTLEMENT", ((POOL, 10), (RES1, -5), (RES2, -5)), "NONE", SESSION, None),
            ("CASH_WITHDRAWAL", ((RES1, 5), (CASH, -5)), "CASH_OUT", None, PLAYER1),
            ("REFUND", ((RES1, 5), (CASH, -5)), "CASH_OUT", SESSION, PLAYER1),
            ("GAME_CANCELLATION", ((POOL, 5), (RES1, 5), (RES2, -5), (CASH, -5)), "CASH_OUT", SESSION, None),
        ]
        for n, (kind, lines, effect, session_id, player) in enumerate(cases, 10):
            with self.subTest(kind=kind, lines=lines):
                physical = effect in {"CASH_IN", "CASH_OUT"}
                book = tx(n, kind, 1, lines, session_id=session_id, player=player, effect=effect, intent=INTENT if physical else None)
                data = data_for([book])
                if physical:
                    self.assertRule(list(posting_errors(data, index(data))), "physical_cash_without_intent")
                    data["operationIntents"] = [{"id": INTENT, "playerId": player, "sessionId": session_id, "status": "COMMITTED",
                                                 "committedTransactionIds": [book[0]["id"]], "committedMovementIds": []}]
                self.assertEqual(list(posting_errors(data, index(data))), [])
                if effect != "NONE":
                    book[0]["cashEffectType"] = "NONE"
                    self.assertRule(list(posting_errors(data, index(data))), "posting_cash_effect")
                else:
                    for line in book[1]:
                        line["signedAmountCents"] *= -1
                    self.assertRule(list(posting_errors(data, index(data))), "posting_account_direction")

    def test_wrong_owners_and_foreign_session_cannot_balance_away(self):
        book = tx(120, "BUY_IN", 1, [(CASH, 10), (RES1, 5), (POOL, -15)], player=PLAYER1, effect="RECORD_CORRECTION")
        data = data_for([book])
        self.assertEqual(list(posting_errors(data, index(data))), [])
        book[1][1]["accountId"] = RES2
        data["accounts"][-1]["ownerId"] = ident(831)
        errors = list(posting_errors(data, index(data)))
        self.assertRule(errors, "posting_reserve_owner")
        self.assertRule(errors, "posting_pool_session")
        self.assertEqual(sum(row["signedAmountCents"] for row in book[1]), 0)

    def test_exact_balance_limits_at_database_entry(self):
        data, local = minimal_database()
        lines = data["ledgerEntries"]
        lines[0]["signedAmountCents"] = 100_000_000
        lines[1]["signedAmountCents"] = -100_000_000
        self.assertEqual(list(check_database(data, local=local)), [])
        lines[0]["signedAmountCents"] += 1
        lines[1]["signedAmountCents"] -= 1
        self.assertRule(list(check_database(data, local=local)), "ledger_domain_balance_limit")
        lines[0]["signedAmountCents"] = SAFE
        lines[1]["signedAmountCents"] = -(SAFE - 1)
        self.assertRule(list(check_database(data, local=local)), "DBI-05")

    def test_movement_and_intent_membership_same_commit_and_owner(self):
        book = tx(129, "BUY_IN", 2, [(CASH, 10), (POOL, -10)], player=PLAYER1, effect="CASH_IN", intent=INTENT)
        chip = move(501, "INITIAL_DEAL", 2, RED, 1, "AVAILABLE", "IN_GAME", intent=INTENT)
        chip["transactionId"] = book[0]["id"]
        data = data_for([book], [chip])
        intent = {"id": INTENT, "playerId": PLAYER1, "sessionId": SESSION, "status": "COMMITTED",
                  "committedTransactionIds": [book[0]["id"]], "committedMovementIds": [chip["id"]]}
        data["operationIntents"] = [intent]
        self.assertEqual(list(posting_errors(data, index(data))), [])
        chip["businessRevision"] += 1
        errors = list(posting_errors(data, index(data)))
        self.assertRule(errors, "movement_transaction_context")
        self.assertRule(errors, "intent_effects_split_across_commits")
        intent["committedMovementIds"].clear()
        self.assertRule(list(posting_errors(data, index(data))), "intent_effect_ownership")

    def test_exchange_value_and_journal_provenance(self):
        moves = [move(701, "EXCHANGE_IN", 2, BLUE, 2, "IN_GAME", "AVAILABLE"),
                 move(702, "EXCHANGE_OUT", 2, RED, 1, "AVAILABLE", "IN_GAME")]
        record = event("CHIP_EXCHANGE_COMMITTED", 2, {"chips": {"movementIds": [row["id"] for row in moves]}}, player=PLAYER1)
        record["sessionId"] = SESSION
        data = data_for(movements=moves, audits=[record])
        self.assertEqual(list(exchange_errors(data, index(data))), [])
        moves[0]["quantity"] = 1
        self.assertRule(list(exchange_errors(data, index(data))), "chip_exchange_equal_value")
        moves[1]["transactionId"] = ident(919)
        self.assertRule(list(exchange_errors(data, index(data))), "exchange_effects")

    def test_settlement_reserve_split_and_exact_colours(self):
        data = settlement_fixture()
        self.assertEqual(list(terminal_projection_errors(data, index(data))), [])
        data["ledgerEntries"][-2]["signedAmountCents"] = -15
        data["ledgerEntries"][-1]["signedAmountCents"] = -5
        errors = list(terminal_projection_errors(data, index(data)))
        self.assertRule(errors, "settlement_payout_per_player")
        self.assertEqual(sum(row["signedAmountCents"] for row in data["ledgerEntries"]), 0)
        data["ledgerEntries"][-2]["signedAmountCents"] = -5
        data["ledgerEntries"][-1]["signedAmountCents"] = -15
        snapshot = data["gameRevisions"][0]["snapshot"]
        snapshot["participants"][1]["finalChips"] = person(PLAYER2, 10, 0, 3, 0)["finalChips"]
        self.assertRule(list(terminal_projection_errors(data, index(data))), "DBI-24")
        snapshot["participants"][1]["finalChips"] = person(PLAYER2, 10, 0, 1, 1)["finalChips"]
        data["ledgerEntries"][1]["signedAmountCents"] -= 1
        self.assertRule(list(terminal_projection_errors(data, index(data))), "nonzero_pool_after_settlement")

    def test_settlement_rejects_movement_without_audited_return_and_wrong_commit(self):
        data = settlement_fixture()
        data["chipMovements"][-1]["businessRevision"] += 1
        self.assertRule(list(terminal_projection_errors(data, index(data))), "financial_revision_batch")
        data["chipMovements"][-1]["businessRevision"] -= 1
        data["auditEvents"][0]["payload"]["chips"]["movementIds"].pop()
        self.assertRule(list(terminal_projection_errors(data, index(data))), "DBI-24")

    def test_record_correction_reverses_prior_payout_and_validates_replacement(self):
        data = settlement_fixture()
        new = apply_correction(data)
        self.assertEqual(list(terminal_projection_errors(data, index(data))), [])
        data["auditEvents"][-1]["payload"]["ledger"]["transactionIds"].pop(0)
        self.assertRule(list(terminal_projection_errors(data, index(data))), "correction_reversal_and_replacement_payout")
        data["auditEvents"][-1]["payload"]["ledger"]["transactionIds"].insert(0, ident(111))
        new["snapshot"]["participants"][0]["finalChips"] = person(PLAYER1, 10, 0, 3, 0)["finalChips"]
        self.assertRule(list(terminal_projection_errors(data, index(data))), "DBI-24")

    def test_metadata_only_retains_financial_state_without_fictional_effects(self):
        data = settlement_fixture()
        new = apply_correction(data, mode="METADATA_ONLY", alter_payout=False)
        new["snapshot"]["gameDate"] = "2026-12-03"
        self.assertEqual(list(terminal_projection_errors(data, index(data))), [])
        new["snapshot"]["participants"][0]["openingContributionCents"] += 1
        self.assertRule(list(terminal_projection_errors(data, index(data))), "metadata_correction_effects")

    def test_terminal_cash_and_chip_proofs_cover_exactly_selected_effects(self):
        data = terminal_fixture()
        self.assertEqual(list(terminal_effect_errors(data, index(data))), [])
        proof = data["operationIntents"][0]["resolutionEvidence"]
        proof["cashSourceAllocations"][0]["counterparts"][0]["entryId"] = data["ledgerEntries"][0]["id"]
        self.assertRule(list(terminal_effect_errors(data, index(data))), "cash_counterpart")
        proof["chipAssignments"][0]["quantity"] += 1
        errors = list(terminal_effect_errors(data, index(data)))
        self.assertRule(errors, "chip_movement_coverage")
        self.assertRule(errors, "chip_fact_coverage")

    def test_same_cash_with_wrong_funding_or_reserve_owner_fails(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        intent["payload"]["fundingId"] = ident(813)
        self.assertRule(list(terminal_effect_errors(data, index(data))), "cash_assignment_funding_source")
        intent["payload"]["fundingId"] = FUNDING
        entry = data["ledgerEntries"][-1]
        entry.update(accountId=RES2)
        self.assertRule(list(terminal_effect_errors(data, index(data))), "cash_counterpart_owner")

    def test_facts_cannot_be_substituted_across_observations(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        app = intent["resolutionEvidence"]["cashAssignments"][0]
        app["fact"] = {**app["fact"], "observationId": ident(880)}
        self.assertRule(list(terminal_effect_errors(data, index(data))), "cash_assignment_selected_fact")
        intent["observations"][0]["effect"] = "UNKNOWN"
        self.assertRule(list(terminal_effect_errors(data, index(data))), "selected_physical_observation")

    def test_full_commit_cannot_book_a_different_plan_under_same_id(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        proof = intent["resolutionEvidence"]
        tx = data["ledgerTransactions"][0]
        entries = data["ledgerEntries"]
        for n, line in enumerate(entries):
            line["lineNumber"] = n
        planned = {**tx, "transactionId": tx["id"], "entries": [
            {"entryId": row["id"], **{key: row[key] for key in ("accountId", "signedAmountCents", "lineNumber")}}
            for row in entries
        ]}
        del planned["id"]
        movement = {**data["chipMovements"][0], "movementId": proof["chipMovementIds"][0]}
        del movement["id"]
        intent["status"] = "COMMITTED"
        intent["observations"][0]["effect"] = "FULL"
        intent["payload"]["planData"] = {"transactions": [planned], "movements": [movement]}
        self.assertEqual(list(terminal_effect_errors(data, index(data))), [])
        planned["entries"][0]["signedAmountCents"] += 1
        self.assertRule(list(terminal_effect_errors(data, index(data))), "full_commit_planned_ledger_entries")

    def test_cancelled_compensation_preserves_gross_and_funding_identity(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        intent["status"] = "CANCELLED"
        original = intent["observations"][0]
        inbound = original["cashMovements"][0]
        original["chipMovements"] = []
        out_id = ident(1220)
        outbound = {**inbound, "direction": "CASH_OUT", "observationMovementId": ident(1221)}
        substitute = {**original, "observationId": out_id, "technicalRevision": original["technicalRevision"] + 1,
                      "cashMovements": [outbound]}
        step_id = ident(1222)
        intent["recoverySteps"] = [{"stepId": step_id, "observations": [substitute]}]
        proof = intent["resolutionEvidence"]
        proof["selectedObservations"].append({"scope": {"kind": "STEP", "intentId": INTENT, "stepId": step_id},
                                              "observationId": out_id})
        proof["cashCompensations"] = [{"inFact": proof["cashAssignments"][0]["fact"],
                                        "outFact": {"observationId": out_id, "observationMovementId": outbound["observationMovementId"]},
                                        "amountCents": 10}]
        proof.update(cashOutCents=10, cashAssignments=[], cashSourceAllocations=[], chipAssignments=[],
                     ledgerTransactionIds=[], chipMovementIds=[])
        self.assertEqual(list(terminal_effect_errors(data, index(data))), [])
        outbound["fundingId"] = ident(1223)
        errors = list(terminal_effect_errors(data, index(data)))
        self.assertRule(errors, "compensation_context")
        self.assertRule(errors, "cancelled_intent_has_net_effect")
        outbound["fundingId"] = FUNDING
        intent["operationType"] = "REBUY"
        intent["terminalFundingEvents"] = [{"fundingId": FUNDING, "cashReturnedCents": 10}]
        self.assertRule(list(terminal_effect_errors(data, index(data))), "rebuy_surplus_requires_gross_postings")


    def test_booked_funding_has_actual_pool_credit_cash_gross_and_issue(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        book = data["ledgerTransactions"][0]
        chip = data["chipMovements"][0]
        intent["terminalFundingEvents"] = [{
            "fundingId": FUNDING, "playerId": PLAYER1, "allocatedCents": 10, "reserveUsedCents": 0,
            "cashAddedToReserveCents": 0, "cashReceivedCents": 10, "cashReturnedCents": 0,
            "transactionIds": [book["id"]], "movementIds": [chip["id"]],
            "issuedChips": [{"colorId": RED, "quantity": 1}],
        }]
        self.assertEqual(list(funding_booking_errors(data, index(data))), [])
        chip.update(chipColorId=BLUE, quantity=2, denominationCents=5)
        self.assertRule(list(funding_booking_errors(data, index(data))), "funding_booked_chip_quantities")
        data["ledgerEntries"][-1]["accountId"] = RES1
        self.assertRule(list(funding_booking_errors(data, index(data))), "funding_pool_or_reserve_booked_amount")
        book["sessionId"] = ident(812)
        self.assertRule(list(funding_booking_errors(data, index(data))), "funding_booked_session_or_player")
        data["ledgerEntries"][0]["signedAmountCents"] = 9
        self.assertRule(list(funding_booking_errors(data, index(data))), "funding_booked_cash_gross")
        chip.update(chipColorId=RED, quantity=1, denominationCents=10)
        data["ledgerEntries"][0]["signedAmountCents"] = 20
        data["ledgerEntries"][-1].update(accountId=POOL, signedAmountCents=-20)
        book.update(sessionId=SESSION, playerId=None)
        other_chip = {**chip, "id": ident(1320), "playerId": PLAYER2}
        data["chipMovements"].append(other_chip)
        original = intent["terminalFundingEvents"][0]
        intent["terminalFundingEvents"].append({
            **original, "fundingId": ident(1321), "playerId": PLAYER2, "movementIds": [other_chip["id"]],
        })
        self.assertEqual(list(funding_booking_errors(data, index(data))), [])
        data["ledgerEntries"][0]["signedAmountCents"] -= 1
        self.assertRule(list(funding_booking_errors(data, index(data))), "shared_funding_postings_total")
        original["movementIds"].append(chip["id"])
        self.assertRule(list(funding_booking_errors(data, index(data))), "funding_duplicate_effect")


    def test_correction_blocks_later_game_and_dependent_reserve_posting(self):
        data = settlement_fixture()
        apply_correction(data)
        self.assertEqual(list(terminal_projection_errors(data, index(data))), [])
        later_start = event("SESSION_STARTED", 3, {})
        data["auditEvents"][-1].update(businessRevision=4, technicalRevision=4)
        for row in data["ledgerTransactions"][-2:]:
            row["businessRevision"] = 4
        data["auditEvents"].append(later_start)
        self.assertRule(list(terminal_projection_errors(data, index(data))), "correction_after_later_started_game")
        data["auditEvents"].pop()
        withdrawal, lines = tx(116, "CASH_WITHDRAWAL", 3, [(RES1, 1), (CASH, -1)], session_id=None,
                               player=PLAYER1, effect="CASH_OUT")
        data["ledgerTransactions"].append(withdrawal)
        data["ledgerEntries"].extend(lines)
        self.assertRule(list(terminal_projection_errors(data, index(data))), "correction_after_dependent_financial_effect")

    def test_correction_cannot_use_unproven_non_reversal_chip_movement(self):
        data = terminal_fixture()
        intent = data["operationIntents"][0]
        intent["operationType"] = "CORRECTION"
        intent["payload"]["planData"] = {"movements": []}
        self.assertEqual(list(terminal_effect_errors(data, index(data))), [])
        intent["resolutionEvidence"]["chipAssignments"].clear()
        self.assertRule(list(terminal_effect_errors(data, index(data))), "chip_movement_coverage")
        intent["observations"][0]["chipMovements"] = []
        booked = data["chipMovements"][0]
        plan = {key: value for key, value in booked.items() if key != "id"}
        plan.update(movementId=booked["id"], movementPlanId=None)
        intent["payload"]["planData"]["movements"].append(plan)
        self.assertEqual(list(terminal_effect_errors(data, index(data))), [])
        booked["quantity"] += 1
        self.assertRule(list(terminal_effect_errors(data, index(data))), "chip_movement_coverage")


    def test_cash_control_reconstructs_real_withdrawal_without_physical_cash_out(self):
        book = tx(131, "CASH_WITHDRAWAL", 2, [(RES1, 5), (CASH, -5)], session_id=None,
                  player=PLAYER1, effect="RECORD_CORRECTION")
        control_id, batch_id, fact_id = map(ident, range(1410, 1413))
        audit = event("CASH_MISMATCH_RESOLVED", 2, {
            "stage": "RECORD_COMMITTED", "controlId": control_id, "batchId": batch_id,
        })
        data = data_for([book], audits=[audit])
        batch = {"batchId": batch_id, "kind": "RECORD_CORRECTION", "cause": "CR04",
                 "facts": [{"factId": fact_id, "playerId": PLAYER1, "kind": "OMITTED_WITHDRAWAL", "amountCents": 5}],
                 "operationIntentId": None, "assignments": [{"factId": fact_id, "entryId": book[1][1]["id"], "amountCents": 5}],
                 "transactionIds": [book[0]["id"]], "technicalRevision": 2, "dataGenerationId": audit["dataGenerationId"]}
        data["cashReconciliations"] = [{"id": control_id, "resolutionEvidence": [batch]}]
        self.assertEqual(list(cash_control_booking_errors(data, index(data))), [])
        book[0]["cashEffectType"] = "CASH_OUT"
        self.assertRule(list(cash_control_booking_errors(data, index(data))), "cash_control_booked_owner_or_direction")
        book[0]["cashEffectType"] = "RECORD_CORRECTION"
        book[1][0]["accountId"] = RES2
        self.assertRule(list(cash_control_booking_errors(data, index(data))), "cash_control_withdrawal_reserve_owner")
        batch["assignments"][0]["amountCents"] = 4
        self.assertRule(list(cash_control_booking_errors(data, index(data))), "cash_control_fact_coverage")

    def test_snapshot_rejects_an_existing_effect_from_another_session_or_revision(self):
        data = settlement_fixture()
        self.assertEqual(list(snapshot_booking_reference_errors(data, index(data))), [])
        data["chipMovements"][0]["sessionId"] = ident(813)
        self.assertRule(list(snapshot_booking_reference_errors(data, index(data))), "snapshot_foreign_session_effect")
        earlier = data["ledgerTransactions"][0]
        new = apply_correction(data)
        earlier["revisionId"] = new["id"]
        self.assertRule(list(snapshot_booking_reference_errors(data, index(data))), "snapshot_future_or_foreign_revision")


    def test_domain_rejects_cross_account_booking_in_a_complete_retained_image(self):
        from test_r12_integrity import session
        from test_structure import TS

        data, local = minimal_database()
        first = data["players"][0]
        second = {**first, "id": PLAYER2, "displayName": "Ola", "normalizedName": "ola"}
        data["players"].append(second)
        reserve = {**data["accounts"][1], "id": RES2, "ownerId": PLAYER2, "accountKey": "RESERVE:" + PLAYER2}
        data["accounts"].append(reserve)
        data["metadata"][0].update(businessRevision=2, recoveryRevision=2, technicalRevision=2)
        game = session(data, 509)
        data["gameParticipants"] = [
            {"id": ident(710 + n), "gameId": game["id"], "playerId": row["id"], "playerNameSnapshot": row["displayName"],
             "position": n, "createdAt": TS, "status": "SELECTED", "removedAt": None}
            for n, row in enumerate((first, second))
        ]
        pool = data["accounts"][-1]
        opening = data["ledgerTransactions"][0]
        tx_id = ident(720)
        data["ledgerEntries"][1]["signedAmountCents"] += 25
        data["ledgerEntries"].append({"id": ident(719), "transactionId": opening["id"], "accountId": reserve["id"],
                                      "signedAmountCents": -25, "lineNumber": 3})
        data["ledgerTransactions"].append({
            **opening, "id": tx_id, "type": "CARRY_IN", "sessionId": game["sessionId"], "playerId": first["id"],
            "businessRevision": 2, "idempotencyKey": "r13-carry",
        })
        data["ledgerEntries"].extend({"id": ident(721 + n), "transactionId": tx_id, "accountId": account,
                                      "signedAmountCents": amount, "lineNumber": n}
                                     for n, (account, amount) in enumerate(((pool["id"], -10),
                                                                            (data["accounts"][1]["id"], 10))))
        self.assertEqual(list(check_database(data, local=local)), [])
        data["ledgerEntries"][-1]["accountId"] = reserve["id"]
        errors = list(check_database(data, local=local))
        self.assertRule(errors, "posting_reserve_owner")
        self.assertFalse(any("DBI-05" in row or "DBI-07" in row for row in errors))


    def test_corrected_chip_cut_uses_reversed_returns_and_same_value_recovery(self):
        data = settlement_fixture()
        new = apply_correction(data, mode="PHYSICAL_CORRECTION", alter_payout=False)
        new["snapshot"]["participants"] = [person(PLAYER1, 10, 0, 1, 0), person(PLAYER2, 10, 0, 3, 0)]
        changes = [
            move(211, "REVERSAL", 3, BLUE, 2, "AVAILABLE", "IN_GAME", reversal=ident(203)),
            move(212, "REVERSAL", 3, RED, 1, "AVAILABLE", "IN_GAME", reversal=ident(204)),
            move(213, "EXCHANGE_IN", 3, RED, 1, "IN_GAME", "AVAILABLE"),
            move(214, "EXCHANGE_OUT", 3, BLUE, 2, "AVAILABLE", "IN_GAME"),
            move(215, "SETTLEMENT_RETURN", 3, BLUE, 4, "IN_GAME", "AVAILABLE"),
        ]
        for row in changes:
            row["operationIntentId"] = INTENT
        data["auditEvents"][-1]["operationIntentId"] = INTENT
        data["auditEvents"][-1]["payload"]["chips"]["movementIds"] = [row["id"] for row in changes]
        new["snapshot"]["chipMovementIds"] = [ident(201), ident(202), ident(213), ident(214), ident(215)]
        data["chipMovements"].extend(changes)
        self.assertEqual(list(terminal_projection_errors(data, index(data))), [])
        changes[3]["quantity"] = 1
        self.assertRule(list(terminal_projection_errors(data, index(data))), "DBI-24")


    def test_inclusive_cash_limit_across_individually_valid_reserves(self):
        from domain import ledger_errors

        book = tx(910, "OPENING_BALANCE", 1, [(CASH, 1_000_000_000)] + [
            (ident(1500 + n), -100_000_000) for n in range(10)
        ], session_id=None)
        data = data_for([book])
        data["accounts"].extend({"id": ident(1500 + n), "type": "PLAYER_RESERVE", "ownerId": ident(1510 + n)}
                                for n in range(11))
        self.assertEqual(list(ledger_errors(data, index(data))), [])
        book[1][0]["signedAmountCents"] += 1
        data["ledgerEntries"].append({"id": ident(1560), "transactionId": book[0]["id"],
                                      "accountId": ident(1510), "signedAmountCents": -1})
        self.assertEqual(list(ledger_errors(data, index(data))), ["ledger_domain_balance_limit"])

    def test_chip_limit_is_shared_across_versions_of_same_colour(self):
        from coins import stock_errors

        stock = move(910, "INITIAL_STOCK", 1, BLUE, 100000, "EXTERNAL", "AVAILABLE")
        self.assertEqual(list(stock_errors([stock], {stock["id"]: stock})), [])
        newer = move(911, "STOCK_ADD", 2, BLUE, 1, "EXTERNAL", "AVAILABLE")
        newer["chipSetVersionId"] = ident(916)
        self.assertRule(list(stock_errors([stock, newer], {row["id"]: row for row in (stock, newer)})), "stock_limit")


def terminal_fixture():
    funding = tx(133, "BUY_IN", 2, [(CASH, 10), (POOL, -10)], player=PLAYER1, effect="CASH_IN", intent=INTENT)
    issued = move(606, "INITIAL_DEAL", 2, RED, 1, "AVAILABLE", "IN_GAME", intent=INTENT)
    data = data_for([funding], [issued])
    observation_id, cash_id, chip_id = map(ident, range(1300, 1303))
    money = {"observationMovementId": cash_id, "playerId": PLAYER1, "fundingId": FUNDING,
             "direction": "CASH_IN", "amountCents": 10}
    chips = {"observationMovementId": chip_id, "playerId": PLAYER1, "colorId": RED, "chipSetVersionId": VERSION,
             "denominationCents": 10, "quantity": 1, "source": "AVAILABLE", "destination": "IN_GAME"}
    cash_fact = {"observationId": observation_id, "observationMovementId": cash_id}
    chip_fact = {"observationId": observation_id, "observationMovementId": chip_id}
    data["operationIntents"] = [{
        "id": INTENT, "sessionId": SESSION, "operationType": "BUY_IN", "status": "RESOLVED_PARTIAL",
        "payload": {"fundingId": FUNDING}, "recoverySteps": [], "terminalFundingEvents": [],
        "observations": [{"observationId": observation_id, "confirmedByOperator": True, "effect": "PARTIAL",
                          "technicalRevision": 1, "cashMovements": [money], "chipMovements": [chips]}],
        "resolutionEvidence": {
            "selectedObservations": [{"scope": {"kind": "ORIGINAL", "intentId": INTENT}, "observationId": observation_id}],
            "cashInCents": 10, "cashOutCents": 0, "cashCompensations": [], "chipCompensations": [],
            "cashAssignments": [{"fact": cash_fact, "entryId": funding[1][0]["id"], "kind": "LEDGER", "amountCents": 10}],
            "cashSourceAllocations": [{"fact": cash_fact, "cashEntryId": funding[1][0]["id"], "amountCents": 10,
                                       "playerId": PLAYER1, "fundingId": FUNDING,
                                       "counterparts": [{"entryId": funding[1][1]["id"], "amountCents": 10}]}],
            "chipAssignments": [{"fact": chip_fact, "movementId": issued["id"], "quantity": 1}],
            "ledgerTransactionIds": [funding[0]["id"]], "chipMovementIds": [issued["id"]],
        },
    }]
    return data
