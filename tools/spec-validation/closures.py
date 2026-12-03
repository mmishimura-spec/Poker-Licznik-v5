"""DEC-554 retained-branch validation for the two existing closing actions."""

from collections import Counter, defaultdict

CLOSING_ACTIONS = {
    "SESSION_PLAYER_REMOVED": ("SESSION_PLAYER_REMOVE", "NON_PHYSICAL"),
    "SESSION_CANCELLED": ("GAME_CANCELLATION", "FINAL"),
}
TERMINAL_ACTIONS = {"INTENT_COMMITTED", "INTENT_RESOLVED_PARTIAL"}
TERMINAL_STATUSES = {"COMMITTED", "RESOLVED_PARTIAL"}


def audit_order(event):
    return event["technicalRevision"], event["sequenceInCommit"]


def scope_of(payload):
    if payload["action"] == "SESSION_PLAYER_REMOVED":
        return payload["session"]["sessionId"], payload["session"]["gameId"], {payload["playerId"]: payload["participantId"]}
    return payload["sessionId"], payload["formerGameId"], {row["playerId"]: row["id"] for row in payload["participants"]}


def business_effects(payload):
    if payload["action"] == "SESSION_PLAYER_REMOVED":
        return set(payload["ledger"]["transactionIds"]), set(payload["chips"]["movementIds"])
    return set(payload["transactionIds"]), set(payload["movementIds"])


def closure_receipt_errors(event, by_commit):
    """Validate the unique receipt owner for either branch in the same commit."""
    intent_id = event["operationIntentId"]
    action = event["payload"]["action"]
    receipt = event["receipt"]
    if intent_id is None:
        if not receipt or receipt["kind"] != "STANDARD" or receipt["intentId"] is not None or (
            receipt["phase"] != CLOSING_ACTIONS[action][1] or receipt["outcome"]["kind"] != "COMMITTED"
        ):
            yield "FC-13"
    else:
        owners = [
            other for other in by_commit[event["technicalRevision"]]
            if other["payload"]["action"] in TERMINAL_ACTIONS
            and all(other[key] == event[key] for key in ("databaseId", "dataGenerationId", "installationId",
                                                         "businessRevision", "authorityEpoch"))
            and other["operationIntentId"] == intent_id
            and other["payload"]["intentId"] == intent_id
            and other["receipt"] and other["receipt"]["kind"] == "STANDARD"
            and other["receipt"]["intentId"] == intent_id
            and other["receipt"]["phase"] == "FINAL" and other["receipt"]["outcome"]["kind"] == "COMMITTED"
        ]
        if receipt is not None or len(owners) != 1:
            yield "FC-13"


def closure_errors(data, index, sources, reconstructed_revisions):
    """Resolve closure provenance, then consume each effective funding ID once."""
    history = sorted(data["auditEvents"], key=audit_order)
    by_commit, opening, projections = defaultdict(list), defaultdict(list), Counter()
    refs_by_session, roster = {}, defaultdict(dict)
    selected = defaultdict(set)
    cash_lines = defaultdict(dict)
    for line in data.get("ledgerEntries", ()):
        account = index["accounts"].get(line["accountId"])
        if account and account["type"] == "CASH" and line["signedAmountCents"] < 0:
            cash_lines[line["transactionId"]][line["id"]] = -line["signedAmountCents"]
    for event in history:
        by_commit[event["technicalRevision"]].append(event)
        payload = event["payload"]
        action = payload["action"]
        if action in {"BUY_IN_COMMITTED", "REBUY_COMMITTED"}:
            opening[payload["fundingId"]].append(event)
        if action == "SESSION_CREATED":
            session = payload["session"]
            refs_by_session[session["sessionId"]] = session["gameId"]
    if not any(event["payload"]["action"] in CLOSING_ACTIONS for event in history):
        for intent in data["operationIntents"]:
            if intent["fundingClosures"]:
                yield ("FC-07", intent["id"])
        return

    orders = {}
    session_sources = defaultdict(set)
    player_sources = defaultdict(set)
    for key, (funding, session) in sources.items():
        session_sources[session].add(key)
        player_sources[session, funding["playerId"]].add(key)
        candidates = opening.get(key, [])
        if len(candidates) != 1:
            continue
        evidence = candidates[0]
        payload = evidence["payload"]
        if payload["session"]["sessionId"] != session or payload["playerId"] != funding["playerId"]:
            continue
        provenance = funding["provenance"]["kind"]
        if provenance == "ORIGINAL" and evidence["operationIntentId"] != funding["operationIntentId"]:
            continue
        if provenance == "RECONSTRUCTED" and (
            evidence["operationIntentId"] is not None or evidence["technicalRevision"] != reconstructed_revisions.get(key)
        ):
            continue
        orders[key] = evidence["technicalRevision"]

    closed, cancelled = set(), set()
    for event in history:
        pay = event["payload"]
        action = pay["action"]
        if action == "SESSION_PLAYER_ADDED":
            session = pay["session"]["sessionId"]
            roster[session][pay["playerId"]] = pay["participantId"]
            selected[session].add(pay["playerId"])
        if action not in CLOSING_ACTIONS:
            continue
        event_id, intent_id, revision = event["id"], event["operationIntentId"], event["technicalRevision"]
        session, game, participants = scope_of(pay)
        if event["sessionId"] != session or refs_by_session.get(session) != game:
            yield ("FC-03", event_id)
        if session in cancelled:
            yield ("FC-10", event_id)
        if action == "SESSION_PLAYER_REMOVED":
            if (event["playerId"] != pay["playerId"] or roster[session].get(pay["playerId"]) != pay["participantId"]
                or pay["playerId"] not in selected[session]):
                yield ("FC-03", event_id)
            scope_funding = player_sources[session, pay["playerId"]]
            selected[session].discard(pay["playerId"])
        else:
            if len(participants) != len(pay["participants"]) or len(set(participants.values())) != len(participants):
                yield ("FC-03", event_id)
            if participants != roster[session] or {r["playerId"] for r in pay["participants"] if r["status"] == "SELECTED"} != selected[session]:
                yield ("FC-03", event_id)
            scope_funding = session_sources[session]
            cancelled.add(session)
        closures = pay["fundingClosures"]
        ids = [row["fundingId"] for row in closures]
        expected = set()
        for key in scope_funding - closed:
            if key not in orders:
                yield ("FC-11", key)
            elif orders[key] < revision:
                expected.add(key)
        if set(ids) != expected:
            yield ("FC-12", event_id)
        if len(ids) != len(set(ids)) or closed.intersection(ids):
            yield ("FC-01", event_id)
        closed.update(ids)

        tx_ids, moves = business_effects(pay)
        yield from ((error, event_id) for error in closure_receipt_errors(event, by_commit))
        refund_by_funding = Counter()
        assigned_cash_lines = Counter()
        if intent_id is not None:
            projections[intent_id] += 1
            intent = index["operationIntents"].get(intent_id)
            if (not intent or intent["status"] not in TERMINAL_STATUSES or intent["sessionId"] != session
                or intent["operationType"] != CLOSING_ACTIONS[action][0] or intent["fundingClosures"] != closures
                or (action == "SESSION_PLAYER_REMOVED" and intent["playerId"] != pay["playerId"])
                or tx_ids != set(intent["committedTransactionIds"]) or moves != set(intent["committedMovementIds"])):
                yield ("FC-07", event_id)
            if intent:
                allocations = (intent.get("resolutionEvidence") or {}).get("cashSourceAllocations", [])
                for allocation in allocations:
                    line = index["ledgerEntries"].get(allocation["cashEntryId"])
                    if line and line["signedAmountCents"] < 0:
                        account = index["accounts"].get(line["accountId"])
                        tx = index["ledgerTransactions"].get(line["transactionId"])
                        if (not account or account["type"] != "CASH" or line["transactionId"] not in tx_ids
                            or not tx or tx["cashEffectType"] != "CASH_OUT"):
                            yield ("FC-06", event_id)
                            continue
                        refund_by_funding[allocation["fundingId"], allocation["playerId"], line["transactionId"]] += allocation["amountCents"]
                        assigned_cash_lines[allocation["cashEntryId"]] += allocation["amountCents"]
        claimed_sources = set()
        for row in closures:
            key = row["fundingId"]
            entry = sources.get(key)
            if not entry or key not in orders or orders[key] >= revision:
                yield ("FC-02", key)
                continue
            funding, funded_session = entry
            owner = funding["playerId"]
            if funded_session != session or owner not in participants:
                yield ("FC-03", key)
            actual_tx = set(row["transactionIds"])
            close_moves = set(row["movementIds"])
            if (not actual_tx <= tx_ids or not close_moves <= moves
                or len(actual_tx) != len(row["transactionIds"]) or len(close_moves) != len(row["movementIds"])):
                yield ("FC-06", key)
            for record_id in actual_tx:
                tx = index["ledgerTransactions"].get(record_id)
                if (not tx or tx["sessionId"] != session or tx["businessRevision"] != event["businessRevision"]
                    or tx["operationIntentId"] != intent_id or tx["playerId"] not in {None, owner}):
                    yield ("FC-06", key)
            for record_id in close_moves:
                move = index["chipMovements"].get(record_id)
                if (not move or move["sessionId"] != session or move["businessRevision"] != event["businessRevision"]
                    or move["operationIntentId"] != intent_id or move["playerId"] not in {None, owner}):
                    yield ("FC-06", key)
            refunded = row["refundedCashCents"]
            out = {tx for tx in actual_tx if cash_lines.get(tx)}
            if row["action"] == "KEEP" and (refunded or out):
                yield ("FC-04", key)
            if refunded > funding["cashReceivedCents"] - funding["cashReturnedCents"] or (
                refunded and (intent_id is None or not out)
            ):
                yield ("FC-05", key)
            linked_sources = {(key, owner, tx) for tx in out}
            attributed_amount = sum(refund_by_funding[source] for source in linked_sources)
            if refunded != attributed_amount:
                yield ("FC-05", key)
            if row["action"] == "REFUND":
                claimed_sources.update(linked_sources)
        actual_cash_lines = {entry: amount for tx in tx_ids for entry, amount in cash_lines.get(tx, {}).items()}
        if assigned_cash_lines != actual_cash_lines or set(refund_by_funding) - claimed_sources:
            yield ("FC-05", event_id)

    for intent in data["operationIntents"]:
        if intent["fundingClosures"] and projections[intent["id"]] != 1:
            yield ("FC-07", intent["id"])
