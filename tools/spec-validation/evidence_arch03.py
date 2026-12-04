"""Deterministic inventory and test disposition for ARCH-SIMPLIFY-03."""

from collections import Counter
import json

from audit import AUDIT_ROWS, TRANSITIONS
from backup_policy import POLICY
from capacity import FAMILIES
from commands import COMMAND_ROWS, WRITE_MATRIX
from schemas import DOCS, RECORDS, schema
from structure_r11 import reachable_names
from versions import GATES

BASE = "d24057c178ef18773df720963e0d74482896e2ee"
SOURCE = "docs/77-arch-simplify-03.md"
PREFIX = "test_arch_simplify_03.ArchitectureTests.test_"
TESTS = {
    "DEC-559": ["dec559_only_none_and_no_legacy_adapter"],
    "DEC-560": ["dec560_all_twelve_event_policies_and_no_reminder_setting",
                "dec560_local_recovery_survives_but_never_enters_operational_backup",
                "dec560_failed_backup_cannot_reverse_a_committed_financial_effect"],
    "DEC-561": ["dec561_standard_and_transfer_share_the_same_fail_closed_import"],
    "DEC-562": ["dec562_rejects_reconstruction_shapes_and_new_funding_from_cash_control"],
    "DEC-563": ["dec563_emergency_requires_real_confirmation_and_keeps_finances_locked"],
    "DEC-564": ["dec564_diagnostic_is_typed_but_restore_rejects_it"],
}

# Re-evaluate the ARCH-SIMPLIFY-01 forecast against the approved scope.
DECISION_OVERRIDES = {
    "KEEP": {89, 175, 185, 279, 391, 447, 460, 504, 530, 547},
    "SUPERSEDE": {86, 171, 172, 181, 380, 452, 522, 553, 557},
    "MODIFY": {17, 83, 85, 87, 90, 91, 92, 93, 178, 186, 297, 392, 412, 450, 456, 457, 458, 466,
               471, 472, 508, 537, 542, 551},
}
TEST_REWRITES = {
    "DR03", "DR04", "DR05", "DR20", "DR22", "DR23", "DR42", "TR51", "TR52", "TR53", "TR54",
    "TR59", "TR72", "HOM04", "HOM06", "HOM10", "HOM12",
}
MODEL_RENAMES = {
    "test_capacity.CapacityTests.test_exact_password_boundaries_and_original_none_import":
        "test_capacity.CapacityTests.test_none_backup_uses_full_file_limit",
    "test_atomicity.AtomicityTests.test_restore_generation_requires_new_authority_for_existing_intent":
        "test_atomicity.AtomicityTests.test_pending_intent_blocks_generation_replacement",
    "test_continuation.ClosureTests.test_multiple_keep_include_original_and_reconstructed_without_intent":
        "test_continuation.ClosureTests.test_multiple_keep_include_originals_without_closing_intent",
    "test_r14_history.HistoryTests.test_refund_reconstructed_remainder_and_keep_original_in_one_commit":
        "test_r14_history.HistoryTests.test_refund_original_remainder_and_keep_other_in_one_commit",
    "test_structure.StructureTests.test_reconstructed_buyin_has_no_allocation_and_does_not_own_receipt":
        "test_structure.StructureTests.test_reconstructed_buyin_is_not_an_active_audit_variant",
}
MODEL_REWRITES = {
    "test_capacity.CapacityTests.test_none_backup_uses_full_file_limit",
    "test_structure.StructureTests.test_removed_setting",
    "test_r11_structure.R11StructureTests.test_money_and_provenance_fields_have_coupled_structure",
    "test_r14_history.HistoryTests.test_original_funding_has_one_terminal_receipt_and_frozen_funding_id",
    "test_r14_history.HistoryTests.test_closed_source_cannot_reappear_in_settlement_after_reselection",
    "test_r14_history.HistoryTests.test_corrected_funding_has_new_id_and_exact_manual_evidence",
    "test_r14_history.HistoryTests.test_removed_historical_terminal_action_is_detected",
    "test_r14b_guards.BlockerGuardTests.test_b04_denial_keeps_ledger_and_revisions_in_existing_image",
    "test_funding.FundingTests.test_financial_identity_uses_exact_large_integer_intermediates",
}
RECHECK = [
    {"id": "A04-POLICY", "coverage": "DEC-560 all 12 rows, stable cut, deferred result, idempotency, privacy and no interaction",
     "tests": ["DR03", "DR05", "HOM02", "HOM03"], "required": "transaction and UI fault tests"},
    {"id": "A04-FORMAT", "coverage": "NONE parser, exact sha256, invalid PASSWORD/GZIP, diagnostic not importable, staging and quota",
     "tests": ["DR09", "DR39", "TR39", "TR40", "TR41", "TR42", "TR43", "HOM04", "HOM06"], "required": "independent vectors"},
    {"id": "A04-IMPORT", "coverage": "STANDARD/TRANSFER/EMERGENCY, replacement branch, stage cut, readback, RETIRED, replay",
     "tests": ["DR18", "DR23", "DR28", "TR09", "TR10", "TR22", "TR23", "TR25", "TR26", "TR27", "TR55", "TR56", "TR59", "HOM10"],
     "required": "integration and physical two-device tests"},
    {"id": "A04-EFFECTS", "coverage": "local pending operation, immutable proofs, B03 denial, B04 cardinality, B05 exact exchanges and later loss",
     "tests": ["DR05", "DR20", "DR22", "DR42", "TR53", "TR54", "TR55", "TR60", "HOM08", "HOM12"],
     "required": "independent ledger/chip oracle and no write on refusal"},
    {"id": "A04-DEVICES", "coverage": "RPO/RTO, 5+5, memory/size and retention, iPadOS/iOS/Android",
     "tests": ["DR41", "TR43", "TR47", "TR72", "HOM03", "HOM06"], "required": "physical benchmarks"},
]


def read(path):
    return json.loads((DOCS / path).read_text(encoding="utf-8"))


def arch03_evidence(executed):
    observed = {row["test"]: row["status"] for row in executed}
    forecast = read("traceability/arch-simplify-01-impact.json")
    decisions = [row for row in read("traceability/decisions.json")["decisions"]
                 if int(row["id"].removeprefix("DEC-")) <= 564]
    index = {x["decisionId"]: x for x in read("traceability/decision-home-index.json")["decisions"]}
    prior = {row["id"]: row for row in forecast["decisions"]}
    active = {row["id"]: row for row in read("35-home-active-tests.json")["tests"]}
    historical = read("traceability/test-catalog.json")["tests"]
    decision_rows = []
    for row in decisions:
        key = row["id"]
        number = int(key.removeprefix("DEC-"))
        old = prior.get(key)
        supersedes = index[key]["supersededBy"]
        action = next((name for name, ids in DECISION_OVERRIDES.items() if number in ids),
                      old["proposed"] if old else "KEEP")
        reason = old["reason"] if old and action == old["proposed"] else None
        if key == "DEC-560":
            reason = "Ostateczna tabela zdarzeń właściciela, bez harmonogramów i bez cofania skutków finansowych."
        elif action == "SUPERSEDE":
            reason = "Wycofany aktywny mechanizm. Tekst i ślad jego stosowania pozostają w bazowym rejestrze."
        elif reason is None:
            reason = "Zachować regułę bezpieczeństwa, zastosować ostateczny zakres DEC-559–564 i opisaną politykę."
        decision_rows.append({"id": key, "status": row["status"], "supersededBy": supersedes,
                              "action": action, "reason": reason, "source": row["source"]})
    catalog = []
    for row in forecast["catalogTests"]:
        key = row["id"]
        action = "RETIRE" if key not in active and row["proposed"] == "RETIRE" else (
            "REWRITE" if key in TEST_REWRITES else "KEEP"
        )
        catalog.append({"id": key, "active": key in active, "historical": row["historic"],
                        "action": action, "source": row["source"],
                        "reason": active[key]["description"] if key in active else row["reason"]})
    by_id = {row["id"]: row for row in catalog}
    variants = [
        {"parent": row["activeId"], "id": row["legacyId"], "action": by_id[row["legacyId"]]["action"],
         "preserveLevel": row["preserveTestLevel"]}
        for row in forecast["requiredTestVariants"]
    ]
    baseline = {row["id"]: row for row in forecast["existingModelTests"]}
    model = []
    for key, row in baseline.items():
        replacement = MODEL_RENAMES.get(key, key)
        if replacement not in observed:
            action, executed_result = "RETIRE", "HISTORICAL_ONLY"
        else:
            action = "REWRITE" if row["proposed"] == "REWRITE" or key in MODEL_RENAMES or key in MODEL_REWRITES else "KEEP"
            executed_result = observed[replacement]
        model.append({"id": key, "action": action, "currentTest": replacement if executed_result != "HISTORICAL_ONLY" else None,
                      "baselineResult": row["baselineResult"], "currentResult": executed_result})
    assert len({row["id"] for row in decision_rows}) == len(decisions)
    assert {row["id"] for row in catalog if row["active"]} == active.keys()
    assert {row["id"] for row in catalog if row["historical"]} == {row["id"] for row in historical}
    return {
        "formatVersion": 1, "scope": "ARCH-SIMPLIFY-03", "baseCommit": BASE,
        "decisionSource": "Owner's ARCH-SIMPLIFY-03 task including the final DEC-560 event table",
        "report": SOURCE, "r14e": "PAUSED", "final05": "OPEN", "g1": "BLOCKED",
        "counts": {
            "tables": [19, len(RECORDS)], "commands": [56, len(COMMAND_ROWS)], "auditActions": [86, len(AUDIT_ROWS)],
            "auditTypes": [24, len({row[0] for row in AUDIT_ROWS})], "commandWriteRows": [56, len(WRITE_MATRIX)],
            "namedDefinitions": [375, len(schema()["$defs"])],
            "nestedAndEnvelopeDefinitions": [281, len(reachable_names()) - len(RECORDS)],
            "versionGates": [24, len(GATES)], "authorityTransitionKinds": [7, len(TRANSITIONS)],
            "authorityStagesPerKind": [5, len(FAMILIES["transition"])],
            "backupEnvelopes": [2, 1], "restoreModes": [2, 2], "importModes": [3, 3],
            "capacityChecklistFamiliesAndLabels": [[14, 70], [len(FAMILIES), sum(map(len, FAMILIES.values()))]],
            "conditionalAtomicPaths": "INCOMPLETE_GAP_002", "decisionRegistry": [558, len(decisions)],
            "activeCatalog": [596, len(active)], "requiredVariants": [28, sum(len(row["variants"]) for row in active.values())],
            "historicalCatalog": len(historical), "modelTests": [len(baseline), len(executed)],
        },
        "backupPolicy": {k: {"local": v[0], "external": v[1]} for k, v in POLICY.items()},
        "retentionLocalExternal": [5, 5],
        "decisionDispositions": dict(Counter(row["action"] for row in decision_rows)),
        "testDispositions": dict(Counter(row["action"] for row in catalog)),
        "modelDispositions": dict(Counter(row["action"] for row in model)),
        "decisions": decision_rows, "catalogTests": catalog, "testVariants": variants, "baselineModelTests": model,
        "newConsolidationTests": {decision: [{"id": PREFIX + case, "result": observed[PREFIX + case]} for case in cases]
                                  for decision, cases in TESTS.items()},
        "blockers": {
            "B03": {"impact": "New reconstruction without intent is forbidden by DEC-562", "test": PREFIX + TESTS["DEC-562"][0]},
            "B04": {"impact": "Unambiguous per-funding financial allocations still required", "status": "PARTIAL"},
            "B05": {"impact": "Durable prior observation exchange boundaries still required", "status": "PARTIAL"},
            "B06": {"impact": "Stable-only transport preserves terminal evidence. End-to-end acceptance pending", "status": "OPEN"},
        },
        "gaps": [
            {"id": row["id"], "status": row["status"], "impact": (
                "Reconciled active contracts still need cross-cutting verification" if row["id"] in
                {"GAP-001", "GAP-002", "GAP-003", "GAP-007", "GAP-008", "GAP-009", "GAP-011", "GAP-013"}
                else "Existing acceptance remains applicable"
            )}
            for row in read("traceability/gaps.json")["gaps"]
        ],
        "archSimplify04": RECHECK,
    }
