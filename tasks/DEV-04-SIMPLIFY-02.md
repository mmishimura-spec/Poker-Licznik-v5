# SIMPLIFY-02 — implementacja

Pracuj wyłącznie w PR #5 na codex/dev-04 po odrębnej zgodzie właściciela na wykonanie wskazanego podetapu. Obowiązują DEC-578–582. Przeczytaj AGENTS.md, [końcowy raport CLOSE](../docs/dev/DEV-04-SIMPLIFY-01-CLOSE-results.md), [macierz wpływu](../docs/traceability/dec-578-impact.json) i kontrakty 85–90. Raport CLOSE określa kryteria odbioru 02A (DEC-578), 02B (DEC-579) i 02C (DEC-580–582). Dozwolony przyrost 02C to jedno polecenie CHIP_REDEMPTION i jedna akcja CHIP_REDEMPTION_COMMITTED w ramach docelowych 19/56/86. Zachowaj historię i istniejące dowody, raportuj SHA, wyniki, ograniczenia i blokery. Bez nowych modeli formalnych, merge i DEV-05.

## 02A — DEC-578

**ACCEPTED** przez właściciela dla `ac33197b50c22614819a8d2813f107fa615c3a91`. Obowiązujące ograniczenia DEC-578 B pozostają w mocy.

Po odbiorze 01 i zgodzie na 02A zawęź schemat i generator Zod zgodnie z zatwierdzoną macierzą, bez niejawnej migracji. Wyłącz RECORD/PHYSICAL, REPLACE/REMOVE i ponowne rozliczenie we wszystkich wejściach, także dispatcher, intent i recovery. Odmowa przed PREPARED i zapisem finansowym. METADATA_ONLY zachowuje CAS/hash/receipt, niezmienny obraz finansowy i audyt. Zachowaj legalne anulowanie, FundingClosure, recovery częściowe, kompensacje, kontrole, pojemność i ROOT/LOCAL. Nie cofaj całego FINAL-A. Dostosuj istniejące testy U01–05, niezależne oczekiwania, rzeczywisty IndexedDB/Chromium, porównanie trwałego obrazu. Typecheck/lint/test/build TEST/PROD i katalog. Raportuj dokładne zmiany i wyniki, brak nowych modeli. Nie rozpoczynaj 03.


## 02B — DEC-579 B2

**ACCEPTED** przez właściciela dla `cbacb20dfd3ddc168c3b5bec1264fdaef3bbe3f9`.

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.
Szczegóły: docs/87-dec-579-plan-confirmation.md. W razie konfliktu w zakresie potwierdzenia FULL obowiązuje DEC-579; pozostałe bramy zachowane.
Po zatwierdzeniu 02A i udzieleniu zgody na 02B wdrożyć B2 zgodnie z zatwierdzonym planem wejść i P01–08, bez przebudowy trwałych obserwacji.


## 02C — DEC-580 B1, DEC-581 i DEC-582 B

**AUTHORIZED** w PR #5. SIMPLIFY-03 i DEV-05 wymagają odrębnej zgody.

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą bieżącego schematu, docelowo 56/86 po 02; historyczne dowody bez zmian.


## DEC-581 — obowiązujące doprecyzowanie

DEC-581 — APPROVED 2026-12-04. Bez progu 70%. Częściowy zwrot CHIP_REDEMPTION pozostawia uczestnika aktywnego. Pełny zwrot wszystkich własnych żetonów oznacza trwałe zakończenie uczestnictwa, bez ponownego dołączenia ani dokupienia w tej sesji. Przy co najmniej trzech aktywnych uczestnikach indywidualne rozliczenie, przy dwóch aktywnych żądanie pełnego zwrotu kieruje do standardowego GAME_SETTLEMENT przed jakimkolwiek fizycznym zwrotem. Zwrot ostatnich żetonów puli również kieruje do GAME_SETTLEMENT niezależnie od liczby aktywnych. Naturalna utrata żetonów nie kończy uczestnictwa. Zachować historię i wyniki wszystkich uczestników; status zakończenia atomowo z pełnym rozliczeniem, częściowy terminalny skutek przerwanego pełnego zwrotu pozostawia gracza aktywnego. Zachować DEC-578–580, pełne recovery, 19 tabel, docelowo 56 poleceń i 86 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Poprzednie propozycje DEC-581 (próg 70% i osobna ścieżka zerowej puli) nie zostały zatwierdzone i nie obowiązują.
Szczegóły: docs/89-dec-581-participant-exit.md. W zakresie wyjścia i routingu DEC-581 ma pierwszeństwo; wcześniejsze propozycje zerowego settlement nie są aktywną normą. Odbiór 02C wymaga zatwierdzenia 02B i odrębnej zgody właściciela.

## DEC-582 B w 02C

Stosuj [projekcję R1-FINAL](../docs/dev/DEV-04-CLOSE-R1-FINAL-results.md) dla EXIT_WITHOUT_CHIPS, rozłącznego dowodu EXITED, migawki, audytu i receipt NON_PHYSICAL. Przy dwóch aktywnych kieruj do standardowego liczenia przed zmianą statusu. Przy co najmniej trzech aktywnych jawne zerowe wyjście daje atomowy status, audyt i ROOT bez fizycznego intentu. Zachowaj odmowę anulowania oraz AUTO po stabilnym commicie i rewalidację wymaganych dowodów podczas DEV-05. Zapisy dla dodatniej gałęzi zachowują pełne recovery i zakres DEC-579–581.
