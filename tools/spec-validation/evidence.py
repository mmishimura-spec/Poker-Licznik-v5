"""Generate deterministic check results and distinguish evidence from coverage."""

from collections import Counter
import json

from audit import AUDIT_ROWS
from capacity import COUNT_LIMIT, DEPTH_LIMIT, FAMILIES, FILE_LIMIT, NONE_OVERHEAD, PASSWORD_NONE_MAX, PASSWORD_OVERHEAD, RECORD_LIMIT, password_size
from commands import COMMAND_ROWS, WRITE_MATRIX
from domain import INDEXES
from schemas import DOCS, RECORDS

BASE = "7841a09b7c6ea67d2fd0422ebff88105c369ddce"
GAP_FINDINGS = (
    "Schematy strukturalne są wykonywalne. Brakuje pełnych zależności historycznych i semantyki DBI/NC-I, w tym trwałego dowodu zamknięcia finansowania bez intentu.",
    "Brak udowodnionej atomowej ścieżki bezfizycznego zamknięcia finansowania i pełnych symulacji wszystkich warunkowych zapisów oraz read set.",
    "Sprawdzono checksum dokładnego payloadu i testową obudowę AES-GCM. Pozostałe zachowane domeny hashy i wektory nie zostały ocenione.",
    "Generator PCG32 i jego wektory pozostają do oceny.",
    "Fixtures użyte przez walidator obejmują wybrane scenariusze. Pełny katalog fixtures nie ma wykonanych testów.",
    "GOLDEN pozostaje bez zmian. Nie wykonano niezależnego audytu wszystkich oczekiwań i regresji.",
    "Opublikowano dowody dla wybranych reguł i indywidualne wpisy 553 decyzji. Nie potwierdzono semantycznego mapowania wszystkich.",
    "Potwierdzono 596 ID, 28 wariantów i 621 historycznych ID. Dowody modelowe nie obejmują całego katalogu.",
    "Opisano niespójność ścieżek zamknięcia finansowania. Pełny niezależny audyt dokumentów pozostaje otwarty.",
    "Pakiety i istniejące kryteria gotowości pozostają otwarte. Nie ukończono pełnego planu zadań wdrożeniowych.",
    "Zmierzono format i granice oraz przetestowano preflight przekazanych obrazów. Brak kompletnego generatora legalnych i terminalnych obrazów, w tym bezfizycznego KEEP.",
    "Brak wyboru i walidacji hostingu TEST/PROD.",
    "Mapowanie źródeł i zgodność identyfikatorów nie ustalają równoważności semantycznej testów i wymagań.",
    "Nie dostarczono pełnych danych i niezależnych oczekiwań dla 17 regresji v4.",
)

# These are scoped claims, each linked to an actually executed assertion.
RULE_EVIDENCE = {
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
    "DEC-534": ("PARTIAL", "Niezgodność koloru blokuje nawet przy tej samej wartości; pełna historyczna projekcja zaakceptowanego recovery pozostaje do sprawdzenia.",
                "test_domain.DomainTests.test_settlement_different_colors_equal_total_and_unknown_zero_are_rejected"),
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
    gaps = read("traceability/gaps.json")["gaps"]
    original = read("traceability/p1-final-review.json")
    audit_mapping = {row["action"]: row for row in original["auditActions"]}
    record_mapping = {row["table"]: row for row in original["tables"]}
    variant_count = sum(len(row["variants"]) for row in active)
    if {len(active), variant_count, len(historical), len(registry), len(gaps)} != {596, 28, 621, 553, 14}:
        raise ValueError("Unexpected catalog counts")
    for rows in (active, historical, registry, gaps):
        if len({row["id"] for row in rows}) != len(rows):
            raise ValueError("Duplicate catalog ID")
    if len(old_review) != len(registry) or set(old_review) != {row["id"] for row in registry}:
        raise ValueError("Decision registry and baseline review are out of sync")

    decisions = []
    for decision in registry:
        key = decision["id"]
        prior = old_review[key]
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
        "final05": "OPEN",
        "g1": "BLOCKED",
        "acceptance": "NOT_EVALUATED",
        "testSummary": {status: test_counts[status] for status in ("PASS", "FAIL", "NOT_EVALUATED")},
        "testExecution": execution,
        "records": [record_result("record", name, "record", primaryKey=INDEXES[name][0],
                                  uniqueIndexes=INDEXES[name][1], sourceAssessment=record_mapping[name]["review"])
                    for name in sorted(RECORDS)],
        "commands": [record_result("command", cmd, "command", writeBaseline=WRITE_MATRIX[cmd],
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
        "blockers": [
            {
                "id": "FUNDING-CLOSURE-WITHOUT-INTENT",
                "sources": ["docs/58-p1-final-approved-contracts.md#1", "docs/60-final-02-operation-and-control-contracts.md#3",
                            "docs/62-final-03-atomic-write-and-recovery-contracts.md#1"],
                "details": "Legalne ewidencyjne REMOVE/CANCELLATION bez intentu wymagają trwałego dowodu fundingId/REFUND/KEEP. "
                           "Zadeklarowane fundingClosures znajduje się w operationIntents, a obowiązujące payloady audytu nie mają tej relacji.",
            },
            {
                "id": "RETAINED-SCHEMA-VERSION",
                "sources": ["docs/61-final-02-root-history-and-backup-contracts.md#2", "docs/67-final-05-semantic-close.md#1"],
                "details": "Brak katalogu historycznych deskryptorów dla kształtu sprzed DEC-553. "
                           "Import wymaga jawnie obsługiwanej wersji, bez przebudowy historycznych hashy.",
            },
        ],
    }
