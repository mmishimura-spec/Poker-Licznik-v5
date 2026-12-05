# DEC-578 — aktywny kontrakt zapisu i plan SIMPLIFY-02

DEC-578 B obowiązuje dla Home Edition. Niniejsza delta ma pierwszeństwo przed opisami dodatniej korekty finansowej w dokumentach 09, 13, 15, 19, 25, 27, 28, 34, 39, 41, 46–49, 53, 55, 58–62, 64, 68, 75, 77 i 84 oraz programem wcześniejszych FINAL-A–D. Pozostałe warunki tych kontraktów obowiązują. Podział prac i decyzja właściciela pozostają w [85](85-dec-578-simplification.md).

## Zapis metadanych

Zachować obecną ścisłą kopertę polecenia, komplet identyfikatorów i reguły ostatniej zakończonej gry operacyjnej, braku zależności, authority, CAS, generation, epoch, fencing, receipt oraz hash rewizji bazowej. Zmiana dotyczy daty gry w obowiązującym przedziale dat i uzasadnienia w istniejącym audycie. Dane finansowe i rozliczone wyniki zachować dokładnie z poprzedniej migawki.

| Polecenie | Docelowy aktywny kontrakt |
|---|---|
| CORRECTION_START | Istniejące gameId, baseRevisionId, reason, mode równy METADATA_ONLY. Atomowy szkic i istniejący audyt. |
| DRAFT_SAVE_CORRECTION | Istniejący ścisły CorrectionDraft z correctionMode METADATA_ONLY, payloadSchemaVersion 1, niezmienionym baseGameRevisionId i baseSnapshotHash. Proposal ma gameDate typu Date lub null, participants dokładnie [], funding dokładnie []. reason typu T lub null. Zachować marker szkicu i CAS. |
| CORRECTION | Istniejące gameId, baseRevisionId, mode METADATA_ONLY, reason typu T, proposal identyczny ze szkicem. Nowa niezmienna rewizja z hashem, aktywna referencja z games, usunięcie szkicu, ROOT oraz CORRECTION_COMMITTED z jednym receipt. ledger.transactionIds, ledger.balanceChanges, chips.movementIds i chips.quantityChanges są puste. Identyczny retry zachowuje historyczny receipt. |
| CORRECTION_CANCEL | Istniejący identyfikator gry i powód. Usunięcie powiązanego szkicu metadanych, ROOT i istniejący audyt z CAS. |

Odrzucić RECORD_CORRECTION, PHYSICAL_CORRECTION, dowolne niepuste participants/funding, REPLACE/REMOVE i próby ponownego rozliczenia przed utworzeniem nowego planu, intentu, audytu sukcesu i przed jakąkolwiek mutacją. Błąd struktury używa istniejącego VALIDATION_FAILED. Zablokowana ścieżka rozbieżności używa istniejącej odmowy authority. Pozostawić dotychczasowe kody konfliktu CAS i generacji. Typowana odmowa korzysta z istniejącego CommandResultV1 bez nowego kodu ani receipt sukcesu.

## Rozbieżności, recovery i ochrona finansów

CR01 ponowne liczenie rzeczywistego błędu, CR02 odzyskanie istniejącego intentu i CR07 legalne uzupełnienie niedoboru pozostają. CR03/04 wyłącznie powiązane z istniejącym trwałym intentem i jego legalnym recovery. CR05/06 nie tworzą ewidencyjnej naprawy zakończonego wpisu. CR08 pozostaje odmową wg DEC-575. CR09 pozostaje ograniczone przez DEC-562/574, CR10 utrzymuje blokadę. Samo zero różnicy bez legalnej przyczyny i aktualnej pełnej kontroli nie upoważnia do FINAL_RECONCILED. CHIP_CONTROL_RESOLVE zachowuje ponowne liczenie, prawdziwe ruchy i granice DEC-558. Ścieżka kasowa lub magazynowa nie może modyfikować zatwierdzonego wyniku ani reaktywować zamkniętego źródła.

Zachować legalne anulowania i REFUND/KEEP w aktywnej sesji, wypłaty, wymiany, techniczne dokończenie istniejących intentów, PARTIAL/UNKNOWN, kompensację udokumentowanych skutków przed terminalnym rozliczeniem i trwałe receipt. Nie usuwać wspólnego silnika Wn/Ma, odwróceń wykorzystywanych legalnie, dowodów historycznych, blokad, 19 tabel, 55 poleceń, 85 akcji, backupu 3+1+2 ani reguł ROOT/LOCAL. LEDGER_REVERSAL_COMMITTED pozostaje w katalogu dla nadal legalnych zapisów i historii.

## Projekcja generatora i brama danych

W SIMPLIFY-02 rozdzielić dekodowanie istniejących rekordów od walidacji nowego zapisu. Na wejściu poleceń zawęzić CorrectionMode/CorrectionDraft/CorrectionProposalV1 jak wyżej. Publiczny dispatcher musi odmówić także poprawnemu strukturalnie starszemu wariantowi. Utrzymać rozpoznawanie terminalnego historycznego OperationPayload.CORRECTION, FundingProvenance.CORRECTED, LedgerTransactionType.CORRECTION, historycznych CashControlEvidenceBatch i akcji audytu, jeżeli istnieją odpowiednie dane. Nie dodawać FUNDING_REMOVAL. Historyczny receipt pozostaje dowodem wcześniejszego zapisu, bez ponownego skutku. Nie reinterpretować trybu starego nieterminalnego intentu korekty jako metadanych. W takim przypadku zachować obraz i blokadę do rozstrzygnięcia zgodności.

Przed zawężeniem trwałych rekordów właściciel musi potwierdzić stan rzeczywistych instalacji v5 od DEC-555. Potwierdzenie sprzed implementacji nie określa bazy po DEV-04. Potrzebny jest wynik inwentaryzacji wersji, korekcyjnych szkiców, intentów, rewizji, audytu i księgi lub jednoznaczne potwierdzenie ich braku. Status **BLOCKED** dla zmiany formatu. Obecny generator Python, graf JSON i Zod nadal przyjmują dotychczasowe warianty, a istniejący kod biznesowy realizuje część ścieżek FINAL-A. To przejściowa rozbieżność realizacji z aktywnym kontraktem. Zakres zmian i testów jest w [macierzy](traceability/dec-578-impact.json).


## Aktualizacja bramy danych — 2026-12-04

Potwierdzenie właściciela 2026-12-04 (DEC-555 / DEC-578 B): brak rzeczywistych danych użytkowych v5 wymagających zachowania; dane testowe można odtworzyć. Brama zgodności danych dla projektowania nowego schematu zostaje rozstrzygnięta na podstawie deklaracji właściciela, nie niezależnej inspekcji urządzeń. Nie wymaga się migracji starych wariantów korekt ani adapterów zgodności. Nie upoważnia to do automatycznego kasowania baz, resetowania danych, ignorowania nieznanych formatów ani zmiany kodu lub schematu w etapie 01. Zachować historyczne artefakty i odmowę nieobsługiwanych danych. Odtwarzanie fixtures wyłącznie w izolowanym TEST.
Powyższy wcześniejszy status BLOCKED dotyczący braku potwierdzenia właściciela jest zastąpiony tym ustaleniem. Plan zawężenia nadal wymaga odbioru 01 przed implementacją 02.


## DEC-579 B2 — wspólny zakres obowiązujący

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.
Szczegóły: docs/87-dec-579-plan-confirmation.md. W razie konfliktu w zakresie potwierdzenia FULL obowiązuje DEC-579; pozostałe bramy zachowane.


## DEC-580 B1 — obowiązujące rozszerzenie DEC-578/579

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą bieżącego schematu, docelowo 56/86 po 02; historyczne dowody bez zmian.

## Brama danych i plan po CLOSE

Potwierdzenie właściciela zapisane w AGENTS zamyka warunek projektowania wynikający z DEC-555. Wcześniejszy status BLOCKED dotyczący braku deklaracji już nie obowiązuje. Nie planować adapterów ani migracji dawnych wariantów. Zachować historyczne dowody i bezpieczną odmowę nieznanego formatu, bez resetu. Wspólny [raport CLOSE](dev/DEV-04-SIMPLIFY-01-CLOSE-results.md) wiąże tę normę z potwierdzeniem FULL i zwrotem żetonów.


## DEC-581 — obowiązujące doprecyzowanie

DEC-581 — APPROVED 2026-12-04. Bez progu 70%. Częściowy zwrot CHIP_REDEMPTION pozostawia uczestnika aktywnego. Pełny zwrot wszystkich własnych żetonów oznacza trwałe zakończenie uczestnictwa, bez ponownego dołączenia ani dokupienia w tej sesji. Przy co najmniej trzech aktywnych uczestnikach indywidualne rozliczenie, przy dwóch aktywnych żądanie pełnego zwrotu kieruje do standardowego GAME_SETTLEMENT przed jakimkolwiek fizycznym zwrotem. Zwrot ostatnich żetonów puli również kieruje do GAME_SETTLEMENT niezależnie od liczby aktywnych. Naturalna utrata żetonów nie kończy uczestnictwa. Zachować historię i wyniki wszystkich uczestników; status zakończenia atomowo z pełnym rozliczeniem, częściowy terminalny skutek przerwanego pełnego zwrotu pozostawia gracza aktywnego. Zachować DEC-578–580, pełne recovery, 19 tabel, docelowo 56 poleceń i 86 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Poprzednie propozycje DEC-581 (próg 70% i osobna ścieżka zerowej puli) nie zostały zatwierdzone i nie obowiązują.
Szczegóły: docs/89-dec-581-participant-exit.md. W zakresie wyjścia i routingu DEC-581 ma pierwszeństwo; wcześniejsze propozycje zerowego settlement nie są aktywną normą. Wspólny CLOSE podzielony na R1–R4, kolejny etap wyłącznie po odbiorze właściciela. Obecnie tylko R1. 


## DEC-582 B — obowiązujące doprecyzowanie

DEC-582 — wariant B, APPROVED 2026-12-05. Dobrowolne zakończenie uczestnictwa bez żetonów po jawnej deklaracji operatora decyzji gracza i zerowego posiadania. Naturalna utrata żetonów nie kończy udziału. Przy minimum trzech aktywnych atomowy EXITED bez księgowania, ruchów i fizycznego intentu; przy dwóch routing do standardowego COUNTING_START/GAME_SETTLEMENT przed zmianą statusu. Trwały dowód, audyt, receipt, CAS, idempotencja, autoryzacja, Web Locks, fencing, ROOT/LOCAL. Zakaz ponownego dołączenia i dokupienia, zachowanie historii i wyniku. AUTO backup operacyjny po trwałym wyjściu, bez zmiany chronionej kopii; odmowa GAME_CANCELLATION po takim wyjściu. Wykorzystać planowane CHIP_REDEMPTION bez dodatkowych tabel, poleceń i akcji względem 19/56/86; bez fikcyjnego dodatniego zwrotu. Zachować DEC-578–581, pełne recovery, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Kryteria R01–R06.
Szczegóły: docs/90-dec-582-exit-without-chips.md. DEC-582 ma pierwszeństwo dla wyjścia bez żetonów i blokady anulowania; dodatni zwrot nadal dotyczy fizycznej gałęzi. Raport R1 pozostaje historyczny. Obecnie tylko tasks/DEV-04-SIMPLIFY-01-CLOSE-R1-FINAL.md; dalsze etapy po odbiorze właściciela.
