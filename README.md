# Poker Licznik 5.0 — Home Edition
Projekt domowy, offline-first PWA, React/TypeScript/Dexie, jeden operator i podstawowe urządzenie mobilne. TEST i PROD odseparowane, dane PROD wyłącznie lokalnie. Brak implementacji. G1 BLOCKED.

## Zacznij tutaj
- [Gotowość G1 i pakiety P1–P4](docs/37-home-implementation-readiness.md)
- [Hierarchia specyfikacji i blokery](docs/36-home-consolidation.md)
- [Instrukcje Codex](AGENTS.md)
- [Decyzje i statusy](docs/traceability/decisions.json)
- [Aktywny katalog testów](docs/35-home-active-tests.json)
- [RTM](docs/18-requirements-traceability-matrix.md)
- [Luki](docs/traceability/gaps.json)

565 decyzji historycznych, 24 typy audytu, 19 tabel (DEC-518), 589 aktywnych ID i 25 obowiązkowych wariantów. 621 historycznych ID zachowanych. Dostępne są dowody testów modeli specyfikacji. Testy aplikacji pozostają do wykonania. Stabilny backup JSON NONE + SHA-256, transfer jednym plikiem. Nie publikować rzeczywistych danych. Implementacja wymaga zaliczenia G1 i osobnej zgody właściciela.


**DEC-553 APPROVED (2026-12-02):** [66](docs/66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


FINAL-05: [67](docs/67-final-05-semantic-close.md) — ścisły projekt wejścia DEC-553, macierz i rachunek parametryczny; pełna walidacja nadal OPEN. G1 BLOCKED.

## Przekazanie do Codex — FINAL-05
[Zadanie formalnej walidacji](tasks/FINAL-05-FORMAL-VALIDATION.md) — zatwierdzony wyjątek obejmuje wyłącznie narzędzia walidacyjne specyfikacji, testy i CI. [Konsolidacja 19 schematów](docs/68-final-05a-canonical-data-contracts.md) nie jest jeszcze zweryfikowanym SSOT. Pracować na osobnej gałęzi, PR do main bez automatycznego merge. GAP-001/002/011 OPEN; FINAL-05 OPEN; G1 BLOCKED. Implementacja aplikacji nadal zabroniona.

[Raport walidacji FINAL-05 i instrukcja odtworzenia](docs/69-final-05-validation-report.md). Wyniki modeli i schematów utrwalono w [raporcie maszynowym](docs/traceability/final-05-results.json).
DEC-554 A i DEC-555 B APPROVED (2026-12-02). [Kontynuacja PR #1](tasks/FINAL-05-CONTINUATION.md). GAP-001/002/011 OPEN, FINAL-05 OPEN, G1 BLOCKED.

DEC-556/557/558 B APPROVED (2026-12-03). [Formalizacja R1.4D](docs/75-final-05-r14d-durable-contracts.md) i jej wykonane testy są dostępne. Pełna walidacja R1.4E pozostaje otwarta. B06 OPEN, GAP-001/002/011 OPEN, FINAL-05 OPEN, G1 BLOCKED. Zachować 19 tabel, 56 poleceń, 86 akcji audytowych; bez implementacji aplikacji.

DEC-559–564 B. [Konsolidacja ARCH-SIMPLIFY-03](docs/77-arch-simplify-03.md) i [macierz](docs/traceability/arch-simplify-03-results.json). R1.4E PAUSED, B06 OPEN, FINAL-05 OPEN, G1 BLOCKED.

DEC-565 B APPROVED (2026-12-03). [Raport ARCH-SIMPLIFY-04B](docs/79-arch-simplify-04b.md). A04A-NEXT-GAME CLOSED w modelu specyfikacji. GAP-011 i B06 OPEN, R1.4E PAUSED, G1 BLOCKED.
