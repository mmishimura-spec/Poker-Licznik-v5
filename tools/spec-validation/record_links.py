"""Declared logical key relationships for nested persistent records (R1.1)."""

from collections import Counter

# Every entry describes IDs already written to the retained history. Planned IDs,
# external artifacts and session IDs surviving removal are resolved separately.
LINKS = {
    "gameRevisions": {
        ("snapshot", "participants", "*", "playerId"): "players",
        ("snapshot", "chipSet", "chipSetVersionId"): "chipSets",
        ("snapshot", "ledgerTransactionIds", "*"): "ledgerTransactions",
        ("snapshot", "chipMovementIds", "*"): "chipMovements",
    },
    "migrationHistory": {("historicalGameId",): "games"},
    "operationIntents": {
        ("payload", "planData", "accountBalances", "*", "accountId"): "accounts",
        ("payload", "planData", "stock", "*", "chipSetVersionId"): "chipSets",
        ("payload", "planData", "transactions", "*", "entries", "*", "accountId"): "accounts",
    },
    "cashReconciliations": {
        ("resolutionEvidence", "*", "facts", "*", "playerId"): "players",
        ("resolutionEvidence", "*", "assignments", "*", "entryId"): "ledgerEntries",
        ("resolutionEvidence", "*", "operationIntentId"): "operationIntents",
        ("resolutionEvidence", "*", "transactionIds", "*"): "ledgerTransactions",
    },
}

KEYED_COLLECTIONS = {
    "gameRevisions": {("snapshot", "participants"): ("playerId",),
                      ("snapshot", "fundingEvents"): ("fundingId",),
                      ("snapshot", "participants", "*", "finalChips"): ("colorId",)},
    "operationIntents": {("terminalFundingEvents",): ("fundingId",),
                         ("fundingClosures",): ("fundingId",),
                         ("payload", "planData", "transactions"): ("transactionId",),
                         ("payload", "planData", "transactions", "*", "entries"): ("lineNumber",),
                         ("payload", "planData", "movements"): ("movementId",),
                         ("payload", "planData", "accountBalances"): ("accountId",),
                         ("payload", "planData", "stock"): ("colorId", "chipSetVersionId", "bucket")},
    "auditEvents": {("payload", "participants"): ("playerId",),
                    ("payload", "fundingClosures"): ("fundingId",)},
    "cashReconciliations": {("resolutionEvidence", "*", "facts"): ("factId",),
                            ("resolutionEvidence", "*", "fundingBindings"): ("proofIndex",)},
    "chipInventories": {("expectedCounts",): ("colorId",), ("actualCounts",): ("colorId",),
                        ("finalCounts",): ("colorId",), ("differences",): ("colorId",)},
}


def values_at(value, path):
    if not path:
        yield value
    elif path[0] == "*" and isinstance(value, list):
        for child in value:
            yield from values_at(child, path[1:])
    elif isinstance(value, dict) and path[0] in value:
        yield from values_at(value[path[0]], path[1:])


def nested_reference_errors(data, indexes):
    for table, relations in LINKS.items():
        for row in data[table]:
            for path, target in relations.items():
                if any(value is not None and value not in indexes[target] for value in values_at(row, path)):
                    yield ("DBI-12", table, ".".join(path))


def nested_uniqueness_errors(data):
    for table, keys in KEYED_COLLECTIONS.items():
        for row in data[table]:
            for path, fields in keys.items():
                for collection in values_at(row, path):
                    if collection is None:
                        continue
                    counts = Counter(tuple(item[field] for field in fields) for item in collection)
                    if any(count > 1 for count in counts.values()):
                        yield ("NC-I08", table, ".".join(path))


def nested_link_errors(data, indexes):
    yield from nested_reference_errors(data, indexes)
    yield from nested_uniqueness_errors(data)
