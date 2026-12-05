# DEV-04-SIMPLIFY-02A — DEC-578 B

Baza zaakceptowana przez właściciela: `44b120f2ff6e636d3ed320eccdd2e327b5a593d9`. Commit implementacji: `d5b97a9538e4a0f5f5962baaaddf2359cb1b5a97`. Odbiór dotyczy wyłącznie DEC-578 B. [PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5)

## Zmiany

- Ścisłe wejścia CORRECTION_START, DRAFT_SAVE_CORRECTION i CORRECTION dopuszczają METADATA_ONLY oraz puste tablice participants i funding. Aktywny JSON rozszerza walidację bazowych kształtów i jest kompilowany do Zod tym samym generatorem. Writer odmawia przed planowaniem i rozpoczęciem zapisu. [Projekcja JSON](../../spec/schemas/dec-578-active-input.schema.json)
- Korekta metadanych aktualizuje datę i uzasadnienie, dopisuje rewizję z hashem, zachowuje poprzednią migawkę i publikuje audyt z jednym receipt w tym samym commicie. Ledger i ruchy pozostają puste w payloadzie audytu. Wyłączono korekty uczestników, źródeł i kwot, fizyczną korektę zakończonych gier oraz CR05/06 jako naprawy historyczne.
- Dotychczasowe walidatory ścisłych rekordów zachowują możliwość odczytu historycznej ewidencji. Jeśli pozostaje nierozliczony historyczny intent korekty, aplikacja zachowuje stan i blokadę. Legalne intenty zachowują istniejące kroki recovery i kompensacje. Brak adapterów migracyjnych oraz automatycznego resetu. [Kontrakt DEC-578](../86-dec-578-active-contract.md)
- Zachowano 19 tabel, 55 poleceń, 85 akcji, 735 historycznych wyników modelowych, 30 scenariuszy, 17 regresji v4 i rejestr 244 wcześniejszych prób aplikacyjnych. Pokrycie historycznej dodatniej korekty pozostaje dostępne na bazowym SHA. Dawne próby F11/F12 pozytywnego zapisu korekty skonsolidowano do odmowy także przy zarejestrowanym handlerze i poprawnym oszacowaniu pojemności. Próby abort, CAS, restartu, quota, prawidłowych kolorów i atomowości pozostają w istniejących scenariuszach aplikacji i magazynu.

## Wyniki U01–U05

| Kryterium | Wynik Chromium na rzeczywistym IndexedDB |
|---|---|
| U01 | PASS. Zmieniona migawka różni się wyłącznie datą. Poprzednia rewizja, konta, transakcje, pozycje, ruchy i intenty identyczne. Jeden audyt z pustymi skutkami finansowymi. |
| U02 | PASS. Oba wycofane tryby, REPLACE, REMOVE, zmiany uczestników i ponowne rozliczenie odrzucone. Porównanie całej bazy po odmowie wykazało zgodność z obrazem sprzed żądania. |
| U03 | PASS. Istniejące G05/G06 i G08 sprawdzają rozróżnienie UNKNOWN/NONE, wieloetapowe i częściowe recovery, kompensację i FundingClosure. |
| U04 | PASS. CR05/06 odmawiają obu historycznych etapów naprawy. Otwarta rozbieżność utrzymuje blokadę i nie tworzy zapisu księgowego. Legalne uzupełnienie niedoboru oraz odmowy CR04 i CR08 zachowane. |
| U05 | PASS. Abort przy zapisie audytu przywraca pełny obraz. Stary CAS szkicu odmawia. Identyczny retry po ponownym otwarciu strony zwraca istniejący receipt. G10 sprawdza oddzielny restart procesu Chromium i odtworzenie terminalnego receipt. |

## Odtworzenie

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

Przebieg skoncentrowany na U01–U05 i ścieżkach recovery zakończył się wynikiem 11 PASS. Testy aplikacyjne: 186 PASS. Typecheck, lint, build TEST/PROD i lekka kontrola katalogu przeszły. Pełne wyniki automatycznych kontroli są przypisane do commita w [zakładce kontroli PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5/checks). Pełny przebieg formalny podlega dotychczasowemu warunkowi CI.

G1 READY. G2 NOT EVALUATED. Nie zmieniono statusów GAP, B06 ani FINAL-05. 02B, 02C, SIMPLIFY-03 i DEV-05 oczekują na odrębne rozpoczęcie po odbiorze.
