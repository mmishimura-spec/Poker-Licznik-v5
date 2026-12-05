# DEC-578 B — plan i macierz wpływu

DEC-578 — wariant B, APPROVED 2026-12-04. Operator odpowiada za poprawność zatwierdzanych danych; aplikacja za obliczenia, integralność, trwałość i odporność na awarie. Zatwierdzone fakty finansowe i wyniki są niezmienne. Wyłączyć RECORD_CORRECTION, PHYSICAL_CORRECTION, REPLACE, REMOVE, zmianę historycznej wartości/źródła i ponowne rozliczenie zakończonej gry. Zachować METADATA_ONLY, edycję szkiców, legalne anulowania, zwroty, wypłaty, wymiany, pełne recovery istniejących intentów, rzeczywiste kompensacje, kontrole i blokady. Recovery nie zmienia zakończonych faktów. CR05/06 bez dodatniej historycznej naprawy; CR03/04 tylko legalne recovery, CR08/09 i EMERGENCY zgodnie z DEC-574/575. Nieznana różnica blokuje, bez fikcji i automatycznego wyrównania. Zachować 19 tabel, 55 poleceń, 85 akcji, Wn/Ma, zero tolerancji, CAS, receipt, Web Locks, ROOT/LOCAL, pojemność, backup 3+1+2. Zastępuje DEC-576/577 oraz wyłącznie sprzeczne zakresy wcześniejszych decyzji. Zachować historię i 735 dowodów, bez nowych modeli formalnych. FINAL-A–D zastąpić SIMPLIFY-01–03; osobny odbiór etapów, bez merge i DEV-05.

Macierz JSON enumeruje wszystkie decyzje bazowe, wymagania, testy katalogowe i definicje aktywnego schematu. Klasyfikacja wstępna, nie audyt semantyczny. SIMPLIFY-01 musi rozstrzygnąć każdy wiersz, również KEEP_CANDIDATE, z referencją do normy i dowodu. Osobno zinwentaryzować 735 przypadków wykonawczych, testy Node/Chromium, kod, wszystkie dokumenty i fixtures. Nie utożsamiać katalogu z wykonaniami.

## Zakres
- 09/13/15/19/25/27/28/34/39/41/46/47/48/49/53/55/58/59/60/61/62/64/68/75/77/84, pozostałe dokumenty według rzeczywistych referencji. Historyczne raporty niezmienne.
- CORRECTION_START, DRAFT_SAVE_CORRECTION, CORRECTION_CANCEL, CORRECTION tylko metadane; CASH_CONTROL_RESOLVE, CHIP_CONTROL_RESOLVE, INTENT_* i RECOVERY_* bez obejścia. Pozostałe polecenia zachować.
- CorrectionMode, CorrectionDraft, CorrectionProposalV1, CorrectionParticipantProposal, FundingCorrectionProposal, FundingProvenance, EvidenceItemV1, CashControlEvidenceInput/Batch, OperationPayload: ograniczyć aktywny zapis; nie usuwać wspólnych dowodów. FUNDING_REMOVAL nie implementować. GameRevision/snapshot/hash zachować. Metadane nie zmieniają finansowego obrazu, uczestników, nominałów, sald ani ruchów. Zachować aktualne reguły CAS i ostatniej gry, chyba że osobno zatwierdzono zmianę.
- 19 tabel bez zmian; 85 akcji zachować, CORRECTION_* tylko metadane, LEDGER_REVERSAL_COMMITTED tylko nadal legalne zastosowania. Nie wyłączać kompensacji recovery.
- CR01/02/07 zachować, CR03/04 tylko istniejący intent, CR05/06 odmowa historycznej naprawy, CR08 DEC-575, CR09 DEC-574/562, CR10 blokada. Zero różnicy nie wystarcza bez legalnego dowodu i aktualnej kontroli.
- S08/14/21/24/25 dostosować, pozostałe zachować; G09 metadane i odmowy. G01–08/10–12 zachować. U01 metadane, U02 odmowy, U03 recovery, U04 mismatch, U05 restart/retry/CAS. Współdzielić istniejące dowody.
- DEV-01–03 nie cofać, selektywnie usunąć ścieżki FINAL-A, zachować poprawki wspólne. DEV-05–07 przekazać ograniczenia, nie implementować.

## Etapy
1. SIMPLIFY-01: pełna semantyczna macierz i kontrakty, bez implementacji biznesowej.
2. SIMPLIFY-02: implementacja i regresja ukierunkowana.
3. SIMPLIFY-03: pełny odbiór, raport i CI. G2 nieocenione.

Ryzyko: błąd operatora po FINAL może pozostawić blokadę bez legalnej naprawy. Nie obchodzić. Przed zawężeniem schematu potwierdzić DEC-555 także dla danych utworzonych od tej decyzji; nie resetować ani odrzucać po cichu istniejących danych. W razie rzeczywistych danych wymagających kompatybilności zgłosić bloker właścicielowi.

## Aktywna delta

Szczegóły wiążące dla zapisów, odczytów, odmów i generatora zawiera [86](86-dec-578-active-contract.md). S08, S14, S21, S24 i S25 stosują nakładkę DEC-578 w [katalogu 35](35-home-active-tests.json). Wcześniejsze kształty i wyniki pozostają dostępne jako dowody historyczne.


## Domknięcie 01

Potwierdzenie właściciela 2026-12-04 (DEC-555 / DEC-578 B): brak rzeczywistych danych użytkowych v5 wymagających zachowania; dane testowe można odtworzyć. Brama zgodności danych dla projektowania nowego schematu zostaje rozstrzygnięta na podstawie deklaracji właściciela, nie niezależnej inspekcji urządzeń. Nie wymaga się migracji starych wariantów korekt ani adapterów zgodności. Nie upoważnia to do automatycznego kasowania baz, resetowania danych, ignorowania nieznanych formatów ani zmiany kodu lub schematu w etapie 01. Zachować historyczne artefakty i odmowę nieobsługiwanych danych. Odtwarzanie fixtures wyłącznie w izolowanym TEST.
Obowiązuje tasks/DEV-04-SIMPLIFY-01-CLOSE.md. Pozostałe 841 pozycji wymagają rozstrzygnięcia semantycznego, nie automatycznego PASS.


## DEC-579 B2 — wspólny zakres obowiązujący

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.
Szczegóły: docs/87-dec-579-plan-confirmation.md. W razie konfliktu w zakresie potwierdzenia FULL obowiązuje DEC-579; pozostałe bramy zachowane.


## DEC-580 B1 — obowiązujące rozszerzenie DEC-578/579

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą bieżącego schematu, docelowo 56/86 po 02; historyczne dowody bez zmian.


## DEC-581 — obowiązujące doprecyzowanie

DEC-581 — APPROVED 2026-12-04. Bez progu 70%. Częściowy zwrot CHIP_REDEMPTION pozostawia uczestnika aktywnego. Pełny zwrot wszystkich własnych żetonów oznacza trwałe zakończenie uczestnictwa, bez ponownego dołączenia ani dokupienia w tej sesji. Przy co najmniej trzech aktywnych uczestnikach indywidualne rozliczenie, przy dwóch aktywnych żądanie pełnego zwrotu kieruje do standardowego GAME_SETTLEMENT przed jakimkolwiek fizycznym zwrotem. Zwrot ostatnich żetonów puli również kieruje do GAME_SETTLEMENT niezależnie od liczby aktywnych. Naturalna utrata żetonów nie kończy uczestnictwa. Zachować historię i wyniki wszystkich uczestników; status zakończenia atomowo z pełnym rozliczeniem, częściowy terminalny skutek przerwanego pełnego zwrotu pozostawia gracza aktywnego. Zachować DEC-578–580, pełne recovery, 19 tabel, docelowo 56 poleceń i 86 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Poprzednie propozycje DEC-581 (próg 70% i osobna ścieżka zerowej puli) nie zostały zatwierdzone i nie obowiązują.
Szczegóły: docs/89-dec-581-participant-exit.md. W zakresie wyjścia i routingu DEC-581 ma pierwszeństwo; wcześniejsze propozycje zerowego settlement nie są aktywną normą. Wspólny CLOSE podzielony na R1–R4, kolejny etap wyłącznie po odbiorze właściciela. Obecnie tylko R1. 


## DEC-582 B — obowiązujące doprecyzowanie

DEC-582 — wariant B, APPROVED 2026-12-05. Dobrowolne zakończenie uczestnictwa bez żetonów po jawnej deklaracji operatora decyzji gracza i zerowego posiadania. Naturalna utrata żetonów nie kończy udziału. Przy minimum trzech aktywnych atomowy EXITED bez księgowania, ruchów i fizycznego intentu; przy dwóch routing do standardowego COUNTING_START/GAME_SETTLEMENT przed zmianą statusu. Trwały dowód, audyt, receipt, CAS, idempotencja, autoryzacja, Web Locks, fencing, ROOT/LOCAL. Zakaz ponownego dołączenia i dokupienia, zachowanie historii i wyniku. AUTO backup operacyjny po trwałym wyjściu, bez zmiany chronionej kopii; odmowa GAME_CANCELLATION po takim wyjściu. Wykorzystać planowane CHIP_REDEMPTION bez dodatkowych tabel, poleceń i akcji względem 19/56/86; bez fikcyjnego dodatniego zwrotu. Zachować DEC-578–581, pełne recovery, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Kryteria R01–R06.
Szczegóły: docs/90-dec-582-exit-without-chips.md. DEC-582 ma pierwszeństwo dla wyjścia bez żetonów i blokady anulowania; dodatni zwrot nadal dotyczy fizycznej gałęzi. Raport R1 pozostaje historyczny. Obecnie tylko tasks/DEV-04-SIMPLIFY-01-CLOSE-R1-FINAL.md; dalsze etapy po odbiorze właściciela.
