# AGENTS.md — obowiązujące instrukcje Codex
Najpierw README i docs/36-home-consolidation.md, następnie decyzje i dokumenty domeny. G1 READY; implementacja autoryzowana przez właściciela 2026-12-04. Obowiązuje docs/84-implementation-start.md i tasks/DEV-01.md. Nie rozwiązuj niejasności reguł biznesowych samodzielnie. Rejestruj GAP. Nie używaj historycznych specyfikacji sprzecznych z Home (30–35). Zachowaj historię decyzji i testów.

## Niezmienne zasady
- Całkowite grosze, bezpieczna arytmetyka, podwójny zapis, niezmienna księga i korekty przez odwrócenie. DEC111/534: pełna zgodność wartości puli i każdego koloru względem zatwierdzonej ewidencji netto sesji, w tym zweryfikowanych ruchów recovery; zero tolerancji, brak bypass.
- Jeden nierozliczony zamiar, trwały plan przed fizycznym działaniem, brak automatycznego ponowienia. Atomowość, CAS, idempotencja, generacja, authorityEpoch i fencing. Fail closed przy konflikcie magazynów.
- Zod strict, jedno źródło kontraktów, V0–V6. DATA_INVALID bez resetu. 19 tabel logicznych, osobna gameParticipants (DEC-518).
- Backup HomeSnapshotV1, SHA256 payloadu, wyłącznie JSON NONE, bez kompresji i wyłącznie w stabilnym stanie, recoveryRevision, 3+1+2 wg DEC-572 i docs/30, obowiązkowy ponowny odczyt. Restore atomowy i nowa generacja z kontrolami fizycznymi.
- Transfer jednym plikiem, pięć stanów, RETIRED przed udostępnieniem; bez ECDSA/JWK/pakietów. Brak automatycznej reaktywacji. 24 typy audytu bez łańcucha hashy; ścisłe akcje i trwała historia.
- Solver i statystyki bez redukcji funkcjonalności. Offline-first, spójne wersje PWA, TEST osobny origin/baza, PROD lokalnie i tylko zainstalowana mobilna PWA. Nie publikuj prawdziwych danych.
- 30 nadrzędnych scenariuszy wg DEC-566, z zachowaniem historii katalogu i 735 dowodów modelowych. Zachować niezależne oracle, fixtures, fault injection, regresje v4, testy rzeczywiste na docelowym urządzeniu, minimum 95% linii krytycznych domen wg decyzji, wszystkie krytyczne gałęzie, zero Critical/High i niezależny audyt przed PROD. Nie deklaruj niewykonanych testów jako zaliczone. Nie zmieniaj GOLDEN bez zatwierdzenia.

## Kolejność
2026-12-04: właściciel zatwierdził raport G1-FINAL-CLOSE, ograniczenia CR04 i EMERGENCY, G1 READY oraz odrębnie zezwolił na implementację. G2 NOT EVALUATED; publikacja PROD nieautoryzowana. GAP-001–014, B06 i FINAL-05 pozostają OPEN, R1.4E PAUSED. Historyczne statusy BLOCKED nie są bieżącą bramą.
Realizuj pakiety DEV kolejno, z osobnymi odbiorami i PR bez automatycznego merge. Nie rozszerzaj zakresu. Przy krytycznej sprzeczności zatrzymaj dotknięty pakiet i zgłoś GAP. Nie zamykaj GAP bez dowodów. Historyczny wyjątek FINAL-05 dotyczył wyłącznie walidacji; nie ogranicza obecnej zgody na aplikację. Zachowaj narzędzia walidacyjne oddzielnie od aplikacji.

ARCH-SIMPLIFY-03: obowiązują [30](docs/30-home-backup-and-restore.md) i [77](docs/77-arch-simplify-03.md). Nierozliczone intenty odzyskuj lokalnie. Zakaz nowego finansowania bez wcześniejszego trwałego intentu. R1.4E PAUSED.

DEV-04-FINAL: DEC-575 B i DEC-576 C APPROVED. Obowiązuje tasks/DEV-04-FINAL.md w PR #5; CR08 dodatni zwrot wyłączony, legalne korekty istniejącego finansowania zachowane. Nie rozpoczynać DEV-05 przed odbiorem i merge przez właściciela.


DEC-577 B APPROVED. DEV-04-FINAL podzielony na A–D; uruchamiać wyłącznie etap wskazany przez właściciela. Zmiana aktywnego schematu REMOVE wyłącznie FINAL-C. PR #5 bez merge, DEV-05 wstrzymany.


## DEC-578 B — obowiązujące ograniczenie

DEC-578 — wariant B, APPROVED 2026-12-04. Operator odpowiada za poprawność zatwierdzanych danych; aplikacja za obliczenia, integralność, trwałość i odporność na awarie. Zatwierdzone fakty finansowe i wyniki są niezmienne. Wyłączyć RECORD_CORRECTION, PHYSICAL_CORRECTION, REPLACE, REMOVE, zmianę historycznej wartości/źródła i ponowne rozliczenie zakończonej gry. Zachować METADATA_ONLY, edycję szkiców, legalne anulowania, zwroty, wypłaty, wymiany, pełne recovery istniejących intentów, rzeczywiste kompensacje, kontrole i blokady. Recovery nie zmienia zakończonych faktów. CR05/06 bez dodatniej historycznej naprawy; CR03/04 tylko legalne recovery, CR08/09 i EMERGENCY zgodnie z DEC-574/575. Nieznana różnica blokuje, bez fikcji i automatycznego wyrównania. Zachować 19 tabel, 55 poleceń, 85 akcji, Wn/Ma, zero tolerancji, CAS, receipt, Web Locks, ROOT/LOCAL, pojemność, backup 3+1+2. Zastępuje DEC-576/577 oraz wyłącznie sprzeczne zakresy wcześniejszych decyzji. Zachować historię i 735 dowodów, bez nowych modeli formalnych. FINAL-A–D zastąpić SIMPLIFY-01–03; osobny odbiór etapów, bez merge i DEV-05.
Uruchamiać wyłącznie wskazany etap SIMPLIFY. Dotychczasowe FINAL-A–D zastąpione; nie wykonywać. Nie deklarować odbioru DEV-04 przed SIMPLIFY-03.


Potwierdzenie właściciela 2026-12-04 (DEC-555 / DEC-578 B): brak rzeczywistych danych użytkowych v5 wymagających zachowania; dane testowe można odtworzyć. Brama zgodności danych dla projektowania nowego schematu zostaje rozstrzygnięta na podstawie deklaracji właściciela, nie niezależnej inspekcji urządzeń. Nie wymaga się migracji starych wariantów korekt ani adapterów zgodności. Nie upoważnia to do automatycznego kasowania baz, resetowania danych, ignorowania nieznanych formatów ani zmiany kodu lub schematu w etapie 01. Zachować historyczne artefakty i odmowę nieobsługiwanych danych. Odtwarzanie fixtures wyłącznie w izolowanym TEST.
Aktualny etap DEV-04-SIMPLIFY-01-CLOSE; 02/03 i DEV-05 wstrzymane do odbioru. Bez merge.


## DEC-579 B2 — wspólny zakres obowiązujący

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.
Szczegóły: docs/87-dec-579-plan-confirmation.md. W razie konfliktu w zakresie potwierdzenia FULL obowiązuje DEC-579; pozostałe bramy zachowane.
