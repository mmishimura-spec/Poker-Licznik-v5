# DEV-04 CLOSE-R3 — testy katalogowe i fixtures

Przegląd dokumentacyjny PR #5 wykonano na podstawie `8dc43dcee96d61a6940380bdbd9cbe6f1eee5a4a`, z decyzjami DEC-578–582 i zaakceptowanymi wynikami R1, R1-FINAL i R2. Główny rejestr pozostaje w [macierzy wpływu](../traceability/dec-578-impact.json). Każdy zmieniony wpis zawiera ID, oczekiwanie, klasyfikację, normę i grupę współdzielonego dowodu.

| Zakres przeglądu | BLOCKED przed | KEEP | RESTRICT | HISTORICAL | SUPERSEDED | BLOCKED po |
|---|---:|---:|---:|---:|---:|---:|
| Testy katalogowe | 482 | 388 | 61 | 18 | 15 | 0 |
| Fixtures | 93 | 68 | 22 | 1 | 2 | 0 |

KEEP zachowuje asercję w jej dotychczasowym zakresie. RESTRICT zachowuje użyteczną asercję z opisanym ograniczeniem. HISTORICAL zachowuje wycofany wynik i referencję. SUPERSEDED wskazuje obowiązujące oczekiwanie w miejsce wycofanego kontraktu. Statusy opisują klasyfikację, a dowody docelowe pozostają planowane.

## Współdzielone asercje

| Kryteria | Dowód bazowy | Oczekiwanie docelowe |
|---|---|---|
| U01–U02 | G09 i niezależne wektory historii | METADATA_ONLY zachowuje kwoty, projekcję i trwałą historię. Historyczną korektę finansową odrzucić przed zapisem. Dotychczasowy pozytywny G09 dokumentuje stan bazy sprzed wdrożenia DEC-578. |
| U03–U05 | G03–G06, G10, T05–T08 i formalne próby atomowości | Legalny trwały intent i jego kompensacja pozostają. Niewyjaśniona różnica blokuje finanse. Restart, CAS i receipt nie powtarzają skutku fizycznego ani zapisu. |
| P01–P03 | G02/G05, testy planu i zakresu CAS oraz walidacja ścisłych struktur | Jawne FULL tego planu lub kroku odtwarza dokładną obserwację. Obcy intent, krok, hash, generacja lub rewizja odmawiają. Bez deklaracji FULL nie zachodzi. |
| P04–P06 | G05/G06/G10 oraz awarie przed potwierdzeniem i po commicie | Zachować PARTIAL, NONE, UNKNOWN i rzeczywiste kroki. Po restarcie i utracie odpowiedzi ponowienie zwraca receipt bez kolejnego fizycznego działania, audytu ani zapisu księgi. |
| P07, R01–R02 | F03–F09, RF-FIN-010, RF-STAT-001 i oracle per kolor | Wspólny oracle kontroluje Wn/Ma, właściciela, pulę i każdy kolor. Zwrot zasila własną rezerwę, z niezmienionym CASH. Wielokrotne zwroty, ponowne wydanie i finalne żetony wchodzą do wyniku dokładnie raz. Wcześniejsze wyniki przypadku bez zwrotu pozostają ważnym wektorem bazowym. |
| R03–R05 | G07/G08, blokady G03 i konflikt/abort z T05–T08 | Przypadki dodatnie i zerowe stosują bramy z R1-FINAL. Przy 3+ jawne zerowe wyjście daje EXITED i jeden NON_PHYSICAL receipt bez ruchów, księgi ani intentu. Przy 2 lub ostatnich żetonach dodatniego zwrotu zachować routing zgodny z DEC-581–582. Częściowy terminalny skutek pełnego zwrotu zachowuje aktywność. Trwałe EXITED blokuje rejoin, REBUY i anulowanie. Odmowa i abort zachowują stan. |
| P08, R06 | 04B i 04C.2, w tym testy dokładnych bajtów, atomowego importu, nieaktualnych kopii i rewalidacji receipt | Stabilny commit uruchamia AUTO dokładnie raz. Awaria kopii nie cofa commitu; kopia końcowa jest poza rotacją. Restore rewaliduje ścieżkę dowodu EXITED, referencje audyt/receipt i blokadę anulowania. Fizyczny restore i trwałość docelowa pozostają do DEV-05. |

Grupy w macierzy wskazują wspólne kontrakty oraz istniejące próby bazowe. Powiązanie solvera, statystyk i testów środowiskowych oznacza wsparcie odpowiedniej asercji składowej. Zatwierdzony katalog nadal zawiera 30 nadrzędnych scenariuszy.

## Weryfikacja i odbiór

Lekka kontrola `python tools/spec-validation/validate.py --check-catalog` i `git diff --check` przeszły. Porównanie z bazą potwierdziło zachowanie wszystkich 621 testów katalogowych, 197 fixtures, 735 historycznych wyników modelowych, 244 wpisów testów aplikacji, 30 scenariuszy oraz 17 regresji v4. Docelowy inwentarz pozostaje 19 tabel, 56 poleceń, 86 akcji. R3 nie uruchamiał lokalnie pełnej regresji ani nie zmieniał aplikacji, schematów, generatora, testów lub danych fixtures.

Nie wykryto nowej decyzji biznesowej wymaganej do sklasyfikowania tych 575 pozycji. Wynik nie ustanawia PASS dla nowych asercji wykonawczych, nie domyka GAP i nie zmienia statusu G2. Dalsza realizacja po odbiorze właściciela.
