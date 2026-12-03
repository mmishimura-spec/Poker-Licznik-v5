"""Cross-check retained audit references and same-commit effects in the model."""

from collections import defaultdict

STRICT_REFERENCES = {
    "playerId": "players",
    "controlId": "cashReconciliations",
    "cashReconciliationId": "cashReconciliations",
    "inventoryId": "chipInventories",
    "chipInventoryId": "chipInventories",
    "migrationId": "migrationHistory",
    "intentId": "operationIntents",
    "originalTransactionId": "ledgerTransactions",
    "reversalTransactionId": "ledgerTransactions",
}
EFFECT_TABLES = {"transactionIds": "ledgerTransactions", "movementIds": "chipMovements"}


def audit_relation_errors(events, indexes):
    effects = defaultdict(list)
    for event in events:
        effects[event["dataGenerationId"], event["technicalRevision"]].append(event)
    for event in events:
        pay = event["payload"]
        action = pay["action"]
        for field, table in STRICT_REFERENCES.items():
            value = pay.get(field)
            if value is not None and value not in indexes[table]:
                yield ("DBI-12", event["id"], field)
        if event["operationIntentId"] is not None and event["operationIntentId"] not in indexes["operationIntents"]:
            yield ("DBI-12", event["id"], "operationIntentId")
        for field in ("playerId", "intentId"):
            envelope = "operationIntentId" if field == "intentId" else field
            if pay.get(field) is not None and pay[field] != event[envelope]:
                # PLAYER and intent are optional envelope context except for action families
                # where the normative projection already binds them (DEC-554 checks separately).
                if event[envelope] is not None:
                    yield ("audit_context_mismatch", event["id"], field)

        # The Rev projection cannot substitute another valid revision or digest.
        for field in ("revision", "baseRevision", "previousRevision", "newRevision"):
            reference = pay.get(field)
            if reference is None:
                continue
            revision = indexes["gameRevisions"].get(reference["revisionId"])
            if revision is None:
                yield ("DBI-12", event["id"], field)
                continue
            game_id = pay.get("gameId", pay.get("session", {}).get("gameId"))
            if (reference["revisionNumber"] != revision["revisionNumber"]
                or reference["snapshotHash"] != revision["snapshotHash"]
                or (game_id is not None and revision["gameId"] != game_id)):
                yield ("audit_revision_projection", event["id"], field)

        for schema_field, table in EFFECT_TABLES.items():
            nested = "ledger" if schema_field == "transactionIds" else "chips"
            ids = pay.get(schema_field, pay.get(nested, {}).get(schema_field, []))
            if len(set(ids)) != len(ids):
                yield ("audit_effect_duplicate", event["id"], schema_field)
            for identity in ids:
                effect = indexes[table].get(identity)
                if effect is None:
                    yield ("DBI-12", event["id"], schema_field)
                elif action in {"SESSION_PLAYER_REMOVED", "SESSION_CANCELLED", "SESSION_SETTLED", "BUY_IN_COMMITTED",
                                "REBUY_COMMITTED", "INTENT_COMMITTED", "INTENT_RESOLVED_PARTIAL", "CORRECTION_COMMITTED"}:
                    if effect["businessRevision"] != event["businessRevision"]:
                        yield ("audit_effect_wrong_commit", event["id"], schema_field)
        if action == "RECOVERY_OBSERVATION_RECORDED":
            intent = indexes["operationIntents"].get(pay["intentId"])
            if intent:
                originals = intent["observations"]
                steps = (row for step in intent["recoverySteps"] for row in step["observations"])
                candidates = originals if pay["scope"] == "ORIGINAL" else steps
                if sum(row["observationId"] == pay["observationId"] for row in candidates) != 1:
                    yield ("audit_recovery_observation_scope", event["id"])
        if action == "CASH_MISMATCH_RESOLVED":
            control = indexes["cashReconciliations"].get(pay["controlId"])
            if control is None:
                continue
            observed = {row["observationId"]: row for row in control["observations"]}
            observation = observed.get(pay["observationId"])
            if observation is None:
                yield ("DBI-12", event["id"], "observationId")
            if pay["stage"] == "RECORD_COMMITTED":
                batches = {row["batchId"]: row for row in control["resolutionEvidence"]}
                batch = batches.get(pay["batchId"])
                if (batch is None or batch["technicalRevision"] != event["technicalRevision"]
                    or batch["dataGenerationId"] != event["dataGenerationId"]):
                    yield ("audit_cash_batch_commit", event["id"])
            else:
                completions = [
                    row for row in effects[event["dataGenerationId"], event["technicalRevision"]]
                    if row["payload"]["action"] == "CASH_RECONCILIATION_COMPLETED"
                    and row["payload"]["controlId"] == pay["controlId"] and row["sequenceInCommit"] > event["sequenceInCommit"]
                    and row["receipt"] is not None
                ]
                latest_batch = max((batch["technicalRevision"] for batch in control["resolutionEvidence"]), default=-1)
                if (not observation or observation["differenceCents"] != 0
                    or observation["dataGenerationId"] != event["dataGenerationId"]
                    or not latest_batch < observation["technicalRevision"] <= event["technicalRevision"]
                    or len(completions) != 1):
                    yield ("audit_cash_missing_terminal_receipt_or_count", event["id"])


def retained_count_errors(data, indexes):
    """Match normal count commits to their observed record and journal expectation."""
    family = {
        "CASH_COUNT_RECORDED": ("cashReconciliations", "controlId"),
        "CHIP_INVENTORY_COUNT_RECORDED": ("chipInventories", "inventoryId"),
    }
    events = defaultdict(list)
    for event in data["auditEvents"]:
        payload = event["payload"]
        contract = family.get(payload["action"])
        if contract is None:
            continue
        table, field = contract
        events[table, payload[field], payload["observationId"]].append(event)

    # Every committed cash entry contributes exactly once to the balance at B.
    cash_observations = sorted(
        ((row["businessRevision"], control["id"], row) for control in data["cashReconciliations"]
         for row in control["observations"]), key=lambda item: item[0]
    )
    changes = defaultdict(int)
    if cash_observations:
        cash = {row["id"] for row in data["accounts"] if row["type"] == "CASH"}
        for entry in data["ledgerEntries"]:
            if entry["accountId"] in cash:
                transaction = indexes["ledgerTransactions"].get(entry["transactionId"])
                if transaction is not None:
                    changes[transaction["businessRevision"]] += entry["signedAmountCents"]
    postings = iter(sorted(changes.items()))
    revision, delta = next(postings, (float("inf"), 0))
    balance = 0
    for business, control_id, observation in cash_observations:
        while revision <= business:
            balance += delta
            revision, delta = next(postings, (float("inf"), 0))
        if observation["expectedCashCents"] != balance:
            yield ("cash_observation_historical_balance", control_id, observation["observationId"])

    for table in ("cashReconciliations", "chipInventories"):
        for control in data[table]:
            for observation in control["observations"]:
                key = (table, control["id"], observation["observationId"])
                candidates = events.pop(key, [])
                # The opening commit has its own action/receipt (58 §3).
                if not candidates and control["trigger"] == "INITIALIZATION" and len(control["observations"]) == 1:
                    continue
                context = ("dataGenerationId", "businessRevision", "technicalRevision")
                if len(candidates) != 1 or any(candidates[0][field] != observation[field] for field in context):
                    yield ("DBI-29", "count_commit_not_proven", *key)
                elif table == "cashReconciliations":
                    payload = candidates[0]["payload"]
                    if (payload["actualCashCents"], payload["differenceCents"]) != (
                        observation["count"]["totalCents"], observation["differenceCents"]
                    ):
                        yield ("count_audit_projection", *key)
    for key in events:
        yield ("DBI-12", "count_audit_observation", *key)
