# DEV-05C/D — STANDARD Restore, TRANSFER i EMERGENCY

Baza PR #6 to `9c9607e1103d1e7e207fdb79bb2004b40a068152`. Właściciel odebrał DEV-05B-CLOSE w zakresie wykonanych dowodów. DEC-588 zapisano jako APPROVED i zastosowano wspólny pakiet z kolejnością C przed D. SHA implementacji wraz ze wznowieniem po MAIN to `2a3757edd8bf8e0a25eca7a6487e80103c25356f`. G1 READY. G2 NOT EVALUATED. [DEC-588](../09-project-decisions.md#dec-588--proces-implementacji-i-odbioru) · [Plan DEV-05](../../tasks/DEV-05.md)

## Wyniki i dowody współdzielone

| Grupa | Zakres i dowód | Granica |
|---|---|---|
| B01–B05 | Wspólny czytnik NONE, SHA-256, OPFS, readback i historia. Ukierunkowana próba B05 sprawdza przerwanie cleanup, ponowny odczyt i rzeczywistą dostępność zachowywanych kopii. | W dokumentacji zatwierdzonego HEAD brak definicji B-CLOSE-03, więc próba dotyczy zależności restore od poprawnej ochrony gałęzi po cleanup. Nie ujawniła blokera. |
| B06 | Wspólny koordynator odrzuca zły format i naruszenie dowodu EXITED mimo przeliczonej sumy. Wymaga rzeczywistej ochrony poprzedniej gałęzi, Web Locks, CAS ROOT/LOCAL i preflight. MAIN wymienia wszystkie tabele atomowo. Próba abortu MAIN zachowuje stan przed próbą, a po udanym MAIN można wznowić z receipt bez pliku źródłowego. | Pełna macierz V0–V6 i niezależnie potwierdzony pełny zestaw niezmienników dla obcych obrazów pozostają OPEN. Próby potwierdzają wymienione reguły i obrazy. |
| B07 / S19–S21 | STANDARD importuje stabilną aktywną grę i zachowuje księgę, ruchy, terminalne intenty, oba style zwrotu lub wyjścia i ich dowody. Aktywacja następuje w osobnych etapach i dopiero po kontroli gotówki oraz wszystkich kolorów. Starsza kopia z różnicą zobowiązań zachowuje ochronę poprzedniej gałęzi i blokadę RECOVERY_REQUIRED. | Kompletny P08, w tym reprezentatywny zapis i ponowny odczyt każdego wymaganego kroku recovery, oraz R06B.4 na docelowym urządzeniu pozostają OPEN. |
| B08 / S22–S23 | Faktyczne LOCAL/EXTERNAL, kontrola gotówki i kolorów, transfer na dwóch niezależnych instalacjach. Źródło odmawia wydania pliku przed RETIRED i zapisu po RETIRED. Ponowiony eksport ma identyczne bajty, źródło zapisuje techniczną historię oraz readback. Cel importuje do RECOVERY_PENDING i aktywuje się osobno. | Restart procesu na wszystkich granicach source MAIN/LOCAL i próby przerwania w całym cyklu fizycznego transferu pozostają OPEN. |
| B09 / S24–S25 | Odczyt EXTERNAL, jawne potwierdzenia, wspólny import i trwałe RECOVERY_PENDING. Zgodne kontrole fizyczne nie dopuszczają aktywacji EMERGENCY według DEC-574. Odmowa pozostawia cały obraz bez zmian. | Dodatnia aktywacja awaryjna wymagałaby rozstrzygalnego dowodu zobowiązań. Obowiązuje zatwierdzona odmowa, bez rekonstrukcji historii. |

[Próby Chromium](../../tests/browser/import.spec.ts) · [Kontrakt importu](../30-home-backup-and-restore.md#5-wspólny-koordynator-importu) · [Kontrakt TRANSFER i EMERGENCY](../31-home-device-transfer.md) · [Projekcja ROOT i historia](../61-final-02-root-history-and-backup-contracts.md)

## Ograniczenia i kwalifikacja

Utrata źródłowego pliku po zatwierdzonym MAIN mogła zatrzymać domknięcie LOCAL i FINAL. Poprawiono wznowienie z trwałego receipt. Kontynuacja nie powtarza wymiany MAIN. Przy przedwczesnej aktywacji, różnicy zobowiązań, błędzie walidacji lub braku ochrony obowiązuje odmowa.

B-CLOSE-01 i B-CLOSE-02 przeniesiono do DEV-05E według decyzji właściciela. Nie przypisano im niewykonanych wyników. Otwarta pozostaje pełna walidacja semantyczna obcych danych w zakresie wszystkich norm V0–V6, odbiór urządzenia docelowego, quota, systemowego nośnika oraz kompleksowe próby awarii. Wyniki reprezentatywne nie zamykają GAP. DEV-05E wymaga odrębnej autoryzacji.

## Regresja i odtworzenie

Lokalnie 192 testy aplikacji przeszły bez błędów i pominięć. Typecheck, lint, build TEST/PROD i lekka kontrola katalogu przeszły. Pełne wyniki Chromium i istniejącej kontroli formalnej przypisano do aktualnego HEAD w [CI PR #6](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/6/checks).

Zachowano 588 decyzji, 19 tabel / 56 poleceń / 86 akcji, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Statusy GAP zachowano.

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
