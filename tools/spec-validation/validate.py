"""Run FINAL-05 evidence, regenerate schemas, and fail closed at the acceptance gate."""

import argparse
import json
from pathlib import Path
import sys
import unittest

sys.dont_write_bytecode = True

import contracts
from evidence import evidence
from evidence_arch03 import arch03_evidence
from evidence_arch04a import ARTIFACT as ARCH04A_ARTIFACT, PREFIX as ARCH04A_PREFIX, arch04a_evidence
from evidence_arch04b import ARTIFACT as ARCH04B_ARTIFACT, PREFIX as ARCH04B_PREFIX, arch04b_evidence
from evidence_arch04c1 import ARTIFACT as ARCH04C1_ARTIFACT, PREFIX as ARCH04C1_PREFIX, arch04c1_evidence
from evidence_arch04c2 import ARTIFACT as ARCH04C2_ARTIFACT, PREFIX as ARCH04C2_PREFIX, arch04c2_evidence
from evidence_r12 import r12_evidence
from schemas import ROOT, schema
from structure_r11 import structural_evidence


class Capture(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.executed = {}
        self.measurements = {}

    def addSuccess(self, test):
        super().addSuccess(test)
        self.executed[test.id()] = "PASS"
        if hasattr(test, "import_measurements"):
            self.measurements[test.id()] = test.import_measurements

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.executed[test.id()] = "FAIL"

    def addError(self, test, err):
        super().addError(test, err)
        self.executed[test.id()] = "FAIL"

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.executed[test.id()] = "NOT_EVALUATED"

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err is not None:
            self.executed[test.id()] = "FAIL"


def schema_json(document):
    def inline(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True)

    definitions = ",\n".join(f"    {inline(name)}: {inline(node)}" for name, node in sorted(document["$defs"].items()))
    metadata = ",\n".join(f"  {inline(name)}: {inline(value)}" for name, value in document.items() if name != "$defs")
    return "{\n" + metadata + ',\n  "$defs": {\n' + definitions + "\n  }\n}\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--verify-artifacts", action="store_true", help="Verify repeatability; return 0 if all component tests pass")
    mode.add_argument("--write-artifacts", action="store_true", help="Recreate checked-in evidence; enforce acceptance gate")
    parser.add_argument("--output", type=Path, help="Also write the newly generated machine-readable report here")
    args = parser.parse_args()
    suite = unittest.defaultTestLoader.discover(str(ROOT / "tests/spec"))
    runner = unittest.TextTestRunner(resultclass=Capture, verbosity=1)
    result = runner.run(suite)
    rows = [{"test": name, "status": status} for name, status in sorted(result.executed.items())]
    if len(rows) != result.testsRun:
        raise RuntimeError("The test result count does not match the test runner")
    pre_04c2 = [row for row in rows if not row["test"].startswith(ARCH04C2_PREFIX)]
    pre_04c1 = [row for row in pre_04c2 if not row["test"].startswith(ARCH04C1_PREFIX)]
    pre_04b = [row for row in pre_04c1 if not row["test"].startswith(ARCH04B_PREFIX)]
    policy_report = arch04a_evidence(pre_04b)
    storage_report = arch04b_evidence(pre_04c1)
    import_report = arch04c1_evidence(pre_04c2, result.measurements, storage_report)
    standard_report = arch04c2_evidence(rows, result.measurements, import_report)
    report = evidence(rows)
    report["archSimplify04a"] = {
        "sourceCommit": policy_report["baseCommit"], "artifact": ARCH04A_ARTIFACT,
        "eventsPassedInModel": policy_report["eventsPassedInModel"],
        "faultStagesPassedInModel": policy_report["faultStagesPassedInModel"],
        "blockers": policy_report["blockers"],
    }
    report["archSimplify04b"] = {
        "sourceCommit": storage_report["baseCommit"], "artifact": ARCH04B_ARTIFACT,
        "dec565": storage_report["scopeResults"]["A04A-NEXT-GAME"],
        "scopeResults": storage_report["scopeResults"], "blockers": storage_report["blockers"],
    }
    report["archSimplify04a"]["blockers"] = [
        {"id": blocker["id"], "status": report["archSimplify04b"]["dec565"]["status"], "decision": "DEC-565",
         "historicalStatus": blocker["status"], "supersedingEvidence": ARCH04B_ARTIFACT}
        for blocker in policy_report["blockers"]
    ]
    report["archSimplify04c1"] = {
        "sourceCommit": import_report["baseCommit"], "artifact": ARCH04C1_ARTIFACT,
        "measuredTransitionLabels": import_report["capacity"]["measuredTransitionLabels"],
        "completeExampleLabels": import_report["capacity"]["labelsWithMeasuredSampleAfter"],
        "blockers": import_report["blockers"],
    }
    report["archSimplify04c2"] = {
        "sourceCommit": standard_report["baseCommit"], "artifact": ARCH04C2_ARTIFACT,
        "completeExampleLabels": standard_report["capacity"]["labelsWithMeasuredSampleAfter"],
        "safeRefusalLabels": standard_report["capacity"]["unknownImageRefusals"],
        "blockers": standard_report["blockers"],
    }
    report_json = json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    structural_report = structural_evidence(rows)
    invariant_report = r12_evidence(rows)
    invariant_report["backupPolicyValidation"] = report["archSimplify04a"]
    invariant_report["backupStorageValidation"] = report["archSimplify04b"]
    invariant_report["commonImportValidation"] = report["archSimplify04c1"]
    invariant_report["standardRestoreValidation"] = report["archSimplify04c2"]
    artifacts = {
        ROOT / ARCH04C2_ARTIFACT: json.dumps(standard_report, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        ROOT / ARCH04C1_ARTIFACT: json.dumps(import_report, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        ROOT / ARCH04B_ARTIFACT: json.dumps(storage_report, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        ROOT / ARCH04A_ARTIFACT: json.dumps(policy_report, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        ROOT / "docs/traceability/arch-simplify-03-results.json": json.dumps(
            arch03_evidence([row for row in pre_04b if not row["test"].startswith(ARCH04A_PREFIX)]),
            ensure_ascii=False, indent=2, sort_keys=True
        ) + "\n",
        ROOT / "docs/traceability/final-05-r1-invariant-coverage.json": json.dumps(
            invariant_report, ensure_ascii=False, indent=2, sort_keys=True
        ) + "\n",
        ROOT / "docs/traceability/final-05-r1-results.json": json.dumps(
            structural_report, ensure_ascii=False, indent=2, sort_keys=True
        ) + "\n",
        ROOT / "docs/traceability/final-05-results.json": report_json,
        ROOT / "spec/schemas/final-05.schema.json": schema_json(schema()),
    }
    if args.output:
        args.output.write_text(report_json, encoding="utf-8")
    if args.write_artifacts:
        for path, content in artifacts.items():
            path.write_text(content, encoding="utf-8")
    if args.verify_artifacts:
        mismatches = [str(path.relative_to(ROOT)) for path, content in artifacts.items()
                      if not path.is_file() or path.read_text(encoding="utf-8") != content]
        if mismatches:
            print("Wyniki różnią się od repozytorium:", ", ".join(mismatches), file=sys.stderr)
            return 1
    print(f"FINAL-05 {report['final05']}; G1 {report['g1']}; {report['testSummary']}", file=sys.stderr)
    if (not result.wasSuccessful() or result.skipped or not policy_report["regression"]["allBaselineIdsPreserved"]
        or not storage_report["regression"]["allBaselineIdsPreserved"]
        or not storage_report["regression"]["allNewTestsMapped"]
        or not import_report["regression"]["allBaselineIdsPreserved"]
        or not import_report["regression"]["allNewTestsMapped"]
        or import_report["capacity"]["measuredTransitionLabels"] != 5
        or not standard_report["regression"]["allBaselineIdsPreserved"]
        or not standard_report["regression"]["allNewTestsMapped"]
        or any(row["modelResult"] != "PASS" for row in standard_report["standardPaths"].values())):
        return 1
    if args.verify_artifacts:
        return 0
    return 0 if report["final05"] == "CLOSED" else 2


if __name__ == "__main__":
    sys.exit(main())
