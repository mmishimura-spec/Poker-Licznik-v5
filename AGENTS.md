# AGENTS.md — obowiązujące instrukcje Codex

**AS06-R2.** Właściciel autoryzował implementację AS06-D01–07 w Issue #20. D03 C i D06 C wymagają rzeczywistych Web Locks bez fallbacku zapisu. D07 B dopuszcza wyłącznie jawne przejście pustego finansowo TEST z kopią konfiguracji. [Kontrakt V2](docs/as06-writer-v2.md).

**AS06-D03 C / D06 C / D07 B (APPROVED 2026-12-08).** W docelowym kontrakcie wszystkie zapisy i konfliktujące skutki plikowe/cache wymagają wspólnego rzeczywistego Web Lock; brak API = odmowa, bez fallbacku. Zastępuje fallback DEC-162/496/529 tylko w tym zakresie (obowiązkowa wyłączność ROOT/LOCAL pozostaje). Jednorazowy TEST V1→V2 przez zweryfikowany eksport, kontrolowane odcięcie V1, czystą instalację i restore; bez mostu i bez automatycznego kasowania. Warunki odbioru i ograniczenia: [GAP-CLOSE](coordination/reports/chatgpt/ARCH-SIMPLIFY-06-GAP-CLOSE.md). Historyczne dowody bez zmian; R2/R3 odebrane warunkowo (PR #31/#32), TEST V2 na iPadzie: Web Locks online/offline 12/12 PASS, C3 NOT RUN. UI-02B zakończony (PR #33); UI-02C wg [raportu](coordination/reports/claude/UI-02C.md).

**GAP-AS07-01 wariant D (APPROVED 2026-12-10).** Brak obowiązku odczytu starszych backupów TEST i migracji nieistotnych danych testowych. Niekompatybilne kontrakty wersjonuj jawnie (schemat danych 3: `SESSION_SETTLED.inventoryId=null` w normalnej ścieżce AS07; obecnie schemat 4: `START_DEAL`, SIMPLIFY-UX), odmawiaj przed mutacją, odcinaj starszego klienta, czysta instalacja TEST tylko jawnie autoryzowana; bez automatycznego kasowania i współdziałania niekompatybilnych writerów. Nie dotyczy PROD ani pełnego backup/restore/recovery aktualnej wersji. [AS07](docs/as07-cashbox-simplification.md).

**SIMPLIFY-UX (APPROVED 2026-12-11, Issue #20).** Start gry jedną tabelą i jednym `START_DEAL` (trwały plan, jedno świadome potwierdzenie, atomowe księgowanie, recovery bez automatycznego powtórzenia). UX-23 R2: bez rutynowego liczenia gotówki przed/po grze; obowiązkowe przy inicjalizacji, przed aktywacją STANDARD restore, rozbieżności i nieznanym skutku. [SIMPLIFY-UX](docs/simplify-ux.md). TEST V7: nietknięty `START_DEAL` ma zawsze jedno potwierdzenie (świeżość widoku nie decyduje o wyniku). UI-02E wstrzymane.

[DEC-595](docs/93-dec-595-monetary-opening.md) określa pieniężny bilans otwarcia od zera albo z jedną historyczną grą. Ewidencja fizyczna żetonów jest odrębna.

[DEC-594 C1](docs/92-dec-594-pre-opening-configuration.md) dopuszcza wyłącznie podstawowe rekordy graczy i definicji żetonów przed bilansem. Zachowaj atomowy OPENING_BALANCE, odrębne liczenie fizyczne i pełne bramy RESTORE.

DEC-591–593 określają [solver od początku, bez checkpointu](docs/52-p1-solver-work-proof-validation.md) oraz poziomy A (pełny rygor danych, finansów i recovery), B (kontrola poprawności, granic i reprezentatywnych przypadków), C (główne scenariusze prezentacji). Obowiązkowe dowody formalne dotyczą integralności danych, bezpieczeństwa finansowego i recovery. Zachować dowody historyczne i wymagania krytyczne G2. DEV-06 w PR #7.
Najpierw README i docs/36-home-consolidation.md, następnie decyzje i dokumenty domeny. G1 READY; implementacja autoryzowana przez właściciela 2026-12-04. Obowiązuje docs/84-implementation-start.md i tasks/DEV-01.md. Nie rozwiązuj niejasności reguł biznesowych samodzielnie. Rejestruj GAP. Nie używaj historycznych specyfikacji sprzecznych z Home (30–35). Zachowaj historię decyzji i testów.

## Odbiór DEV-04

Właściciel zaakceptował DEV-04-SIMPLIFY-03 dla `007f8d54cfc8becc2e329b8db67ace993bbb7a5c` w PR #5. Odbiór obejmuje G01–G12, U01–U05, P01–P08, R01–R05 i R06A w zakresie DEV-04. P08 w części rzeczywistego restore oraz R06B pozostają OPEN w DEV-05. G1 READY. G2 NOT EVALUATED. PR #5 scalono po odrębnej zgodzie właściciela. Commit na main to `94ab02f83dc7e68d72e42b38d27c93a8a4ba2396`. Właściciel odebrał DEV-05A i DEC-584 B dla `8c8455e773641c6566728f37c55841826c54db23`. Właściciel odebrał DEV-05B-CLOSE w zakresie wykonanych dowodów. W PR #6 obowiązuje [DEV-05E i DEC-590](tasks/DEV-05.md).

## Niezmienne zasady
- Całkowite grosze, bezpieczna arytmetyka, podwójny zapis, niezmienna księga i korekty przez odwrócenie. DEC111/534: pełna zgodność wartości puli i każdego koloru względem zatwierdzonej ewidencji netto sesji, w tym zweryfikowanych ruchów recovery; zero tolerancji, brak bypass.
- Jeden nierozliczony zamiar, trwały plan przed fizycznym działaniem, brak automatycznego ponowienia. Atomowość, CAS, idempotencja, generacja, authorityEpoch i fencing. Fail closed przy konflikcie magazynów.
- Zod strict, jedno źródło kontraktów, V0–V6. DATA_INVALID bez resetu. 18 tabel logicznych, osobna gameParticipants (DEC-518).
- Backup HomeSnapshotV1, SHA256 payloadu, wyłącznie JSON NONE, bez kompresji i wyłącznie w stabilnym stanie, recoveryRevision, 2+1+1 wg DEC-585–587 i docs/30, obowiązkowy ponowny odczyt. Restore atomowy i nowa generacja z kontrolami fizycznymi.
- DEC-590 stosuje RESTORE na obecnym i nowym urządzeniu. Operator odpowiada za jedną aktywną instalację. Po utracie urządzenia użyj EMERGENCY z blokadą finansową. Zachowaj pełne kontrole fizyczne i utrwalone receipt.
- Solver i statystyki bez redukcji funkcjonalności. Offline-first, spójne wersje PWA, TEST osobny origin/baza, PROD lokalnie i tylko zainstalowana mobilna PWA. Nie publikuj prawdziwych danych.
- 30 nadrzędnych scenariuszy wg DEC-566, z zachowaniem historii katalogu i 735 dowodów modelowych. Zachować niezależne oracle, fixtures, fault injection, regresje v4, testy rzeczywiste na docelowym urządzeniu, minimum 95% linii krytycznych domen wg decyzji, wszystkie krytyczne gałęzie, zero Critical/High i niezależny audyt przed PROD. Nie deklaruj niewykonanych testów jako zaliczone. Nie zmieniaj GOLDEN bez zatwierdzenia.

## Metodologia DEV-05–07 i G2

DEC-584 B obowiązuje dla wspólnych mechanizmów technicznych. Utrzymuj jeden zestaw dowodów dla wspólnego mechanizmu. Stosuj klasy równoważności, parametryzację, współdzielone asercje i niezależne oracle. W kolejnych operacjach dokumentuj wykorzystane dowody i wykonuj próby różnic biznesowych lub wykonawczych. Współdziel fault injection, restart, retry, CAS, Web Locks, fencing, ROOT/LOCAL oraz preflight pojemności. Konsoliduj podczas pracy nad etapem dopiero po zapisaniu mapowania wszystkich istotnych asercji na dowody zastępcze. Zachowaj 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Bez nowych modeli formalnych i pełnej regresji formalnej poza polityką CI. Zachowaj pełne recovery, integralność finansową, ochronę danych i próg G2 z sekcji powyżej. [DEC-584](docs/09-project-decisions.md#dec-584-b--optymalizacja-metodologii-testowania) · [Grupy DEV-05](tasks/DEV-05.md#grupy-dowodów-b01b10)

DEC-589 doprecyzowuje DEC-584 i DEC-588. Konsoliduj równoważne testy podczas bieżącej implementacji. Współdziel asercje i parametryzuj. Usuwaj wyłącznie udowodnione duplikaty po zapisaniu mapy zachowanych wymagań, krytycznych gałęzi i niezależnych oracle. Cel 30–35% jest orientacyjny. W trakcie pracy uruchamiaj testy zmienianych i zależnych modułów. Pełna regresja na zakończenie głównego pakietu i według CI. Wykorzystuj poprawne wyniki bez powtórki, jeżeli zmiana nie wpływa na ich wynik. Szczegółowe logi analizuj przy błędach. Zachowaj historyczne dowody formalne. Raport do 200 słów, z wyjątkiem rzeczywistych blokerów. Optymalizacja odbywa się w ramach autoryzowanego pakietu. [DEC-589](docs/09-project-decisions.md#dec-589--redukcja-testów-i-zużycia-tokenów)

## Priorytety DEC-588

Priorytetem jest funkcjonalna aplikacja i całościowy odbiór G2. Zamroź architekturę i zachowaj DEC-584. P0 napraw natychmiast, P1 przed zależną funkcjonalnością, P2 wpisz do backlogu integracyjnego, P3 do utrzymaniowego. Dodatkowy etap CLOSE wymaga potwierdzonego P0/P1. DEV-05C i DEV-05D mają wspólny raport i przebieg CI. Przejdź do D po C, chyba że wystąpi rzeczywisty P0/P1 lub wymagana decyzja biznesowa.

## Kolejność
2026-12-04: właściciel zatwierdził raport G1-FINAL-CLOSE, ograniczenia CR04 i EMERGENCY, G1 READY oraz odrębnie zezwolił na implementację. G2 NOT EVALUATED; publikacja PROD nieautoryzowana. GAP-001–014, B06 i FINAL-05 pozostają OPEN, R1.4E PAUSED. Historyczne statusy BLOCKED nie są bieżącą bramą.
Realizuj pakiety DEV kolejno, z osobnymi odbiorami i PR bez automatycznego merge. Nie rozszerzaj zakresu. Przy krytycznej sprzeczności zatrzymaj dotknięty pakiet i zgłoś GAP. Nie zamykaj GAP bez dowodów. Historyczny wyjątek FINAL-05 dotyczył wyłącznie walidacji; nie ogranicza obecnej zgody na aplikację. Zachowaj narzędzia walidacyjne oddzielnie od aplikacji.

ARCH-SIMPLIFY-03: obowiązują [30](docs/30-home-backup-and-restore.md) i [77](docs/77-arch-simplify-03.md). Nierozliczone intenty odzyskuj lokalnie. Zakaz nowego finansowania bez wcześniejszego trwałego intentu. R1.4E PAUSED.

## Historia DEV-04

Poniższe wpisy dokumentują kolejne zatwierdzenia, wcześniejsze zakresy i etapy. Bieżący status określa sekcja „Odbiór DEV-04”.

DEV-04-FINAL: DEC-575 B i DEC-576 C APPROVED. Obowiązuje tasks/DEV-04-FINAL.md w PR #5; CR08 dodatni zwrot wyłączony, legalne korekty istniejącego finansowania zachowane. Nie rozpoczynać DEV-05 przed odbiorem i merge przez właściciela.


DEC-577 B APPROVED. DEV-04-FINAL podzielony na A–D; uruchamiać wyłącznie etap wskazany przez właściciela. Zmiana aktywnego schematu REMOVE wyłącznie FINAL-C. PR #5 bez merge, DEV-05 wstrzymany.


## DEC-578 B — obowiązujące ograniczenie

DEC-578 — wariant B, APPROVED 2026-12-04. Operator odpowiada za poprawność zatwierdzanych danych; aplikacja za obliczenia, integralność, trwałość i odporność na awarie. Zatwierdzone fakty finansowe i wyniki są niezmienne. Wyłączyć RECORD_CORRECTION, PHYSICAL_CORRECTION, REPLACE, REMOVE, zmianę historycznej wartości/źródła i ponowne rozliczenie zakończonej gry. Zachować METADATA_ONLY, edycję szkiców, legalne anulowania, zwroty, wypłaty, wymiany, pełne recovery istniejących intentów, rzeczywiste kompensacje, kontrole i blokady. Recovery nie zmienia zakończonych faktów. CR05/06 bez dodatniej historycznej naprawy; CR03/04 tylko legalne recovery, CR08/09 i EMERGENCY zgodnie z DEC-574/575. Nieznana różnica blokuje, bez fikcji i automatycznego wyrównania. Zachować 19 tabel, 55 poleceń, 85 akcji, Wn/Ma, zero tolerancji, CAS, receipt, Web Locks, ROOT/LOCAL, pojemność, backup 3+1+2. Zastępuje DEC-576/577 oraz wyłącznie sprzeczne zakresy wcześniejszych decyzji. Zachować historię i 735 dowodów, bez nowych modeli formalnych. FINAL-A–D zastąpić SIMPLIFY-01–03; osobny odbiór etapów, bez merge i DEV-05.
Uruchamiać wyłącznie wskazany etap SIMPLIFY. Dotychczasowe FINAL-A–D zastąpione; nie wykonywać. Nie deklarować odbioru DEV-04 przed SIMPLIFY-03.


Potwierdzenie właściciela 2026-12-04 (DEC-555 / DEC-578 B): brak rzeczywistych danych użytkowych v5 wymagających zachowania; dane testowe można odtworzyć. Brama zgodności danych dla projektowania nowego schematu zostaje rozstrzygnięta na podstawie deklaracji właściciela, nie niezależnej inspekcji urządzeń. Nie wymaga się migracji starych wariantów korekt ani adapterów zgodności. Nie upoważnia to do automatycznego kasowania baz, resetowania danych, ignorowania nieznanych formatów ani zmiany kodu lub schematu w etapie 01. Zachować historyczne artefakty i odmowę nieobsługiwanych danych. Odtwarzanie fixtures wyłącznie w izolowanym TEST.
Na etapie DEV-04-SIMPLIFY-01-CLOSE wykonanie 02/03 i DEV-05 było wstrzymane do odbioru.


## DEC-579 B2 — wspólny zakres obowiązujący

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.
Szczegóły: docs/87-dec-579-plan-confirmation.md. W razie konfliktu w zakresie potwierdzenia FULL obowiązuje DEC-579; pozostałe bramy zachowane.


## DEC-580 B1 — obowiązujące rozszerzenie DEC-578/579

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą schematu przed 02C. Odebrany stan to 56/86. Historyczne dowody zachowano.


## DEC-581 — obowiązujące doprecyzowanie

DEC-581 — APPROVED 2026-12-04. Bez progu 70%. Częściowy zwrot CHIP_REDEMPTION pozostawia uczestnika aktywnego. Pełny zwrot wszystkich własnych żetonów oznacza trwałe zakończenie uczestnictwa, bez ponownego dołączenia ani dokupienia w tej sesji. Przy co najmniej trzech aktywnych uczestnikach indywidualne rozliczenie, przy dwóch aktywnych żądanie pełnego zwrotu kieruje do standardowego GAME_SETTLEMENT przed jakimkolwiek fizycznym zwrotem. Zwrot ostatnich żetonów puli również kieruje do GAME_SETTLEMENT niezależnie od liczby aktywnych. Naturalna utrata żetonów nie kończy uczestnictwa. Zachować historię i wyniki wszystkich uczestników; status zakończenia atomowo z pełnym rozliczeniem, częściowy terminalny skutek przerwanego pełnego zwrotu pozostawia gracza aktywnego. Zachować DEC-578–580, pełne recovery, 19 tabel, docelowo 56 poleceń i 86 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Poprzednie propozycje DEC-581 (próg 70% i osobna ścieżka zerowej puli) nie zostały zatwierdzone i nie obowiązują.
Szczegóły: docs/89-dec-581-participant-exit.md. W zakresie wyjścia i routingu DEC-581 ma pierwszeństwo; wcześniejsze propozycje zerowego settlement nie są aktywną normą. Wspólny CLOSE podzielony na R1–R4, kolejny etap wyłącznie po odbiorze właściciela.


## DEC-582 B — obowiązujące doprecyzowanie

DEC-582 — wariant B, APPROVED 2026-12-05. Dobrowolne zakończenie uczestnictwa bez żetonów po jawnej deklaracji operatora decyzji gracza i zerowego posiadania. Naturalna utrata żetonów nie kończy udziału. Przy minimum trzech aktywnych atomowy EXITED bez księgowania, ruchów i fizycznego intentu; przy dwóch routing do standardowego COUNTING_START/GAME_SETTLEMENT przed zmianą statusu. Trwały dowód, audyt, receipt, CAS, idempotencja, autoryzacja, Web Locks, fencing, ROOT/LOCAL. Zakaz ponownego dołączenia i dokupienia, zachowanie historii i wyniku. AUTO backup operacyjny po trwałym wyjściu, bez zmiany chronionej kopii; odmowa GAME_CANCELLATION po takim wyjściu. Wykorzystać planowane CHIP_REDEMPTION bez dodatkowych tabel, poleceń i akcji względem 19/56/86; bez fikcyjnego dodatniego zwrotu. Zachować DEC-578–581, pełne recovery, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Kryteria R01–R06.
Szczegóły: docs/90-dec-582-exit-without-chips.md. DEC-582 ma pierwszeństwo dla wyjścia bez żetonów i blokady anulowania; dodatni zwrot nadal dotyczy fizycznej gałęzi. Raport R1 pozostaje historyczny. Rozstrzygnięcie utrwalono w tasks/DEV-04-SIMPLIFY-01-CLOSE-R1-FINAL.md.
