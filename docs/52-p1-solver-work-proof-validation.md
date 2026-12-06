# 52 — Aktywny kontrakt solvera i walidacji

DEC-591–593 obowiązują od 2026-12-06. Wcześniejszy kontrakt i dowody zachowano w commicie `e4e3dcf6`. Dokument ma pierwszeństwo przed wcześniejszymi opisami solvera, których dotyczy ta zmiana.

## 1. Wejście, cele i autoryzacja

SolverInputV1 pozostaje ścisłą unią START/REBUY z dokumentów 24 i 27. Budżet składa się z `maxTimeMs` i `maxMemoryBytes`, z granicami 5000 ms i 64 MiB. Wycofano pola `workUnitVersion` i `maxWorkUnits`. Domena `PL5:SOLVER_INPUT:1` obejmuje kanoniczną projekcję aktualnego wejścia, bez requestId, inputHash i budżetu. Gracze sortowani według UUID, kolory według nominału. Hashe ALLOCATION_PLAN i OPERATION_PLAN zachowują odrębne przeznaczenie. Dokładne ułamki P0–P7, kolejność REBUY, jawna akceptacja częściowego przydziału i niezależny oracle F3 obowiązują.

## 2. Próby, zasoby i odmowy

Jedna aktywna próba w Web Workerze, maksymalnie trzy ręczne próby na niezmienione wejście w kontekście Controller. SOLVE i CANCEL wiążą requestId i attemptId. Postęp jest ograniczony do 5 zdarzeń/s. Zakończenie, anulowanie, awaria lub watchdog kończą życie Workera. Każda kolejna próba tworzy nowy Worker i stan wyszukiwania. Brak checkpointu, tokenu i RESUME. Stare odpowiedzi i anulowane próby nie tworzą akceptowalnego wyniku.

Przed alokacją wyszukiwania porównać budżet z zachowawczą rezerwą zależną od wymiarów wejścia. Limit 12 × 12 ogranicza macierz, głębokość stosu i liczność wektorów. Wyszukiwanie przechowuje tylko bieżący stan i najlepszy kandydat. Zegar Workera przerywa kolejne porcje pracy, a niezależny watchdog kończy Worker, jeśli nie odpowiada. Limity rozmiaru wejścia i wyniku 64 KiB pozostają. Metryki przebiegu nie są pomiarem sterty JS ani rozliczeniem jednostek pracy.

Wyłącznie pełne przeszukanie po poprawnych odcięciach potwierdza optimum lub niewykonalność P0. Przerwanie czasowe może zwrócić dotychczasowy poprawny kandydat jako FEASIBLE, bez niego TIMEOUT_UNKNOWN. Brak budżetu na struktury wyszukiwania odmawia bez kandydata. Anulowanie unieważnia kandydat. Solver działa odczytowo.

## 3. Macierz niezależnej walidacji AV
Niezależna od implementacji wyszukiwania, wykonuje się na oryginalnym wejściu i aktualnym stanie domeny; nie ufa sumom ani hashom Workera. Wszystkie 20 istniejących kontroli:
| ID | Warunek odrzucenia |
|---|---|
| AV-01 | requestId/attemptId nie odpowiada aktywnemu, nieanulowanemu zadaniu |
| AV-02 | inputHash różny od niezależnie przeliczonego, zła wersja lub projekcja |
| AV-03 | databaseId/dataGenerationId/installationId niezgodne z bieżącym kontekstem |
| AV-04 | businessRevision/draftRevision lub właściwy szkic niezgodne; brak automatycznego rebase |
| AV-05 | chipSetVersionId lub zamrożone nominały niezgodne |
| AV-06 | brak/nadmiar gracza, niezgodna sesja lub liczba uczestników |
| AV-07 | brak/nadmiar koloru, nieaktywny kolor |
| AV-08 | powtórzone ID gracza/koloru w danym zbiorze |
| AV-09 | ilość niecałkowita, ujemna lub przekracza limit |
| AV-10 | suma wydań per kolor > aktualny dostępny zapas |
| AV-11 | wartość z iloczynów nominał*ilość różna od deklaracji |
| AV-12 | wartość > cel, niedozwolone finansowanie/rezerwa, limit startowy/puli; źródła z aktualnej księgi, nie Workera |
| AV-13 | START któregokolwiek gracza z A<=0; REBUY bez dodatniego wydania nie jest akceptowalny |
| AV-14 | unallocatedCents != target-allocated lub niespójne wartości per gracz |
| AV-15 | remainingStock != available-sum x, ujemny albo niespójny |
| AV-16 | overflow, niekanoniczny ułamek, niedozwolony typ lub przekroczenie limitu kontraktu |
| AV-17 | status nieakceptowalny lub niespójny z pełnością i obecnością kandydata; partial bez jawnej zgody przy akceptacji |
| AV-18 | niezależnie obliczony pełny wektor różny od deklarowanego, zła kolejność P7 |
| AV-19 | niespójne proof/status/termination/truncated/prefix/metryki; nie jest dowodem globalnego optimum |
| AV-20 | brak ACTIVE, niezgodny authorityEpoch/fencing, pending transition, aktywny konflikt recovery lub blokada domenowa |
Przy błędnym kontrakcie przed AV VALIDATION_FAILED/UNKNOWN_CONTRACT_VERSION wg 40; przy nieaktualności SOLVER_STALE_RESULT, przy niepoprawnym kandydacie SOLVER_INVALID_RESULT z właściwym AV-xx; przy uszkodzonej bazie DATA_INVALID z DBI, nie mylić z błędem solvera. Nie dodawać kodów. Manual bez solverStatus/proof nie jest zwolniony z kontroli P0 i finansów; kontrole dotyczące wiadomości/proof nie mają zastosowania, nie fabrykować danych. AV-20 i CAS ponownie wewnątrz transakcji akceptacji, bez oczekiwania na Worker/UI/crypto. ALLOCATION_ACCEPT pozostaje R i CAS lastWrite DEC-531; po akceptacji osobny trwały zamiar przed fizycznym wydaniem. Dokładne powiązanie ze szkicem, źródłem i planem fizycznym sprawdzić w P1-DATA/P1-FINAL.

## 4. Dowody

DEC-592 stosuje reprezentatywne klasy i granice do obliczeń solvera. Niezależny oracle F3, ponowne przeliczenie kandydata i transakcyjne wymuszenie finansów oraz CAS pozostają obowiązkowe. Pokrycie wszystkich historycznych wariantów SV i formalny dowód księgowania pracy wycofano zgodnie z DEC-591–593. Dowody na urządzeniu docelowym pozostają w G2.
