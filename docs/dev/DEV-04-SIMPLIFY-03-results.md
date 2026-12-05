# DEV-04-SIMPLIFY-03 — końcowy odbiór DEV-04

Właściciel zaakceptował DEV-04-SIMPLIFY-03 dla `007f8d54cfc8becc2e329b8db67ace993bbb7a5c` w PR #5. Odbiór obejmuje G01–G12, U01–U05, P01–P08, R01–R05 i R06A w zakresie DEV-04. P08 w części rzeczywistego restore oraz R06B pozostają OPEN w DEV-05. G1 READY. G2 NOT EVALUATED.

Właściciel odebrał 02C-CLOSE dla `ba0777d10f862f9b4cd4790f74c6828decc524f6`. Testowany commit integracji to `39606c2b9d2b4017530c8c7b9a02438e6e07d38f`. Zakres wykonawczy obejmuje DEC-578–583 i istniejące handlery DEV-04. [PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5) · [Macierz](../traceability/dec-578-impact.json)

## Odbiór G01–G12

| Scenariusz | Dowód w Chromium/IndexedDB lub wspólna asercja | Wynik w DEV-04 |
|---|---|---|
| G01 | Otwarcie TEST, aktualna alokacja i skład, blokady braku kontroli i nieaktualnego hasha. | PASS. Otwarcie na originie PROD pozostaje G2. |
| G02 | Buy-in, wielokrotne rebuy CASH/RESERVE, nadwyżka i częściowe recovery. Niezależne asercje sprawdzają Wn/Ma, CASH, rezerwy, pulę i każdy kolor. | PASS |
| G03 | Udowodnione uzupełnienie niedoboru i ponowne liczenie; odmowy CR04, CR05/06 i CR08 według DEC-574/575/578. | PASS w aktualnym kontrakcie |
| G04 | Wymiana równowartościowa, rozbieżności kolorów, trwała wersja zestawu; legalna obserwacja UNPLANNED z granicą wymiany. | PASS |
| G05 | Reload przy PREPARED, brak powtórzenia instrukcji, UNKNOWN utrzymuje ochronę, obserwacja NONE umożliwia legalne zakończenie. | PASS |
| G06 | FULL, PARTIAL, kroki FINISH, trwała obserwacja po restarcie i rzeczywista kompensacja. | PASS |
| G07 | Powrót z liczenia, odrzucenie podmiany kolorów tej samej wartości, terminalne rozliczenie dokładnej puli. | PASS |
| G08 | Usunięcie uczestnika, REFUND/KEEP i anulowanie po wymianie; jednokrotne rozliczenie finansowania. Po dodatnim zwrocie lub EXITED anulowanie odmawia. | PASS |
| G09 | METADATA_ONLY po rozliczeniu gry ze zwrotami i EXITED zachowuje poprzednią migawkę oraz całą treść finansową. Wycofane korekty i ponowne rozliczenie odmawiają. | PASS w aktualnym kontrakcie |
| G10 | Atomowe P/C/F, rollback po abort, dwie karty, CAS i restart procesu Chromium z odczytem historycznego receipt, fencing i ROOT/LOCAL. | PASS |
| G11 | Nieznana przestrzeń, odmowa preflight i wstrzyknięta quota zachowują poprzedni obraz lub nierozliczony intent; legalne wznowienie. | PASS w DEV-04. Koszt plików i quota docelowego urządzenia pozostają DEV-05/G2. |
| G12 | Druga gra po obowiązkowej kontroli kasowej bez wymagania wcześniejszej kopii zewnętrznej. Historia i zlecenia AUTO pozostają trwałe. | PASS |

## Współdzielone kryteria DEC-578–583

| Kryteria | Dowód i wynik |
|---|---|
| U01–U05 | PASS. Ścisłe METADATA_ONLY i odmowy przed mutacją, rzeczywiste recovery i blokada przy nierozliczonej rozbieżności, CAS, rollback i retry. Integracja G09 porównuje migawkę po odjęciu zmiany daty oraz całe tabele kont, księgi, ruchów, intentów i uczestników. |
| P01–P07 | PASS. PLAN_CONFIRMED w BUY_IN/REBUY, zwrocie i krokach recovery. Odmowa obcego intentu i kroku, hasha, generacji lub rewizji, brak automatycznego FULL, legalne PARTIAL/NONE/UNKNOWN i kompensacja. Sprawdzono abort, współbieżność, ponowienie i niezależną arytmetykę. |
| P08 | PASS dla trwałości w aplikacji i ponownego odczytu po restarcie procesu. Pełny restore z rzeczywistego pliku pozostaje otwarty w DEV-05. |
| R01–R02 | PASS. Wielokrotne zwroty, rebuy z rezerwy, stały CASH, kolor i Wn/Ma, podpisany wkład netto, zero sumy wyników i rozliczenie wszystkich uczestników. |
| R03–R05 | PASS. Oba warianty EXITED, routing do rozliczenia, odmowy i bramy anulowania, częściowy skutek pełnego zwrotu, kompensacja bez terminalnego faktu, abort, retry i restart. |
| R06A | PASS. Jedno trwałe ID zlecenia AUTO dla właściwego commita, autoryzacja ROOT/LOCAL, lease i Web Locks, odroczenie przy niestabilności, zachowanie obowiązku po abort i restarcie. Próba integracyjna potwierdza, że późniejsza korekta metadanych zachowuje zestaw źródeł zleceń AUTO. |
| R06B | **OPEN w DEV-05.** Wykonawca pliku, readback i potwierdzenie, awarie, rotacja 3+1+2, ochrona kopii końcowej, rzeczywisty restore. [Kryteria DEV-05](../../tasks/DEV-05.md) |

Próby uruchamiają rzeczywisty dispatcher, Dexie, IndexedDB i Web Locks. Dane, deklaracje operatora, granice quota i awarie są syntetyczne. Podstawowy ekran TEST/PROD jest oddzielony od testowego harnessu API. Build PROD nie dowodzi wykonania gry na originie produkcyjnym ani właściwości docelowego urządzenia.

## Inwentarz i dyspozycja poleceń

Wygenerowany kontrakt ma **19 tabel, 56 poleceń, 86 akcji i 24 typy audytu**. Dyspozycja z mapy DEV-04 zachowuje 44 handlery w `gameRules` (w tym CHIP_REDEMPTION), dwa polecenia otwarcia w koordynatorze bootstrap, osiem poleceń w zakresie DEV-05 oraz dwa polecenia aktualizacji w DEV-07. Korekta publiczna jest zawężona do METADATA_ONLY, a ewidencyjna naprawa CR05/06 wycofana. Bootstrap historii PROD pozostaje próbą środowiskową. Nie zmieniono kodu wykonawczego w SIMPLIFY-03. Rozszerzono jedną istniejącą próbę o korektę metadanych po rozliczeniu zwrotów, bez dodania przypadku testowego.

Zachowano 583 decyzje, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. GAP-001–014 i B06 pozostają według rejestru. W szczególności pełne V0–V6 nowych ścieżek importu, zachowanie dużych obrazów i rzeczywista quota wymagają dalszych dowodów. Spójność katalogu i sprawdzone ścieżki DEV-04 nie stanowią dowodu zamknięcia tych luk. [Rejestr GAP](../traceability/gaps.json)

## Regresja i pokrycie

| Kontrola | Wynik lokalny |
|---|---|
| Typecheck, lint, build TEST/PROD i lekka kontrola katalogu | PASS |
| Testy aplikacyjne | 189 PASS, 0 FAIL, 0 SKIP |
| Chromium/IndexedDB | 56 PASS, 0 FAIL, 0 SKIP |
| Osobny przebieg finansowy Node | 17 PASS, 0 FAIL, 0 SKIP |

| Pomiar V8 | Linie | Gałęzie |
|---|---:|---:|
| Cykl gry | 92,12% | 88,53% |
| Plan fizyczny i obserwacje | 100,00% | 99,09% |
| Operacje gry | 95,26% | 97,01% |
| Recovery | 90,55% | 86,41% |
| Terminalny zapis | 97,91% | 90,90% |
| Anulowanie i zamknięcia | 95,67% | 86,81% |
| Metadane i rewizje | 81,95% | 76,00% |
| Zwrot i wyjście | 91,21% | 96,47% |
| Projekcja zleceń AUTO | 92,70% | 65,57% |
| Writer | 97,14% | 93,39% |
| Warstwa storage łącznie | 78,40% | 85,29% |
| Finanse w Chromium | 81,32% | 90,85% |
| Finanse w osobnym przebiegu Node | 97,68% | 89,94% |

Pomiar Chromium agreguje 30 raportów głównych stron. Oddzielne profile użyte do restartów i dodatkowe karty dostarczają asercji zachowania poza zagregowaną telemetrią. Dotyczy to m.in. syntetycznego uznania poprawnej pary VERIFIED i BACKUP_VERIFIED w R06A. Wyniki gałęzi odzwierciedlają także warunki odrzucenia niespójnych rekordów, których wszystkie kombinacje pozostają niepokryte. Cel G2 obejmuje 95% linii krytycznych domen, wszystkie krytyczne gałęzie i niezależny audyt. Bez deklaracji spełnienia G2.

## Wynik odbioru i punkt odniesienia G2

W sprawdzonym zakresie DEV-04 pozostało **0 zidentyfikowanych nierozwiązanych Critical/High**. Właściciel potwierdził odbiór dla SHA podanego na początku raportu. Tabela pomiarów jest zamrożonym punktem odniesienia dla G2. Podczas odbioru G2 obowiązuje minimum 95% linii krytycznych domen oraz dowód zachowania dla wszystkich krytycznych gałęzi. Zachowano rozróżnienie między pomiarem Node i Chromium. G1 READY. G2 NOT EVALUATED. [Kryteria DEV-05](../../tasks/DEV-05.md)

Środowisko lokalne to Node 24.22.3, Python 3.12.14 i Chromium 156.0.8078.79 na Debian 13. Dokładne wyniki CI i SHA commita odbiorowego są w [kontrolach PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5/checks). Formalny przebieg wykonuje obowiązująca reguła CI.

```bash
npm ci
npx playwright install --with-deps chromium
npm run typecheck
npm run lint
npm test
npm run test:finance:coverage
GAME_COVERAGE=1 npm run test:storage
node scripts/game-coverage.mjs
npm run build
python tools/spec-validation/validate.py --check-catalog
gh pr checks 5
```
