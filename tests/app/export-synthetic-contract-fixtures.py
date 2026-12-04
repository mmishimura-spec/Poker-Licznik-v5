"""Reuse existing specification fixtures as independent structural inputs."""

import json
from pathlib import Path
import sys

repo = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(repo / "tools/spec-validation"), str(repo / "tests/spec")]

from test_structure import AUDIT_ROWS, COMMAND_ROWS, DEFS, RECORDS, audit_event, synthesize, validator


def verified(name, fixture):
    validator(name).validate(fixture)
    return fixture


def command_sample(name):
    contract = f"Command_{name}"
    if name == "MIGRATION":
        attempt = {"type": name, "migrationKey": "unregistered-1-to-2"}
        assert not validator(contract).is_valid(attempt)
        return attempt
    return verified(contract, synthesize(DEFS[contract]))



def variant_samples(prefix, names):
    return {
        name: [
            verified(f"{prefix}_{name}", synthesize(variant))
            for variant in DEFS[f"{prefix}_{name}"].get("oneOf", [])
        ]
        for name in names
    }


samples = {
    "records": {
        name: verified(name, audit_event("PLAYER_CREATED") if name == "auditEvents" else synthesize(definition))
        for name, definition in RECORDS.items()
    },
    "commands": {
        name: command_sample(name)
        for name, *_ in COMMAND_ROWS
    },
    "audit": {
        action: verified("auditEvents", audit_event(action, event_type))
        for event_type, action, *_ in AUDIT_ROWS
    },
    "commandVariants": variant_samples("Command", [name for name, *_ in COMMAND_ROWS]),
    "auditVariants": variant_samples("Audit", [action for _, action, *_ in AUDIT_ROWS]),
    "backup": verified("HomeBackupV1", synthesize(DEFS["HomeBackupV1"])),
    "funding": verified("FundingEvent", synthesize(DEFS["FundingEvent"])),
    "envelope": verified("CommandEnvelopeV1", synthesize(DEFS["CommandEnvelopeV1"])),
}
print(json.dumps(samples))
