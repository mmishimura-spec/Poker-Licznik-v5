# DEV-04-SIMPLIFY-02C — DEC-580 B1, DEC-581 i DEC-582 B

Baza zaakceptowana przez właściciela to `cbacb20dfd3ddc168c3b5bec1264fdaef3bbe3f9`. Commit implementacji to `b8243d6b930aac87b163cdda0987ad75a40ed9a3`. Pierwotna ocena wykonania kopii plikowej była PARTIAL. Odbiór po DEC-583 B rozdziela ją na R06A w DEV-04 oraz R06B OPEN w DEV-05. Właściciel zaakceptował R01–R05 dla `2e1e0f85aa4702cb4271d7946ea810861f8eceb4`. [Wynik R06A](DEV-04-SIMPLIFY-02C-CLOSE-results.md). [PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5) · [Macierz wpływu](../traceability/dec-578-impact.json)

## Implementacja

- `CHIP_REDEMPTION` przyjmuje trzy rozłączne wejścia. Dodatni zwrot tworzy plan bez gotówki w granicach stanów per kolor, z jednym `RESERVE_TRANSFER` do własnej rezerwy i ruchami `CHIP_REDEMPTION_RETURN`. Terminalny dodatni skutek ma jeden fakt w intencie i jedną projekcję audytu `CHIP_REDEMPTION_COMMITTED`. Pełny skutek FULL zapisuje EXITED w tym samym commicie. Częściowy skutek przerwanego FULL zachowuje SELECTED.
- EXIT_WITHOUT_CHIPS zapisuje EXITED, audyt i ROOT z jednym receipt NON_PHYSICAL. Dowód jest wiązany z właściwym uczestnikiem i zachowaną generacją. Skład, stan, uprawnienia, CAS oraz pojemność ograniczają zapis. Przy dwóch aktywnych uczestnikach albo zwrocie ostatnich żetonów puli odmowa indywidualnego zapisu wskazuje istniejącą ścieżkę COUNTING_START i GAME_SETTLEMENT.
- Anulowanie odmawia po dodatnim terminalnym zwrocie lub trwałym zerowym wyjściu. Po EXITED operacje wymagające aktywnego uczestnika, w tym ponowne dołączenie, REBUY i kolejny zwrot, odmawiają. Końcowa migawka obejmuje wszystkich uczestników i ich dowody. Finansowanie brutto, zwroty, wkład netto, końcowa wartość i wynik zachowują odrębne znaczenia.
- Po uzyskaniu stabilności projekcja `pendingRedemptionBackups` wyprowadza z audytu i receipt zlecenie AUTO klasy OPERATING. Klucz to trwały identyfikator audytu efektu. Retry i reload zachowują jego tożsamość. Projekcja odmawia pracy przy niedokończonym intencie, rozbieżności lub procesie i nie operuje na chronionej kopii końcowej. Nie ma jeszcze wykonawcy, który zapisuje i ponownie odczytuje plik, zatwierdza jego historię i rotuje trzy kopie operacyjne. Nie przypisano potwierdzenia zapisu, wykonania dokładnie raz ani ochrony pliku w obliczu awarii.
- Aktywny graf po wygenerowaniu ma **19 tabel, 56 poleceń, 86 akcji i 24 typy audytu**. Nie wprowadzono kont, adapterów ani resetu. Bazowy graf dowodowy i rejestry 735 wyników historycznych, 244 wcześniejszych prób, 30 scenariuszy i 17 regresji v4 pozostały zachowane. Mapowanie odebranych 02A i 02B jest w istniejącej macierzy.

## Dowody odbiorowe

| Kryterium | Zakres prób w Chromium/IndexedDB |
|---|---|
| R01 | Zwrot 150 gr, ponowne wydanie 100 gr z własnej rezerwy, CASH 3300 gr i osobne pozycje Wn/Ma. |
| R02 | Zwroty 150, 1125 i 100 gr, pula końcowa 1725 gr, podpisany wkład netto i wyniki +800, +100, −900. Standardowy settlement rozlicza pozostałe kolory i zachowuje historię wszystkich trzech uczestników. |
| R03 | Odmowa anulowania po dodatnim terminalnym skutku i po zerowym wyjściu. Routing przy dwóch i ostatnich żetonach bez zapisu. Migawki zachowują oba warianty dowodu EXITED, a istniejąca korekta metadanych zachowuje finansową treść migawki. |
| R04 | Odwrócenie rzeczywistego skutku nie tworzy zapisu księgi ani zlecenia AUTO. Terminalizacja częściowego FULL rozlicza 50 gr i pozostawia uczestnika aktywnego. Regresja G05/G06 zachowuje NONE, UNKNOWN, skutki częściowe i rozliczenia wieloetapowe. |
| R05 | Obcy uczestnik i kolor odmawiają. Unknown quota i abort nie zmieniają 19 tabel. Równoczesne ponowienie i replay po reload zwracają jeden trwały receipt bez instrukcji fizycznej. Istniejące G10 i T07–T12 obejmują Web Locks, CAS, fencing i restart. |
| R06A | Trwałość, autoryzacja, stabilność, idempotencja oraz odbiór po restarcie i abort. [Raport CLOSE](DEV-04-SIMPLIFY-02C-CLOSE-results.md) |
| R06B | **OPEN** w DEV-05. Zapis pliku, readback, potwierdzenie, awarie, rotacja 3+1+2, ochrona kopii końcowej i restore. [Kryteria DEV-05](../../tasks/DEV-05.md) |

## Odtworzenie

```bash
npm ci
npx playwright install --with-deps chromium
npm run typecheck
npm run lint
npm test
GAME_COVERAGE=1 npm run test:storage
node scripts/game-coverage.mjs
npm run build
python tools/spec-validation/validate.py --check-catalog
gh pr checks 5
```

Typecheck, lint, testy aplikacji (189 PASS), build TEST/PROD i lekka kontrola katalogu przeszły. Wyniki pełnej regresji Chromium i formalnego przebiegu przypisuje commitowi [CI PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5/checks). G1 READY, G2 NOT EVALUATED. Statusy GAP pozostają bez zmian. SIMPLIFY-03 i DEV-05 wymagają odrębnej autoryzacji.
