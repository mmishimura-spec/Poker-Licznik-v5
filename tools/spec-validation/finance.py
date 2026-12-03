"""Independent validation of booked financial effects and their retained context."""

from collections import Counter, defaultdict

from schemas import SAFE

SESSION_TYPES = {"BUY_IN", "REBUY", "CARRY_IN", "RESERVE_TRANSFER", "GAME_SETTLEMENT", "GAME_CANCELLATION"}
SINGLE_PLAYER_TYPES = {"BUY_IN", "REBUY", "CARRY_IN", "CASH_WITHDRAWAL"}
NORMAL_POSTINGS = {
    # Positive entries are debits. Multiple lines with the same account are legal.
    "OPENING_BALANCE": ({"CASH", "OPENING_EQUITY"}, {"PLAYER_RESERVE", "OPENING_EQUITY"}),
    "BUY_IN": ({"CASH", "PLAYER_RESERVE"}, {"GAME_POOL", "PLAYER_RESERVE"}),
    "REBUY": ({"CASH", "PLAYER_RESERVE"}, {"GAME_POOL", "PLAYER_RESERVE"}),
    "CARRY_IN": ({"PLAYER_RESERVE"}, {"GAME_POOL"}),
    "RESERVE_TRANSFER": ({"GAME_POOL"}, {"PLAYER_RESERVE"}),
    "GAME_SETTLEMENT": ({"GAME_POOL"}, {"PLAYER_RESERVE"}),
    "CASH_WITHDRAWAL": ({"PLAYER_RESERVE"}, {"CASH"}),
    "REFUND": ({"PLAYER_RESERVE", "GAME_POOL"}, {"CASH"}),
    "GAME_CANCELLATION": ({"GAME_POOL", "PLAYER_RESERVE"}, {"CASH", "PLAYER_RESERVE"}),
}
CASH_EFFECTS = {
    "OPENING_BALANCE": {"NONE"},
    "BUY_IN": {"NONE", "CASH_IN", "RECORD_CORRECTION"},
    "REBUY": {"NONE", "CASH_IN", "RECORD_CORRECTION"},
    "CARRY_IN": {"NONE", "RECORD_CORRECTION"},
    "RESERVE_TRANSFER": {"NONE", "RECORD_CORRECTION"},
    "GAME_SETTLEMENT": {"NONE", "RECORD_CORRECTION"},
    "CASH_WITHDRAWAL": {"CASH_OUT", "RECORD_CORRECTION"},
    "REFUND": {"CASH_OUT", "RECORD_CORRECTION"},
    "GAME_CANCELLATION": {"NONE", "CASH_OUT", "RECORD_CORRECTION"},
    "REVERSAL": {"NONE", "CASH_IN", "CASH_OUT", "RECORD_CORRECTION"},
    "CORRECTION": {"NONE", "CASH_IN", "CASH_OUT", "RECORD_CORRECTION"},
}
TERMINAL = {"COMMITTED", "RESOLVED_PARTIAL", "CANCELLED"}


def entries_by_transaction(entries):
    groups = defaultdict(list)
    for entry in entries:
        groups[entry["transactionId"]].append(entry)
    return groups


def posting_errors(data, index):
    entries = entries_by_transaction(data["ledgerEntries"])
    accounts = index["accounts"]
    revisions = index["gameRevisions"]
    transactions = index["ledgerTransactions"]
    intents = index["operationIntents"]
    posted_intents = defaultdict(lambda: [set(), set()])
    roster_by_game = defaultdict(set)
    for person in data["gameParticipants"]:
        roster_by_game[person["gameId"]].add(person["playerId"])
    roster = defaultdict(set, {game["sessionId"]: roster_by_game[game["id"]] for game in data["games"]})
    for event in data["auditEvents"]:
        payload = event["payload"]
        if payload["action"] == "SESSION_CANCELLED":
            roster[payload["sessionId"]].update(person["playerId"] for person in payload["participants"])
    booked_at = data["metadata"][0]["businessRevision"] if data["metadata"] else SAFE

    for tx in data["ledgerTransactions"]:
        key, kind, session, player = (tx[field] for field in ("id", "type", "sessionId", "playerId"))
        if tx["businessRevision"] > booked_at:
            yield ("V4", "financial_future_commit", key)
        if kind in SESSION_TYPES and session is None:
            yield ("V3", "DBI-12", "transaction_session", key)
        if kind in SINGLE_PLAYER_TYPES and player is None:
            yield ("V3", "DBI-12", "transaction_player", key)
        if player is not None and session in roster and player not in roster[session]:
            yield ("V3", "DBI-12", "transaction_player_not_in_session", key)
        if kind in {"OPENING_BALANCE", "CASH_WITHDRAWAL"} and session is not None:
            yield ("V4", "transaction_outside_session", key)
        revision = revisions.get(tx["revisionId"])
        if revision is not None and (revision["snapshot"]["origin"] != "OPERATIONAL" or revision["snapshot"]["sessionId"] != session):
            yield ("V3", "DBI-12", "transaction_revision_session", key)
        original = transactions.get(tx["reversalOf"])
        if original and any(tx[field] != original[field] for field in ("sessionId", "playerId")):
            yield ("V3", "DBI-12", "reversal_context", key)
        intent = intents.get(tx["operationIntentId"])
        if intent:
            posted_intents[intent["id"]][0].add(key)
            if tx["sessionId"] != intent["sessionId"] or (
                player is not None and intent["playerId"] is not None and player != intent["playerId"]
            ):
                yield ("V3", "DBI-12", "transaction_intent_context", key)
        cash = []
        debit_kinds, credit_kinds = NORMAL_POSTINGS.get(kind, (None, None))
        for line in entries[key]:
            account = accounts.get(line["accountId"])
            if account is None:
                continue
            account_type, amount = account["type"], line["signedAmountCents"]
            if account_type == "CASH":
                cash.append(amount)
            if debit_kinds is not None and account_type not in (debit_kinds if amount > 0 else credit_kinds):
                yield ("V4", "posting_account_direction", key)
            if account_type == "GAME_POOL" and account["ownerId"] != session:
                yield ("V3", "DBI-12", "posting_pool_session", line["id"])
            if account_type == "PLAYER_RESERVE" and kind in SINGLE_PLAYER_TYPES and account["ownerId"] != player:
                yield ("V3", "DBI-12", "posting_reserve_owner", line["id"])
            if account_type == "OPENING_EQUITY" and kind != "OPENING_BALANCE":
                yield ("V4", "equity_outside_opening", line["id"])
        effect = tx["cashEffectType"]
        if effect in {"CASH_IN", "CASH_OUT"} and intent is None:
            yield ("V3", "DBI-12", "physical_cash_without_intent", key)
        if (effect not in CASH_EFFECTS[kind]
            or effect == "CASH_IN" and (not cash or any(value <= 0 for value in cash))
            or effect == "CASH_OUT" and (not cash or any(value >= 0 for value in cash))
            or effect == "NONE" and cash and kind != "OPENING_BALANCE"):
            yield ("V4", "posting_cash_effect", key)
        if kind in {"BUY_IN", "REBUY", "CARRY_IN"} and not any(
            accounts.get(line["accountId"], {}).get("type") == "GAME_POOL" and line["signedAmountCents"] < 0
            for line in entries[key]
        ):
            yield ("V4", "funding_without_pool_credit", key)
        if kind == "REBUY" and any(
            accounts.get(line["accountId"], {}).get("type") == "PLAYER_RESERVE"
            and (line["signedAmountCents"] > 0) == bool(cash) for line in entries[key]
        ):
            yield ("V4", "rebuy_mixed_source_or_reserve_surplus", key)

    for move in data["chipMovements"]:
        key, session, player = move["id"], move["sessionId"], move["playerId"]
        if move["businessRevision"] > booked_at:
            yield ("V4", "financial_future_commit", key)
        if player is not None and session in roster and player not in roster[session]:
            yield ("V3", "DBI-12", "movement_player_not_in_session", key)
        tx = transactions.get(move["transactionId"])
        if tx and (tx["businessRevision"] != move["businessRevision"] or tx["sessionId"] != session
                   or tx["operationIntentId"] != move["operationIntentId"]
                   or (tx["playerId"] is not None and player is not None and tx["playerId"] != player)):
            yield ("V3", "DBI-12", "movement_transaction_context", key)
        intent = intents.get(move["operationIntentId"])
        if intent:
            posted_intents[intent["id"]][1].add(key)
            if session != intent["sessionId"] or (player is not None and intent["playerId"] is not None and player != intent["playerId"]):
                yield ("V3", "DBI-12", "movement_intent_context", key)

    for intent in data["operationIntents"]:
        own_transactions, own_movements = posted_intents[intent["id"]]
        for owned, field in ((own_transactions, "committedTransactionIds"), (own_movements, "committedMovementIds")):
            declared = intent[field]
            if set(declared) != owned or len(declared) != len(owned) or owned and intent["status"] not in TERMINAL:
                yield ("V3", "DBI-12", "intent_effect_ownership", intent["id"], field)
        revisions_at_commit = {transactions[key]["businessRevision"] for key in own_transactions}
        revisions_at_commit.update(index["chipMovements"][key]["businessRevision"] for key in own_movements)
        if len(revisions_at_commit) > 1:
            yield ("V4", "intent_effects_split_across_commits", intent["id"])


def exchange_errors(data, index):
    """Check all actual exchange postings in their audited atomic batch."""
    for event in data["auditEvents"]:
        payload = event["payload"]
        if payload["action"] != "CHIP_EXCHANGE_COMMITTED":
            continue
        moves = [index["chipMovements"].get(key) for key in payload["chips"]["movementIds"]]
        if (not moves or None in moves or len({row["id"] for row in moves}) != len(moves)
            or any(row["sessionId"] != event["sessionId"] or row["businessRevision"] != event["businessRevision"]
                   or row["operationIntentId"] != event["operationIntentId"] or row["transactionId"] is not None
                   or event["playerId"] is not None and row["playerId"] != event["playerId"]
                   for row in moves)):
            yield ("V3", "DBI-12", "exchange_effects", event["id"])
            continue
        values = Counter()
        for row in moves:
            values[row["source"], row["destination"]] += row["quantity"] * row["denominationCents"]
        inward, outward = ("IN_GAME", "AVAILABLE"), ("AVAILABLE", "IN_GAME")
        if values.keys() != {inward, outward} or values[inward] != values[outward]:
            yield ("V4", "chip_exchange_equal_value", event["id"])


def funding_groups(data):
    groups = []
    for intent in data["operationIntents"]:
        if intent["terminalFundingEvents"]:
            groups.append((intent["sessionId"], intent["terminalFundingEvents"]))
    for control in data["cashReconciliations"]:
        for batch in control["resolutionEvidence"]:
            if batch["fundingEvents"]:
                groups.append((batch["fundingSessionId"], batch["fundingEvents"]))
    for revision in data["gameRevisions"]:
        image = revision["snapshot"]
        if image["fundingEvents"]:
            groups.append((image["sessionId"], image["fundingEvents"]))
    return groups


def funding_booking_errors(data, index):
    """Tie a retained funding projection to its actual pool credit and issue."""
    grouped_entries = entries_by_transaction(data["ledgerEntries"])
    accounts = index["accounts"]
    transactions = index["ledgerTransactions"]
    movements = index["chipMovements"]
    for session, events in funding_groups(data):
        uses = Counter(key for event in events for key in set(event["transactionIds"]))
        issued = Counter(key for event in events for key in set(event["movementIds"]))
        if any(count > 1 for count in uses.values()):
            yield from shared_funding_book_errors(events, session, uses, grouped_entries, accounts)
        for event in events:
            key = event["fundingId"]
            participant = event["playerId"]
            if any(len(event[field]) != len(set(event[field])) for field in ("transactionIds", "movementIds")):
                yield ("V3", "DBI-12", "funding_duplicate_effect", key)
            posted = Counter()
            received = returned = 0
            shared = False
            for tx_id in event["transactionIds"]:
                row = transactions.get(tx_id)
                if row is None:
                    continue
                if row["sessionId"] != session or row["playerId"] not in (participant, None):
                    yield ("V3", "DBI-12", "funding_booked_session_or_player", key)
                shared |= uses[tx_id] > 1
                for entry in grouped_entries[tx_id]:
                    account = accounts.get(entry["accountId"])
                    if account is None:
                        continue
                    amount = entry["signedAmountCents"]
                    if account["type"] == "GAME_POOL" and account["ownerId"] == session:
                        posted["pool"] -= amount
                    if account["type"] == "PLAYER_RESERVE" and account["ownerId"] == participant:
                        posted["reserve"] += amount
                    if account["type"] == "CASH":
                        if amount > 0:
                            received += amount
                        else:
                            returned -= amount
            if not shared and event["transactionIds"]:
                expected_reserve = event["reserveUsedCents"] - event["cashAddedToReserveCents"]
                if (posted["pool"], posted["reserve"]) != (event["allocatedCents"], expected_reserve):
                    yield ("V4", "funding_pool_or_reserve_booked_amount", key)
                if (received, returned) != (event["cashReceivedCents"], event["cashReturnedCents"]):
                    yield ("V4", "funding_booked_cash_gross", key)
            by_color = Counter()
            for move_id in event["movementIds"]:
                movement = movements.get(move_id)
                if movement is None:
                    continue
                if (movement["sessionId"] != session or movement["playerId"] != participant
                    or issued[move_id] != 1):
                    yield ("V3", "DBI-12", "funding_issued_movement", key)
                delta = (movement["destination"] == "IN_GAME") - (movement["source"] == "IN_GAME")
                by_color[movement["chipColorId"]] += delta * movement["quantity"]
            if by_color != Counter({row["colorId"]: row["quantity"] for row in event["issuedChips"]}):
                yield ("V4", "funding_booked_chip_quantities", key)


def shared_funding_components(events, usage):
    remaining = set(key for key, count in usage.items() if count > 1)
    events_by_transaction = defaultdict(set)
    for position, event in enumerate(events):
        for key in event["transactionIds"]:
            events_by_transaction[key].add(position)
    while remaining:
        group_transactions, group_positions = set(), set()
        queue = {min(remaining)}
        while queue:
            key = queue.pop()
            if key in group_transactions:
                continue
            group_transactions.add(key)
            for position in events_by_transaction[key] - group_positions:
                group_positions.add(position)
                queue.update(set(events[position]["transactionIds"]) - group_transactions)
        remaining -= group_transactions
        yield group_transactions, [events[position] for position in sorted(group_positions)]


def shared_funding_book_errors(events, session, usage, grouped_entries, accounts):
    """Check each connected group of shared postings once, without reusing cash."""
    for group_transactions, members in shared_funding_components(events, usage):
        expected, actual = Counter(), Counter()
        for event in members:
            expected["pool"] += event["allocatedCents"]
            expected["cash_in"] += event["cashReceivedCents"]
            expected["cash_out"] += event["cashReturnedCents"]
            expected["reserve", event["playerId"]] += event["reserveUsedCents"] - event["cashAddedToReserveCents"]
        for key in group_transactions:
            for row in grouped_entries[key]:
                account = accounts.get(row["accountId"])
                if account is None:
                    continue
                cents = row["signedAmountCents"]
                if account["type"] == "GAME_POOL" and account["ownerId"] == session:
                    actual["pool"] -= cents
                elif account["type"] == "CASH":
                    actual["cash_in" if cents > 0 else "cash_out"] += abs(cents)
                elif account["type"] == "PLAYER_RESERVE":
                    actual["reserve", account["ownerId"]] += cents
        if actual != expected:
            yield ("V4", "shared_funding_postings_total", session, tuple(sorted(group_transactions)))


def snapshot_booking_reference_errors(data, index):
    for revision in data["gameRevisions"]:
        image = revision["snapshot"]
        if image["origin"] != "OPERATIONAL":
            continue
        session, game_id = image["sessionId"], revision["gameId"]
        for field, table in (("ledgerTransactionIds", "ledgerTransactions"), ("chipMovementIds", "chipMovements")):
            identities = image[field]
            if len(identities) != len(set(identities)):
                yield ("V3", "DBI-12", "snapshot_duplicate_financial_effect", revision["id"], field)
            for key in identities:
                record = index[table].get(key)
                if record and record["sessionId"] != session:
                    yield ("V3", "DBI-12", "snapshot_foreign_session_effect", revision["id"], key)
                if record and table == "ledgerTransactions":
                    origin = index["gameRevisions"].get(record["revisionId"])
                    if origin is not None and (origin["gameId"] != game_id or origin["revisionNumber"] > revision["revisionNumber"]):
                        yield ("V3", "DBI-12", "snapshot_future_or_foreign_revision", revision["id"], key)
