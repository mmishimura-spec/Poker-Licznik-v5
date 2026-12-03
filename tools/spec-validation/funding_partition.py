"""Prove a unique accounting allocation for retained, shared funding postings."""

from collections import Counter, defaultdict, deque

from finance import entries_by_transaction, funding_groups, shared_funding_components


def path_between(graph, start, end, skip=None):
    visited = {start: None}
    queue = deque([start])
    while queue and end not in visited:
        node = queue.popleft()
        for other, capacity in graph[node].items():
            if capacity > 0 and other not in visited and (node, other) != skip:
                visited[other] = node
                queue.append(other)
    if end not in visited:
        return []
    path = []
    node = end
    while node != start:
        previous = visited[node]
        path.append((previous, node))
        node = previous
    return path


def assignment_status(demand, supply, allowed):
    """Use integral flow and an alternating residual cycle to prove uniqueness."""
    if sum(demand.values()) != sum(supply.values()):
        return "IMPOSSIBLE", {}
    start, end = ("start",), ("end",)
    graph = defaultdict(dict, {start: {}, end: {}})

    def edge(first, second, capacity):
        graph[first][second] = capacity
        graph[second][first] = 0

    for key, amount in demand.items():
        edge(start, ("funding", key), amount)
    for key, amount in supply.items():
        edge(("entry", key), end, amount)
    for funding, entry in allowed:
        edge(("funding", funding), ("entry", entry), min(demand[funding], supply[entry]))
    while path := path_between(graph, start, end):
        delta = min(graph[first][second] for first, second in path)
        for first, second in path:
            graph[first][second] -= delta
            graph[second][first] += delta
    if any(graph[start].values()):
        return "IMPOSSIBLE", {}
    del graph[start], graph[end]
    for node in graph:
        graph[node].pop(start, None)
        graph[node].pop(end, None)
    for funding, entry in allowed:
        credit, debit = ("entry", entry), ("funding", funding)
        if graph[credit][debit] and path_between(graph, debit, credit, skip=(debit, credit)):
            return "AMBIGUOUS", {}
    return "UNIQUE", {
        (funding, entry): graph["entry", entry]["funding", funding]
        for funding, entry in allowed if graph["entry", entry]["funding", funding]
    }


def partition_status(events, session, entries, accounts, splits):
    """Split cash by retained counterpart evidence, then prove the remaining carry."""
    by_id = {entry["id"]: entry for entry in entries}
    sources = {event["fundingId"]: event for event in events}
    cash = Counter()
    paired = Counter()
    directions = Counter()
    posted, per_transaction = Counter(), Counter()
    for split in splits:
        entry = by_id.get(split["cashEntryId"])
        if entry is None:
            continue
        funding = split["fundingId"]
        source = sources.get(funding)
        if (source is None or entry["transactionId"] not in source["transactionIds"]
            or source["playerId"] != split["playerId"] or accounts[entry["accountId"]]["type"] != "CASH"):
            return "IMPOSSIBLE"
        if sum(item["amountCents"] for item in split["counterparts"]) != split["amountCents"]:
            return "IMPOSSIBLE"
        sign = 1 if entry["signedAmountCents"] > 0 else -1
        cash[entry["id"]] += split["amountCents"]
        directions[funding, sign] += split["amountCents"]
        for item in split["counterparts"]:
            counterpart = by_id.get(item["entryId"])
            if counterpart is None or counterpart["transactionId"] != entry["transactionId"]:
                return "IMPOSSIBLE"
            account = accounts[counterpart["accountId"]]
            if (counterpart["signedAmountCents"] * sign >= 0
                or (account["type"], account["ownerId"]) not in {("PLAYER_RESERVE", source["playerId"]), ("GAME_POOL", session)}):
                return "IMPOSSIBLE"
            paired[counterpart["id"]] += item["amountCents"]
            posted[funding, account["type"], account["ownerId"]] -= sign * item["amountCents"]

    for key, source in sources.items():
        if (directions[key, 1], directions[key, -1]) != (source["cashReceivedCents"], source["cashReturnedCents"]):
            return "CASH_UNPROVEN"
    residuals = defaultdict(dict)
    for row in entries:
        account = accounts[row["accountId"]]
        cents = row["signedAmountCents"]
        if account["type"] == "CASH":
            if cash[row["id"]] != abs(cents):
                return "CASH_UNPROVEN"
            continue
        remaining = abs(cents) - paired[row["id"]]
        if remaining < 0:
            return "IMPOSSIBLE"
        if remaining:
            bucket = account["type"], account["ownerId"], cents > 0
            residuals[bucket][row["id"]] = remaining

    requirements = defaultdict(dict)
    for key, source in sources.items():
        if source["reserveUsedCents"]:
            requirements["PLAYER_RESERVE", source["playerId"], True][key] = source["reserveUsedCents"]
            requirements["GAME_POOL", session, False][key] = source["reserveUsedCents"]
    results = set()
    for bucket in requirements.keys() | residuals.keys():
        demand, supply = requirements[bucket], residuals[bucket]
        allowed = [(key, entry_id) for key in demand for entry_id in supply
                   if by_id[entry_id]["transactionId"] in sources[key]["transactionIds"]]
        status, assignment = assignment_status(demand, supply, allowed)
        results.add(status)
        account_type, owner, positive = bucket
        for (funding, entry_id), amount in assignment.items():
            cents = amount if positive else -amount
            posted[funding, account_type, owner] += cents
            per_transaction[funding, by_id[entry_id]["transactionId"]] += cents
    if "IMPOSSIBLE" in results:
        return "IMPOSSIBLE"
    if "AMBIGUOUS" in results:
        return "AMBIGUOUS"
    if any(per_transaction.values()) or any(
        (-posted[key, "GAME_POOL", session], posted[key, "PLAYER_RESERVE", source["playerId"]]) != (
            source["allocatedCents"], source["reserveUsedCents"] - source["cashAddedToReserveCents"]
        ) for key, source in sources.items()
    ):
        return "IMPOSSIBLE"
    return "UNIQUE"


def funding_partition_errors(data, index):
    entries = entries_by_transaction(data["ledgerEntries"])
    splits = defaultdict(list)
    for intent in data["operationIntents"]:
        for split in (intent["resolutionEvidence"] or {}).get("cashSourceAllocations", []):
            line = index["ledgerEntries"].get(split["cashEntryId"])
            if line is not None:
                splits[line["transactionId"]].append(split)
    for session, events in funding_groups(data):
        usage = Counter(key for event in events for key in set(event["transactionIds"]))
        for tx_ids, members in shared_funding_components(events, usage):
            booked = [row for key in tx_ids for row in entries[key]]
            if any(row["accountId"] not in index["accounts"] for row in booked):
                continue  # Foreign-key validation reports the missing account.
            status = partition_status(members, session, booked, index["accounts"],
                                      [split for key in tx_ids for split in splits[key]])
            if status != "UNIQUE":
                yield ("V4", "DBI-12", "B04", status, tuple(sorted(tx_ids)))
