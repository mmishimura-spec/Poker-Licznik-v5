# 18 — Requirements Traceability Matrix (RTM)

**ARCH-SIMPLIFY-05B.** DEC-566–572 wprowadzają 30 nadrzędnych scenariuszy i dwie bramy 37. Historyczne liczności i G0–G5 poniżej dokumentują poprzednią metodę. 05C konsoliduje mapowanie z zachowaniem indywidualnych decyzji. [Zakres konsolidacji](81b-arch-simplify-05b-validation-simplification.md).
Status: zasady zatwierdzone DEC-309–328. Szczegółowe mapowanie niekompletne. 518 decyzji historycznych, 596 aktywnych ID i 28 wariantów, 621 historycznych, 19 tabel (DEC-518). Bez implementacji.
## 1–2. Cel i identyfikatory
Dwukierunkowe relacje wiele-do-wielu DEC → REQ → MOD → test → RF → AC → EVD → audyt. REQ, MOD, AC, EVD, GAP to identyfikatory dokumentacyjne, nie rekordy biznesowe. Zachować istniejące ID i DEC-137.
## 3. Moduły
- MOD-INIT: Inicjalizacja
- MOD-PLAYER: Gracze
- MOD-FIN: Księga
- MOD-GAME: Rozgrywka
- MOD-CHIP: Żetony
- MOD-SOL: Solver
- MOD-VAL: Walidator przydziałów
- MOD-CASH: Kasa
- MOD-COR: Korekty
- MOD-REC: Odzyskiwanie
- MOD-DB: Integralność
- MOD-CON: Kontrakty
- MOD-AUD: Audyt
- MOD-BK: Backup
- MOD-TR: Transfer
- MOD-MIG: Migracje
- MOD-CRY: Kryptografia
- MOD-LOCK: Współbieżność
- MOD-STAT: Statystyki
- MOD-EXP: Eksport
- MOD-SET: Ustawienia
- MOD-UI: Interfejs
- MOD-PWA: Offline i aktualizacje
- MOD-DEP: CI/CD
- MOD-QA: Kontrola jakości
## 4. Źródła
DEC-001–025: 01/02; 026–038: 03/05/10; 039–048: 06/07/08; 049–058: 13/15; 059–068: 14; 069–082: 17; 083–099: 16; 100–117: 19; 118–136: 20; 137–160: 21; 161–186: 22; 187–214: 23; 215–244: 24; 245–280: 25; 281–308: 26; 309–328: 18. Zachować historię i dokładny zakres zastąpienia (DEC-111 zastępuje 006/025/076 w zakresie dopuszczenia rozliczenia).
## 5. Struktura wymagania
requirementId, title, description, decisionRefs, sourceRefs, primaryModule, relatedModules, priority, riskLevel, testRefs, fixtureRefs, acceptanceRefs, verificationMethod, status, supersededBy, evidenceRefs.
## 6. Początkowa macierz finansowa (do weryfikacji)
| REQ | Nazwa | DEC | Testy | Fixtures |
|---|---|---|---|---|
| REQ-FIN-001 | Podwójny zapis | 037,049 | FT01,DI21,DI22 | RF-FIN-010 |
| REQ-FIN-002 | Bilans CASH | 050 | FT27,DI25 | RF-FIN-010 |
| REQ-FIN-003 | Finansowanie z rezerwy | 019,051 | FT04,FT05 | RF-FIN-001,RF-FIN-003 |
| REQ-FIN-004 | Nadwyżka w rezerwie | 020,051 | FT03,FT07 | RF-FIN-002,RF-FIN-004 |
| REQ-FIN-005 | Rebuy z rezerwy | 052 | FT08 | RF-FIN-005 |
| REQ-FIN-006 | Zakaz samodzielnej wpłaty | 053 | FT31 | RF-FIN-009 |
| REQ-FIN-007 | Wypłata w groszach | 004,138 | do przypisania (ST16 dotyczy statystyk) | RF-FIN-006,RF-FIN-016 |
| REQ-FIN-008 | Blokada nadmiernej wypłaty | 004 | FT12 | RF-FIN-007 |
| REQ-FIN-009 | Blokada wypłaty podczas gry | 005,024 | FT13,SM03 | RF-FIN-008 |
| REQ-FIN-010 | Zerowanie puli | 049,050 | FT10 | RF-FIN-010 |
| REQ-FIN-011 | Idempotencja | 148 | FT20,DI45,DI46 | RF-FIN-011,RF-FIN-012 |
| REQ-FIN-012 | Atomowość | 157 | FT21,DI37 | RF-FIN-015 |
| REQ-FIN-013 | Bezpieczna arytmetyka | 138,154 | FT22,DI18 | do przypisania (RF-FIN-017 dotyczy limitu) |
| REQ-FIN-014 | Niezmienność księgi | 149 | FT30,DI26 | RF-COR-001 |
| REQ-FIN-015 | Kontrola rewizji | 147 | FT23,DI41 | RF-FIN-013,RF-FIN-014 |
## 7. Krytyczne wymagania
| Reguła | DEC | Testy | Fixture |
|---|---|---|---|
| Kolory blokują rozliczenie |111|CE18 AR28 AR29 DI33 CX48|RF-CHIP-001|
| Brak automatycznego resetu |153|DI19 TR58|RF-PWA-008|
| Stara generacja blokowana |146–147|DI53 TR04|RF-BK-020|
| Bez ponownego pobrania gotówki |062,100–103|AR03 SM10|RF-REC-001|
| Źródło RETIRED przed aktywacją |166|TR09 TR26|RF-TR-001/006|
| Brak reaktywacji RETIRED |166–168|TR10|RF-TR-013|
| Korekta bez podwójnego wyniku |007,200|FT16 ST47|RF-COR-001|
| Brak mieszanych wersji |183|TR70 DR36|RF-PWA-003/004|
Każde stanowi samodzielną blokadę PROD. Mapowania początkowe, wymagają sprawdzenia semantycznego.
## 8–9. Ryzyko i weryfikacja
Critical: utrata/uszkodzenie danych; High: integralność/bezpieczeństwo; Medium: funkcjonalność; Low: ograniczony wpływ. Ryzyko wymagania odrębne od klasyfikacji błędu.
UNIT, INTEGRATION, E2E, PROPERTY, ORACLE, FAULT_INJECTION, SECURITY, BENCHMARK, PHYSICAL_DEVICE, INSPECTION, MANUAL.
## 10–11. Statusy i dowody
SPECIFIED → MAPPED → IMPLEMENTED → VERIFIED → AUDITED → ACCEPTED; BLOCKED, FAILED, SUPERSEDED. Dowód: test, fixture i jego wersja, commit, schemat, kontrakt, środowisko, data, wynik, wartości rzeczywiste, raport; dla urządzeń model/OS/przeglądarka. Zmiany wpływające na wymaganie unieważniają dowód. Brak dowodu nie oznacza zaliczenia.
## 12–13. Raportowanie i format
Dashboard: liczba decyzji, wykonane i zaliczone testy, moduły, kompletność RTM, gotowość PROD. Początkowo 0 wykonanych/zaliczonych, 0 implementacji. docs/traceability/{requirements,decisions,test-catalog,fixture-catalog,acceptance,gaps}.json. Poza IndexedDB. Katalogi do uzupełnienia; nie deklarować kompletności.
## 14. Kontrole
- RTM-I01: Decyzje bez przypisania lub uzasadnienia = 0.
- RTM-I02: Wymagania bez źródła = 0.
- RTM-I03: Wymagania bez modułu = 0.
- RTM-I04: Wymagania bez metody weryfikacji = 0.
- RTM-I05: Nieistniejące referencje = 0.
- RTM-I06: Duplikaty ID = 0.
- RTM-I07: Nierozstrzygnięte sprzeczności = 0.
- RTM-I08: Obowiązkowe testy bez mapowania = 0.
- RTM-I09: Krytyczne wymagania bez kryteriów odbioru = 0.
- RTM-I10: Niewykonane obowiązkowe testy przed PROD = 0.
- RTM-I11: Nieaktualne dowody przed PROD = 0.
- RTM-I12: Otwarte Critical/High przed PROD = 0.
Kontrole dokumentacji/procesu nie zwiększają liczby 621.
## 15. Bramy
G0 zatwierdzenie projektu; G1 gotowość implementacyjna wg DEC512–518 i dokumentu 37 (pełne mapowanie RTM, zamknięte kontrakty, audyt, plan; etapowe fixtures zgodnie z 516); G2 implementacja i integracja; G3 odbiór TEST (regresja, awarie, bezpieczeństwo, benchmarki); G4 niezależny audyt, fizyczne urządzenia, zero Critical/High; G5 jawna zgoda właściciela na PROD. Obecnie przed G1.
## 16. Luki
- GAP-001: Pełne schematy zagnieżdżone — OPEN.
- GAP-002: Kompletność atomowych aktualizacji recoveryRevision — OPEN.
- GAP-003: Kompletne wektory kryptograficzne — OPEN.
- GAP-004: Dokładny generator PCG32 — OPEN.
- GAP-005: Kompletne fixtures JSON — OPEN.
- GAP-006: Niezależna weryfikacja GOLDEN — OPEN.
- GAP-007: Szczegółowe mapowanie decyzji — OPEN.
- GAP-008: Semantyczne mapowanie 596 aktywnych ID i 28 wariantów — OPEN.
- GAP-009: Audyt spójności dokumentów — OPEN.
- GAP-010: Plan zadań Codex — OPEN.
- GAP-011: Bezpieczne zakończenie długiej gry przy limitach rekordów — OPEN.
- GAP-012: Wybór hostingu TEST/PROD — OPEN.
Zakaz samodzielnego zamykania luk przez nieudokumentowane założenia biznesowe. Weryfikacja obliczeń fixtures i dokładnych referencji pozostaje otwarta.
## 17. Decyzje
- DEC-309: Model RTM: dwukierunkowe powiązania decyzji, wymagań, modułów, testów, fixtures i dowodów.
- DEC-310: Identyfikatory: odrębne REQ, MOD, AC, EVD i GAP bez zmiany istniejących ID.
- DEC-311: 25 logicznych modułów odpowiedzialności.
- DEC-312: Relacje wiele-do-wielu.
- DEC-313: Obowiązkowe referencje do decyzji i dokumentacji.
- DEC-314: Zachowanie historii i jawny zakres zastąpienia decyzji.
- DEC-315: Wszystkie pola wymagania z rozdziału 5.
- DEC-316: Critical, High, Medium, Low.
- DEC-317: 11 metod weryfikacji z rozdziału 9.
- DEC-318: SPECIFIED–ACCEPTED oraz BLOCKED, FAILED, SUPERSEDED.
- DEC-319: Dowody związane z commitem i wersjami danych.
- DEC-320: Unieważnianie dowodów po zmianach wpływających na wymaganie.
- DEC-321: Markdown oraz katalogi JSON.
- DEC-322: Poza bazą produkcyjną, 19 tabel.
- DEC-323: 12 kontroli RTM-I01–RTM-I12.
- DEC-324: Dashboard postępu oparty na RTM.
- DEC-325: Sześć bram G0–G5.
- DEC-326: Jawny rejestr GAP i zakaz nieudokumentowanych założeń.
- DEC-327: 621 scenariuszy bez sztucznego zwiększania liczby.
- DEC-328: Zamknięcie wymaganych luk i audyt spójności przed implementacją.

## Korekty po audycie
Katalogi JSON istnieją, ale mapowania nie są kompletne. REQ-FIN-009: RF-FIN-008 sprawdza przygotowanie, nie aktywną grę. Nie uznawać za pełne pokrycie. GAP-013 i GAP-014 w gaps.json. G1 niezaliczona.

## Home Edition (28G)
Obowiązuje [36](36-home-consolidation.md), katalog 35-home-active-tests.json; roboczy indeks decyzji w traceability/decision-home-index.json. G1 BLOCKED. Historyczne liczby w sekcji decyzji pozostają historyczne. 22 rekordy/grupy wymagań, mapowanie niekompletne. Nie deklarować pokrycia.

## Aktualizacja gotowości
[37](37-home-implementation-readiness.md) obowiązuje. DEC511 pozostaje w mocy.

## Kontynuacja FINAL-05 — dowody modeli

| Decyzja | Reguła i zakres | Dowód wykonywalny |
|---|---|---|
| DEC-554 / FC-01–14 | Komplet zamknięć per uczestnik/sesja, źródło audytowe lub terminalny intent, jedna tożsamość w gałęzi | `test_continuation` sprawdza dowody, kontrolę powtórzeń i awarie transakcji. `test_retained` sprawdza rozmiar dwóch obrazów i aktualność kontroli. |
| DEC-555 / NC-I01, NC-I23 | Pierwsza baza bez fikcyjnej migracji, odrębne katalogi wersji i odrzucanie nieznanych trwałych kształtów | `test_continuation.VersionTests` sprawdza wszystkie 24 pola wersji i walidację pełnej kopii. Potwierdzenie właściciela zapisano w commicie `90842ae`. |
| DEC-550 / DBI-15, DBI-19 | Zatwierdzone krawędzie, dokładne odwrócenie i brak ujemnych ilości na końcu commita | `test_retained.RetainedTests.test_dec550_exact_movement_edges_and_reversal`. |
| DEC-551 | Rekonstrukcja i końcowe rozliczenie mają różne dowody i receipt | `test_retained.RetainedTests.test_dec551_audit_stages_require_batch_or_new_observation_and_terminal_receipt`. |

Źródło wyników sprawdzanych w CI i statusów 555 decyzji to [raport maszynowy](traceability/final-05-results.json). Zakres modeli i aktywnego katalogu są śledzone osobno. Szczegółowe mapowanie RTM pozostaje OPEN.

FINAL-05-R1.1 wiąże wykaz strukturalny GAP-001 z testem dla każdego z 19 rekordów, każdego osiągalnego typu i każdego indeksu unikalnego. Wybrane zagnieżdżone FK i klucze zbiorów mają osobne próby dodatnie i ujemne. Zakres i wyniki są w [raporcie R1.1](70-final-05-r1-validation-report.md) oraz [macierzy wykonania](traceability/final-05-r1-results.json).

## Dowody modelowe FINAL-05-R1.2

Macierz zawiera indywidualne źródła, decyzje, przypadki, wyniki i pozostałe warunki dla V0–V6, DBI, NC-I i FC. GAP-001 i pełne mapowanie katalogu pozostają OPEN. [Raport R1.2](71-final-05-r12-validation-report.md) · [Wyniki maszynowe](traceability/final-05-r1-invariant-coverage.json).

## ARCH-SIMPLIFY-03 — aktywny zakres i dowody

[Macierz po zatwierdzeniu](traceability/arch-simplify-03-results.json) wiąże decyzje i oba katalogi testów z zakresem KEEP/MODIFY/SUPERSEDE i KEEP/REWRITE/RETIRE. ARCH-SIMPLIFY-04 zawiera poziomy oraz oczekiwane dowody wykonawcze. Nie przenosić PASS dowodu historycznej obudowy, importu oczekującego intentu i rekonstrukcji bez intentu na aktywny wariant. [Obowiązujące kontrakty](77-arch-simplify-03.md). GAP-001–014 zachowują statusy.

[ARCH-SIMPLIFY-04A](78-arch-simplify-04a.md) wiąże DEC-560 z 12 ścieżkami zdarzeń, próbami trwałości i testami awarii. [Wykonywalne powiązania](traceability/arch-simplify-04a-results.json). Rozstrzygnięcie A04A-NEXT-GAME według DEC-565 B zweryfikowano w 04B. Statusy istniejących GAP bez zmian.


### ARCH-SIMPLIFY-04B

| Decyzje | Wymaganie | Dowód |
|---|---|---|
| DEC-560/565 | Obowiązek po rozliczeniu i odrębne dopuszczenie kolejnej gry | Nowy proces odtwarza projekcję z audytu, `backupHistory` i rzeczywistych bajtów. Przyjęty start z zachowanymi kontrolami i bramy dwóch bieżących kopii. |
| DEC-451/459/460/559 | Integralność NONE i rotacja 5+5 | Ścisły pełny plik, niezależne SHA-256, 5+1 i trwały dowód rotacji. Środowiska urządzeń nadal wymagają prób. |
| DEC-530/547 | Limity i rezerwa | Granice rzeczywistych bajtów, odmowa z brakującym obrazem, pomiary wybranych pełnych obrazów i osobny model zajętości. GAP-011 OPEN. |
| DEC-561/563/564 | Rozdzielenie diagnostyki od importu | Projekcja prywatności i odrzucenie przed MAIN we wszystkich trzech trybach. Pełny import w 04C. |

[Raport 04B](79-arch-simplify-04b.md) · [Macierz wykonań i 59 etykiet](traceability/arch-simplify-04b-results.json).


### ARCH-SIMPLIFY-04C.1

| Decyzje | Wymaganie | Wykonany dowód |
|---|---|---|
| DEC-536/537/538/561 | Wspólny import i trwałe etapy ROOT/LOCAL | Pięć pełnych cięć i dwa receipt, przejścia kolejnych magazynów i bezskuteczny retry. |
| DEC-529/548/561/563 | Wyłączność, CAS, poprzednia gałąź i bariery fizyczne | Zła generacja, epoch, fencing, rewizje, brak locka, konkurencyjny writer, zachowany plik ochronny i odmowy ACTIVATE. |
| DEC-530/547 | Pojemność etapowa | Pięć pełnych przykładów transition, 17/59 we wspólnej macierzy. Nieznana lub niedostateczna przestrzeń blokuje. GAP-011 OPEN. |

[Raport](80a-arch-simplify-04c1.md) · [Macierz przejść i pomiary](traceability/arch-simplify-04c1-results.json).


## Aktywna macierz po DEC-566–572

[Macierz 05C](traceability/arch-simplify-05c-results.json) wiąże indywidualne decyzje, klasy dowodów, scenariusze i braki. [Aktywny katalog](35-home-active-tests.json) ma 30 nadrzędnych scenariuszy i przypięte 17 regresji v4. Dawne listy testów pozostają źródłowymi przypadkami i wariantami, a dawne G0–G5 opisem historycznym. Mapowania kandydackie wymagają kontroli semantycznej. Istniejące wykonania modelu nie zaliczają G2. W obowiązującym zakresie REQ-HOM-DB dotyczy 19 tabel, a REQ-HOM-BK wyłącznie NONE i 3+1+2. Przy krytycznym REQ-FIN-009 trzeba zbadać odmowę w aktywnej grze w S04. Sama próba w PREPARATION jej nie pokrywa.


## DEV-01 — dowód strukturalny aplikacji

[Raport DEV-01](dev/DEV-01-results.md) wiąże aktywne źródła z wykonywalnymi kontraktami Zod dla 19 tabel, 55 poleceń i 85 akcji w 24 typach. Przypadki syntetyczne sprawdzają kształty danych (GAP-001), nazwy i warianty katalogu (GAP-007/008/013) oraz profile TEST/PROD (GAP-012). Semantyka, atomowość, rzeczywiste magazyny i izolacja wdrożeniowa pozostają do odpowiednich prób. Statusy GAP i kryteria G2 pozostają w rejestrze projektu.

## DEV-02 — dowód przeglądarkowy transakcji i uprawnień

[Raport DEV-02](dev/DEV-02-results.md) wiąże DB-01–10 z T01–T12 oraz rzeczywistymi próbami Dexie, IndexedDB i Web Locks w Chromium. Dowody uzupełniają GAP-001/002 w zakresie struktury, CAS, receipt, uprawnień, rollbacku i technicznych przejść ROOT/LOCAL. Granica preflight i kontrolowana awaria quota wspierają GAP-011, a odmowa pod złym originem GAP-012. Zakresy G2 i statusy GAP pozostają bez zmian.

## DEV-03 — kod finansowy i próby trwałości

[Raport DEV-03](dev/DEV-03-results.md) wiąże FIN-01–10 z F01–F12. Obliczenia księgi i żetonów mają niezależne oczekiwania liczbowe. Chromium potwierdza atomowy zapis korekty, odmowę przy podmienionym kolorze, wycofanie zapisu, CAS, receipt i ponowienie po restarcie. To dowody dla GAP-001/002 w granicach kodu finansowego oraz GAP-011 w zakresie aktualności preflight, rozmiaru partii i kontrolowanego błędu quota. Kryteria G2 i statusy GAP pozostają bez zmian.

## DEV-04 — aplikacyjne dowody cyklu gry i recovery

[Raport DEV-04](dev/DEV-04-results.md) wiąże GAME-01–10 i CAP-01–05 ze scenariuszami G01–G12. Dowody Chromium uzupełniają GAP-001/002 w zakresie działających handlerów i atomowego PREPARED/F, a GAP-011 w zakresie aktualnego preflight, odmowy i wznowienia po kontrolowanym błędzie quota. Warianty częściowe i brakujące dowody są jawnie wymienione w raporcie. Statusy GAP oraz odbiór G2 pozostają w rejestrze projektu.

DEV-04-CLOSE rozszerza dowody G06, G08 i G09 o trwałe kroki recovery i kompensację, zwrot bieżącego koszyka sesji po wymianie, formalnie rozdzielone źródła zamknięć i korekty zachowujące wcześniejszą historię. Próby dokumentują odmowę CR08 bez powiązania z właścicielem zewnętrznym i odróżniają G01/G11 aplikacyjne od odbioru docelowego środowiska. [Wyniki i granice dowodów](dev/DEV-04-results.md)

DEV-04-FINAL mapuje DEC-575 do odmów G03/DF-01 oraz DEC-576 do G09/DF-02–06. Odmowa zwrotu obcej gotówki zachowuje blokadę także przy wznowieniu. Ścieżki wymagające dalszych dowodów korekty pozostają otwarte. [Raport DEV-04](dev/DEV-04-results.md#dev-04-final--dec-575-i-dec-576)

## DEC-578 — obowiązująca delta Home

REQ-FIN-014 i REQ-FIN-015 obejmują odpowiednio niezmienność księgi i kontrolę rewizji, w tym zachowany METADATA_ONLY oraz odmowę ponownego rozliczenia. Stare dodatnie próby korekt finansowych mają znaczenie historyczne. Ich asercje atomowości, braku podwójnego skutku i trwałości obowiązują w legalnych ścieżkach. Powiązania i decyzję o wdrożeniu weryfikacji podają [kontrakt](86-dec-578-active-contract.md), [katalog](35-home-active-tests.json) i [macierz wpływu](traceability/dec-578-impact.json).


## Aktywna delta DEC-578–582

CLOSE-R2 mapuje wyłączenie korekt finansowych, deklarację FULL i rozłączne ścieżki zwrotu oraz EXITED na ścieżki implementacji. Wcześniejsze wyniki pozostają dowodami historycznymi. Przegląd asercji należy do odrębnego R3. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
