"""Pure oracles for the durable cut points of cross-store and process protocols."""

from dataclasses import dataclass

from audit import TRANSITIONS

TRANSITION_KINDS = {kind for kind, *_ in TRANSITIONS}


@dataclass(frozen=True)
class TransitionCut:
    kind: str
    root_phase: str
    root_binding: str | None
    local_binding: str | None
    local_matches_target: bool
    last_completed: str | None
    main_receipt: bool
    final_receipt: bool


def next_transition_step(cut):
    """Abstract fixture oracle kept for historical tests.

    Its synthetic initial path is not a persisted ROOT/LOCAL sequence.
    ARCH-SIMPLIFY-04C.1 uses import_coordinator.project for that contract.
    """
    if cut.kind not in TRANSITION_KINDS:
        return "BLOCKED"
    binding = cut.root_binding
    if cut.root_phase == "ABSENT" and cut.kind in {"INITIALIZE", "RESTORE"}:
        if binding or cut.main_receipt or cut.final_receipt or cut.last_completed:
            return "BLOCKED"
        return "VALIDATE_BOOTSTRAP" if cut.local_binding else "LOCAL_PREPARE"
    if cut.root_phase == "STABLE" and not binding:
        if cut.final_receipt and cut.main_receipt and cut.local_matches_target and cut.last_completed and not cut.local_binding:
            return "READ_FINAL"
        if not cut.main_receipt and not cut.final_receipt and cut.local_binding:
            return "ROOT_PREPARE"
        if not cut.main_receipt and not cut.final_receipt and not cut.local_binding:
            return "LOCAL_PREPARE"
    if cut.root_phase == "PREPARED" and binding and binding == cut.local_binding and not cut.main_receipt and not cut.final_receipt:
        return "COMMIT_MAIN"
    if cut.root_phase == "MAIN_COMMITTED" and binding and cut.main_receipt and not cut.final_receipt:
        if binding == cut.local_binding:
            return "COMMIT_LOCAL"
        if cut.local_binding is None and cut.local_matches_target and cut.last_completed == binding:
            return "FINALIZE_ROOT"
    return "BLOCKED"


def next_migration_step(history, physical_schema, from_version, to_version, *, proof, terminal_receipt=False, abort_proven=False):
    if to_version != from_version + 1:
        return "BLOCKED"
    if terminal_receipt:
        if history == "COMMITTED" and physical_schema == to_version and proof:
            return "READ_FINAL"
        if history == "FAILED" and physical_schema == from_version and abort_proven:
            return "READ_FAILURE"
        return "BLOCKED"
    if history == "STARTED" and physical_schema == from_version:
        if abort_proven:
            return "RECORD_FAILURE"
        return "VALIDATE_M2"
    if history == "COMMITTED" and physical_schema == to_version and proof:
        return "FINALIZE_M3"
    return "BLOCKED"


def next_app_step(actual, source, target, *, compatible, offline_boot, full_validation, operator, rollback_confirmed):
    if not (compatible and offline_boot and full_validation and operator):
        return "BLOCKED"
    if actual == target:
        return "FINALIZE_SUCCESS"
    if rollback_confirmed and actual == source:
        return "TERMINAL_PROCESS_FAILED"
    return "BLOCKED"
