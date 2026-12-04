"""Read-only oracle for backup envelopes and model snapshot checks."""

import hashlib
import hmac

from capacity import parse_strict
from domain import check_database, check_snapshot
from recovery_history import restore_funding_witness_errors
from raw_records import check_received_records
from schemas import validator

def _read_checked_snapshot(raw):
    """Check the envelope and exact SHA-256 before parsing HomeSnapshotV1."""
    envelope = parse_strict(raw)
    if not validator("HomeBackupV1").is_valid(envelope):
        raise ValueError("VALIDATION_FAILED")
    payload = envelope["payload"].encode("utf-8")
    checksum = hashlib.sha256(payload).hexdigest()
    if not hmac.compare_digest(checksum, envelope["checksum"]):
        raise ValueError("BACKUP_CHECKSUM_MISMATCH")
    snapshot = parse_strict(payload)
    check_received_records(payload)
    return snapshot, checksum


def read_snapshot(raw):
    snapshot, _ = _read_checked_snapshot(raw)
    return snapshot


def model_backup_errors(raw, supported_schema_versions, environment):
    snapshot = read_snapshot(raw)
    yield from check_snapshot(snapshot, supported_schema_versions, environment)


def model_restore_funding_errors(raw, target, local, transition_id, supported_schema_versions, environment):
    """Verify the backup bytes and both images before comparing retained funding."""
    snapshot, digest = _read_checked_snapshot(raw)
    source_errors = list(check_snapshot(snapshot, supported_schema_versions, environment))
    if source_errors:
        yield from source_errors
        return
    target_errors = list(check_database(target, local=local))
    if target_errors:
        yield from target_errors
        return
    yield from restore_funding_witness_errors(snapshot, target, transition_id, digest=digest)
