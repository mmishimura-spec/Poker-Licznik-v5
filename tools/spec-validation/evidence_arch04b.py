"""Map ARCH-SIMPLIFY-04B claims to executed tests and identify incomplete scenarios."""

from collections import Counter
import hashlib

from capacity import COUNT_LIMIT, DEPTH_LIMIT, FAMILIES, FILE_LIMIT, RECORD_LIMIT

PREFIX = "test_arch_simplify_04b."
BASE = "bb34ff88fe963666202aab03bed12aa7663cffbe"
MAIN = "f450589e38cded0d6207e018f398998b6d8537fc"
ARTIFACT = "docs/traceability/arch-simplify-04b-results.json"
REPORT = "docs/79-arch-simplify-04b.md"
IDS_SHA256 = "1d582d3b92ddd029cc9e6566d67a5795cd1100d9ca482c284f037788ac022405"

BACKUP = "docs/30-home-backup-and-restore.md"
ATOMIC = "docs/62-final-03-atomic-write-and-recovery-contracts.md"
FILES = "docs/63-final-03-technical-process-contracts.md"
CAPACITY = "docs/65-final-04-capacity-proof.md"
MEASURED_LABELS = {
    "funding/partial", "recovery/partial", "settlement/final", "settlement/controls", "controls/counted",
    "transition/main_committed", "backup/A1", "backup/A2", "backup/A3", "backup/A4", "backup/AF", "backup/after_bookkeeping", "settlement/backup",
}
NEXT_GAME = "OutcomeTests.test_dec565_start_cas_has_no_backup_dependency_and_preserves_safety_controls"
COLD = "OutcomeTests.test_dec565_cold_process_no_outbox_and_actual_external_coverage"
OLD = "OutcomeTests.test_dec565_stale_copy_covers_only_retained_settlements_and_never_current_cut"
IMAGES = "TerminalImageTests.test_complete_supplied_terminal_images_are_measured_without_dropping_history"
ABSENT = "CapacityEvidenceTests.test_all_59_required_labels_restrict_when_images_missing"
COVERAGE = {
    "next_game_and_safety": (("DEC-560", "DEC-565", "DEC-546"), (BACKUP, ATOMIC), (NEXT_GAME, COLD, OLD)),
    "none_exact_sha256": (("DEC-451", "DEC-559"), (BACKUP,),
                        ("BackupFilesTests.test_strict_full_image_and_independent_sha256",)),
    "none_strict_and_semantic": (("DEC-555", "DEC-559", "DEC-560"), (BACKUP, "docs/34-home-contracts-and-safety.md"),
        ("BackupFilesTests.test_parser_refuses_invalid_utf8_bom_surrogates_duplicates_and_nonfinite",
         "BackupFilesTests.test_envelope_snapshot_and_record_reject_unknown_fields_versions_and_compression",
         "BackupFilesTests.test_file_validation_checks_cross_record_finance_authority_and_stability")),
    "rotation_local_readback_and_history": (("DEC-460", "DEC-560"), (BACKUP, FILES),
        ("RotationTests.test_local_five_plus_one_readback_before_eviction_and_history_retained",)),
    "rotation_crash_cas_no_space": (("DEC-525", "DEC-547", "DEC-560"), (BACKUP, FILES),
        ("RotationTests.test_fault_before_after_a1_and_enospc_survive_restart",
         "RotationTests.test_fault_during_readback_and_invalid_a4_never_delete_previous_copy",
         "RotationTests.test_rotate_cas_race_generation_revisions_and_atomic_marker",
         "RotationTests.test_abrupt_rotation_process_exit_reopens_exact_durable_marker")),
    "rotation_operator_and_external_readback": (("DEC-460", "DEC-560"), (BACKUP, FILES),
        ("RotationTests.test_external_operator_rotation_is_independent_and_lost_export_response_requires_readback", COLD)),
    "limits_wire_utf8": (("DEC-530", "DEC-559"), (BACKUP, CAPACITY),
        ("CapacityEvidenceTests.test_actual_file_and_payload_byte_boundaries",
         "CapacityEvidenceTests.test_received_record_byte_boundaries_include_utf8_and_escaping",
         "CapacityEvidenceTests.test_received_count_and_depth_boundaries")),
    "quota_staging_and_reserved_recovery": (("DEC-530", "DEC-547"), (BACKUP, CAPACITY),
        ("CapacityEvidenceTests.test_actual_complete_alternatives_quota_staging_five_plus_one_and_recovery_under_cas",
         ABSENT, IMAGES)),
    "diagnostic_isolated_from_three_import_modes": (("DEC-561", "DEC-563", "DEC-564"), (BACKUP,),
        ("BackupFilesTests.test_three_import_entry_points_reject_diagnostics_before_main",)),
}

BLOCKERS = [
    {"id": "A04B-TERMINAL-IMAGES", "status": "PARTIAL", "gap": "GAP-011",
     "reason": "Complete admitted images are measured only for individually evidenced labels. No full set of legal I(S') "
               "can be asserted from the current corpus. Import, bounded recovery and financial alternatives require 04C/04D. "
               "DEC-555 has no approved migration descriptor; do not fabricate one."},
    {"id": "A04B-DEVICE-STORAGE", "status": "PARTIAL", "gap": "GAP-011",
     "reason": "Filesystem faults and the quota model do not establish browser durability, independent external files, "
               "eviction, or recovery headroom on target devices."},
]


def arch04b_evidence(executed):
    observed = {row["test"]: row["status"] for row in executed}
    old_ids = sorted(name for name in observed if not name.startswith(PREFIX))
    digest = hashlib.sha256("\n".join(old_ids).encode()).hexdigest()
    new_rows = {name: result for name, result in observed.items() if name.startswith(PREFIX)}

    def totals(results):
        counts = Counter(results)
        return {"PASS": counts["PASS"], "FAIL": counts["FAIL"], "SKIP": counts["NOT_EVALUATED"]}

    def trace(names):
        return [{"test": PREFIX + name, "result": observed.get(PREFIX + name, "NOT_EVALUATED")} for name in names]

    def passed(rows):
        return all(row["result"] == "PASS" for row in rows)

    requirements = {}
    for key, (decisions, contracts, names) in COVERAGE.items():
        rows = trace(names)
        requirements[key] = {"decisions": decisions, "contracts": contracts, "tests": rows,
                             "modelResult": "PASS" if passed(rows) else "PARTIAL"}
    referenced = {row["test"] for value in requirements.values() for row in value["tests"]}
    cases = {}
    for family, labels in sorted(FAMILIES.items()):
        for label in sorted(labels):
            key = f"{family}/{label}"
            sample = key in MEASURED_LABELS
            cases[key] = {
                "completeImageSample": trace((IMAGES,)) if sample else [],
                "unknownImageIsRestricted": trace((ABSENT,)),
                "result": "PARTIAL" if sample else "BLOCKED",
                "limit": ("One complete model image; full legal range unproven" if sample else
                          "No complete stage image attested in 04B"),
            }
    scopes = {
        "A04A-NEXT-GAME": {"status": "CLOSED" if passed(trace((NEXT_GAME, COLD, OLD))) else "PARTIAL",
                           "decision": "DEC-565", "tests": trace((NEXT_GAME, COLD, OLD))},
        "retentionModel": "PASS" if all(requirements[key]["modelResult"] == "PASS" for key in requirements
                                        if key.startswith("rotation_")) else "PARTIAL",
        "fileV0V6Model": "PARTIAL",
        "physicalStorage": "PARTIAL", "terminalCapacity": "PARTIAL", "fullImport": "DEFERRED_04C",
    }
    return {
        "scope": "ARCH-SIMPLIFY-04B", "formatVersion": 1, "baseCommit": BASE, "mainAtStart": MAIN, "report": REPORT,
        "regression": {"baselineCount": 685, "priorTestsInCurrentSuite": len(old_ids),
                       "baselineOrderedIdsSHA256": IDS_SHA256, "retainedOrderedIdsSHA256": digest,
                       "allBaselineIdsPreserved": len(old_ids) == 685 and digest == IDS_SHA256,
                       "currentCount": len(observed), "newCount": len(new_rows),
                       "suite": totals(observed.values()), "new": totals(new_rows.values()),
                       "allNewTestsMapped": referenced == new_rows.keys()},
        "requirements": requirements, "scopeResults": scopes, "blockers": BLOCKERS,
        "limits": {"fileBytes": FILE_LIMIT, "payloadBytes": FILE_LIMIT, "recordBytes": RECORD_LIMIT,
                   "records": COUNT_LIMIT, "depth": DEPTH_LIMIT},
        "terminalImages": {"families": len(FAMILIES), "labels": len(cases),
                           "labelsWithMeasuredSample": len(MEASURED_LABELS) if passed(trace((IMAGES,))) else 0,
                           "cases": cases},
        "status": {"R1.4E": "PAUSED", "B06": "OPEN", "GAP-011": "OPEN", "FINAL-05": "OPEN", "G1": "BLOCKED"},
    }
