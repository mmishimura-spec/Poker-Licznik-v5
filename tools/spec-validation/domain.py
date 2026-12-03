"""Model checks with distinct structure, reference, domain and history boundaries."""

from collections import Counter, defaultdict
from decimal import Decimal
from itertools import groupby
import unicodedata
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from audit import receipt_errors
from audit_relations import audit_relation_errors, retained_count_errors
from authority import (local_bootstrap_errors, local_errors, root_errors, transition_pair_errors,
                       transition_receipt_errors)
from capacity import limit_errors, measure
from coins import stock_errors
from controls import cash_control_errors, chip_control_errors
from funding import stored_funding_errors
from retained_funding import funding_history_errors
from blocker_guards import exchange_boundary_errors, reconstruction_identity_errors
from durable_proofs import exchange_admission_errors, funding_source_errors, retained_exchange_boundaries
from funding_partition import funding_partition_errors
from recovery_history import recovery_history_errors, settlement_recovery_errors
from effect_proofs import cash_control_booking_errors, terminal_effect_errors
from finance import exchange_errors, funding_booking_errors, posting_errors, snapshot_booking_reference_errors
from settlements import terminal_projection_errors
from integrity import audit_continuity_errors, domain_hash, plan_hash, retained_settlement_errors, snapshot_projection_errors
from record_links import nested_link_errors
from versions import gate_error
from schemas import RECORDS, SAFE, validator
from structure_r11 import CATALOG

# The PK and index names come directly from the current model, not the historical schema.
INDEXES = {
    table: (indexes[0], tuple(tuple(key[1:].strip("[]").split("+")) for key in indexes[1:] if key.startswith("&")))
    for table, indexes in CATALOG.items()
}


def normalize_name(name):
    return unicodedata.normalize("NFC", " ".join(name.split()).lower())


def duplicated(items):
    return len(items) != len(set(items))


def same_index(rows, key):
    return {row[key]: row for row in rows}


def check_per_record(table, row, ps):
    """Checks involving only the record and immutable projections it names."""
    if table == "players":
        if normalize_name(row["displayName"]) != row["normalizedName"]:
            yield "player_normalized_name"
    elif table == "accounts":
        prefixes = {"PLAYER_RESERVE": "RESERVE:", "GAME_POOL": "POOL:"}
        if row["type"] in prefixes and row["accountKey"] != prefixes[row["type"]] + row["ownerId"]:
            yield "account_key"
        if (row["status"] == "CLOSED") != (row["closedAt"] is not None):
            yield "account_close_time"
    elif table == "games":
        status = row["status"]
        if (status == "COMPLETED") != (row["currentRevisionId"] is not None and row["completedAt"] is not None):
            yield "game_completed_revision"
        if row["origin"] == "HISTORICAL" and status != "COMPLETED":
            yield "historical_active_game"
        if (row["chipSetSnapshot"] is None) != (row["chipSetVersionId"] is None):
            yield "game_chip_version"
        elif row["chipSetSnapshot"] and row["chipSetSnapshot"]["chipSetVersionId"] != row["chipSetVersionId"]:
            yield "game_chip_version"
        if row["currentRevisionId"] in ps["gameRevisions"]:
            rev = ps["gameRevisions"][row["currentRevisionId"]]
            if (rev["gameId"], rev["revisionNumber"]) != (row["id"], row["revisionNumber"]):
                yield "DBI-20"
    elif table == "gameParticipants":
        if (row["status"] == "REMOVED") != (row["removedAt"] is not None):
            yield "participant_removal_time"
    elif table == "gameRevisions":
        data = row["snapshot"]
        game = ps["games"].get(row["gameId"])
        if data["gameId"] != row["gameId"] or (game and (game["sessionId"], game["origin"]) != (data["sessionId"], data["origin"])):
            yield "revision_snapshot_context"
        previous = ps["gameRevisions"].get(row["previousRevisionId"])
        if previous and (previous["gameId"] != row["gameId"] or previous["revisionNumber"] + 1 != row["revisionNumber"]):
            yield "DBI-21"
        if not previous and row["previousRevisionId"] is None and row["revisionNumber"] != 1:
            yield "DBI-21"
        if data["origin"] == "HISTORICAL" and row["revisionType"] != "HISTORICAL":
            yield "historical_revision_type"
        if data["origin"] == "OPERATIONAL" and row["revisionType"] != ("INITIAL" if row["revisionNumber"] == 1 else "CORRECTION"):
            yield "operational_revision_type"
        if previous and previous["snapshot"]["origin"] == data["origin"]:
            original = previous["snapshot"]
            if data["origin"] == "HISTORICAL":
                prior_balances = {item["playerId"]: item["historicalBalances"] for item in original["participants"]}
                current_balances = {item["playerId"]: item["historicalBalances"] for item in data["participants"]}
                if prior_balances != current_balances:
                    yield "historical_balances_changed"
            else:
                if {item["playerId"] for item in data["participants"]} != {item["playerId"] for item in original["participants"]}:
                    yield "correction_participants_changed"
                if data["chipSet"] != original["chipSet"]:
                    yield "correction_chip_set_changed"
        yield from snapshot_projection_errors(data)
        projection = {**data, **{key: sorted(data[key]) for key in ("ledgerTransactionIds", "chipMovementIds")}}
        if row["snapshotHash"] != domain_hash("GAME_SNAPSHOT", projection):
            yield "snapshot_hash"
        if data["origin"] == "HISTORICAL" and (data["fundingEvents"] is not None or data["ledgerTransactionIds"] or data["chipMovementIds"]):
            yield "DBI-23"
    elif table in {"ledgerTransactions", "chipMovements"}:
        if (row["reversalOf"] is not None) != ("reversalKey" in row) or (
            (row["type"] == "REVERSAL") != (row["reversalOf"] is not None)
        ):
            yield "reversal_sparse_fields"
        if table == "chipMovements" and row["chipSetVersionId"] in ps["chipSets"]:
            colors = same_index(ps["chipSets"][row["chipSetVersionId"]]["colors"], "colorId")
            color = colors.get(row["chipColorId"])
            if color is None or color["denominationCents"] != row["denominationCents"]:
                yield "DBI-19"
    elif table == "chipSets":
        active = [color for color in row["colors"] if color["status"] == "ACTIVE"]
        if not 1 <= len(active) <= 12:
            yield "DBI-16"
        if duplicated([color["denominationCents"] for color in active]):
            yield "DBI-18"
        if duplicated([color["colorId"] for color in row["colors"]]) or duplicated([normalize_name(c["displayName"]) for c in active]):
            yield "chip_color_duplicate"
        for color in row["colors"]:
            if (color["archivedAt"] is not None) != (color["status"] == "ARCHIVED"):
                yield "chip_color_archive_time"
    elif table == "gameDrafts":
        if row["state"] == "CORRECTION" and row["baseGameRevisionId"] != row["payload"]["baseGameRevisionId"]:
            yield "draft_base_revision"
        if row["lastWrite"] and row["lastWrite"]["committedRevision"] != row["draftRevision"]:
            yield "draft_last_write"
    elif table == "settings":
        if row["key"].endswith(("TimeZone", "timeZone")):
            try:
                ZoneInfo(row["value"])
            except (ValueError, ZoneInfoNotFoundError):
                yield "setting_time_zone"
        if row["key"] == "chips.startProfile":
            values = [Decimal(str(n)) for n in row["value"].values()]
            if sum(values) != 100 or any(v.normalize().as_tuple().exponent < -4 for v in values):
                yield "setting_profile_sum_or_precision"
        if row["lastWrite"] and row["lastWrite"]["committedRevision"] != row["revision"]:
            yield "setting_last_write"
    elif table == "metadata":
        yield from root_errors(row)
    elif table == "migrationHistory":
        if row["migrationType"] == "INITIALIZATION":
            if gate_error("RootRecord", {"schemaVersion": row["toSchemaVersion"]}):
                yield "historical_initialization_version"
            game = ps["games"].get(row["historicalGameId"])
            if game and game["origin"] != "HISTORICAL":
                yield "historical_initialization_game"
    elif table == "auditEvents":
        yield from receipt_errors(row, ps["auditEvents"])
        pay = row["payload"]
        if pay["action"] == "CASH_RECONCILIATION_COMPLETED" and pay["finalExpectedCashCents"] != pay["finalActualCashCents"]:
            yield "audit_cash_match"
        if pay["action"] == "INTENT_RECOVERY_AUTHORIZED" and (
            pay["previousGenerationId"] == pay["newGenerationId"] or pay["newGenerationId"] != row["dataGenerationId"]
            or pay["intentId"] != row["operationIntentId"]
        ):
            yield "audit_recovery_authority"
    elif table == "operationIntents":
        yield from intent_errors(row)
    elif table == "cashReconciliations":
        yield from cash_control_errors(row)
    elif table == "chipInventories":
        yield from chip_control_errors(row)
    elif table == "backupHistory":
        if row["backupType"] == "LOCAL" and row["protection"] != "NONE":
            yield "local_backup_protection"
        if row["status"] == "VERIFIED" and row["verifiedAt"] is None:
            yield "backup_verified_without_readback"
        if row["status"] == "EXPORTED" and row["exportedAt"] is None:
            yield "backup_exported_without_export"
        if (row["status"] == "FAILED") != (row["errorCode"] is not None):
            yield "backup_error_status"
        if row["status"] == "GENERATED" and (row["exportedAt"] is not None or row["verifiedAt"] is not None):
            yield "backup_generated_status"
    elif table == "deviceTransfers":
        if (row["backupId"] is None) != (row["checksum"] is None):
            yield "transfer_artifact_pair"
        if row["status"] in {"RETIRED", "EXPORTED", "VERIFIED", "RECOVERY_PENDING", "ACTIVATED"} and row["backupId"] is None:
            yield "transfer_artifact_required"
        if row["status"] in {"RETIRED", "EXPORTED", "VERIFIED"} and row["sourceRetiredAt"] is None:
            yield "transfer_retire_evidence"
        if row["status"] == "ACTIVATED" and any(row[key] is None for key in (
            "cashReconciliationId", "chipInventoryId", "targetInstallationId", "activatedAt",
        )):
            yield "transfer_activation_evidence"
        if row["transferType"] == "EMERGENCY" and (
            row["status"] not in {"RECOVERY_PENDING", "ACTIVATED"} or row["reason"] is None or row["targetInstallationId"] is None
        ):
            yield "transfer_emergency_binding"


def gross(movements):
    return tuple(sum(move["amountCents"] for move in movements if move["direction"] == kind)
                 for kind in ("CASH_IN", "CASH_OUT"))


def observation_errors(observed, planned):
    cash, chips = observed["cashMovements"], observed["chipMovements"]
    known = cash is not None and chips is not None and observed["cashInCents"] is not None and observed["cashOutCents"] is not None
    if not known and observed["effect"] != "UNKNOWN":
        yield "DBI-27"
    if cash is not None and gross(cash) != (observed["cashInCents"], observed["cashOutCents"]):
        yield "observation_gross_cash"
    if not known:
        return
    empty = not cash and not chips
    exact = True
    for recorded, expected, quantity in ((cash, planned["cashMovements"], "amountCents"), (chips, planned["chipMovements"], "quantity")):
        plans = same_index(expected, "movementPlanId")
        covered = Counter()
        for fact in recorded:
            if fact["kind"] == "UNPLANNED":
                exact = False
                continue
            plan = plans.get(fact["movementPlanId"])
            if not plan or any(plan[key] != fact[key] for key in plan if key not in {quantity, "movementPlanId"}):
                yield "observation_plan_reference"
                exact = False
                continue
            covered[plan["movementPlanId"]] += fact[quantity]
            if covered[plan["movementPlanId"]] > plan[quantity]:
                yield "observation_exceeds_plan"
        exact &= covered == Counter({key: plan[quantity] for key, plan in plans.items()})
    if observed["effect"] != ("NONE" if empty else "FULL" if exact else "PARTIAL"):
        yield "observation_effect_classification"


def intent_errors(intent):
    status = intent["status"]
    terminal = status in {"COMMITTED", "CANCELLED", "RESOLVED_PARTIAL"}
    if ("activeSlot" in intent) == terminal:
        yield "intent_active_slot"
    if intent["planHash"] != plan_hash(intent):
        yield "intent_plan_hash"
    if intent["operationType"] != intent["payload"]["kind"]:
        yield "intent_payload_discriminator"
    observed = {}
    step_ids = []
    scoped = [(None, intent["plan"], intent["observations"])]
    for step in intent["recoverySteps"]:
        step_ids.append(step["stepId"])
        scoped.append((step["stepId"], step["plannedEffect"], step["observations"]))
    if duplicated(step_ids) or [step["sequence"] for step in intent["recoverySteps"]] != sorted(
        {step["sequence"] for step in intent["recoverySteps"]}
    ):
        yield "recovery_step_sequence"
    for step_id, plan, observations in scoped:
        if gross(plan["cashMovements"]) != (plan["cashInCents"], plan["cashOutCents"]):
            yield "intent_plan_gross_cash"
        if duplicated([move["movementPlanId"] for move in plan["chipMovements"] + plan["cashMovements"]]):
            yield "intent_duplicate_plan_movement"
        for item in observations:
            key = item["observationId"]
            if key in observed:
                yield "intent_duplicate_observation"
            observed[key] = (step_id, item)
            yield from observation_errors(item, plan)
    selected_scopes = []
    for selection in intent["selectedObservations"]:
        scope = selection["scope"]
        step_id = scope.get("stepId")
        selected_scopes.append(step_id)
        item = observed.get(selection["observationId"])
        if (scope["intentId"] != intent["id"] or not item or item[0] != step_id
            or item[1]["effect"] == "UNKNOWN" or not item[1]["confirmedByOperator"]):
            yield "intent_invalid_selection"
    if duplicated(selected_scopes):
        yield "intent_duplicate_scope"
    evidence = intent["resolutionEvidence"]
    if terminal:
        resolution = {"COMMITTED": "COMMIT_FULL", "CANCELLED": "CANCEL_NO_NET_EFFECT", "RESOLVED_PARTIAL": "COMMIT_PARTIAL"}
        if not evidence or intent["resolvedAt"] is None or intent["resolutionType"] != resolution[status]:
            yield "intent_terminal_evidence"
        elif (evidence["selectedObservations"] != intent["selectedObservations"]
              or evidence["ledgerTransactionIds"] != intent["committedTransactionIds"]
              or evidence["chipMovementIds"] != intent["committedMovementIds"]):
            yield "intent_terminal_references"
        if status == "CANCELLED" and intent["terminalFundingEvents"]:
            yield "intent_cancelled_funding"
    elif any(intent[key] for key in ("resolutionEvidence", "resolvedAt", "resolutionType", "committedTransactionIds",
                                     "committedMovementIds", "terminalFundingEvents", "fundingClosures")):
        yield "intent_nonterminal_effects"
    if status == "PHYSICAL_CONFIRMED" and (intent["confirmedAt"] is None or None not in selected_scopes):
        yield "intent_confirmation_required"
    for tx in intent["payload"]["planData"]["transactions"]:
        if sum(line["signedAmountCents"] for line in tx["entries"]) != 0:
            yield "DBI-05"


REFERENCES = {
    "gameParticipants": {"gameId": "games", "playerId": "players"},
    "games": {"currentRevisionId": "gameRevisions", "chipSetVersionId": "chipSets"},
    "gameRevisions": {"gameId": "games", "previousRevisionId": "gameRevisions"},
    "gameDrafts": {"gameId": "games", "baseGameRevisionId": "gameRevisions"},
    "ledgerEntries": {"accountId": "accounts", "transactionId": "ledgerTransactions"},
    "ledgerTransactions": {"playerId": "players", "reversalOf": "ledgerTransactions", "operationIntentId": "operationIntents", "revisionId": "gameRevisions"},
    "chipMovements": {"playerId": "players", "transactionId": "ledgerTransactions", "reversalOf": "chipMovements", "operationIntentId": "operationIntents", "chipSetVersionId": "chipSets"},
    "chipSets": {"previousVersionId": "chipSets"},
    "metadata": {"activeGameId": "games", "activeOperationIntentId": "operationIntents", "pendingMigrationId": "migrationHistory"},
    "migrationHistory": {"historicalGameId": "games"},
    "operationIntents": {"playerId": "players", "committedTransactionIds": "ledgerTransactions", "committedMovementIds": "chipMovements"},
    "cashReconciliations": {"operationIntentIds": "operationIntents", "resolutionTransactionIds": "ledgerTransactions"},
    "chipInventories": {"chipSetVersionId": "chipSets", "operationIntentIds": "operationIntents", "movementIds": "chipMovements"},
    "deviceTransfers": {"cashReconciliationId": "cashReconciliations", "chipInventoryId": "chipInventories"},
}


def reference_errors(data, idx):
    for table, fields in REFERENCES.items():
        for row in data[table]:
            for field, target in fields.items():
                values = row[field] if isinstance(row[field], list) else [row[field]]
                if any(value is not None and value not in idx[target] for value in values):
                    yield ("DBI-12", table, field)
    for row in data["settings"]:
        if row["key"] == "chips.activeChipSetVersionId" and row["value"] not in idx["chipSets"]:
            yield ("DBI-12", "settings", "value")


def ledger_errors(data, idx):
    entries = defaultdict(list)
    for entry in data["ledgerEntries"]:
        entries[entry["transactionId"]].append(entry)
    for row in data["ledgerTransactions"]:
        lines = entries[row["id"]]
        if len(lines) < 2 or sum(e["signedAmountCents"] for e in lines) != 0:
            yield "DBI-05"
        original = row["reversalOf"]
        if original is not None and (
            original not in idx["ledgerTransactions"]
            or idx["ledgerTransactions"][original]["businessRevision"] >= row["businessRevision"]
            or Counter((e["accountId"], -e["signedAmountCents"]) for e in entries[original])
            != Counter((e["accountId"], e["signedAmountCents"]) for e in lines)
        ):
            yield "ledger_reversal_not_exact"
    balances = Counter()
    cash = 0
    obligations = 0
    rows = sorted(data["ledgerTransactions"], key=lambda row: row["businessRevision"])
    for _, batch in groupby(rows, key=lambda row: row["businessRevision"]):
        touched = Counter()
        for row in batch:
            for entry in entries[row["id"]]:
                touched[entry["accountId"]] += entry["signedAmountCents"]
        balances.update(touched)
        for key, delta in touched.items():
            account = idx["accounts"].get(key)
            if account is None:
                continue
            kind = account["type"]
            natural = balances[key] if kind == "CASH" else -balances[key]
            if not 0 <= natural <= SAFE:
                yield "DBI-06"
            if kind == "CASH":
                cash += delta
            elif kind in {"PLAYER_RESERVE", "GAME_POOL"}:
                obligations -= delta
                if natural > 100_000_000:
                    yield "ledger_domain_balance_limit"
            elif kind == "OPENING_EQUITY" and balances[key] != 0:
                yield "opening_equity_not_zero"
        if cash > 1_000_000_000:
            yield "ledger_domain_balance_limit"
        if cash != obligations:
            yield "DBI-07"
    for key, account in idx["accounts"].items():
        if account["type"] == "GAME_POOL" and account["status"] == "CLOSED" and balances[key] != 0:
            yield "DBI-08"


def settlement_errors(counted, expected, denominations, ledger_pool):
    if any(amount is None for amount in counted.values()) or set(counted) != set(expected) or set(expected) != set(denominations):
        yield "DBI-27"
        return
    if counted != expected or sum(counted[color] * denominations[color] for color in counted) != ledger_pool:
        yield "DBI-24"


def history_errors(before, after):
    for table in ("ledgerTransactions", "ledgerEntries", "chipMovements", "gameRevisions", "auditEvents", "chipSets"):
        old = same_index(before[table], "id")
        new = same_index(after[table], "id")
        if any(new.get(key) != row for key, row in old.items()):
            yield ("DBI-30", table)
    after_intents = same_index(after["operationIntents"], "id")
    for row in before["operationIntents"]:
        current = after_intents.get(row["id"])
        if row["status"] in {"COMMITTED", "CANCELLED", "RESOLVED_PARTIAL"} and current != row:
            yield ("FC-09", row["id"])
        elif row["status"] not in {"COMMITTED", "CANCELLED", "RESOLVED_PARTIAL"}:
            fields = ("plan", "payload", "operationType", "createdAt", "planHash", "idempotencyKey", "dataGenerationId", "authorityEpoch")
            if current is None or any(current[field] != row[field] for field in fields):
                yield ("NC-I11", row["id"])
            if current is not None:
                if current["observations"][:len(row["observations"])] != row["observations"]:
                    yield ("NC-I12", row["id"])
                steps = current["recoverySteps"]
                for i, step in enumerate(row["recoverySteps"]):
                    if (i >= len(steps) or step["stepId"] != steps[i]["stepId"] or step["plannedEffect"] != steps[i]["plannedEffect"]
                        or steps[i]["observations"][:len(step["observations"])] != step["observations"]):
                        yield ("NC-I12", step["stepId"])
    after_controls = same_index(after["cashReconciliations"], "id")
    for row in before["cashReconciliations"]:
        if row["id"] not in after_controls:
            yield ("cash_control_removed", row["id"])
        else:
            current = after_controls[row["id"]]
            for field in ("observations", "resolutionEvidence"):
                if current[field][:len(row[field])] != row[field]:
                    yield ("cash_history_changed", field)


def index_errors(table, rows):
    pk, keys = INDEXES[table]
    if len(same_index(rows, pk)) != len(rows):
        yield ("V3", "duplicate_primary", table, pk)
    for fields in keys:
        projected = [tuple(row.get(field) for field in fields) for row in rows]
        present = [key for key in projected if None not in key]
        if duplicated(present):
            yield ("V3", "duplicate_index", table, fields)


def check_database(data, *, snapshot=False, local=None):
    """Validate a retained image with only its persisted inputs."""
    yield from _check_database(data, snapshot=snapshot, local=local)


def _check_database(data, *, snapshot=False, local=None, verified=None):
    """Run the same contracts; only admission tests may supply oracle evidence."""
    if not isinstance(data, dict) or set(data) != RECORDS.keys():
        yield ("V1", "table_set")
        return
    if any(not isinstance(rows, list) for rows in data.values()):
        yield ("V1", "table_is_not_array")
        return
    shapes_ok = True
    for table, rows in data.items():
        engine = validator("RootBackupProjection" if snapshot and table == "metadata" else table)
        for offset, row in enumerate(rows):
            violations = list(engine.iter_errors(row))
            if violations:
                shapes_ok = False
                yield ("V1", table, offset, tuple(str(p) for p in violations[0].absolute_path))
    if not shapes_ok:
        return
    idx = {table: same_index(rows, INDEXES[table][0]) for table, rows in data.items()}
    for table, rows in data.items():
        yield from index_errors(table, rows)
        for offset, row in enumerate(data[table]):
            for error in check_per_record(table, row, idx):
                yield ("V2", error, table, offset)
    for error in audit_relation_errors(data["auditEvents"], idx):
        yield ("V3", *error)
    for error in nested_link_errors(data, idx):
        yield ("V3", *error)
    for error in reference_errors(data, idx):
        yield ("V3", *error)
    for error in ledger_errors(data, idx):
        yield ("V4", error)
    for error in stock_errors(data["chipMovements"], idx["chipMovements"]):
        yield ("V4", *error)
    yield from posting_errors(data, idx)
    yield from funding_booking_errors(data, idx)
    yield from funding_partition_errors(data, idx)
    yield from snapshot_booking_reference_errors(data, idx)
    yield from exchange_errors(data, idx)
    yield from terminal_effect_errors(data, idx)
    yield from cash_control_booking_errors(data, idx)
    yield from terminal_projection_errors(data, idx)
    for error in retained_count_errors(data, idx):
        yield ("V6", *error)
    for error in retained_settlement_errors(data, idx):
        yield ("V6", *error)
    yield from funding_history_errors(data, idx)
    yield from recovery_history_errors(data, idx)
    yield from settlement_recovery_errors(data, idx)
    if verified is None:
        yield from funding_source_errors(data, idx)
        boundaries = yield from retained_exchange_boundaries(data)
    else:
        yield from reconstruction_identity_errors(data, idx, verified.reconstruction)
        boundaries = verified.exchanges
    yield from exchange_boundary_errors(data, idx, boundaries)
    for error in stored_funding_errors(data, idx):
        yield ("V6", *error)
    if any(data.values()) and len(data["metadata"]) != 1:
        yield ("V6", "DBI-01")
    if not data["metadata"]:
        if not snapshot and local is not None:
            if not validator("InstallationAuthorityRecordV1").is_valid(local):
                yield ("V1", "local_structure")
            else:
                for error in local_errors(local):
                    yield ("V5", error)
                for error in local_bootstrap_errors(local):
                    yield ("V6", "DBI-01", error)
        return
    root = data["metadata"][0]
    if gate_error("RootRecord", root):
        yield ("V1", "unknown_schema")
    pending = idx["migrationHistory"].get(root["pendingMigrationId"])
    if pending and (pending["migrationType"] != "SCHEMA" or pending["status"] not in {"STARTED", "COMMITTED"}):
        yield ("V6", "invalid_pending_migration")
    for error in transition_receipt_errors(root, data["auditEvents"]):
        yield ("V6", error)
    for error in audit_continuity_errors(data["auditEvents"], root):
        yield ("V6", *error)
    accounts = data["accounts"]
    if sum(row["type"] == "CASH" for row in accounts) != 1:
        yield ("V6", "DBI-02")
    reserves = Counter(row["ownerId"] for row in accounts if row["type"] == "PLAYER_RESERVE")
    if reserves != Counter({player["id"]: 1 for player in data["players"]}):
        yield ("V6", "DBI-03")
    games = [row for row in data["games"] if row["origin"] == "OPERATIONAL"]
    created = [row["payload"]["session"] for row in data["auditEvents"] if row["payload"]["action"] == "SESSION_CREATED"]
    created_sessions = {row["sessionId"] for row in created}
    if len(created) != len(created_sessions) or len({row["gameId"] for row in created}) != len(created):
        yield ("V6", "DBI-22", "session_id_reused")
    live_sessions = {row["sessionId"] for row in games}
    pools = Counter(row["ownerId"] for row in accounts if row["type"] == "GAME_POOL")
    if pools != Counter({session: 1 for session in created_sessions | live_sessions}):
        yield ("V6", "DBI-04")
    cancelled = {row["payload"]["sessionId"] for row in data["auditEvents"]
                 if row["payload"]["action"] == "SESSION_CANCELLED"}
    completed = {row["sessionId"] for row in games if row["status"] == "COMPLETED"}
    if any(row["type"] == "GAME_POOL" and row["ownerId"] in cancelled | completed and row["status"] != "CLOSED"
           for row in accounts):
        yield ("V6", "DBI-08", "terminal_pool_open")
    if (cancelled & live_sessions or duplicated([row["sessionId"] for row in data["games"]])
        or duplicated([row["gameNumber"] for row in data["games"]])):
        yield ("V6", "DBI-22", "live_game_identity")
    terminal_sessions = [row["payload"]["sessionId"] if row["payload"]["action"] == "SESSION_CANCELLED"
                         else row["payload"]["session"]["sessionId"] for row in data["auditEvents"]
                         if row["payload"]["action"] in {"SESSION_CANCELLED", "SESSION_SETTLED"}]
    if duplicated(terminal_sessions) or set(terminal_sessions) - created_sessions or completed - set(terminal_sessions):
        yield ("V6", "DBI-29", "terminal_session_history")
    if live_sessions - created_sessions:
        yield ("V6", "DBI-29", "missing_session_created")
    created_index = same_index(created, "sessionId")
    for game in games:
        record = created_index.get(game["sessionId"])
        if record and (record["gameId"], record["gameNumber"]) != (game["id"], game["gameNumber"]):
            yield ("V6", "DBI-22", "session_identity_changed")
    revisions_by_game = defaultdict(list)
    for revision in data["gameRevisions"]:
        revisions_by_game[revision["gameId"]].append(revision)
    for game in data["games"]:
        revisions = revisions_by_game[game["id"]]
        if game["status"] == "COMPLETED" and revisions:
            latest = max(revisions, key=lambda row: row["revisionNumber"])
            if game["currentRevisionId"] != latest["id"]:
                yield ("V6", "DBI-20", "current_not_latest")
        elif game["status"] != "COMPLETED" and revisions:
            yield ("V6", "DBI-20", "uncompleted_game_revisions")
    historical = {row["sessionId"] for row in data["games"] if row["origin"] == "HISTORICAL"}
    for table in ("ledgerTransactions", "chipMovements", "operationIntents"):
        for record in data[table]:
            if record["sessionId"] in historical:
                yield ("V6", "DBI-23", table)
            elif record["sessionId"] is not None and record["sessionId"] not in created_sessions:
                yield ("V3", "DBI-12", table, "sessionId")
    active_games = [row["id"] for row in games if row["status"] != "COMPLETED"]
    if len(active_games) > 1:
        yield ("V6", "DBI-09")
    if len(data["gameDrafts"]) > 1:
        yield ("V6", "DBI-10")
    active_intents = [row["id"] for row in data["operationIntents"] if "activeSlot" in row]
    if len(active_intents) > 1:
        yield ("V6", "DBI-11")
    active_draft = next((draft["draftId"] for draft in data["gameDrafts"]), None)
    root_game = idx["games"].get(root["activeGameId"])
    draft_mismatch = any(
        draft["gameId"] != root["activeGameId"] and draft["state"] != "CORRECTION" for draft in data["gameDrafts"]
    )
    if draft_mismatch or root["activeDraftId"] != active_draft or (active_games and active_games != [root["activeGameId"]]) or (
        root_game is not None and root_game["origin"] != "OPERATIONAL"
    ) or (
        root["activeOperationIntentId"] != (active_intents[0] if active_intents else None)
    ):
        yield ("V6", "DBI-28")
    for table, rule in (("ledgerTransactions", "DBI-13"), ("chipMovements", "DBI-14")):
        if duplicated([row["reversalOf"] for row in data[table] if row["reversalOf"] is not None]):
            yield ("V6", rule)
    if not snapshot:
        if local is None:
            yield ("V5", "local_required")
        elif not validator("InstallationAuthorityRecordV1").is_valid(local):
            yield ("V1", "local_structure")
        else:
            for error in local_errors(local):
                yield ("V5", error)
            for error in transition_pair_errors(root, local):
                yield ("V5", error)

def check_snapshot(snapshot, supported_schema_versions, environment):
    if not validator("HomeSnapshotV1").is_valid(snapshot):
        yield ("V1", "snapshot")
        return
    if gate_error("HomeSnapshotV1", snapshot) or snapshot["schemaVersion"] not in supported_schema_versions:
        yield ("V1", "unknown_schema")
    if snapshot["environment"] != environment:
        yield ("V4", "DBI-26")
    root = snapshot["data"]["metadata"][0]
    for field in ("databaseId", "dataGenerationId", "businessRevision", "recoveryRevision", "schemaVersion", "appVersion", "environment"):
        if snapshot[field] != root[field]:
            yield ("V2", "snapshot_root", field)
    if snapshot["sourceInstallationId"] != root["installationId"]:
        yield ("V2", "snapshot_root", "installationId")
    for error in limit_errors(measure(snapshot), require_password=False):
        yield ("V0", error)
    yield from check_database(snapshot["data"], snapshot=True)


def review_candidate(current, candidate, *, local):
    """Review a candidate with evidence available to durable-image validation."""
    return _candidate_outcome(current, candidate, check_database(candidate, local=local))


def review_oracle_candidate(current, candidate, *, local, verified):
    """Test conditional admission with independently supplied witness data."""
    return _candidate_outcome(current, candidate, _check_database(candidate, local=local, verified=verified))


def _candidate_outcome(current, candidate, checks):
    findings = tuple(checks)
    if not findings:
        findings = (*history_errors(current, candidate), *exchange_admission_errors(current, candidate))
    if findings:
        status = "RECOVERY_REQUIRED" if any("B05" in row for row in findings) else "REJECTED"
        return status, current, findings
    return "VALIDATED", candidate, ()
