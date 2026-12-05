# DEV-04-SIMPLIFY-02B — DEC-579 B2

Odebrana baza 02A to `ac33197b50c22614819a8d2813f107fa615c3a91`. Commit implementacji 02B to `10b6147ddb1f239150d4bd680bea36bbbdad26b0`. Zgodę właściciela i mapowanie skonsolidowanych asercji 02A zachowuje macierz wpływu. [PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5) · [Macierz](../traceability/dec-578-impact.json)

## Zakres zmian

- `INTENT_CONFIRM` i `RECOVERY_STEP_CONFIRM` przyjmują ścisły wariant `PLAN_CONFIRMED` z identyfikatorem obserwacji, hashem planu oraz dosłowną deklaracją `confirmedByOperator: true`. Wspólna koperta i generator Zod zachowują szczegółowe wejścia. `RECOVERY_OBSERVE` nadal przyjmuje szczegółową obserwację. [Aktywny JSON](../../spec/schemas/dec-579-confirmation-input.schema.json)
- Instrukcja po udanym PREPARED zawiera hash wskazanego zakresu. ORIGINAL używa istniejącego `OPERATION_PLAN`. STEP używa `RECOVERY_STEP_PLAN` nad kanonicznym `{intentId, stepId, plannedEffect}`. Potwierdzenie podlega aktualnej autoryzacji, CAS, generacji i stanowi trwałego zakresu.
- Skrót jest dostępny dla przygotowanego zakresu bez wcześniejszej obserwacji. Aplikacja zapisuje szczegółowe ruchy z planu, czas deklaracji oraz losowe identyfikatory przypisane i utrwalone raz wraz z obserwacją. Obserwacja, audyt i receipt mają wspólną transakcję. Samo potwierdzenie nie tworzy zapisów księgi ani ruchów. [Kontrakt DEC-579](../87-dec-579-plan-confirmation.md)
- Zachowano DEC-578 B, szczegółowe recovery PARTIAL, NONE, UNKNOWN i legalne UNPLANNED, stany techniczne i trwały model dowodów. Bazowy graf historyczny, inwentarz 19/55/85, rejestry 735 wyników modelowych, 30 scenariuszy, 17 regresji v4 i przyjęte mapowanie 02A pozostały zachowane.

## Kryteria odbioru

| Kryterium | Dowód wykonawczy w zakresie 02B |
|---|---|
| P01 | Chromium zapisuje dokładne ruchy planu pierwotnego oraz osobno zakres kroku. Start i rebuys korzystają ze skrótu w istniejących scenariuszach G02. |
| P02 | Obcy intent lub krok, hash niezgodny z zakresem, obcy właściciel zapisu, stara generacja i rewizja odmawiają. Pełny obraz bazy pozostaje identyczny. |
| P03 | Commit przed potwierdzeniem odmawia. Ścisłe wejście odrzuca brak jawnej deklaracji oraz pola szczegółowej obserwacji w skrócie. |
| P04 | G05/G06 zachowują PARTIAL/NONE/UNKNOWN, uzupełnianie skutku, kompensację i ślad starszych obserwacji. Skrót nie nadpisuje niepewnego lub częściowego zakresu. G04/G06 zachowuje udokumentowane UNPLANNED. |
| P05 | Reload między potwierdzeniem i FINAL zachowuje stan, szczegółowe fakty i receipt. Istniejący G10 ponownie otwiera proces Chromium oraz sprawdza odzyskanie obu receipt bez instrukcji fizycznej. |
| P06 | Abort zapisu obserwacji i audytu pozostawia pełny obraz. Równoczesne ponowienie zwraca jedno zatwierdzenie i jeden historyczny receipt. Ponowienie po utracie odpowiedzi nie księguje ponownie. |
| P07 | Niezależne asercje G02 sprawdzają równowagę każdej transakcji, CASH 2423, rezerwy 3 i 250, pulę 2170 oraz 234 czerwone i 100 niebieskich żetonów. G07 zachowuje rzeczywistą kontrolę i odmowę zamiany kolorów tej samej wartości. |
| P08 | Dowody 02B przechodzą ponowny odczyt IndexedDB po reload i restarcie Chromium. Pełna walidacja restore z pliku i odtworzenie całego obrazu pozostają w DEV-05. |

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

Typecheck, lint, testy aplikacji (187 PASS), build TEST/PROD i lekka kontrola katalogu przeszły. Pełne przebiegi CI i wyniki Chromium są przypisane do commita w [kontrolach PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5/checks). Regresję modeli formalnych uruchamia dotychczasowa reguła CI.

G1 READY, G2 NOT EVALUATED. Nie przypisano wykonania poza zakresem 02B ani nowych statusów GAP. 02C, SIMPLIFY-03 i DEV-05 wymagają odrębnego rozpoczęcia.
