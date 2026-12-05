# DEV-05B-CLOSE — OPFS, cleanup i współdzielone AUTO

Baza zatwierdzona przez właściciela to `8279dba17ec65b38b41ae9ad8de597639f733073` w PR #6. SHA kodu i testów to `04a0a37017e193caf5a5325418db6a8762d9ff5d`. DEC-585–587 zapisano jako APPROVED i skonsolidowano w aktualnych kontraktach i planie. [Decyzje](../09-project-decisions.md#dec-585--bezpieczny-cleanup-opfs) · [Plan DEV-05](../../tasks/DEV-05.md)

## Kontrakt i wykonanie

SNAPSHOT przechwytuje stabilny obraz 19 tabel pod Web Locks i CAS. WRITE utrwala plik JSON NONE w OPFS z SHA-256 dokładnych bajtów payloadu. Weryfikacja obejmuje rzeczywisty readback i zgodność z historią. GENERATED, EXPORTED, VERIFIED i FAILED zachowują własne znaczenia i atomowe pokwitowania. CLEANUP sprawdza istniejące pliki, ponownie odczytuje każdą zachowywaną kopię i usuwa tylko rozpoznany plik, kiedy zweryfikowany zestaw go zastępuje. Historyczne VERIFIED, receipt i audyt zachowują treść. Brak pliku nie emituje pokwitowania usunięcia.

Dwie operacyjne, jedna chroniona końcowa i jedna zewnętrzna mają oddzielne zasady zastąpienia. Nowa końcowa obejmuje właściwe zdarzenie rozliczenia i jej plik przechodzi własny readback. Operator wybiera katalog i pliki do cleanup zewnętrznego. Koordynator nie kasuje innych lokalizacji ani plików innych generacji. Chwilowy nadmiar jest bezpieczny podczas wymiany. Zamrożone pliki tymczasowe EXTERNAL służą możliwości jawnego ponowienia eksportu i mają własny koszt przestrzeni.

AUTO korzysta z istniejących trwałych źródeł. Nowsza kopia może pokryć oczekujące zlecenia tylko przy zgodności całych rekordów źródła i receipt w rzeczywiście odczytanym payloadzie wraz z zakresem B/R/T i gałęzią. Zniknięcie ostatniej zgodnej kopii pozostawia obowiązek widoczny dla wykonawcy. Surowa projekcja R06A nadal służy do odczytu dowodów źródłowych. Wykonawca plikowy rozstrzyga pokrycie po sprawdzeniu dostępnych bajtów. Współbieżność jest serializowana przez istniejące blokady, a uprawnienie i CAS ponownie weryfikowane przed zapisem historii.

## Macierz odbioru DEC-584

| Wymaganie | Współdzielony dowód | Wniosek |
|---|---|---|
| R06B.1 / B01–B04 | B04: oba style wyjścia w jednym pliku, zgodne źródła i receipt, niezależne Node SHA-256. Dawna asercja „plik na każde ID” ma odpowiednik „jedna nowsza kopia pokrywa oba źródła” zgodnie z DEC-587. | Potwierdzone dla Chromium. |
| R06B.2 / B02–B04 | B04: przed zapisem, podczas zapisu, po zapisie przed readback, przed zapisem VERIFIED. Po tych samych asercjach na niezmienność finansów następują restart, dwóch wykonawców i pojedynczy VERIFIED. | Potwierdzone dla Chromium. |
| R06B.3 / B03–B05 | B05: rzeczywisty cleanup z ponowieniem po błędzie; dwie operacyjne, stara chroniona pozostaje do zweryfikowania następnego rozliczenia; zewnętrzny cleanup pozostawia nową, wcześniej odczytaną kopię. Stare wpisy historii zachowane. | Potwierdzone dla Chromium, w tym zewnętrzny katalog odwzorowany osobnym katalogiem w API plików przeglądarki. |
| DEC-560 / B04 | Istniejące przypadki cyklu gry sprawdzają źródła AUTO dla startu, rebuy, rezerwy, wypłaty, wymiany, zwykłego anulowania i anulowania z rzeczywistym REFUND. Próby B04/B05 obejmują rozliczenie, oba style wyjścia i stabilność. | W zakresie aktywnych operacji. Korekta finansowa wycofana, METADATA_ONLY nie daje skutku finansowego. Migracja i transfer korzystają z odrębnej projekcji aktualności. |
| DEC-565 / B03–B05 | Próba rozliczenia zachowuje obowiązek po ponownym otwarciu; stary plik i EXPORTED go nie pokrywają, odpowiedni rzeczywiście odczytany VERIFIED pokrywa. G12 zachowuje odrębne kontrole i możliwość rozpoczęcia następnej gry. | Potwierdzone w zakresie aplikacyjnym. |
| OBS-05A-01 / B03 | Współdzielona podłoga 16 MiB odpowiada maksymalnemu budżetowi planów dopuszczanych przez istniejącą bramę finansową. W kalkulacji backupu pozostaje **poza** dwukrotnością rozmiaru rzeczywistego pliku i trzema limitami rekordów na ROOT, historię i audyt. Granica jest przeliczona w teście, odmowa niskiej lub nieznanej przestrzeni korzysta z B03. | Zgodność budżetów wykazana. Quota i narzut rzeczywistego urządzenia pozostają osobnym dowodem odbioru. |
| OBS-05A-02 / B02–B03 | Istniejący test A2 zachowuje abort, przeładowanie, tożsamość bajtów i B/R. Dodano zmianę T przed historią, odmowę przy starym CAS i ponowną kwalifikację po odczycie. | Potwierdzone. |
| OBS-05A-03 / B03–B05 | B05 wytwarza rzeczywisty osierocony plik przez abort A2. Cleanup kwalifikuje go dopiero przy pokryciu przez zachowaną nowszą kopię, zachowuje chroniony punkt i ponawia przy błędzie usuwania. Pliki bez rozstrzygalnej tożsamości pozostają do wyjaśnienia. | Potwierdzone dla bezpiecznie rozpoznawalnych artefaktów. |

[Próby B04–B05](../../tests/browser/backup-auto.spec.ts) · [A2 i CAS](../../tests/browser/backup.spec.ts) · [Budżet](../../tests/app/backup.test.ts)

## Walidacja

Typecheck, lint, testy aplikacji (192 PASS, 0 FAIL, 0 SKIP), build TEST/PROD i lekka kontrola katalogu przeszły. Pełne wyniki Chromium i kontroli formalnej przypisano do aktualnego HEAD w [CI PR #6](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/6/checks). Zachowano 587 decyzji, 19 tabel / 56 poleceń / 86 akcji, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4.

Dowody z docelowego urządzenia, systemowego wyboru nośnika, importu danych i końcowej oceny G2 pozostają w przeznaczonych do tego etapach. **P08 restore i R06B.4 OPEN. G1 READY. G2 NOT EVALUATED.** Statusy GAP zachowano.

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
