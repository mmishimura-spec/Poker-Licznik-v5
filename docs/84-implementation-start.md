# 84 — Akceptacja G1 i plan implementacji

DEC-591–593 określają [solver od początku, bez checkpointu](52-p1-solver-work-proof-validation.md) oraz poziomy A (pełny rygor danych, finansów i recovery), B (kontrola poprawności, granic i reprezentatywnych przypadków), C (główne scenariusze prezentacji). Obowiązkowe dowody formalne dotyczą integralności danych, bezpieczeństwa finansowego i recovery. Zachować dowody historyczne i wymagania krytyczne G2. Stosować poziomy także w DEV-07 i G2. Benchmarki urządzenia docelowego wykonywać w G2.

2026-12-04: właściciel zatwierdził raport G1-FINAL-CLOSE, ograniczenia CR04 i EMERGENCY, G1 READY oraz odrębnie zezwolił na implementację. G2 NOT EVALUATED; publikacja PROD nieautoryzowana. GAP-001–014, B06 i FINAL-05 pozostają OPEN, R1.4E PAUSED. Historyczne statusy BLOCKED nie są bieżącą bramą.

Źródło: raport 83 i macierz g1-final-results.json w c264bf38ab006fe32860e52f7a0ea21e56090ee0. Zachować je jako historyczny zapis odbioru, nie przepisywać wyników. Rejestr zawiera 574 wpisy (w tym historyczne statusy), 19 tabel, 55 poleceń, 85 akcji audytowych w 24 typach. CR04 bez intentu odmawia; EMERGENCY import do RECOVERY_PENDING bez aktywacji finansowej. W historycznym zakresie G1 obowiązywał również planowany TRANSFER, wycofany później przez DEC-590.

## Pakiety

| Pakiet | Zakres | Warunek odbioru |
|---|---|---|
| DEV-01 | Fundament React/TypeScript, ścisłe kontrakty Zod, CI, konfiguracja TEST/PROD | Build, typecheck, lint, testy kontraktów, izolacja konfiguracji, jawne mapowanie aktywnych źródeł |
| DEV-02 | Dexie/IndexedDB, 19 tabel, CAS, authority, Web Locks, receipt | Rzeczywiste transakcje, rollback, konflikt kart, replay i restart |
| DEV-03 | Księga i żetony | Niezależne rachunki, całkowite grosze, podwójny zapis, per właściciel i kolor |
| DEV-04 | Cykl gry, rozliczenie, korekty i recovery | Trwały intent, FULL/PARTIAL/NONE/UNKNOWN, przerwania i odmowy DEC-573 |
| [DEV-05](../tasks/DEV-05.md) | A: plik i historia, B: AUTO i rotacja 2+1+1, STANDARD na obecnym i nowym urządzeniu, EMERGENCY, integracja DEC-590 | P08 restore i R06B OPEN, ochrona gałęzi, DEC-574, DEC-583 B, CAP-01–06. Wymaga odrębnej autoryzacji |
| DEV-06 | Solver, statystyki i raportowanie | Niezależne F3, zgodność z księgą i wyniki po RESTORE, zatwierdzone KPI i wykresy |
| DEV-07 | UI, PWA i integracja | Offline, restart, aktualizacje, izolacja TEST/PROD, import RESTORE i instrukcja jednej aktywnej instalacji |
| G2 | Odbiór rzeczywistej aplikacji | S01–S30 z aktywnym doprecyzowaniem DEC-590, 17 regresji v4, niezależny audyt, 95% linii krytycznych domen, wszystkie krytyczne gałęzie, zero Critical/High |

Każdy pakiet ma raport wykonania, dowody testów, zmiany RTM/GAP i PR do przeglądu. Testy podczas budowy, nie odkładać wszystkich do G2. Nie rozbudowywać modeli formalnych. Nie publikować PROD bez odrębnej zgody. Pierwszy pakiet: [DEV-01](../tasks/DEV-01.md). Po przeglądzie i merge specyfikacji PR #1 rozpocząć osobną gałąź codex/dev-01 od zaakceptowanego main; bez automatycznego merge.
