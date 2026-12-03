"""Read-only validation of restore and recovery witnesses in the retained branch."""

from collections import Counter, defaultdict

from effect_proofs import fact_key
from retained_funding import owns_receipt

TERMINAL_ACTIONS = {"INTENT_COMMITTED", "INTENT_CANCELLED", "INTENT_RESOLVED_PARTIAL"}


def observation_scopes(intent):
    return {None: intent["observations"], **{step["stepId"]: step["observations"] for step in intent["recoverySteps"]}}


def recovery_history_errors(data, index):
    terminal = defaultdict(list)
    for event in data["auditEvents"]:
        if event["payload"]["action"] in TERMINAL_ACTIONS:
            terminal[event["payload"]["intentId"]].append(event)
    action_for_status = {"COMMITTED": "INTENT_COMMITTED", "RESOLVED_PARTIAL": "INTENT_RESOLVED_PARTIAL",
                         "CANCELLED": "INTENT_CANCELLED"}
    for intent in data["operationIntents"]:
        identity = intent["id"]
        final_events = terminal[identity]
        expected = action_for_status.get(intent["status"])
        if len(final_events) != int(expected is not None):
            yield ("V3", "DBI-12", "intent_terminal_audit_cardinality", identity)
        elif final_events:
            final = final_events[0]
            if (final["payload"]["action"] != expected or final["operationIntentId"] != identity
                or not owns_receipt(final, identity, "FINAL")
                or final["dataGenerationId"] != intent["dataGenerationId"]):
                yield ("V3", "DBI-12", "intent_terminal_receipt_context", identity)
        for observations in observation_scopes(intent).values():
            if any(row["dataGenerationId"] != intent["dataGenerationId"] for row in observations):
                yield ("V3", "DBI-12", "recovery_observation_cross_generation", identity)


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
    if len(additions) != 1 or transition is None:
        yield ("V3", "DBI-12", "restore_funding_audit")
        return
    event = additions[0]
    payload = event["payload"]
    kind = transition["binding"]["kind"]
    action = {"RESTORE": "RESTORE_COMPLETED", "EMERGENCY": "EMERGENCY_TAKEOVER"}.get(kind)
    if (action is None or payload["action"] != action or payload["transitionStage"] != "MAIN_COMMITTED"
        or payload["transitionId"] != transition_id or payload["sourceBackupId"] != snapshot["backupId"]
        or payload["checksum"] != digest or event["dataGenerationId"] != after["dataGenerationId"]):
        yield ("V3", "DBI-12", "restore_funding_audit")
        return
    transition_binding = transition["binding"]
    previous_context = transition_binding["from"]
    protected = transition_binding["protectedBranch"]
    if previous_context["databaseId"] is not None and (
        protected is None or any(protected[field] != previous_context[field]
                                for field in ("databaseId", "dataGenerationId", "environment"))
        or protected["sourceInstallationId"] != previous_context["installationId"]
    ):
        yield ("V5", "B06", "restore_protected_branch_binding")
    if kind == "RESTORE" and payload["previousBranchBackupId"] != (protected["backupId"] if protected else None):
        yield ("V5", "B06", "restore_protected_branch_audit")
    origin = previous_context["authorityStatus"]
    mode = "EMERGENCY" if kind == "EMERGENCY" else payload["mode"]
    if mode != "EMERGENCY" and origin == "RETIRED":
        yield ("V5", "B06", "restore_retired_target")
    yield from restore_evidence_transport_errors(snapshot, target, payload, digest, mode)


def restore_evidence_transport_errors(snapshot, target, payload, digest, mode):
    """Check distinct authorization and provenance inside a shared import cut."""
    expected_types = {"STANDARD": {"LOCAL", "EXTERNAL"}, "TRANSFER": {"TRANSFER"}, "EMERGENCY": {"EXTERNAL"}}
    if snapshot["backupType"] not in expected_types[mode]:
        yield ("V3", "DBI-12", "B06", "restore_evidence_transport_mode")
        return
    after = target["metadata"][0]
    binding = after["recoveryAuthorityBinding"]
    if mode == "STANDARD":
        if binding != {"reason": "RESTORE", "restoreId": payload["restoreId"], "backupId": snapshot["backupId"],
                       "checksum": digest, "newGenerationId": after["dataGenerationId"]} or after["transferId"] is not None:
            yield ("V3", "DBI-12", "B06", "restore_standard_evidence_context")
        return
    if mode == "EMERGENCY":
        transfer_id = payload["transferId"]
        imported = next((row for row in target["deviceTransfers"] if row["id"] == transfer_id), None)
        before = snapshot["data"]["metadata"][0]
        if (after["transferId"] != transfer_id or binding != {
                "reason": "EMERGENCY", "transferId": transfer_id, "backupId": snapshot["backupId"], "checksum": digest,
                "newGenerationId": after["dataGenerationId"],
            } or payload["sourceUnavailableConfirmed"] is not True or payload["noOtherActiveTargetConfirmed"] is not True
            or payload["targetEpoch"] != after["authorityEpoch"] or imported is None
            or imported["status"] != "RECOVERY_PENDING" or imported["transferType"] != "EMERGENCY"
            or imported["databaseId"] != before["databaseId"] or imported["targetInstallationId"] != after["installationId"]
            or imported["targetEpoch"] != after["authorityEpoch"] or imported["sourceInstallationId"] != before["installationId"]
            or imported["sourceDataGenerationId"] != before["dataGenerationId"] or imported["sourceEpoch"] != before["authorityEpoch"]
            or imported["sourceBusinessRevision"] != snapshot["businessRevision"]
            or imported["sourceRecoveryRevision"] != snapshot["recoveryRevision"]
            or imported["backupId"] != snapshot["backupId"] or imported["checksum"] != digest
            or imported["sourceRetiredAt"] is not None):
            yield ("V3", "DBI-12", "B06", "restore_emergency_evidence_context")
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
