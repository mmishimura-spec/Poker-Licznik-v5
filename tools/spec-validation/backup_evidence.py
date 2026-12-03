"""Read-only evidence for DEC-565 and the three import entry points."""

from collections import Counter

from backup import _read_checked_snapshot
from backup_policy import BACKUP_BINDING_FIELDS, backup_is_current
from capacity import parse_strict
from domain import check_snapshot
from schemas import validator

MODES = {"STANDARD": {"LOCAL", "EXTERNAL"}, "TRANSFER": {"TRANSFER"}, "EMERGENCY": {"EXTERNAL"}}


def read_import_source(raw, mode, supported, environment):
    """Common read-only boundary, before staging or MAIN."""
    if mode not in MODES:
        raise ValueError("VALIDATION_FAILED")
    snapshot, digest = _read_checked_snapshot(raw)
    errors = tuple(check_snapshot(snapshot, supported, environment))
    if errors:
        raise ValueError(errors)
    if snapshot["backupType"] not in MODES[mode]:
        raise ValueError("VALIDATION_FAILED")
    return snapshot, digest


def read_diagnostic(raw):
    report = parse_strict(raw)
    if not validator("DiagnosticExportV1").is_valid(report):
        raise ValueError("VALIDATION_FAILED")
    keys = [(row["area"], row["code"]) for row in report["issues"]]
    if len(set(keys)) != len(keys):
        raise ValueError("VALIDATION_FAILED")
    return report


def diagnostic_projection(environment, created_at, observations):
    """Project only the aggregate area/code pairs from typed error observations."""
    counts = Counter((row["area"], row["code"]) for row in observations)
    result = {
        "format": "POKER_LICZNIK_DIAGNOSTIC", "diagnosticVersion": 1,
        "environment": environment, "createdAt": created_at,
        "issues": [{"area": area, "code": code, "count": count} for (area, code), count in sorted(counts.items())],
    }
    if not validator("DiagnosticExportV1").is_valid(result):
        raise ValueError("VALIDATION_FAILED")
    return result


def verified_copy(row, raw, supported, environment):
    """Return readback only if the existing history row and actual bytes agree."""
    if raw is None or not validator("backupHistory").is_valid(row):
        return None
    if row["status"] != "VERIFIED" or row["verifiedAt"] is None or row["errorCode"] is not None:
        return None
    if row["fileSize"] != len(raw):
        return None
    try:
        snapshot, digest = _read_checked_snapshot(raw)
    except ValueError:
        return None
    fields = (*BACKUP_BINDING_FIELDS, "backupType", "createdAt")
    if (row["checksum"] != digest or row["id"] != snapshot["backupId"]
        or any(row[key] != snapshot[key] for key in fields)
        or row["technicalRevision"] != snapshot["data"]["metadata"][0]["technicalRevision"]):
        return None
    if tuple(check_snapshot(snapshot, supported, environment)):
        return None
    return snapshot


def settlement_coverage(data, read_external, supported):
    """Project coverage from admitted MAIN and actual external readback.

    Distinguish currently verifiable historical coverage from the current-copy
    gate. An older image can prove only the settlements it actually retains.
    """
    root = data["metadata"][0]
    settlements = {row["id"]: row for row in data["auditEvents"] if row["payload"]["action"] == "SESSION_SETTLED"}
    hits = {key: set() for key in settlements}
    current = {**root, "sourceInstallationId": root["installationId"]}
    current_ids = set()
    verifications = {}
    for entry in data["auditEvents"]:
        payload = entry["payload"]
        if payload["action"] == "BACKUP_VERIFIED":
            verifications.setdefault((payload["backupId"], payload["checksum"]), []).append(entry)
    for row in data["backupHistory"]:
        if row["backupType"] != "EXTERNAL" or row["status"] != "VERIFIED":
            continue
        receipt_events = verifications.get((row["id"], row["checksum"]), ())
        evidence = [entry for entry in receipt_events if matches_verified_receipt(entry, row)]
        if not evidence:
            continue
        try:
            raw = read_external(row["id"])
        except OSError:
            continue
        snapshot = verified_copy(row, raw, supported, root["environment"])
        if snapshot is None or snapshot["databaseId"] != root["databaseId"]:
            continue
        if backup_is_current(row, current):
            current_ids.add(row["id"])
        for event in snapshot["data"]["auditEvents"]:
            if event["id"] in settlements and event == settlements[event["id"]]:
                hits[event["id"]].add(row["id"])
    return hits, current_ids


def matches_verified_receipt(event, row):
    receipt = event.get("receipt")
    return (
        receipt is not None and validator("auditEvents").is_valid(event)
        and receipt.get("phase") == "NON_PHYSICAL" and receipt["outcome"]["kind"] == "COMMITTED"
        and receipt["technicalRevision"] == event["technicalRevision"]
        and receipt["dataGenerationId"] == row["dataGenerationId"]
        and receipt["resultReferenceIds"] == [event["id"]]
        and event["databaseId"] == row["databaseId"]
        and event["dataGenerationId"] == row["dataGenerationId"]
        and event["installationId"] == row["sourceInstallationId"]
        and event["businessRevision"] == receipt["businessRevision"] >= row["businessRevision"]
        and receipt["recoveryRevision"] >= row["recoveryRevision"]
        and event["technicalRevision"] > row["technicalRevision"]
    )


def session_start_backup_gate(data, local, command):
    """DEC-565 delta on the ordinary CAS path, retaining active safety gates.

    The caller still applies the existing DEC-546 funding, roster and chip
    checks. This entry point does not decide the legality of those effects.
    """
    from integrity import ordinary_request

    result, errors = ordinary_request(command, data, local)
    if result != "CAS_MATCHED":
        return result, errors
    root = data["metadata"][0]
    game = next((row for row in data["games"] if row["sessionId"] == command["payload"]["sessionId"]), None)
    if game is None or game["id"] != root["activeGameId"] or game["status"] != "PREPARATION":
        return "REJECTED", ("start_preimage",)
    gates = root["safetyGates"]
    if (gates["cashCheckRequired"] or gates["chipInventoryRequired"] or gates["locks"]
        or any(root[key] is not None for key in ("activeOperationIntentId", "pendingMigrationId", "appProcess"))
        or any(row["status"] in {"PENDING", "MISMATCH"} for table in ("cashReconciliations", "chipInventories")
               for row in data[table])):
        return "REJECTED", ("start_existing_safety_controls",)
    return result, errors
