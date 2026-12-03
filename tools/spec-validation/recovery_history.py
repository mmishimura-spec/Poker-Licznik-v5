"""Read-only validation of restore and recovery witnesses in the retained branch."""

from collections import Counter, defaultdict

from closures import audit_order
from effect_proofs import fact_key
from retained_funding import owns_receipt

TERMINAL_ACTIONS = {"INTENT_COMMITTED", "INTENT_CANCELLED", "INTENT_RESOLVED_PARTIAL"}
REPLACEMENTS = {"RESTORE_COMPLETED", "EMERGENCY_TAKEOVER"}


def observation_scopes(intent):
    return {None: intent["observations"], **{step["stepId"]: step["observations"] for step in intent["recoverySteps"]}}


def scoped_facts(rows, keys, amount):
    values = Counter()
    for row in rows:
        values[tuple(row[key] for key in keys)] += row[amount]
    return values


def verified_exchange_effect(observation, keys):
    rows = {row["observationMovementId"]: row for row in observation["chipMovements"]}
    return {
        group["exchangeId"].lower(): scoped_facts(
            (rows[key] for key in group["movementIds"] if key in rows), keys, "quantity",
        )
        for group in observation.get("exchangeBoundaries", ())
    }


def same_verified_effect(original, current):
    if (current["effect"] == "UNKNOWN" or not current["confirmedByOperator"]
        or any(row[field] is None for row in (original, current) for field in ("cashMovements", "chipMovements"))):
        return False
    if (original["cashInCents"], original["cashOutCents"]) != (current["cashInCents"], current["cashOutCents"]):
        return False
    cash = ("direction", "playerId", "fundingId")
    chips = ("colorId", "chipSetVersionId", "denominationCents", "source", "destination", "playerId")
    return (
        scoped_facts(original["cashMovements"], cash, "amountCents") == scoped_facts(current["cashMovements"], cash, "amountCents")
        and scoped_facts(original["chipMovements"], chips, "quantity") == scoped_facts(current["chipMovements"], chips, "quantity")
        and verified_exchange_effect(original, chips) == verified_exchange_effect(current, chips)
    )


def recovery_history_errors(data, index):
    generation_starts = defaultdict(list)
    terminal, authorized = defaultdict(list), defaultdict(list)
    for event in data["auditEvents"]:
        payload = event["payload"]
        action = payload["action"]
        if action in REPLACEMENTS and payload.get("transitionStage") == "MAIN_COMMITTED":
            generation_starts[event["dataGenerationId"]].append(event)
        elif action == "INTENT_RECOVERY_AUTHORIZED":
            authorized[payload["intentId"], event["dataGenerationId"]].append(event)
        elif action in TERMINAL_ACTIONS:
            terminal[payload["intentId"]].append(event)
    for (identity, generation), events in authorized.items():
        intent = index["operationIntents"].get(identity)
        starts = generation_starts[generation]
        if (intent is None or len(events) != 1 or len(starts) != 1
            or audit_order(starts[0]) >= audit_order(events[0])):
            yield ("V3", "DBI-12", "recovery_authorization_history", identity, generation)
            continue
        event = events[0]
        payload = event["payload"]
        if ((payload["previousGenerationId"], payload["newGenerationId"], payload["planHash"]) != (
            intent["dataGenerationId"], generation, intent["planHash"]
        ) or event["operationIntentId"] != identity or not owns_receipt(event, identity, "NON_PHYSICAL")
            or any(audit_order(prior) <= audit_order(event) for prior in terminal[identity])):
            yield ("V3", "DBI-12", "recovery_authorization_context", identity, generation)
    for intent in data["operationIntents"]:
        identity = intent["id"]
        scopes = observation_scopes(intent)
        final_events = terminal[identity]
        status = intent["status"]
        if len(final_events) > 1:
            yield ("V3", "DBI-12", "intent_terminal_history_reused", identity)
        if status in {"COMMITTED", "RESOLVED_PARTIAL", "CANCELLED"} and len(final_events) != 1:
            yield ("V3", "DBI-12", "intent_terminal_audit_required", identity)
        if len(final_events) == 1:
            action_for_status = {"COMMITTED": "INTENT_COMMITTED", "RESOLVED_PARTIAL": "INTENT_RESOLVED_PARTIAL",
                                 "CANCELLED": "INTENT_CANCELLED"}
            if action_for_status.get(status) != final_events[0]["payload"]["action"]:
                yield ("V3", "DBI-12", "intent_terminal_audit_status", identity)
            if final_events[0]["operationIntentId"] != identity or not owns_receipt(final_events[0], identity, "FINAL"):
                yield ("V3", "DBI-12", "intent_terminal_receipt_owner", identity)
            final = final_events[0]
            generation = final["dataGenerationId"]
            if generation != intent["dataGenerationId"]:
                auth = authorized[identity, generation]
                if len(auth) != 1 or audit_order(auth[0]) >= audit_order(final):
                    yield ("V3", "DBI-12", "recovery_terminal_without_authorization", identity)
                else:
                    for selection in intent["selectedObservations"]:
                        rows = scopes.get(selection["scope"].get("stepId"), ())
                        original = next((row for row in rows if row["observationId"] == selection["observationId"]), None)
                        if original is None:
                            continue  # The scope/existence requirement is separately enforced.
                        rechecked = any(
                            row["dataGenerationId"] == generation
                            and auth[0]["technicalRevision"] < row["technicalRevision"] <= final["technicalRevision"]
                            and same_verified_effect(original, row) for row in rows
                        )
                        if not rechecked:
                            yield ("V4", "recovery_observation_not_reverified", identity, original["observationId"])
        for rows in scopes.values():
            for observation in rows:
                generation = observation["dataGenerationId"]
                if generation == intent["dataGenerationId"]:
                    continue
                auth = authorized[identity, generation]
                if len(auth) != 1 or auth[0]["technicalRevision"] >= observation["technicalRevision"]:
                    yield ("V3", "DBI-12", "recovery_observation_without_authorization", identity)


def settlement_recovery_errors(data, index):
    """Trace unplanned movements included at the settlement cut to verified postings."""
    for intent in data["operationIntents"]:
        proof = intent["resolutionEvidence"]
        if intent["operationType"] not in {"GAME_SETTLEMENT", "CORRECTION"} or proof is None:
            continue
        fact_map = {}
        scopes = observation_scopes(intent)
        for selection in proof["selectedObservations"]:
            for observation in scopes.get(selection["scope"].get("stepId"), ()):
                if observation["observationId"] == selection["observationId"] and observation["confirmedByOperator"]:
                    for item in observation["chipMovements"] or []:
                        fact_map[observation["observationId"], item["observationMovementId"]] = item
        buckets = defaultdict(Counter)
        edges = {("AVAILABLE", "IN_GAME"), ("IN_GAME", "AVAILABLE")}
        unplanned = set()
        for link in proof["chipAssignments"]:
            fact = fact_map.get(fact_key(link["fact"]))
            row = index["chipMovements"].get(link["movementId"])
            if not fact or fact["kind"] != "UNPLANNED" or not row:
                continue
            unplanned.add(row["id"])
            if not fact["reason"] or (row["source"], row["destination"]) not in edges or row["sessionId"] != intent["sessionId"]:
                yield ("V4", "DBI-24", "unplanned_settlement_edge", intent["id"], row["id"])
            if (intent["operationType"] == "GAME_SETTLEMENT" and row["type"] not in {
                "EXCHANGE_IN", "EXCHANGE_OUT", "INVENTORY_ADJUSTMENT", "SETTLEMENT_RETURN",
            }):
                yield ("V4", "DBI-24", "unplanned_settlement_movement_type", intent["id"], row["id"])
        group = [index["chipMovements"][key] for key in intent["committedMovementIds"] if key in index["chipMovements"]]
        for row in group:
            edge = row["source"], row["destination"]
            if (row["type"] in {"EXCHANGE_IN", "EXCHANGE_OUT"}
                or row["id"] in unplanned and row["type"] == "INVENTORY_ADJUSTMENT"):
                # INVENTORY_ADJUSTMENT has no exchange group ID. This can only
                # prove an exact residual within the same owner and version.
                buckets[row["playerId"], row["chipSetVersionId"]][edge] += row["denominationCents"] * row["quantity"]
        if unplanned and any(values.keys() != edges or len(set(values.values())) != 1 for values in buckets.values()):
            yield ("V4", "DBI-24", "unplanned_exchange_changes_pool_value", intent["id"])


def restore_funding_witness_errors(snapshot, target, transition_id, *, digest):
    """Compare the archived source with the atomic MAIN_COMMITTED target image."""
    source = snapshot["data"]
    if len(source["metadata"]) != 1 or len(target["metadata"]) != 1:
        yield ("V3", "DBI-01", "restore_root")
        return
    before, after = source["metadata"][0], target["metadata"][0]
    transition = after["transition"]
    if (after["databaseId"] != before["databaseId"] or after["environment"] != before["environment"]
        or after["dataGenerationId"] == before["dataGenerationId"] or after["authorityStatus"] != "RECOVERY_PENDING"
        or not transition or transition["phase"] != "MAIN_COMMITTED"
        or transition["binding"]["transitionId"] != transition_id
        or transition["binding"]["sourceBackupId"] != snapshot["backupId"]
        or transition["binding"]["frozenChecksum"] != digest
        or not after["safetyGates"]["cashCheckRequired"] or not after["safetyGates"]["chipInventoryRequired"]):
        yield ("V3", "DBI-12", "restore_funding_context")
    if any(before[field] != after[field] for field in ("nextGameNumber", "activeGameId", "activeDraftId", "activeOperationIntentId")):
        yield ("V3", "DBI-12", "restore_active_slots_changed")
    if (after["lease"] is not None or after["writerFencingToken"] != 0 or after["lastWrite"] is not None
        or any(row["lastWrite"] is not None for table in ("gameDrafts", "settings") for row in target[table])):
        yield ("V4", "restore_imported_writer_state")
    comparable = ("gameRevisions", "operationIntents", "ledgerTransactions", "ledgerEntries", "chipMovements",
                  "cashReconciliations", "chipInventories")
    for table in comparable:
        old = {row["id"]: row for row in source[table]}
        new = {row["id"]: row for row in target[table]}
        if old != new or len(old) != len(source[table]) or len(new) != len(target[table]):
            yield ("V4", "DBI-30", "restore_retained_funding_changed", table)
    audit_before = {row["id"]: row for row in source["auditEvents"]}
    audit_after = {row["id"]: row for row in target["auditEvents"]}
    if any(audit_after.get(key) != row for key, row in audit_before.items()):
        yield ("V4", "DBI-30", "restore_retained_funding_changed", "auditEvents")
    additions = [row for key, row in audit_after.items() if key not in audit_before]
    if (len(additions) != 1 or additions[0]["payload"]["action"] != "RESTORE_COMPLETED"
        or additions[0]["payload"]["transitionStage"] != "MAIN_COMMITTED"
        or additions[0]["payload"]["transitionId"] != transition_id
        or additions[0]["payload"]["sourceBackupId"] != snapshot["backupId"]
        or additions[0]["payload"]["checksum"] != digest
        or additions[0]["dataGenerationId"] != after["dataGenerationId"]):
        yield ("V3", "DBI-12", "restore_funding_audit")
        return
    yield from restore_evidence_transport_errors(snapshot, target, additions[0]["payload"], digest)


def restore_evidence_transport_errors(snapshot, target, payload, digest):
    """Match the transfer branch to its frozen PREPARING record and target binding."""
    if (snapshot["backupType"] == "TRANSFER") != (payload["mode"] == "TRANSFER"):
        yield ("V3", "DBI-12", "B06", "restore_evidence_transport_mode")
        return
    if payload["mode"] != "TRANSFER":
        return
    source = snapshot["data"]
    before, after = source["metadata"][0], target["metadata"][0]
    transfer_id = payload["transferId"]
    frozen = next((row for row in source["deviceTransfers"] if row["id"] == transfer_id), None)
    imported = next((row for row in target["deviceTransfers"] if row["id"] == transfer_id), None)
    if (
        before["authorityStatus"] != "TRANSFER_PENDING" or before["transferId"] != transfer_id
        or payload["sourceInstallationId"] != before["installationId"]
        or payload["sourceRetiredConfirmed"] is not True
        or frozen is None or frozen["status"] != "PREPARING" or frozen["transferType"] != "PLANNED"
        or frozen["sourceInstallationId"] != before["installationId"] or frozen["databaseId"] != before["databaseId"]
        or frozen["sourceEpoch"] != before["authorityEpoch"] or frozen["sourceDataGenerationId"] != before["dataGenerationId"]
        or frozen["sourceBusinessRevision"] != snapshot["businessRevision"]
        or frozen["sourceRecoveryRevision"] != snapshot["recoveryRevision"]
        or frozen["backupId"] is not None or frozen["checksum"] is not None
        or frozen["targetInstallationId"] is not None
    ):
        yield ("V3", "DBI-12", "B06", "transfer_frozen_evidence_context")
    if (
        after["transferId"] != transfer_id or after["installationId"] == before["installationId"]
        or after["recoveryAuthorityBinding"] != {
            "reason": "PLANNED_TRANSFER", "transferId": transfer_id, "backupId": snapshot["backupId"],
            "checksum": digest, "newGenerationId": after["dataGenerationId"],
        }
        or imported is None or imported["status"] != "RECOVERY_PENDING" or imported["transferType"] != "PLANNED"
        or imported["targetInstallationId"] != after["installationId"] or imported["targetEpoch"] != after["authorityEpoch"]
        or imported["backupId"] != snapshot["backupId"] or imported["checksum"] != digest
        or frozen is not None and any(imported[field] != frozen[field] for field in (
            "databaseId", "sourceInstallationId", "sourceEpoch", "sourceDataGenerationId",
            "sourceBusinessRevision", "sourceRecoveryRevision",
        ))
    ):
        yield ("V3", "DBI-12", "B06", "transfer_imported_evidence_context")
