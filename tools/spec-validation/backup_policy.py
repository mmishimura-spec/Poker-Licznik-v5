"""DEC-560 triggers and the DEC-559/560 operational snapshot predicate."""

POLICY = {
    "PREPARE_GAME": ("NONE", "NONE"),
    "START_GAME": ("AUTO", "RECOMMENDED"),
    "REBUY": ("AUTO", "NONE"),
    "WITHDRAWAL": ("AUTO", "NONE"),
    "RESERVE_CHANGE": ("AUTO", "NONE"),
    "CHIP_EXCHANGE": ("AUTO", "NONE"),
    "SETTLE_GAME": ("AUTO", "REQUIRED"),
    "CANCEL_GAME": ("NONE", "NONE"),
    "CANCEL_GAME_WITH_REFUND": ("AUTO", "NONE"),
    "FINANCIAL_CORRECTION": ("AUTO", "RECOMMENDED"),
    "BEFORE_MIGRATION": ("REQUIRED", "REQUIRED"),
    "BEFORE_TRANSFER": ("REQUIRED", "REQUIRED"),
}

TERMINAL_INTENTS = {"COMMITTED", "CANCELLED", "RESOLVED_PARTIAL"}


def stability_errors(snapshot):
    """Check a validated image. A frozen transfer uses its own stable cut."""
    data = snapshot["data"]
    root = data["metadata"][0]
    transfer = snapshot["backupType"] == "TRANSFER"
    if root["authorityStatus"] != ("TRANSFER_PENDING" if transfer else "ACTIVE"):
        yield ("V6", "unstable_backup_authority")
    if any(root[field] is not None for field in ("transition", "pendingMigrationId", "appProcess", "activeOperationIntentId")):
        yield ("V6", "unstable_backup_incomplete_operation")
    if any(row["status"] not in TERMINAL_INTENTS for row in data["operationIntents"]):
        yield ("V6", "unstable_backup_intent")
    gates = root["safetyGates"]
    if gates["cashCheckRequired"] or gates["chipInventoryRequired"] or gates["locks"]:
        yield ("V6", "unstable_backup_controls")
    if any(row["status"] in {"PENDING", "MISMATCH"} for table in ("cashReconciliations", "chipInventories")
           for row in data[table]):
        yield ("V6", "unstable_backup_reconciliation")
    if transfer:
        transfer_id = root["transferId"]
        if not any(row["id"] == transfer_id and row["status"] == "PREPARING" and row["transferType"] == "PLANNED"
                   for row in data["deviceTransfers"]):
            yield ("V6", "unstable_backup_transfer")
        if any(row["id"] == root["activeGameId"] and row["status"] != "COMPLETED" for row in data["games"]):
            yield ("V6", "unstable_backup_transfer_game")
