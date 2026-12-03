"""Reproducible coverage for the common import coordinator and five capacity cuts."""

from collections import Counter
import hashlib

from import_coordinator import STAGES

PREFIX = "test_arch_simplify_04c1.ImportTests.test_"
BASE = "58aa589cba732f482ecdf21b56fa500822c3cb2e"
MAIN = "f450589e38cded0d6207e018f398998b6d8537fc"
ARTIFACT = "docs/traceability/arch-simplify-04c1-results.json"
REPORT = "docs/80a-arch-simplify-04c1.md"
IDS_SHA256 = "80b8b983b21a63b18caafa7dd2725d1d5c4ddf3fd83e6531f0be72f2ee11dd9b"
FILES = "docs/30-home-backup-and-restore.md"
LOCK = "docs/39-p1-revisions-locks-capacity.md"
RECEIPTS = "docs/44-p1-staged-receipts-and-validation.md"
PROJECTION = "docs/61-final-02-root-history-and-backup-contracts.md"
CAPACITY = "docs/65-final-04-capacity-proof.md"
MATRIX = "docs/62-final-03-atomic-write-and-recovery-contracts.md"
CYCLE = "existing_branch_five_durable_cuts_and_two_receipts"
INVALID = "invalid_cut_order_and_receipt_replay_with_changed_hash"
SIZES = "five_plus_one_quota_is_counted_only_when_present"
COVERAGE = {
    "shared_entry_and_mode_authorizations": (("DEC-537", "DEC-561", "DEC-563", "DEC-564"), (FILES, MATRIX), (
        "mode_entry_authorization_and_shared_commit", "none_diagnostic_modes_and_invalid_images_do_not_touch_either_store")),
    "state_machine_and_receipts": (("DEC-536", "DEC-538", "DEC-561"), (LOCK, RECEIPTS, MATRIX), (CYCLE, INVALID)),
    "scope_cas_web_lock_and_conflicts": (("DEC-525", "DEC-529", "DEC-536", "DEC-561"), (LOCK, RECEIPTS), (
        "web_lock_conflict_and_no_fallback", "stale_cas_epoch_generation_revisions_fence_and_local_revision",
        "old_ordinary_writer_wins_only_before_root_prepared", INVALID)),
    "previous_branch_and_complete_main": (("DEC-537", "DEC-561"), (FILES, PROJECTION), (
        CYCLE, "missing_protection_and_broken_staging_leave_valid_branch", "full_main_image_rejects_mangled_records_and_old_authority")),
    "post_import_authority_and_activation_barriers": (("DEC-548", "DEC-561", "DEC-563"), (LOCK, PROJECTION, MATRIX), (
        "resume_after_main_without_input_file_and_no_early_activation", "restore_never_resurrects_retired_or_conflicting_local")),
    "capacity_cuts": (("DEC-530", "DEC-547", "DEC-561"), (LOCK, CAPACITY), (
        "preflight_actual_images_quota_and_stale_bound", SIZES)),
}

# These rows describe only the already implemented import sequence.
TRANSITIONS = {
    "root_prepared": ("Existing coherent branch, readable protected copy, fresh MAIN and LOCAL", "MAIN ROOT and RESTORE_STARTED if RESTORE",
                      "Old B unchanged, R/T +1, old fence +1; LOCAL unchanged", "none", "same binding to LOCAL", "ROOT transition"),
    "local_prepared": ("Matching ROOT PREPARED or actually empty MAIN and UNASSIGNED", "LOCAL pending binding",
                       "No MAIN revision change; LOCAL +1", "none", "same binding to MAIN", "ROOT transition or no ROOT"),
    "main_committed": ("Identical pending binding, verified staged bytes, previous branch protected if present",
                       "MAIN all 19, new generation, local identity, RECOVERY_PENDING and first receipt",
                       "Source B, source R/T +1; new fence=0; LOCAL unchanged", "MAIN_COMMITTED",
                       "read MAIN receipt or advance LOCAL under current CAS", "ROOT transition and physical controls"),
    "local_committed": ("Actual MAIN receipt and matching LOCAL pending", "LOCAL to and lastCompletedTransitionId",
                        "MAIN unchanged; LOCAL +1", "MAIN_COMMITTED retained", "read MAIN or finalize ROOT", "ROOT transition and physical controls"),
    "final": ("LOCAL to, matching lastCompletedTransitionId and MAIN receipt", "MAIN ROOT clears only transition; append FINAL",
              "B unchanged, R/T +1; LOCAL unchanged", "FINAL points to unchanged MAIN_COMMITTED",
              "read FINAL without writing", "RECOVERY_PENDING and physical controls"),
}

BLOCKERS = [
    {"id": "A04C1-V0-V6", "status": "PARTIAL", "reason": "Shared strict entry and concrete cross-store probes; full invariant acceptance spans FINAL-05 and mode-specific stages."},
    {"id": "A04C1-QUOTA", "status": "PARTIAL", "reason": "Five complete example cuts; other legal branches, bootstrap bounds and real device quota are unproven. GAP-011 OPEN."},
    {"id": "A04C1-DEVICE-LOCKS", "status": "PARTIAL", "reason": "A model gate and SQLite CAS prove model behavior; browser Web Locks, storage durability and two-device claims require independent execution."},
    {"id": "A04C1-MODES-FAULTS", "status": "PARTIAL", "reason": "Detailed STANDARD, TRANSFER, EMERGENCY and complete fault coverage are 04C.2–04C.5. No cryptographic proof of actual retirement or source loss was assumed."},
]


def arch04c1_evidence(executed, measurements, previous):
    observed = {row["test"]: row["status"] for row in executed}
    old_ids = sorted(name for name in observed if not name.startswith(PREFIX))
    digest = hashlib.sha256("\n".join(old_ids).encode()).hexdigest()
    new_rows = {name: result for name, result in observed.items() if name.startswith(PREFIX)}

    def trace(names):
        return [{"test": PREFIX + name, "result": observed.get(PREFIX + name, "NOT_EVALUATED")} for name in names]

    def totals(rows):
        counts = Counter(rows)
        return {"PASS": counts["PASS"], "FAIL": counts["FAIL"], "SKIP": counts["NOT_EVALUATED"]}

    def passed(rows):
        return all(row["result"] == "PASS" for row in rows)

    requirements = {}
    for key, (decisions, contracts, names) in COVERAGE.items():
        rows = trace(names)
        requirements[key] = {"decisions": decisions, "contracts": contracts, "tests": rows,
                             "modelResult": "PASS" if passed(rows) else "PARTIAL"}
    referenced = {row["test"] for value in requirements.values() for row in value["tests"]}
    transitions = {}
    for step, (entry, writes, revisions, receipt, retry, blocking) in TRANSITIONS.items():
        rows = trace((CYCLE, INVALID))
        transitions[step] = {"preconditions": entry, "writeSet": writes, "revisionRule": revisions,
                             "receipt": receipt, "retry": retry, "blocking": blocking,
                             "authorization": "Held common lock, full context and current CAS; no fallback",
                             "refusal": "Invalid stage, conflicting binding/receipt, stale CAS or invalid input",
                             "tests": rows, "modelResult": "PASS" if passed(rows) else "PARTIAL"}
    cases = previous["terminalImages"]["cases"].copy()
    captured = measurements.get(PREFIX + SIZES, {})
    standard = captured.get("standardProtected", {})
    conditional = captured.get("conditionalFivePlusOne", {})
    sample_labels = {f"transition/{stage}" for stage in STAGES if stage in standard and stage in conditional}
    for key in sample_labels:
        cases[key] = {
            **cases[key], "completeImageSample04C1": trace((SIZES,)),
            "result": "PARTIAL", "limit": "Complete measured examples; full legal range unproven",
        }
    before = previous["terminalImages"]["labelsWithMeasuredSample"]
    added = sum(not cases[key]["completeImageSample"] for key in sample_labels)
    return {
        "scope": "ARCH-SIMPLIFY-04C.1", "formatVersion": 1, "baseCommit": BASE, "mainAtStart": MAIN, "report": REPORT,
        "regression": {"baselineCount": 705, "priorTestsInCurrentSuite": len(old_ids),
                       "baselineOrderedIdsSHA256": IDS_SHA256, "retainedOrderedIdsSHA256": digest,
                       "allBaselineIdsPreserved": len(old_ids) == 705 and digest == IDS_SHA256,
                       "currentCount": len(observed), "newCount": len(new_rows),
                       "suite": totals(observed.values()), "new": totals(new_rows.values()),
                       "allNewTestsMapped": referenced == new_rows.keys()},
        "requirements": requirements, "transitions": transitions, "blockers": BLOCKERS,
        "capacity": {"families": previous["terminalImages"]["families"], "labels": len(cases),
                     "previousUnknownRefusals": sum(passed(row["unknownImageIsRestricted"]) for row in cases.values()),
                     "labelsWithMeasuredSampleBefore": before, "labelsWithMeasuredSampleAfter": before + added,
                     "measuredTransitionLabels": len(sample_labels), "cases": cases, "samples": captured,
                     "acceptance": "PARTIAL"},
        "status": {"R1.4E": "PAUSED", "A04A-NEXT-GAME": "CLOSED", "B06": "OPEN", "GAP-011": "OPEN",
                   "FINAL-05": "OPEN", "G1": "BLOCKED"},
    }
