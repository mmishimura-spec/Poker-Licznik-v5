"""DEC-555 version inventory and the candidate initial persisted model."""

from dataclasses import dataclass

from schemas import DOCS, SAFE

# First database schema ordinal, independent of app SemVer and envelope versions.
BASE_SCHEMA_VERSION = 1
SUPPORTED_SCHEMA_VERSIONS = frozenset({BASE_SCHEMA_VERSION})


@dataclass(frozen=True)
class VersionGate:
    field: str
    policy: str


section = (DOCS / "61-final-02-root-history-and-backup-contracts.md").read_text(
    encoding="utf-8"
).split("## 6. ContractName", 1)[1].split("## 7.", 1)[0]
GATES = {}
for line in section.splitlines():
    if line.startswith("| ") and not line.startswith("| ContractName "):
        contract, field, policy = (cell.strip() for cell in line[1:-1].split("|"))
        GATES[contract] = VersionGate(field, policy)
CONTRACT_NAMES = tuple(GATES)


def gate_error(contract, envelope, *, statistics_versions=frozenset()):
    gate = GATES[contract]
    value = envelope.get(gate.field)
    if type(value) is not int or not 0 <= value <= SAFE:
        return "VALIDATION_FAILED"
    if gate.policy == "DB":
        allowed = SUPPORTED_SCHEMA_VERSIONS
    elif gate.policy == "STATISTICS_CATALOG":
        allowed = statistics_versions
    else:
        allowed = {int(gate.policy)}
    return None if value in allowed else "UNKNOWN_CONTRACT_VERSION"
