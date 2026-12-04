# FINAL-05-R1.4D — trwałe kontrakty DEC-556–558

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

Podstawa zatwierdzenia to `f450589e38cded0d6207e018f398998b6d8537fc` z `main`, wariant B dla wszystkich trzech decyzji. Zachowano bazę 659 testów z `ba93136bc9460ed696a2814077060d2fee99b803` oraz 19 tabel, 56 poleceń, 86 nazw akcji audytu i 558 decyzji. **B06 OPEN, GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** GAP-002, GAP-003 i GAP-011 również pozostają OPEN. [Decyzje](09-project-decisions.md) · [Wyniki maszynowe](traceability/final-05-results.json) · [Macierz pokrycia](traceability/final-05-r1-invariant-coverage.json).

## DEC-556 — ten sam dowód na każdej ścieżce

Walidacja przy uruchomieniu bazy i odczyt HomeSnapshotV1 uruchamiają reguły na zachowanych tabelach. Import weryfikuje bajty i checksum, zgodność źródła, pełny obraz docelowy i równość zachowanych rekordów. Zmiana generacji, installationId i uprawnień przy RESTORE nie zmienia wcześniejszych faktów, dowodów, identyfikatorów wymian ani przypisań. Tryb TRANSFER dodatkowo weryfikuje powiązanie zamrożonego `PREPARING` z ROOT, trybem importu i docelowym `RECOVERY_PENDING`. W obu trybach kontrole gotówki i kolorów pozostają obowiązkowe. Aktywacja pozostaje osobną operacją. Checksum i potwierdzenie wycofania źródła mają dotychczasowe znaczenie. Nie poświadczają fizycznej płatności ani granic wymiany. `VerifiedEvidence` pozostaje wejściem wyłącznie warunkowego orakla. [Backup](30-home-backup-and-restore.md) · [Transfer](31-home-device-transfer.md) · [Standard i transfer DEC-537](46-p1-approved-restore-and-cash-contracts.md) · [Zachowane rekordy](61-final-02-root-history-and-backup-contracts.md).

DEC-555 utrzymuje bazowe wartości wersji. Brak nowych adapterów, wpisów historii migracji i konwersji wcześniej projektowanych kształtów. Nowe listy są pomijane, gdy dana ścieżka dowodu nie występuje. Gdy kontrakt wymaga dowodu, brak listy powoduje odmowę semantyczną nawet pod znanym numerem wersji. Pusta lista i `null` są niedopuszczalne wszędzie tam, gdzie pole występuje. [Schematy formalne](../spec/schemas/final-05.schema.json) · [Bramy wersji](../tools/spec-validation/versions.py).

## DEC-557 — źródło faktu kasowego (B03)

`CashControlEvidenceBatch.fundingFactSources` to warunkowa niepusta tablica ścisłych `FundingFactSource`. Rekord zawiera `factId:U`, `fundingId:U`, `source:EvidenceReferenceV1` i `sourceFactId:U`. `U` oznacza istniejący UUID v4. `source` ma zamknięty dyskryminator istniejącej unii referencji wewnętrznych. `sourceFactId` jest lokatorem faktu deklarowanym w zakresie tej referencji. Zgodność faktycznego lokatora z wiarygodnym źródłem pozostaje warunkiem osobnej polityki. Struktura nie przyjmuje pola `verified`, ręcznej deklaracji jako zastępstwa ani rekordu, który sam poświadcza własną wiarygodność. [CashControlEvidenceBatch](../tools/spec-validation/schemas.py) · [Walidacja](../tools/spec-validation/durable_proofs.py).

`FundingBinding.proofIndex` odnosi się do istniejącego `FundingProof`. Jego `receivedFactIds` i `returnedFactIds` wyznaczają obowiązkowe pary `(factId, fundingId)`. Każda para występuje dokładnie raz i musi wskazywać fakt w tym samym batchu. Dodatkowe pary i wpisy poza rekonstrukcją są odrzucane. Tożsamość techniczna lokatora `(rodzaj referencji, identyfikatory źródła, sourceFactId)` nie może być zużyta ponownie w zachowanej gałęzi, także po zmianie generacji. Porównanie UUID ignoruje wielkość liter. To sprawdzenie dotyczy identycznego lokatora. Rozpoznawanie aliasów faktycznego zdarzenia między różnymi źródłami wymaga podstawy dowodowej. Istniejące zasady finansowania, carry, kolorów, audytu, REFUND/KEEP i zakazu ponownego skutku pozostają w mocy. Gdy istnieje wcześniejszy intent, obowiązuje recovery. [Rekonstrukcja i zapis](66-final-04-approved-funding-reconstruction.md) · [Zamknięcia źródeł](58-p1-final-approved-contracts.md).

### Rozstrzygnięcie wymagane od właściciela

DEC-557 wymaga wiarygodnego źródła fizycznego zdarzenia, lecz nie wskazuje dopuszczalnego nośnika w istniejącym modelu, tego, kto może poświadczyć obserwację, ani jak offline sprawdzić, że `sourceFactId` identyfikuje właśnie tę płatność, wersję faktu i właściciela. Nie wiadomo również, jak trwały weryfikator rozpozna aliasy między zapisami źródłowymi i wcześniejszymi już zaksięgowanymi skutkami. Przykład testowy daje dwa istniejące powiązania do rekordu inwentaryzacji z różnymi UUID, kompletne pozycje 2000/500 i spójne księgowania. Ten sam zapis pasuje do rzeczywiście odrębnej wpłaty i do ponownie opisanej tej samej wpłaty. Powtórny odczyt kopii dostarcza identyczny zapis w obu przypadkach. Walidator zwraca `durable_funding_source_trust_unapproved` i zachowuje blokadę przed rekonstrukcją. [Wykonywalny kontrprzykład](../tests/spec/test_r14d_durable_contracts.py).

Właściciel musi wskazać dopuszczony rodzaj faktycznie dostępnego źródła, niezmienny identyfikator zdarzenia i jego przestrzeń unikalności, regułę offline powiązania z gotówką, właścicielem i finansowaniem oraz kontrolę aliasów i wcześniejszego użycia. Jeżeli źródło ma pochodzić z istniejącej referencji, potrzebna jest ścisła reguła określająca, które treści i jak można zweryfikować oraz kiedy odmawiać. Wariant ograniczony do potwierdzenia operatora wymagałby jawnej zmiany DEC-542/557. Brak wiarygodnego źródła pozwala zachować obecne fail closed. Zatwierdzenie DEC-557 daje podstawę do walidacji kontraktu powiązań i odmowy. Pozytywna walidacja autentycznego zdarzenia pozostaje zależna od właściciela.

## DEC-558 — źródłowe granice wymiany (B05)

`PhysicalObservation` oraz `PhysicalObservationInput` mogą zawierać ścisłe `exchangeBoundaries:ObservedExchangeBoundary[]`. Każdy element ma `exchangeId:U` oraz niepustą listę `movementIds:U[]` z lokalnymi `observationMovementId` należącymi do tej obserwacji. Jeden fakt może należeć do najwyżej jednej granicy, a jedna lista granic ma najwyżej jeden element z danym `exchangeId`. Granica ma zakres intentu i może łączyć fakty wybranych obserwacji różnych rozłącznych scope, jeśli identyczny identyfikator został zapisany jako część rzeczywistej obserwacji. Alternatywne pomiary tego samego scope pozostają w historii, a sumy wartości obejmują wyłącznie jawnie wybrane obserwacje. `ResolutionEvidence.exchangeIds:U[]` wybiera dokładnie zbiór granic z wybranych obserwacji. Zestawienie faktów i ruchów wykorzystuje istniejące `ChipAssignment` oraz, gdy dotyczy, `ChipCompensation` i jawnie rozliczone ilości. Pole jest wymagane semantycznie dla rozliczanych nieplanowanych wymian. [Formalne typy obserwacji i dowodu](../tools/spec-validation/operations.py) · [Wybór i niezmienność](../tools/spec-validation/durable_proofs.py).

Granice przechowuje potwierdzona obserwacja `FULL` lub `PARTIAL` pod tym samym intentem, zakresem obserwacji, generacją i rewizją co istniejący audyt i jego powiązany receipt. W modelu sprawdzono audyt wskazujący observationId; sam końcowy audyt wymiany nie ustanawia granicy. Przed terminalnym rozliczeniem zapis obserwacji musi już istnieć. W każdej udokumentowanej wymianie wejście i wyjście `AVAILABLE↔IN_GAME` mają dokładnie równą wartość w groszach. Przypisania odtwarzają zatwierdzone ilości, właściciela, wersję zestawu i sesję. Brak faktu, wielokrotne użycie, zmiana zapisanej grupy, dodanie grupy przy finalizacji, nieznana obserwacja albo skrzyżowanie nierównych grup utrzymują recovery. Podczas autoryzacji po restore ponowna weryfikacja obejmuje członkostwo i skutki grup, również gdy sumy całkowite się zgadzają. [Walidator grup](../tools/spec-validation/blocker_guards.py) · [Weryfikacja po restore](../tools/spec-validation/recovery_history.py).

## Poziomy, zapis i wyniki

**676 PASS, 0 błędów, 0 pominiętych.** Zachowano wszystkie 659 wcześniejszych identyfikatorów testów. Wykonano 15 scenariuszy R1.4D i dwie nowe próby strukturalne wygenerowane dla zagnieżdżonych typów.

| Zakres | Dowód i pozostałe ograniczenia |
|---|---|
| V2 / V3 i DBI-12 | Wymagana kompletność i wyłączność przypisań faktów, istniejące cele, źródłowy audit, tożsamość i wybór obserwacji. Dla B03 uzyskanie wiarygodnego źródła pozostaje otwarte. |
| V4 i DBI-24 | Dwie udokumentowane nieplanowane wymiany `INVENTORY_ADJUSTMENT` 10↔10 i 20↔20 przechodzą. Skrzyżowane parowania zachowują sumę łączną, lecz są odrzucane. B04 zachowuje reguły jednoznacznego przypisania i odmowę dla nierozstrzygalnego podziału; próby R1.4C przechodzą w regresji. |
| V5 i GAP-002 | Pod dotychczasowym CAS operacja kasowa zapisuje batch, księgę, ruchy, ROOT i receipt w jednym commicie. Obserwacja zapisuje grupy z istniejącym audytem/receipt. Rozliczenie zapisuje wybór, terminalny intent, odpowiednie skutki i receipt w jednym commicie. Test SQLite wstrzykuje przerwanie między zapisami czterech składników obrazu wymiany. Pełny CAS, równoległość i wszystkie komendy pozostają poza tym pojedynczym dowodem. |
| V6 i GAP-003 | Start i przyjęcie backupu odrzucają brak wymaganego dowodu także po przeliczeniu checksum. Wymiana przechodzi od dopuszczenia przez świeży start, standardowy backup i restore MAIN/FINAL po drugi restart. Samodzielnie poprawny obraz celu ze zmienionym historycznym ID grupy zostaje odrzucony. TRANSFER przebadano na osobnym kompletnym obrazie modelu bez wcześniejszej wymiany i z obowiązkowymi kontrolami przed aktywacją. Pełne ścieżki etapów transferu z historyczną wymianą i niezależny dowód autentyczności źródła pozostają otwarte. |
| DEC-547 i GAP-011 | Pomiar używa rzeczywistych bajtów podanych obrazów, obudów NONE/PASSWORD oraz limitu rekordu i pliku. Dodane listy podnoszą rzeczywisty koszt. Brak obrazu końcowego, brak zapasu albo przekroczenie limitów blokują nowe skutki. Bez obcinania dowodów. Pełna lista legalnych obrazów i pomiary urządzeń wymagają dalszej walidacji. |

**V2–V6, DBI-12 i DBI-24 pozostają PARTIAL.** B06 pozostaje otwarty dla pełnych ścieżek z trwałymi dowodami. Szczegółowe ograniczenia obejmują politykę wiarygodności B03, wszystkie kombinacje kompensowanych i częściowych efektów B05 oraz pełny niezależny przekrojowy przebieg R1.4E. Nie ma implementacji aplikacji. [Reguły zapisu](62-final-03-atomic-write-and-recovery-contracts.md) · [Wyniki i delty macierzy zapisu](traceability/final-05-r1-invariant-coverage.json).

## Niezależne odtworzenie

Na gałęzi PR #1 użyj Python 3.12 i Node.js 24.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_r14d_durable_contracts
python tools/spec-validation/validate.py --verify-artifacts
```

Obie walidacje powinny zwrócić `0`. Tryb `--verify-artifacts` porównuje schemat i wyniki bajt po bajcie. Tryb `--write-artifacts` odtwarza je i zwraca `2`, dopóki FINAL-05 pozostaje OPEN.
