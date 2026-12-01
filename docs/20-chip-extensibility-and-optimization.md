# Rozszerzalność i optymalizacja silnika żetonów
DEC-118–136 zatwierdzone 2026-12-01.
- DEC-118: Dodawanie nowych kolorów od pierwszego PROD.
- DEC-119: Maksymalnie 12 aktywnych kolorów.
- DEC-120: Nominały 5–10000 groszy.
- DEC-121: Unikalne aktywne nominały.
- DEC-122: Archiwizacja z zachowaniem historii.
- DEC-123: Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych.
- DEC-124: Niezmienne wersje i migawki przypisane do gier.
- DEC-125: Korekta na oryginalnej wersji, blokada przy nieuzgadnialnych ruchach.
- DEC-126: Optymalizacja leksykograficzna P0–P7.
- DEC-127: Maksymalizacja najniższego stopnia realizacji, następnie łącznej wartości.
- DEC-128: Minimalizacja różnic struktury między graczami.
- DEC-129: START: konfigurowalne proporcje wartości 20/50/30.
- DEC-130: REBUY: minimalizacja liczby żetonów przy zachowaniu pełnej wartości.
- DEC-131: Miękkie progi konfigurowalne, domyślnie 20%.
- DEC-132: Częściowy wynik bez dowodu optymalności po ostrzeżeniu i akceptacji.
- DEC-133: Deterministyczne remisy z rotacją kolejności graczy między grami.
- DEC-134: Rozszerzenie istniejących struktur, 19 tabel.
- DEC-135: Cele wydajnościowe do weryfikacji testami.
- DEC-136: Wszystkie 48 CX i minimum 95% pokrycia linii silnika.
## Konfiguracja
DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych.
UUID koloru nie zmienia się przy zmianie nazwy, wyglądu lub nominału. Nazwy aktywne unikalne po normalizacji; rozróżnialna prezentacja także tekstem i nominałem. Brak sztywnego biznesowego limitu historii. Archiwizacja nie usuwa fizycznego stanu ani ruchów. Status konfiguracji niezależny od kategorii dostępne/w grze/wyłączone/brakujące; tylko aktywne i dostępne wydawane. Reaktywacja po inwentaryzacji i sprawdzeniu unikalności. Zmiana nominału wymaga inwentaryzacji i nie przelicza historii ani księgi. Dodanie/zakup fizycznych żetonów przez udokumentowany ruch, bez zmiany CASH, rezerw lub puli. Przykład 100 szt. każdego 5/10/20/50/100 gr = 500 szt., 185 zł; dodanie 50 szt. po 2 zł daje 550 szt., 285 zł nominalnie.
## Wersje i model
19 tabel. chipSets: id rekordu wersji, chipSetId stały, version, previousVersionId, colors, createdAt, changeReason, configurationHash. Definicja: colorId, displayName, displayColor, denominationCents, displayOrder, status, lowStockThreshold, createdAt, archivedAt. Zmiany definicji, kolejności, aktywacji i archiwizacji tworzą niezmienną wersję; zwykłe ruchy ilościowe nie tworzą wersji. Próg jako część konfiguracji; szczegóły zapisu progu do dopracowania. Stan z ruchów według trwałego colorId, nie sumować stanów snapshotów. games: identyfikator wersji i niezmienna migawka; zamrozić najpóźniej przed pierwszym finansowaniem/wydaniem w PREPARATION (doprecyzowanie techniczne, nie nowa decyzja). gameRevisions, chipMovements, chipInventories, operationIntents: dynamiczne kolekcje według colorId, historyczny nominał i wersja. settings: profile i limity; auditEvents: zmiany; backupHistory: walidacja wersji. Brak stałych kolumn kolorów. Przykład v1 pięć kolorów, v2 dodaje fiolet 2 zł, v3 biały 5 zł; stare gry zachowują v1/v2. Korekta używa oryginalnej migawki, nie zmienia uczestników ani nominałów; blokada gdy późniejsze ruchy lub konfiguracja uniemożliwiają uzgodnienie. Brak ponownego fizycznego wydania. Backup zachowuje wszystkie wersje i referencje.
## Ograniczenia ALG-001–012
x_i,c całkowite nieujemne, suma po graczach <= dostępny s_c, A_i=sum(x_i,c*d_c) <= T_i (finansowanie i limit startowy); każdy startujący A_i>0. T_i dodatnie dla startu. Wyłączone/brakujące niedostępne. Grosze całkowite, bezpieczne sumy, zamrożona wersja, reszta do rezerwy zgodnie z 13, niezależna walidacja, obliczenia bez mutacji, CAS i akceptacja przed zapisem. Nieosiągalna kwota nie jest zaokrąglana. NWD nominałów to tylko warunek konieczny, nie dowód wykonalności przy ograniczonym zapasie.
## Hierarchia START P0–P7
P0 wszystkie ograniczenia; P1 pełne finansowanie wszystkich jeśli wykonalne; P2 maksymalizuj min(A_i/T_i); P3 maksymalizuj sum A_i; P4 minimalizuj największą, następnie sumę różnic struktury; P5 dopasuj profil; P6 zachowaj zapas; P7 deterministyczne remisy. Porównuj leksykograficznie, bez pogarszania wyższego celu. Proporcje porównuj dokładnie, z ochroną przed overflow. Dla równych A_i miara D_ij=sum_c abs(x_i,c-x_j,c); dla różnych A_i porównuj udziały wartości poszczególnych nominałów. Dokładna agregacja miar mieszanych i normalizacja profilu do kontraktu technicznego. Przykład cele 10/5 zł, dostępne 12 zł: 8/4 daje min 80%, lepiej niż 10/2 (40%) i 7/5 (70%), jeśli nominały pozwalają. Globalny przykład zapas 1×50, 2×40, 1×30 gr; cele 80/50 gr: 2×40 dla A, 1×50 dla B, pozostaje 30 gr. Greedy 50+30 dla A uniemożliwia pełne B.
## Profile
START: konfigurowalne udziały wartości małe/średnie/duże 20/50/30; miękkie cele. Grupy sortowane po nominałach, podział na trzy możliwie równe grupy, reszta najpierw małe potem średnie (proponowane doprecyzowanie); 5=2/2/1, 7=3/2/2, 12=4/4/4. Dla 1–2 kolorów uproszczenie i normalizacja niepustych grup; dokładne przypisanie do dopracowania. Przykład 10 zł: 10×5+15×10+10×20+6×50+3×100 gr = 44 szt., 20/50/30. REBUY: najpierw pełna wartość, jeśli niemożliwa maksymalna osiągalna wartość, następnie minimalna liczba żetonów, zachowanie małych nominałów i miękkich progów, deterministyczne remisy. 20 zł: 20×1 zł, 10×2 zł lub 4×5 zł zależnie od zapasu. MANUAL: te same twarde ograniczenia, dopuszczalne odstępstwa od preferencji. Progi domyślnie 20% sprawnego fizycznego zapasu, indywidualnie konfigurowalne, nie blokują pełnego wydania; sposób zaokrąglenia i przeliczania po zmianie zapasu do dopracowania.
## Solver
Wejście: stabilne ID, cele, dostępne ilości, wersja, profil, rewizja, numer gry, wersja algorytmu. Wyjście: macierz, wartości, reszty, pozostały zapas, status, identyfikator wejścia i rewizja. Heurystyka początkowa, ograniczone DP, globalne przeszukiwanie w Workerze; greedy nie jest dowodem. Limit 5 s na próbę, anulowanie, ponowienie; nie materializować osobnego obiektu na żeton. Statusy: EXACT_OPTIMAL, EXACT_FEASIBLE, PARTIAL_OPTIMAL, PARTIAL_FEASIBLE, INFEASIBLE_PROVEN (brak jakiegokolwiek dopuszczalnego rozwiązania), TIMEOUT_UNKNOWN (brak kandydata i dowodu), CANCELLED, INVALID_INPUT, STALE_RESULT, ERROR. Dowód optymalności wymagany dla OPTIMAL; timeout nigdy nie jest dowodem niewykonalności. Częściowy poprawny kandydat bez dowodu po ostrzeżeniu i akceptacji, każdy startujący dodatni. Zakończone przeszukiwanie deterministyczne dla identycznego wejścia i wersji; rotacja kolejności według numeru gry; timeout może dać różne wyniki na różnych urządzeniach. Dokładny tie-break i budżet pracy do dopracowania. Niezależna walidacja, podgląd, CAS, trwały zamiar przed fizycznym przekazaniem, potwierdzenie i atomowy commit zgodnie z 13/14/19. Nieaktualny wynik odrzucić; anulowanie lub awaria obliczeń nie zmienia danych.
## Wydajność
Cele do pomiaru: typowy start <=500 ms, rebuy <=200 ms, złożony <=3 s, próba maks. 5 s, reakcja na anulowanie <=200 ms, UI bez blokowania, offline, 2–12 graczy, 1–12 aktywnych kolorów. Proponowany limit 100000 szt. na kolor; szczegółowe limity kwot, pamięci i definicje benchmarków do dopracowania. Nie są to wyniki pomiarów.
## Przypadki brzegowe
Zero zapasu pomijany; brak wszystkich blokuje start. 10,03 zł przy nominałach wielokrotności 5 gr: maksymalnie 10 zł, reszta do rezerwy jeśli osiągalne. Wystarczająca nominalna wartość kasetki nie gwarantuje wykonalności. Zmiana rewizji unieważnia podgląd. Nieznana różnica, oczekujący zamiar, aktywna gra lub korekta blokują konfigurację. Rozliczenie wymaga zgodności wartości i każdego koloru (DEC-111), także nowych kolorów. Brak obejścia blokad.
## Testy CX
- CX01: Inicjalizacja 5 kolorów.
- CX02: Dodanie szóstego bez migracji.
- CX03: Rozbudowa do 12.
- CX04: Blokada trzynastego aktywnego.
- CX05: Granice nominału 5–10000 gr: 0–4 i 10001 odrzucane, 5, 6 i 10000 akceptowane przy spełnieniu pozostałych reguł.
- CX06: Duplikat nominału blokowany.
- CX07: Duplikat nazwy blokowany.
- CX08: Trwałe ID.
- CX09: Zmiana nominału tworzy wersję.
- CX10: Historia niezmienna.
- CX11: Archiwizacja.
- CX12: Ponowna aktywacja.
- CX13: Blokada zmian w grze.
- CX14: Blokada zmian w korekcie.
- CX15: Blokada przy oczekującej operacji.
- CX16: Backup/restore 12 kolorów.
- CX17: Korekta starszej wersji.
- CX18: Inwentaryzacja rozszerzonego zestawu.
- CX19: Dokładne rozdanie 2 graczy.
- CX20: Dokładne rozdanie 12 graczy.
- CX21: Globalne rozwiązanie mimo porażki greedy.
- CX22: Sprawiedliwe częściowe rozdanie.
- CX23: Różne cele.
- CX24: Maksymalizacja minimum proporcji.
- CX25: Minimalizacja różnic struktury.
- CX26: Zero dla gracza blokuje start.
- CX27: Profil START.
- CX28: Profil REBUY.
- CX29: Poprawna ręczna zmiana.
- CX30: Niepoprawna ręczna zmiana odrzucona.
- CX31: Zapas poniżej progu.
- CX32: Brak małych nominałów.
- CX33: Nieosiągalna kwota.
- CX34: Jeden aktywny nominał.
- CX35: 12 nominałów.
- CX36: Porównanie z niezależnym pełnym przeszukiwaniem małych przypadków.
- CX37: Limit 5 s.
- CX38: Anulowanie.
- CX39: Ponowienie.
- CX40: Nieaktualna rewizja.
- CX41: Awaria Workera.
- CX42: Zamknięcie podczas obliczeń.
- CX43: Deterministyczność zakończonych obliczeń.
- CX44: Losowe konfiguracje.
- CX45: Overflow.
- CX46: Wydajność maksymalnej konfiguracji.
- CX47: Offline iPadOS/iOS/Android.
- CX48: Rozliczenie wszystkich kolorów zgodnie z DEC-111.
Minimum 95% pokrycia linii silnika, wszystkie CX obowiązkowe. Niezależny pełny oracle dla małych przypadków, testy losowe i fizyczne. Testy niewykonane.

DEC-120 po korekcie: nominały całkowite 5–10000 gr włącznie; nie wymagają wielokrotności 5 gr. Precyzja księgi nadal 1 gr.

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
DEC-253: procenty dziesiętne, np. 20.5, nie punkty bazowe. Dokładne ułamki, ceil i normalizacja. Szczegóły: [25](25-nested-data-contracts-and-validation.md).
