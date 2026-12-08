# ARCH-SIMPLIFY-06-R1-CLOSE — mapa i macierz

Baza `fe9a0fe199479a079d0d1ecf367482e4b9a2c505`, Issue #20. Wyłącznie analiza statyczna. Wiersze docelowe są warunkami projektu do odbioru, a nie obowiązującymi kontraktami zapisu. AS06-D01–05 B/C/B/B/B. DEC-529 oraz biznesowe skutki DEC-579/580/582 zachowane. G2 NOT EVALUATED.

## B01 — mapa semantyczna

| Plik:linia / symbol | Obecny kontrakt i docelowa zmiana | Istniejące dowody do ponownego użycia |
|---|---|---|
| `app/storage/internal/schema.ts:7,51–141`, `state.ts:31–55,74`, `guards.ts:28–57` — baseline, ROOT/LOCAL, RootToken, lock | MAIN i LOCAL mają niezależną trwałość. Nowy token ma environment, installationId, databaseId, dataGenerationId, authorityEpoch, schema/record/contract version oraz B/R/T i zgodność LOCAL. Usunąć wyłącznie fence/lease. Sprawdzać wersję i klucze/indeksy przed użyciem. | `storage.spec.ts:14–83,155,348–407` T01–03/07/12 |
| `app/storage/internal/writer.ts:11,57–106,286–397` — OrdinaryEnvelope, commandHash, takeLease, authorize, writer | Ścisły rozłączny wariant zwykły/bootstrap z wersją; hash V1 pozostaje historyczny. Wycofać takeLease/owner i błąd fence z aktywnego wejścia; zachować kontrolę stałego kontekstu, weryfikację receipt i CAS przed skutkiem. | `storage.spec.ts:84–299` T04–11; wycofać tylko T09 acquisition/renew/takeover, przepiąć stale fence, zachować generację i CAS |
| `app/storage/internal/transition.ts:14–172,210–377`; `app/game/bootstrap.ts:35–98,168`; `app/game/setup.ts`, `app/storage/internal/setup.ts` — bootstrap, replaceLocal i binding | Zachować obowiązkowy lock, atomowe MAIN, CAS LOCAL, niezmienne receipt MAIN/FINAL. Zamrozić pre-opening przed przyjęciem przejścia, porównać konfigurację. Usunąć reset/bump fence wyłącznie po zastąpieniu ochrony. | T02/T11/T12, `home.spec.ts:6` abort i wznowienie |
| `app/game/index.ts:44–79,88–157`; `app/game/physical.ts`, `recovery.ts`, `result.ts` — dispatcher, instrukcja, recovery, resumeAuto | Status fresh COMMITTED i receipt PREPARED dokładnego intentu/kroku przed instrukcją. Retry i odczyt po restarcie nie emitują instrukcji. Wycofać owner/lease i przenieść wznowienie AUTO. | `game.spec.ts:155,192,312,367,555,651,1104`: G05/06/10, P01–06 oraz R04/R06A |
| `app/analysis/allocation-source.ts:12–17,72`; `app/ui/operations.tsx` — solve/re-read | Stabilny kontekst i identyczny odczyt po obliczeniu, CAS przy akceptacji. Zachować ownerId rezerwy i puli. | `analysis.spec.ts:4` F3, `game.spec.ts:22` stary przydział |
| `app/backup/coordinator.ts:23–42,109–122,151–163,187–342`; `automatic.ts:39–54`; `app/game/redemption-backup.ts:12–22` — snapshot, BACKUP_RECORD, AUTO | Wycofać właściciela writera. Utrzymać source receipt/identyfikatory, serializację, CAS, sprawdzanie autentycznego readback i bram pojemności. Projekcja V1 celowo pomija lease/fence. | `backup.spec.ts` A1–A4, `backup-auto.spec.ts:5,104,158`, `game.spec.ts:1030,1104` |
| `app/backup/obligations.ts:9–23,45–101`, `retention.ts:98–145`; `coordinator.ts:276–283,342` — local/external cleanup | Zachować bieżące dowody VERIFIED, ponownie sprawdzić pliki, rewizje, powiązania i chronioną kopię. Wycofanie expiry zależy od rozwiązania GAP-AS06-01. | `backup-auto.spec.ts:104,158` i istniejące odmowy B01–B05 |
| `app/backup/importer.ts:20,46,93–194`; `activation.ts:12–72`; `format.ts:43–54,202–219`, `setup.ts` — restore i aktywacja | Walidacja pliku w wersji źródła, ochrona poprzedniej gałęzi, utrwalone kontrole i blokada EMERGENCY; nie osłabiać hasha/receipt. Docelowy CAS zamiast owner/expiry. | `import.spec.ts:4,133,252` B06/B07; `home.spec.ts` PRE_OPENING i restore |
| `app/ui/home.tsx:143,186–207,229`; `commands.ts:30–47`; `installation.tsx`; `service-worker.txt:14–109`; `scripts/pwa.mjs` — UI, koperta i Worker | Usunąć kontrolki przejęcia według D01 po odbiorze nowej bramy. O4 wymaga LOCAL i ROOT także w stanie pre-opening. Zachować adres, zgodność cache z buildem, jawne potwierdzenie, aktywację w stabilnym stanie. | `tests/pwa/offline.spec.ts` S29/S30, `home.spec.ts`, dowody C3 i GAP-UI-01 |
| `spec/schemas/final-05.schema.json`, `scripts/generate-contracts.mjs`, `app/contracts/index.ts` — WriterLease, metadata, ActiveCommandAuthority, CommandEnvelopeV1, RootBackupProjection, DomainErrorCode | JSON i nałożenia generatora są ścieżką źródłową runtime; `app/contracts/generated.ts` jest generowany i nieśledzony. Zmiany tylko w przyszłym etapie, archiwalnych definicji nie nadpisywać. | T01/T03/T09/T10, istniejące testy JSON/TYPES i backup |
| `tools/spec-validation/{schemas,authority,commands,freshness,closure_paths,import_coordinator,integrity,recovery_history}.py`; `tests/spec/`, `tests/app/export-synthetic-contract-fixtures.py`, `tests/app/financial-fixtures.ts` | Python i JSON mają własne projekcje V1, w tym definicje i próbki authority, kopert, backupu i przejść. Dowody historyczne zamrozić. Przyszłe fixture aplikacji utworzyć z wersji właściwej dla wejścia, utrzymać osobno negatywne V1. | T03/T07/T10/T11, B01–B09; zachować 735 historycznych dowodów |
| `app/finance/funding.ts`, `app/game/{closures,context,players}.ts`, `app/analysis/allocation-source.ts`, `spec` i fixture — ownerId domenowy | Właściciel konta, rezerwy, puli, gotówki lub faktu fizycznego jest niezależny od właściciela writera. Zachować relacje, zakresy, kwoty i asercje. | F01–F12, G02/03/06/08, zachowane oracle finansowe |

## B02 — macierz granic ochrony

Kontekst **K** oznacza powyższy token ROOT, oczekiwaną rewizję LOCAL i zgodność obu autorytetów. Dla wznowienia stanu bez ROOT wymagane są środowisko, instalacja, oczekiwany LOCAL revision, hash konfiguracji i binding lub brak bindingu zgodny z fazą. Dla operacji bez zmiany LOCAL zwykły fallback może użyć wyłącznie transakcji MAIN ze sprawdzeniem ROOT i zależności w tej samej transakcji. Nie stanowi zabezpieczenia skutków plikowych.

| Granica | Kolejność, odmowa i restart | Wniosek statyczny |
|---|---|---|
| Zwykły zapis | Wersja i hash, stan/authority, odczyt receipt, CAS K/B/R/T oraz draft/intent/preflight, walidacja efektu i zapis wspólnej transakcji ROOT+efekty+receipt. Compile poza transakcją wymaga ponownego porównania przed mutacją. Abort bez efektu; po utracie odpowiedzi sprawdzić receipt. | Projekt równoważny dla zapisów jednej bazy, warunek mieszanych uczestników poniżej. |
| Retry receipt | Po bieżącej autoryzacji stałego kontekstu i kontroli wersji odczytać receipt przed odrzuceniem wyłącznie za stare B/R/T. Dopasować scope, id, key, hash, typ i zapisany wynik; odmówić przy zmianie kontekstu, treści lub kolizji. CAS-only zachowuje marker i identyfikator celu. | Brak nowej mutacji lub instrukcji po restarcie. |
| PREPARED i instrukcja | Trwale PREPARED przed instrukcją. Pod wspólnym lockiem odczyt aktualnego K oraz receipt **świeżego** COMMITTED i aktywnego intentu/kroku, identyczny plan/hash i rewizja; wynik przyjmowany tylko przez żywe wywołanie, nie z retry/reload. Po utracie odpowiedzi UI odczytuje intent i uruchamia istniejące recovery. PHYSICAL_CONFIRMED i FINAL odrębne commity; PARTIAL/NONE/UNKNOWN bez automatyzacji. | Sprawdzić również opóźnioną dostawę po zmianie K przed prezentacją; dowód wykonawczy przenieść wyłącznie do odrębnej autoryzacji. |
| ROOT_PREPARED | Wspólny rzeczywisty lock, sprawdzić K, brak innego przejścia i fizycznego intentu, źródło, hash, pojemność i wymagane ochrony poprzedniej gałęzi. Atomowo zapisać binding i zwiększyć R/T. | Zmiana rewizji/brama zastępują odrzucanie starego fence dla nowego zapisu. |
| LOCAL_PREPARED | Pod tym samym lockiem CAS pełnego starego LOCAL; istniejący ROOT wymaga identycznego trwałego bindingu ROOT_PREPARED. Bootstrap bez ROOT wymaga UNASSIGNED, zgodnej konfiguracji i LOCAL revision. Retry identycznego bindingu bez duplikacji; anulowanie wyłącznie przed MAIN według istniejących reguł. | Brak fallback i nadpisania innej próby. |
| MAIN_COMMITTED | Dopasować oba rekordy do bindingu, CAS przed mutacją; zapisać docelowy ROOT, dane i receipt w jednej transakcji. Nowa generacja/epoka lub dotychczasowe zasady aktywacji; stara gałąź chroniona. | Crash przed MAIN oznacza ponowne użycie pierwotnego wejścia; po MAIN nie odtwarzać skutku. |
| LOCAL_COMMITTED → FINAL | Wyłącznie po sprawdzeniu MAIN receipt; CAS LOCAL zmienia kontekst i zapisuje zakończony identyfikator. Następnie osobna transakcja MAIN sprawdza binding, K i LOCAL, dopisuje FINAL odwołujące się do MAIN i usuwa blokadę przejścia. Retry FINAL zwraca receipt. | Niezgodność lub brak receipt blokuje. Zamknięcie może oprzeć się na trwałym MAIN bez ponownego importu. |
| Restore i activation | STANDARD/EMERGENCY osobne bramy, właściwy format i CHECKSUM, źródło i poprzednia ochrona, obowiązkowy lock i aktualny K; powtórzyć kontrole pod lockiem przed MAIN. Aktywacja STANDARD wyłącznie po aktualnych kontrolach gotówki i każdego koloru oraz braku blokad. EMERGENCY utrzymuje odmowę finansów. | Dodatkowy problem wersji źródła i celu w B03. |
| AUTO | W stabilnym starcie po pełnym inspect i po istniejących triggerach wznowić discovery. Kolejność locków `backup-auto → backup → writer`; każda faza odczytuje bieżące K i job. Zawsze identyczny identyfikator z trwałego dowodu źródłowego; ponowna kwalifikacja po zapisie/readback, tylko VERIFIED rzeczywistego pliku spełnia obowiązek. Crash nie wycofuje finansów, restart odtwarza discovery z audytu i plików. | Nie utrwalać uprawnienia po opuszczeniu locka. Cleanup jest osobną granicą poniżej. |
| Cleanup | Zachować lock przez sprawdzenie K, identyfikację celu i kontrolę zatrzymywanych plików, ich readback i usunięcie. Brak pliku oznacza ponowną inwentaryzację, a nie dowód sukcesu. Crash zostawia zweryfikowaną nową i wymagane zachowane kopie; dopuszczalne pierwszeństwo ochrony nad limitem 2+1+1. | **BLOCKED: GAP-AS06-01.** |
| PWA, opóźniony SW, stary kod | Wspólny obowiązkowy lock i ponowna kontrola ROOT/LOCAL, wersji, K, stanu procesu i oczekiwanego źródłowego/docelowego builda. Sprawdzić kompletny cache i potwierdzony cel wiadomości przed przełączeniem. Odmówić przy grze/szkicu/intencie, przejściu, migracji, blokadach, niezakończonych kontrolach, niespójności obu baz lub nieznanym protokole. | **BLOCKED: GAP-AS06-02.** |

### GAP-AS06-01 — fallback zapisu i nieatomowe usunięcie pliku

`guards.ts:46–53` dopuszcza zwykły zapis bez Web Locks, a `writer.ts:342` może zatwierdzić go w MAIN. `backup/retention.ts:125–139` i `backup/obligations.ts:75–96` sprawdzają kontekst i pliki oddzielnie od `removeEntry`. Minimalne przeplecenie: A pod Web Lock sprawdza K i pliki, B z niedostępnym API przyjmuje zwykły zapis z tym samym K, A usuwa plik po zmianie B/R/T. Kolejny odczyt CAS przed wywołaniem OPFS skraca okno, lecz go nie eliminuje. Obecny expiry nie dowodzi atomowości OPFS albo braku tego mieszanego przypadku. T08/T12 dowodzą oddzielnie konkurencji i fallbacku; nie wykazują tej granicy. Jedna instancja nie rozstrzyga opóźnionego workera ani różnej dostępności API.

Do decyzji: (1) utrwalać ścisłą bramę procesu w MAIN, respektowaną także przez fallback, z trwałymi etapami cleanup, ponownym readback i bez TTL/właściciela writera; wymaga dopuszczenia konkretnego procesu i odzyskania po crash. (2) Wstrzymać destrukcyjny cleanup w środowisku bez wykazanej wspólnej serializacji, pozostawić nadmiar kopii i zachować dowody; wymaga ustalenia warunku, który da się sprawdzić także dla opóźnionych wykonawców. Samo zachowanie starego fencing bez rozwiązania konfliktu między fallbackiem a OPFS nie dowodzi równoważności.

## B03 — konkretna propozycja wersji i warunki odtworzenia

| Warstwa | Stan i proponowany następca |
|---|---|
| Polecenie/receipt | Koperta zapisu i przejść V2 `contractVersion: 2` ze ścisłym rozłącznym rodzajem i pełnym kontekstem. Zapis V1 odrzucić przed transakcją w V2. Zachować bajty, hash i znaczenie starych receipt; adapter czytający nie generuje za nie nowych hashy ani nie wznawia V1 jako nowej operacji. |
| MAIN/LOCAL | Propozycja baseline Dexie 2, IndexedDB 20 dla obu. ROOT `schemaVersion: 2`, LOCAL `recordVersion: 2`. Oddzielne rozpoznanie fizycznych wersji i walidacja kluczy/indeksów; wersji mieszanej nie traktować jak ABSENT. Wspólny lock zachowuje dotychczasową nazwę dla danego originu. |
| Build/SW | Protokół aktualizacji V2, oddzielna przestrzeń selektora cache V2, ścisły source/target buildId, cache hash, wersje obu magazynów i CAS K. Build o zakresie V2 nie otwiera do zapisu V1. Fizyczne podniesienie wersji w tych samych nazwach blokuje późniejsze otwarcie V1; istniejąca karta może blokować upgrade i powinna zostać zamknięta lub jawnie odmówiona. Konkretny mechanizm wejścia V1 → V2 pozostaje w GAP-AS06-02. |
| Backup/restore | HomeBackupV1 jako istniejąca obudowa JSON NONE + SHA-256, z rozłącznym payloadem pełnym V1 albo V2 według `schemaVersion`; PRE_OPENING `configurationVersion: 1` pozostaje. `format.ts` wybiera walidator i bramy według źródła, niezależnie od runtime baseline; V1 wymaga wiarygodnego readback, ścisłej projekcji V1, starych danych/receipt bez przepisania, a V2 odrębnej docelowej walidacji przed MAIN. Nie interpretować kopii V1 jako aktualnego dowodu obowiązkowej kopii V2. |
| PWA/środowisko | Stały zatwierdzony origin TEST i oddzielny PROD, bez transferu, zgodnie z INFRA-01-C3. Karta/worker V1 nie zmienia selektora V2; cache V2 nie musi ufać opóźnionej V1 wiadomości. Wznowienie starego shell w fazie odcięcia jest tylko do bezpiecznego odzyskania, a otwarcie V2 z czytnika V1 musi odmówić. |

### Ścieżki sukcesu, odmowy i odzyskania

- **ABSENT:** potwierdzić brak obu baz lub brak rekordów według ścisłych reguł, pod lockiem. Stworzyć parę V2 jawnie, żadnego odczytu błędu jako pustej bazy. Mieszana para po awarii pozostaje zablokowana do rozstrzygnięcia trwałego etapu.
- **Pre-opening TEST:** kopia PRE_OPENING V1 z 3 graczami i 5 definicjami, readback i porównanie ID, nazw, nominałów, wyglądu i hasha. Pod wspólnym lockiem oba magazyny zgodne z UNASSIGNED, brak ROOT, aktywnego bindingu i operacyjnych rekordów. Jawny restore do autoryzowanej pary V2, atomowy zapis konfiguracji. Przed potwierdzeniem zachować źródło i kopię; w razie awarii wznowić z tej kopii po ustaleniu trwałego etapu. Nie inicjować bilansu dla próby C3.
- **Brak ROOT z rozpoczętym bootstrapem (O4):** LOCAL transition oznacza odmowę aktualizacji i konfiguracji. Kontynuacja tym samym poleceniem/hashem albo legalne anulowanie przed MAIN. Aktualizacja wyłącznie po kolejnej jawnej decyzji w stabilnym stanie.
- **Pełna kopia V1:** zachować możliwość odczytu i jawnego STANDARD RESTORE do autoryzowanej pary V2 z nową generacją, ochroną poprzedniej gałęzi i pełnymi kontrolami; EMERGENCY pozostaje finansowo zablokowane. Odrzucić nieznaną wersję, niewłaściwe środowisko, niespójność danych, fizyczne layouty i niezweryfikowane źródła. Nie wykonywać konwersji żywej syntetycznej bazy finansowej. Przy braku potwierdzonego odtworzenia zachować starą instalację i kopię.
- **Stan danych:** deklarację właściciela o braku rzeczywistych danych v5 zawierają DEC-555/DEC-578 B (`AGENTS.md:55`, `docs/09-project-decisions.md:884`). To podstawa planu, bez inspekcji fizycznego urządzenia.

### GAP-AS06-02 — most PWA i odcięcie starego formatu fizycznego

`home.tsx:190–205` V1 wysyła owner/generation/B/R/epoch/fence, bez protokołu, source/target build i LOCAL revision. `service-worker.txt:40–77` V1 czyta jedynie ROOT, przy istniejącej pustej tabeli akceptuje brak ROOT nawet podczas LOCAL_PREPARED. Minimalny przykład: V1 przygotowuje potwierdzenie na konfiguracji A, przerwany bootstrap zapisuje LOCAL binding lub operator zmienia konfigurację na B bez ROOT; stara wiadomość nie wiąże tego stanu. Nowy ścisły SW musi ją odrzucić, lecz obecny shell nie potrafi wysłać V2. Ponadto `schema.ts:95–141` odrzuca inną wersję przed otwarciem, `format.ts:48–52` wiąże odczyt z jednym baseline, a same dwa IndexedDB i Cache Storage nie mają wspólnego atomowego commitu. Prosta zmiana numerów ani odtworzenie do drugiej niezależnej nazwy nie dowodzą odcięcia zapisu starej gałęzi.

Do decyzji: zatwierdzić osobny kompatybilny most jawnego potwierdzenia na tym samym originie z inwentaryzacją full ROOT/LOCAL, świeżym bindingiem V2 i planem trwałych etapów odcięcia/wznowienia; określić sposób pozostawienia V1 otwieralnego do recovery przed odcięciem, gdy wersja lub plik nie pasują. Alternatywa: osobny jawny tryb tylko do eksportu V1 i zweryfikowanego restore w bezpiecznie odciętym V2, z zaakceptowaną procedurą właściciela. Nie proponuje się automatycznego kasowania, zmiany originu ani niejawnej migracji.

## Minimalna regresja po odrębnej autoryzacji

Współdzielić T03/07/08/10–12 dla wersji, restartu, CAS, receipt i zamków. Przepiąć T09 na stary kontekst/kontrakt z odmową przed skutkiem; wycofać tylko asercje właściciela lease, renew/expiry/takeover. G05/06/10, P01–06 i R04/R06A zachowują fizyczne i finansowe oracle. B01–B09 współdzielą readback, retencję, restart i restore. S29/S30 wraz z O4 i C3 zachowują testy aktualizacji, danych i platformy. Bez nowych modeli formalnych.

## Indeks skanu na bazowym SHA

Indeks poniżej grupuje wszystkie trafienia w plikach śledzonych. Linie zgrupowane według ścieżki; zamrożone JSON-y i raporty pozostają dowodami. Terminy ownerId/authority sprawdzono oddzielnie od słów kluczowych, ponieważ duża część dotyczy domeny finansowej lub trwałego kontekstu, a nie lease.

Metoda: `git grep -inIE` dla `fenc|writer.?lease|takeLease|\blease\b|włącz zapis` na HEAD, 148 śledzonych plików. Skan dodatkowy przez `rg`: owner/ownerId w API, argumenty lock/CAS, fallback, nazwy scope, baseline, LOCAL, format, manifest/cache i fixture. Wyłączenia: nieśledzone wygenerowane pliki i zależności, binaria. Generator i historyczne źródła uwzględniono.


### Runtime

- `app/analysis/allocation-source.ts`: 14, 15, 17, 72
- `app/backup/activation.ts`: 56, 57
- `app/backup/automatic.ts`: 51
- `app/backup/coordinator.ts`: 34, 35, 116, 117, 158, 161, 298
- `app/backup/importer.ts`: 155, 181, 182, 193
- `app/backup/obligations.ts`: 19, 77, 95
- `app/backup/retention.ts`: 137
- `app/game/bootstrap.ts`: 168
- `app/game/index.ts`: 17, 64, 65, 141, 143, 144, 147
- `app/game/redemption-backup.ts`: 21, 22
- `app/storage/internal/guards.ts`: 36
- `app/storage/internal/state.ts`: 55
- `app/storage/internal/transition.ts`: 259, 267, 268, 277, 290
- `app/storage/internal/writer.ts`: 11, 76, 78, 86, 87, 88, 89, 91, 92, 103, 104
- `app/ui/commands.ts`: 33, 35
- `app/ui/home.tsx`: 143, 186, 197, 204, 229
- `app/ui/service-worker.txt`: 73, 76

### Schemat

- `spec/schemas/final-05.schema.json`: 8, 215, 216, 353, 369

### Generator

- Brak bezpośrednich trafień. `scripts/generate-contracts.mjs` czyta kontrakty V1 i nakłada profile runtime. `scripts/pwa.mjs` generuje SW i manifest.

### Testy

- `tests/browser/backup.spec.ts`: 38, 39, 139
- `tests/browser/finance.spec.ts`: 10
- `tests/browser/financial-harness.ts`: 152, 159
- `tests/browser/game-harness.ts`: 61, 74, 77
- `tests/browser/game.spec.ts`: 1184, 1188, 1197
- `tests/browser/harness.ts`: 12, 38, 93, 94, 191, 239, 303, 323, 326, 359
- `tests/browser/home.spec.ts`: 50, 51, 73, 150
- `tests/browser/import.spec.ts`: 84, 191
- `tests/browser/storage.spec.ts`: 87, 108, 122, 158, 160, 184, 204, 207, 208, 210, 212, 217, 218, 220, 221, 229, 243, 284, 332, 343, 345, 349, 376, 394, 396, 407, 410
- `tests/pwa/offline.spec.ts`: 16, 17, 29, 55
- `tests/spec/test_arch_simplify_04c1.py`: 187, 411, 413, 417, 418, 419, 420, 425
- `tests/spec/test_arch_simplify_04c2.py`: 419, 421, 780
- `tests/spec/test_atomicity.py`: 101, 104
- `tests/spec/test_continuation.py`: 206, 207, 296
- `tests/spec/test_domain.py`: 19, 106, 107
- `tests/spec/test_r12_integrity.py`: 24, 246, 325, 326
- `tests/spec/test_r14_history.py`: 49, 73
- `tests/spec/test_retained.py`: 92

### Walidacja historyczna

- `tools/spec-validation/atomicity.py`: 13, 39, 61, 86, 165
- `tools/spec-validation/authority.py`: 18, 53, 74, 75
- `tools/spec-validation/closure_paths.py`: 3
- `tools/spec-validation/commands.py`: 17
- `tools/spec-validation/evidence_arch04c1.py`: 28, 41, 46
- `tools/spec-validation/evidence_arch04c2.py`: 34
- `tools/spec-validation/evidence_r12.py`: 142, 144
- `tools/spec-validation/freshness.py`: 10
- `tools/spec-validation/import_coordinator.py`: 64, 194, 195, 278, 424, 425, 426
- `tools/spec-validation/integrity.py`: 78, 79
- `tools/spec-validation/recovery_history.py`: 97
- `tools/spec-validation/schemas.py`: 335

### Normy, raporty i rejestry

- `AGENTS.md`: 16, 25, 61, 67, 79
- `coordination/acceptance/UI-02.md`: 5
- `coordination/commands/ARCH-SIMPLIFY-06-R1-CLOSE.md`: 6, 7, 10
- `coordination/commands/UI-02A.md`: 3, 8, 12
- `coordination/decisions/ARCH-SIMPLIFY-06.md`: 2, 6, 7, 8, 9, 10, 11, 14, 15, 20, 21, 23, 25
- `coordination/decisions/UI-02-GAP.md`: 6, 9, 10
- `coordination/handover/UI-01-plan.md`: 10, 31, 130, 166, 172, 207
- `coordination/reports/chatgpt/ARCH-SIMPLIFY-06-R1.md`: 3, 6, 8, 9, 10, 12, 15, 18, 21
- `coordination/reports/claude/INITIAL-ANALYSIS.md`: 30, 51
- `coordination/reports/claude/UI-01.md`: 12
- `docs/01-functional-specification.md`: 34
- `docs/03-architecture.md`: 25
- `docs/04-data-model.md`: 30
- `docs/05-ui-design.md`: 22
- `docs/06-migration-plan.md`: 12
- `docs/07-test-plan.md`: 263
- `docs/08-audit-requirements.md`: 17
- `docs/09-project-decisions.md`: 192, 660, 737, 889, 895, 907, 921
- `docs/10-deployment.md`: 11
- `docs/13-financial-ledger-specification.md`: 66
- `docs/14-state-machine-specification.md`: 60
- `docs/16-backup-and-recovery.md`: 101
- `docs/17-chip-engine-specification.md`: 103
- `docs/18-requirements-traceability-matrix.md`: 176
- `docs/19-operational-recovery-and-reconciliation.md`: 102
- `docs/21-database-integrity-and-data-model.md`: 51, 226
- `docs/22-device-transfer-migration-and-restore-protocol.md`: 12, 48, 63, 134
- `docs/24-chip-allocation-solver-specification.md`: 50
- `docs/25-nested-data-contracts-and-validation.md`: 37, 61
- `docs/26-reference-test-fixtures.md`: 35
- `docs/27-detailed-data-contracts.md`: 188
- `docs/29-backup-hash-projections.md`: 35
- `docs/30-home-backup-and-restore.md`: 16
- `docs/30-home-backup-test-impact.json`: 330
- `docs/31-home-device-transfer.md`: 9
- `docs/34-home-contracts-and-safety.md`: 12, 17, 31
- `docs/35-home-active-tests.json`: 1916, 4276
- `docs/35-home-test-impact.json`: 2171, 4584
- `docs/35-home-test-optimization.md`: 59
- `docs/36-home-consolidation.md`: 19
- `docs/39-p1-revisions-locks-capacity.md`: 13, 18, 21, 40, 45
- `docs/40-p1-settings-errors-commands.md`: 32, 51
- `docs/41-p1-command-revision-matrix.md`: 69
- `docs/42-p1-write-safety.md`: 6, 11, 13, 109
- `docs/43-p1-transition-recovery-closure.md`: 7, 10, 18, 56, 85
- `docs/48-p1-fin-final-contracts.md`: 66
- `docs/50-p1-init-bootstrap-contract.md`: 8, 23
- `docs/52-p1-solver-work-proof-validation.md`: 40
- `docs/56-p1-final-audit.md`: 25, 46
- `docs/58-p1-final-approved-contracts.md`: 31
- `docs/59-p1-final-write-contracts.md`: 22, 42
- `docs/60-final-02-operation-and-control-contracts.md`: 74, 80
- `docs/61-final-02-root-history-and-backup-contracts.md`: 11, 13, 14, 15, 18
- `docs/62-final-03-atomic-write-and-recovery-contracts.md`: 71, 125, 131
- `docs/63-final-03-technical-process-contracts.md`: 36, 50, 54
- `docs/65-final-04-capacity-proof.md`: 21
- `docs/68-final-05a-canonical-data-contracts.md`: 65, 138, 162, 527, 547, 984, 986, 987, 988, 991, 1092, 1106, 1110
- `docs/69-final-05-validation-report.md`: 73
- `docs/71-final-05-r12-validation-report.md`: 14
- `docs/80a-arch-simplify-04c1.md`: 9, 17, 19, 23
- `docs/80b-arch-simplify-04c2.md`: 17
- `docs/81c-arch-simplify-05c-consolidation.md`: 46
- `docs/83-g1-final-close.md`: 25
- `docs/85-dec-578-simplification.md`: 36, 42, 54
- `docs/86-dec-578-active-contract.md`: 7, 34, 40, 56
- `docs/87-dec-579-plan-confirmation.md`: 3, 41, 55
- `docs/88-dec-580-chip-redemption.md`: 6, 49
- `docs/89-dec-581-participant-exit.md`: 22
- `docs/90-dec-582-exit-without-chips.md`: 6
- `docs/91-dec-583-redemption-backup-responsibility.md`: 7
- `docs/dev/DEV-02-results.md`: 11, 29
- `docs/dev/DEV-04-CLOSE-R1-FINAL-results.md`: 7
- `docs/dev/DEV-04-SIMPLIFY-02C-CLOSE-results.md`: 7, 15
- `docs/dev/DEV-04-SIMPLIFY-02C-results.md`: 21
- `docs/dev/DEV-04-SIMPLIFY-03-results.md`: 20, 33
- `docs/dev/DEV-04-results.md`: 85
- `docs/dev/DEV-05A-results.md`: 9
- `docs/dev/DEV-05B-results.md`: 10, 12
- `docs/traceability/arch-simplify-01-impact.json`: 470, 804, 844, 1245, 1431, 1542, 1556, 1899
- `docs/traceability/arch-simplify-03-results.json`: 194, 195, 292, 293, 2693, 2694, 7899, 9387
- `docs/traceability/arch-simplify-04c1-results.json`: 1889, 2029, 2050
- `docs/traceability/arch-simplify-04c2-results.json`: 9399, 13895, 14149
- `docs/traceability/arch-simplify-05a-results.json`: 781
- `docs/traceability/dec-578-impact.json`: 1559, 4464, 4912, 5422, 5448, 5493, 10122, 10125, 18825, 18829, 19128, 19809, 19905, 20025, 20129, 22761, 25365, 25682, 26103, 31105, 31177, 35907
- `docs/traceability/decisions.json`: 1033, 3428, 3668, 3926, 3932, 3944
- `docs/traceability/final-05-r1-invariant-coverage.json`: 297, 306
- `docs/traceability/final-05-r1-results.json`: 1092, 1094, 2325, 2335
- `docs/traceability/final-05-results.json`: 1533, 1926, 4206, 7833, 8279, 8962, 13009, 13057, 13117, 13169, 14485
- `docs/traceability/p1-final-review.json`: 74
- `docs/traceability/requirements.json`: 486
- `docs/traceability/test-catalog.json`: 1712
- `tasks/DEV-02.md`: 10, 24
- `tasks/DEV-03.md`: 11
- `tasks/DEV-04-SIMPLIFY-01-CLOSE-R1.md`: 10
- `tasks/DEV-04-SIMPLIFY-01-CLOSE.md`: 23, 30, 47
- `tasks/DEV-04-SIMPLIFY-01.md`: 16, 22
- `tasks/DEV-04-SIMPLIFY-02.md`: 16, 25
- `tasks/DEV-04-SIMPLIFY-03.md`: 8
- `tasks/DEV-04.md`: 11
- `tasks/DEV-05.md`: 16, 30, 36, 61
