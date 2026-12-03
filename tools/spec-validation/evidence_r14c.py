"""Results of the durable evidence experiments for B06."""

BASELINE = "51be5c8979437d9e8671b7701cd9f9906328dbd1"
PREFIX = "test_r14c_lifecycle.LifecycleTests.test_"

CASES = {
    "oracleSeparation": "retained_interfaces_have_no_oracle_argument",
    "B03": "b03_oracle_accepts_but_restart_and_restore_have_no_physical_identity",
    "B04Separate": "b04_separate_durable_links_pass_full_cold_lifecycle",
    "B04Shared": "b04_shared_partition_verdict_survives_byte_roundtrip",
    "B05Planned": "b05_documented_planned_exchange_can_survive_cold_restore",
    "B05Unplanned": "b05_oracle_accepts_but_cold_paths_have_no_exchange_boundary",
}


def durable_evidence(observed):
    tests = {
        case: {"test": PREFIX + name, "status": observed[PREFIX + name]}
        for case, name in CASES.items()
    }
    executed = all(row["status"] == "PASS" for row in tests.values())
    findings = {
        "B03": "INSUFFICIENT_PHYSICAL_FACT_IDENTITY",
        "B04Separate": "SUFFICIENT_IN_FULL_CYCLE_FOR_TESTED_DISTINCT_POSTINGS",
        "B04Shared": "UNIQUE_AND_AMBIGUOUS_CARRY_PARTITIONS_DISTINGUISHED_AFTER_RELOAD",
        "B05Planned": "SUFFICIENT_IN_FULL_CYCLE_FOR_TESTED_RETAINED_PLAN",
        "B05Unplanned": "INSUFFICIENT_PHYSICAL_EXCHANGE_BOUNDARY",
    }
    return {
        "scope": "FINAL-05-R1.4C",
        "baselineCommit": BASELINE,
        "baselineCases": 653,
        "report": "docs/74-final-05-r14c-durable-evidence.md",
        "execution": "PASS" if executed else "NOT_EVALUATED",
        "B06": "OPEN",
        "findings": findings if executed else {},
        "tests": tests,
        "coverage": {"V2": "PARTIAL", "V3": "PARTIAL", "V4": "PARTIAL", "DBI-12": "PARTIAL", "DBI-24": "PARTIAL"},
    }
