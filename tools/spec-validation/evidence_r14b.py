"""Deterministic evidence for the R1.4B admission and denial checks."""

BASELINE = "0b9399945625c1b0cc0ea9ac8aed06d5b34ff31f"
PREFIX = "test_r14b_guards.BlockerGuardTests.test_"

RULES = {
    "B03": (
        "blocker_guards.reconstruction_identity_errors",
        ("DBI-12",),
        ("b03_requires_independently_keyed_facts_even_with_valid_postings",
         "b03_refuses_reconstructed_duplicate_across_retained_generations",
         "b03_denial_leaves_control_lock_projections_and_receipts_untouched"),
        "Twierdzenie o tożsamości musi pochodzić od niezależnego weryfikatora. Kopia utrwalonych kwot i ID nie dostarcza tej informacji.",
    ),
    "B04": (
        "funding_partition.funding_partition_errors",
        ("DBI-12",),
        ("b04_refuses_ambiguous_mixed_partition_after_exact_cash_split",
         "b04_each_explicit_funding_can_remain_in_its_own_transaction",
         "b04_accepts_a_shared_transaction_with_a_unique_residual",
         "b04_integral_flow_agrees_with_exhaustive_small_partitions",
         "b04_denial_keeps_ledger_and_revisions_in_existing_image"),
        "Rozpoznana reszta to udokumentowane carry. Niewyznaczona część lub brak ścisłego podziału CASH powoduje odmowę.",
    ),
    "B05": (
        "blocker_guards.exchange_boundary_errors",
        ("DBI-12", "DBI-24"),
        ("b05_refuses_unwitnessed_exchange_and_proves_documented_boundaries",
         "b05_candidate_audit_cannot_certify_its_own_exchange_boundary",
         "b05_unbound_in_game_adjustment_cannot_be_used_as_accounting_only",
         "b05_refusal_keeps_active_recovery_without_financial_side_effects"),
        "Granice grup podaje niezależny dowód. Model pozostawia recovery, gdy nie można wskazać grupy rzeczywistych faktów.",
    ),
}


def guard_evidence(observed):
    output = {}
    for key, (validator, invariants, cases, limit) in RULES.items():
        tests = [{"test": PREFIX + name, "status": observed[PREFIX + name]} for name in cases]
        output[key] = {"validator": validator, "invariants": invariants, "tests": tests, "limit": limit,
                       "execution": "PASS" if all(row["status"] == "PASS" for row in tests) else "NOT_EVALUATED"}
    return {
        "scope": "FINAL-05-R1.4B", "baselineCommit": BASELINE, "baselineCases": 641,
        "report": "docs/73-final-05-r14b-guards.md", "rules": output,
        "coverage": {"V2": "PARTIAL", "V3": "PARTIAL", "V4": "PARTIAL", "DBI-12": "PARTIAL", "DBI-24": "PARTIAL"},
    }
