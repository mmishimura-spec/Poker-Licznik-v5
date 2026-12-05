# DEV-05B — AUTO, trwałość i retencja

**Status odbioru DEV-05B: PARTIAL.** Właściciel zaakceptował DEV-05A i DEC-584 B dla `8c8455e773641c6566728f37c55841826c54db23`. Kod i próby DEV-05B zapisano w `17271afa65593c62bde3c5a67e35ee96fda5f8e6`. Prace są w PR #6 na `codex/dev-05`. [Plan i kryteria](../../tasks/DEV-05.md)

## Wyniki i współdzielone dowody

| Zakres | Wynik | Dowód i granice |
|---|---|---|
| B01–B03 | Współdzielone | Ten sam czytnik NONE, ścisły stan wejściowy, SHA-256, OPFS, readback i writer BACKUP_RECORD. Dotychczasowe asercje zachowano. B04 używa niezależnego Node SHA-256 do dodatkowego powiązania pliku z rzeczywistym źródłem i receipt. |
| B04 / R06B.1 | Wykonane dla obu stylów wyjścia | Trwałe ID z R06A, rzeczywiste pliki, terminalne dane oraz zgodne zdarzenie i receipt w obrazie. Weryfikacja porównuje je z bieżącą historią i wykorzystuje istniejące bramy autoryzacji, CAS B/R/T i fencing. Otwarte wymaganie importu dowodów pozostaje w R06B.4. |
| B04 / R06B.2 | Wykonane w Chromium | Wspólna próba czterech granic: przed zapisem, podczas zapisu, po zapisie przed readback i przed atomowym potwierdzeniem historii. Po przeładowaniu dwaj wykonawcy łącznie kończą każde ID raz. Wcześniejsza księga, ruchy i intenty identyczne także po awarii. |
| B04 / DEC-560 i DEC-565 | PARTIAL | AUTO wyprowadzany z zatwierdzonych zdarzeń i, dla zmiany rezerwy lub anulowania ze zwrotem, z ewidencji. Publiczne API podejmuje próbę po commicie i wznowieniu lease. Dowód Chromium obejmuje odroczenie przy niestabilności, trwałość obowiązku po rozliczeniu, odmowę dla starej kopii i EXPORTED, zachowanie obowiązku po ponownym otwarciu, zaspokojenie przez VERIFIED z dostępnymi bajtami. Pełny katalog odrębnych wyzwalaczy i rzeczywisty zewnętrzny nośnik nie mają tu indywidualnych wyników PASS. |
| B05 / R06B.3 | BLOCKED | Rozliczenie dostaje niezależny identyfikator kopii końcowej. OPFS zachowuje dotychczasowe poprawne pliki. Brak dowodu atomowego usunięcia i markera A5 oznacza brak fizycznej rotacji operacyjnej, podmiany końcowej i pełnego dowodu 3+1+2. |
| P08 restore i R06B.4 | OPEN | Wykonanie wymaga rzeczywistego importu. |

[Dowody A](DEV-05A-results.md) · [Próby B04](../../tests/browser/backup-auto.spec.ts) · [DEC-583](../91-dec-583-redemption-backup-responsibility.md) · [DEC-584](../09-project-decisions.md#dec-584-b--optymalizacja-metodologii-testowania)

### Bloker A5

W obecnym magazynie OPFS zapis pliku i usunięcie innego pliku są oddzielnymi operacjami. Awaria po usunięciu bajtów, a przed utrwaleniem markera, pozostawia stan nierozróżnialny od utraty pliku z innej przyczyny. Zapis markera przed usunięciem nie dowodzi usunięcia. Kontrakt 63 §1 wymaga zapisu `RotationProof` wraz z faktycznym usunięciem w jednej transakcji technicznej, więc koordynator pozostawia pliki i nie emituje `LOCAL_BACKUP_ROTATED`. Preflight zachowuje rezerwę na recovery. Skutkiem ubocznym odmowy rotacji jest wzrost zajętości przy kolejnych udanych kopiach. Dokończenie wymaga transakcyjnego magazynu bajtów i dowodu A5 poza 19 tabelami MAIN oraz dowodu wznowienia między tym magazynem i MAIN. Zewnętrzną retencję trzeba zweryfikować z rzeczywistymi plikami operatora. [Kontrakt A5](../63-final-03-technical-process-contracts.md#1-backup--tożsamość-i-rzeczywiste-etapy)

### OBS-05A-01–03

Zatwierdzony HEAD, zadanie i raport A nie zawierają definicji tych identyfikatorów. Raport A odnotowuje trzy obszary pozostające bez pełnego dowodu. Najwyższe limity i quota urządzenia wymagają prób na docelowej technologii. Pełne V0–V6 obcego obrazu wymaga stagingu importu. Systemowy wybór pliku i zewnętrzny nośnik mają dowód jedynie dla osobnego rzeczywistego pliku w Chromium OPFS. Próby B04 rozszerzają ten ostatni dowód o ponowne otwarcie i trwały obowiązek. Ścisłe przypisanie lub zamknięcie OBS pozostaje nieweryfikowalne bez ich treści.

## Kontrole i statusy

Lokalnie 191 testów aplikacji zakończyło się PASS, 0 FAIL, 0 SKIP. Typecheck, lint, build TEST/PROD i lekka kontrola katalogu przeszły. Pełne wyniki aktualnego HEAD, w tym Chromium i kontrola formalna według polityki CI, są w [kontrolach PR #6](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/6/checks).

Zachowano 19 tabel / 56 poleceń / 86 akcji, 584 decyzje, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Statusy GAP zachowano. **G1 READY. G2 NOT EVALUATED.** Zakres przekazano właścicielowi do odbioru.

```bash
npm ci
npx playwright install --with-deps chromium
npm run typecheck
npm run lint
npm test
npm run test:storage
npm run build
python tools/spec-validation/validate.py --check-catalog
```
