"""Read-only ACTIVATE witness for the measured STANDARD control paths."""

from collections import Counter

from controls import CHIP_COLUMNS
from freshness import ControlProof, control_is_current

COUNT_ACTIONS = {
    "CASH_RECONCILIATION_STARTED", "CASH_COUNT_RECORDED", "CASH_RECONCILIATION_COMPLETED",
    "CHIP_INVENTORY_STARTED", "CHIP_INVENTORY_COUNT_RECORDED", "CHIP_INVENTORY_COMPLETED",
}


def control_values(data, chip_set):
    cash_accounts = {row["id"] for row in data["accounts"] if row["type"] == "CASH"}
    cash = sum(row["signedAmountCents"] for row in data["ledgerEntries"] if row["accountId"] in cash_accounts)
    buckets = Counter()
    for row in data["chipMovements"]:
        color = row["chipColorId"]
        buckets[color, row["source"]] -= row["quantity"]
        buckets[color, row["destination"]] += row["quantity"]
    chips = {row["colorId"]: tuple(buckets[row["colorId"], bucket]
                                   for bucket in ("AVAILABLE", "IN_GAME", "DISABLED", "MISSING"))
             for row in chip_set["colors"]}
    return cash, chips


def standard_control_errors(cut, payload, binding):
    """Prove freshness from the retained image for pure counts in this model.

    Commits without recognized exact effects fail closed. The adapter models
    only pure controls and its own ACTIVATE stages after their completion.
    """
    data, root = cut.main, cut.root
    recovery = binding["from"]["recoveryAuthorityBinding"]
    if (recovery is None or recovery["reason"] != "RESTORE" or payload["mode"] != "STANDARD"
        or (payload["restoreId"], payload["backupId"]) != (recovery["restoreId"], recovery["backupId"])
        or (binding["sourceBackupId"], binding["frozenChecksum"]) != (recovery["backupId"], recovery["checksum"])):
        yield "activation_restore_binding"
        return
    if (any(root["safetyGates"].values()) or root["activeOperationIntentId"] is not None
        or root["pendingMigrationId"] is not None or root["appProcess"] is not None
        or any(row["status"] in {"PENDING", "MISMATCH"} for table in ("cashReconciliations", "chipInventories")
               for row in data[table])):
        yield "activation_unresolved"
        return
    generation, revision = root["dataGenerationId"], root["technicalRevision"]
    events = [row for row in data["auditEvents"] if row["dataGenerationId"] == generation]
    restores = [event for event in events if event.get("transitionIndexId") == recovery["restoreId"]
                and event.get("transitionIndexStage") == "FINAL"
                and event["payload"]["action"] == "RESTORE_COMPLETED" and event["payload"]["mode"] == "STANDARD"
                and (event["payload"]["sourceBackupId"], event["payload"]["checksum"]) == (recovery["backupId"], recovery["checksum"])]
    if len(restores) != 1:
        yield "activation_restore_receipt"
        return
    chip_observations = { (row["id"], obs["observationId"]): obs for row in data["chipInventories"]
                         for obs in row["observations"] }
    effects = {}
    for event in events:
        technical = event["technicalRevision"]
        effect = event["payload"]
        action = effect["action"]
        safe = action in COUNT_ACTIONS or (
            action == "DEVICE_ACTIVATED" and effect["transitionId"] == binding["transitionId"])
        tags = effects.setdefault(technical, set())
        tags.add("AUDIT" if safe else "UNKNOWN")
        if action == "CASH_COUNT_RECORDED" and effect["differenceCents"]:
            tags.add("CASH_MISMATCH")
        if action == "CHIP_INVENTORY_COUNT_RECORDED":
            observation = chip_observations.get((effect["inventoryId"], effect["observationId"]))
            if observation is None or observation["counts"] != observation["expectedCounts"]:
                tags.add("CHIP_MISMATCH")
    transition = root["transition"]
    if transition and transition["binding"] == binding:
        # The model's own ROOT PREPARED is the one write without an event.
        offset = 1 if transition["phase"] == "MAIN_COMMITTED" else 0
        effects.setdefault(revision - offset, {"LOCK"})
    for table, field, kind, completion, id_field in (
        ("cashReconciliations", "cashReconciliationId", "CASH", "CASH_RECONCILIATION_COMPLETED", "controlId"),
        ("chipInventories", "chipInventoryId", "CHIPS", "CHIP_INVENTORY_COMPLETED", "inventoryId"),
    ):
        control = next((row for row in data[table] if row["id"] == payload[field]), None)
        if control is None or not control["observations"]:
            yield "activation_missing_control"
            continue
        last = control["observations"][-1]
        if last["technicalRevision"] <= restores[0]["technicalRevision"]:
            yield "activation_control_before_restore"
            continue
        finished = [event for event in events if event["payload"]["action"] == completion
                    and event["payload"][id_field] == control["id"]
                    and event["technicalRevision"] == last["technicalRevision"]]
        if kind == "CASH":
            actual = last["count"]["totalCents"]
            expected, _ = control_values(data, {"colors": []})
            if (control["finalActualCashCents"] != actual or control["finalExpectedCashCents"] != expected
                or len(finished) != 1
                or (finished[0]["payload"]["finalActualCashCents"], finished[0]["payload"]["finalExpectedCashCents"])
                != (actual, expected)):
                yield "activation_cash_balance"
        else:
            active = next((row["value"] for row in data["settings"] if row["key"] == "chips.activeChipSetVersionId"), None)
            game = next((row for row in data["games"] if row["id"] == root["activeGameId"]), None)
            version_id = active or (game["chipSetVersionId"] if game else None)
            version = next((row for row in data["chipSets"] if row["id"] == version_id), None)
            if version is None or control["chipSetVersionId"] != version_id or control["chipSetId"] != version["chipSetId"]:
                yield "activation_chip_version"
                continue
            _, expected = control_values(data, version)
            rows = last["counts"]
            actual = {row["colorId"]: tuple(row[column] for column in CHIP_COLUMNS) for row in rows}
            if len(actual) != len(rows) or not finished or finished[0]["payload"]["observationId"] != last["observationId"]:
                yield "activation_chip_observation"
        proof = ControlProof(control["dataGenerationId"], last["technicalRevision"], len(finished) == 1,
                             actual, control["status"], control["trigger"])
        if not control_is_current(kind, proof, generation=generation, revision=revision, current=expected,
                                  expected_trigger="RESTORE", effects=effects):
            yield "activation_stale_or_mismatched_" + kind.lower()
