# DEV-01 — fundament aplikacji i kontrakty

**Zakres DEV-01 gotowy do przeglądu.** Bazą gałęzi `codex/dev-01` jest scalony `main` `c675d1148b97be987cee555ee59af5820ff3056f`. Testowany commit implementacji to `11af70a51dea82c88348e112539375ccb75d1c58`. Obowiązują G1 READY i zgoda z 2026-12-04. G2 pozostaje NOT EVALUATED. [Zadanie](../../tasks/DEV-01.md) · [Plan i zgoda](../84-implementation-start.md)

## Zakres

- Szkielet React/TypeScript/Vite z ekranem identyfikującym środowisko. Wersje bez zakresów i `package-lock.json` v3. Node z `.node-version`. Aplikacja i jej testy znajdują się w `app/` i `tests/app/`.
- Generator kompiluje 369 istniejących definicji, w tym 19 rekordów tabel, 55 pozycji katalogu poleceń i 85 akcji w 24 typach audytu. Katalog migracji DEC-555 jest pusty. Polecenie MIGRATION istnieje w katalogu, ale nie ma dopuszczalnego wejścia.
- Typy kontraktów i oznakowany typ UUID wynikają z `z.infer`. Ścisłe obiekty Zod odrzucają dodatkowe klucze i wartości poza kontraktem. Unia `oneOf` dopuszcza dokładnie jedną gałąź. Lokalne referencje, przecięcia, predykaty warunkowe, unikalność elementów tablic, jawny null i pola pomijalne mają odpowiedniki w parserach. Generator przerywa przy nieznanym słowie kluczowym, brakującej referencji lub niezamkniętym obiekcie głównym. Plik pochodny jest odtwarzany z opublikowanego grafu.
- Konfiguracja TEST ma nazwę bazy `poker-licznik-v5-test`, origin `http://localhost:5173` i absolutny zakres `http://localhost:5173/`. PROD ma nazwę `poker-licznik-v5-prod` i zarezerwowany adres `https://poker-licznik-prod.invalid` z własnym absolutnym zakresem. Nie wybrano hostingu. Aplikacja zgłasza niezgodność, jeżeli origin nie odpowiada kompilacji. Nazwy baz i zakresy są konfiguracją. Aplikacja nie otwiera baz ani nie rejestruje Service Workera. [Konfiguracja](../../app/environment.ts)
- Osobny workflow DEV-01 instaluje lockfile, sprawdza typy, lint i kontrakty oraz buduje obydwa artefakty lokalnie. Dotychczasowy workflow i historyczne dowody FINAL-05 zachowano bez zmian. [CI DEV-01](../../.github/workflows/dev-01.yml)

## Źródła i precedencja

Pierwszeństwo mają zatwierdzone decyzje do DEC-574 i aktywne delty Home wg 36. Opublikowany graf FINAL-05 jest wspólnym wejściem technicznym dla struktur, a dokument 68 pozostaje indeksem odniesień. Walidatory aplikacji przetwarzają graf bez zależności wykonawczej od `tools/spec-validation`. Testy korzystają z istniejących syntetycznych próbek Python jako niezależnego punktu porównania. [Precedencja](../36-home-consolidation.md) · [Rejestr decyzji](../traceability/decisions.json) · [Graf](../../spec/schemas/final-05.schema.json)

| Kontrakt | Źródło i dowód DEV-01 |
|---|---|
| Rekordy 19 tabel, typy współdzielone, metadata i projekcja kopii | 21, 25, 30, 33, 60–61, DEC-518 i DEC-555. `recordSchemas` czerpie katalog z `HomeSnapshotV1.data`, a kształty z definicji tabel. Projekcja ROOT pozostaje osobną definicją do importu. |
| Polecenia i koperty | 27, 40–41, 58, 60–62 i aktywny DEC-562. `commandSchemas` pochodzi z `CommandPayload`, a osobne testy obejmują kopertę, kształty rozłączne i pusty katalog migracji. |
| Katalog i koperta audytu | 32, 38, 44, 58, 62 i zmiany w 77. `auditActionSchemas` pochodzi z `AuditPayload`. `auditTypeByAction` pochodzi z reguł `AuditEventV1`. Złe powiązanie akcji z typem jest odrzucane. |
| Obudowa backupu | DEC-559 i 30. Kształt NONE v1, pole checksum, brak obsługi PASSWORD, przejścia finansowe i retencja 3+1+2 pozostają w kontraktach domenowych. |
| CR04 i EMERGENCY | DEC-573/574 i 83. Historyczne kształty CR04 i ACTIVATE/EMERGENCY są zachowane w grafie. Parser kształtu nie nadaje uprawnień. Odmowa CR04 bez intentu i pozostawienie EMERGENCY w RECOVERY_PENDING pozostają obowiązujące dla wykonania w późniejszych pakietach. |

[Wejścia TypeScript](../../app/contracts/index.ts) · [Generator](../../scripts/generate-contracts.mjs) · [Próby kontraktów](../../tests/app/contracts.test.ts) · [RTM](../18-requirements-traceability-matrix.md#dev-01--dowód-strukturalny-aplikacji)

## Wyniki i odtworzenie

| Przebieg | Wynik |
|---|---|
| Czyste archiwum, `npm ci`, `npm run typecheck`, `npm run lint` | PASS, Node 24.22.3 i Python 3.12. |
| `npm test` | **169 PASS, 0 FAIL, 0 SKIP**. Wszystkie rekordy, polecenia i akcje uwzględnione, z dodatkowymi 22 wariantami poleceń i 16 wariantami audytu w ramach tych prób. Sprawdzono m.in. wymagane i dodatkowe pola, wersje, granice liczb, dat i Unicode, dopuszczalność wartości null, rzadkie pola zależne od stanu oraz zgodność akcji z typem audytu. Próby środowisk sprawdzają origin, nazwę bazy, zakres oraz odmowę przy zamianie profili. |
| `npm run build` dwukrotnie | PASS dla TEST i PROD. Sumy SHA-256 sześciu plików wyjściowych oraz wygenerowanych kontraktów były identyczne po powtórzeniu. |
| Playwright i lokalny Chromium 156.0.8078.79 | PASS. Rozmiar okna 390×844, TEST na `http://localhost:5173/` wyświetlił status TEST. Artefakt PROD uruchomiony na tym samym originie wyświetlił odmowę. Brak wyjątków JavaScript w obu próbach. |
| `npm audit` | 0 zgłoszeń w użytym rejestrze w chwili próby. |
| `python tools/spec-validation/validate.py --check-catalog` | PASS. Zachowano historię i istniejące artefakty 735 modeli. Pełnej regresji historycznych modeli nie uruchamiano w DEV-01. |

```bash
git fetch origin codex/dev-01
repro=$(mktemp -d)
git archive FETCH_HEAD | tar -xf - -C "$repro"
cd "$repro"
npm ci
python -m pip install -r tools/spec-validation/requirements.txt
npm run typecheck
npm run lint
npm test
npm run build
find dist -type f -print0 | sort -z | xargs -0 sha256sum > build.sha256
sha256sum app/contracts/generated.ts >> build.sha256
npm run build
sha256sum -c build.sha256
python tools/spec-validation/validate.py --check-catalog
```

Sprawdzenie w przeglądarce po kompilacji. Uruchom `npm run preview:test` i otwórz `http://localhost:5173/`. Zatrzymaj tę instancję i uruchom `npm exec -- vite preview --mode production`, następnie użyj tego samego lokalnego adresu. Oczekiwane są odpowiednio status TEST i komunikat odmowy.

## Otwarte wymagania i wejście DEV-02

DEV-01 sprawdza struktury i relacje zakodowane w samym kształcie poszczególnych obiektów. Limity i parser surowego pliku V0, unikalność i referencje między rekordami, niezmienniki księgi, autoryzacja, CAS i kompletne V0–V6 nie są tutaj dowiedzione. Próba przeglądarkowa dotyczy konfiguracji artefaktów. Izolacja wdrożeniowa pozostaje w zakresie GAP-012. Wszystkie GAP, B06 i FINAL-05 pozostają OPEN, R1.4E PAUSED. Zachowano 30 scenariuszy G2 i 17 regresji v4.

Po odrębnym odbiorze DEV-01 wejście do DEV-02 obejmuje ścisłe rekordy, typy tabel, profile nazw baz i istniejące kontrakty 39, 44, 58, 61 i 62. Następny pakiet ma sprawdzić rzeczywiste IndexedDB/Dexie, transakcje, CAS, receipt, Web Locks i konflikty kart. W tym PR nie ma zapisów bazy, księgowań, migracji, obsługi plików backupu ani publikacji PROD.
