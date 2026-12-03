# FINAL-05-R1.4B — walidacja B03–B05

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

Baza `0b9399945625c1b0cc0ea9ac8aed06d5b34ff31f` na gałęzi PR #1. **653 testy PASS, 0 FAIL, 0 pominiętych**. Zachowano wszystkie 641 wcześniejszych przypadków i wykonano 12 nowych prób. **GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** Zakres obejmuje walidatory specyfikacji i testy. Schematy oraz zasady biznesowe pozostają bez zmian. [Próby wykonawcze](../tests/spec/test_r14b_guards.py) · [Macierz i wyniki](traceability/final-05-r1-invariant-coverage.json).

| Kontrola | Akceptacja | Odmowa i skutek |
|---|---|---|
| B03 — identyfikacja faktu | Niezależnie zweryfikowany kontekst wiąże fakt z konkretnym rzeczywistym zdarzeniem. Walidator sprawdza dowód DEC-553, właściciela, źródło i użycie faktu, pozycji oraz ruchu w zachowanych partiach, także sprzed zmiany generacji. | Brak jednoznacznego kontekstu lub wcześniejsze użycie tego samego faktu odrzuca rekonstrukcję. Model zachowuje blokadę kasy, księgę i audyt. |
| B04 — część bezgotówkowa | Oddzielne transakcje zachowują swój kontrakt. Wspólna transakcja przechodzi, gdy zachowane pozycje i dowody CASH wyznaczają jedno całkowitoliczbowe przypisanie pozostałego carry. Kontrola sprawdza kwoty i bilans per finansowanie i transakcja. | Brak przypisania CASH, brak rozwiązania lub więcej niż jedno rozwiązanie odrzuca obraz. Nie powstaje nowa rewizja, księgowanie ani receipt. |
| B05 — granica wymiany | Niezależny dowód wskazuje grupę rzeczywistych wybranych faktów. Każdy ruch ma właściwego właściciela, wersję, sesję i intent. Obie strony każdej udokumentowanej wymiany mają równą wartość. | Brak zakresu, podwójne użycie faktu lub nierówność odrzuca rozliczenie. Model pozostawia `RECOVERY_REQUIRED` i obowiązek kontroli żetonów. Wpis kandydata w audycie nie ustanawia własnej granicy wymiany. |

## Zastosowanie i granice dowodu

Kontrole działają przy walidacji pełnego obrazu, w tym przy odczycie kopii. Niezależnie sprawdzone świadectwa są argumentem orakla `VerifiedEvidence` poza JSON polecenia, bazy i backupu. Model nie wyprowadza ich z samego rekordu, kwoty, kolejności, `operationId` ani deklaracji operatora. Jeżeli pełny obraz zawiera historyczną rekonstrukcję lub nieplanowaną wymianę wymagającą takiego świadectwa, brak dostępu do dowodu daje błąd walidacji. Test z nową generacją potwierdza kontrolę ponownego użycia w obrębie zachowanej gałęzi. Model `review_candidate` zwraca przy odmowie wcześniejszy obraz, włącznie z niezmienioną księgą, audytem, aktywnym intentem i blokadami. Nie wykonuje commita.

Próby przepływu całkowitoliczbowego porównują klasyfikację modelu ze wszystkimi 4096 małymi układami dwóch finansowań, dwóch pozycji i możliwych powiązań. Walidator odróżnia jedno rozwiązanie od wielu także wtedy, gdy zgadzają się salda i oba marginalne zbiory sum. Jeżeli parametry nie dają rozpoznawalnego carry i dokładnego podziału CASH z aktualnych kontraktów, odmawia zastosowania wspólnej partii. Testy obejmują jednoznaczny przypadek rozłączny i jednoznaczny przypadek wspólny.

**V2, V3, V4, DBI-12 i DBI-24 pozostają PARTIAL.** R1.4B wykazuje akceptację i odmowę dla opisanych warunków B03–B05. Pozostały pełne zależności pozafinansowe i pozostałe warianty stanowe oraz wzorce mieszanych partii, których reszta nie jest opisanym carry. Model specyfikacji wymaga niezależnie dostarczonego świadectwa tam, gdzie obecny trwały obraz nie zachowuje tożsamości faktu albo granicy wydarzenia. Audyt ani ponowny odczyt tego samego obrazu nie odzyskują utraconego kontekstu. [Analiza kontrprzykładów i kontrakty](72-final-05-r14a-blockers.md).

## Niezależne odtworzenie

Wymagane są Python 3.12 i Node.js 24.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_r14b_guards
python tools/spec-validation/validate.py --verify-artifacts
```

Oczekiwany kod obu poleceń testowych to `0`. Pierwszy przebieg wykonuje 12 prób. Drugi uruchamia wszystkie 653 przypadki i porównuje wygenerowane artefakty.
