"""Model checks for approved chip movement endpoints and retained stock."""

from collections import Counter
from itertools import groupby, product

BUCKET = "IN_GAME"
EXTERNAL = "EXTERNAL"
EDGES = {
    "INITIAL_STOCK": ({EXTERNAL}, {"AVAILABLE"}),
    "INITIAL_DEAL": ({"AVAILABLE"}, {BUCKET}),
    "REBUY_ISSUE": ({"AVAILABLE"}, {BUCKET}),
    "EXCHANGE_IN": ({BUCKET}, {"AVAILABLE"}),
    "EXCHANGE_OUT": ({"AVAILABLE"}, {BUCKET}),
    "PLAYER_REMOVAL_RETURN": ({BUCKET}, {"AVAILABLE"}),
    "SETTLEMENT_RETURN": ({BUCKET}, {"AVAILABLE"}),
    "CANCELLATION_RETURN": ({BUCKET}, {"AVAILABLE"}),
    "STOCK_ADD": ({EXTERNAL}, {"AVAILABLE"}),
    "STOCK_REMOVE": ({"AVAILABLE", "DISABLED"}, {EXTERNAL}),
    "STOCK_DISABLE": ({"AVAILABLE"}, {"DISABLED"}),
    "STOCK_ENABLE": ({"DISABLED"}, {"AVAILABLE"}),
    "STOCK_MISSING": ({"AVAILABLE", "DISABLED"}, {"MISSING"}),
    "STOCK_FOUND": ({"MISSING"}, {"AVAILABLE", "DISABLED"}),
}
ADJUSTMENT_EDGES = set().union(*(set(product(*pair)) for pair in EDGES.values()))


def stock_errors(movements, index):
    global_stock = Counter()
    in_game_stock = Counter()
    chronological = sorted(movements, key=lambda row: (row["businessRevision"], row["sequenceInCommit"]))
    for _, changes in groupby(chronological, key=lambda row: row["businessRevision"]):
        touched = set()
        sessions = set()
        for row in changes:
            kind = row["type"]
            edge = row["source"], row["destination"]
            color = row["chipColorId"]
            if kind in EDGES and edge not in product(*EDGES[kind]):
                yield ("DEC-550", "invalid_edge", row["id"])
            elif kind == "INVENTORY_ADJUSTMENT" and (edge not in ADJUSTMENT_EDGES or row["reason"] is None):
                yield ("DEC-550", "undocumented_edge", row["id"])
            elif kind == "REVERSAL":
                original = index.get(row["reversalOf"])
                immutable = ("quantity", "denominationCents", "chipColorId", "chipSetVersionId", "sessionId", "playerId")
                if (original is None or original["businessRevision"] >= row["businessRevision"]
                    or edge != (original["destination"], original["source"])
                    or any(original[field] != row[field] for field in immutable)):
                    yield ("DEC-550", "invalid_reversal", row["id"])
            for endpoint, sign in ((row["source"], -1), (row["destination"], 1)):
                if endpoint == EXTERNAL:
                    continue
                touched.add((color, endpoint))
                global_stock[color, endpoint] += sign * row["quantity"]
                if endpoint == BUCKET:
                    session = row["sessionId"]
                    if session is None:
                        yield ("DBI-12", "in_game_without_session", row["id"])
                    in_game_stock[color, session] += sign * row["quantity"]
                    sessions.add((color, session))
        if any(global_stock[key] < 0 for key in touched) or any(in_game_stock[key] < 0 for key in sessions):
            yield ("DBI-15", "negative_stock")
        for color in sorted({key[0] for key in touched}):
            if sum(global_stock[color, bucket] for bucket in ("AVAILABLE", "IN_GAME", "DISABLED", "MISSING")) > 100000:
                yield ("DEC-154", "stock_limit", color)
