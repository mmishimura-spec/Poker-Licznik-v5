# Specyfikacja silnika żetonów 1.1
DEC-069–082 zatwierdzone 2026-12-01. Dokument normatywny w zakresie zatwierdzonych decyzji; szczegóły oznaczone jako propozycje wymagają dopracowania.
- DEC-069: Pięć różnych nominałów konfigurowalnych.
- DEC-070: Hybrydowy algorytm z globalną optymalizacją w Web Workerze.
- DEC-071: Zrównoważony zestaw małych i średnich nominałów na start.
- DEC-072: Dokupienia: preferowanie większych nominałów, ręczna zmiana.
- DEC-073: Sprawiedliwe częściowe rozdanie po akceptacji; każdy uczestnik otrzymuje dodatnią wartość.
- DEC-074: Bez rejestracji przekazań między graczami wynikających z gry.
- DEC-075: Kategorie: dostępne, w grze, wyłączone, brakujące.
- DEC-076: historycznie uzasadnienie i inwentaryzacja; dopuszczenie rozliczenia zastąpione DEC-111.
- DEC-077: Niewyjaśniona różnica inwentaryzacyjna blokuje nową grę.
- DEC-078: Konfigurowalne ostrzeżenia per kolor.
- DEC-079: Częściowe przekazanie: odzyskanie według rzeczywistych ilości lub bezpieczne dokończenie.
- DEC-080: chipInventories; 17 tabel.
- DEC-081: 5 sekund na próbę, anulowanie i ponowienie.
- DEC-082: Minimum 95% pokrycia linii silnika żetonów.
## Konfiguracja
Pięć kolorów w konfiguracji początkowej. Wymaganie rozszerzalności zgłoszone przez użytkownika: model i algorytm operują na kolekcji kolorów o trwałych ID, bez zakodowanego wymiaru pięć. DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. Snapshoty historyczne pozostają niezmienne.
Nominały dodatnie całkowite grosze, ilości nieujemne całkowite, unikalne nominały w zestawie, stabilne ID kolorów. Kontrola bezpiecznych liczb i sum. Zmiany konfiguracji tylko READY/COMPLETED bez oczekujących operacji. Fizyczna liczba zmienia się udokumentowanym ruchem, nie edycją salda. Przykład 100 szt. każdego z 5/10/20/50/100 gr = 500 szt., 185 zł nominalnie, nie gotówka.
## Niezmienniki i ewidencja
Per kolor: całkowite = dostępne + w grze + wyłączone + brakujące. Brak ujemnych ilości. Tylko dostępne mogą być wydane. W aktywnej grze wartość żetonów w grze = GAME_POOL według zamrożonych nominałów. Nie śledzić przekazań między graczami wynikających z gry; gracz przy ruchu to odbiorca/oddający, nie bieżący stan jego posiadania. Wartość kasetki nie jest gotówką. Ruchy niezmienne; odwrócenia zamiast edycji. Stan wyliczany z ruchów, ewentualny cache sprawdzany.
## Kontrakt algorytmu
Wejście: ID uczestników, docelowe kwoty T_i, dostępny zapas s_c, nominały d_c, profil, rewizja, identyfikator konfiguracji. Wyjście: macierz nieujemnych całkowitych x_i,c, wartości A_i, reszty, pozostały zapas, status, rewizja i identyfikator wejścia. Dla każdego koloru suma x_i,c <= s_c; A_i = suma x_i,c*d_c <= T_i. Najpierw szukać A_i=T_i dla wszystkich. Przy częściowym starcie A_i>0 dla każdego, inaczej blokada startu. Maksymalizacja wydanej wartości i sprawiedliwość dla równych celów; hierarchia P0–P7 i miary według 20. Preferencje startowe: małe i średnie nominały, zrównoważenie, zapas na później; dokupienia: większe nominały, ręczna zmiana. Preferencje nie są twardymi ograniczeniami. Hybrydowe DP/przeszukiwanie i globalna optymalizacja w Web Workerze; nie zakładać, że greedy jest kompletny. Statusy według 20; timeout z poprawnym kandydatem oznacza niepotwierdzoną optymalność, nie dowód braku rozwiązania. Limit 5 s na próbę, anulowanie i ponowienie. Typowe cele proponowane: start 500 ms, dokupienie 200 ms, złożone 3 s; pomiar fizyczny. Powtarzalność dla identycznego wejścia i zakończonego wyszukiwania; timeout zależy od urządzenia, deterministyczne remisy i budżet pracy do dopracowania. Limit 12 aktywnych kolorów i zakres nominałów zatwierdzone; pozostałe granice techniczne według 20.
Podgląd nie zmienia danych. Ręczne i automatyczne propozycje walidować identycznie. Zmiana wejścia lub rewizji unieważnia podgląd. Przed fizycznym wydaniem trwały zamiar; po potwierdzeniu rzeczywistych ilości atomowy commit księgi, ruchów, stanu, rewizji i zamiaru. Ponowna walidacja CAS. Częściowy start wymaga akceptacji. Nadwyżka do rezerwy zgodnie z 13, bez zaokrąglania. Przy dokupieniu z rezerwy niewydana kwota pozostaje w rezerwie. Wymiana: równa wartość obu kierunków, dostępność kasetki i łącznej puli żetonów, potwierdzenie fizyczne, brak księgowania pieniężnego.
## Ruchy
INITIAL_STOCK, INITIAL_DEAL, REBUY_ISSUE, EXCHANGE_IN, EXCHANGE_OUT, PLAYER_REMOVAL_RETURN, SETTLEMENT_RETURN, CANCELLATION_RETURN, STOCK_ADD, STOCK_REMOVE, STOCK_DISABLE, STOCK_ENABLE, STOCK_MISSING, STOCK_FOUND, INVENTORY_ADJUSTMENT, REVERSAL. Każdy ruch: ID, operacja, źródło/cel, kolor, ilość dodatnia, nominał historyczny, wersja zestawu, czas, opcjonalne gameId/playerId/ledgerTransactionId, reversalOf, powód. Wymiana i operacje wielokolorowe grupowane atomowo. Nie usuwać ruchów po anulowaniu gry. Szczegóły referencji anulowanej sesji otwarte.
## Rozliczenie i inwentaryzacja
Podliczenie per gracz i kolor. DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED. Wartość i każdy kolor muszą być zgodne; udokumentować rzeczywiste ruchy naprawcze przed rozliczeniem. Zachować obserwacje i nie tworzyć fikcyjnych zwrotów.
Pełna inwentaryzacja poza grą: początkowa, na żądanie, po rozbieżności, zmianie zestawu, niepewnym przekazaniu, odtworzeniu i transferze. Liczyć per kolor i kategorię, nie tylko sumę. Przyczyny: błąd liczenia (przeliczyć), brak, odnalezienie, uszkodzenie, zakup, wycofanie, błąd ewidencji; nieznana przyczyna blokuje nową grę. Nie zmieniać sald pieniężnych na podstawie samego braku żetonu. Konfigurowalne progi per kolor, ostrzeżenia nie blokują poprawnego rozdania; 20% domyślny miękki próg (DEC-131).
## Korekta i odzyskiwanie
Korekta ostatniej gry: zmiana przypisania wyników bez fizycznego ruchu, błędne ruchy odwrócić i zaksięgować poprawne, rzeczywiste różnice przez inwentaryzację. Nie zmieniać uczestników/nominałów ani ponownie wydawać żetonów. Sprawdzić zależne późniejsze ruchy; blokada gdy nie można zachować spójności.
Trwały zamiar także dla ruchów bez gotówki. PREPARED po restarcie wymaga weryfikacji. Przy częściowym przekazaniu ustalić rzeczywiste ilości obu kierunków i rzeczywistą gotówkę; bezpiecznie dokończyć lub zatwierdzić faktyczne wydanie tylko jeśli wszystkie niezmienniki i reguły finansowe spełnione. Nie zatwierdzać nierównej wymiany; dokończyć lub fizycznie odwrócić różnicę po trwałym zapisie zamiaru. Niepewność blokuje finanse i ruchy. COMMITTED nigdy nie powtarzać. Protokół częściowej gotówki według 19.
## Model
19 tabel po DEC-096. chipInventories: id, chipSetId, chipSetVersion, expectedCounts, actualCounts, differences, status, reason, movementIds, createdAt, completedAt, revision. chipSets kolekcja kolorów i wersje, progi; chipMovements źródło/cel i powiązania; operationIntents planowane/rzeczywiste ruchy; gameRevisions snapshot; auditEvents rozbieżności. Indeksy do dopracowania.
## Testy
- CE01: 2 graczy.
- CE02: 12 graczy.
- CE03: różne kwoty.
- CE04: dokładne rozwiązanie referencyjne.
- CE05: udowodniona niewykonalność i alternatywa.
- CE06: timeout nie oznacza niewykonalności.
- CE07: brak koloru.
- CE08: pusty zapas blokuje start.
- CE09: ręczne przekroczenie zapasu blokuje.
- CE10: przekroczenie kwoty blokuje.
- CE11: częściowe wydanie zachowuje rezerwę.
- CE12: wielokrotne dokupienia.
- CE13: wymiana równej wartości.
- CE14: nierówna wymiana blokuje.
- CE15: stary podgląd unieważniony.
- CE16: zmiana nominałów w grze blokuje.
- CE17: zmiana poza grą nie zmienia historii.
- CE18: różne kolory: blokada rozliczenia do pełnego uzgodnienia i obowiązkowa inwentaryzacja.
- CE19: niezgodna wartość blokuje.
- CE20: zwrot bez duplikatu.
- CE21: anulowanie rozlicza zapas.
- CE22: usunięcie uczestnika rozlicza żetony.
- CE23: korekta bez ponownego fizycznego zwrotu.
- CE24: brakujące niedostępne.
- CE25: odnalezione dostępne.
- CE26: uszkodzone wyłączone.
- CE27: inwentaryzacja i ślad różnic.
- CE28: awaria wydania.
- CE29: awaria wymiany.
- CE30: losowe sekwencje i niezmienniki.
- CE31: overflow blokuje.
- CE32: deterministyczne rozstrzyganie remisów.
- CE33: F3 znane wykonalne rozdanie.
- CE34: F2 rozbieżność kolorów.
- CE35: częściowe przekazanie i restart.
- CE36: wydajność na trzech platformach.
Minimum 95% pokrycia linii silnika żetonów. Dodatkowy test projektowy rozszerzalności: syntetyczny szósty kolor, niezmienność historycznych snapshotów; funkcja UI zatwierdzona DEC-118. Testy niewykonane.

[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

Potwierdzona utrata poza grą: STOCK_MISSING bez wpływu na finanse. Przerwana wymiana: dokończenie lub odwrócenie, równa wartość. 
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. Hierarchia P0–P7, profile, statusy i cele wydajnościowe według 20; zastępują wcześniejsze propozycje.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

DEC-120 po korekcie: nominały całkowite 5–10000 gr włącznie; nie wymagają wielokrotności 5 gr. Precyzja księgi nadal 1 gr.

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
Procenty dziesiętne 0–100; pełne listy aktywnych kolorów, dodatnie ruchy. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

DEC-546–550 APPROVED. Obowiązujące doprecyzowania w [58](58-p1-final-approved-contracts.md) — START, ACTIVATE, bootstrap, ruchy i granica pojemności. Pozostałe warunki FINAL-02/03/04, GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


## DEC-580 B1 — obowiązujące rozszerzenie DEC-578/579

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą bieżącego schematu, docelowo 56/86 po 02; historyczne dowody bez zmian.


## Aktywna delta DEC-578–582

Przyszły CHIP_REDEMPTION_RETURN jest dodatnim ruchem IN_GAME → AVAILABLE per kolor. EXITED bez żetonów nie zmienia ewidencji kasetki. Rutynowe liczenie dotyczy aktywnych, migawka obejmuje wszystkich. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
