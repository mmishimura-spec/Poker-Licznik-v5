"""DEC-560/572 triggers and the DEC-559/560 operational snapshot predicate."""

from collections import Counter

POLICY = {
    "PREPARE_GAME": ("NONE", "NONE"),
    "START_GAME": ("AUTO", "NONE"),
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

LOCAL_OPERATING_LIMIT = 3
LOCAL_SETTLEMENT_LIMIT = 1
EXTERNAL_LIMIT = 2


def local_settlement_policy(event):
    return "AUTO" if event == "SETTLE_GAME" else "NONE"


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


STARTING_EFFECTS = {
    "SESSION_CREATED": "PREPARE_GAME",
    "SESSION_STARTED": "START_GAME",
    "REBUY_COMMITTED": "REBUY",
    "CASH_WITHDRAWAL_COMMITTED": "WITHDRAWAL",
    "CHIP_EXCHANGE_COMMITTED": "CHIP_EXCHANGE",
    "SESSION_SETTLED": "SETTLE_GAME",
}
BACKUP_BINDING_FIELDS = (
    "databaseId", "environment", "sourceInstallationId", "dataGenerationId", "schemaVersion",
    "businessRevision", "recoveryRevision",
)


def committed_effects(payloads, postings_by_transaction):
    """Project DEC-560 from an admitted atomic commit and its actual signed lines.

    The caller supplies committed, linked audit payloads and transaction lines
    in the form (account key, signed cents), never request or receipt replay.
    """
    effects = set()
    cancellation_transactions = set()
    for payload in payloads:
        action = payload["action"]
        if action in STARTING_EFFECTS:
            effects.add(STARTING_EFFECTS[action])
        elif action == "SESSION_CANCELLED":
            cancellation_transactions.update(payload["transactionIds"])
            refund_transactions = {
                transaction for row in payload["fundingClosures"]
                if row["action"] == "REFUND" and row["refundedCashCents"] > 0
                for transaction in row["transactionIds"]
            }
            cash_out = any(account.split(":", 1)[0] == "CASH" and cents < 0
                           for key in refund_transactions.intersection(payload["transactionIds"])
                           for account, cents in postings_by_transaction.get(key, ()))
            effects.add("CANCEL_GAME_WITH_REFUND" if cash_out else "CANCEL_GAME")
        elif action == "CORRECTION_COMMITTED" and payload["mode"] != "METADATA_ONLY":
            if any(postings_by_transaction.get(key) for key in payload["ledger"]["transactionIds"]):
                effects.add("FINANCIAL_CORRECTION")
    reserve_deltas = Counter()
    for key, lines in postings_by_transaction.items():
        # A movement to reserve which is part of an ordinary cancellation
        # follows that explicit DEC-560 row.
        if key not in cancellation_transactions:
            for account, cents in lines:
                if account.split(":", 1)[0] == "PLAYER_RESERVE":
                    reserve_deltas[account] += cents
    if any(reserve_deltas.values()):
        effects.add("RESERVE_CHANGE")
    return effects


def backup_is_current(candidate, current):
    """Check a record backed by the current readback, not just EXPORTED/VERIFIED."""
    return candidate["status"] == "VERIFIED" and all(
        candidate[field] == current[field] for field in BACKUP_BINDING_FIELDS
    )


def missing_required_copies(command, candidates, current):
    """Only migration and transfer have a declared pre-operation backup gate."""
    event = {"MIGRATION": "BEFORE_MIGRATION", "TRANSFER_BEGIN": "BEFORE_TRANSFER"}.get(command)
    if event is None:
        raise ValueError("no DEC-560 pre-operation gate for this command")
    return {
        kind for kind, policy in zip(("LOCAL", "EXTERNAL"), POLICY[event], strict=True)
        if policy == "REQUIRED" and not any(
            row["backupType"] == kind and backup_is_current(row, current) for row in candidates
        )
    }
