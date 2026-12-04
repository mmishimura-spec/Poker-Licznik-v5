"""Generate STANDARD restore traceability from executed model evidence."""

from collections import Counter
from hashlib import sha256

from capacity import LIMITS
from import_coordinator import STAGES

ARTIFACT = "docs/traceability/arch-simplify-04c2-results.json"
PREFIX = "test_arch_simplify_04c2.StandardTests.test_"
BASE = "944e3833846c19b9369a0b919803b8a714284f2e"
MAIN = "f450589e38cded0d6207e018f398998b6d8537fc"
IDS_SHA256 = "b32edde29984bd5599b5f2eac96dc50ddab85c044178393677142f896509d596"
BACKUP = "docs/30-home-backup-and-restore.md"
CAS = "docs/39-p1-revisions-locks-capacity.md"
RECEIPTS = "docs/44-p1-staged-receipts-and-validation.md"
BOOTSTRAP = "docs/50-p1-init-bootstrap-contract.md"
ACTIVATION = "docs/58-p1-final-approved-contracts.md"
PROJECTION = "docs/61-final-02-root-history-and-backup-contracts.md"
FRESHNESS = "docs/62-final-03-atomic-write-and-recovery-contracts.md"
CAPACITY = "docs/65-final-04-capacity-proof.md"
EMPTY = "empty_external_and_model_quota"
LOCAL = "replace_with_current_local_and_five_plus_one"
EXTERNAL = "replace_with_current_external"
OLDER = "replace_with_older_stable_external"
ACTIVE = "active_two_participants_and_individual_obligations"
COMPLETED = "completed_and_corrected_image"
CLOSURES = "terminal_funding_closures_survive_without_second_cancellation"
EXCHANGE = "dec558_two_documented_exchange_boundaries"
TARGET = "ineligible_targets_and_false_empty"
WIRE = "wrong_environment_wire_versions_nonterminal_and_unstable_sources"
PROTECTION = "protection_readback_corruption_and_preflight_race"
STALE = "verified_older_backup_is_not_protection"
REPLAY = "receipt_replay_old_request_and_generation_fence"
ABANDON = "bootstrap_abandon_then_reject_old_local_cas"
CONTROLS = "physical_controls_exact_fresh_and_explicit_activation"
HISTORY = "dec565_historical_copy_can_cover_settlement_without_current_status"
NEXT = "dec565_no_added_gate_after_restore_and_activation"
PATHS = {
    "emptyUnassigned": (EMPTY, (TARGET, WIRE, ABANDON)),
    "replaceValidActive": (EXTERNAL, (PROTECTION, STALE, TARGET, REPLAY)),
    "currentLocal": (LOCAL, (PROTECTION, WIRE)),
    "currentExternal": (EXTERNAL, (PROTECTION, WIRE)),
    "olderStable": (OLDER, (STALE, WIRE)),
    "activeGame": (ACTIVE, (ACTIVE, WIRE, CONTROLS)),
    "completedAndCorrected": (COMPLETED, (PROTECTION, WIRE)),
}
TRACE = {
    "targetAndSource": (("DEC-537", "DEC-555", "DEC-559", "DEC-561"),
                        (BACKUP, BOOTSTRAP, PROJECTION), (EMPTY, LOCAL, EXTERNAL, OLDER, TARGET, WIRE)),
    "previousBranch": (("DEC-537", "DEC-561"), (BACKUP, PROJECTION),
                       (EMPTY, PROTECTION, STALE, LOCAL, EXTERNAL, OLDER)),
    "all19AndImmutableEffects": (("DEC-518", "DEC-554", "DEC-556", "DEC-558", "DEC-562", "DEC-564"),
                                 (BACKUP, PROJECTION), (ACTIVE, COMPLETED, CLOSURES, EXCHANGE)),
    "generationAndReceipts": (("DEC-525", "DEC-529", "DEC-536", "DEC-538", "DEC-541"),
                              (CAS, RECEIPTS, BOOTSTRAP), (EMPTY, EXTERNAL, ABANDON, REPLAY)),
    "restoreControlsAndStandardActivate": (("DEC-111", "DEC-534", "DEC-548", "DEC-563"),
                                          (RECEIPTS, ACTIVATION, FRESHNESS), (ACTIVE, CONTROLS)),
    "backupObligations": (("DEC-546", "DEC-560", "DEC-565"), (BACKUP, ACTIVATION), (HISTORY, NEXT)),
    "capacityAndResume": (("DEC-530", "DEC-547", "DEC-559", "DEC-561"), (CAS, CAPACITY),
                          (EMPTY, LOCAL, EXTERNAL, OLDER, PROTECTION, ABANDON, CONTROLS)),
}
# I0–I4 are the already defined bootstrap cuts, here exercised by RESTORE.
LABEL_SAMPLES = {
    "bootstrap/I0": (EMPTY, "initial"),
    "bootstrap/I1": (EMPTY, "importCuts/local_prepared"),
    "bootstrap/I2": (EMPTY, "importCuts/main_committed"),
    "bootstrap/I3": (EMPTY, "importCuts/local_committed"),
    "bootstrap/I4": (EMPTY, "importCuts/final"),
    "bootstrap/pre_main_abandon": (ABANDON, "abandon"),
    "controls/counted": (CONTROLS, "controls/cashCounted"),
    **{f"transition/{stage}": (EXTERNAL, f"importCuts/{stage}") for stage in STAGES},
}
BLOCKERS = [
    {"id": "A04B-TERMINAL-IMAGES", "status": "PARTIAL", "reason": "Measured model examples; legal alternatives unbounded."},
    {"id": "A04C1-QUOTA", "status": "PARTIAL", "reason": "Logical byte bounds and SQLite sizes for selected cuts; browser quota and full legal paths unproven."},
    {"id": "GAP-011", "status": "OPEN", "reason": "Full terminal reserve, capacity of remaining paths and physical targets outstanding."},
    {"id": "A04C1-V0-V6", "status": "PARTIAL", "reason": "Executed STANDARD examples and negative controls; exhaustive V0–V6 and actual build compatibility remain open."},
    {"id": "A04C1-DEVICE-LOCKS", "status": "PARTIAL", "reason": "SQLite transactions and a process-local gate; real Web Locks and device persistence remain unproven."},
    {"id": "A04C1-MODES-FAULTS", "status": "PARTIAL", "reason": "TRANSFER, EMERGENCY and complete fault coverage are subsequent stages."},
]


def totals(results):
    counts = Counter(results)
    return {key: counts[value] for key, value in (("PASS", "PASS"), ("FAIL", "FAIL"), ("SKIP", "NOT_EVALUATED"))}


def arch04c2_evidence(executed, measurements, previous):
    observed = {row["test"]: row["status"] for row in executed}
    old_ids = sorted(key for key in observed if not key.startswith(PREFIX))
    digest = sha256("\n".join(old_ids).encode()).hexdigest()
    new_rows = {key: result for key, result in observed.items() if key.startswith(PREFIX)}

    def trace(names):
        return [{"test": PREFIX + name, "result": observed.get(PREFIX + name, "NOT_EVALUATED")} for name in names]

    def passed(rows):
        return all(row["result"] == "PASS" for row in rows)

    samples = {key.removeprefix(PREFIX): value for key, value in measurements.items() if key.startswith(PREFIX)}
    paths = {}
    for key, (positive, negative) in PATHS.items():
        coverage = trace((positive,)), trace(negative)
        paths[key] = {"positive": coverage[0], "negative": coverage[1], "measuredExample": positive in samples,
                      "modelResult": "PASS" if passed(coverage[0] + coverage[1]) and positive in samples else "PARTIAL"}
    requirements = {}
    for key, (decisions, contracts, names) in TRACE.items():
        rows = trace(names)
        requirements[key] = {"decisions": decisions, "contracts": contracts, "tests": rows,
                             "modelResult": "PASS" if passed(rows) else "PARTIAL"}
    referenced = {row["test"] for requirement in requirements.values() for row in requirement["tests"]}
    cases = previous["capacity"]["cases"].copy()
    added = 0
    for label, (case, measurement) in LABEL_SAMPLES.items():
        image = samples.get(case, {})
        for key in measurement.split("/"):
            image = image.get(key, {})
        if not image or not passed(trace((case,))):
            continue
        row = cases[label]
        if not (row["completeImageSample"] or row.get("completeImageSample04C1")):
            added += 1
        cases[label] = {**row, "completeImageSample04C2": trace((case,)), "measurement": f"{case}/{measurement}",
                        "result": "PARTIAL", "limit": "Complete measured STANDARD cut; full legal range unproven"}
    before = previous["capacity"]["labelsWithMeasuredSampleAfter"]
    v0_tests = (
        "test_actual_file_and_payload_byte_boundaries", "test_received_record_byte_boundaries_include_utf8_and_escaping",
        "test_received_count_and_depth_boundaries",
    )
    hard_limit_rows = [{"test": "test_arch_simplify_04b.CapacityEvidenceTests." + name,
                        "result": observed.get("test_arch_simplify_04b.CapacityEvidenceTests." + name, "NOT_EVALUATED")}
                       for name in v0_tests]
    return {
        "scope": "ARCH-SIMPLIFY-04C.2", "formatVersion": 1, "baseCommit": BASE, "mainAtStart": MAIN,
        "report": "docs/80b-arch-simplify-04c2.md", "mainComparisonAtStart": {"mainOnly": 0, "prOnly": 21},
        "regression": {"baselineCount": 718, "priorTestsInCurrentSuite": len(old_ids),
                       "baselineOrderedIdsSHA256": IDS_SHA256, "retainedOrderedIdsSHA256": digest,
                       "allBaselineIdsPreserved": len(old_ids) == 718 and digest == IDS_SHA256,
                       "currentCount": len(observed), "newCount": len(new_rows),
                       "suite": totals(observed.values()), "new": totals(new_rows.values()),
                       "allNewTestsMapped": referenced == new_rows.keys()},
        "standardPaths": paths, "requirements": requirements, "blockers": BLOCKERS,
        "capacity": {"families": previous["capacity"]["families"], "labels": len(cases),
                     "unknownImageRefusals": sum(passed(row["unknownImageIsRestricted"]) for row in cases.values()),
                     "labelsWithMeasuredSampleBefore": before, "labelsWithMeasuredSampleAfter": before + added,
                     "measuredTransitionLabels": previous["capacity"]["measuredTransitionLabels"],
                     "fullLegalPathProof": "PARTIAL", "limits": LIMITS._asdict(), "boundaryRegressions": hard_limit_rows,
                     "cases": cases, "samples": samples},
        "status": {"R1.4E": "PAUSED", "A04A-NEXT-GAME": "CLOSED", "B06": "OPEN", "GAP-011": "OPEN",
                   "FINAL-05": "OPEN", "G1": "BLOCKED"},
    }
