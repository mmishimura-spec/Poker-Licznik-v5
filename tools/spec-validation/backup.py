"""Read-only oracle for backup envelopes and model snapshot checks."""

import base64
import hashlib
import hmac

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from capacity import parse_strict
from domain import check_snapshot
from raw_records import check_received_records
from schemas import validator

AAD = b"POKER_LICZNIK_HOME_BACKUP:1:PASSWORD"


def read_snapshot(raw, *, password=None):
    """Validate before parsing the payload and keep auth/checksum failures distinct."""
    envelope = parse_strict(raw)
    if not validator("HomeBackupV1").is_valid(envelope):
        raise ValueError("VALIDATION_FAILED")
    if envelope["protection"] == "PASSWORD":
        if not isinstance(password, str) or not 12 <= len(password) <= 256:
            raise ValueError("BACKUP_AUTHENTICATION_FAILED")
        salt, iv, encrypted = (base64.b64decode(envelope[field], validate=True) for field in ("salt", "iv", "payload"))
        key = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 600_000, dklen=32)
        try:
            clear = AESGCM(key).decrypt(iv, encrypted, AAD)
        except InvalidTag:
            raise ValueError("BACKUP_AUTHENTICATION_FAILED") from None
        envelope = parse_strict(clear)
        if not validator("HomeBackupV1").is_valid(envelope) or envelope["protection"] != "NONE":
            raise ValueError("VALIDATION_FAILED")
    payload = envelope["payload"].encode("utf-8")
    checksum = hashlib.sha256(payload).hexdigest()
    if not hmac.compare_digest(checksum, envelope["checksum"]):
        raise ValueError("BACKUP_CHECKSUM_MISMATCH")
    snapshot = parse_strict(payload)
    check_received_records(payload)
    return snapshot


def model_backup_errors(raw, supported_schema_versions, environment, *, password=None):
    snapshot = read_snapshot(raw, password=password)
    yield from check_snapshot(snapshot, supported_schema_versions, environment)
