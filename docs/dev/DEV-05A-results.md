# DEV-05A — zapis, integralność, readback i historia kopii

Właściciel zatwierdził plan DEV-05A–E i autoryzował DEV-05A. PR #5 scalono po potwierdzeniu HEAD `e6171bece6351394c547ce171aea4c5336b3eeb4` i SUCCESS kontroli `checks`, `storage` i `evidence`. Punkt startowy gałęzi `codex/dev-05` to zweryfikowany commit scalający na main `94ab02f83dc7e68d72e42b38d27c93a8a4ba2396`. Kod i testy DEV-05A mają SHA `fe30579661b14ef6cf4d0ae99467d44581246e2a`. [Plan i kryteria](../../tasks/DEV-05.md)

## Dowody A0–A4 i AF

| Etap | Zachowanie i wykonany dowód |
|---|---|
| A0 | `openGame().backup` używa Web Locks, aktualnego CAS B/R/T i zgodnego ROOT/LOCAL z żywym lease oraz fence. Spójny odczyt Dexie wszystkich 19 tabel zachowuje terminalne intenty, księgę i historię. Próba na aktywnej grze oraz odmowy dla otwartego intentu, cudzej autoryzacji i starego CAS. |
| A1 | Stabilny obraz trafia do ścisłej obudowy JSON NONE. SHA-256 dokładnych bajtów UTF-8 payloadu porównano z niezależnym Node crypto. Preflight wymaga miejsca na plik i kopię tymczasową z rezerwą recovery. Chromium utrwala plik w OPFS, zamyka strumień i ponownie go otwiera. |
| A2 | Po sprawdzeniu utrwalonego pliku istniejący writer `BACKUP_RECORD` zapisuje GENERATED, audyt i STANDARD receipt `NON_PHYSICAL`. Wstrzyknięty abort rzeczywistej transakcji zostawia plik i nie pozostawia wpisu historii. Po przeładowaniu ten sam krok wykorzystuje dokładnie te same bajty i zapisuje etap raz. B/R bez zmiany. |
| A3 | Jawny zapis do wskazanego uchwytu pliku kończy się EXPORTED z `verifiedAt=null`. Powtórzenie istniejącego receipt po ponownym otwarciu nie wykonuje eksportu. Inna zawartość miejsca docelowego jest chroniona przed zastąpieniem. |
| A4 | Niezależny od A3 ponowny odczyt pliku, walidacja i porównanie z utrwalonym artefaktem. Atomowy VERIFIED z BACKUP_VERIFIED w MAIN. Przetestowano lokalną kopię po przeładowaniu oraz osobny plik EXTERNAL, a także zmianę payloadu i odmowę odczytu TEST jako PROD. |
| AF | Przy nieznanej pojemności odmowa bez fikcyjnego rekordu kopii. Niezgodny readback zapisuje FAILED dla znanego artefaktu. Zatwierdzona księga i ruchy żetonów pozostają identyczne. |

[Kontrakt formatu](../30-home-backup-and-restore.md) · [Historia i projekcja ROOT](../61-final-02-root-history-and-backup-contracts.md) · [A1–A4 i AF](../63-final-03-technical-process-contracts.md) · [Testy Chromium](../../tests/browser/backup.spec.ts) · [Testy formatu](../../tests/app/backup.test.ts)

## Walidacja i ograniczenia

- Testy obejmują wersję i ochronę obudowy, nieznane pola, odrzucenie diagnostyki, uszkodzony JSON, błędny UTF-8, BOM, nieparzyste surrogate, zduplikowane klucze (również przez escape), kolejność checksum przed parsowaniem payloadu oraz granice rozmiaru pliku, tokenu rekordu i zagnieżdżenia. Licznik rekordów i limit payloadu działają w czytniku. Próby na docelowym urządzeniu przy maksymalnym dopuszczonym rozmiarze i rzeczywistej quota pozostają otwarte.
- Czytnik sprawdza zamknięte schematy, klucze, wybrane referencje oraz zgodność nagłówka i ROOT, stabilność, receipt, hashe planów i rewizji, księgę, finansowanie oraz ruchy i wartość żetonów. Dowód A4 dotyczy bajtów własnego wcześniej zamrożonego artefaktu. **PARTIAL** dla dowodu kompletnego V0–V6 na dowolnym obcym obrazie, w szczególności pełnego odtworzenia zależności historycznych i recovery w stagingu. Obecny czytnik nie stanowi podstawy do instalacji bazy.
- Test EXTERNAL używa osobnego rzeczywistego pliku w Chromium OPFS. Dowodzi zapisu, ponownego odczytu i rozdzielenia statusów. Integracja z systemowym wyborem pliku i potwierdzenie zachowania zewnętrznego nośnika na docelowym urządzeniu pozostają bez dowodu.
- S17 uzyskał dowód eksportu i readback, S18 ma dowody odmowy i zachowania danych dla sprawdzonych awarii, a S20 dowód odrzucenia uszkodzonej kopii przez wspólny czytnik. Pełne wyniki scenariuszy uwzględnią rotację, politykę AUTO i staging we właściwych etapach.
- Zachowano inwentarz 19 tabel / 56 poleceń / 86 akcji, 583 decyzje, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. P08 w części rzeczywistego restore i R06B pozostają OPEN. Statusy GAP zachowano. G1 READY. G2 NOT EVALUATED.

Dodatkowo istniejący niezależny walidator `model_backup_errors` (z rejestracją kontraktów przez `import contracts`) zgłosił 0 niezgodności dla jednego syntetycznego obrazu aktywnej gry zapisanego przez implementację w Chromium. Wynik dotyczy tej próbki. [Walidator niezależny](../../tools/spec-validation/backup.py)

## Odtworzenie

Środowisko lokalne Node 24.22.3, Python 3.12.14 i Chromium 156.0.8078.79 na Debian 13. Typecheck, lint, testy aplikacji (191 PASS, 0 FAIL, 0 SKIP), pełny Chromium/IndexedDB (59 PASS, 0 FAIL, 0 SKIP, w tym trzy próby DEV-05A), build TEST/PROD i lekka kontrola katalogu przeszły. Testy aplikacyjne generują syntetyczne fixtures. Chromium korzysta z tych samych wejść bez równoległego nadpisywania ich przez inny proces. Stan kontroli zdalnych pokazuje PR dla commita raportu.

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
