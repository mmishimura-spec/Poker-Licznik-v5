"""Contract coverage for R1.2, with separately reported execution and acceptance."""

from collections import Counter

from evidence_r13 import PREFIX as R13, financial_evidence
from evidence_r14 import PREFIX as R14, history_evidence
from evidence_r14a import blocker_evidence
from evidence_r14b import PREFIX as R14B, guard_evidence
from evidence_r14c import durable_evidence
from evidence_r14d import r14d_evidence

R12 = "test_r12_integrity.IntegrityTests.test_"
DOMAIN = "test_domain.DomainTests.test_"
ATOMIC = "test_atomicity.AtomicityTests.test_"
RETAINED = "test_retained.RetainedTests.test_"
R11_KEYS = "test_r11_structure.R11NestedIndexTests.test_"
VERSION = "test_continuation.VersionTests.test_"
CAPACITY = "test_capacity.CapacityTests.test_"
PROTOCOL = "test_protocols.ProtocolTests.test_"

MONEY = R12 + "finance_at_commit_boundaries_and_exact_reversal"
CARDS = R12 + "v6_singletons_and_reserve_cardinality"
SHAPE = R12 + "v1_known_type_money_shape_environment_and_table_set"
V0 = R12 + "v0_raw_admission_and_inclusive_limits"
ACTIVE = R12 + "v6_draft_and_intent_singletons"
AUTHORITY = R12 + "generation_environment_retirement_and_receipt_before_cas"
REVISIONS = R12 + "revision_lineage_historical_exclusion_and_frozen_snapshot"
CHIPS = R12 + "chip_color_bounds_and_denomination_history"
STOCK = R12 + "no_second_chip_reversal_and_no_overissue"
SETTLEMENT = R12 + "settlement_checks_journals_at_cut_with_real_recovery"
AUDIT = R12 + "audit_no_gap_inside_commit_and_legal_gap_between_commits"
CANCEL = R12 + "closed_pool_zero_and_terminal_pool_status"
BACKUP = R12 + "full_backup_rejects_missing_table_and_private_keys"
HASH = R12 + "canonical_utf16_order_and_domain_separation"
PLAN = R12 + "operation_plan_digest_ignores_lifecycle_and_binds_financial_content"
COUNTS = R12 + "count_audits_bound_to_actual_observation_and_historical_ledger"
RECEIPT = R12 + "receipt_replays_recovery_required_as_historical_error"
TRANSITION = R12 + "local_and_main_agree_at_each_durable_transition_cut"
INITIALIZATION = R12 + "initialization_history_cannot_be_a_live_schema_migration"
STATEMENT = R12 + "historical_statement_does_not_invent_amounts_or_context"
HISTORY_BALANCE = R12 + "historical_verification_preserves_raw_balances"
VERSION_TEST = VERSION + "distinct_catalogs_and_types_for_all_24_version_gates"

# Each case names an actually executed test that contains both acceptance and rejection assertions,
# unless the positive witness is separate. The boundary text describes the third assertion if present.
DBI = {
    1: ("V6", "domain.check_database", CARDS, "ROOT wymagany przy danych", "Usunięcie ROOT", "Pusta baza ma osobną ścieżkę inicjalizacji", "DEC-150 DEC-152", ""),
    2: ("V6", "domain.check_database", CARDS, "Dokładnie jedno konto CASH", "Brak CASH", None, "DEC-141 DEC-159", ""),
    3: ("V6", "domain.check_database", CARDS, "Rezerwa odpowiada graczowi", "Rezerwa bez właściciela", None, "DEC-141 DEC-159", ""),
    4: ("V6", "domain.check_database", CARDS, "Zarejestrowana sesja ma jedną pulę", "Brak puli sesji", None, "DEC-141 DEC-142", ""),
    5: ("V4", "domain.ledger_errors", MONEY, "Sumy pozycji zero", "Zmiana jednej pozycji odwrócenia", "Odwrócenie pełnej kwoty", "DEC-049 DEC-138 DEC-149", ""),
    6: ("V4", "domain.ledger_errors", MONEY, "Każdy commit zachowuje salda naturalne", "Ujemne saldo wyrównane dopiero kolejnym commitem", "Zero oraz atomowe wyrównanie w tym samym commicie", "DEC-138 DEC-141", ""),
    7: ("V4", "domain.ledger_errors", MONEY, "CASH równa sumie zobowiązań", "Brak jednego grosza w odwróceniu", "Zerowe saldo po odwróceniu", "DEC-050 DEC-141", ""),
    8: ("V4/V6", "domain.ledger_errors; domain.check_database", CANCEL, "Zamknięta pula zero", "Niezerowa zamknięta lub otwarta anulowana", "Dokładnie zero", "DEC-059 DEC-111", ""),
    9: ("V6", "domain.check_database", CARDS, "Jedna aktywna gra", "Druga aktywna gra", None, "DEC-150 DEC-159", ""),
    10: ("V6", "domain.check_database", ACTIVE, "Jeden szkic", "Dwa różne ID szkicu", None, "DEC-150 DEC-159", ""),
    11: ("V6", "domain.check_database", ACTIVE, "Jeden aktywny intent", "Dwa aktywne intenty", None, "DEC-150 DEC-157", ""),
    12: ("V3", "domain.reference_errors; record_links.nested_link_errors; finance.posting_errors; effect_proofs.terminal_effect_errors",
         R11_KEYS + "all_declared_nested_reference_paths_check_the_corresponding_table", "Istniejąca referencja w poprawnej tabeli",
         "Brak właściwego celu mimo ID w innej tabeli", None, "DEC-144 DEC-501 DEC-553 DEC-554",
         "R1.4B odrzuca nierozstrzygnięte fakty i podziały. Pozostały kompletne dowody pozafinansowych FK i innych legalnych wzorców partii mieszanych."),
    13: ("V6", "domain.check_database", DOMAIN + "double_reversal_detected_even_with_distinct_sparse_keys",
         "Pojedyncze dokładne odwrócenie przechodzi w próbie finansowej", "Dwa odwrócenia pod różnymi kluczami",
         None, "DEC-149 DEC-159", ""),
    14: ("V6", "domain.check_database", STOCK, "Jedno dokładne odwrócenie ruchu", "Dwa odwrócenia pod różnymi kluczami", None, "DEC-149 DEC-550", ""),
    15: ("V4", "coins.stock_errors", STOCK, "Pozostały stan nieujemny", "Podwójne zdjęcie zapasu", "Legalne zejście do zera", "DEC-154 DEC-550", ""),
    16: ("V2", "domain.check_per_record", CHIPS, "1 oraz 12 aktywnych kolorów", "0 oraz 13 kolorów", "Oba krańce", "DEC-119", ""),
    17: ("V1", "schemas.validator(Denomination)", CHIPS, "Nominały całkowite 5 i 10000", "4, 10001, ułamek", "5 i 10000 włącznie", "DEC-120", ""),
    18: ("V2", "domain.check_per_record", CHIPS, "Różne aktywne nominały", "Powtórzony aktywny nominał", None, "DEC-121", ""),
    19: ("V2", "domain.check_per_record", CHIPS, "Historyczny ruch według wskazanej wersji", "Zmieniony nominał w ruchu", "Nominał 10000", "DEC-122 DEC-149 DEC-550", ""),
    20: ("V2/V6", "domain.check_per_record; domain.check_database", REVISIONS, "Aktualna rewizja właściwej gry", "Rewizja przypisana innej grze", "Pierwsza rewizja", "DEC-149 DEC-256", ""),
    21: ("V2/V3", "domain.check_per_record; domain.reference_errors", REVISIONS, "Pierwsza rewizja bez poprzednika", "Samoodwołanie łamie monotoniczność", "Rewizja 1 bez poprzednika", "DEC-149 DEC-159", ""),
    22: ("V6", "domain.check_database", CANCEL, "Ponowne użycie numeru po anulowaniu", "Powtórzony numer aktywnej gry lub sessionId w próbach uzupełniających", None, "DEC-142 DEC-143", ""),
    23: ("V2/V6", "domain.check_per_record; domain.check_database", REVISIONS, "Historyczna migawka bez księgowań", "Identyfikator transakcji domieszany do historii", None, "DEC-256 DEC-542", ""),
    24: ("V4/V6", "integrity.settlement_request_errors; settlements.terminal_projection_errors", SETTLEMENT,
         "Kolory i pula zgodne po zatwierdzonym ruchu", "Zamiana kolorów przy tej samej wartości lub brak zatwierdzonego ruchu",
         "Zerowa ilość koloru w pełnej liście", "DEC-111 DEC-532 DEC-534",
         "R1.4B blokuje wymianę bez wykazanej granicy. Pełne dowody rozliczenia i pozostałe dopuszczalne kombinacje recovery nadal wymagają walidacji."),
    25: ("V5", "integrity.same_branch_write_errors", AUTHORITY, "Właściwy aktywny kontekst", "RETIRED blokuje nawet replay", None, "DEC-464 DEC-468 DEC-496", ""),
    26: ("V4/V5/V6", "domain.check_snapshot; integrity.same_branch_write_errors; integrity.startup_errors", SHAPE,
         "Właściwe TEST", "Oczekiwane PROD przy danych TEST", None, "DEC-158 DEC-496", ""),
    27: ("V2/V4", "domain.observation_errors; domain.settlement_errors", R12 + "unknown_physical_effect_is_not_zero",
         "UNKNOWN i potwierdzony zerowy skutek są osobne", "UNKNOWN zapisane jako NONE", "Jawne zero i jawne null", "DEC-533 DEC-539", ""),
    28: ("V6", "domain.check_database", CARDS, "ROOT wskazuje właściwą aktywną grę", "ROOT bez jej ID", None, "DEC-150 DEC-159 DEC-497", ""),
    29: ("V6", "integrity.audit_continuity_errors; domain.check_database", AUDIT,
         "Ciągły commit z dozwolonymi lukami T pomiędzy commitami", "Brak pozycji, rewizja spoza ROOT i sprzeczne B",
         "Pierwsza pozycja 0", "DEC-370 DEC-480 DEC-498 DEC-501 DEC-536",
         "Usunięcie całego audytowanego commita nie zawsze da się odróżnić od dozwolonego technicznego T z pojedynczego obrazu. Potrzebne orakle efektów każdej obowiązkowej akcji."),
    30: ("V5/V6", "domain.history_errors", REVISIONS, "Zachowuje poprzednią migawkę i księgę", "Edycja zatwierdzonej migawki lub pozycji księgi", None, "DEC-149 DEC-256 DEC-540 DEC-554", ""),
}

NC = {
    1: ("V1", "versions.gate_error", VERSION_TEST, "Znane wersje", "Nieznane wartości", "Literalna wersja bazowa", "DEC-499 DEC-555", ""),
    2: ("V1", "domain.check_database", SHAPE, "Dokładnie 19 tabel", "Brak jednej tabeli", None, "DEC-159 DEC-518", ""),
    3: ("V1", "schemas.validator", SHAPE, "Grosze jako liczba całkowita", "Napis oraz boolean", None, "DEC-138 DEC-494", ""),
    4: ("V1", "schemas.validator", SHAPE, "Zamknięty rekord", "Dodatkowe pole", None, "DEC-494", ""),
    5: ("V2/V4", "domain.observation_errors; integrity.snapshot_projection_errors", R12 + "unknown_physical_effect_is_not_zero",
        "Brak obserwacji i zerowy skutek rozróżniane", "Brak udaje zerowy skutek", "0 i null", "DEC-494 DEC-533", ""),
    6: ("V0", "capacity.parse_strict", V0, "Skończone liczby", "NaN, Infinity, undefined", None, "DEC-277 DEC-494", ""),
    7: ("V0", "capacity.parse_strict", V0, "Jednoznaczne klucze", "Duplikat w zagnieżdżeniu", None, "DEC-277 DEC-494", ""),
    8: ("V3", "record_links.nested_link_errors", R11_KEYS + "all_declared_nested_unique_keys_ignore_non_key_data",
        "Unikalne klucze zbiorów", "Różne obiekty o tym samym kluczu", None, "DEC-137 DEC-144 DEC-494", ""),
    9: ("V1/V4", "schemas.validator; domain.ledger_errors", SHAPE, "Dokładne całkowite grosze", "Ułamek i overflow", "Największa bezpieczna liczba", "DEC-138", ""),
    10: ("V5/V6", "domain.history_errors", REVISIONS, "Migawka historyczna ma utrwalony obraz", "Modyfikacja istniejącej migawki", None, "DEC-149 DEC-256 DEC-540", ""),
    11: ("V2/V5", "domain.intent_errors; domain.history_errors; integrity.plan_hash", PLAN,
         "Zmiana rewizji nie zmienia planu", "Zmiana kwoty łamie hash oraz porównanie obrazów", None, "DEC-148 DEC-527 DEC-546", ""),
    12: ("V2/V5", "domain.intent_errors; domain.history_errors", RETAINED + "funding_history_and_recovery_cannot_rewrite_plans_or_observations",
         "Dopisanie obserwacji", "Usunięcie zachowanej obserwacji", None, "DEC-532 DEC-533 DEC-539", ""),
    13: ("V5", "integrity.draft_write_errors", R12 + "draft_autosave_does_not_add_or_edit_bookings",
         "Autosave w odrębnym szkicu", "Dodanie zapisów ledger i zmiana B", "Dokładnie +1 R/T i rewizja szkicu", "DEC-526 DEC-543", ""),
    14: ("V2", "integrity.domain_hash; integrity.plan_hash; backup.read_snapshot", HASH,
         "Stały wektor prefiksu i obiektu", "Zmiana domeny lub uporządkowanej treści zmienia hash", None, "DEC-277 DEC-499 DEC-527",
         "Sprawdzono plan operacji, migawkę gry i checksum backupu. Pozostałe zachowane projekcje domenowe wymagają indywidualnych wektorów."),
    15: ("V0/V2", "integrity.canonical; capacity.number_token", HASH, "Kolejność UTF-16 i dokładny UTF-8",
         "Różna kolejność biznesowa zmienia hash", "Ujemne zero i znak spoza BMP", "DEC-277 DEC-499", ""),
    16: (None, None, None, None, None, None, "DEC-463 DEC-467 DEC-502", "SUPERSEDED"),
    17: ("V0/V6", "backup.model_backup_errors; domain.check_snapshot", BACKUP, "Pełny artefakt z 19 tabelami", "Brak pustej tabeli lub niezgodny ROOT", None, "DEC-450 DEC-451 DEC-518 DEC-555", ""),
    18: ("V1", "backup.model_backup_errors", BACKUP, "Zatwierdzony kształt bez kluczy", "Pole privateKey w ROOT kopii", None, "DEC-463 DEC-502", ""),
    19: ("V5", "integrity.same_branch_write_errors; atomicity.Experiment.request", AUTHORITY, "Nowy kontekst dopuszcza zwykłe żądanie",
         "Stara generacja odrzucona mimo receipt", None, "DEC-146 DEC-147 DEC-496", ""),
    20: (None, None, None, None, None, None, "DEC-505", "OUTSIDE_DATA_MODEL"),
    21: (None, None, None, None, None, None, "DEC-505", "OUTSIDE_DATA_MODEL"),
    22: (None, None, None, None, None, None, "DEC-505 DEC-545", "OUTSIDE_DATA_MODEL"),
    23: ("V1", "versions.gate_error; domain.check_snapshot", VERSION_TEST, "Możliwy numer z właściwego katalogu",
         "Odrzucenie nieznanej wersji", "Pierwsza zatwierdzona wartość techniczna", "DEC-499 DEC-555", ""),
    24: ("V1", "domain.check_database", SHAPE, "Ścisły zestaw 19 nazw", "Niedozwolona dodatkowa tabela", "Dokładny zestaw", "DEC-159 DEC-518", ""),
}

CLOSURE = "test_continuation.ClosureTests.test_"
CLOSURE_ATOMIC = "test_continuation.ClosureAtomicityTests.test_"
FUNDING = "test_funding.FundingTests.test_"
REFUND = CLOSURE + "physical_refund_matches_terminal_intent_without_double_counting"
FICTIONAL = CLOSURE + "fictional_refund_or_missing_effect_reference_is_rejected"
NO_SOURCE = CLOSURE + "unordered_or_unknown_source_and_wrong_receipt_fail_closed"
KEEP = CLOSURE + "multiple_keep_include_original_and_reconstructed_without_intent"
CLOSURE_RULES = {
    1: ([FUNDING + "funding_closure_applies_to_original_and_reconstructed_exactly_once"], "Skuteczne zamknięcie raz, ponowienie odrzucone."),
    2: ([KEEP, NO_SOURCE], "Wcześniejszy trwały dowód wymagany."),
    3: ([CLOSURE + "no_intent_cancellation_uses_audited_roster_after_game_removal"], "Trwały skład zachowany po usunięciu gry."),
    4: ([KEEP, FICTIONAL], "KEEP wymaga dokładnego zera."),
    5: ([REFUND, FICTIONAL, R14 + "refund_reconstructed_remainder_and_keep_original_in_one_commit"], "REFUND wymaga przepływu i właściwego źródła brutto."),
    6: ([REFUND, FICTIONAL, R14 + "closure_cannot_duplicate_effect_reference_inside_audit"], "Skutek i dowód istnieją w rzeczywistym commicie modelu."),
    7: ([REFUND], "Projekcja zgodna z terminalnym intentem."),
    8: ([REFUND, KEEP], "Audyt fizyczny nie zużywa fundingId po raz drugi."),
    9: ([CLOSURE + "audit_and_terminal_intent_history_remain_immutable", REVISIONS, R14 + "restore_witness_catches_changes_to_closed_funding_and_revision"], "Trwałe źródła niezmienne między obrazami."),
    10: ([KEEP, CLOSURE_ATOMIC + "cancel_reply_loss_replays_no_new_ledger_and_generation_fences_old_receipt",
          R14 + "closed_source_cannot_reappear_in_settlement_after_reselection"],
         "Ponowny wybór i fencing historycznego retry."),
    11: ([KEEP, NO_SOURCE], "Brak uporządkowanego i jednoznacznego dowodu odrzucany."),
    12: ([CLOSURE + "no_funding_is_the_only_reason_for_an_empty_list", KEEP], "Lista pełna, pusta wyłącznie bez źródeł."),
    13: ([REFUND, AUTHORITY], "Receipt tego samego commita oraz odmowa przy rozbieżnej generacji."),
    14: ([CLOSURE_ATOMIC + "record_only_closure_rollback_includes_roster_and_audit",
          CLOSURE_ATOMIC + "physical_closure_commits_one_evidence_source_and_one_audit_copy",
          CLOSURE + "closure_footprint_is_counted_once_or_twice_as_actually_persisted"],
         "Rzeczywisty rollback modelu i rozmiar dwóch kształtów. Komplet legalnych obrazów i rezerwa pozostają w GAP-011."),
}

ADDITIONAL = {
    "DBI-05": [R13 + "exact_balance_limits_at_database_entry"],
    "DBI-06": [R13 + "exact_balance_limits_at_database_entry"],
    "DBI-07": [R13 + "domain_rejects_cross_account_booking_in_a_complete_retained_image"],
    "DBI-08": [R13 + "settlement_reserve_split_and_exact_colours"],
    "DBI-24": [R13 + "settlement_reserve_split_and_exact_colours", R13 + "record_correction_reverses_prior_payout_and_validates_replacement",
               R13 + "corrected_chip_cut_uses_reversed_returns_and_same_value_recovery",
               R14 + "settlement_does_not_accept_unplanned_unequal_value_exchange",
               R14B + "b05_refusal_keeps_active_recovery_without_financial_side_effects"],
    "DBI-01": [R12 + "v6_empty_database_with_unassigned_local_is_distinct_from_missing_root"],
    "DBI-12": [R12 + "audit_revision_cannot_substitute_other_existing_revision", COUNTS, INITIALIZATION,
               R13 + "terminal_cash_and_chip_proofs_cover_exactly_selected_effects",
               R13 + "snapshot_rejects_an_existing_effect_from_another_session_or_revision",
               R14 + "recorded_reconstruction_cross_checks_proof_audit_and_roster",
               R14 + "cross_generation_recovery_requires_authorization_and_revalidation",
               R14B + "b03_refuses_reconstructed_duplicate_across_retained_generations",
               R14B + "b04_denial_keeps_ledger_and_revisions_in_existing_image"],
    "DBI-13": [MONEY],
    "DBI-22": [CARDS, RETAINED + "restored_branch_session_identity_never_reused"],
    "DBI-26": [AUTHORITY, DOMAIN + "snapshot_identity_no_local_fields_no_cross_environment_and_unknown_schema"],
    "DBI-27": [DOMAIN + "settlement_different_colors_equal_total_and_unknown_zero_are_rejected"],
    "DBI-28": [ACTIVE],
    "DBI-29": [COUNTS, TRANSITION],
    "DBI-30": [DOMAIN + "immutable_entry_history_and_missing_proof_cannot_be_silently_removed",
               "test_continuation.ClosureTests.test_audit_and_terminal_intent_history_remain_immutable"],
    "NC-I10": [HISTORY_BALANCE, STATEMENT],
    "NC-I11": [RETAINED + "funding_history_and_recovery_cannot_rewrite_plans_or_observations"],
    "NC-I13": [R12 + "autosave_same_draft_cas_replay_and_stale_request"],
    "NC-I15": [CAPACITY + "json_stringify_differential_against_node"],
    "NC-I17": [DOMAIN + "snapshot_identity_no_local_fields_no_cross_environment_and_unknown_schema"],
    "NC-I19": [ATOMIC + "restore_generation_requires_new_authority_for_existing_intent", RECEIPT, TRANSITION],
    "NC-I23": [INITIALIZATION],
}

LEVELS = {
    "V0": ("PASS", [V0, CAPACITY + "all_numeric_limits_use_inclusive_bounds",
                    CAPACITY + "deep_input_and_duplicate_keys_reject_at_both_levels"], "Parser i limity wejścia modelu."),
    "V1": ("PASS", [SHAPE, VERSION_TEST], "Ścisła struktura. Pełny odrębny dowód 19 schematów w artefakcie R1.1."),
    "V2": ("PARTIAL", [CHIPS, REVISIONS, PLAN, HISTORY_BALANCE, STATEMENT, R14 + "corrected_funding_has_new_id_and_exact_manual_evidence"],
           "Sprawdzono typed evidence i pochodzenie zmienionej rewizji. Pozostały kompletne projekcje kontrolne."),
    "V3": ("PARTIAL", [DBI[12][2], NC[8][2], COUNTS, R14 + "existing_intent_fact_cannot_be_reconstructed_as_new_funding"],
           "Sprawdzono historyczne referencje finansowania. Nadal potrzebne są kompletne pozafinansowe konteksty i tożsamość ręcznych faktów."),
    "V4": ("PARTIAL", [MONEY, SETTLEMENT, STOCK, R13 + "posting_patterns_enforce_account_and_cash_direction",
                       R13 + "corrected_chip_cut_uses_reversed_returns_and_same_value_recovery",
                       R14 + "cash_split_preserves_explicit_non_cash_carry", R14 + "settlement_does_not_accept_unplanned_unequal_value_exchange"],
           "Zweryfikowano resztę carry i zamianę w recovery. Mieszane partie bez jawnego rozdziału i tożsamości ruchów pozostają otwarte."),
    "V5": ("PARTIAL", [AUTHORITY, NC[13][2], RECEIPT, TRANSITION, ATOMIC + "after_confirmation_faults_aborts_all_ledger_chip_audit_receipt_rows"],
           "Wykonywalna weryfikacja zwykłego stanu ACTIVE i model transakcji fizycznej. Pozostały pełne zależności CAS, przejść i dozwolonych blokad."),
    "V6": ("PARTIAL", [CARDS, AUDIT, BACKUP, COUNTS, INITIALIZATION, TRANSITION, PROTOCOL + "full_migration_comparison_detects_mismatched_individual_values"],
           "Zintegrowany startup i import. Pełna historia i ścieżki migracji wymagają uzupełnienia. Bazowy rejestr DEC-555 nie zawiera adaptera."),
}

BASE = "1f5eb960adef930ef0904307b44b8e3bc0ad4608"


def r12_evidence(executed):
    observed = {row["test"]: row["status"] for row in executed}

    def witnesses(names):
        return [{"test": name, "status": observed[name]} for name in names]

    def evaluated(proofs):
        return "PASS" if proofs and all(row["status"] == "PASS" for row in proofs) else "NOT_EVALUATED"

    invariants = {}
    for family, spec, source in (
        ("DBI-", DBI, "docs/21-database-integrity-and-data-model.md"),
        ("NC-I", NC, "docs/25-nested-data-contracts-and-validation.md"),
    ):
        for index, (level, validator, test, positive, negative, boundary, decisions, remaining) in spec.items():
            name = f"{family}{index:02}"
            proofs = witnesses([test, *ADDITIONAL.get(name, [])]) if test else []
            execution = evaluated(proofs)
            if test:
                status = ("PARTIAL" if remaining else "PASS") if execution == "PASS" else execution
            else:
                status = remaining
            invariants[name] = {
                "source": source, "decisionRefs": decisions.split(), "level": level, "validator": validator,
                "positive": positive, "negative": negative, "boundary": boundary, "execution": execution,
                "tests": proofs, "acceptance": status, "remaining": remaining if test and remaining else None,
            }
    extensions = {}
    for number, (tests, scope) in CLOSURE_RULES.items():
        proofs = witnesses(tests)
        execution = evaluated(proofs)
        extensions[f"FC-{number:02}"] = {
            "source": "docs/58-p1-final-approved-contracts.md", "decisionRefs": ["DEC-554"],
            "validator": "closures.closure_errors" if number not in {9, 14} else (
                "domain.history_errors" if number == 9 else "closure_experiment; closure_capacity"
            ),
            "execution": execution, "acceptance": ("PARTIAL" if number == 14 else "PASS") if execution == "PASS" else execution,
            "tests": proofs, "scope": scope,
        }
    levels = {}
    for level, (status, tests, scope) in LEVELS.items():
        proofs = witnesses(tests)
        execution = evaluated(proofs)
        levels[level] = {"acceptance": status if execution == "PASS" else execution, "execution": execution, "scope": scope,
                         "tests": proofs, "source": "docs/34-home-contracts-and-safety.md#2-walidacja"}
    return {
        "formatVersion": 1, "scope": "FINAL-05-R1.2", "baselineCommit": BASE, "gap001": "OPEN", "g1": "BLOCKED",
        "acceptance": "OPEN", "invariants": invariants, "levels": levels, "extensions": extensions,
        "financialContinuation": financial_evidence(observed),
        "historicalContinuation": history_evidence(observed),
        "blockerAssessment": blocker_evidence(observed),
        "blockerEnforcement": guard_evidence(observed),
        "durableEvidence": durable_evidence(observed),
        "durableContracts": r14d_evidence(observed),
        "summary": {
            "invariants": dict(Counter(row["acceptance"] for row in invariants.values())),
            "levels": dict(Counter(row["acceptance"] for row in levels.values())),
            "extensions": dict(Counter(row["acceptance"] for row in extensions.values())),
            "suite": dict(Counter(observed.values())),
        },
    }
