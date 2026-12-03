"""Financial validation witnesses linked to the executed FINAL-05 suite."""

PREFIX = "test_r13_finance.FinanceTests.test_"
BASE = "d2d8b790f0b790fe341b9a0f30bd0fe95b51c11e"
RULES = {
    "FIN-R13-01": ("docs/13-financial-ledger-specification.md", "DEC-049 DEC-050 DEC-138 DEC-149 DEC-154",
        "domain.ledger_errors; finance.posting_errors",
        ("exact_balance_limits_at_database_entry", "posting_patterns_enforce_account_and_cash_direction",
         "inclusive_cash_limit_across_individually_valid_reserves"),
        "Dokładne grosze, Wn/Ma, saldo na granicy commita, kierunki CASH i limit rezerwy.",
        None),
    "FIN-R13-02": ("docs/15-financial-scenarios.md", "DEC-049 DEC-050 DEC-141 DEC-144",
        "finance.posting_errors",
        ("wrong_owners_and_foreign_session_cannot_balance_away", "domain_rejects_cross_account_booking_in_a_complete_retained_image",
         "movement_and_intent_membership_same_commit_and_owner"),
        "Typ konta, właściciel, zakres sesji i jednoznaczne powiązanie skutku z commitem intentu.",
        None),
    "FIN-R13-03": ("docs/47-p1-fin-evidence-and-corrections.md", "DEC-532 DEC-533 DEC-535 DEC-539",
        "effect_proofs.terminal_effect_errors",
        ("terminal_cash_and_chip_proofs_cover_exactly_selected_effects", "same_cash_with_wrong_funding_or_reserve_owner_fails",
         "facts_cannot_be_substituted_across_observations", "full_commit_cannot_book_a_different_plan_under_same_id",
         "cancelled_compensation_preserves_gross_and_funding_identity"),
        "Wybrane fakty, pełne pokrycie pozycji CASH i ruchów, dokładna kompensacja, zapis FULL zgodny z planem.",
        "Brakuje pełnych dowodów dopuszczalności planu i warunków stanowych każdej gałęzi PARTIAL/recovery."),
    "FIN-R13-04": ("docs/49-p1-fin-funding-surplus-contract.md", "DEC-101 DEC-102 DEC-540 DEC-553 DEC-554",
        "finance.funding_booking_errors; effect_proofs.cash_assignment_errors",
        ("booked_funding_has_actual_pool_credit_cash_gross_and_issue", "same_cash_with_wrong_funding_or_reserve_owner_fails",
         "cancelled_compensation_preserves_gross_and_funding_identity"),
        "Pula, rezerwa, gotówka brutto i ilości wydanych kolorów zgodne ze źródłem finansowania.",
        "Wspólne pozycje w partii wymagają pełnego dowodu przypisania także dla pozostałej części bezgotówkowej."),
    "FIN-R13-05": ("docs/58-p1-final-approved-contracts.md", "DEC-111 DEC-532 DEC-534 DEC-550",
        "coins.stock_errors; finance.exchange_errors; effect_proofs.chip_assignment_errors",
        ("exchange_value_and_journal_provenance", "correction_cannot_use_unproven_non_reversal_chip_movement",
         "chip_limit_is_shared_across_versions_of_same_colour"),
        "Równa wartość dwóch kierunków, rzeczywiste referencje, dowód fizyczny albo dokładny plan ruchu ewidencyjnego.",
        "Osobno wymagany dowód dopuszczalnego stanu i przyczyny dla każdego wariantu nieplanowanego adjustmentu."),
    "FIN-R13-06": ("docs/13-financial-ledger-specification.md", "DEC-055 DEC-111 DEC-534 DEC-540",
        "integrity.settlement_request_errors; settlements.terminal_projection_errors",
        ("settlement_reserve_split_and_exact_colours", "settlement_rejects_movement_without_audited_return_and_wrong_commit",
         "corrected_chip_cut_uses_reversed_returns_and_same_value_recovery"),
        "Pełny kolor, wartość puli, zero po zwrocie i wypłata rezerwy obliczona per gracz w początkowym i odtworzonym rozliczeniu.",
        "Brakuje pełnego pokrycia dopuszczalnych przekrojów rozliczenia po nieplanowanych ruchach w recovery."),
    "FIN-R13-07": ("docs/48-p1-fin-final-contracts.md", "DEC-054 DEC-055 DEC-149 DEC-540 DEC-543",
        "domain.ledger_errors; settlements.correction_predecessor_errors; settlements.terminal_projection_errors",
        ("record_correction_reverses_prior_payout_and_validates_replacement", "metadata_only_retains_financial_state_without_fictional_effects",
         "correction_blocks_later_game_and_dependent_reserve_posting", "snapshot_rejects_an_existing_effect_from_another_session_or_revision"),
        "Dokładne odwrócenie, następstwo rewizji, odtworzenie wypłat i blokada korekty zależnej gry.",
        "DEC-540 nie rozstrzyga split/merge finansowania. Dowód innych mieszanych partii i wszystkich źródeł korekt nadal otwarty."),
    "FIN-R13-08": ("docs/64-final-03-approved-cash-and-process-contracts.md", "DEC-108 DEC-551 DEC-553",
        "effect_proofs.cash_control_booking_errors",
        ("cash_control_reconstructs_real_withdrawal_without_physical_cash_out",),
        "Ewidencyjna pominięta wypłata rozwiązuje fakt do CASH i rezerwy tego samego gracza.",
        "Brak dowodu złożenia wszystkich wariantów CR oraz granic faktycznego częściowego zwrotu obcej gotówki."),
}


def financial_evidence(observed):
    output = {}
    for key, (source, decisions, validator, names, scope, remaining) in RULES.items():
        tests = [{"test": PREFIX + name, "status": observed[PREFIX + name]} for name in names]
        executed = all(row["status"] == "PASS" for row in tests)
        output[key] = {"source": source, "decisionRefs": decisions.split(), "validator": validator,
                       "tests": tests, "execution": "PASS" if executed else "NOT_EVALUATED",
                       "acceptance": ("PARTIAL" if remaining else "PASS") if executed else "NOT_EVALUATED",
                       "scope": scope, "remaining": remaining}
    return {"baselineCommit": BASE, "baselineCases": 596, "scope": "FINAL-05-R1.3", "rules": output}
