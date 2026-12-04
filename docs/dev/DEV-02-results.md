# DEV-02 — trwała warstwa danych i bezpieczeństwo zapisów

**Zakres DEV-02 gotowy do przeglądu.** Bazą gałęzi `codex/dev-02` jest scalony `main` `7d9bd0623df24ea68a80ed8e7bf5bbd42c8b1af0` po odbiorze DEV-01. Testowano kod `6e62ff0c4fa6dff51b95bf42232e8bb38ca2c586`. G1 pozostaje READY, a G2 NOT EVALUATED. [Zadanie](../../tasks/DEV-02.md) · [Plan implementacji](../84-implementation-start.md)

## Zakres i źródła

| Obszar | Implementacja i granice |
|---|---|
| DB-01/02 — schemat i wersje | Dexie 4.4.7 i rzeczywiste IndexedDB. 19 tabel MAIN z indeksami 21/44, w tym osobne `gameParticipants`, unikalny klucz zdarzenia, `[technicalRevision+sequenceInCommit]`, sparse `[requestScope+requestKey]` i `[transitionIndexId+transitionIndexStage]`. Druga baza techniczna zawiera jeden klucz LOCAL i odczytuje `InstallationAuthorityRecordV1` z 61. Wersja logiczna 1, fizyczna wersja IndexedDB 10 według mapowania Dexie. Odczyt odrzuca inną wersję i niezgodne fizyczne indeksy przed użyciem magazynu. DEC-555 pozostawia pusty katalog adapterów. [Warstwa schematu](../../app/storage/internal/schema.ts) · [Kontrakt 21](../21-database-integrity-and-data-model.md) · [Kontrakt 44](../44-p1-staged-receipts-and-validation.md) |
| DB-03/08 — ROOT i LOCAL | Odczyt rozróżnia brak logicznych danych instalacji, UNASSIGNED, spójną parę, pięć etapów i błąd danych. Sprawdza ścisłe rekordy, generację, kontekst, dostępne wskazania ROOT i zgodność receipt etapowych. Jawna rezerwacja UNASSIGNED, CAS przed MAIN i kontrolowana rezygnacja implementują DEC-541. Po MAIN możliwe jest tylko wznowienie zgodnego bindingu. Koordynator sprawdza binding, treść polecenia i etapy pod wspólnym Web Lockiem, a także porównuje B/R/T i rewizję LOCAL. Stare dane przy brakującym LOCAL nie stają się nową instalacją. Po przerwaniu między niezależnymi commitami blokada pozostaje związana z trwałym stanem pośrednim. [Stan](../../app/storage/internal/state.ts) · [Przejście](../../app/storage/internal/transition.ts) · [Kontrakt 50](../50-p1-init-bootstrap-contract.md) · [Kontrakt 61](../61-final-02-root-history-and-backup-contracts.md) |
| DB-04/05/06 — wykonawca i writer | Rejestr zaufanych handlerów określa zakres tabel, klasę zapisu i obowiązkową akcję. Nie ma biznesowych handlerów podłączonych do aplikacji. Transakcja obejmuje ROOT, odczyty walidacyjne, wpisy i audit według reguły. Równoczesne efekty wybierają najwyższą klasę B > R > T. No-op i abort nie zwiększają rewizji, a wynik wraca po commicie. Jawne reguły CAS-only zezwalają na odpowiednie markery technicznych ustawień, szkiców i dwóch przejść powrotu. Podmiana historycznych zapisów jest odrzucana. Zmiana intentu wymaga następnej rewizji, zachowanego planu i historii obserwacji. Odnowienie lease przez obecnego właściciela zachowuje fence. Przy przejęciu po wygaśnięciu fence rośnie atomowo. Sprawdzane są kontekst, generacja, epoch, aktualny lease i blokady. Przy braku Web Locks wyłącznie ordinary MAIN ma fallback oparty na transakcji. [Wykonawca](../../app/storage/internal/writer.ts) · [Kontrakt 39](../39-p1-revisions-locks-capacity.md) · [Kontrakt 62](../62-final-03-atomic-write-and-recovery-contracts.md) |
| DB-07 — idempotencja | Aktualna autoryzacja poprzedza lookup receipt i porównanie klucza, hasha oraz ID; CAS poprzednich rewizji wykonuje się przy nowym skutku. STANDARD zwraca zapisany wynik, TRANSITION zachowuje osobne MAIN_COMMITTED i FINAL, a CAS-only odczytuje aktualny marker bez audytu. Hash polecenia to SHA-256 projekcji JCS w domenie `PL5:COMMAND:1`. Zwykła projekcja zawiera wersję, typ i payload bez powtórzonego typu. Bootstrap dodatkowo wiąże kontekst wejścia i przyjętą rewizję LOCAL wg 50. Polecenie nie korzysta z hasha planu. [Kontrakt 42](../42-p1-write-safety.md) · [Kontrakt 44](../44-p1-staged-receipts-and-validation.md) |
| DB-09/10 — granica pojemności i próby | Preflight przed nowym zobowiązaniem wymaga aktualnego kontekstu, zgodnego hasha polecenia, znanej przestrzeni na plan i rezerwę oraz zadeklarowanego kosztu w limitach formatu. Quota w trakcie zapisu zwraca właściwy błąd i zachowuje poprzedni stan. Pełne liczenie rezerwy dla operacji i docelowa quota pozostają w planie dalszego odbioru. Testy Playwright uruchamiają kod repozytorium i prawdziwe IndexedDB w Chromium. Syntetyczne adaptery i wejścia pozostają w `tests/browser`. [Bramy zapisu](../../app/storage/internal/guards.ts) · [Kontrakt 39](../39-p1-revisions-locks-capacity.md) · [CI DEV-02](../../.github/workflows/dev-02.yml) |

Ścisły graf i priorytet decyzji do DEC-574 pozostają bez zmian. DEC-573 utrzymuje odmowę CR04 bez intentu. DEC-574 blokuje aktywację finansów po EMERGENCY. Typy protokołu pozostają zgodne z 60–63. Syntetyczne MAIN i FINAL w testach sprawdzają kolejność zapisu oraz ochronę ROOT/LOCAL. Zweryfikowany plik, obliczenie sald otwarcia, potwierdzenia fizyczne i pełne ścieżki importu należą do przyszłych usług domenowych. Dla ochrony poprzedniej gałęzi koordynator sprawdza aktualność bindingu i jego kontekst. Testy nie poświadczają rzeczywistej kopii ochronnej. [Decyzje](../traceability/decisions.json) · [Granice G1](../83-g1-final-close.md)

## Wyniki techniczne

| Scenariusz | Ocena | Dowód w Chromium |
|---|---|---|
| T01 | PASS | Odczyt 19 fizycznych tabel MAIN i singletonu LOCAL. Weryfikacja rzeczywistych indeksów i odmowa duplikatu kolejności audytu; wiele zdarzeń bez receipt współdzieli sparse indeksy bez kolizji. |
| T02 | PASS | Pusta instalacja i jawnie zarezerwowany UNASSIGNED po przeładowaniu. MAIN nie zawiera ROOT ani wpisu otwarcia. |
| T03 | PASS | Odmowa przy rekordach bez ROOT, braku LOCAL, sprzecznej authority, zerwanej referencji i niespodziewanej logicznej lub fizycznej wersji. Zachowane poprzednie rekordy. |
| T04 | PASS | Zarejestrowany syntetyczny skutek w MAIN zapisuje rekord, ROOT i receipt w jednej transakcji. Brak handlera podlega odmowie. |
| T05 | PASS | Wstrzyknięty błąd podczas doklejania zdarzenia po pierwszym zapisie. Rzeczywista transakcja IndexedDB wycofała całość; obrazy przed i po są identyczne. |
| T06 | PASS | Klasy B/R/T, replay CAS-only, no-op bez audytu i odmowa przy maksymalnej rewizji. Próba kolejno potwierdziła efekt T ustawienia oraz efekt R szkicu i B syntetycznego zapisu. |
| T07 | PASS | Osobne próby starego tokenu ROOT, rewizji ustawienia i rewizji szkicu. Odmowa bez utraty nowszej wartości. |
| T08 | PASS | Dwie karty jednego originu, to samo wejściowe B/R/T. Dokładnie jeden commit i jedna odmowa przy Web Locks oraz przy fallbacku ograniczonym do MAIN. |
| T09 | PASS | Przyjęcie, odnowienie i przejęcie lease po kontrolowanym ustawieniu przeszłej daty wygaśnięcia. Stary fence, generacja i epoch odmawiają. |
| T10 | PASS | Zgodny retry przed CAS odczytuje jeden receipt. Konflikty treści, klucza i ID odmawiają. Zmieniona kolejność kluczy payloadu nie zmienia projekcji hasha. |
| T11 | PASS | Test odrzuca odpowiedź przy pierwszym wykonaniu, zamyka proces Chromium i ponownie uruchamia go z tym samym katalogiem profilu. Zapis i receipt występują pojedynczo. Osobne próby rezygnacji bootstrapu, wznowienia po przeładowaniu oraz pięciu etapów na istniejącej gałęzi wykazują brak automatycznego odblokowania. |
| T12 | PASS | Rzeczywisty Web Lock utrzymuje drugą kartę w kolejce. Brak API odmawia przejścia ROOT/LOCAL. Nieaktualny preflight, zły hash, nadmiarowy rozmiar, blokada gotówki i zły origin odmawiają. Kontrolowany QuotaExceededError w transakcji zachowuje obraz; próba nie wyczerpuje fizycznej pamięci urządzenia. |

[Próby przeglądarkowe](../../tests/browser/storage.spec.ts)

**Czyste archiwum testowanego commita.** `npm ci`, typecheck, lint, build TEST/PROD i lekka kontrola katalogu FINAL-05 zakończyły się powodzeniem. Regresja DEV-01 dała **169 PASS, 0 FAIL, 0 SKIP**. DEV-02 dał **25 PASS, 0 FAIL, 0 SKIP** w 24,2 s. Wykonano na Node 24.22.3, Pythonie 3.12.14 i Chromium 156.0.8078.79 uruchomionym przez Playwright 1.65.2.

## Odtworzenie

Node z `.node-version`, Python 3.12 i Chromium. Tryb zainstalowanej przeglądarki działa również przez ustawienie `CHROMIUM=/ścieżka/do/chromium`. Ciąg poleceń dla czystego archiwum:

```bash
git fetch origin codex/dev-02
repro=$(mktemp -d)
git archive FETCH_HEAD | tar -xf - -C "$repro"
cd "$repro"
npm ci
python -m pip install -r tools/spec-validation/requirements.txt
npm run typecheck
npm run lint
npm test
npm run build
python tools/spec-validation/validate.py --check-catalog
npx playwright install --with-deps chromium
npm run test:storage
```

## RTM, GAP i wejście DEV-03

Zachowano wszystkie 169 prób DEV-01 i historyczne dowody 735 modeli. Nie powtarzano pełnej regresji modeli. Dowody DEV-02 uzupełniają GAP-001/002 o rzeczywiste transakcje, dostępne referencje oraz warstwę strukturalną. GAP-011 otrzymuje próbę granicy preflight i kontrolowanego braku miejsca, a GAP-012 próbę odmowy dla niewłaściwego originu. Wszystkie GAP, B06 i FINAL-05 zachowują status OPEN, R1.4E PAUSED. Idempotencja obejmuje zachowaną gałąź i jej kontekst. Commity w dwóch odrębnych bazach mają osobne granice. [RTM](../18-requirements-traceability-matrix.md) · [Rejestr GAP](../traceability/gaps.json)

Po odbiorze DEV-02 wejściem DEV-03 są ścisłe rekordy, mechanizmy transakcji, CAS, receipt i preflight. Należy zarejestrować handler księgi i żetonów z niezależnym rachunkiem groszy, sald per właściciel oraz ruchów per kolor, a następnie wykazać reguły domenowe i integralność referencji. Pełne otwarcie, recovery fizyczne, pliki, migracja, transfer i PWA pozostają poza DEV-02. Próby na docelowych urządzeniach, pełne S01–S30 i 17 regresji v4 pozostają przed G2. [Plan](../84-implementation-start.md)
