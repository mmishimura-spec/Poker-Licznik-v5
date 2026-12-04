"""Independent DEC-540/546/551/553 checks on retained evidence and projections."""

from closures import closure_errors
from schemas import SAFE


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


EVIDENCE_TABLES = {
    "LEDGER_TRANSACTION": "ledgerTransactions", "CHIP_MOVEMENT": "chipMovements",
    "CASH_RECONCILIATION": "cashReconciliations", "CHIP_INVENTORY": "chipInventories",
    "AUDIT_EVENT": "auditEvents", "GAME_REVISION": "gameRevisions", "OPERATION_INTENT": "operationIntents",
}


def reference_exists(reference, index):
    kind = reference["kind"]
    if kind in EVIDENCE_TABLES:
        return reference["id"] in index[EVIDENCE_TABLES[kind]]
    intent = index["operationIntents"].get(reference["intentId"])
    if not intent:
        return False
    observations = [*intent["observations"], *(o for step in intent["recoverySteps"] for o in step["observations"])]
    return any(o["observationId"] == reference["observationId"] for o in observations)


def stored_funding_errors(data, index):
    """Check retained branch identity, separating source events from snapshot copies."""
    source = {}
    batch_ids, fact_ids = set(), set()
    versions = {
        row["id"]: {c["colorId"]: c["denominationCents"] for c in row["colors"]}
        for row in data["chipSets"]
    }


    def enroll(event, session):
        key = event["fundingId"]
        if key in source:
            yield ("duplicate_funding_id", key)
        source.setdefault(key, (event, session))
        for field, table in (("transactionIds", "ledgerTransactions"), ("movementIds", "chipMovements")):
            if not event[field] or any(value not in index[table] for value in event[field]):
                yield ("funding_reference_missing", field)
        color_versions = {
            index["chipMovements"][key]["chipSetVersionId"]
            for key in event["movementIds"] if key in index["chipMovements"]
        }
        if len(color_versions) > 1:
            yield ("funding_multiple_frozen_chip_versions", key)
        elif color_versions:
            denomination_map = versions.get(next(iter(color_versions)), {})
            yield from ((failure, key) for failure in financial_errors(event, denomination_map))

    for intent in data["operationIntents"]:
        for event in intent["terminalFundingEvents"]:
            if event["provenance"]["kind"] != "ORIGINAL" or event["operationIntentId"] != intent["id"]:
                yield ("original_provenance_intent", event["fundingId"])
            if event["playerId"] != intent["playerId"] or intent["sessionId"] is None:
                yield ("original_provenance_context", event["fundingId"])
            yield from enroll(event, intent["sessionId"])

    for control in data["cashReconciliations"]:
        for batch in control["resolutionEvidence"]:
            batch_id = batch["batchId"]
            if batch_id in batch_ids:
                yield ("duplicate_cash_batch", batch_id)
            batch_ids.add(batch_id)
            for fact in batch["facts"]:
                if fact["factId"] in fact_ids:
                    yield ("duplicate_cash_fact", fact["factId"])
                fact_ids.add(fact["factId"])
            references = [*batch["references"], *(r for fact in batch["facts"] for r in fact["referenceIds"])]
            for reference in references:
                if not reference_exists(reference, index):
                    yield ("cash_evidence_reference_missing", reference["kind"])

    yield from closure_errors(data, index, source)
    for revision in data["gameRevisions"]:
        snapshot = revision["snapshot"]
        events = snapshot["fundingEvents"] or []
        snapshot_ids = {row["fundingId"] for row in events}
        if len(snapshot_ids) != len(events):
            yield ("duplicate_snapshot_funding", revision["id"])
        for event in events:
            key = event["fundingId"]
            provenance = event["provenance"]
            if key in source:
                if source[key] != (event, snapshot["sessionId"]):
                    yield ("source_snapshot_funding_disagreement", key)
            elif provenance["kind"] != "CORRECTED":
                yield ("snapshot_funding_source_missing", key)
            elif provenance["previousFundingId"] in snapshot_ids:
                yield ("snapshot_counts_predecessor_and_successor", key)
