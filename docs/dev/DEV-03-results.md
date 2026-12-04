# DEV-03 — Silnik finansowy i ewidencja żetonów

Bazą `codex/dev-03` jest `main` po scaleniu PR #3, `3a39c586a90e0cf263c3eb90ed8fd8c61b4e00fa`. Testowany commit kodu to `e9eb85d8d57909eacd81c4cabccbbedd9010ccd4`. G1 pozostaje READY, a G2 NOT EVALUATED. [Zadanie](../../tasks/DEV-03.md) · [Plan implementacji](../84-implementation-start.md)

## Co weszło do DEV-03

| Wymagania | Kod i sprawdzana granica |
|---|---|
| FIN-01–03 | Arytmetyka BigInt z kontrolowaną konwersją do bezpiecznych liczb całkowitych. Księga Wn/Ma, konto CASH w PLN, rezerwa per właściciel, pula per sesja, pochodne salda naturalne, zgodność CASH z zobowiązaniami. Otwarcie zapisuje stan zastany z `cashEffectType=NONE`. Kontrola przeliczonej gotówki daje osobny wynik, bez modyfikacji księgi. [Arytmetyka](../../app/finance/exact.ts) · [Księga](../../app/finance/ledger.ts) · [13](../13-financial-ledger-specification.md) · [15](../15-financial-scenarios.md) |
| FIN-04–05 | Kalkulatory otwarcia, carry, buy-in i rebuy, zwrotu, wypłaty, zamknięcia i rozliczenia. Finansowanie brutto zachowuje D i F w osobnych księgowaniach. Validator wiąże finansowanie z właściwym intentem lub poprzednią rewizją, sprawdza górną granicę zwrotu, jednorazowe zużycie źródła i zgodność audytu. Współdzielone księgowanie wymaga rozstrzygalnego przypisania reszty, a oddzielne transakcje pozostają dostępne. [Finansowanie](../../app/finance/funding.ts) · [48](../48-p1-fin-final-contracts.md) · [49](../49-p1-fin-funding-surplus-contract.md) · [58](../58-p1-final-approved-contracts.md) |
| FIN-06–08 | Projekcja zapasu na cztery koszyki i ewidencję netto sesji, przy zachowaniu historycznych nominałów. Kontrola kierunków, dostępności, tożsamości i wartości ruchów, dokładnych odwróceń oraz źródeł opartych na planach i potwierdzonych obserwacjach. Rozliczenie sprawdza wartość i każdy kolor osobno. [Żetony](../../app/finance/chips.ts) · [Obserwacje](../../app/finance/observations.ts) · [17](../17-chip-engine-specification.md) · [DEC-111/534](../09-project-decisions.md) · [DEC-558](../75-final-05-r14d-durable-contracts.md) |
| FIN-09 | Walidacja partii w transakcji DEV-02 przed zapisem. Rozmiar proponowanych rekordów, ROOT i audytu liczony w UTF-8 i porównywany z aktualnym preflight pod CAS. Ewidencyjna korekta używa istniejącego `CORRECTION_COMMITTED` i receipt STANDARD FINAL z pustym intentem. Granica odmawia CR04 w bieżącym kontrakcie i nie autoryzuje fizycznego skutku. [Integracja](../../app/storage/internal/financial.ts) · [Writer](../../app/storage/internal/writer.ts) · [59](../59-p1-final-write-contracts.md) · [62](../62-final-03-atomic-write-and-recovery-contracts.md) · [DEC-573](../83-g1-final-close.md) |
| FIN-10 | Oczekiwania liczbowe przepisano ręcznie z reguł i przykładów, w tym dokładne pozycje, salda oraz stan koszyków. Testy Chromium uruchamiają kod aplikacji nad Dexie i rzeczywistym IndexedDB. Adapter polecenia i dane syntetyczne istnieją w katalogu testów. [Testy silnika](../../tests/app/finance.test.ts) · [Próby Chromium](../../tests/browser/finance.spec.ts) |

## F01–F12

| Scenariusz | Wynik | Dowód |
|---|---|---|
| F01 | PASS | Maksymalne bezpieczne grosze i przepełnienie o 1, ułamek, NaN, nieskończoność, nielegalny znak, przekroczenie zapasu i granica 100 000 szt. na kolor. |
| F02 | PASS | Ręczny bilans 5000 gr = 4000 gr rezerwy + 1000 gr puli. Odmowa różnicy 1 gr, ujemnej rezerwy i niezerowej puli zamkniętej. Osobny wynik kontroli fizycznej gotówki. Techniczne konto otwarcia zeruje się po inicjalizacji. |
| F03 | PASS | Macierz startu z rezerwy, gotówki i mieszanego źródła. Dla B=700, D=500 i A=1000 rezerwa zużyta to 700, reszta to 200. Odmowa po przekroczeniu limitu lub braku środków. |
| F04 | PASS | 980 kolejnych kalkulacji rebuy oraz odrębne źródło rezerwowe. Przykład D=2500, A=1500, F=500, E=500 z oddzielną pozycją zwrotu. Odmowa mieszania źródeł rebuy i zwrotu przekraczającego wpłatę. |
| F05 | PASS | Wypłata, REFUND i KEEP, zamknięcie z terminalnym intentem lub audytem ewidencyjnym, dokładne dojście puli do zera. Odmowa powtórnego zamknięcia, zwrotu bez dowodu i zwrotu przekraczającego D−F. |
| F06 | PASS | Zbilansowana księga ze złym właścicielem lub sesją podlega odmowie. Testy sprawdzają duplikat tożsamości, udokumentowaną alokację gotówki oraz jednoznaczny i niejednoznaczny podział pozostałego carry. |
| F07 | PASS | Szósty kolor i nominał 7 gr, stary nominał 5 gr w istniejących ruchach, odmowa zduplikowanego nominału, nielegalnej krawędzi i przekroczenia aktualnego zapasu. |
| F08 | PASS | Wymiana równowartościowa bez wpisu finansowego. Odmowa nierównej wartości, rozdzielenia stron, odwołania do księgi i nieudokumentowanej wymiany recovery. Udokumentowana granica DEC-558 i planowany ruch rozliczony przez obserwację mają osobne próby. |
| F09 | PASS | Kontrola jednego żetonu i jednego grosza. W Chromium równowartościowa podmiana koloru odrzucona przed pierwszym zapisem, z identycznym obrazem 19 tabel i LOCAL. |
| F10 | PASS | Dokładne odwrócenie i poprawiona partia, zachowanie starej księgi, historii ruchów i rewizji, odmowa drugiego odwrócenia oraz brak przepływu gotówki w sprawdzonej korekcie. |
| F11 | PASS | Realny commit księgi, audytu i ROOT. Dwie karty, jeden commit i odmowa stale CAS. Po wykonaniu sześciu insertów wstrzyknięty błąd zapisu audytu wycofuje transakcję. Restart Chromium z tym samym katalogiem profilu i ponowienie po utracie odpowiedzi zwraca jedno trwałe potwierdzenie. |
| F12 | PASS | Nieznana przestrzeń, nieaktualny i brakujący preflight, zbyt mały koszt partii i brak zarejestrowanego handlera odmawiają. Wstrzyknięty `QuotaExceededError` zachowuje poprzedni obraz. CR04 jest odrzucany przed wywołaniem nawet syntetycznego handlera. |

## Regresja i odtworzenie

Z czystego archiwum testowanego commita przeszły `npm ci`, typecheck, lint, build TEST/PROD i lekka kontrola katalogu FINAL-05. Regresja Node dała **186 PASS, 0 FAIL, 0 SKIP** (169 wcześniejszych + 17 finansowych). Chromium dał **32 PASS, 0 FAIL, 0 SKIP** (25 wcześniejszych + 7 finansowych) w 34,2 s. Wykonano na Node 24.22.3, Pythonie 3.12.14 i Chromium 156.0.8078.79 uruchomionym przez Playwright 1.65.2.

Pomiar V8 dla `app/finance/*.ts` dał **98,91% linii i 91,07% gałęzi**. Linie per plik wyniosły 100,00% (`exact.ts`), 99,16% (`ledger.ts`), 97,41% (`chips.ts`), 99,50% (`funding.ts`) i 100,00% (`observations.ts`). Pomiar dotyczy modułów silnika. Granica IndexedDB ma osobne próby przeglądarkowe. Pokrycie wszystkich krytycznych ścieżek przed G2 pozostaje do wykazania. CI uruchamia testy finansowe w obu istniejących przepływach aplikacji. [CI Node](../../.github/workflows/dev-01.yml) · [CI Chromium](../../.github/workflows/dev-02.yml)

Node wg `.node-version`, Python 3.12 i Chromium. Zamiast instalowania przeglądarki Playwright można ustawić `CHROMIUM=/ścieżka/do/chromium`.

```bash
git fetch origin codex/dev-03
repro=$(mktemp -d)
git archive e9eb85d8d57909eacd81c4cabccbbedd9010ccd4 | tar -xf - -C "$repro"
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
npm run test:storage
```

## Odbiór i dalsza integracja

Dane przeglądarkowe są syntetyczne. Pełny fizyczny cykl operacji, aktualność kontroli, autoryzacja korekty względem całego cyklu gry i włączenie produkcyjnych handlerów wymagają DEV-04. Sprawdzona trwała ścieżka to ewidencyjna korekta rozliczenia. Pozostałe wzorce wykonano jako testy domenowe. Dowód REFUND/KEEP obejmuje przypisane transakcje per źródło. Ścieżki z celowo współdzielonymi zapisami zamknięcia wymagają ustalenia pełnego przypisania przed podłączeniem handlera. Walidator części wspólnej B04 sprawdzono na współdzielonych partiach korekty. Docelowy koszt całej rezerwy, quota rzeczywistego urządzenia, S01–S30 i 17 regresji v4 pozostają do odbioru w odpowiednich pakietach oraz przed G2.

Wyniki rozszerzają dowody GAP-001, GAP-002 i GAP-011 bez zmiany ich statusów. Zachowano historię 735 dowodów modelowych. DEV-04 po odrębnym odbiorze może użyć projekcji księgi i żetonów oraz istniejącego CAS, receipt i preflight, aby powiązać rzeczywisty trwały plan z autoryzowanym fizycznym skutkiem i terminalną partią. [RTM](../18-requirements-traceability-matrix.md) · [GAP](../traceability/gaps.json)
