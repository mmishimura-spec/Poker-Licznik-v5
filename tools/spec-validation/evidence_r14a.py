"""Executed counterexamples for the three R1.4A blocker assessments."""

BASELINE = "96c64f4c24bf0547b49d8fc728346db2df75e4d2"
PREFIX = "test_r14a_blockers.BlockerTests.test_"

WITNESSES = {
    "B03": (
        "same_records_can_describe_repeat_or_distinct_physical_facts",
        "explicit_prior_intent_evidence_disambiguates",
        "DEC-542 DEC-551 DEC-553 DEC-554",
    ),
    "B04": (
        "same_durable_cash_links_leave_six_exact_carry_splits",
        "existing_exclusive_transactions_make_the_split_unique",
        "DEC-049 DEC-050 DEC-149 DEC-539 DEC-540 DEC-543",
    ),
    "B05": (
        "identical_movements_allow_valid_and_invalid_exchange_histories",
        "an_independently_identified_exchange_must_balance_on_its_own",
        "DEC-111 DEC-113 DEC-532 DEC-533 DEC-534 DEC-535 DEC-550",
    ),
}


def blocker_evidence(observed):
    blockers = {}
    for key, (ambiguity, sufficient, decisions) in WITNESSES.items():
        prefix = PREFIX + key.lower() + "_"
        tests = {role: {"test": prefix + name, "status": observed[prefix + name]} for role, name in (
            ("counterexample", ambiguity), ("sufficientEvidence", sufficient),
        )}
        executed = all(row["status"] == "PASS" for row in tests.values())
        blockers[key] = {
            "assessment": "CONDITIONAL" if executed else "NOT_EVALUATED",
            "counterexampleReproduced": tests["counterexample"]["status"] == "PASS",
            "sufficientCaseVerified": tests["sufficientEvidence"]["status"] == "PASS",
            "ownerDecisionRequiredForFailClosed": False,
            "ownerDecisionRequiredToAdmitUnresolvedCase": True,
            "decisionRefs": decisions.split(), "tests": tests,
        }
    return {
        "scope": "FINAL-05-R1.4A", "baselineCommit": BASELINE, "baselineCases": 635,
        "report": "docs/72-final-05-r14a-blockers.md", "blockers": blockers,
    }
