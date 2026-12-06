"""Verify the active model regression and the frozen FINAL-05 evidence."""

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True

ROOT = Path(__file__).resolve().parents[2]
MATRIX = ROOT / "docs/traceability/arch-simplify-05c-results.json"
ARCHIVE = ROOT / "docs/traceability/final-05-results.json"


class Capture(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.executed = {}

    def addSuccess(self, test):
        super().addSuccess(test)
        self.executed[test.id()] = "PASS"

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.executed[test.id()] = "FAIL"

    def addError(self, test, err):
        super().addError(test, err)
        self.executed[test.id()] = "FAIL"

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.executed[test.id()] = "SKIP"

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self.executed[test.id()] = "FAIL"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_catalog(matrix):
    for name, digest in matrix["history"].items():
        if hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Historical bytes changed: {name}")
    catalog = read(ROOT / matrix["activeCatalog"])
    ids = {row["id"] for row in catalog["acceptanceScenarios"]}
    if ids != {f"S{n:02}" for n in range(1, 31)} or catalog["acceptanceScenarioCount"] != len(ids):
        raise ValueError("Invalid acceptance scenario catalog")
    previous = read(ROOT / "docs/traceability/arch-simplify-05b-results.json")
    if catalog["acceptanceScenarios"] != previous["scenarios"]:
        raise ValueError("The approved scenario catalog changed")
    restore_refinement = catalog["dec590Acceptance"]
    if (restore_refinement["decision"] != "DEC-590"
        or set(restore_refinement["scenarios"]) != {"S17", "S22", "S23", "S24", "S25", "S28"}
        or not all(restore_refinement["scenarios"].values())):
        raise ValueError("Incomplete DEC-590 scenario refinement")
    solver_refinement = catalog["dec591To593Acceptance"]
    retired_solver_tests = solver_refinement["historicalOnly"]
    historical_test_ids = {row["id"] for row in catalog["tests"] if row["status"] == "HISTORICAL"}
    if (solver_refinement["decisions"] != ["DEC-591", "DEC-592", "DEC-593"]
        or set(solver_refinement["levels"]) != {"A", "B", "C"}
        or set(retired_solver_tests) != {"SV65", "SV66", "SV67"}
        or not set(retired_solver_tests) <= historical_test_ids):
        raise ValueError("Incomplete DEC-591–593 catalog refinement")
    if len(catalog["v4Regressions"]) != 17 or len({row["id"] for row in catalog["v4Regressions"]}) != 17:
        raise ValueError("Missing or repeated v4 regression")
    if not all(row["scenario"] in ids for row in catalog["v4Regressions"]):
        raise ValueError("Unknown v4 acceptance scenario")
    final_review = read(ROOT / "docs/traceability/g1-final-results.json")
    registry = read(ROOT / "docs/traceability/decisions.json")["decisions"]
    active_ids = {row["id"] for row in registry}
    final_ids = set(final_review["newDecisionIds"])
    historical_ids = {row["id"] for row in matrix["decisions"]}
    # These implementation decisions postdate the frozen G1 assessment and catalog.
    implementation_ids = {"DEC-575", "DEC-576", "DEC-577", "DEC-578", "DEC-579", "DEC-580", "DEC-581", "DEC-582", "DEC-583", "DEC-584", "DEC-585", "DEC-586", "DEC-587", "DEC-588", "DEC-589", "DEC-590", "DEC-591", "DEC-592", "DEC-593", "DEC-594", "DEC-595"}
    approved_additions = final_ids | implementation_ids
    if (len(registry) != len(active_ids) or historical_ids & approved_additions or final_ids & implementation_ids
        or active_ids != historical_ids | approved_additions
        or {row["id"] for row in registry if row["id"] in approved_additions and row["status"] == "APPROVED"}
            != approved_additions):
        raise ValueError("Decision assessment is incomplete")
    home_index = read(ROOT / "docs/traceability/decision-home-index.json")
    index_statuses = {row["decisionId"]: row["status"] for row in home_index["decisions"]}
    if (len(active_ids) != len(home_index["decisions"]) or home_index["count"] != len(active_ids)
        or index_statuses != {row["id"]: row["status"] for row in registry}):
        raise ValueError("Decision index differs from the registry")
    refinements = catalog["activeAcceptanceRefinements"]["scenarios"]
    if (set(refinements) != set(final_review["catalog"]["affectedScenarioIds"])
        or not set(refinements) <= ids
        or {decision for row in refinements.values() for decision in row["decisionRefs"]} != final_ids
        or any(not row["expected"] or row["productionAcceptance"] != "NOT_EXECUTED" for row in refinements.values())):
        raise ValueError("Invalid acceptance refinements")
    gaps = read(ROOT / "docs/traceability/gaps.json")["gaps"]
    gap_statuses = {row["id"]: row["status"] for row in gaps}
    if (gap_statuses != {row["id"]: row["assessment"] for row in matrix["gaps"]}
        or gap_statuses != {row["id"]: row["status"] for row in final_review["gaps"]}):
        raise ValueError("Gap assessment differs from the registry")


def check_dec578_inventory():
    impact = read(ROOT / "docs/traceability/dec-578-impact.json")
    trace = ROOT / "docs/traceability"
    catalog = read(ROOT / "docs/35-home-active-tests.json")
    archived = read(ARCHIVE)
    expected = {
        "decisions": {row["id"] for row in read(trace / "decisions.json")["decisions"]},
        "requirements": {row["requirementId"] for row in read(trace / "requirements.json")["requirements"]},
        "tests": {row["id"] for row in read(trace / "test-catalog.json")["tests"]},
        "definitions": set(read(ROOT / "spec/schemas/final-05.schema.json")["$defs"]),
        "fixtures": {row["id"] for row in read(trace / "fixture-catalog.json")["fixtures"]},
        "historicalExecutions": {row["test"] for row in archived["testExecution"]},
        "scenarios": {row["id"] for row in catalog["acceptanceScenarios"]},
        "v4Regressions": {row["id"] for row in catalog["v4Regressions"]},
    }
    dispositions = {"KEEP", "RESTRICT", "SUPERSEDED", "HISTORICAL", "BLOCKED"}
    for kind, ids in expected.items():
        rows = impact[kind]
        if len(rows) != len(ids) or {row["id"] for row in rows} != ids or any(
            row["impact"] not in dispositions or not row["evidence"] or not row["reason"] for row in rows
        ):
            raise ValueError(f"DEC-578 inventory is incomplete: {kind}")
    if {row["id"]: row["recordedResult"] for row in impact["historicalExecutions"]} != {
        row["test"]: row["status"] for row in archived["testExecution"]
    }:
        raise ValueError("DEC-578 inventory changed historical execution results")
    current_counts = {"tables": 19, "commands": 55, "auditActions": 85}
    target_counts = {"tables": 19, "commands": 56, "auditActions": 86}
    if impact["inventoryCounts"] != {"current": current_counts, "target": target_counts}:
        raise ValueError("Current and target inventory counts must remain separate")
    for kind in ("records", "commands", "auditActions"):
        baseline = archived[kind]
        actual = [{key: value for key, value in row.items() if key not in {"impact", "norm"}}
                  for row in impact["publicInventory"][kind]]
        if actual != baseline:
            raise ValueError(f"Current public inventory differs from history: {kind}")
    if impact["targetInventoryDelta"] != {
        "tables": [], "commands": ["CHIP_REDEMPTION"], "auditActions": ["CHIP_REDEMPTION_COMMITTED"]
    }:
        raise ValueError("Unexpected DEC-580 target inventory delta")
    criteria = {f"{prefix}{number:02}" for prefix, total in (("U", 5), ("P", 8), ("R", 6))
                for number in range(1, total + 1)}
    split = {"R06A": ("DEV-04", "EXECUTED"), "R06B": ("DEV-05", "OPEN")}
    if impact["approvedDecisions"] != ["DEC-578", "DEC-579", "DEC-580", "DEC-581", "DEC-582", "DEC-583"] or set(impact["closureRules"]) != criteria | split.keys():
        raise ValueError("Missing DEC-578–583 closure criteria")
    for key, rule in impact["closureRules"].items():
        scope, execution = split.get(key, (None, "PLANNED"))
        if (not rule["scenarioRefs"] or not set(rule["scenarioRefs"]) <= expected["scenarios"]
            or (rule.get("scope"), rule["execution"]) != (scope, execution)):
            raise ValueError("Invalid shared coverage or an unsupported execution claim")
    projection = impact["r1FinalProjection"]
    if (projection["closedBlocker"] != "EXIT_WITHOUT_CHIPS" or projection["r1Unresolved"] != 0
        or projection["targetInventoryDeltaUnchanged"] is not True
        or projection["auditAction"] not in impact["targetInventoryDelta"]["auditActions"]
        or projection["receiptPhase"] != "NON_PHYSICAL"
        or any(blocker["id"] == "EXIT_WITHOUT_CHIPS" for blocker in impact["blockers"])):
        raise ValueError("Inconsistent DEC-582 closure projection")
    overlay = catalog["dec578Acceptance"]
    if overlay["decision"] != "DEC-578" or set(overlay["scenarios"]) != {"S08", "S14", "S21", "S24", "S25"}:
        raise ValueError("DEC-578 acceptance overlay is incomplete")


def regression():
    import contracts  # Populate the existing contract registry before discovery.

    from backup_policy import EXTERNAL_LIMIT, LOCAL_OPERATING_LIMIT, LOCAL_SETTLEMENT_LIMIT, POLICY, local_settlement_policy
    from schemas import schema

    previous = read(ROOT / "docs/traceability/arch-simplify-05b-results.json")["backup"]
    if [LOCAL_OPERATING_LIMIT, LOCAL_SETTLEMENT_LIMIT, EXTERNAL_LIMIT] != [
        previous["retention"][key] for key in ("localOperating", "localSettlement", "external")
    ] or any(
        (row["localOperating"], row["external"]) != POLICY[row["event"]]
        or row["localSettlement"] != local_settlement_policy(row["event"]) for row in previous["events"]
    ):
        raise ValueError("Model backup policy differs from DEC-572")
    if schema() != read(ROOT / "spec/schemas/final-05.schema.json"):
        raise ValueError("The formal schema differs from the checked-in graph")
    suite = unittest.defaultTestLoader.discover(str(ROOT / "tests/spec"))
    runner = unittest.TextTestRunner(resultclass=Capture, verbosity=1)
    result = runner.run(suite)
    expected = {row["test"] for row in read(ARCHIVE)["testExecution"]}
    actual = set(result.executed)
    counts = Counter(result.executed.values())
    observed = {
        "command": "python tools/spec-validation/validate.py --verify-artifacts",
        "summary": {status: counts[status] for status in ("PASS", "FAIL", "SKIP")},
        "baselineCaseCount": len(expected), "matchedCaseCount": len(actual & expected),
        "missingIds": sorted(expected - actual), "newIds": sorted(actual - expected),
        "caseIdsSHA256": hashlib.sha256("\n".join(sorted(actual)).encode()).hexdigest(),
        "failuresOrSkips": {key: status for key, status in sorted(result.executed.items()) if status != "PASS"},
    }
    return result.wasSuccessful() and not result.skipped and expected == actual and len(actual) == result.testsRun, observed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check-catalog", action="store_true", help="Check references and archive integrity without running models")
    mode.add_argument("--verify-artifacts", action="store_true", help="Run the active model regression and compare its evidence")
    mode.add_argument("--write-artifacts", action="store_true", help="Record a successful active regression in the 05C matrix")
    parser.add_argument("--output", type=Path, help="Write the active execution summary separately")
    args = parser.parse_args()
    matrix = read(MATRIX)
    check_catalog(matrix)
    check_dec578_inventory()
    if args.check_catalog:
        print("Catalog and historical evidence verified")
        return 0
    passed, observed = regression()
    print(f"FINAL-05 {matrix['status']['FINAL-05']}, G1 {matrix['status']['G1']}, {observed['summary']}", file=sys.stderr)
    if args.output:
        args.output.write_text(json.dumps(observed, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    if not passed:
        return 1
    if args.write_artifacts:
        matrix["regression"] = observed
        MATRIX.write_text(json.dumps(matrix, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    if args.verify_artifacts and matrix["regression"] != observed:
        print("The 05C regression differs from the recorded summary", file=sys.stderr)
        return 1
    return 0 if args.verify_artifacts else 2


if __name__ == "__main__":
    sys.exit(main())
