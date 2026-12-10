# Poker Licznik 5.0 — Home Edition

[AS07](docs/as07-cashbox-simplification.md) opisuje zmiany Kasetki i stan wdrożenia w PR #35.

[AS06-R2](docs/as06-writer-v2.md) określa zapis V2 z obowiązkowymi Web Locks oraz jawne przejście TEST z kopią konfiguracji.

[Instrukcja Vercel TEST](docs/VERCEL-TEST.md) obejmuje konfigurację jednego zatwierdzonego adresu. Wdrożenie i odbiór iPadOS wymagają etapu C.

[DEC-595](docs/93-dec-595-monetary-opening.md) określa pieniężny bilans otwarcia od zera albo z jedną historyczną grą. Ewidencja fizyczna żetonów jest odrębna.

[DEC-594 C1](docs/92-dec-594-pre-opening-configuration.md) rozdziela konfigurację graczy i żetonów od bilansu otwarcia. Odtworzenie istniejącej kopii jest dostępne w Ustawieniach przy pierwszym uruchomieniu.

[DEV-07](docs/dev/DEV-07-results.md) integruje interfejs i PWA po scaleniu DEV-06. Do prób lokalnych użyj `npm run dev`; powłokę offline sprawdzaj po `npm run build:test` przez `npm run preview:test`. Fizyczne urządzenie iPadOS jest częścią G2.

DEC-591–593 określają [solver od początku, bez checkpointu](docs/52-p1-solver-work-proof-validation.md) oraz poziomy A (pełny rygor danych, finansów i recovery), B (kontrola poprawności, granic i reprezentatywnych przypadków), C (główne scenariusze prezentacji). Obowiązkowe dowody formalne dotyczą integralności danych, bezpieczeństwa finansowego i recovery. Zachować dowody historyczne i wymagania krytyczne G2. DEV-06 w PR #7.
Projekt domowy, offline-first PWA, React/TypeScript/Dexie, jeden operator i podstawowe urządzenie mobilne. TEST i PROD odseparowane, dane PROD wyłącznie lokalnie. Implementacja autoryzowana. G1 READY; G2 NOT EVALUATED.

## Odbiór DEV-04

Właściciel zaakceptował DEV-04-SIMPLIFY-03 dla `007f8d54cfc8becc2e329b8db67ace993bbb7a5c` w PR #5. Odbiór obejmuje G01–G12, U01–U05, P01–P08, R01–R05 i R06A w zakresie DEV-04. P08 w części rzeczywistego restore oraz R06B pozostają OPEN w DEV-05. G1 READY. G2 NOT EVALUATED. PR #5 scalono po odrębnej zgodzie właściciela. Commit na main to `94ab02f83dc7e68d72e42b38d27c93a8a4ba2396`. Właściciel odebrał DEV-05A i DEC-584 B dla `8c8455e773641c6566728f37c55841826c54db23`. Właściciel odebrał DEV-05B-CLOSE w zakresie wykonanych dowodów. W PR #6 obowiązuje [DEV-05E i DEC-590](tasks/DEV-05.md).

## Uruchomienie DEV-01

Wymagane są Node z `.node-version` oraz Python 3.12. Zainstaluj zależności przez `npm ci` i uruchom `npm run dev`. Lokalna konfiguracja TEST używa `http://localhost:5173`. Polecenia kontroli, zakres kontraktów i wyniki są w [raporcie DEV-01](docs/dev/DEV-01-results.md).

## Zacznij tutaj
- [Bramy G1 i G2](docs/37-home-implementation-readiness.md)
- [Hierarchia specyfikacji i blokery](docs/36-home-consolidation.md)
- [Instrukcje Codex](AGENTS.md)
- [Decyzje i statusy](docs/traceability/decisions.json)
- [Aktywne oczekiwania 30 scenariuszy odbioru](docs/35-home-active-tests.json)
- [Dotychczasowy katalog testów](docs/35-home-active-tests.json)
- [RTM](docs/18-requirements-traceability-matrix.md)
- [Luki](docs/traceability/gaps.json)

595 wpisów w rejestrze decyzji, 18 tabel, 53 polecenia, 83 akcje w 23 typach audytu. Zachowano historię 621 ID testów, dotychczasowe modele i zapis 735 PASS. Mechanizm backupu to 2+1+1 w pełnym JSON NONE + SHA-256. DEC-590 stosuje RESTORE do obecnej i nowej instalacji. Jeden operator używa jednej aktywnej instalacji. Dane TEST i PROD są odseparowane. Publiczne repozytorium używa wyłącznie danych syntetycznych.


**Historyczna DEC-553** szczegółowo opisana w [66](docs/66-final-04-approved-funding-reconstruction.md) została zastąpiona przez DEC-562. Obowiązuje zakaz nowego finansowania bez wcześniejszego trwałego intentu.


Poniższe wpisy są historyczne; aktualny status określa dokument 84.

Historyczny projekt FINAL-05: [67](docs/67-final-05-semantic-close.md) — ścisły projekt wejścia DEC-553, macierz i rachunek parametryczny; pełna walidacja nadal OPEN. G1 BLOCKED.

## Historia przygotowania — FINAL-05
[Zadanie formalnej walidacji](tasks/FINAL-05-FORMAL-VALIDATION.md) — zatwierdzony wyjątek obejmuje wyłącznie narzędzia walidacyjne specyfikacji, testy i CI. [Konsolidacja 19 schematów](docs/68-final-05a-canonical-data-contracts.md) nie jest jeszcze zweryfikowanym SSOT. Pracować na osobnej gałęzi, PR do main bez automatycznego merge. GAP-001/002/011 OPEN; FINAL-05 OPEN; G1 BLOCKED. Implementacja aplikacji nadal zabroniona.

[Raport walidacji FINAL-05 i instrukcja odtworzenia](docs/69-final-05-validation-report.md). Wyniki modeli i schematów utrwalono w [raporcie maszynowym](docs/traceability/final-05-results.json).
DEC-554 A i DEC-555 B APPROVED (2026-12-02). [Kontynuacja PR #1](tasks/FINAL-05-CONTINUATION.md). GAP-001/002/011 OPEN, FINAL-05 OPEN, G1 BLOCKED.

DEC-556/557/558 B APPROVED (2026-12-03). [Formalizacja R1.4D](docs/75-final-05-r14d-durable-contracts.md) i jej wykonane testy są dostępne. Pełna walidacja R1.4E pozostaje otwarta. B06 OPEN, GAP-001/002/011 OPEN, FINAL-05 OPEN, G1 BLOCKED. W tamtym przebiegu zakres wynosił 19 tabel, 56 poleceń i 86 akcji audytowych. Historyczny zakres po ARCH-SIMPLIFY-03 wynosił 19 tabel, 55 poleceń i 85 akcji.

DEC-559–564 B. [Konsolidacja ARCH-SIMPLIFY-03](docs/77-arch-simplify-03.md) i [macierz](docs/traceability/arch-simplify-03-results.json). R1.4E PAUSED, B06 OPEN, FINAL-05 OPEN, G1 BLOCKED.

DEC-565 B APPROVED (2026-12-03). [Raport ARCH-SIMPLIFY-04B](docs/79-arch-simplify-04b.md). A04A-NEXT-GAME CLOSED w modelu specyfikacji. GAP-011 i B06 OPEN, R1.4E PAUSED, G1 BLOCKED.


DEC-566–572 APPROVED (2026-12-03). [Raport ARCH-SIMPLIFY-05B](docs/81b-arch-simplify-05b-validation-simplification.md) przyjmuje 30 scenariuszy, CAP-01–06 oraz dwie bramy. Wyniki końcowej konsolidacji i pozostałe warunki G1 opisuje [raport ARCH-SIMPLIFY-05C](docs/81c-arch-simplify-05c-consolidation.md). G1 oznacza gotowość do implementacji po osobnej zgodzie właściciela. G2 oznacza gotowość produkcyjną po testach aplikacji i przed odrębną zgodą na publikację. **R1.4E PAUSED · B06 OPEN · FINAL-05 OPEN · G1 BLOCKED.**

DEC-573 i DEC-574 B APPROVED. [G1-FINAL-CLOSE](docs/83-g1-final-close.md) rekomenduje **READY** do decyzji właściciela. Zapisany status **G1 BLOCKED** obowiązuje do jego akceptacji. Rozpoczęcie implementacji wymaga odrębnej zgody.

## Aktualna realizacja — 2026-12-04
2026-12-04: właściciel zatwierdził raport G1-FINAL-CLOSE, ograniczenia CR04 i EMERGENCY, G1 READY oraz odrębnie zezwolił na implementację. G2 NOT EVALUATED; publikacja PROD nieautoryzowana. GAP-001–014, B06 i FINAL-05 pozostają OPEN, R1.4E PAUSED. Historyczne statusy BLOCKED nie są bieżącą bramą.
- [Plan implementacji](docs/84-implementation-start.md)
- [Pierwszy pakiet DEV-01](tasks/DEV-01.md)

DEC-578 B obowiązuje dla Home Edition. Aktywne granice METADATA_ONLY, recovery, odmów i zgodności historycznej określa [kontrakt](docs/86-dec-578-active-contract.md). Stan wykonania etapów i kompletność analizy podaje [macierz wpływu](docs/traceability/dec-578-impact.json).
