"""DEC-554 sizing of supplied complete final table images and their backup copies."""

from copy import deepcopy

from capacity import measure
from closures import CLOSING_ACTIONS
from schemas import validator


def closing_final_image(snapshot, audit, intent, replacements):
    """Project a concrete legal branch supplied by the independent fixture."""
    if not validator("HomeSnapshotV1").is_valid(snapshot) or not validator("auditEvents").is_valid(audit):
        raise ValueError("incomplete image")
    if audit["payload"]["action"] not in CLOSING_ACTIONS:
        raise ValueError("wrong closing action")
    if (intent is None) != (audit["operationIntentId"] is None):
        raise ValueError("inconsistent audit/intent images")
    state = deepcopy(snapshot)
    tables = state["data"]
    if {"auditEvents", "operationIntents"} & replacements.keys() or not replacements.keys() <= tables.keys():
        raise ValueError("incomplete image")
    tables.update(deepcopy(replacements))
    if any(row["id"] == audit["id"] for row in tables["auditEvents"]):
        raise ValueError("conflicting audit identity")
    tables["auditEvents"].append(deepcopy(audit))
    if intent is not None:
        if (intent["id"] != audit["operationIntentId"] or intent["fundingClosures"] != audit["payload"]["fundingClosures"]
            or intent["status"] not in {"COMMITTED", "RESOLVED_PARTIAL"}):
            raise ValueError("inconsistent audit/intent images")
        positions = [position for position, row in enumerate(tables["operationIntents"]) if row["id"] == intent["id"]]
        if len(positions) != 1:
            raise ValueError("missing prepared intent image")
        tables["operationIntents"][positions[0]] = deepcopy(intent)
    if not validator("HomeSnapshotV1").is_valid(state):
        raise ValueError("incomplete image")
    return measure(state)
