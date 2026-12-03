# FINAL-05-R1.1 — integralność strukturalna

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

Baza prac `022373b8edb6f2bb80d5fbd2d7ba0b5b321f4fda`. Wyniki dotyczą struktury rekordów, powiązanych kopert i deklarowanych kluczy. **GAP-001 OPEN. FINAL-05 OPEN. G1 BLOCKED.**

## Wykonane kontrole

Cały przebieg obejmuje **570 PASS, 0 FAIL**, w tym wszystkie 241 przypadków z bazy. W macierzy wykonania każdy z 19 rekordów ma osobno wynik próby kształtu i próby indeksów. Graf od 19 rekordów, HOME backup/snapshot i LOCAL obejmuje 279 dodatkowych osiągalnych, nazwanych definicji. Testy wykonują walidację dodatnią i ujemną każdego węzła, sprawdzają rozłączność testowanych wariantów i wartości graniczne wybranych typów. Graf ma zero nierozwiązanych lokalnych odwołań i żadnych niezwiązanych schematów dopuszczających dowolny obiekt. [Macierz rekordów, definicji i indeksów](traceability/final-05-r1-results.json).

- Rozdzielono `PhysicalObservationInput` od trwałej `PhysicalObservation` z obowiązkowymi `dataGenerationId` i `technicalRevision`. Istniejące trzy polecenia nadal przyjmują obserwację bez pól generowanych w commicie. [Kontrakty 41](41-p1-command-revision-matrix.md), [60](60-final-02-operation-and-control-contracts.md), [64 §3](64-final-03-approved-cash-and-process-contracts.md).
- `activeSlot` jest wymagany dla aktywnego intentu i pomijany po zamknięciu. `reversalKey` występuje wyłącznie wraz z odwróceniem i nie przyjmuje null. `REMOVED` wymaga czasu usunięcia, a `SELECTED` ma jawne null. [Indeksy tabel](21-database-integrity-and-data-model.md), [próby R1.1](../tests/spec/test_r11_structure.py).
- Dla `KEEP` kwota zwrotu ma wartość zero. Finansowanie `ORIGINAL` wymaga intentu i czasu potwierdzenia, a `RECONSTRUCTED` wymaga null zamiast intentu. Historyczna migawka zachowuje null finansowania i puste listy skutków operacyjnych. Migawka operacyjna ma od 2 do 12 uczestników. [Konsolidacja 48 i 58](58-p1-final-approved-contracts.md), [migawka 61](61-final-02-root-history-and-backup-contracts.md), [DEC-554](09-project-decisions.md).
- Koperta audytu odrzuca mieszanie wariantów indeksu i receipt `MAIN_COMMITTED` / `FINAL`. Klucze kont rezerwy i puli mają wymagany prefiks i składnię UUID. Zagnieżdżone FK i unikalność po zadeklarowanym kluczu sprawdza się osobno od unikalności całego obiektu JSON. [Dowody zapisów etapowych](44-p1-staged-receipts-and-validation.md), [walidacja kluczy zagnieżdżonych](../tools/spec-validation/record_links.py).
- Zachowano odrzucanie całej nieaktywnej gałęzi migracji schematu wynikające z pustego katalogu adapterów DEC-555. Test pozytywny `migrationHistory` dotyczy historycznej inicjalizacji. [Bramy wersji](61-final-02-root-history-and-backup-contracts.md).

W pierwszym przebiegu generator przypadków podał identyczne pozycje w planowanej transakcji, którą schemat słusznie odrzucił. Poprawiona pozytywna próba ma odrębne identyfikatory, odrębne numery pozycji i przeciwne kwoty. Minimalne programowe przykłady struktur nie zastępują danych historycznych ani pełnej walidacji V0–V6. Oceny DBI, NC-I, decyzji i semantyki rozliczeń poza R1.1 pozostają odrębnymi częściami GAP-001. [Macierz testów](../tests/spec/test_r11_structure.py).

## Odtworzenie

Użyj commita z PR #1 oraz Pythona 3.12 i Node.js 24.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
```

Polecenie wykonuje całą suitę i porównuje schemat oraz oba raporty maszynowe bajt w bajt. Kod `0` potwierdza testy i zgodność artefaktów. Tryb bez flagi weryfikacji zwraca `2` przy otwartej bramie FINAL-05.
