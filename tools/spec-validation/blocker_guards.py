"""Fail-closed specification checks for evidence unavailable in a stored image."""

from collections import Counter, defaultdict
from dataclasses import dataclass, field

from effect_proofs import fact_key, selected_facts



@dataclass(frozen=True)
class VerifiedEvidence:
    """Independent exchange test oracle, outside the durable format."""

    exchanges: dict = field(default_factory=dict)


INTO_GAME = ("AVAILABLE", "IN_GAME")
OUT_OF_GAME = ("IN_GAME", "AVAILABLE")
EXCHANGE_TYPES = {"EXCHANGE_IN", "EXCHANGE_OUT", "INVENTORY_ADJUSTMENT"}


def exchange_boundary_errors(data, index, boundaries_by_intent):
    """Require documented grouping before using an unplanned exchange as evidence."""
    uncovered = {
        row["id"] for row in data["chipMovements"] if row["type"] == "INVENTORY_ADJUSTMENT"
        and "IN_GAME" in (row["source"], row["destination"])
    }
    for intent in data["operationIntents"]:
        proof = intent["resolutionEvidence"]
        if proof is None:
            continue
        _, facts = yield from selected_facts(intent, proof)
        exchange_facts = defaultdict(set)
        quantity = Counter()
        for link in proof["chipAssignments"]:
            fact = fact_key(link["fact"])
            row = index["chipMovements"].get(link["movementId"])
            if (fact in facts and row is not None and row["type"] in EXCHANGE_TYPES
                and (row["source"] == "IN_GAME" or row["destination"] == "IN_GAME")):
                exchange_facts[fact].add(row["id"])
                quantity[fact] += link["quantity"]
        key = intent["id"]
        # A terminal audit can repeat the aggregate but cannot supply membership.
        documented = boundaries_by_intent.get(key, ())
        documented_facts = {fact for group in documented for fact in group}
        for pair in proof.get("chipCompensations", ()):
            for name in ("firstFact", "oppositeFact"):
                fact = fact_key(pair[name])
                if fact not in facts:
                    continue
                row = facts[fact][1]
                known_exchange = intent.get("operationType") == "CHIP_EXCHANGE" and row["kind"] == "UNPLANNED"
                if (known_exchange or fact in documented_facts) and (row["source"], row["destination"]) in {INTO_GAME, OUT_OF_GAME}:
                    exchange_facts.setdefault(fact, set())
                    quantity[fact] += pair["quantity"]
        required = {fact for fact, moves in exchange_facts.items() if facts[fact][1]["kind"] == "UNPLANNED"
                    or moves & uncovered}
        if not required and not documented:
            continue
        remaining = set(exchange_facts)
        for group in documented:
            group_keys = set(group)
            if not group_keys or len(group_keys) != len(group) or not group_keys <= remaining:
                yield ("V3", "DBI-12", "B05", "invalid_exchange_boundary", key)
                continue
            remaining -= group_keys
            sums = Counter()
            contexts = set()
            group_valid = True
            for fact in group_keys:
                _, row = facts[fact]
                contexts.add((row["playerId"], row["chipSetVersionId"]))
                sums[row["source"], row["destination"]] += row["denominationCents"] * quantity[fact]
                if (quantity[fact] != row["quantity"] or not exchange_facts[fact] <= set(intent["committedMovementIds"])
                    or any(index["chipMovements"][movement]["sessionId"] != intent["sessionId"]
                           or index["chipMovements"][movement]["operationIntentId"] != key
                           for movement in exchange_facts[fact])):
                    group_valid = False
                    yield ("V3", "DBI-12", "B05", "exchange_boundary_fact_scope", key)
            if len(contexts) != 1 or sums.keys() != {INTO_GAME, OUT_OF_GAME} or sums[INTO_GAME] != sums[OUT_OF_GAME]:
                group_valid = False
                yield ("V4", "DBI-24", "B05", "exchange_boundary_unbalanced", key)
            if group_valid:
                uncovered.difference_update(movement for fact in group_keys for movement in exchange_facts[fact])
        if required & remaining:
            yield ("V4", "DBI-24", "B05", "exchange_boundary_unproven", key)
    for movement in sorted(uncovered):
        yield ("V4", "DBI-24", "B05", "adjustment_without_verified_exchange", movement)
