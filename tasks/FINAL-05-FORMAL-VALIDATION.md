# FINAL-05 — FORMAL CONTRACT VALIDATION

## 1. Cel
Repozytorium mmishimura-spec/Poker-Licznik-v5, aktualny main. Domknij specyfikację przez formalizację 19 rekordów i wszystkich typów zagnieżdżonych, 56 poleceń, 86 wariantów audytu (24 typy), ocenę 553 decyzji, atomowe zapisy, bezpieczeństwo finansowe, recovery, restore, backup, migrację, update/rollback i dowód pojemności. GAP-001/002/011. Naprawiaj kontrakty i ponawiaj testy, nie kończ na planie.

## 2. Uprawnienia
Właściciel zatwierdził wyłącznie kod narzędzi walidacyjnych specyfikacji: JSON Schema, kontrakty maszynowe, walidatory semantyczne, niezależne modele i oracle, generatory, testy jednostkowe/przekrojowe/właściwościowe/regresyjne, symulacje transakcji i awarii, analizę pojemności, dokumentację, RTM i CI. Oddziel kod od aplikacji. Zakaz implementacji produkcyjnej aplikacji, UI, silnika finansowego, IndexedDB/Dexie, solvera; zakaz nowych funkcjonalności, tabel, poleceń, akcji audytu, samodzielnych decyzji biznesowych, usuwania historii i odblokowania G1.

## 3. Wykonanie
Odczytaj AGENTS.md, README, aktualny HEAD main, decyzje, GAP, FINAL-01–05. Zachowaj poprawne prace. Dokument 68 jest konsolidacją, nie zweryfikowanym SSOT. Wyszukiwanie tekstu nie jest dowodem semantycznym. Naprawiaj techniczne sprzeczności wynikające jednoznacznie z decyzji. Przy koniecznej decyzji biznesowej opisz problem, warianty i konsekwencje; kontynuuj niezależne zadania.

## 4. FINAL-05A — rekordy
players, accounts, games, gameParticipants, gameRevisions, ledgerTransactions, ledgerEntries, chipSets, chipMovements, gameDrafts, settings, metadata, migrationHistory, auditEvents, operationIntents, cashReconciliations, chipInventories, backupHistory, deviceTransfers.
Dla każdego: wszystkie pola, typy, required/nullability, zamknięte enum, rozłączne unie, zakresy, długości, PK, indeksy, unikalność, referencje, warunki statusów, niezmienność, dozwolone modyfikacje, tworzenie/usuwanie, niezmienniki, decyzje. JSON Schema Draft 2020-12 lub równoważny ścisły standard. Odrzucaj nieznane pola/warianty/wersje, bez coercion. Żadnych dowolnych obiektów ani niezdefiniowanych aliasów. Oddziel walidację domenową, referencyjną i historyczną.

## 5. Typy zagnieżdżone
Domknij wszystkie osiągalne typy, w tym GameSnapshotV1, FundingEvent, FundingProvenance, FundingProof, FundingClosure, CashControlEvidenceBatch, CashControlEvidenceInput, CashControlFact, CashControlAssignment, CashSourceAllocation, EvidenceReferenceV1, OperationPayload, PhysicalEffectPlan, PhysicalObservation, ObservedCashMovement, RecoveryStep, ResolutionEvidence, PreparationDraft, CountingDraft, CorrectionDraft, CorrectionProposal, AcceptedAllocation, StartExecutionPlan, ColorDefinition, ChipCount, StockThreshold, SafetyGates, AuthorityContext, ROOT, LOCAL, TransitionBinding, ProcessBinding, StoredOutcome, AuditPayload, HomeSnapshotV1, HomeBackupV1, MigrationDescriptor, MigrationValidationResult. Nazwy uzgodnij z aktualnymi normatywnymi kontraktami, nie przywracaj zastąpionych typów. Automatycznie wykryj niezdefiniowane referencje: zero nierozwiązanych.

## 6. FINAL-05B — semantyka
Wykonywalna walidacja V0–V6 według specyfikacji: wejście, struktura, zależności pól, referencje, domena, CAS/idempotencja/generacja, integralność bazy. Odrzucaj brak ROOT przy danych, duplikaty, nieznane typy/wersje, błędne referencje, sieroty, niedozwolone statusy, ujemne salda naturalne, niezbilansowane transakcje, podwójne odwrócenia/finansowania/rozliczenia fundingId, niezgodność puli lub koloru, fikcyjne dowody/intenty, zmianę historii, stare uprawnienia/generację, UNKNOWN traktowane jako zero. Wszystkie DBI, NC-I i późniejsze rozszerzenia. Dla każdej tabeli przypadki poprawne, błędne i graniczne.

## 7. DEC-553
Niezależna kontrola rozłączności ORIGINAL/CORRECTED/RECONSTRUCTED; brak fikcyjnego intentu, allocationId, wcześniejszej rewizji; rzeczywiste dowody gotówki, żetonów, rezerw; jednoznaczne fundingId i fundingBindings, globalna unikalność w zachowanej gałęzi, brak ponownego użycia faktów i pozycji księgowych, wspólna projekcja skutecznego finansowania, REFUND/KEEP, zgodność DEC-540/542/546/547/551, atomowość, blokada po RECORD_COMMITTED, ponowne kontrole fizyczne, FINAL_RECONCILED tylko przy rzeczywistej zgodności.
D+R=A+E+F: D otrzymana gotówka, R wykorzystana rezerwa, A wartość wydanych żetonów, E nadwyżka w rezerwie, F zwrócona gotówka. F<=D, A zgodne z wartością żetonów, każdy kolor zgodny z ewidencją, dokładna arytmetyka, brutto nie zastępowane netto. Testy wielokrotnej rekonstrukcji, konfliktów dowodów, częściowego finansowania, anulowania, korekty, restore, retry.

## 8. FINAL-05C — 56 poleceń
Formalna macierz każdego polecenia i wszystkich warunkowych ścieżek: wejście, preconditions, stan początkowy, read/write set, CAS, B/R/T i lokalne rewizje, autoryzacja, skutki finansowe/fizyczne, audyt, receipt, stan końcowy, awaria, retry, restore, RECOVERY_REQUIRED. Referencyjny model atomowej transakcji tylko do testów. Fault injection przed/po PREPARED, przed/po skutku fizycznym, po PHYSICAL_CONFIRMED, przed/w trakcie commitu, po commicie przed odpowiedzią, retry, zmiana generacji/uprawnień, ROOT/LOCAL. Sprawdź niezmienniki każdej ścieżki.

## 9. FINAL-05D — 86 wariantów
Każdy EventType/Action: ścisły payload, referencje, warunki, polecenie, rzeczywisty skutek, receipt, idempotencja, kolejność, faza. Szczególnie BUY_IN_COMMITTED ORIGINAL/RECONSTRUCTED, REBUY_COMMITTED, CASH_MISMATCH_RESOLVED, CASH_RECONCILIATION_COMPLETED, INTENT_RECOVERY_AUTHORIZED, MIGRATION_FAILED, SAFETY_LOCK_RESOLVED, etapowe receipt DEC-536, terminalne niepowodzenie DEC-552. Bez nowych akcji/typów. Porównaj z rzeczywistymi skutkami wszystkich ścieżek.

## 10. FINAL-05E — pojemność
Domknij FINAL-04-PROOF i GAP-011 wg DEC-530/547. Wykonywalny model rozmiarów rekordów, typów, tablic, zbiorów, HomeSnapshotV1, HomeBackupV1, NONE/PASSWORD, obrazów pośrednich i terminalnych. Limity 2 MiB/rekord, 256 MiB/backup, 5 mln rekordów, głębokość 32. Wszystkie rodziny dokumentu 65 wraz z DEC-553. Testy dokładnych granic bajtowych, Unicode/escaping, narastania historii, dokupień, dużych dowodów, korekt/recovery, obu kopert, stanów pośrednich/terminalnych, odmowy nowego zobowiązania przy braku rezerwy, fail closed przy nieprzewidywalnym przekroczeniu. Bez arbitralnego limitu dokupień, obcinania historii, usuwania dowodów i gwarancji quota.

## 11. FINAL-05F — 553 decyzje
Indywidualnie oceń obowiązujące, zastąpione, uzupełnione, dotyczące danych i innych obszarów. Dla każdej: decisionId, status, supersession, kontrakty, konkretne reguły, testy, wynik, dowód, uzasadnienie poza zakresem. Nie uznawaj dopasowania ID/słów ani odsyłacza za dowód. Każdy PASS wymaga merytorycznego uzasadnienia i dowodu.

## 12. Testy przekrojowe
Inicjalizacja–gra–rozliczenie; wpisowe/dokupienia; rezerwa; częściowy START; usunięcie uczestnika; anulowanie; korekta zakończonej gry; DEC-553; nieplanowane recovery; backup–restore–aktywacja; transfer; nieudana migracja/update; rollback; brak miejsca; równoległość; stara generacja; retry po utracie odpowiedzi. Wykorzystaj 596 aktywnych ID, 28 obowiązkowych wariantów, zachowaj 621 historycznych ID. Nie deklaruj testów aplikacji, fizycznych urządzeń lub PROD na podstawie modelu.

## 13. Organizacja
Preferowane spec/schemas/{records,common,commands,audit,backup}, spec/invariants, spec/mappings, tools/spec-validation, tests/spec/{structural,semantic,references,atomicity,audit,capacity,regression}, docs/68-final-05a-canonical-data-contracts.md, docs/69-final-05-validation-report.md, docs/traceability/{final-05-results.json,final-05a-decision-review.json,gaps.json}. Dostosuj do repo. Jedno źródło prawdy; generuj powtarzalną dokumentację z formalnych kontraktów.

## 14. Uruchomienie
Jedno udokumentowane polecenie np. npm run validate:spec: schematy, referencje, struktura, semantyka, atomowość, audyt, pojemność, kompletność mapowania decyzji, raport maszynowy, niezerowy exit przy niespełnieniu kryteriów. Deterministyczne, powtarzalne, bez aplikacji.

## 15. GAP-001
CLOSED tylko: 19/19 ścisłych schematów, 100% wymaganych typów, zero nierozwiązanych referencji i nieuzasadnionych otwartych struktur, komplet zależności, wszystkie obowiązujące niezmienniki objęte walidacją, pozytywne testy strukturalne/semantyczne, zero nierozwiązanych sprzeczności danych, zgodność z właściwymi decyzjami, dowody w repo.

## 16. GAP-002
CLOSED tylko: 56/56 kompletnych ścieżek wraz z wariantami, macierz B/R/T i lokalna, CAS/idempotencja/receipt, recovery, ROOT/LOCAL, DEC-551–553, pozytywne symulacje awarii, zero nierozwiązanych sprzeczności atomowych, dowody w repo.

## 17. GAP-011
CLOSED tylko: formalne rozmiary rekordów i backupu, wszystkie wymagane obrazy terminalne, DEC-553, poprawny preflight, granice, odmowa nowych zobowiązań, fail closed, brak arbitralnych limitów dokupień i obcinania historii, powtarzalny dowód DEC-547, dowody w repo.

## 18. FINAL-05
CLOSED tylko gdy GAP-001/002/011 CLOSED, 19/56/86 zweryfikowane, 553 decyzje indywidualnie sklasyfikowane i ocenione, wszystkie właściwe decyzje mają dowody, zero nierozwiązanych sprzeczności w zakresie, wszystkie wymagane testy specyfikacji przechodzą i wyniki odtwarzalne. W przeciwnym razie OPEN z konkretnymi brakami. Nie obniżaj kryteriów.

## 19. G1
Oceń wszystkie GAP-001–014; innych nie zamykaj bez ich istniejących kryteriów. Rozróżnij zamknięcie specyfikacji, gotowość do implementacji i PROD. G1 BLOCKED do spełnienia wszystkich warunków i odrębnej zgody właściciela. FINAL-05 nie jest zezwoleniem na aplikację.

## 20. Raport
Bazowy/końcowy commit, zmienione pliki, wykryte/usunięte niespójności, wyniki indywidualne 19/56/86/553, liczba rzeczywiście uruchomionych testów i PASS/FAIL/NOT_EVALUATED, granice pojemności, wszystkie 14 GAP, FINAL-05, G1, blokery, założenia techniczne, potwierdzenie braku implementacji aplikacji, instrukcja odtworzenia. Zapisz poprawki, narzędzia, testy i dowody w GitHub. Nie nadpisuj równoległych zmian.

## 21. Polecenie wykonawcze
Jeden spójny cykl, wiele commitów dozwolone. Nie kończ na planie, wykryciu problemu, szkielecie walidatora ani deklaracjach. Naprawiaj, testuj, analizuj niepowodzenia i ponawiaj. Nie przedstawiaj częściowego wyniku jako zakończenia. Zakończ po spełnieniu kryteriów lub rzeczywistym udokumentowanym blokerze poza zatwierdzonymi decyzjami/środowiskiem. Pracuj na osobnej gałęzi, przygotuj PR do main, bez automatycznego merge.
