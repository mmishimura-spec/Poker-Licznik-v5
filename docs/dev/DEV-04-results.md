# DEV-04 — Cykl rozgrywki, operacje fizyczne i recovery

Gałąź `codex/dev-04` bazuje na `main` `d4f7f71c047fd09b0e787a83344cc0f82db5999a` po zaakceptowaniu DEV-03. Testowany commit kodu to `da7087f117f24aa278439392117953c17378b0cd`. G1 READY. G2 NOT EVALUATED. [Zadanie](../../tasks/DEV-04.md) · [Plan pakietów](../84-implementation-start.md)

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
| G01 | PARTIAL | TEST przeszedł I0–I4 i retry. Odrzucono brak kontroli, stary hash alokacji, start bez sfinansowanego składu, zduplikowaną nazwę i stary CAS gracza. Brakuje przeglądarkowego dowodu jednorazowej inicjalizacji z historią na docelowym originie PROD. |
| G02 | PASS | Dwa realne terminalne BUY_IN, kolejne REBUY z gotówki i rezerwy, nadwyżka do rezerwy oraz udokumentowany zwrot z osobnymi zapisami brutto D/F. |
| G03 | PARTIAL | Wypłata, CR07 z uzupełnieniem niedoboru bez księgowania, CR05 z odwróceniem i zachowaniem blokady do ponownego liczenia oraz odmowa CR04. Ścieżka zwrotu obcej gotówki CR08 i pełna macierz pozostałych przyczyn nie mają dowodu dodatniego. |
| G04 | PASS | Atomowa wymiana bez księgi, odrzucenie nierównej wartości, nowa niezmienna wersja zestawu. Pozytywny B05 wymaga identyfikatora grupy i przypisania obu zaobserwowanych stron. Równa suma bez granicy odmawia. |
| G05 | PASS | Po przeładowaniu trwały PREPARED ma jedno potwierdzenie. UNKNOWN podtrzymuje blokadę, NONE pozwala na jawne anulowanie. Brak księgowania i instrukcji fizycznej w replay. |
| G06 | PARTIAL | FULL i PARTIAL, jawny FINISH, legalna kompensacja przed księgowaniem, odrzucenie brakującego scope oraz B05 potwierdzone. Dalszy odbiór obejmuje kombinacje wieloetapowe i warianty częściowych skutków zależne od konkretnej operacji nadrzędnej. |
| G07 | PASS | Powrót do gry z unieważnieniem szkicu, prawidłowy replay CAS-only, nowa inwentaryzacja, odmowa przy równowartościowej podmianie koloru oraz terminalny commit z pulą zero. |
| G08 | PARTIAL | Usunięcie bez efektu i ponowny wybór z tym samym ID. Anulowanie bez skutku oraz atomowy REFUND i KEEP rozdzielone na transakcje per źródło. Ścieżki z wcześniej zmienionym koszykiem po wymianie wymagają jednoznacznego przypisania albo bezpiecznej odmowy. |
| G09 | PARTIAL | Sprawdzono czystą zmianę daty, poprawione rozdzielenie wyników bez zmiany koloru i realny terminalny zwrot istniejącej nadwyżki. Oryginał zachowany, stary hash odrzucony. Brakuje pokrycia pełnych wariantów zmiany finansowania i późniejszych zależności. |
| G10 | PASS | Dwie karty, jeden PREPARED, odmowa starego CAS i brak zmiany po błędzie audytu. Po zamknięciu i ponownym uruchomieniu Chromium ten sam profil zwrócił PREPARED/FINAL z tych samych commitów bez nowego skutku. |
| G11 | PARTIAL | Nieznana przestrzeń, abort PREPARED i QuotaExceededError w F zachowują poprzedni obraz. Legalne wznowienie kończy ten sam intent. Pełne rozmiary współistniejących plików i próby z rzeczywistą przestrzenią docelowego urządzenia należą do DEV-05/G2. |
| G12 | PASS | Druga gra została przyjęta bez zewnętrznej kopii po obowiązkowej kontroli kasowej. Samo rozliczenie poprzedniej gry i jej historia zostały zachowane. |

## Mapa 55 poleceń

Wcześniejszy DEV-02 dostarczył prymitywy koordynacji i zapisu. Poniżej oznaczenie DEV-04 opisuje rzeczywisty handler w tym PR, a dalszy pakiet wskazuje dyspozycję dla niepodłączonych poleceń. Brak handlera podlega odmowie. [Rejestr](../../app/game/index.ts)

| Polecenia | Pakiet i zakres |
|---|---|
| `PLAYER_CREATE`, `PLAYER_RENAME`, `PLAYER_ARCHIVE`, `PLAYER_REACTIVATE` | DEV-04, rejestr graczy i jawny CAS. |
| `SESSION_CREATE`, `SESSION_PLAYER_ADD`, `SESSION_START`, `DRAFT_SAVE_PREPARATION`, `ALLOCATION_ACCEPT` | DEV-04, stan przygotowania i walidacja alokacji; obliczanie wyniku solvera przypisane DEV-06. |
| `SESSION_PLAYER_REMOVE`, `GAME_CANCELLATION` | DEV-04, gałęzie bez efektu i P/F z osobnymi transakcjami per źródło; ograniczenia G08. |
| `COUNTING_START`, `DRAFT_SAVE_COUNTING`, `COUNTING_RETURN_TO_PLAY`, `COMPLETED_RETURN_READY` | DEV-04, szkic, stan i CAS-only tam, gdzie przewiduje kontrakt. |
| `OPENING_BALANCE`, `HISTORICAL_GAME_RECORD`, `HISTORICAL_GAME_VERIFY` | DEV-04, otwarcie przez prymityw DEV-02, zapis historii tylko jako podżądanie otwarcia PROD, osobna ścieżka weryfikacji. |
| `BUY_IN`, `REBUY`, `CASH_WITHDRAWAL`, `CHIP_EXCHANGE`, `CHIP_STOCK_CHANGE`, `GAME_SETTLEMENT` | DEV-04, trwałe P/F, saldo i ewidencja przez DEV-03. |
| `CORRECTION_START`, `CORRECTION_CANCEL`, `DRAFT_SAVE_CORRECTION`, `CORRECTION` | DEV-04, powiązanie ze starą rewizją, korekta daty, ewidencji i zwrotu nadwyżki; ograniczenia G09. |
| `CHIP_SET_VERSION_CREATE`, `SETTING_CHANGE` | DEV-04 dla wersji zestawu i ustawień biznesowych. Ustawienia prezentacyjne korzystają z prymitywu CAS-only DEV-02 i wymagają podłączenia w DEV-07. |
| `CASH_CONTROL_START`, `CASH_COUNT_RECORD`, `CASH_CONTROL_RESOLVE`, `CASH_SHORTAGE_REPLENISH` | DEV-04, kontrole i dopuszczone przypadki CR01/05/06/07, odmowa CR04 i zakaz nowego finansowania. Ograniczenia G03. |
| `CHIP_CONTROL_START`, `CHIP_COUNT_RECORD`, `CHIP_CONTROL_RESOLVE` | DEV-04, pełne liczenie i zakończenie po udowodnionym przeliczeniu. Ruchy rzeczywiste przez ich własny intent i recovery. |
| `INTENT_CONFIRM`, `INTENT_COMMIT`, `INTENT_CANCEL`, `RECOVERY_OBSERVE`, `RECOVERY_STEP_PREPARE`, `RECOVERY_STEP_CONFIRM`, `RECOVERY_STEP_CANCEL`, `RECOVERY_RESOLVE` | DEV-04, trwałe scope i wybór dowodów. Ograniczenia G06. |
| `BACKUP_RECORD`, `RESTORE`, `TRANSFER_BEGIN`, `TRANSFER_RETIRE`, `TRANSFER_CANCEL`, `TRANSFER_ACTIVATE`, `EMERGENCY_TAKEOVER`, `MIGRATION` | DEV-05, pliki, proces importu/transferu i bramy migracji. Część przejść ma prymityw DEV-02. EMERGENCY bez aktywacji finansowej zgodnie z DEC-574. |
| `APP_UPDATE_ACTIVATE`, `APP_ROLLBACK_ACTIVATE` | DEV-07, wersje PWA i spójność instalacji. |

## Walidacja i odtworzenie

Z czystego archiwum kodu wykonano `npm ci`, typecheck, lint, testy, build TEST/PROD i lekką kontrolę katalogu. Zaliczone **186/186 testów Node** oraz **52/52 testy Chromium** (32 zachowane + 20 nowych), **0 FAIL, 0 SKIP**. Regresja Chromium z włączonym pomiarem trwała 1,8 min. Środowisko testowe miało Node 24.22.3, Python 3.12.14, Playwright 1.65.2 i Chromium 156.0.8078.79. Zachowano 735 historycznych dowodów i wszystkie asercje wcześniejszej aplikacyjnej regresji.

| Pomiar | Linie | Gałęzie |
|---|---:|---:|
| Moduły cyklu gry `app/game/` | 91,61% | 88,87% |
| Plan fizyczny i obserwacje `physical.ts` | 100,00% | 100,00% |
| Atomowe zakończenie `terminal.ts` | 97,76% | 89,92% |
| Recovery `recovery.ts` | 90,42% | 81,81% |
| Writer DEV-02, pomiar z prób DEV-04 | 94,97% | 87,72% |
| Silnik DEV-03, osobna regresja Node | 98,91% | 90,89% |

Pomiar Chromium obejmuje główne strony 20 nowych przypadków, w tym ponowne ładowanie w tej samej sesji. Dodatkowe karty i oddzielne procesy przeglądarki wykorzystane do prób trwałości nie wchodzą do tego pomiaru. Cel G2 95% linii i pełne gałęzie krytyczne pozostają do wykazania. [Przepływ CI](../../.github/workflows/dev-02.yml)

Zachowano ścisłe wejścia Zod i istniejące 19 tabel, 55 poleceń, 85 akcji. W tym pakiecie V0 obejmuje granice rozmiaru proponowanych rekordów, V1–V2 ich kształt i zależności pól, V3 referencje i unikalność na zaimplementowanych ścieżkach, V4 finanse i żetony, a V5 CAS, receipt, generację, epoch i fence. Przed przyjęciem bootstrapu działa kontrola pustki wszystkich tabel. Nie oszacowano pełnej semantyki V6 wszystkich możliwych obrazów i niezmienników. GAP-001/002/011 pozostają OPEN. [RTM](../18-requirements-traceability-matrix.md) · [Rejestr GAP](../traceability/gaps.json)

```bash
git fetch origin codex/dev-04
repro=$(mktemp -d)
git archive da7087f117f24aa278439392117953c17378b0cd | tar -xf - -C "$repro"
cd "$repro"
npm ci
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

W CR08 zmierzona nadwyżka nie wskazuje sama właściciela. `FOREIGN_CASH` nie niesie dodatniego identyfikatora właściciela i aktualny handler odmawia bez udowodnionej, trwałej tożsamości. Historyczny import otwarcia i wybrane dodatnie ścieżki procedur wymienione w tabeli wymagają osobnego dowodu wykonawczego. Status PARTIAL oznacza świadomie ograniczony zakres odbioru. Nie rozszerzono modelu ani decyzji.

DEV-05 po odbiorze może korzystać z rzeczywistych terminalnych zdarzeń i rewizji ROOT. Założenie wejściowe stanowi stabilny obraz bez aktywnego intentu. Backup 3+1+2, import, ochrona poprzedniej gałęzi, retencja, pliki NONE, CAP-06 i rzeczywista quota pozostają w planie dalszego odbioru. W kodzie DEV-04 nie dodano outboxa, operacyjnych timerów ani nowych tabel. [30](../30-home-backup-and-restore.md) · [84](../84-implementation-start.md)
