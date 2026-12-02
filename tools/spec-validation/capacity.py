"""DEC-530/547 serialization and finite-image capacity oracle (documents 30 and 65)."""

import hashlib
import json
import math
from dataclasses import dataclass
from decimal import Decimal
from typing import NamedTuple

FILE_LIMIT = 256 * 1024**2
RECORD_LIMIT = 2 * 1024**2
COUNT_LIMIT = 5_000_000
DEPTH_LIMIT = 32
FORMAT = "POKER_LICZNIK_HOME_BACKUP"


def scan_depth(source, maximum=DEPTH_LIMIT):
    depth, peak = 0, 0
    in_string, escaping = False, False
    for char in source:
        if in_string:
            if escaping:
                escaping = False
            elif char == "\\":
                escaping = True
            elif char == '"':
                in_string = False
        elif char == '"':
            in_string = True
        elif char in "[{":
            depth += 1
            peak = max(peak, depth)
            if depth > maximum:
                raise ValueError("DEPTH")
        elif char in "]}":
            depth -= 1
    return peak


def distinct_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("DUPLICATE_KEY")
        result[key] = value
    return result


def finite_decimal(text):
    number = float(text)
    if not math.isfinite(number):
        raise ValueError("NON_FINITE_NUMBER")
    if number.is_integer() and Decimal(text) != Decimal.from_float(number):
        raise ValueError("LOSSY_INTEGER")
    return number


def invalid_constant(_):
    raise ValueError("NON_FINITE_NUMBER")


def reject_surrogates(value):
    stack = [value]
    while stack:
        item = stack.pop()
        if isinstance(item, str):
            item.encode("utf-8", errors="strict")
        elif isinstance(item, dict):
            stack.extend(item.keys())
            stack.extend(item.values())
        elif isinstance(item, list):
            stack.extend(item)


def parse_strict(raw, limit=FILE_LIMIT):
    if len(raw) > limit:
        raise ValueError("FILE_BYTES")
    source = raw.decode("utf-8", errors="strict")
    scan_depth(source)
    result = json.loads(
        source, object_pairs_hook=distinct_object, parse_float=finite_decimal,
        parse_constant=invalid_constant,
    )
    reject_surrogates(result)
    return result


def number_token(value):
    if isinstance(value, int):
        return str(value)
    if not math.isfinite(value):
        raise ValueError("NON_FINITE_NUMBER")
    if value == 0:
        return "0"
    # Python's shortest round-tripping value, with ECMAScript's fixed/exponent
    # thresholds. The oracle tests the supported range against Node.js.
    shortest = Decimal(repr(value)).normalize()
    if 1e-6 <= abs(value) < 1e21:
        return format(shortest, "f")
    mantissa, exponent = format(shortest, "e").split("e")
    return f"{mantissa}e{int(exponent):+d}" if int(exponent) >= 0 else f"{mantissa}e{int(exponent)}"


def compact(value):
    if isinstance(value, str):
        value.encode("utf-8", errors="strict")
        return json.dumps(value, ensure_ascii=False)
    if value is None or isinstance(value, bool):
        return json.dumps(value)
    if isinstance(value, (int, float)):
        return number_token(value)
    if isinstance(value, list):
        return "[" + ",".join(compact(item) for item in value) + "]"
    if isinstance(value, dict):
        if not all(isinstance(key, str) for key in value):
            raise ValueError("NON_STRING_KEY")
        return "{" + ",".join(compact(key) + ":" + compact(item) for key, item in value.items()) + "}"
    raise TypeError(type(value).__name__)


def bytes_of(text):
    return len(text.encode("utf-8", errors="strict"))


def none_envelope(payload):
    checksum = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    return {"format": FORMAT, "backupVersion": 1, "protection": "NONE", "checksum": checksum, "payload": payload}


def password_envelope(salt, iv, payload):
    return {"format": FORMAT, "backupVersion": 1, "protection": "PASSWORD", "kdf": "PBKDF2-SHA256",
            "iterations": 600000, "salt": salt, "iv": iv, "cipher": "AES-256-GCM", "payload": payload}


NONE_OVERHEAD = bytes_of(compact(none_envelope("")))
PASSWORD_OVERHEAD = bytes_of(compact(password_envelope("A" * 22 + "==", "A" * 16, "")))
PASSWORD_NONE_MAX = 3 * ((FILE_LIMIT - PASSWORD_OVERHEAD) // 4) - 16


def password_size(none_bytes):
    return PASSWORD_OVERHEAD + 4 * ((none_bytes + 16 + 2) // 3)


class Metrics(NamedTuple):
    record_bytes: int
    payload_bytes: int
    none_bytes: int
    password_bytes: int
    count: int
    depth: int


LIMITS = Metrics(RECORD_LIMIT, FILE_LIMIT, FILE_LIMIT, FILE_LIMIT, COUNT_LIMIT, DEPTH_LIMIT)


def measure(snapshot):
    records = [row for table in snapshot["data"].values() for row in table]
    payload = compact(snapshot)
    none_bytes = NONE_OVERHEAD + bytes_of(compact(payload)) - 2
    return Metrics(max((bytes_of(compact(row)) for row in records), default=0), bytes_of(payload),
                   none_bytes, password_size(none_bytes), len(records), scan_depth(payload, maximum=float("inf")))


def limit_errors(metrics, require_password=True):
    return [
        field for field, measured, limit in zip(Metrics._fields, metrics, LIMITS)
        if measured > limit and (require_password or field != "password_bytes")
    ]


@dataclass(frozen=True)
class Version:
    generation: str
    business: int
    recovery: int
    technical: int


FAMILIES = {
    "ordinary": {"write", "terminal_reserve"},
    "bootstrap": {"I0", "I1", "I2", "I3", "I4", "pre_main_abandon"},
    "funding": {"prepared", "observed", "full", "partial", "zero_net"},
    "removal": {"prepared", "physical_final", "record_final"},
    "settlement": {"prepared", "confirmed", "final", "controls", "backup"},
    "cancellation": {"prepared", "refund_final", "keep_final", "controls"},
    "correction": {"prepared", "record_final", "physical_final", "metadata_final", "backup"},
    "recovery": {"step_prepared", "step_observed", "full", "partial", "zero_net"},
    "controls": {"record_committed", "counted", "final_reconciled"},
    "backup": {"A1", "A2", "A3", "A4", "A5", "AF", "after_bookkeeping"},
    "transition": {"local_prepared", "root_prepared", "main_committed", "local_committed", "final"},
    "migration": {"M1", "M2", "M3", "MF"},
    "update_rollback": {"U0", "U1", "U2", "U3", "UF"},
    "reconstruction": {"record_committed", "cash_recount", "chip_recount", "final_reconciled", "refund", "keep",
                       "settlement", "cancellation", "correction", "backup", "after_bookkeeping"},
}


@dataclass(frozen=True)
class CapacityResult:
    status: str
    reasons: tuple
    peak: Metrics | None = None


def preflight(version, current, expected_images, actual_images, quota_bytes, reserve_bytes, *, known=True):
    """Assess explicit images; callers must separately prove family completeness."""
    if version != current:
        return CapacityResult("RESTRICTED", ("stale_generation_or_BRT",))
    if not known or not expected_images or set(expected_images) != set(actual_images):
        return CapacityResult("RESTRICTED", ("unknown_or_incomplete_images",))
    if any(metrics is None for metrics in actual_images.values()):
        return CapacityResult("RESTRICTED", ("unknown_image_bound",))
    peak = Metrics(*(max(values) for values in zip(*actual_images.values())))
    exceeded = tuple(limit_errors(peak))
    if exceeded:
        return CapacityResult("BLOCKED", exceeded, peak)
    if quota_bytes is None or reserve_bytes is None:
        return CapacityResult("RESTRICTED", ("quota_or_reserve_unknown",), peak)
    if quota_bytes < reserve_bytes:
        return CapacityResult("BLOCKED", ("insufficient_reserve",), peak)
    return CapacityResult("PASS", (), peak)
