# ARCH-SIMPLIFY-05A — ocena ryzyka Home Edition

Ocena powstała dla HEAD `63613095845821b978dc29fd15e61b13c6dd53d4` na PR #1. Pobrany `main` `f450589e38cded0d6207e018f398998b6d8537fc` był jego przodkiem, z różnicą 0 commitów tylko na `main` i 22 tylko na gałęzi PR. Podstawą są zatwierdzone DEC-559–565 i **735 zaliczonych prób modelowych** z raportu 04C.2. Ocena pokrywa **14/14 GAP i 22/22 pozycji rejestru wymagań**, z osobną oceną pozostałych blokerów. Wnioski dotyczą kolejności dowodów. Obowiązujące kryteria odbioru i statusy zachowują moc. [Wyniki 04C.2](80b-arch-simplify-04c2.md) · [Kompletna macierz oceny](traceability/arch-simplify-05a-results.json)

**Przed kodem trzeba dowieść, że aplikacja umie odmówić bez zmiany zobowiązań i zakończyć już przyjęty skutek.** Największe ryzyko to utrata albo podwójny zapis zobowiązania, przedwczesne odblokowanie oraz brak miejsca po fizycznym skutku. Wiarygodność Web Locks, IndexedDB, quota i odzyskiwania na urządzeniu wymaga gotowego stosu i pozostaje warunkiem odbioru przed PROD. [Bramy gotowości](37-home-implementation-readiness.md) · [Rachunek rezerwy](65-final-04-capacity-proof.md)

## Skala

- **R1 — krytyczne.** Utrata, duplikacja lub niedozwolone przeniesienie zobowiązań, danych albo autoryzacji.
- **R2 — wysokie.** Poważna degradacja integralności, prywatności lub odtwarzania, z dostępną barierą lub inną możliwością wykrycia.
- **R3 — umiarkowane.** Odwracalne skutki lub istotna jakość narzędzi i dowodów.
- **R4 — niskie.** Powielenie pracy lub dług dokumentacyjny bez wpływu na niezmiennik.

Ryzyko dotyczy skutku błędu i możliwości wykrycia go w domowej instalacji offline. Numer G1 oznacza obowiązującą bramę gotowości, a „przed kodem modułu” oznacza niezależne krytyczne oczekiwania przed jego implementacją w ramach zatwierdzonego planu. Odbiór TEST i dowody urządzeń przed PROD pozostają odrębnymi warunkami. [RTM i bramy G0–G5](18-requirements-traceability-matrix.md)

## Wszystkie GAP

| GAP | Ryzyko i skutek | Istniejący dowód | Najmniejszy brakujący dowód i metoda | Kiedy |
|---|---|---|---|---|
| 001 | **R1** Błędne zobowiązanie albo dowód przeżywa startup/restore. | 19 ścisłych struktur, częściowe DBI/NC-I i pełne przykłady STANDARD. | Krytyczne powiązania źródła, wierzyciela i rewizji, check każdego koloru i odmowa przy braku dowodu. Mutacje referencji przy tej samej sumie. | Logika przed G1, integracja przed PROD. |
| 002 | **R1** Drugi skutek po retry, częściowy commit, dwie aktywne gałęzie. | Aktywne 55 poleceń i modelowe rollback, ROOT/LOCAL oraz STANDARD ACTIVATE. | Dla każdej odmiennej granicy skutku read/write set, B/R/T i receipt oraz próba przerwania i powtórzenia. | Kontrakt i model przed G1, rzeczywiste magazyny przed PROD. |
| 003 | **R2** Błędne bajty lub domena hasha uniemożliwiają rozpoznanie właściwej kopii lub planu. | Wektory NONE z Node, próby UTF-8 i NC-I14 dla wybranych projekcji. | Wektor z niezależnym oczekiwaniem dla każdej zachowanej domeny, w tym Unicode, kolejność i negatywny wektor krzyżowy. | Przed odbiorem modułu w TEST. |
| 004 | **R3** Losowy błąd nie daje się odtworzyć. | DEC-303 określa wersjonowany PCG32, seed i stream. | Niezależny ciąg referencyjny, próba granicy i powtórzenie z tym samym seed/stream. | Przed testami generatywnymi. |
| 005 | **R2** Brak wejścia lub oczekiwanego obrazu ukrywa błędny skutek albo rollback. | 197 wpisów fixture, wybrane wykonywane obrazy. | Pełne wejścia i wyjścia dla odmiennych klas finansowych/recovery i ich odmów, powiązane z oraklem. | Krytyczne oczekiwania przed kodem modułu, reszta w TEST. |
| 006 | **R1** GOLDEN powiela błąd walidatora i zatwierdza zły wynik. | Wybrane niezależne wektory i rachunki, brak potwierdzonego audytu GOLDEN. | Niezależny przegląd krytycznych oczekiwań i uzasadnienie różnic przed pierwszym kodem. | Krytyczne przed kodem modułu, pozostałe etapowo w TEST, niezależny odbiór przed PROD. |
| 007 | **R2** Zastąpiona decyzja wraca jako obowiązująca. | Indeks decyzji z historią, 6 PASS, 23 PARTIAL i 536 NOT_EVALUATED. | Pełne mapowanie aktywnych decyzji do obecnego kontraktu i dowodu, przegląd semantyczny według niezmienników. | Przed G1. |
| 008 | **R2** Raport ID maskuje niezbadaną gałąź bezpieczeństwa. | Aktywnych 589 ID i 25 wariantów, macierz dyspozycji i 621 historycznych ID. | Mapowanie każdego aktywnego wariantu do rzeczywistego oczekiwania, wraz z odmowami i udokumentowanym skutkiem. | Mapowanie przed G1, wykonanie modułowe w TEST. |
| 009 | **R2** Implementacja korzysta z nieaktualnego kontraktu krytycznego. | Home i decyzje 03 mają hierarchię, znane rozbieżności rejestrów pozostają. | Niezależny audyt aktywnych źródeł i supersession dla finansów, recovery, pojemności i importu. | Przed G1. |
| 010 | **R3** Prace zaczynają się bez krytycznej zależności lub odtwarzalnego odbioru. | P1–P4, roadmapa i bramy. | Powiązane małe pakiety z poprzednikami, bramą odbioru i właścicielem decyzji. | Przed G1. |
| 011 | **R1** Limit uniemożliwia zakończenie już wykonanego skutku fizycznego. | Limity formatu, 23/59 zmierzonych przykładów, 59/59 bezpiecznych odmów. | Górna granica obowiązkowych, skończonych alternatyw z konkretnego stanu oraz rezerwa zachowana po kolejnych commitach. Próby na granicy i po przerwaniu. | Logika przed G1, quota/ewikcja przed PROD. |
| 012 | **R2** Test i produkcja mieszają dane, origin lub wersję builda. | Kontrakt separacji i model odmowy obcego środowiska. | Osobne rzeczywiste originy, bazy i scope SW, próba braku migracji danych i zgodnego offline boot. | TEST przed próbami zdalnymi, PROD przed publikacją. |
| 013 | **R2** Dwa podobne opisy dzielą nazwę, lecz pomijają różny stan odmowy. | RTM wykazuje, że RF-FIN-008 dotyczy przygotowania zamiast aktywnej gry dla REQ-FIN-009. | Porównać wejście, skutek i odmowę przed współdzieleniem dowodu. Zachować odrębne oczekiwania. | Pełne mapowanie i krytyczne powiązania przed G1, kontrola modułowa do końca TEST. |
| 014 | **R2** Regresje v4 wracają przy nowszej bazie, awarii lub złym kolorze. | 17 przypadków z wcześniejszego audytu oraz wybrane analogi w R1 i 04C.2. | Niezależne oczekiwania i syntetyczne dane 17 regresji. Priorytet W2, D1, K4 i F2. | Krytyczne oczekiwania przed kodem modułu, wykonanie przed jego odbiorem. |

Macierz dopisuje dowody, minimalne próby i moment walidacji indywidualnie dla 15 wymagań finansowych oraz 7 wymagań Home. Powiązania źródłowe oznaczone `mappingVerified=false` pozostają kandydatami. R1 dla krytycznych scenariuszy v4 lub trybu TRANSFER pozostaje w mocy mimo R2 dla całego pakietu GAP-014. [Rejestr GAP](traceability/gaps.json) · [Rejestr wymagań](traceability/requirements.json) · [Szczegóły oceny](traceability/arch-simplify-05a-results.json)

## Pozostałe blokery

| Obszar | Klasyfikacja i minimalny brak |
|---|---|
| B04, B05, B06, 04D i wstrzymane R1.4E | **R1.** Jednoznaczność finansowania, granice wymian w częściowym i kompensowanym recovery, trwałe dowody po restarcie i przewozie oraz odmowa przy brakujących faktach. 04C.2 dowodzi transportu wybranych kompletnych obrazów STANDARD. |
| A04B-TERMINAL-IMAGES, A04C1-QUOTA, TERMINAL-IMAGES i FINAL-04-PROOF | **R1.** Jedna luka logiczna w różnych macierzach. Próbki pokazują, że przekroje da się zmierzyć. Rezerwa musi pokryć kompletną obowiązkową rodzinę danego stanu. |
| A04C1-V0-V6, SEMANTIC-COVERAGE, FINAL-01/02/03/06/07 | **R1.** Niezbadane aktywne kontrakty i warunkowe rodziny skutków. Decyzje dla FINAL-01 oraz FINAL-06/07 już istnieją. Przykład DBI-29 wymaga porównania obowiązkowego efektu i audytu, ponieważ pojedynczy obraz może nie odróżnić usuniętego commita od dopuszczalnej luki T. |
| A04-IMPORT, A04C1-MODES-FAULTS i 04C.3–05 | **R1.** RETIRED przed udostępnieniem, EMERGENCY z niepewnym skutkiem i trwałe granice failure/receipt pozostają niepełne. Testy parsera i STANDARD nadają się do ponownego użycia. |
| A04C1-DEVICE-LOCKS | **R1.** Dwie karty, rzeczywiste Web Locks i CAS IndexedDB muszą utrzymać wyłączność po przerwaniu. Dostępny model SQLite i blokada procesu tego nie dowodzą. |
| A04B-DEVICE-STORAGE, A04-POLICY, A04-FORMAT, A04-DEVICES, 04C.6 i 04E | **R2.** Retencja, UI, rzeczywiste pliki, RPO/RTO, pełny odbiór i niezależne świadectwa urządzeń. RPO mierzyć jako wiek ostatniej zweryfikowanej kopii poza urządzeniem lub liczbę późniejszych commitów. Techniczny FINAL i zwolnienie blokady po kontroli to osobne czasy. |
| A04-EFFECTS, FINAL-05 i G1 | **R1.** Odbiór zbiorczy wymaga domknięcia brakujących aktywnych dowodów finansów i rezerwy, RTM oraz zatwierdzonego audytu i planu. Każdy zachowuje dotychczasowy status. |
| RTM | **R2.** Pełne aktywne mapowanie decyzja–kontrakt–test–dowód. Powielony rejestr nie zastępuje niezależnej kontroli. |

B01 i B02 są rozstrzygnięte w kontraktach. W szczególności nie istnieje rzeczywisty adapter bazowy do testowania pozytywnej migracji v5. **B03 zachowuje regresję odmowy** po DEC-562. Pozytywna polityka źródła dla wycofanego nowego finansowania bez intentu nie blokuje aktywnego zakresu. A04A-NEXT-GAME pozostaje CLOSED według DEC-565 B. [Konsolidacja i B03–B06](77-arch-simplify-03.md) · [Inwarianty](traceability/final-05-r1-invariant-coverage.json) · [Macierz blokerów](traceability/arch-simplify-05a-results.json)

## Krytyczne reguły i granice wymagające rozstrzygającego dowodu

1. **Dowód istniejącego, pominiętego skutku kasowego.** DEC-551/562 zachowują legalną ewidencyjną korektę istniejących zobowiązań i wymagają rzeczywistego źródła oraz właściciela. Dwie zgodne kwoty i dwa nowe opisy mogą wskazywać tę samą wypłatę. W 04D potrzebny jest konkretny dopuszczony dowód tożsamości albo wykonana odmowa. Dopuszczenie pozytywnej ścieżki bez dostępnej podstawy wymagałoby decyzji właściciela. [Kontrakt kasowy](64-final-03-approved-cash-and-process-contracts.md) · [Wpływ DEC-562](77-arch-simplify-03.md)
2. **Indywidualne zobowiązania po katastroficznej utracie danych.** Dwa stany o tych samych sumach CASH i kolorach mogą mieć różnych wierzycieli. DEC-563 rozstrzyga wynik przy braku dowodu, czyli utrzymanie blokady. Otwarte jest wykazanie w 04C.4 i 04D, jakie istniejące dowody wystarczą w dodatniej ścieżce i jak odróżnić ją od nierozstrzygniętej. Nowy mechanizm rozliczania sporu wymagałby decyzji właściciela. [Transfer i EMERGENCY](31-home-device-transfer.md) · [DEC-563](09-project-decisions.md) · [Reguły aktywacji](58-p1-final-approved-contracts.md)

Brak dowodu dla powyższych przypadków jest przeszkodą dla pozytywnej ścieżki zapisu lub odblokowania. Utrzymanie odmowy wynika z istniejących decyzji. B04 i B05 wymagają uzupełnienia dowodu dla zachowanych reguł. RPO po utracie urządzenia zależy od wieku faktycznie zapisanej kopii zewnętrznej. Brak obietnicy stałej liczby utraconych commitów i brak globalnej gwarancji jednego urządzenia offline wynikają z przyjętej architektury. [RPO i ograniczenia offline](76-arch-simplify-01.md#rpo-rto-prywatność-i-poprawność-finansowa) · [Analiza aktywnego zakresu](77-arch-simplify-03.md)

## Co połączyć, a co sprawdzić później

- **Wspólne dowody.** Jeden wykonany przypadek może zasilać GAP-007, 008 i 013, jeśli potwierdza wszystkie odrębne oczekiwania. Wspólny parser NONE nie potrzebuje trzech implementacji testów, lecz wszystkie tryby potrzebują własnych dowodów autoryzacji i użycia wspólnej ścieżki. Identyczne granice formatu i set danych użyć ponownie w 04C.3–05. Zachować historię i warianty. [RTM](18-requirements-traceability-matrix.md) · [Wspólny import](80a-arch-simplify-04c1.md)
- **Praca nieproporcjonalna.** Osobne dodatnie próby PASSWORD, szyfrowania kopii, podpisanego transferu, łańcucha hashy audytu i pozytywnej rekonstrukcji bez intentu dotyczyłyby mechanizmów wycofanych. Pozostają odmowy i historia. Dla GAP-011 każda możliwa długość danych nie wymaga osobnego fixture, jeśli bezpieczny zakres wykaże dowód górnej granicy z próbami granicznymi. Sztuczna migracja DEC-555 nie dostarcza świadectwa. [Konsolidacja](77-arch-simplify-03.md) · [Pojemność](65-final-04-capacity-proof.md)
- **Próby zależne od technologii.** Finalne IndexedDB, Web Locks, zachowanie pickera i SW, quota, retencja po ewikcji, offline, RPO/RTO i awarie urządzenia wymagają działającej aplikacji na iPadOS, iOS i Android. Uzasadnia to ich wykonanie w TEST i przed PROD. Kontrakty, odmowa i rezerwa logiczna pozostają przed kodem. Pełny PCG32 przed generatywnymi, mniej krytyczne fixture i audyty semantyczne w terminie właściwego modułu. [Bramy i kryteria](37-home-implementation-readiness.md) · [Plan fixture](26-reference-test-fixtures.md)

## Rzeczywiste przeszkody przed implementacją

1. **P1 i bezpieczeństwo finansów.** Domknąć krytyczne semantyczne ścieżki GAP-001 i 002, trwałe dowody B04–B06, dodatnie podstawy zapisu i odblokowania tam, gdzie obowiązują, oraz bezpieczną odmowę w pozostałych przypadkach. Łączyć 04C.3–06 i 04D ze wspólną macierzą, zachowując R1.4E PAUSED.
2. **P1 i wykonalność zakończenia.** Dowieść GAP-011 dla dopuszczonych zobowiązań, w tym korekt, anulowania, częściowego recovery i ochrony poprzedniej gałęzi przy imporcie. Żadna próbka ani średnia quota nie może autoryzować nowego fizycznego skutku.
3. **P2–P4 i odbiór.** Uzupełnić semantyczny RTM GAP-007/008/013, niezależny audyt GAP-009 i wykonywalne pakiety GAP-010. Wyjaśnić m.in. pozostałe etykiety 596/28, PASSWORD i 18 tabel w rejestrach. 735 wykonanych testów modelowych nie przelicza się na liczbę zaakceptowanych ID katalogu.
4. **Przed właściwym kodem.** Przyjąć niezależne oczekiwania dla krytycznych fixture, GOLDEN i regresji, zgodnie z GAP-005/006/014. Uzyskać osobną zgodę właściciela wymaganą przez G1.

Pozostają aktualne kryteria PROD, w tym aktywny katalog, 95% krytycznych linii, wszystkie krytyczne gałęzie, fizyczne urządzenia, zero Critical/High oraz niezależny audyt i osobna zgoda. **GAP-001–014 OPEN · B06 OPEN · FINAL-05 OPEN · R1.4E PAUSED · G1 BLOCKED.** [Gotowość G1](37-home-implementation-readiness.md) · [Macierz wyników](traceability/arch-simplify-05a-results.json)
