"""Executed funding-history and recovery witnesses for the R1 invariant matrix."""

PREFIX = "test_r14_history.HistoryTests.test_"
BASELINE = "c6882864d490fc47005fc24f88525745b945765b"

RULES = {
    "R14-ORIGINAL": ("docs/58-p1-final-approved-contracts.md", "DEC-546 DEC-553",
        "retained_funding.funding_history_errors",
        ("original_funding_has_one_terminal_receipt_and_frozen_funding_id",),
        "Dokładnie jeden skuteczny rekord źródłowy, właściwy intent i terminalny receipt.", None),
    "R14-RECONSTRUCTED": ("docs/66-final-04-approved-funding-reconstruction.md", "DEC-542 DEC-551 DEC-553",
        "retained_funding.retained_proof_errors; retained_funding.funding_history_errors; funding.reconstruction_errors",
        ("recorded_reconstruction_cross_checks_proof_audit_and_roster", "recorded_reconstruction_rejects_relabelled_fact_with_same_net_cash",
         "reconstruction_rejects_plausible_but_unrelated_cash_entry", "existing_intent_fact_cannot_be_reconstructed_as_new_funding"),
        "Dowód właściciela, rozłączność gross, przypisanie do pozycji, audit i odmowa podwójnego użycia faktu intentu.",
        "Trwały kształt nie nadaje niezależnej tożsamości dwóm ręcznym oświadczeniom o tym samym fizycznym zdarzeniu. Potrzebny rzeczywisty dowód zewnętrzny lub zachowany wiążący fakt."),
    "R14-CORRECTED": ("docs/48-p1-fin-final-contracts.md", "DEC-149 DEC-540 DEC-542 DEC-543",
        "retained_funding.funding_projection_errors; retained_funding.corrected_evidence_errors",
        ("corrected_funding_has_new_id_and_exact_manual_evidence",),
        "Nowe ID, poprzednik, właściwa rewizja, ścisły dowód i zachowane kwoty.", None),
    "R14-CLOSURE": ("docs/58-p1-final-approved-contracts.md", "DEC-554",
        "closures.closure_errors; retained_funding.funding_projection_errors",
        ("closed_source_cannot_reappear_in_settlement_after_reselection", "closure_cannot_duplicate_effect_reference_inside_audit",
         "refund_reconstructed_remainder_and_keep_original_in_one_commit"),
        "REFUND i KEEP w jednym commicie, granica D−F, pojedynczy właściciel receipt i brak reaktywacji.", None),
    "R14-RESTORE": ("docs/61-final-02-root-history-and-backup-contracts.md", "DEC-146 DEC-450 DEC-451 DEC-537 DEC-554",
        "backup.model_restore_funding_errors; recovery_history.restore_funding_witness_errors",
        ("restore_witness_verifies_received_bytes_and_unchanged_book", "restore_witness_catches_changes_to_closed_funding_and_revision"),
        "Oryginalny SHA256, nowa generacja i ten sam zatwierdzony dziennik, dowody zamknięć i rewizje przed FINAL.",
        "Dowód porównawczy wymaga obu dostępnych obrazów. Dane utracone poza zachowaną gałęzią pozostają nieobserwowalne."),
    "R14-RECOVERY": ("docs/62-final-03-atomic-write-and-recovery-contracts.md", "DEC-532 DEC-533 DEC-535 DEC-539",
        "recovery_history.recovery_history_errors; effect_proofs.terminal_effect_errors",
        ("cross_generation_recovery_requires_authorization_and_revalidation", "removed_historical_terminal_action_is_detected"),
        "Autoryzacja w nowej generacji, ponowna równoważna obserwacja i akcja terminalna.",
        "Nie wszystkie rodzaje udokumentowanej weryfikacji z 62 §3 zapisują jawne powiązanie starych i nowych faktów. Wykonany dowód obejmuje równoważną ponowną obserwację tego samego zakresu."),
    "R14-MIXED": ("docs/48-p1-fin-final-contracts.md", "DEC-055 DEC-540 DEC-543",
        "effect_proofs.residual_funding_errors; settlements.same_batch",
        ("mixed_correction_compares_record_only_and_physical_parts_same_commit", "cash_split_preserves_explicit_non_cash_carry"),
        "Wspólny commit korekty, oddzielony efekt fizyczny i dokładna pozostała część carry.",
        "Nie każda zbiorcza partia zawiera trwały podział reszty bezgotówkowej per fundingId. Dowód obejmuje partycję znaną z jednego źródła, bez przyjmowania dowolnej proporcji."),
    "R14-DBI24": ("docs/13-financial-ledger-specification.md", "DEC-111 DEC-532 DEC-534 DEC-550",
        "recovery_history.settlement_recovery_errors; settlements.terminal_projection_errors",
        ("settlement_does_not_accept_unplanned_unequal_value_exchange",),
        "Udokumentowane kierunki i zgodność wartości w obrębie tego samego właściciela i wersji.",
        "INVENTORY_ADJUSTMENT nie ma tożsamości pary ruchów. Ze zbiorczej ewidencji nie można niezależnie odróżnić kilku dopuszczonych zamian od kompensujących się niedopuszczalnych operacji."),
}


def history_evidence(observed):
    rows = {}
    for key, (source, decisions, validator, names, scope, remaining) in RULES.items():
        tests = [{"test": PREFIX + name, "status": observed[PREFIX + name]} for name in names]
        passed = all(row["status"] == "PASS" for row in tests)
        rows[key] = {"source": source, "decisionRefs": decisions.split(), "validator": validator, "tests": tests,
                     "execution": "PASS" if passed else "NOT_EVALUATED", "scope": scope, "remaining": remaining,
                     "acceptance": ("PARTIAL" if remaining else "PASS") if passed else "NOT_EVALUATED"}
    return {"scope": "FINAL-05-R1.4", "baselineCommit": BASELINE, "baselineCases": 619, "rules": rows}
