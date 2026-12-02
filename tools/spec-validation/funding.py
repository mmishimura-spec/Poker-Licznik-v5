"""Independent DEC-540/546/551/553 checks on retained evidence and projections."""

from collections import Counter, defaultdict
from dataclasses import dataclass

from schemas import SAFE


@dataclass(frozen=True)
class VerifiedOpeningContext:
    """Evidence asserted and supplied by a test fixture, never derived from amount alone."""

    participant: str
    player: str
    session: str
    chip_version: str
    denominations: dict
    reserve_before: int
    starting_limit: int
    funded_before: bool
    may_open: bool
    may_rebuy: bool
    physical_fact_identity: dict
    shipped_chips: dict
    verified_references: frozenset
    matching_intent: bool = False


def evidence_key(reference):
    return reference["kind"], reference.get("id"), reference.get("intentId"), reference.get("observationId")


def amounts(event):
    return tuple(event[key] for key in ("cashReceivedCents", "reserveUsedCents", "allocatedCents",
                                        "cashAddedToReserveCents", "cashReturnedCents"))


def financial_errors(event, denominations):
    received, reserve, allocated, kept, returned = amounts(event)
    if not all(type(value) is int and 0 <= value <= SAFE for value in (received, reserve, allocated, kept, returned)):
        yield "unsafe_cents"
        return
    if returned > received or allocated == 0 or received + reserve != allocated + kept + returned:
        yield "funding_balanced_gross"
    colors = [row["colorId"] for row in event["issuedChips"]]
    if len(set(colors)) != len(colors) or any(color not in denominations for color in colors):
        yield "funding_colors"
    elif sum(row["quantity"] * denominations[row["colorId"]] for row in event["issuedChips"]) != allocated:
        yield "funding_chip_value"
    provenance = event["provenance"]["kind"]
    if provenance == "ORIGINAL" and (event["operationIntentId"] is None or event["confirmedAt"] is None):
        yield "original_requires_intent_and_confirmation"
    if provenance == "RECONSTRUCTED" and event["operationIntentId"] is not None:
        yield "fictional_intent"


def proof_errors(proof, event, context, facts, used_fact_ids, used_identities):
    if context is None:
        yield "missing_independently_verified_context"
        return
    if context.matching_intent:
        yield "existing_intent_requires_recovery"
    if (proof["participantId"], proof["playerId"], proof["sessionId"]) != (
        context.participant, context.player, context.session,
    ) or event["playerId"] != context.player or event["type"] != proof["type"]:
        yield "funding_participant_context"
    is_opening = proof["type"] == "OPENING"
    if (is_opening and (not context.may_open or context.funded_before)) or (not is_opening and not context.may_rebuy):
        yield "funding_illegal_at_occurrence"
    keys = [evidence_key(ref) for ref in proof["references"]]
    if len(keys) != len(set(keys)) or any(key not in context.verified_references for key in keys):
        yield "unverified_funding_reference"
    values = []
    for field, kind in (("receivedFactIds", "OMITTED_RECEIPT"), ("returnedFactIds", "OMITTED_WITHDRAWAL")):
        total = 0
        for fact_id in proof[field]:
            fact = facts.get(fact_id)
            identity = context.physical_fact_identity.get(fact_id)
            if fact_id in used_fact_ids or identity is None or identity in used_identities:
                yield "funding_fact_reuse_or_identity_unknown"
            used_fact_ids.add(fact_id)
            if identity is not None:
                used_identities.add(identity)
            if not fact or fact["kind"] != kind or fact["playerId"] != context.player:
                yield "funding_fact_owner_or_direction"
                continue
            total += fact["amountCents"]
        values.append(total)
    received, returned = values
    reserve, allocated, kept = (proof[key] for key in ("reserveUsedCents", "allocatedCents", "cashAddedToReserveCents"))
    if amounts(event) != (received, reserve, allocated, kept, returned):
        yield "proof_event_gross_disagreement"
    if received == 0 or reserve > context.reserve_before:
        yield "cash_reconstruction_needs_cash_evidence_and_reserve"
    if is_opening and (allocated > context.starting_limit or reserve != min(context.reserve_before, allocated)):
        yield "opening_limit_or_carry_priority"
    if not is_opening and proof["source"] == "MIXED":
        yield "rebuy_mixed_source"
    source = "MIXED" if received and reserve else "CASH" if received else "RESERVE"
    if proof["source"] != source:
        yield "funding_source_disagreement"
    issued = {line["colorId"]: line["quantity"] for line in proof["issuedChips"]}
    if issued != context.shipped_chips or sorted(event["issuedChips"], key=lambda row: row["colorId"]) != sorted(
        proof["issuedChips"], key=lambda row: row["colorId"]
    ):
        yield "funding_proof_chip_disagreement"
    if proof["occurredAt"] != event["confirmedAt"]:
        yield "funding_claimed_occurrence"
    yield from financial_errors(event, context.denominations)


def reconstruction_errors(control_id, batch, contexts, accounts, entries, transactions, movements,
                          previous_funding_ids=(), previous_fact_ids=(), previous_identities=(),
                          previous_entry_ids=(), previous_movements=()):
    if not batch["fundingProofs"] and not batch["fundingEvents"] and not batch["fundingBindings"] and batch["fundingSessionId"] is None:
        return
    if batch["kind"] != "RECORD_CORRECTION" or batch["cause"] not in {"CR03", "CR09"} or batch["operationIntentId"] is not None:
        yield "reconstruction_illegal_batch"
    proofs, events, bindings = batch["fundingProofs"], batch["fundingEvents"], batch["fundingBindings"]
    events_by_id = {event["fundingId"]: event for event in events}
    if not proofs or len(proofs) != len(events) or len(events) != len(bindings) or (
        len(events_by_id) != len(events) or set(events_by_id) != {binding["fundingId"] for binding in bindings}
        or sorted(binding["proofIndex"] for binding in bindings) != list(range(len(proofs)))
    ):
        yield "funding_binding_bijection"
        return
    facts = {fact["factId"]: fact for fact in batch["facts"]}
    if len(facts) != len(batch["facts"]) or set(previous_fact_ids) & facts.keys():
        yield "duplicated_batch_fact"
    if set(previous_funding_ids) & events_by_id.keys():
        yield "duplicated_funding_id"

    used_facts, used_identities, used_entries = set(), set(previous_identities), set(previous_entry_ids)
    used_movements = set(previous_movements)
    assigned_by_fact, assigned_by_entry = Counter(), Counter()
    seen_pairs = set()
    entries_by_tx = defaultdict(list)
    for entry in entries.values():
        entries_by_tx[entry["transactionId"]].append(entry)
    facts_to_tx = defaultdict(set)
    for assignment in batch["assignments"]:
        fact_id, entry_id = assignment["factId"], assignment["entryId"]
        fact, entry = facts.get(fact_id), entries.get(entry_id)
        if not fact or not entry or entry_id in used_entries:
            yield "assignment_invalid_reference_or_reuse"
            continue
        tx = transactions.get(entry["transactionId"])
        account = accounts.get(entry["accountId"], {})
        direction = 1 if fact["kind"] == "OMITTED_RECEIPT" else -1
        counterparts = [accounts.get(other["accountId"], {}) for other in entries_by_tx[entry["transactionId"]]
                        if other["signedAmountCents"] * direction < 0]
        if (not tx or tx["id"] not in batch["transactionIds"] or tx["cashEffectType"] != "RECORD_CORRECTION"
            or account.get("type") != "CASH" or direction * entry["signedAmountCents"] <= 0):
            yield "assignment_cash_entry_or_sign"
        if not any(other.get("ownerId") == fact["playerId"] and other.get("type") == "PLAYER_RESERVE" for other in counterparts):
            if not tx or tx["playerId"] != fact["playerId"] or not any(
                other.get("type") == "GAME_POOL" and other.get("ownerId") == batch["fundingSessionId"] for other in counterparts
            ):
                yield "assignment_owner_unproven"
        if (fact_id, entry_id) in seen_pairs:
            yield "duplicate_cash_assignment_pair"
        seen_pairs.add((fact_id, entry_id))
        assigned_by_fact[fact_id] += assignment["amountCents"]
        assigned_by_entry[entry_id] += assignment["amountCents"]
        facts_to_tx[fact_id].add(entry["transactionId"])
    for entry_id, amount in assigned_by_entry.items():
        if amount != abs(entries[entry_id]["signedAmountCents"]):
            yield "assignment_cash_entry_coverage"

    for binding in bindings:
        proof = proofs[binding["proofIndex"]]
        event = events_by_id[binding["fundingId"]]
        context = contexts.get(proof["participantId"])
        if proof["sessionId"] != batch["fundingSessionId"] or event["provenance"] != {
            "kind": "RECONSTRUCTED", "controlId": control_id, "batchId": batch["batchId"],
        }:
            yield "funding_batch_provenance"
        yield from proof_errors(proof, event, context, facts, used_facts, used_identities)
        tx_ids = set(event["transactionIds"])
        if not tx_ids or not tx_ids <= set(batch["transactionIds"]) or any(
            key not in transactions or transactions[key]["cashEffectType"] != "RECORD_CORRECTION" for key in tx_ids
        ):
            yield "funding_transaction_references"
        for fact_id in proof["receivedFactIds"] + proof["returnedFactIds"]:
            if fact_id in facts and (assigned_by_fact[fact_id] != facts[fact_id]["amountCents"]
                                     or not facts_to_tx[fact_id] <= tx_ids):
                yield "funding_fact_not_fully_assigned"
        issued = Counter()
        for movement_id in event["movementIds"]:
            move = movements.get(movement_id)
            if movement_id in used_movements or not move:
                yield "funding_movement_reuse_or_missing"
                continue
            used_movements.add(movement_id)
            if not context or (
                move["chipSetVersionId"] != context.chip_version or move["sessionId"] != context.session
                or move["playerId"] != context.player or (move["source"], move["destination"]) != ("AVAILABLE", "IN_GAME")
                or context.denominations.get(move["chipColorId"]) != move["denominationCents"]
                or move["operationIntentId"] is not None
            ):
                yield "funding_movement_context"
            issued[move["chipColorId"]] += move["quantity"]
        if dict(issued) != {row["colorId"]: row["quantity"] for row in event["issuedChips"]}:
            yield "funding_movement_quantity"


def active_projection(originals, reconstructed, closures):
    """Pure projection: snapshots are consumers of this result, never inputs."""
    indexed = {}
    for source, expected in ((originals, "ORIGINAL"), (reconstructed, "RECONSTRUCTED")):
        for event in source:
            key = event["fundingId"]
            if key in indexed or event["provenance"]["kind"] != expected:
                raise ValueError("ambiguous funding source")
            indexed[key] = event
    seen = set()
    for closure in closures:
        key = closure["fundingId"]
        if key in seen or key not in indexed:
            raise ValueError("duplicated or orphaned funding closure")
        event = indexed[key]
        refunded = closure["refundedCashCents"]
        if not 0 <= refunded <= event["cashReceivedCents"] - event["cashReturnedCents"] or (
            closure["action"] == "KEEP" and refunded != 0
        ):
            raise ValueError("refund exceeds undischarged cash")
        seen.add(key)
    return {key: event for key, event in indexed.items() if key not in seen}
