"""Generate deterministic check results and distinguish evidence from coverage."""

from collections import Counter
import json

from audit import AUDIT_ROWS
from capacity import COUNT_LIMIT, DEPTH_LIMIT, FAMILIES, FILE_LIMIT, NONE_OVERHEAD, PASSWORD_NONE_MAX, PASSWORD_OVERHEAD, RECORD_LIMIT, password_size
from commands import COMMAND_ROWS, WRITE_MATRIX
from closure_paths import CLOSURE_PATHS
from evidence_r14d import CASES as R14D_CASES, PREFIX as R14D_PREFIX, r14d_evidence
from versions import GATES
from domain import INDEXES
from schemas import DOCS, RECORDS

BASE = "90842ae763d052ce08a8460b63e2f5b37ac60f9a"
PREVIOUS_EVIDENCE = "63f39261fb8c6053fec840ea30d6569da2b0e716"
GAP_FINDINGS = (
    "R1.4D formalizuje trwałe powiązania i odtwarza zapisane grupy B05. Polityka wiarygodności B03 nadal wymaga decyzji właściciela. B06 i pełne pokrycie pozostają OPEN.",
    "Testy DEC-554 obejmują awarie transakcji modelowych. Pozostałe warunkowe ścieżki wymagają pełnych read set i wykonania.",
    "Sprawdzono checksum dokładnego payloadu i testową obudowę AES-GCM. Pozostałe zachowane domeny hashy i wektory nie zostały ocenione.",
    "Generator PCG32 i jego wektory pozostają do oceny.",
    "Fixtures użyte przez walidator obejmują wybrane scenariusze. Pełny katalog fixtures nie ma wykonanych testów.",
    "GOLDEN pozostaje bez zmian. Nie wykonano niezależnego audytu wszystkich oczekiwań i regresji.",
    "Opublikowano dowody dla wybranych reguł i indywidualne wpisy 558 decyzji. Nie potwierdzono semantycznego mapowania wszystkich.",
    "Potwierdzono 596 ID, 28 wariantów i 621 historycznych ID. Dowody modelowe nie obejmują całego katalogu.",
    "Zaktualizowano zależne kontrakty po DEC-554/555. Pełny niezależny audyt dokumentów pozostaje otwarty.",
    "Pakiety i istniejące kryteria gotowości pozostają otwarte. Nie ukończono pełnego planu zadań wdrożeniowych.",
    "Zmierzono format i granice oraz przetestowano preflight przekazanych obrazów. Zmierzono pełne 19-tabelowe kształty DEC-554. Brak kompletnego generatora wszystkich legalnych obrazów terminalnych.",
    "Brak wyboru i walidacji hostingu TEST/PROD.",
    "Mapowanie źródeł i zgodność identyfikatorów nie ustalają równoważności semantycznej testów i wymagań.",
    "Nie dostarczono pełnych danych i niezależnych oczekiwań dla 17 regresji v4.",
)

# These are scoped claims, each linked to an actually executed assertion.
RULE_EVIDENCE = {
    **{
        decision: ("PARTIAL", finding, R14D_PREFIX + R14D_CASES[decision][offset])
        for decision, (finding, offset) in {
            "DEC-556": ("Zweryfikowano odmowę po usunięciu dowodu z przeliczonej kopii.", 0),
            "DEC-557": ("Utrwalone powiązanie o poprawnym kształcie i z istniejącą referencją nie rozstrzyga wiarygodności.", 1),
            "DEC-558": ("Dwie wcześniej zapisane granice i ich przypisania przeszły pełny standardowy cykl po restarcie.", 1),
        }.items()
    },
    "DEC-143": ("PARTIAL", "Wykryto ponowne użycie sessionId w zachowanej historii; faktyczne przydzielanie numeru wymaga pełnej symulacji.",
                "test_retained.RetainedTests.test_restored_branch_session_identity_never_reused"),
    "DEC-550": ("PARTIAL", "Sprawdzono zamknięte krawędzie, odwrócenie i ujemny zapas; rzeczywiste preconditions każdej operacji nadal wymagają dowodów.",
                "test_retained.RetainedTests.test_dec550_exact_movement_edges_and_reversal"),
    "DEC-554": ("PARTIAL", "Źródło i kopia audytowa zostały rozdzielone; rollback nie pozostawia części zamknięć, stanów lub dowodów.",
                "test_continuation.ClosureAtomicityTests.test_record_only_closure_rollback_includes_roster_and_audit"),
    "DEC-555": ("PARTIAL", "Aktualna migawka przechodzi V6 modelu bez fikcyjnej migracji; niewspierany numer blokuje odczyt.",
                "test_continuation.VersionTests.test_clean_baseline_backup_requires_no_fictional_migration"),
    "DEC-111": ("PASS", "Rozliczenie blokuje zamiana kolorów nawet przy identycznej wartości puli.",
                "test_domain.DomainTests.test_settlement_different_colors_equal_total_and_unknown_zero_are_rejected"),
    "DEC-450": ("PARTIAL", "Migawka obejmuje dokładnie 19 tabel, a wersję, ROOT i środowisko sprawdza model importu.",
                "test_domain.DomainTests.test_snapshot_identity_no_local_fields_no_cross_environment_and_unknown_schema"),
    "DEC-451": ("PASS", "Checksum zlicza dokładne bajty UTF-8 treści, w tym whitespace i escape; whitespace koperty nie zmienia sumy.",
                "test_capacity.CapacityTests.test_actual_payload_checksum_and_outer_prefix_whitespace"),
    "DEC-452": ("PARTIAL", "Dwie ścisłe obudowy; faktyczne AES-256-GCM potwierdza tag, rozmiar i odrzucenie zmiany szyfrogramu.",
                "test_capacity.CapacityTests.test_actual_aes_gcm_tag_envelope_size_and_authentication"),
    "DEC-454": ("PASS", "Obudowy mają zamkniętą listę pól i algorytmów; nie przyjmują GZIP ani dodatkowych parametrów.",
                "test_structure.StructureTests.test_backup_schema_rejects_versions_algorithms_and_crossed_envelope"),
    "DEC-455": ("PARTIAL", "Podział B/R/T i utrwalenie księgi/audytu/receipt są sprawdzane na rzeczywistych transakcjach SQLite modelu.",
                "test_atomicity.AtomicityTests.test_revision_delta_for_b_r_t_and_abort"),
    "DEC-474": ("PASS", "Zachowano dokładnie 24 typy w 86 nazwach akcji i testy zgodności dyskryminatorów.",
                "test_structure.StructureTests.test_graph_and_source_inventories"),
    "DEC-475": ("PARTIAL", "Dla każdej akcji działa ścisłe wejście i odrzucenie nadmiarowego pola. Pełne warunki domenowe pozostają otwarte.",
                "test_structure.StructureTests.test_audit_BUY_IN_COMMITTED"),
    "DEC-518": ("PARTIAL", "19 tabel obejmuje osobny rekord uczestnika i unikalne indeksy. Nie zbadano całego cyklu uczestnictwa.",
                "test_structure.StructureTests.test_record_gameParticipants"),
    "DEC-523": ("PASS", "Ścisła unia SETTING_CHANGE odrzuca application.preferences i wartość niezgodną z kluczem.",
                "test_structure.StructureTests.test_removed_setting"),
    "DEC-525": ("PARTIAL", "W fizycznym modelu ledger, ruch, audyt i potwierdzenie pojawiają się razem lub wszystkie ulegają rollback.",
                "test_atomicity.AtomicityTests.test_after_confirmation_faults_aborts_all_ledger_chip_audit_receipt_rows"),
    "DEC-528": ("PARTIAL", "Utrata odpowiedzi po PREPARED zwraca historyczny etap bez nowego zamiaru i bez wykonania ruchu.",
                "test_atomicity.AtomicityTests.test_after_prepare_reply_loss_replays_without_new_effect"),
    "DEC-530": ("PARTIAL", "Przyjmowanie zobowiązania sprawdza podany zapas i odmowę na przekroczonym rekordzie; potrzebne wszystkie rzeczywiste obrazy.",
                "test_capacity.CapacityTests.test_preflight_refuses_new_commit_without_capacity_and_does_not_sum_worlds"),
    "DEC-534": ("PARTIAL", "Zamiana kolorów blokuje rozliczenie. Model historycznego commita rozliczenia obejmuje zatwierdzoną wymianę; pełne dowody pozostałych korekt i recovery pozostają otwarte.",
                "test_r12_integrity.IntegrityTests.test_settlement_checks_journals_at_cut_with_real_recovery"),
    "DEC-536": ("PARTIAL", "FINAL odsyła do wcześniejszego MAIN_COMMITTED, zachowuje tożsamość i pochodzenie.",
                "test_protocols.ProtocolTests.test_transition_final_points_at_real_earlier_main_receipt"),
    "DEC-544": ("PARTIAL", "Suma CASH nie maskuje niezgodnych wartości indywidualnych w podsumowaniu modelowym i niekompletnego pokrycia.",
                "test_protocols.ProtocolTests.test_full_migration_comparison_detects_mismatched_individual_values"),
    "DEC-547": ("PARTIAL", "Preflight odrzuca brak dowolnego wymaganego obrazu i nieaktualne T. Zbiór rzeczywistych projekcji pozostaje do udowodnienia.",
                "test_capacity.CapacityTests.test_preflight_fails_closed_for_each_missing_and_unknown_image_family"),
    "DEC-551": ("PARTIAL", "RESOLVED wymaga nowej kompletnej obserwacji i różnicy zero, CR10 blokuje finalizację.",
                "test_domain.DomainTests.test_cash_final_requires_a_real_new_observation_of_zero_difference"),
    "DEC-552": ("PARTIAL", "Terminalne niepowodzenie wymaga pełnego dowodu źródłowego schematu oraz typowanego PROCESS_FAILED.",
                "test_protocols.ProtocolTests.test_migration_terminal_failure_requires_actual_abort_and_own_receipt"),
    "DEC-553": ("PARTIAL", "Odrębne dowody brutto, pozycje CASH, kolory oraz kontekst identyfikują legalne częściowe dokupienie bez fikcyjnego intentu.",
                "test_funding.FundingTests.test_partial_rebuy_reconstruction_uses_both_in_and_out_entries"),
}


def read(name):
    return json.loads((DOCS / name).read_text(encoding="utf-8"))


def evidence(execution):
    by_name = {row["test"]: row["status"] for row in execution}
    active = read("35-home-active-tests.json")["tests"]
    historical = read("traceability/test-catalog.json")["tests"]
    old_review = {row["id"]: row for row in read("traceability/final-05a-decision-review.json")["rows"]}
    registry = read("traceability/decisions.json")["decisions"]
    index = {row["decisionId"]: row for row in read("traceability/decision-home-index.json")["decisions"]}
    gaps = read("traceability/gaps.json")["gaps"]
    original = read("traceability/p1-final-review.json")
    audit_mapping = {row["action"]: row for row in original["auditActions"]}
    record_mapping = {row["table"]: row for row in original["tables"]}
    variant_count = sum(len(row["variants"]) for row in active)
    if {len(active), variant_count, len(historical), len(registry), len(gaps)} != {596, 28, 621, 558, 14}:
        raise ValueError("Unexpected catalog counts")
    for rows in (active, historical, registry, gaps):
        if len({row["id"] for row in rows}) != len(rows):
            raise ValueError("Duplicate catalog ID")
    registry_ids = {row["id"] for row in registry}
    if set(index) != registry_ids or registry_ids - set(old_review) != {f"DEC-{value}" for value in range(554, 559)}:
        raise ValueError("Decision registry and review inventories are out of sync")

    decisions = []
    for decision in registry:
        key = decision["id"]
        prior = old_review.get(key, {"supersededBy": index[key]["supersededBy"], "module": index[key]["candidateModule"]})
        reviewed = RULE_EVIDENCE.get(key)
        result = "NOT_EVALUATED"
        proof = []
        if reviewed:
            level, rule, test = reviewed
            observed = by_name.get(test, "NOT_EVALUATED")
            result = level if observed == "PASS" else observed
            proof.append({"rule": rule, "test": test, "executedResult": observed})
        decisions.append({
            "decisionId": key,
            "registryStatus": decision["status"],
            "supersededBy": prior["supersededBy"],
            "module": prior["module"],
            "source": decision["source"],
            "rule": decision["text"],
            "result": result,
            "proof": proof,
        })

    def record_result(group, name, test_prefix, **fields):
        test = f"test_structure.StructureTests.test_{test_prefix}_{name}"
        return {"id": name, "group": group, "structuralResult": by_name.get(test, "NOT_EVALUATED"),
                "structuralEvidence": test, "semanticAcceptance": "NOT_EVALUATED", **fields}

    test_counts = Counter(row["status"] for row in execution)
    decision_counts = Counter(row["result"] for row in decisions)
    return {
        "baseCommit": BASE,
        "previousEvidenceCommit": PREVIOUS_EVIDENCE,
        "continuation": {
            "B01": {"decision": "DEC-554", "contractResolution": "CLOSED", "fullAcceptance": "NOT_EVALUATED",
                    "sources": ["docs/38-p1-audit-variants.md", "docs/58-p1-final-approved-contracts.md",
                                "docs/62-final-03-atomic-write-and-recovery-contracts.md"]},
            "B02": {"decision": "DEC-555", "contractResolution": "CLOSED", "fullAcceptance": "NOT_EVALUATED",
                    "ownerConfirmationCommit": BASE, "source": "docs/61-final-02-root-history-and-backup-contracts.md"},
        },
        "versionGates": {key: {"field": gate.field, "policy": gate.policy} for key, gate in GATES.items()},
        "durableContracts": r14d_evidence(by_name),
        "final05": "OPEN",
        "g1": "BLOCKED",
        "acceptance": "NOT_EVALUATED",
        "testSummary": {status: test_counts[status] for status in ("PASS", "FAIL", "NOT_EVALUATED")},
        "testExecution": execution,
        "records": [record_result("record", name, "record", primaryKey=INDEXES[name][0],
                                  uniqueIndexes=INDEXES[name][1], sourceAssessment=record_mapping[name]["review"])
                    for name in sorted(RECORDS)],
        "commands": [record_result("command", cmd, "command", writeBaseline=WRITE_MATRIX[cmd],
                                   formalClosurePaths=CLOSURE_PATHS.get(cmd),
                                   structuralCoverage="EMPTY_REGISTERED_ADAPTER_CATALOG" if cmd == "MIGRATION" else "REQUEST_SHAPE")
                     for cmd, *_ in COMMAND_ROWS],
        "auditActions": [record_result("audit", action, "audit", eventType=kind, condition=condition,
                                       baselineCandidateOwners=audit_mapping[action]["owners"])
                         for kind, action, _, condition in AUDIT_ROWS],
        "decisionSummary": {status: decision_counts[status] for status in ("PASS", "PARTIAL", "FAIL", "NOT_EVALUATED")},
        "decisions": decisions,
        "testCatalog": {
            "active": [{"id": row["id"], "status": "NOT_EVALUATED",
                        "variants": [{"id": v["legacyId"], "status": "NOT_EVALUATED"} for v in row["variants"]]} for row in active],
            "historicalIds": [row["id"] for row in historical],
        },
        "gaps": [{"id": gap["id"], "status": gap["status"], "assessment": finding}
                 for gap, finding in zip(gaps, GAP_FINDINGS, strict=True)],
        "capacity": {
            "recordBytes": RECORD_LIMIT, "fileAndPayloadBytes": FILE_LIMIT, "maxCount": COUNT_LIMIT, "maxDepth": DEPTH_LIMIT,
            "noneOverhead": NONE_OVERHEAD, "passwordOverhead": PASSWORD_OVERHEAD, "largestNoneForPassword": PASSWORD_NONE_MAX,
            "passwordBoundary": [{"none": n, "password": password_size(n)} for n in range(PASSWORD_NONE_MAX - 1, PASSWORD_NONE_MAX + 2)],
            "families": [{"family": family, "stagesInChecklist": sorted(stages), "proofOfCompleteness": "NOT_EVALUATED"}
                         for family, stages in FAMILIES.items()],
        },
        "acceptanceOutstanding": [
            {"id": "SEMANTIC-COVERAGE", "details": "Brak dowodu V0–V6 dla wszystkich zależności, wszystkich 86 akcji i pełnej macierzy 56 poleceń."},
            {"id": "TERMINAL-IMAGES", "details": "Brak generatora wszystkich legalnych obrazów, w tym złożonych interakcji korekta/recovery/backup."},
            {"id": "RTM", "details": "Pełna indywidualna weryfikacja decyzji oraz mapowanie katalogu testów nadal otwarte."},
        ],
    }
