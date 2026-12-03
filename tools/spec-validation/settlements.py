"""Audit-bound replay of ordinary settlement and correction projections."""

from bisect import bisect_right
from collections import Counter, defaultdict

from finance import entries_by_transaction


def settlement_posting(tx, lines, accounts, pool_id):
    """Recognize the 13/15 payout pattern, including its correction spelling."""
    if tx["type"] not in {"GAME_SETTLEMENT", "CORRECTION"} or not lines:
        return False
    return (any(row["accountId"] == pool_id and row["signedAmountCents"] > 0 for row in lines)
            and all(row["accountId"] == pool_id and row["signedAmountCents"] > 0
                    or accounts.get(row["accountId"], {}).get("type") == "PLAYER_RESERVE" and row["signedAmountCents"] < 0
                    for row in lines))


def same_batch(event, transactions, movements, revision, pool):
    payload = event["payload"]
    session = revision["snapshot"]["sessionId"]
    if event["sessionId"] is not None and event["sessionId"] != session:
        return False
    if len(transactions) != len(payload["ledger"]["transactionIds"]) or len(movements) != len(payload["chips"]["movementIds"]):
        return False
    for row in (*transactions, *movements):
        if row["sessionId"] != session or row["businessRevision"] != event["businessRevision"]:
            return False
        if row["operationIntentId"] != event["operationIntentId"]:
            if (payload.get("mode") != "PHYSICAL_CORRECTION" or row["operationIntentId"] is not None
                or not (row["type"] == "REVERSAL" or row.get("cashEffectType") == "RECORD_CORRECTION")):
                return False
    if payload["action"] == "CORRECTION_COMMITTED":
        if revision["correctionBatchId"] != payload["correctionBatchId"]:
            return False
        if any(row["correctionBatchId"] != payload["correctionBatchId"] or row["revisionId"] != revision["id"]
               for row in transactions):
            return False
    return pool["ownerId"] == session


def payout_errors(event_id, participants, payouts, index, entries, pool):
    actual = Counter()
    debit = 0
    for payout in payouts:
        for line in entries[payout]:
            if line["accountId"] == pool["id"]:
                debit += line["signedAmountCents"]
            else:
                actual[index["accounts"][line["accountId"]]["ownerId"]] -= line["signedAmountCents"]
    expected = Counter({row["playerId"]: row["finalValueCents"] for row in participants})
    if actual != expected or debit != sum(expected.values()):
        yield ("V4", "settlement_payout_per_player", event_id)


def snapshot_funding_errors(snapshot, event_id):
    by_player = defaultdict(Counter)
    for row in snapshot["fundingEvents"]:
        by_player[row["playerId"]][row["type"]] += row["allocatedCents"]
        if row["type"] == "REBUY":
            by_player[row["playerId"]]["count"] += 1
    participants = {row["playerId"] for row in snapshot["participants"]}
    if by_player.keys() - participants:
        yield ("V3", "DBI-12", "snapshot_funding_player", event_id)
    for row in snapshot["participants"]:
        funding = by_player[row["playerId"]]
        if (row["openingContributionCents"], row["rebuyContributionCents"], row["rebuyCount"]) != (
            funding["OPENING"], funding["REBUY"], funding["count"]
        ):
            yield ("V4", "snapshot_funding_contribution", event_id)


def correction_predecessor_errors(previous, snapshot, batch_id, event_id):
    old = {row["fundingId"]: row for row in previous["fundingEvents"]}
    new = {row["fundingId"]: row for row in snapshot["fundingEvents"]}
    qualities = ("type", "playerId", "cashReceivedCents", "reserveUsedCents", "allocatedCents",
                 "cashAddedToReserveCents", "cashReturnedCents", "issuedChips")
    predecessors = set()
    for key, row in new.items():
        if key in old:
            if old[key] != row:
                yield ("V4", "correction_changed_funding_without_new_id", event_id)
            continue
        provenance = row["provenance"]
        if provenance["kind"] != "CORRECTED":
            # Newly enrolled proof from an earlier approved reconstruction is checked by funding.py.
            continue
        predecessor_id = provenance["previousFundingId"]
        if provenance["previousRevisionId"] != previous["revisionId"] or provenance["correctionBatchId"] != batch_id:
            yield ("V3", "DBI-12", "corrected_funding_predecessor", event_id)
        if predecessor_id is None:
            continue
        predecessor = old.get(predecessor_id)
        if (predecessor is None or predecessor_id in new or predecessor_id in predecessors
            or (predecessor["playerId"], predecessor["type"]) != (row["playerId"], row["type"])):
            yield ("V3", "DBI-12", "corrected_funding_predecessor", event_id)
        elif all(predecessor[field] == row[field] for field in qualities):
            yield ("V4", "correction_replaced_unchanged_funding", event_id)
        predecessors.add(predecessor_id)


def terminal_projection_errors(data, index):
    entries = entries_by_transaction(data["ledgerEntries"])
    accounts = index["accounts"]
    pools = {row["ownerId"]: row for row in accounts.values() if row["type"] == "GAME_POOL"}
    pool_ids = {row["id"] for row in pools.values()}
    pool_entries = defaultdict(list)
    for row in data["ledgerEntries"]:
        transaction = index["ledgerTransactions"].get(row["transactionId"])
        if row["accountId"] in pool_ids and transaction is not None:
            pool_entries[row["accountId"]].append((transaction["businessRevision"], row["signedAmountCents"]))
    movements_by_session = defaultdict(list)
    for move in data["chipMovements"]:
        if move["sessionId"] in pools:
            movements_by_session[move["sessionId"]].append(move)
    effective = {}
    latest_settlement = None
    started = sorted(row["technicalRevision"] for row in data["auditEvents"] if row["payload"]["action"] == "SESSION_STARTED")
    later_finance = defaultdict(list)
    for row in data["ledgerTransactions"]:
        owners = {index["accounts"][line["accountId"]]["ownerId"] for line in entries[row["id"]]
                  if index["accounts"].get(line["accountId"], {}).get("type") == "PLAYER_RESERVE"}
        for owner in owners:
            later_finance[owner].append((row["businessRevision"], row["sessionId"]))
    relevant = {"SESSION_SETTLED", "CORRECTION_COMMITTED"}
    events = sorted((row for row in data["auditEvents"] if row["payload"]["action"] in relevant),
                    key=lambda row: (row["technicalRevision"], row["sequenceInCommit"]))
    for event in events:
        payload = event["payload"]
        correcting = payload["action"] == "CORRECTION_COMMITTED"
        ref = payload["newRevision"] if correcting else payload["revision"]
        revision = index["gameRevisions"].get(ref["revisionId"])
        if not revision or revision["snapshot"]["origin"] != "OPERATIONAL":
            yield ("V3", "DBI-12", "financial_revision_missing_or_historical", event["id"])
            continue
        snapshot = revision["snapshot"]
        session, game_id = snapshot["sessionId"], revision["gameId"]
        pool = pools.get(session)
        tx_ids, move_ids = (set(payload[key][field]) for key, field in (("ledger", "transactionIds"), ("chips", "movementIds")))
        txs = [index["ledgerTransactions"][key] for key in sorted(tx_ids & index["ledgerTransactions"].keys())]
        moves = [index["chipMovements"][key] for key in sorted(move_ids & index["chipMovements"].keys())]
        if not pool or not same_batch(event, txs, moves, revision, pool):
            yield ("V3", "DBI-12", "financial_revision_batch", event["id"])
            continue
        if not correcting and snapshot["gameId"] != payload["session"]["gameId"]:
            yield ("V3", "DBI-12", "settlement_game", event["id"])
        if not tx_ids <= set(snapshot["ledgerTransactionIds"]) or not move_ids <= set(snapshot["chipMovementIds"]):
            # A revision lists current effects. Reversed rows are historical and
            # remain solely in the audited batch, so only replacement rows are required.
            omitted = [row for row in txs if row["id"] not in snapshot["ledgerTransactionIds"]]
            omitted += [row for row in moves if row["id"] not in snapshot["chipMovementIds"]]
            if any(row["type"] != "REVERSAL" for row in omitted):
                yield ("V3", "DBI-12", "snapshot_effect_batch", event["id"])
        yield from snapshot_funding_errors(snapshot, event["id"])

        payouts = {row["id"] for row in txs if settlement_posting(row, entries[row["id"]], accounts, pool["id"])}
        returns = {row["id"] for row in moves if row["type"] == "SETTLEMENT_RETURN"}
        prior = effective.get(game_id)
        if correcting:
            if (prior is None or prior[0]["id"] != revision["previousRevisionId"]
                or payload["previousRevision"]["revisionId"] != revision["previousRevisionId"]):
                yield ("V3", "DBI-12", "correction_effective_predecessor", event["id"])
                continue
            old_revision, old_payouts, old_returns, original_business, original_technical = prior
            old = old_revision["snapshot"]
            starts_before_correction = bisect_right(started, event["technicalRevision"])
            starts_before_settlement = bisect_right(started, original_technical)
            if latest_settlement != game_id or starts_before_correction > starts_before_settlement:
                yield ("V4", "correction_after_later_started_game", event["id"])
            if any(original_business < business < event["businessRevision"] and changed_session != session
                   for participant in old["participants"] for business, changed_session in later_finance[participant["playerId"]]):
                yield ("V4", "correction_after_dependent_financial_effect", event["id"])
            yield from correction_predecessor_errors({**old, "revisionId": old_revision["id"]}, snapshot,
                                                     payload["correctionBatchId"], event["id"])
            if payload["mode"] == "METADATA_ONLY":
                preserved = ("chipSet", "participants", "totals", "fundingEvents", "ledgerTransactionIds", "chipMovementIds")
                if txs or moves or any(old[field] != snapshot[field] for field in preserved):
                    yield ("V4", "metadata_correction_effects", event["id"])
            old_amounts = {row["playerId"]: row["finalValueCents"] for row in old["participants"]}
            new_amounts = {row["playerId"]: row["finalValueCents"] for row in snapshot["participants"]}
            reversed_ids = {row["reversalOf"] for row in txs if row["type"] == "REVERSAL"}
            if payouts or old_amounts != new_amounts or reversed_ids & old_payouts:
                if not payouts or not old_payouts <= reversed_ids:
                    yield ("V4", "correction_reversal_and_replacement_payout", event["id"])
            else:
                payouts = old_payouts
            reversed_moves = {row["reversalOf"] for row in moves if row["type"] == "REVERSAL"}
            if returns or reversed_moves & old_returns:
                if not returns or not old_returns <= reversed_moves:
                    yield ("V4", "correction_reversal_and_replacement_return", event["id"])
            else:
                returns = old_returns
        else:
            if prior is not None or not payouts:
                yield ("V4", "settlement_missing_or_repeated_payout", event["id"])
            latest_settlement = game_id
            original_business, original_technical = event["businessRevision"], event["technicalRevision"]
        effective[game_id] = revision, payouts, returns, original_business, original_technical
        yield from payout_errors(event["id"], snapshot["participants"], payouts, index, entries, pool)

        # The return removes the settled chips from the in-game bucket. Add the
        # effective return back to the full retained journal to recover that cut.
        from integrity import settlement_image_errors
        at_cut = [row for row in movements_by_session[session] if row["businessRevision"] <= event["businessRevision"]
                  and row["id"] not in returns]
        denominations = {color["colorId"]: color["denominationCents"] for color in snapshot["chipSet"]["colors"]
                         if color["status"] == "ACTIVE"}
        debit = sum(line["signedAmountCents"] for key in payouts for line in entries[key] if line["accountId"] == pool["id"])
        pool_after = sum(amount for business, amount in pool_entries[pool["id"]] if business <= event["businessRevision"])
        if pool_after != 0:
            yield ("V4", "DBI-08", "nonzero_pool_after_settlement", event["id"])
        entries_at_cut = [{"accountId": pool["id"], "signedAmountCents": pool_after - debit}]
        for issue in settlement_image_errors([row["finalChips"] for row in snapshot["participants"]], at_cut,
                                             entries_at_cut, pool["id"], session, denominations):
            yield ("V4", issue, "effective_settlement", event["id"])
        final_stock = Counter()
        for row in movements_by_session[session]:
            if row["businessRevision"] <= event["businessRevision"]:
                delta = (row["destination"] == "IN_GAME") - (row["source"] == "IN_GAME")
                final_stock[row["chipColorId"]] += delta * row["quantity"]
        if any(final_stock.values()):
            yield ("V4", "DBI-24", "session_chips_not_returned", event["id"])
