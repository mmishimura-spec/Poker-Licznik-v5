# DEV-04 — Cykl rozgrywki, operacje fizyczne i recovery

Właściciel zaakceptował DEV-04-SIMPLIFY-03 dla `007f8d54cfc8becc2e329b8db67ace993bbb7a5c` w PR #5. Odbiór obejmuje G01–G12, U01–U05, P01–P08, R01–R05 i R06A w zakresie DEV-04. P08 w części rzeczywistego restore oraz R06B pozostają OPEN w DEV-05. G1 READY. G2 NOT EVALUATED. Aktywny inwentarz to 19 tabel, 56 poleceń, 86 akcji i 583 decyzje. Zachowano 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Poniżej znajduje się historia DEV-04. [Końcowy raport i pomiar G2](DEV-04-SIMPLIFY-03-results.md) · [Plan DEV-05A–E](../../tasks/DEV-05.md)

Gałąź `codex/dev-04` bazuje na `main` `d4f7f71c047fd09b0e787a83344cc0f82db5999a` po zaakceptowaniu DEV-03. Kodem zweryfikowanym w DEV-04-CLOSE jest `2ca554e3259b1749dc00edeeccc9191cbc0dfd49`. Pierwszy pomiar DEV-04 dotyczył kodu `da7087f117f24aa278439392117953c17378b0cd`. G1 READY. G2 NOT EVALUATED. [Zadanie](../../tasks/DEV-04.md) · [Plan pakietów](../84-implementation-start.md)

## Implementacja i dowody

- Otwarcie nowej instalacji korzysta z istniejącego koordynatora ROOT/LOCAL. Po zweryfikowaniu gotówki, sald otwarcia i kasetki jeden commit MAIN zapisuje dane oraz receipt etapu. Kontynuacja odczytuje poprzedni skutek i finalizuje uprawnienia. Brak fizycznej wpłaty w księdze otwarcia. [Bootstrap](../../app/game/bootstrap.ts) · [50](../50-p1-init-bootstrap-contract.md)
- Handlery sprawdzają stan gry, skład, aktywny zestaw, CAS szkicu i zaakceptowaną macierz przed wydaniem. Stan puli i każdy kolor porównują z projekcjami DEV-03. Po rozliczeniu trwała rewizja zawiera zamrożone nominały, uczestników, finansowanie oraz referencje do wpisów. [Cykl gry](../../app/game/sessions.ts) · [Alokacja](../../app/game/allocation.ts) · [Terminalny zapis](../../app/game/terminal.ts)
- Writer zamyka trwały plan, audyt i PREPARED w jednej transakcji. Instrukcja fizyczna jest dostępna po nowym commicie P i aktualnym odczycie slotu. Replay zwraca rezultat z receipt. Operator wnosi obserwacje, a faza F zapisuje księgę, ruchy i trwały wynik atomowo. Wybór dowodów jest rozłączny per scope. UNKNOWN utrzymuje blokadę. [P i obserwacje](../../app/game/physical.ts) · [Recovery](../../app/game/recovery.ts) · [Writer](../../app/storage/internal/writer.ts) · [62](../62-final-03-atomic-write-and-recovery-contracts.md)
- Kontrole porównują pomiar z obecną księgą i zapasem. Rekordy pomiaru mają generację i rewizję. Uzupełnienie niedoboru nie zwiększa zobowiązań. Wykonano bezgotówkowy commit korekty rozliczenia, odwrócenie istniejącego błędnego zapisu wypłaty oraz korektę fizyczną zwrotu udowodnionej nadwyżki. CR04 bez intentu odmawia przed zapisem. [Kontrole](../../app/game/controls.ts) · [Korekta kasowa](../../app/game/cash-correction.ts) · [Rewizje](../../app/game/revisions.ts) · [DEC-573](../83-g1-final-close.md)
- Preflight porównuje dostępność z planem, rozmiarami rekordów i rezerwą na najbliższe zakończenie oraz recovery. Wykorzystuje aktualny hash żądania i CAS. Pomiar przeglądarki jest oszacowaniem. Przy kontrolowanej awarii IndexedDB zachowuje ostatni trwały stan, a recovery może legalnie wznowić zapis. [Pojemność](../../app/game/capacity.ts) · [Bramy DEV-02](../../app/storage/internal/guards.ts) · [39](../39-p1-revisions-locks-capacity.md)

## Scenariusze G01–G12

Potwierdzenia operatora i kontrolowane awarie w testach są syntetyczne. Księgowania, ruchy, CAS, receipt, Web Locks i porównania obrazów wykonują aplikacja oraz rzeczywisty IndexedDB w Chromium. [Testy](../../tests/browser/game.spec.ts)

| ID | Ocena | Uzyskane dowody i granice |
|---|---|---|
| G01 | PASS w DEV-04 | TEST przeszedł I0–I4 i retry. Odrzucono brak kontroli, stary hash alokacji, start bez sfinansowanego składu, zduplikowaną nazwę i stary CAS gracza. Przeglądarkowa próba jednorazowej inicjalizacji z historią na docelowym originie PROD pozostaje dowodem środowiskowym G2. |
| G02 | PASS | Dwa realne terminalne BUY_IN, kolejne REBUY z gotówki i rezerwy, nadwyżka do rezerwy oraz udokumentowany zwrot z osobnymi zapisami brutto D/F. |
| G03 | PASS w zakresie DEC-575 | Wypłata, CR05, CR07 i odmowa CR04 zweryfikowane. Dla CR08 poprawne strukturalnie żądanie z rzeczywistą referencją do liczenia i zgodną kwotą dostało odmowę. Powtórne zamknięcie kontroli i wypłata także odmówiły. Obraz 19 tabel pozostał identyczny. DEC-575 zatwierdza odmowę dodatniej ścieżki. Dowód DEV-04-FINAL obejmuje także ponowienie i restart. |
| G04 | PASS | Atomowa wymiana bez księgi, odrzucenie nierównej wartości, nowa niezmienna wersja zestawu. Pozytywny B05 wymaga identyfikatora grupy i przypisania obu zaobserwowanych stron. Równa suma bez granicy odmawia. |
| G05 | PASS | Po przeładowaniu trwały PREPARED ma jedno potwierdzenie. UNKNOWN podtrzymuje blokadę, NONE pozwala na jawne anulowanie. Brak księgowania i instrukcji fizycznej w replay. |
| G06 | PASS | Wypłata 80 gr, etap pierwotny 40 gr, kroki 20 i 10 gr, jeden zapis rzeczywiście wypłaconych 70 gr. Restart pomiędzy krokami, odmowa przy UNKNOWN i przy wyborze nieaktualnego pomiaru, replay zwrócił ten sam receipt. Odwrócenie 40 gr w dwóch krokach udokumentowało oba przepływy brutto i nie zmieniło księgi. Uzupełnienie niedoboru wymaga ponownego liczenia, a niepełny zwrot anulowanej gry nie kończy gry. |
| G07 | PASS | Powrót do gry z unieważnieniem szkicu, prawidłowy replay CAS-only, nowa inwentaryzacja, odmowa przy równowartościowej podmianie koloru oraz terminalny commit z pulą zero. |
| G08 | PASS | Po wymianie 2 czerwonych na 1 niebieski odmówiono zwrotu pierwotnego koszyka 200/100 i przyjęto bieżący 198/101. Kroki recovery zamknęły pełny zwrot, po jednym REFUND i KEEP w odrębnych transakcjach. Ruchy żetonów są dowodem na poziomie sesji, a audyt wskazuje kontrolę gotówki i inwentaryzację aktualną przy PREPARED. Zgodne ponowienie oraz walidacja historii po przeładowaniu potwierdziły brak podwójnego zamknięcia. |
| G09 | PARTIAL | Zweryfikowano metadane, rozdział wyników, ewidencyjną korektę brutto przy tym samym skutku netto, pełny i częściowy fizyczny zwrot udowodnionej nadwyżki oraz oddzielny zwrot jej pozostałej części. Odmówiono niewłaściwego dowodu, starego hasha oraz korekty po późniejszej wypłacie uczestnika lub po rozpoczęciu i anulowaniu kolejnej gry. Granice dodatnich wariantów poniżej. |
| G10 | PASS | Dwie karty, jeden PREPARED, odmowa starego CAS i brak zmiany po błędzie audytu. Po zamknięciu i ponownym uruchomieniu Chromium ten sam profil zwrócił PREPARED/FINAL z tych samych commitów bez nowego skutku. |
| G11 | PASS w DEV-04 | Nieznana przestrzeń, abort PREPARED i QuotaExceededError w F zachowują poprzedni obraz. Legalne wznowienie kończy ten sam intent. Pomiar współistniejących plików należy do DEV-05, a rzeczywista quota urządzenia do G2. |
| G12 | PASS | Druga gra została przyjęta bez zewnętrznej kopii po obowiązkowej kontroli kasowej. Samo rozliczenie poprzedniej gry i jej historia zostały zachowane. |

## Mapa 55 poleceń

Wcześniejszy DEV-02 dostarczył prymitywy koordynacji i zapisu. Poniżej oznaczenie DEV-04 opisuje rzeczywisty handler w tym PR, a dalszy pakiet wskazuje dyspozycję dla niepodłączonych poleceń. Brak handlera podlega odmowie. [Rejestr](../../app/game/index.ts)

| Polecenia | Pakiet i zakres |
|---|---|
| `PLAYER_CREATE`, `PLAYER_RENAME`, `PLAYER_ARCHIVE`, `PLAYER_REACTIVATE` | DEV-04, rejestr graczy i jawny CAS. |
| `SESSION_CREATE`, `SESSION_PLAYER_ADD`, `SESSION_START`, `DRAFT_SAVE_PREPARATION`, `ALLOCATION_ACCEPT` | DEV-04, stan przygotowania i walidacja alokacji; obliczanie wyniku solvera przypisane DEV-06. |
| `SESSION_PLAYER_REMOVE`, `GAME_CANCELLATION` | DEV-04, gałęzie bez efektu, P/F i wieloetapowe recovery. Po wymianie ruchy wracają z ewidencji sesji. Każde finansowanie rozlicza własna transakcja. |
| `COUNTING_START`, `DRAFT_SAVE_COUNTING`, `COUNTING_RETURN_TO_PLAY`, `COMPLETED_RETURN_READY` | DEV-04, szkic, stan i CAS-only tam, gdzie przewiduje kontrakt. |
| `OPENING_BALANCE`, `HISTORICAL_GAME_RECORD`, `HISTORICAL_GAME_VERIFY` | DEV-04, otwarcie przez prymityw DEV-02, zapis historii tylko jako podżądanie otwarcia PROD, osobna ścieżka weryfikacji. |
| `BUY_IN`, `REBUY`, `CASH_WITHDRAWAL`, `CHIP_EXCHANGE`, `CHIP_STOCK_CHANGE`, `GAME_SETTLEMENT` | DEV-04, trwałe P/F, saldo i ewidencja przez DEV-03. |
| `CORRECTION_START`, `CORRECTION_CANCEL`, `DRAFT_SAVE_CORRECTION`, `CORRECTION` | DEV-04, powiązanie ze starą rewizją, korekta daty, rozdziału wyniku, kwot brutto i zwrotu nadwyżki. Zakres odmów opisano przy G09. |
| `CHIP_SET_VERSION_CREATE`, `SETTING_CHANGE` | DEV-04 dla wersji zestawu i ustawień biznesowych. Ustawienia prezentacyjne korzystają z prymitywu CAS-only DEV-02 i wymagają podłączenia w DEV-07. |
| `CASH_CONTROL_START`, `CASH_COUNT_RECORD`, `CASH_CONTROL_RESOLVE`, `CASH_SHORTAGE_REPLENISH` | DEV-04, kontrole i dopuszczone przypadki CR01/05/06/07, odmowa CR04, CR08 bez powiązania z właścicielem oraz zakaz nowego finansowania. Ograniczenia G03. |
| `CHIP_CONTROL_START`, `CHIP_COUNT_RECORD`, `CHIP_CONTROL_RESOLVE` | DEV-04, pełne liczenie i zakończenie po udowodnionym przeliczeniu. Ruchy rzeczywiste przez ich własny intent i recovery. |
| `INTENT_CONFIRM`, `INTENT_COMMIT`, `INTENT_CANCEL`, `RECOVERY_OBSERVE`, `RECOVERY_STEP_PREPARE`, `RECOVERY_STEP_CONFIRM`, `RECOVERY_STEP_CANCEL`, `RECOVERY_RESOLVE` | DEV-04, trwałe scope, jawny wybór dowodów i sekwencje FINISH lub REVERSE_PHYSICAL. |
| `BACKUP_RECORD`, `RESTORE`, `TRANSFER_BEGIN`, `TRANSFER_RETIRE`, `TRANSFER_CANCEL`, `TRANSFER_ACTIVATE`, `EMERGENCY_TAKEOVER`, `MIGRATION` | DEV-05, pliki, proces importu/transferu i bramy migracji. Część przejść ma prymityw DEV-02. EMERGENCY bez aktywacji finansowej zgodnie z DEC-574. |
| `APP_UPDATE_ACTIVATE`, `APP_ROLLBACK_ACTIVATE` | DEV-07, wersje PWA i spójność instalacji. |

## Walidacja i odtworzenie

### DEV-04-CLOSE

W czystym archiwum kodu `2ca554e3259b1749dc00edeeccc9191cbc0dfd49` przeszły `npm ci`, typecheck, lint, build TEST/PROD i lekka kontrola katalogu. Zaliczone **186/186 testów Node** i **57/57 testów Chromium** (25 scenariuszy DEV-04 i 32 wcześniejsze), razem **0 FAIL, 0 SKIP**. Regresja z pomiarem Chromium trwała 2,5 minuty. Osobny pomiar Node powtórzył 17 testów silnika finansowego z wynikiem 17 PASS. Wykorzystano Node 24.22.3, Python 3.12.14, Playwright 1.65.2 oraz Chromium 156.0.8078.79. Katalog potwierdził zachowanie 735 wcześniejszych dowodów modelowych.

| Pomiar DEV-04-CLOSE | Linie | Gałęzie |
|---|---:|---:|
| Moduły cyklu gry `app/game/` | 92,19% | 90,47% |
| Zwroty i zamknięcia `closures.ts` | 95,51% | 85,71% |
| Obserwacje `physical.ts` | 100,00% | 100,00% |
| Recovery `recovery.ts` | 92,76% | 85,95% |
| Korekty `revisions.ts` | 93,93% | 97,14% |
| Atomowe zakończenie `terminal.ts` | 97,75% | 90,00% |
| Silnik DEV-03, osobna regresja Node | 97,68% | 89,94% |

### Pierwszy przebieg DEV-04

W pierwszym przebiegu, przed DEV-04-CLOSE, z czystego archiwum kodu wykonano `npm ci`, typecheck, lint, testy, build TEST/PROD i lekką kontrolę katalogu. Zaliczone **186/186 testów Node** oraz **52/52 testy Chromium** (32 zachowane + 20 nowych), **0 FAIL, 0 SKIP**. Regresja Chromium z włączonym pomiarem trwała 1,8 min. Środowisko testowe miało Node 24.22.3, Python 3.12.14, Playwright 1.65.2 i Chromium 156.0.8078.79. Zachowano 735 historycznych dowodów i wszystkie asercje wcześniejszej aplikacyjnej regresji.

| Pomiar | Linie | Gałęzie |
|---|---:|---:|
| Moduły cyklu gry `app/game/` | 91,61% | 88,87% |
| Plan fizyczny i obserwacje `physical.ts` | 100,00% | 100,00% |
| Atomowe zakończenie `terminal.ts` | 97,76% | 89,92% |
| Recovery `recovery.ts` | 90,42% | 81,81% |
| Writer DEV-02, pomiar z prób DEV-04 | 94,97% | 87,72% |
| Silnik DEV-03, osobna regresja Node | 98,91% | 90,89% |

Pierwszy pomiar Chromium obejmował główne strony 20 przypadków, w tym ponowne ładowanie w tej samej sesji. Dodatkowe karty i oddzielne procesy przeglądarki wykorzystane do prób trwałości nie wchodzą do tego pomiaru. Cel G2 95% linii i pełne gałęzie krytyczne pozostają do wykazania. [Przepływ CI](../../.github/workflows/dev-02.yml)

Zachowano ścisłe wejścia Zod i istniejące 19 tabel, 55 poleceń, 85 akcji. W tym pakiecie V0 obejmuje granice rozmiaru proponowanych rekordów, V1–V2 ich kształt i zależności pól, V3 referencje i unikalność na zaimplementowanych ścieżkach, V4 finanse i żetony, a V5 CAS, receipt, generację, epoch i fence. Przed przyjęciem bootstrapu działa kontrola pustki wszystkich tabel. Nie oszacowano pełnej semantyki V6 wszystkich możliwych obrazów i niezmienników. GAP-001/002/011 pozostają OPEN. [RTM](../18-requirements-traceability-matrix.md) · [Rejestr GAP](../traceability/gaps.json)

```bash
git fetch origin codex/dev-04
repro=$(mktemp -d)
git archive 2ca554e3259b1749dc00edeeccc9191cbc0dfd49 | tar -xf - -C "$repro"
cd "$repro"
npm ci --cache "$repro/.npm-cache"
python -m pip install -r tools/spec-validation/requirements.txt
npm run typecheck
npm run lint
npm test
npm run test:finance:coverage
npm run build
python tools/spec-validation/validate.py --check-catalog
npx playwright install --with-deps chromium
GAME_COVERAGE=1 npm run test:storage
node scripts/game-coverage.mjs
```

Dla istniejącej instalacji Chromium można użyć `CHROMIUM=/ścieżka/do/chromium`. Pokrycie odtwarzane jest z kodu wykonanego przez Chromium i map Vite do źródeł TypeScript. S01–S30 i 17 regresji v4 pozostają częścią odbioru G2.

## Pozostałe granice odbioru

### G03 / CR08 — przyczyna odmowy i DEC-575

[19](../19-operational-recovery-and-reconciliation.md), [60 §5](../60-final-02-operation-and-control-contracts.md) i [64 §1](../64-final-03-approved-cash-and-process-contracts.md) wymagają rzeczywistej tożsamości właściciela, podstawy i uprzedniego intentu przed fizycznym zwrotem. W `CashControlFact.FOREIGN_CASH` `playerId` jest `null`. Dozwolone referencje obejmują istniejące rekordy aplikacji. Prosty kontrprzykład to dwie osoby spoza gry, z których każda deklaruje własność tej samej nadwyżki 10 gr. Liczenie i referencja do kontroli mają tę samą treść dla obu deklaracji. `factId`, opis i zgodność kwoty nie pozwalają wybrać właściciela. DEC-575 zatwierdza utrzymanie odmowy przy obecnym kontrakcie. Obecna implementacja utrzymuje MISMATCH i blokadę, bez PREPARED, ruchu gotówki, zmiany księgi ani finalnego receipt.

### G06 i G08 — zakres dowodu

Obserwacje pozostają rozłączne i jawnie potwierdzane. Krok o znanym częściowym skutku zachowuje status `RECOVERY_REQUIRED` i swój wybrany dowód. Następny plan może powstać dopiero po ustaleniu wszystkich wcześniejszych zakresów. Do terminalnego commita wchodzi dokładnie jeden aktualny obraz na zakres. Kompensacja jest liczona z tych samych identyfikatorów planu, przeciwnych kierunków, właścicieli i nominałów, z wykorzystaniem każdej kwoty i ilości najwyżej raz. [42 §14](../42-p1-write-safety.md) · [46](../46-p1-approved-restore-and-cash-contracts.md) · [59](../59-p1-final-write-contracts.md) · [62](../62-final-03-atomic-write-and-recovery-contracts.md)

Po wymianie kontrakty DEC-111/534 i DEC-554 dotyczą dwóch odrębnych wielkości. Bieżące kolory i ilości ustala ewidencja sesji. Wyborom REFUND/KEEP odpowiadają konkretne źródła finansowania i ich własne transakcje. `SESSION_CANCELLED` oraz terminalny intent zachowują wszystkie ruchy zwrotu. Wspólny ruch pozostaje bez fikcyjnego gracza, transakcji i przypisania do `fundingId`. Walidator sprawdza jego sesję, commit, nominalną wartość, kolor i ilość oraz sumę wartości puli zwolnionej przez wszystkie zamknięcia. Audyt zawiera tę samą listę zamknięć i nie dostaje drugiego receipt. [58](../58-p1-final-approved-contracts.md) · [Silnik](../../app/finance/funding.ts)

### G09 — zakres dowodu i pozostałe ograniczenie

Korekta ewidencyjna wymaga istniejącego poprzednika, zachowanych ruchów oraz zgodnego, typowanego potwierdzenia DEC-542 przypisanego do gry, gracza, rewizji, zdarzenia i skorygowanych wartości. Przetestowano D/F 200/0 → 205/5 gr. Salda, historyczny skład żetonów i wartość wkładu pozostają identyczne. Silnik odwraca rozliczenie i księgowania zmienionego finansowania, zapisuje poprawione pozycje i ponownie rozlicza pulę w jednej transakcji. Poprzednik pozostaje w historii, a niezmienione finansowania zachowują identyfikatory. Przypadek fizyczny zapisuje wyłącznie dowiedziony dodatkowy zwrot w swoim intencie. Usunięcie zdarzenia, korekta historycznej wartości lub źródła finansowania i korekta ewidencyjna zmieniająca gotówkę netto nadal otrzymują odmowę. Odmowa chroni przed zmianą puli bez odpowiadających jej dowodów historycznych oraz przed usunięciem rozbieżności z samej różnicy kwot. Dodatnia obsługa wymaga przewiązania rzeczywistych ruchów i księgowań w partii oraz, dla zmiany gotówki netto, aktualnego uzgodnienia z kontrolą kasową. Tych wariantów nie zaliczono. Podział i scalenie mają nierozstrzygniętą granicę DEC-540. [13](../13-financial-ledger-specification.md) · [48](../48-p1-fin-final-contracts.md) · [55](../55-p1-data-approved-consolidation.md) · [83](../83-g1-final-close.md)

### Dowody środowiskowe

G01 na originie PROD i G11 na docelowym urządzeniu nie są otwartymi błędami w przetestowanych ścieżkach DEV-04. Pełny koszt plików i procesów importu jest częścią DEV-05. Próba jednorazowego otwarcia z historią na docelowym originie, zachowanie rzeczywistej quota oraz testy na urządzeniu należą do G2. [84](../84-implementation-start.md)

DEV-05 po odbiorze może korzystać z rzeczywistych terminalnych zdarzeń i rewizji ROOT. Założenie wejściowe stanowi stabilny obraz bez aktywnego intentu. Backup 3+1+2, import, ochrona poprzedniej gałęzi, retencja, pliki NONE, CAP-06 i rzeczywista quota pozostają w planie dalszego odbioru. W kodzie DEV-04 nie dodano outboxa, operacyjnych timerów ani nowych tabel. [30](../30-home-backup-and-restore.md) · [84](../84-implementation-start.md)

## DEV-04-FINAL — DEC-575 i DEC-576

Punkt wejścia `57d81bf`. Testowany commit kodu to `1cca4c952efdd3925d53ccb3fbaff2181c83cadd`. Zmiana rejestru z 574 do 576 decyzji ujawniła, że kontrola `evidence` porównywała aktywny rejestr wyłącznie z historyczną macierzą i przyrostem G1-FINAL-CLOSE. Checker uwzględnia teraz odrębnie DEC-575 i DEC-576 oraz nadal sprawdza zamknięty zbiór identyfikatorów, brak duplikatów, APPROVED, indeks i skróty historycznych artefaktów. OCENA G1, 735 historycznych dowodów, GOLDEN i katalog 30 scenariuszy zachowują swoje dane. [Zadanie](../../tasks/DEV-04-FINAL.md)

| Pozycja | Zakres wykonania |
|---|---|
| DF-01 | DEC-575 utrzymuje odmowę we wszystkich trzech publicznych etapach CR08. Zapisany nieterminalny intent CR08 nie upoważnia do wznowienia. Schemat historyczny nadal obowiązuje. Próba ponowienia i restartu porównuje obraz 19 tabel. Rewalidacja w gotowym imporcie należy do DEV-05. |
| DF-02 | Otwarte. Dotychczasowa korekta kwot brutto zachowuje wartość wkładu oraz ilości wydanych i odebranych żetonów. W przykładzie 10+30+20 → 10+20+20 trzeba udowodnić również rzeczywisty nowy rozkład rozliczenia i każdy kolor oraz zachować powiązanie ze starymi ruchami i rewizją. Samo oświadczenie o nowej kwocie i niezmienione zwroty nie wystarczają. |
| DF-03 | Otwarte. Zmiana CASH↔RESERVE wymaga dowodu rzeczywistego źródła i rezerwy w czasie operacji oraz uzgodnienia zmiany gotówki z kontrolą. Istniejąca ścieżka zatwierdzania korekty korzysta z zaakceptowanego trwałego planu, a nie z dowodu alternatywnego źródła. |
| DF-04 | Otwarte. Dwa podobne lub identyczne wpisy mogą oznaczać dwa rzeczywiste dokupienia. Potrzebny jest dowód, że dany poprzednik księgował już ten sam fakt, z jednoznacznym wskazaniem błędnych skutków. Typ REMOVE wskazuje tylko poprzednika. Raport nie przypisuje mu dowodów od sąsiedniej operacji. |
| DF-05 | Otwarte. Obecny dispatcher blokuje zwykłą korektę przy MISMATCH, a kasowy CR05 w RECORD_COMMITTED obsługuje korektę trwałej wypłaty. Brakuje powiązania korekty finansowania z kontrolą przed zmianą i z późniejszym pełnym przeliczeniem przed FINAL_RECONCILED. Blokada pozostaje w mocy. |
| DF-06 | Częściowe. W istniejącej korekcie brutto sprawdzono atomowość po błędzie zapisu audytu, ponowienie, wadliwy dowód właściciela, stary hash oraz późniejsze zależności. Odbiór odmów i restartu dla nowych dodatnich ścieżek zależy od DF-02–05. |
| DF-07 | 186/186 Node, 57/57 Chromium, typecheck, lint, build TEST/PROD i lekka kontrola katalogu przeszły. Pełną kontrolę artefaktów uruchamia CI. |

G01/G11 zachowują podział DEV-04 i odbioru środowiskowego DEV-05/G2. G09 pozostaje PARTIAL do czasu dodatnich dowodów DF-02–05. Kontrakt `FundingCorrectionProposal.REMOVE` zawiera wyłącznie `previousFundingId`. Ewentualna droga powiązania dodatkowych dowodów do REMOVE wymaga uzgodnienia z aktywnym kontraktem. Brak implementacji DF-02, DF-03 i DF-05 stanowi odrębny brak wykonania, poza ograniczeniem REMOVE.

Odtworzenie korzysta z poleceń powyżej po podstawieniu SHA `1cca4c952efdd3925d53ccb3fbaff2181c83cadd`. Pełny tryb kontroli CI uruchamia `python tools/spec-validation/validate.py --verify-artifacts`. Źródła prób fizycznych w Chromium to syntetyczne obserwacje operatora. Zapisy, odmowy, rollback, restart i obrazy IndexedDB wykonuje rzeczywisty kod aplikacji.

Pełne wykonanie lokalne na `1cca4c9` dało 735 PASS, 0 FAIL, 0 SKIP i zgodność identyfikatorów z zapisanym przebiegiem. Pełny przebieg GitHub ujawnił zależność testu `test_three_import_entry_points_reject_diagnostics_before_main` od kolejności odczytu katalogu. Asercja po poprawce nadal wymaga dokładnie dwóch oczekiwanych ścieżek oraz zachowuje sprawdzenie każdej odmowy i poprzedniego obrazu. Usunięto wyłącznie warunek kolejności, której system plików nie gwarantuje. [Pierwszy pełny przebieg CI](https://github.com/mmishimura-spec/Poker-Licznik-v5/actions/runs/47392782097)

## DEV-04-FINAL-A — korekta wartości finansowania

Punkt wejścia `8110591`, testowany kod `2ac53b70ee31df963a096ef48764851782e81018`. W checkerze katalogu obowiązuje 577 decyzji. DEC-577 dopisano do jawnie zatwierdzonych przyrostów po G1. Zachowano odrębną historię G1, dotychczasowe asercje i GOLDEN. [Zadanie FINAL-A](../../tasks/DEV-04-FINAL-A.md)

A01–A08 wykorzystują istniejące uprawnienia, CAS, powiązanie stanu szkicu z bieżącą rewizją i hashem, kontrolę późniejszych zależności oraz wspólną partię korekty. Silnik wyprowadza odwrócenia z trwałych wpisów, przelicza rezerwę, kontroluje jej historyczną dostępność i zapisuje pełne ponowne rozliczenie. Typowany dowód FUNDING_CORRECTION wiąże gracza, finansowanie, rewizję, źródło sprawdzone z pierwotnego intentu oraz kwoty i kolory. Korekta zapisów żetonowych przeksięgowuje udokumentowane wydania przy zachowaniu ilości każdego koloru per gracz. Zapis zawiera odwrócenia, nową rewizję, audyt i jeden receipt. Próby na rzeczywistym IndexedDB w Chromium korzystają z syntetycznych potwierdzeń operatora.

| Kryterium | Dowód i granice |
|---|---|
| AC-A01 | PASS w wariancie bez zmiany CASH. Przypadek dodatni zmienia wystawione kwoty dokupień 10+30+20 na 10+20+30, zachowując indywidualne sumy kolorów. Przypadek 10+20+20 przy dotychczasowym, udowodnionym rozliczeniu odmawia, ponieważ pozostawia różnicę w puli i kolorze. |
| AC-A02 | KEEP pozostawia identyczne zdarzenia, w tym dokupienie 10 i obydwa otwarcia. |
| AC-A03 | Oba REPLACE mają świeże fundingId i wskazują własnych poprzedników w rewizji bazowej. |
| AC-A04 | Zachowano starą rewizję, wcześniejsze wpisy, ruchy i intenty. |
| AC-A05 | Niezależny oracle przelicza wszystkie zapisy Wn/Ma, CASH 2300 i rezerwy 1000/1300. |
| AC-A06 | Zakończona gra ma pulę zero. |
| AC-A07 | Cztery nowe wpisy ewidencji żetonów odwracają i zastępują pierwotne wydania. Ilość czerwonych wypadkowo jest identyczna, inne kolory zachowują swoje ruchy. |
| AC-A08 | Brak nowego intentu i instrukcji fizycznej. Ponowienie daje istniejący receipt oraz identyczny obraz. |
| AC-A09 | Odrzucono brak dowodu, pojedynczą zmianę niezgodną z rozliczeniem i stary CAS. Porównano trwały obraz po każdej odmowie. |

DF-02 i G09 pozostają **PARTIAL**. Jednostronna zmiana wartości wymaga spójnych trwałych dowodów korygowanego rozliczenia i kolorów. Każda korekta zmieniająca CASH netto wymaga FINAL-B. Zmiana źródła i REMOVE zachowują dotychczasowy zakres, a schemat REMOVE pozostaje zgodny z DEC-577. Statusy GAP pozostają w rejestrze projektu. Odtworzenie korzysta z komend DEV-04 powyżej po podstawieniu nowego SHA. Próbę aplikacyjną można wybrać poleceniem `npm run test:storage -- tests/browser/game.spec.ts --grep FINAL-A`.

W czystym archiwum kodu przeszły `npm ci`, typecheck, lint, build TEST/PROD i 186 testów Node. GitHub Actions zaliczył 58/58 testów Chromium, 0 FAIL i 0 SKIP, w tym 57 wcześniejszych przypadków oraz jeden FINAL-A. Pomiar gry wyniósł 92,45% linii i 90,61% gałęzi. Kontrola katalogu zweryfikowała zachowanie historycznych artefaktów. Pełny przebieg formalny zachowuje dotychczasowe 735 identyfikatorów i porównanie wyniku z zapisanym przebiegiem. [Chromium w CI](https://github.com/mmishimura-spec/Poker-Licznik-v5/actions/runs/47405265573) · [Pełna kontrola evidence](https://github.com/mmishimura-spec/Poker-Licznik-v5/actions/runs/47405265418)
