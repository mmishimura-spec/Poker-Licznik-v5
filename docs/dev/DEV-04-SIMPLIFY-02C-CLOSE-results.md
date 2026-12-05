# DEV-04-SIMPLIFY-02C-CLOSE — DEC-583 B

Właściciel zaakceptował R01–R05 dla `2e1e0f85aa4702cb4271d7946ea810861f8eceb4`. Commit implementacji CLOSE to `792ee36e4266202fa0ad7e84a570d6b86a4c6dbc`. [PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5) · [DEC-583](../91-dec-583-redemption-backup-responsibility.md)

## R06A — DEV-04

`pendingRedemptionBackups` odczytuje trwały dowód `CHIP_REDEMPTION_COMMITTED` razem z właściwym terminalnym intentem albo rekordem EXITED oraz jednym receipt właściwego commita. Klucz zlecenia to ID dowodu audytowego. `source` podaje referencje oraz rewizje commita, a `capture` podaje bieżące B/R/T i kontekst ROOT używany podczas przyszłego zapisu. Blokada Web Locks obejmuje spójny odczyt ROOT/LOCAL. Aktywna władza, lease, aktualna generacja, fencing i CAS są warunkami odczytu. Chwilowa niestabilność odracza udostępnienie zachowanego obowiązku.

Zlecenie pozostaje oczekujące, jeśli brakuje zgodnej pary VERIFIED i BACKUP_VERIFIED albo rewizje kopii nie obejmują commita. Para podlega ścisłej walidacji kształtów i powiązaniu ID, SHA-256, bazy, środowiska, instalacji, generacji i rewizji. Kwalifikacja przez metadane dotyczy bieżącej generacji. R06B odpowiada za utworzenie wiarygodnych metadanych po rzeczywistym readback oraz rewalidację obowiązku po zmianie generacji podczas restore.

| Próba Chromium/IndexedDB | Dowód |
|---|---|
| Dodatni zwrot i EXIT_WITHOUT_CHIPS | Zlecenia mają odrębne trwałe ID. Reload i historyczny receipt bez instrukcji fizycznej zachowują identyczny dowód źródła. |
| Czasowa utrata stabilności | Otwarta kontrola kasowa odracza zlecenie. Po uzgodnieniu wraca to samo ID i źródło, z nowszą rewizją przechwycenia. Kompensacja bez skutku netto nie tworzy zlecenia. |
| Autoryzacja | Obcy właściciel lease, stara generacja i stary fencing są odrzucane. |
| Awaria po finansowym commicie | Wstrzyknięty abort osobnej transakcji metadanych potwierdzenia pozostawia cały obraz po commicie i to samo zlecenie. Rzeczywisty restart procesu Chromium zachowuje obraz. Ponowienie receipt jest ALREADY_COMMITTED i nie zwraca instrukcji fizycznej. |
| Granica potwierdzenia | Syntetyczna para z pokryciem sprzed commita nie zamyka zlecenia. Syntetyczna zgodna para VERIFIED wygasza je bez dodatkowego skutku finansowego. Próba dotyczy wyłącznie warunków odczytu metadanych. |

R06B pozostaje **OPEN**. Wykonawca pliku, rzeczywisty readback i potwierdzenie, rotacja, ochrona kopii końcowej oraz pełny restore mają osobne mierzalne kryteria. Wynik CLOSE obejmuje DEV-04 i nie stanowi pełnego PASS dla R06. [Plan DEV-05](../../tasks/DEV-05.md)

## Kontrole i odtworzenie

Zachowano 19/56/86, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4 i pełne techniczne recovery. G1 READY i G2 NOT EVALUATED. Nie zmieniono statusów GAP.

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

Typecheck, lint, testy aplikacji (189 PASS), build TEST/PROD i lekka kontrola katalogu przeszły. Pełny przebieg Chromium oraz formalną regresję przypisują commitowi [kontrole PR #5](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/5/checks). SIMPLIFY-03 i DEV-05 pozostają poza tym odbiorem.
