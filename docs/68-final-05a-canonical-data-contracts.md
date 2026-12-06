# 68 — FINAL-05A: normatywny katalog 19 schematów

**DEC-591–593:** [aktywny kontrakt 52](52-p1-solver-work-proof-validation.md) zastępuje fragmenty o checkpointach solvera, RESUME, księgowaniu pracy/pamięci i odpowiadających im dowodach. Te fragmenty poniżej są historyczne. Recovery danych pozostaje aktywne.

Bramy DEC-573/574 obowiązują przed zatwierdzeniem zapisu zgodnie z [64](64-final-03-approved-cash-and-process-contracts.md), [31](31-home-device-transfer.md) i [62](62-final-03-atomic-write-and-recovery-contracts.md). Poniższe kształty CR04 i EMERGENCY zachowują dotychczasowe dane i historyczne dowody. Sam ścisły typ nie rozstrzyga dopuszczenia operacji.

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

Baza: 37f07027c216a1f228998b09175c38a052b55f7d. Wyłącznie specyfikacja. Katalog konsoliduje zatwierdzone kontrakty; nie ustanawia nowych reguł biznesowych. W razie nierozstrzygniętej sprzeczności obowiązuje decyzja właściciela, a zapis jest blokowany. GAP-001 pozostaje OPEN do pełnej walidacji semantycznej.

Przebieg FINAL-05 udostępnia [generowany JSON Schema Draft 2020-12](../spec/schemas/final-05.schema.json) i [wyniki walidacji](69-final-05-validation-report.md). Reguły referencyjne, domenowe, historyczne i atomowe wymagają dodatkowych testów. Status całego kontraktu nadal OPEN.

DEC-554: obowiązkowe FundingClosure[] w obu istniejących akcjach zamknięcia, źródło bez intentu w audycie, źródło fizyczne w terminalnym intencie. DEC-555: zamknięty rejestr wersji i brak adapterów dla projektowanych kształtów. Wklejone starsze propozycje zachowują kontekst historyczny. [DEC-554 i FC](58-p1-final-approved-contracts.md), [DEC-555 i wersje](61-final-02-root-history-and-backup-contracts.md).

R1.1 wiąże wykaz rekordów i zagnieżdżeń z dowodami testów z [raportu 70](70-final-05-r1-validation-report.md). Reguły warunkowe normalizują sparse `activeSlot` i `reversalKey`. `PhysicalObservation` przechowuje pola commita z 64 §3, podczas gdy istniejące polecenia przyjmują `PhysicalObservationInput`. Technikę walidacji kluczy i referencji domenowych oddzielono od kształtu JSON.

## 1. Rekordy i indeksy

UUID v4, TS ISO 8601 UTC, Date YYYY-MM-DD, R nieujemna bezpieczna liczba całkowita, M nieujemne całkowite grosze, H SHA-256 hex, ? nullable, Snapshot wersjonowany ścisły JSON. Enum zamknięty. BigInt pośrednio, zapis wyłącznie safe integer. Pierwsze pole deklaracji Dexie to PK, & unikalny, [] złożony. Brak wartości opcjonalnego indeksu rzadkiego oznacza pominięcie pola. 
### 1. players
Pola: id:UUID; displayName,normalizedName:string; createdAt,updatedAt:TS; archivedAt:TS?; status:ACTIVE/ARCHIVED; revision:R.
Indeksy: `id, &normalizedName, status, createdAt`.

### 2. accounts
Pola: id:UUID; accountKey:string; type:CASH/PLAYER_RESERVE/GAME_POOL/OPENING_EQUITY; ownerId:UUID?; currency:PLN; status:ACTIVE/CLOSED; createdAt:TS; closedAt:TS?.
Indeksy: `id, &accountKey, type, ownerId, status`.

### 3. games
Pola: id,sessionId:UUID; gameNumber:int; gameDate:Date; origin:OPERATIONAL/HISTORICAL; status:PREPARATION/IN_PROGRESS/COUNTING/COMPLETED; createdAt:TS; startedAt,completedAt:TS?; chipSetVersionId:UUID?; chipSetSnapshot:Snapshot?; startingLimitCents:M?; currentRevisionId:UUID?; revisionNumber:R; verificationStatus:enum.
Indeksy: `id, &sessionId, &gameNumber, gameDate, status, origin, completedAt`.

### 4. gameParticipants
Pola: id,gameId,playerId:UUID; playerNameSnapshot:string; position:int; status:SELECTED/REMOVED; createdAt:TS; removedAt:TS?.
Indeksy: `id, gameId, playerId, &[gameId+playerId], &[gameId+position]`.

### 5. gameRevisions
Pola: id,gameId:UUID; revisionNumber:R; previousRevisionId:UUID?; revisionType:INITIAL/CORRECTION/HISTORICAL; snapshot:Snapshot; snapshotHash:H; snapshotSchemaVersion:int; correctionBatchId:UUID?; createdAt:TS; reason:string?.
Indeksy: `id, gameId, &[gameId+revisionNumber], previousRevisionId, correctionBatchId`.

### 6. ledgerTransactions
Pola: id:UUID; type:enum doc13; sessionId,playerId,revisionId,operationIntentId:UUID?; idempotencyKey:string; payloadHash:H; businessRevision:R; sequenceInCommit:int; createdAt,effectiveAt:TS; reversalOf:UUID?; reversalKey:string?; correctionBatchId:UUID?; reason:string?; cashEffectType:enum.
Indeksy: `id, &idempotencyKey, sessionId, playerId, type, operationIntentId, revisionId, correctionBatchId, &reversalKey, &[businessRevision+sequenceInCommit]`.

### 7. ledgerEntries
Pola: id,transactionId,accountId:UUID; signedAmountCents:signed M nonzero; lineNumber:int.
Indeksy: `id, transactionId, accountId, &[transactionId+lineNumber]`.

### 8. chipSets
Pola: id,chipSetId:UUID; version:int; previousVersionId:UUID?; colors:ColorDefinition[]; configurationHash:H; createdAt:TS; changeReason:string.
Indeksy: `id, chipSetId, &[chipSetId+version], previousVersionId`.

### 9. chipMovements
Pola: id,operationId:UUID; movementKey:string; sessionId,playerId,transactionId,operationIntentId:UUID?; type,source,destination:enum; chipColorId,chipSetVersionId:UUID; quantity:positive int; denominationCents:M; businessRevision:R; sequenceInCommit:int; createdAt:TS; reversalOf:UUID?; reversalKey,reason:string?.
Indeksy: `id, &movementKey, operationId, sessionId, chipColorId, chipSetVersionId, transactionId, operationIntentId, &reversalKey, [sessionId+chipColorId], &[businessRevision+sequenceInCommit]`.

### 10. gameDrafts
Pola: gameId,draftId:UUID; state:enum; draftRevision,baseBusinessRevision:R; baseGameRevisionId:UUID?; payload:Snapshot; payloadSchemaVersion:int; updatedAt:TS; lastWrite:LastWrite?.
Indeksy: `gameId, &draftId, state, updatedAt`.

### 11. settings
Pola: key:string; value:typed JSON; valueSchemaVersion:int; revision:R; updatedAt:TS; lastWrite:LastWrite?.
Indeksy: `key`.

### 12. metadata
Pola: ścisły ROOT z [61 §1](61-final-02-root-history-and-backup-contracts.md), SafetyGates, authority context, lease, transition, recoveryRevision, lastWrite. Backup projekcja §2. LOCAL poza 19 tabelami.
Indeksy: `id`.

### 13. migrationHistory
Pola: ścisłe warianty INITIALIZATION/SCHEMA z [63 §2](63-final-03-technical-process-contracts.md), descriptor, processBinding i zwięzły dowód 55. DEC-552: rekord per próba, migrationKey nieunikalny, sparse successKey wyłącznie po M2 COMMITTED, [64 §2](64-final-03-approved-cash-and-process-contracts.md).
Indeksy: `id, migrationKey, &successKey, migrationType, status, toSchemaVersion, startedAt`.

### 14. auditEvents
Rekord AuditEventV1 normatywnie w 27 (DEC-438); payloady w 28 po akceptacji.
Indeksy: `id, &eventKey, eventType, sessionId, playerId, operationIntentId, correlationId, &[technicalRevision+sequenceInCommit], &[requestScope+requestKey], &[transitionIndexId+transitionIndexStage], occurredAt`.

### 15. operationIntents
Pola: ścisły OperationIntent z [60 §3](60-final-02-operation-and-control-contracts.md), OperationPayload i plan §1–2. Zastępuje stare planned/actual/payloadHash. Sześć statusów, sparse activeSlot, terminalFundingEvents/fundingClosures, plan i dowody niezmienne.
Indeksy: `id, &idempotencyKey, &activeSlot, status, sessionId, playerId, createdAt`.

### 16. cashReconciliations
Pola: ścisły CashReconciliation z [60 §4](60-final-02-operation-and-control-contracts.md); count zamiast denominationCounts, pierwsze i końcowe liczenie, generation, cztery statusy, CR01–10 i CashResolutionType.
Indeksy: `id, sessionId, status, trigger, businessRevision, createdAt`.

### 17. chipInventories
Pola: ścisły ChipInventory z [60 §4](60-final-02-operation-and-control-contracts.md); expected/actual/final, observations, cztery statusy, ChipControlCause, generation, rzeczywiste dowody ruchów.
Indeksy: `id, chipSetId, chipSetVersionId, sessionId, status, createdAt`.

### 18. backupHistory
Pola: ścisły BackupHistoryRecord z [61 §4](61-final-02-root-history-and-backup-contracts.md), statusy GENERATED/EXPORTED/VERIFIED/FAILED i rzeczywisty dowód pliku; brak encryptionType.
Indeksy: `id, backupType, status, businessRevision, createdAt, verifiedAt`.

### 19. deviceTransfers
Pola: ścisły DeviceTransferRecord z [61 §5](61-final-02-root-history-and-backup-contracts.md), transferType PLANNED/EMERGENCY, siedem statusów, checksum i epoch, kontrole aktywacji, brak nonce/podpisów.
Indeksy: `id, status, databaseId, backupId, createdAt`.

ColorDefinition: colorId UUID, displayName string, displayColor HEX RGB, denominationCents M, displayOrder int, status ACTIVE/DISABLED/ARCHIVED, lowStockThreshold procent lub sztuki, createdAt TS, archivedAt TS?. 1–12 aktywnych, unikalne nazwy i nominały 5–10000 gr, niezmienne wersje. Settings: ścisłe 15 kluczy wg 40, bez application.preferences (DEC-523). Nazwy NFC, trim, redukcja spacji, ujednolicenie wielkości liter, zachowanie polskich znaków. Bez automatycznego scalania. Archiwizacja tylko bez dodatniego salda i aktywnego uczestnictwa.


## 2. Kontrakty zależne w jednym dokumencie
Poniższe sekcje zachowują treść źródłową i jej zakres. Późniejsze zatwierdzone delty mają pierwszeństwo; historyczne propozycje nie stają się normatywne przez przytoczenie. Odwołania numeryczne zachowują znaczenie dokumentów źródłowych.

---

### Źródło 25-nested-data-contracts-and-validation

# 25 – Zagnieżdżone struktury danych i kontrakty komunikacyjne
DEC-245–280 zatwierdzone. Dokumentacja, nie implementacja. Normatywne pola i indeksy 19 tabel w 21/22, reguły domenowe 13–24 zachowane.

## 1. Typy i walidacja
Wspólny contracts: primitives, database, finance, games, chips, recovery, backup, transfer, solver, statistics, audit, canonical, errors, versions. Zod strict, z.infer, branded UUID/kwoty/ilości/rewizje; zamknięte unie dyskryminowane, brak coercion. UUID v4, UTC ISO, rzeczywiste daty, SHA256 hex, safe integer, całkowite grosze, BigInt pośrednio. Null jawny, sparse activeSlot/reversalKey pomijane. V0 bezpieczeństwo wejścia, V1 schemat, V2 zależności pól, V3 referencje, V4 domena, V5 CAS/idempotencja, V6 integralność całej bazy.
DEC-253: procenty jako skończone liczby dziesiętne 0–100 (20.5 oznacza 20,5%), nie punkty bazowe. Dokładne przeliczenie kanonicznej reprezentacji na ułamek BigInt, dzielenie przez 100; bez float w ceil i porównaniach solvera. Precyzja wejścia do finalizacji.

## 2. Schematy tabel
|Tabela|Zagnieżdżenia|
|---|---|
|players|normalizacja, status, archiwizacja|
|accounts|typ, ownerId, accountKey|
|games|ChipSetSnapshot, GameVerification|
|gameParticipants|SELECTED/REMOVED, pozycja zachowana, ponowny wybór tego samego rekordu, nowy gracz nowa pozycja|
|gameRevisions|GameSnapshotV1|
|ledgerTransactions|typ, cashEffectType, plan hash, referencje|
|ledgerEntries|signedAmountCents niezero, suma transakcji zero|
|chipSets|ColorDefinition[], StockThreshold|
|chipMovements|dodatnia ilość, źródło/cel, wersja|
|gameDrafts|PreparationDraft/CountingDraft/CorrectionDraft|
|settings|unia per key/valueSchemaVersion|
|metadata|ROOT, AuthorityContext, SafetyGates|
|migrationHistory|INITIALIZATION/SCHEMA wg 63 §2 i 64 §2; odrębne próby DEC-552|
|auditEvents|AuditEventV1, ścisłe warianty 38/44/64; bez łańcucha hashy|
|operationIntents|OperationPayload, PhysicalEffectPlan, PhysicalObservation, RecoveryStep — 60 §1–3|
|cashReconciliations|CashCount, CashObservation, CashResolutionType — 60 §4; CashControlEvidenceBatch, FundingProof i fundingBindings wg 64/66/67|
|chipInventories|InventoryColorCount, InventoryDifference, InventoryObservation, ChipControlCause — 60 §4|
|backupHistory|BackupHistoryRecord wg 61 §4 i 63/64|
|deviceTransfers|DeviceTransferRecord wg 61 §5|
Pełne deklaracje pól głównych w 21/22; nie dodawać tabel.

## 3. Polecenia finansowe
CommandEnvelope: contractVersion,commandId,idempotencyKey,authority{databaseId,installationId,dataGenerationId,authorityEpoch,fencingToken,environment},revisions{expectedBusinessRevision,expectedDraftRevision|null,expectedIntentRevision|null},issuedAt,payload,payloadHash. Wynik COMMITTED/ALREADY_COMMITTED/REJECTED/RECOVERY_REQUIRED. Sukces po commit, retry zgodnego planu po sprawdzeniu uprawnień przed odrzuceniem starej rewizji.
Unie według typu: OPENING_BALANCE (gracze,rezerwy,gotówka,kontrola); BUY_IN (sesja,gracz,gotówka,rezerwa,cel,przydział,hash planu); REBUY (sesja,gracz,źródło CASH/RESERVE,kwota,przydział); CARRY_IN (sesja,gracz,kwota); RESERVE_TRANSFER (źródło,cel,kwota,operacja nadrzędna); GAME_SETTLEMENT (sesja,końcowe ilości,rewizja); CASH_WITHDRAWAL (gracz,kwota); REFUND (źródło,kwota,powód); GAME_CANCELLATION (sesja,decyzje zwrotów,żetony); REVERSAL (oryginalna transakcja,powód); CORRECTION (gra,rewizja,migawka,powód,skutki fizyczne). Silnik generuje pozycje i przelicza wartości, UI nie dostarcza dowolnych pozycji. Brak samodzielnej wpłaty.

## 4. Migawki i szkice
GameSnapshotV1 ścisła unia OPERATIONAL/HISTORICAL wg [61 §3](61-final-02-root-history-and-backup-contracts.md); historyczne surowe bilanse zachowane odrębnie od wkładu, bez księgi. FundingEvent wg 48/49/55/58/66/67, z rozłącznym provenance ORIGINAL/CORRECTED/RECONSTRUCTED zgodnie z DEC-553, EvidenceItemV1 i GameVerification.evidenceItems wg 54/55. PreparationDraft wg 53/58 (startExecutionPlan), CountingDraft wg 53, CorrectionDraft.proposal wg 54/55. Bez aliasów i skutków księgowych szkicu.

## 5. Żetony i ustawienia
ChipCount={colorId,quantity}; pełna lista aktywnych kolorów także z zerem, null tylko nieukończone liczenie; ruchy dodatnie. ColorDefinition wg 20/21; StockThreshold unia PERCENT{percent}/COUNT{quantity}. Plan ruchu: movementPlanId,colorId,chipSetVersionId,denominationCents,quantity,source,destination,playerId|null. Ustawienia ścisłe per klucz: finance.startingLimitCents/defaultBuyInCents/quickRebuyAmounts, chips.activeChipSetVersionId/startProfile/rebuyProfile, ui.theme/language, backup.reminders, statistics.rankingMetric/minimumEfficiencyGames/movingAverageWindow/includeArchivedPlayers/timeZone. Finanse i konfiguracja żetonów biznesowe; prezentacja i filtry techniczne, wpływ na hash projekcji. Nie wyłączać obowiązkowych zabezpieczeń.

## 6. Recovery i audyt
Ścisłe rekordy i OperationPayload wg [60](60-final-02-operation-and-control-contracts.md), plany i fakty wg 46–49, 58–60. Jeden aktywny intent, brak automatycznego replay. Audyt Home wg 38/44, bez łańcucha hashy. SESSION_CANCELLED zachowuje pełny skład i rzeczywiste skutki wg 38. Nie akceptować starych aliasów.

## 7. Backup, transfer, migracje
HomeBackupV1/HomeSnapshotV1 wg 30, ROOT projection, backupHistory/deviceTransfers/LOCAL wg [61](61-final-02-root-history-and-backup-contracts.md). Wycofane podpisane pakiety, GZIP, hashe pełnych baz nie obowiązują. MigrationDescriptorV1 i MigrationValidationResultV1 wg 53–55, DEC-544 pełne porównanie i zwięzły dowód. ContractName 61 §6.

## 8. Solver
Kontrakty 24: SOLVE/CANCEL/RESUME oraz STARTED/PROGRESS/INCUMBENT/RESULT/CANCELLED/ERROR, ścisłe unie z requestId i wersją. SolverInput i wynik zachowują wszystkie pola 24, workUnitVersion dodatkowo. ExactRational={numerator:string,denominator:string}, skrócony NWD, mianownik dodatni, zero 0/1, bez zer wiodących. START/REBUY odrębne wektory celu, 10 statusów i metadane dowodu z 24. AcceptedAllocation: allocationId,source,inputHash,planHash,solverVersion|null,solverStatus|null,allocation,partialAccepted,partialAcceptanceReason|null,acceptedAt. Niezależna walidacja i CAS, Worker bez zapisów.
workUnitVersion=1: jednostka za rozwinięcie węzła DFS, rozpatrzenie kombinacji, aktualizację pojedynczego stanu DP, operację na słowie bitsetu, ocenę elementu macierzy, porównanie pojedynczego kryterium, odczyt/zapis cache. Nie ukrywać pętli jako jednej jednostki. 5 s, 64 MiB, checkpoint 8 MiB RAM, 2 mln jednostek, 3 próby, komunikat 64 KiB. Dokładny zakres kosztu BigInt do weryfikacji.

## 9. Statystyki
ProjectionContext: databaseId,dataGenerationId,businessRevision,statisticsDefinitionVersion,settingsHash,filtersHash. MetricValue: MONEY{cents:string},INTEGER{value},RATIONAL{value},DECIMAL{value:string,precision},UNAVAILABLE{reason}. JSON null z kodem przyczyny. Agregaty BigInt jako kanoniczne ciągi groszy, dokładne porównania, HALF_AWAY_FROM_ZERO wyłącznie prezentacja. Średnia krocząca od pierwszej dostępnej gry. Pseudonimizacja usuwa trwałe UUID, nazwy, konta, instalacje i identyfikatory źródłowe także z filtrów i metadanych. Zachować 23.

## 10. Kanonizacja i błędy
JCS RFC8785 UTF8; odrzucać duplikaty kluczy przed parsowaniem, nieprawidłowe Unicode, NaN/Infinity/undefined. Sortować rekordy po PK, zbiory ID po ID, zachować kolejność biznesową. Domeny SHA256: PL5:<nazwa>:1 + LF + JCS, nazwy OPERATION_PLAN,GAME_SNAPSHOT,CHIP_SET,TABLE,BACKUP_SNAPSHOT,RECOVERY_STATE,AUDIT_EVENT,SOLVER_INPUT,ALLOCATION_PLAN,STATISTICS_SETTINGS,STATISTICS_FILTERS. Wykluczyć własne pole hasha; standardowe podpisy/AAD/hash pliku zachowują reguły 22. Hash przygotować poza transakcją, CAS w środku.
DomainError={code,severity,messageKey,correlationId,retryable,recoveryRequired,details}. Kody VALIDATION_FAILED,UNKNOWN_CONTRACT_VERSION,DATA_INVALID,REVISION_CONFLICT,GENERATION_MISMATCH,FENCING_TOKEN_MISMATCH,AUTHORITY_DENIED,IDEMPOTENCY_CONFLICT,INSUFFICIENT_RESERVE,INSUFFICIENT_CHIPS,CASH_MISMATCH,CHIP_COLOR_MISMATCH,ACTIVE_INTENT_EXISTS,RECOVERY_REQUIRED,BACKUP_AUTHENTICATION_FAILED,BACKUP_LIMIT_EXCEEDED,TRANSFER_SIGNATURE_INVALID,TRANSFER_TARGET_MISMATCH,MIGRATION_FAILED,SOLVER_STALE_RESULT,SOLVER_INVALID_RESULT,STORAGE_QUOTA_EXCEEDED,TRANSACTION_ABORTED. Bez poufnych payloadów i stack trace.

## 11. Limity
Zachować 21/22/24: 12 aktywnych graczy/kolorów, 100000 szt./kolor, nominał 5–10000 gr, rekord 2 MiB, głębokość 32, plik 256 MiB, dekompresja 512 MiB, 5 mln rekordów, solver 64 KiB. Proponowane doprecyzowania do weryfikacji: idempotencyKey 256 ASCII, typ zdarzenia 80 ASCII, komunikat domenowy 2 MiB, pakiet transferowy 64 KiB, 12 szybkich dokupień, okno/próg 1–100, BigInt 4096 cyfr, 100 błędów. Bez arbitralnego limitu dokupień i usuwania historii; przed fizycznym działaniem sprawdzić możliwość bezpiecznego zakończenia gry. Pełne deklaracje schematów, dokładna projekcja recoveryStateHash, katalogi payloadów, zakresy hashy, precyzja procentów i wektory testowe wymagają finalizacji przed implementacją.

## 12. NC-I
- NC-I01: Znane schematy.
- NC-I02: 19 tabel.
- NC-I03: Bez coercion.
- NC-I04: Bez nieznanych pól.
- NC-I05: Null nie zero.
- NC-I06: Bez NaN/Infinity/undefined.
- NC-I07: Bez duplikatów kluczy.
- NC-I08: Unikalne ID zbiorów.
- NC-I09: Całkowite grosze.
- NC-I10: Niezmienna migawka.
- NC-I11: Niezmienny plan.
- NC-I12: Osobne obserwacje.
- NC-I13: Szkic bez księgowania.
- NC-I14: Jednoznaczne hashe.
- NC-I15: Kanonizacja deterministyczna.
- NC-I16: Podpis wiąże cel.
- NC-I17: Pełny backup.
- NC-I18: Bez kluczy prywatnych.
- NC-I19: Stara generacja bez zapisu.
- NC-I20: Worker bez zapisu.
- NC-I21: Niezależny walidator.
- NC-I22: Ranking przed zaokrągleniem.
- NC-I23: Nieznana wersja odrzucona.
- NC-I24: Brak nowych tabel.
## 13. NC
- NC01: UUID poprawny.
- NC02: UUID błędny.
- NC03: Kwota ułamkowa.
- NC04: Overflow.
- NC05: Nominał 4.
- NC06: Nominał 5.
- NC07: Nominał 10000.
- NC08: Nominał 10001.
- NC09: Data.
- NC10: UTC.
- NC11: Enum.
- NC12: Coercion.
- NC13: 19 schematów.
- NC14: Brak pola.
- NC15: Nieznane pole.
- NC16: Unikalność nazw.
- NC17: Archiwizacja z saldem.
- NC18: accountKey.
- NC19: Ponowny wybór.
- NC20: Pozycja.
- NC21: activeSlot.
- NC22: reversalKey.
- NC23: Klucz ustawień.
- NC24: Numer anulowany.
- NC25: Wpisowe.
- NC26: Rezerwa.
- NC27: Nadwyżka.
- NC28: Rebuy gotówką.
- NC29: Rebuy rezerwą.
- NC30: Zakaz dowolnych pozycji.
- NC31: Plan kontra actual.
- NC32: Bilans.
- NC33: Migawka.
- NC34: Niezgodność księgi.
- NC35: Historia null.
- NC36: Kompletność.
- NC37: Brak koloru.
- NC38: Różnica kolorów.
- NC39: Szkic korekty.
- NC40: Korekta bez duplikacji.
- NC41: PREPARED.
- NC42: Mutacja planu.
- NC43: Null kontra zero.
- NC44: Częściowy rebuy.
- NC45: Częściowa wypłata.
- NC46: Drugi zamiar.
- NC47: Stara rewizja.
- NC48: Obserwacje.
- NC49: Nowa generacja.
- NC50: Łańcuch audytu.
- NC51: Mutacja audytu.
- NC52: Anulowanie.
- NC53: Manifest.
- NC54: Brak tabeli.
- NC55: Nadmiar tabeli.
- NC56: Hash tabeli.
- NC57: snapshotHash.
- NC58: recoveryStateHash.
- NC59: Szkic unieważnia.
- NC60: Motyw nie unieważnia.
- NC61: VERIFIED nie unieważnia.
- NC62: Limit pliku.
- NC63: Limit dekompresji.
- NC64: Nieznana wersja.
- NC65: Podpis.
- NC66: Zmiana payloadu.
- NC67: Zły cel.
- NC68: Brak RETIRED.
- NC69: START.
- NC70: REBUY.
- NC71: Wersja solvera.
- NC72: 64 KiB.
- NC73: inputHash.
- NC74: Ułamek.
- NC75: Wektor P0–P7.
- NC76: Fałszywy dowód.
- NC77: Stary requestId.
- NC78: Checkpoint.
- NC79: Limit prób.
- NC80: Plan inny niż walidowany.
- NC81: Kontekst projekcji.
- NC82: Stara generacja.
- NC83: Duży agregat.
- NC84: Zero mianownika.
- NC85: Zaokrąglenie.
- NC86: Ranking.
- NC87: Niepełne okno.
- NC88: Pseudonimizacja.
- NC89: Kolejność kluczy.
- NC90: Kolejność rekordów.
- NC91: Kolejność biznesowa.
- NC92: Duplikaty JSON.
- NC93: Unicode.
- NC94: Głębokość.
- NC95: Domeny hashy.
- NC96: CAS głowy audytu.
Wszystkie niewykonane. 96 NC, 24 NC-I, 95% linii i wszystkie krytyczne gałęzie. Testy procentów dziesiętnych, dokładnego ceil, property tests, Dexie, urządzenia fizyczne. Końcowy audyt spójności obowiązkowy.

## Decyzje
- DEC-245: Zod jako źródło typów z.infer.
- DEC-246: Branded types identyfikatorów, kwot, ilości i rewizji.
- DEC-247: Ścisłe schematy, zamknięte enum, bez coercion.
- DEC-248: Jawne null, pomijanie rzadkich indeksów.
- DEC-249: Wspólny contracts według domen.
- DEC-250: Wszystkie V0–V6.
- DEC-251: Ścisłe schematy 19 tabel i zagnieżdżeń.
- DEC-252: Zachowanie pozycji REMOVED, nowy gracz nowa pozycja.
- DEC-253: Liczby dziesiętne.
- DEC-254: Wersjonowany CommandEnvelope z CAS i idempotencją.
- DEC-255: Ścisłe unie finansowe, pozycje wyłącznie z silnika.
- DEC-256: GameSnapshotV1 z finansowaniem, wynikami, kompletnością i referencjami.
- DEC-257: Odrębne PREPARATION, COUNTING, CORRECTION.
- DEC-258: Pełne listy aktywnych kolorów, dodatnie ruchy.
- DEC-259: Niezmienny plan i osobne trwałe obserwacje.
- DEC-260: Wersjonowane kroki recovery z UUID i kolejnością.
- DEC-261: Typowane liczenia, obserwacje i pierwotne różnice.
- DEC-262: Ścisły schemat per klucz ustawień, klasyfikacja biznesowa/techniczna.
- DEC-263: Ścisłe unie audytu.
- DEC-264: Typowany manifest i dokładnie 19 tabel wg 22.
- DEC-265: Jawna projekcja recoveryStateHash z zamkniętymi wykluczeniami.
- DEC-266: Cztery podpisane pakiety związane z celem.
- DEC-267: JWK P-256, P1363 64 B, Base64, SHA-256.
- DEC-268: Typowany deskryptor migracji i szczegółowe porównanie integralności.
- DEC-269: Niezależne wersje kontraktów.
- DEC-270: Ścisłe wersjonowane unie solvera.
- DEC-271: Skrócony licznik i mianownik jako ciągi cyfr.
- DEC-272: Wersjonowany licznik elementarnych czynności.
- DEC-273: Agregaty groszy jako ciągi cyfr, dokładne ułamki, jawna niedostępność.
- DEC-274: HALF_AWAY_FROM_ZERO, ranking przed zaokrągleniem.
- DEC-275: Średnia od pierwszej dostępnej gry.
- DEC-276: Pseudonimizacja bez trwałych ID źródłowych i zbędnych metadanych.
- DEC-277: RFC8785, reguły domenowe i rozdzielenie domen hashy.
- DEC-278: Typowane błędy, bezpieczna diagnostyka i recovery.
- DEC-279: Proponowane limity i weryfikacja bezpiecznego zakończenia długiej gry.
- DEC-280: 96 NC, 24 NC-I, 95% linii i krytyczne gałęzie.

Doprecyzowania Home P1: DEC-532/533/535 i [42 §14](42-p1-write-safety.md) określają klasyfikację oraz proponowany zakres obserwacji. Nie sumować powtórnych pomiarów tego samego zakresu; nie utożsamiać obserwacji z zatwierdzonym ruchem. Pozostałe warunki kompletności według 42.

Projekty ścisłych zależności Home P1 i evidence recovery w [43 §2/4](43-p1-transition-recovery-closure.md). Nie zastępują nieustalonych typów ani nie upoważniają do implementacji.

DEC-536 i [44](44-p1-staged-receipts-and-validation.md): rozłączna unia receipt, ścisłe indeksy pochodne, doprecyzowanie dowodów recovery. Pozostałe zależności i mapowanie kompensacji OPEN.

Doprecyzowania ścisłych struktur Home (DataCompleteness, GameTotals, CountingDraft, FundingEvent i zależności) w [45 §4](45-p1-contract-completion-review.md). Nie zastępują otwartych kontraktów korekty i dowodów historycznych.

DEC-539 zatwierdzone: PhysicalEffectPlan/PhysicalObservation z CashMovementPlan/ObservedCashMovement, [46 §3–4](46-p1-approved-restore-and-cash-contracts.md). Agregaty nie zastępują faktów per właściciel/źródło.

P1-FIN: ResolutionEvidence i unie przypisań w [47](47-p1-fin-evidence-and-corrections.md); projekt FundingEvent po korekcie wymaga rozstrzygnięcia. Nie fabrykować operationIntentId ani potwierdzenia.

P1-FIN po DEC-540: [48](48-p1-fin-final-contracts.md) — tożsamość finansowania, dowody przypisania grupowego i atomowa korekta; pozostałe warunki jawnie OPEN. Bez zmiany reguł finansowych.

P1-FIN: [49](49-p1-fin-funding-surplus-contract.md) — cashReturnedCents, skuteczna nadwyżka E, równanie D+R=A+E+F, zachowanie brutto i zakaz ponownego zwrotu. Zależności P1-DATA/P1-FINAL nadal OPEN; G1 BLOCKED.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


---

### Źródło 38-p1-audit-variants

# P1 — ścisłe warianty audytu Home
Status: projekt do przeglądu P3; rozwinięcie DEC-474–483,501,518. Nie kod. 24 typy, 86 rozłącznych wariantów. action używa historycznego identyfikatora zdarzenia jako jednoznacznego dyskryminatora, nie osobnego eventType. Każdy payload zawiera obowiązkowe action oraz dokładnie pola z wiersza; ? jawne null. Typy U,H,T,N,P,M,S,B,Zero,True,V,Session,Rev,Ledger,Chips,ErrorRef,Lock,Verification,FundingSource,CorrectionMode,IntentStatus wg 28; reguły hash chain wycofane. ParticipantHistory={id:U,playerId:U,playerNameSnapshot:T,position:N,status:SELECTED/REMOVED}; unikalność id/playerId/position w sesji. SESSION_CANCELLED zachowuje wszystkie rekordy uczestników przed usunięciem; brak wymagania FK do usuniętej gry. Ledger i Chips zachowane konserwatywnie tam, gdzie wcześniejszy kontrakt ich wymaga; nie usuwać bez dowodu trwałości danych. BusinessKey/SettingValue: projekt ścisłego katalogu w 40; ErrorRef dokładnie code i correlationId wg 40. application.preferences usunięty DEC-523; katalog wg 40. Koperta wg 27/32, bez hash chain; receipt i commandKey zgodnie z DEC-525 i 42; dokładne mapowanie receipt na obowiązkowe akcje nadal do weryfikacji. Zachować warunki domenowe i atomowość. Zapis zdarzenia nie wykonuje operacji.

| eventType | action | pola payload poza action | warunek |
|---|---|---|---|
| DATABASE_INITIALIZED | DATABASE_INITIALIZED | cashReconciliationId:U chipInventoryId:U ledger:Ledger | Inicjalizacja kompletna, bez fikcyjnej migracji. |
| DATABASE_INITIALIZED | OPENING_BALANCE_COMMITTED | ledger:Ledger cashReconciliationId:U | Rzeczywista gotówka i rezerwy zgodne. |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_FAILED | error:ErrorRef | Wykryto błąd; zapis tylko gdy bezpieczny. |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_RESTORED | reason:T | Pełna walidacja poprawna. |
| SAFETY_STATUS_CHANGED | SAFETY_LOCK_ACTIVATED | lock:Lock reason:T | Blokada trwała. |
| SAFETY_STATUS_CHANGED | SAFETY_LOCK_RESOLVED | lock:Lock reason:T; wariant terminalnej awarii U wg 64 §2 | Przyczyna usunięta, nie bypass. |
| PLAYER_CHANGED | PLAYER_CREATED | playerId:U name:T | Nowy unikalny gracz. |
| PLAYER_CHANGED | PLAYER_RENAMED | playerId:U previousName:T newName:T | Zmiana nazwy bez zmiany ID. |
| PLAYER_CHANGED | PLAYER_ARCHIVED | playerId:U reason:T | Saldo zero, brak aktywnego udziału. |
| PLAYER_CHANGED | PLAYER_REACTIVATED | playerId:U | Przywrócenie istniejącego ID. |
| SESSION_CREATED | SESSION_CREATED | session:Session chipSetVersionId:U startingLimitCents:M | Nowa sesja i pula. |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_ADDED | session:Session participantId:U playerId:U position:N | PREPARATION. |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_REMOVED | session:Session participantId:U playerId:U ledger:Ledger chips:Chips fundingClosures:FundingClosure[] | Komplet zamknięć DEC-554 przed usunięciem. |
| SESSION_STARTED | SESSION_STARTED | session:Session participantIds:U[] poolCents:M | 2–12 dodatnio finansowanych uczestników. |
| SESSION_COUNTING_STARTED | SESSION_COUNTING_STARTED | session:Session draftId:U | Przejście do COUNTING. |
| SESSION_SETTLED | SESSION_SETTLED | session:Session revision:Rev ledger:Ledger chips:Chips inventoryId:U cashCheckRequired:B closedPoolBalanceCents:Zero | Pełna zgodność kolorów, pula zero, kontrola gotówki wymagana. |
| SESSION_CANCELLED | SESSION_CANCELLED | sessionId:U formerGameId:U gameNumber:P participants:ParticipantHistory[] transactionIds:U[] movementIds:U[] closedPoolBalanceCents:Zero cashReconciliationId:U chipInventoryId:U? numberReleased:True reason:T fundingClosures:FundingClosure[] | Atomowe anulowanie, komplet zamknięć DEC-554 i zwolnienie numeru. |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_RECORDED | gameId:U revision:Rev verificationStatus:Verification | Bez księgowania. |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_VERIFIED | gameId:U revision:Rev reason:T | Dowody zweryfikowane. |
| FINANCIAL_OPERATION_COMMITTED | BUY_IN_COMMITTED | session:Session playerId:U fundingId:U ledger:Ledger chips:Chips + strict union {provenance:ORIGINAL,allocationId:U} or {provenance:RECONSTRUCTED,controlId:U,batchId:U} | Skuteczne wpisowe; rekonstrukcja wyłącznie DEC-553. |
| FINANCIAL_OPERATION_COMMITTED | REBUY_COMMITTED | session:Session playerId:U fundingId:U source:FundingSource ledger:Ledger chips:Chips | Skuteczne dokupienie. |
| FINANCIAL_OPERATION_COMMITTED | CARRY_IN_COMMITTED | session:Session playerId:U amountCents:M ledger:Ledger | Przeniesienie rezerwy do puli. |
| FINANCIAL_OPERATION_COMMITTED | RESERVE_TRANSFER_COMMITTED | session:Session playerId:U amountCents:M ledger:Ledger | Wyłącznie zatwierdzony proces. |
| FINANCIAL_OPERATION_COMMITTED | CASH_WITHDRAWAL_COMMITTED | playerId:U amountCents:M ledger:Ledger | Potwierdzona wypłata poza grą. |
| FINANCIAL_OPERATION_COMMITTED | REFUND_COMMITTED | playerId:U fundingId:U amountCents:M ledger:Ledger | Zwrot powiązany z finansowaniem. |
| FINANCIAL_OPERATION_COMMITTED | LEDGER_REVERSAL_COMMITTED | originalTransactionId:U reversalTransactionId:U ledger:Ledger reason:T | Dokładne odwrócenie, bez duplikatu. |
| CHIP_SET_CHANGED | CHIP_SET_CREATED | chipSetId:U versionId:U configurationHash:H | Pierwsza wersja. |
| CHIP_SET_CHANGED | CHIP_SET_VERSION_CREATED | chipSetId:U previousVersionId:U versionId:U configurationHash:H reason:T | Nowa niezmienna wersja. |
| CHIP_SET_CHANGED | CHIP_COLOR_ADDED | versionId:U colorId:U | Kolor w nowej wersji. |
| CHIP_SET_CHANGED | CHIP_COLOR_ARCHIVED | versionId:U colorId:U reason:T | Zachowana historia. |
| CHIP_MOVEMENT_COMMITTED | CHIP_EXCHANGE_COMMITTED | chips:Chips | Równa wartość wymiany. |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_ADDED | chips:Chips reason:T | Potwierdzony ruch. |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_REMOVED | chips:Chips reason:T | Potwierdzony ruch. |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_DISABLED | chips:Chips reason:T | Przeniesienie do disabled. |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_ENABLED | chips:Chips reason:T | Przeniesienie z disabled. |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_MISSING | chips:Chips reason:T | Ubytek bez księgowania. |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_FOUND | chips:Chips reason:T | Odnalezienie bez księgowania. |
| CHIP_MOVEMENT_COMMITTED | CHIP_INVENTORY_ADJUSTED | inventoryId:U chips:Chips reason:T | Udokumentowana korekta ilości. |
| CORRECTION_CHANGED | CORRECTION_STARTED | gameId:U draftId:U baseRevision:Rev mode:CorrectionMode reason:T | Ostatnia dopuszczalna gra. |
| CORRECTION_CHANGED | CORRECTION_CANCELLED | gameId:U draftId:U reason:T | Oryginał zachowany. |
| CORRECTION_CHANGED | CORRECTION_COMMITTED | gameId:U previousRevision:Rev newRevision:Rev correctionBatchId:U mode:CorrectionMode ledger:Ledger chips:Chips reason:T | Atomowe skutki, bez zbędnych księgowań. |
| INTENT_STATUS_CHANGED | INTENT_PREPARED | intentId:U planHash:H | Przed działaniem fizycznym. |
| INTENT_STATUS_CHANGED | INTENT_PHYSICAL_CONFIRMED | intentId:U observationId:U planHash:H | Trwałe potwierdzenie obserwacji. |
| INTENT_STATUS_CHANGED | INTENT_RECOVERY_REQUIRED | intentId:U previousStatus:IntentStatus reason:T | Niepewność blokuje finanse. |
| INTENT_STATUS_CHANGED | INTENT_COMMITTED | intentId:U ledger:Ledger chips:Chips | Atomowy commit. |
| INTENT_STATUS_CHANGED | INTENT_CANCELLED | intentId:U reason:T | Brak nierozliczonych skutków. |
| INTENT_STATUS_CHANGED | INTENT_RESOLVED_PARTIAL | intentId:U ledger:Ledger chips:Chips reason:T | Rzeczywisty częściowy skutek. |
| INTENT_STATUS_CHANGED | INTENT_RECOVERY_AUTHORIZED | intentId:U previousGenerationId:U newGenerationId:U planHash:H reason:T | Jawna autoryzacja po restore. |
| RECOVERY_RECORDED | RECOVERY_STARTED | intentId:U reason:T | Rozpoczęcie odzyskiwania. |
| RECOVERY_RECORDED | RECOVERY_OBSERVATION_RECORDED | intentId:U scope:ObservationScope observationId:U | Niezmienna obserwacja. |
| RECOVERY_RECORDED | RECOVERY_STEP_PREPARED | intentId:U stepId:U | Przed działaniem. |
| RECOVERY_RECORDED | RECOVERY_STEP_CONFIRMED | intentId:U stepId:U observationId:U | Potwierdzony skutek. |
| RECOVERY_RECORDED | RECOVERY_STEP_CANCELLED | intentId:U stepId:U reason:T | Bez nierozliczonego skutku. |
| RECOVERY_RECORDED | RECOVERY_COMPLETED | intentId:U finalStatus:IntentStatus | Stan terminalny. |
| RECOVERY_RECORDED | RECOVERY_BLOCKED | intentId:U reason:T | Nieznany skutek. |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_STARTED | controlId:U expectedCashCents:M | Utrwalenie oczekiwania. |
| CASH_CONTROL_CHANGED | CASH_COUNT_RECORDED | controlId:U observationId:U actualCashCents:M differenceCents:S | Różnica actual minus expected. |
| CASH_CONTROL_CHANGED | CASH_MISMATCH_DETECTED | controlId:U observationId:U differenceCents:S | Różnica niezerowa. |
| CASH_CONTROL_CHANGED | CASH_MISMATCH_RESOLVED | unia RECORD_COMMITTED/FINAL_RECONCILED wg 64 §1 | Pierwszy etap nie zdejmuje blokady; drugi rzeczywista końcowa różnica zero. |
| CASH_CONTROL_CHANGED | CASH_SHORTAGE_REPLENISHED | controlId:U intentId:U amountCents:M | Bez zwiększenia sald. |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_COMPLETED | controlId:U finalExpectedCashCents:M finalActualCashCents:M | Równość końcowa. |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_STARTED | inventoryId:U versionId:U | Zapis oczekiwań. |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_COUNT_RECORDED | inventoryId:U observationId:U | Pełne liczenie. |
| CHIP_CONTROL_CHANGED | CHIP_MISMATCH_DETECTED | inventoryId:U observationId:U | Co najmniej jedna różnica koloru. |
| CHIP_CONTROL_CHANGED | CHIP_MISMATCH_RESOLVED | inventoryId:U observationId:U reason:T | Wszystkie różnice wyjaśnione. |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_COMPLETED | inventoryId:U observationId:U | Pełna zgodność. |
| BACKUP_STATUS_CHANGED | BACKUP_GENERATED | backupId:U checksum:H recoveryRevision:N | Hash migawki sprzed zdarzenia. |
| BACKUP_STATUS_CHANGED | BACKUP_EXPORTED | backupId:U checksum:H | Eksport zakończony. |
| BACKUP_STATUS_CHANGED | BACKUP_VERIFIED | backupId:U checksum:H | Integralność, nie aktualność. |
| BACKUP_STATUS_CHANGED | BACKUP_FAILED | backupId:U? error:ErrorRef | Bez sekretów. |
| BACKUP_STATUS_CHANGED | LOCAL_BACKUP_ROTATED | backupId:U removedBackupIds:U[] | Retencja pięciu. |
| RESTORE_STATUS_CHANGED | RESTORE_STARTED | restoreId:U sourceBackupId:U checksum:H | Przed zastąpieniem. |
| RESTORE_STATUS_CHANGED | RESTORE_COMPLETED | restoreId:U sourceBackupId:U checksum:H previousGenerationId:U? previousBranchBackupId:U? newGenerationId:U | Nowa generacja, zachowanie pochodzenia i blokada do kontroli. |
| RESTORE_STATUS_CHANGED | RESTORE_FAILED | restoreId:U error:ErrorRef | Bez automatycznego resetu. |
| RESTORE_STATUS_CHANGED | RESTORE_CANCELLED | restoreId:U reason:T | Przed zastąpieniem. |
| DEVICE_TRANSFER_CHANGED | TRANSFER_LOCKED | transferId:U sourceEpoch:N targetEpoch:N | Trwała blokada przed kopią. |
| DEVICE_TRANSFER_CHANGED | DEVICE_RETIRED | transferId:U backupId:U checksum:H sourceEpoch:N targetEpoch:N | Oba magazyny RETIRED przed udostępnieniem zamrożonego pliku. |
| DEVICE_TRANSFER_CHANGED | DEVICE_ACTIVATED | ścisła unia mode i transitionStage wg 58 §2; backupId:U checksum:H newGenerationId:U cashReconciliationId:U chipInventoryId:U | Kontrole fizyczne oraz zgodność uprawnień, bez podpisu. |
| DEVICE_TRANSFER_CHANGED | TRANSFER_CANCELLED | transferId:U reason:T | Przed RETIRED. |
| DEVICE_TRANSFER_CHANGED | EMERGENCY_TAKEOVER | transferId:U sourceBackupId:U newGenerationId:U targetEpoch:N reason:T | Jawne przejęcie, kontrole przed finansami. |
| MIGRATION_STATUS_CHANGED | MIGRATION_STARTED | migrationId:U backupId:U fromSchemaVersion:P toSchemaVersion:P migrationHash:H | Preflight i blokada. |
| MIGRATION_STATUS_CHANGED | MIGRATION_COMPLETED | migrationId:U | Trwały wynik szczegółowego porównania w migrationHistory. |
| MIGRATION_STATUS_CHANGED | MIGRATION_FAILED | migrationId:U error:ErrorRef | Blokada, bez downgrade. |
| APP_VERSION_CHANGED | APP_UPDATE_ACTIVATED | previousVersion:V newVersion:V schemaVersion:P | Kompletny zgodny build. |
| APP_VERSION_CHANGED | APP_ROLLBACK_ACTIVATED | previousVersion:V newVersion:V schemaVersion:P reason:T | Wyłącznie zgodny kod. |
| BUSINESS_SETTING_CHANGED | BUSINESS_SETTING_CHANGED | key:BusinessKey previousValue:SettingValue newValue:SettingValue | Typ zależny od klucza. |

## Ograniczenia
Kontrola strukturalna 86/86, 24 typy. Nie wykonano testów ani pełnej kontroli semantycznej. Warianty nie obejmują jeszcze nowych etapów transferu wymagających osobnego wpisu, jeżeli P3 potwierdzi taką potrzebę. GAP001 pozostaje OPEN.

## Uzupełnienie koperty Home — DEC-525/527/528
Koperta 27C z zachowanym kontekstem, bez eventHash/previousEventHash; receipt i sparse commandKey wg 42 §12.2. Wersja koperty: źródła 27C (eventSchemaVersion) i 32 (eventVersion) mają rozbieżną nazwę; przed finalnym ścisłym schematem wybrać jedną nazwę zgodną z istniejącą specyfikacją, nie akceptować dowolnie obu. Analogicznie operationIntentId/intentId. Nie deklarować kompletności schematu koperty, dopóki rozbieżność i typowanie receipt nie zostaną rozstrzygnięte. 24 typy i 86 wariantów bez zmian.

## Ujednolicenie nazw koperty (doprecyzowanie techniczne)
Zachować nazwy z pełnego kontraktu 27C: eventSchemaVersion=1 i operationIntentId (jawnie UUID|null). Skróty eventVersion/intentId w 32 traktować wyłącznie jako nazwy opisowe koperty; intentId w payloadach pozostaje bez zmian. Koperta dokładnie id,eventSchemaVersion,eventKey,eventType,databaseId,installationId,dataGenerationId,authorityEpoch,businessRevision,technicalRevision,sequenceInCommit,correlationId,occurredAt,sessionId|null,playerId|null,operationIntentId|null,payload,receipt oraz wyłącznie sparse requestScope/requestKey i transitionIndexId/transitionIndexStage wg 44. Nie ma eventHash/previousEventHash. receipt=null i brak wszystkich czterech pól indeksowych dla zdarzeń bez receipt. Nie dopuszczać dwóch aliasów ani nadmiarowych pól. Typowanie receipt nadal do domknięcia w 42; nie uznawać koperty za kompletny schemat.

Kontrola przejść: RESTORE_COMPLETED opisuje atomową wymianę z blokadą do kontroli; DEVICE_RETIRED/ACTIVATED wymagają zgodności obu magazynów. Nie zapisywać FINAL przed zakończeniem protokołu; otwarty problem receipt i historycznego dowodu w [43 §1](43-p1-transition-recovery-closure.md).

## DEC-536 — wyjątek etapowy
Dla przejść ROOT/LOCAL dopuszczalne dwa niezmienne wpisy receipt w istniejących typach audytu. Dyskryminator transitionStage MAIN_COMMITTED/FINAL w kontrakcie akcji musi oznaczać rzeczywisty fakt danego etapu; nie deklarować DEVICE_RETIRED/ACTIVATED jako zakończonych przed zgodnością obu magazynów. Nie modyfikować poprzedniego zdarzenia. Szczegóły indeksów i powiązań w 43 §6; finalna macierz akcji i payloadów nadal do weryfikacji. Nie dodano typów ani nazw akcji.

Aktualizacja DEC-536: [44 §1–2](44-p1-staged-receipts-and-validation.md) określa rozłączną unię receipt, zastępuje wcześniejszy indeks commandKey i doprecyzowuje warunki 14 przypisań etapowych. 86 nazw akcji/24 typy bez zmian; liczba ścisłych wariantów payloadów wzrasta przez stage, nie nowe akcje. Import transferowy i pełne zależności pozostają OPEN.

DEC-537: RESTORE_COMPLETED ścisła unia mode STANDARD/TRANSFER i transitionStage wg [46 §1](46-p1-approved-restore-and-cash-contracts.md). DEC-539: istniejące akcje obserwacji wskazują trwały observationId, nie powielają przepływów w audycie. Bez nowych nazw akcji.

P1-INIT: [50](50-p1-init-bootstrap-contract.md) — bootstrap authority, pierwszy commit, bezpieczne wznowienie i proponowana rezygnacja pre-main oparta na local CAS. Granica wyjątku idempotencji wymaga akceptacji, pozostałe zależności P1-DATA/P1-FINAL otwarte. G1 BLOCKED.

DEC-541 zatwierdzone: rezygnacja bootstrap pre-main przez local CAS, [50 §6](50-p1-init-bootstrap-contract.md). Kontrakty P1-INIT opracowane; zależności w P1-DATA/P1-FINAL. P1-SOLVER rozpoczęty: [51](51-p1-solver-contracts.md). G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

P1-FINAL (2026-12-02): [56](56-p1-final-audit.md) i [macierz przeglądu](traceability/p1-final-review.json). 19/56/86 zinwentaryzowane; FINAL-01–04 pozostają rzeczywistymi blokerami kontraktów. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Obowiązujące doprecyzowania w [58](58-p1-final-approved-contracts.md) — START, ACTIVATE, bootstrap, ruchy i granica pojemności. Pozostałe warunki FINAL-02/03/04, GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

Normatywne warunki wystąpienia akcji i StoredOutcome w istniejącym STANDARD wg [62](62-final-03-atomic-write-and-recovery-contracts.md); nie emitować CASH_MISMATCH_RESOLVED przed rzeczywistą końcową zgodnością bez zatwierdzonej zmiany kontraktu. 86 nazw bez zmian.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.

DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.


---

### Źródło 40-p1-settings-errors-commands

# 40 — P1-A: ustawienia, błędy i koperta poleceń
Status: projekt szczegółowy do akceptacji/przeglądu P3; nie kod. Źródła 21,25,27,34,38,39; DEC-518. Nie zastępuje niezmienionych reguł domenowych.
## Ustawienia
Wspólny rekord wg 21: key, value, valueSchemaVersion=1, revision:R, updatedAt:UTC. Ścisła unia po key. BusinessKey i SettingValue audytu: klucz wyłącznie BUSINESS, previousValue/newValue dokładnie tego samego typu per key; nie null chyba że typ dopuszcza. Inicjalizacja wartości w transakcji inicjalizacji, bez fikcyjnej zmiany. Brak dowolnych obiektów. Klasy i proponowane reprezentacje:
| key | value | class | default / ograniczenie |
|---|---|---|---|
| finance.startingLimitCents | positive safe integer grosze | BUSINESS | 1000; zakres 1..10000000 |
| finance.defaultBuyInCents | positive safe integer grosze | BUSINESS | 1000; zakres 1..10000000 |
| finance.quickRebuyAmounts | ordered unique positive money[] | BUSINESS | 0..12 elementów (propozycja techniczna), każda 1..10000000; domyślnie [500,1000,2000,5000], własna kwota niezależnie od listy (DEC-519) |
| finance.businessTimeZone | IANA zone | BUSINESS | Europe/Warsaw; nie zmienia zapisanej gameDate |
| chips.activeChipSetVersionId | UUIDv4 | BUSINESS | istniejąca wersja chipSets; zmiana wg 20 |
| chips.startProfile | {smallPercent,mediumPercent,largePercent} | BUSINESS | 20/50/30, każdy 0..100 max 4 miejsca, suma dokładnie 100 |
| chips.rebuyProfile | literal MIN_CHIP_COUNT | BUSINESS | stały zatwierdzony cel REBUY wg 24, DEC-524 |
| ui.theme | LIGHT/DARK | TECHNICAL | DARK (DEC-520) |
| ui.language | literal pl-PL | TECHNICAL | DEC-521, polski w pierwszym PROD |
| backup.reminders | literal true | TECHNICAL | przypomnienia obowiązkowe DEC-522; nie wyłączać |
| statistics.rankingMetric | NET/ROI/WIN_RATE/MEAN_NET/GAME_COUNT/BEST_NET/PROFIT_FACTOR | TECHNICAL | NET; definicje 23 |
| statistics.minimumEfficiencyGames | positive safe integer | TECHNICAL | 5; gier kwalifikowanych, limit techniczny do potwierdzenia |
| statistics.movingAverageWindow | positive safe integer | TECHNICAL | 5; limit techniczny do potwierdzenia |
| statistics.includeArchivedPlayers | boolean | TECHNICAL | false |
| statistics.timeZone | IANA zone | TECHNICAL | Europe/Warsaw |

Strefa: walidować znaną strefę IANA, nie dowolny offset; data biznesowa bez ponownego przeliczenia historii. Profil REBUY nie zmienia priorytetów. Limity finansowe 21 obowiązują niezależnie od ustawień. Ustawienia nie mogą omijać obowiązkowych blokad. Zmiany biznesowe tylko w dopuszczonym stanie i z audytem. TECHNICAL według 39, zmiana statystyk unieważnia odpowiedni hash projekcji, nie recoveryRevision. DEC-519–524 zatwierdzone. application.preferences odrzucony jako nieznany klucz (DEC-523). Limit liczby szybkich kwot i okien statystycznych pozostaje techniczny do przeglądu.
## DomainErrorV1
Koperta 27F: errorSchemaVersion=1,code enum poniżej,severity INFO/WARNING/ERROR/CRITICAL,messageKey,correlationId UUID,retryable boolean,recoveryRequired boolean,details ścisły obiekt zależny od code. Wszystkie pola wymagane, ? jawne null. U/H/N/P/M wg 28; brak dowolnych tekstów wejściowych w details. SafeFieldPath wyłącznie ścieżka z nazw pól znanego schematu i indeksów numerycznych, bez wartości, max 256 ASCII; ValidationRule proponowany enum REQUIRED/UNKNOWN_FIELD/TYPE/RANGE/ENUM/FORMAT/DUPLICATE/RELATION/INVARIANT/LIMIT; max 100 issues, nie zwracać surowego wejścia. ContractName zamknięty katalog 24 bram wersji w [61 §6](61-final-02-root-history-and-backup-contracts.md); SafeCheckId wyłącznie DBI-01–30/AV-01–20 zależnie od kodu, bez NC/RTM. AuthorityReason proponowany enum NOT_ACTIVE/TRANSITION_PENDING/LOCAL_MISSING/CONTEXT_MISMATCH/SAFETY_LOCK. messageKey deterministycznie error.<code> (propozycja); nie dowolny komunikat. retryable nigdy nie zezwala na powtórzenie fizycznego skutku; niepewność zawsze recoveryRequired, blokada. Szczegółowy mapping severity/retryable zależny od kontekstu, nie od samego kodu.
| code | details |
|---|---|
| VALIDATION_FAILED | issues:[{path:SafeFieldPath,rule:ValidationRule}] |
| UNKNOWN_CONTRACT_VERSION | contract:ContractName,receivedVersion:N |
| DATA_INVALID | checkId:SafeCheckId |
| REVISION_CONFLICT | revisionKind:BUSINESS/TECHNICAL/RECOVERY/DRAFT/INTENT/SETTING/PLAYER,expected:N,actual:N? |
| GENERATION_MISMATCH | expected:U,actual:U |
| FENCING_TOKEN_MISMATCH | expected:N,actual:N |
| AUTHORITY_DENIED | status:AuthorityStatus,reason:AuthorityReason |
| IDEMPOTENCY_CONFLICT | commandId:U |
| INSUFFICIENT_RESERVE | playerId:U,requestedCents:M,availableCents:M |
| INSUFFICIENT_CHIPS | sessionId:U?,requestedCents:M,allocatedCents:M? |
| CASH_MISMATCH | controlId:U,expectedCents:M,actualCents:M |
| CHIP_COLOR_MISMATCH | inventoryId:U,colorIds:U[] |
| ACTIVE_INTENT_EXISTS | intentId:U |
| RECOVERY_REQUIRED | intentId:U? |
| BACKUP_AUTHENTICATION_FAILED | backupId:U? |
| BACKUP_LIMIT_EXCEEDED | limit:FILE_BYTES/PAYLOAD_BYTES/RECORD_BYTES/RECORD_COUNT/DEPTH,maximum:N |
| BACKUP_CHECKSUM_MISMATCH | backupId:U? |
| TRANSFER_TARGET_MISMATCH | transferId:U? |
| MIGRATION_FAILED | migrationId:U?,fromVersion:P,toVersion:P |
| SOLVER_STALE_RESULT | requestId:U |
| SOLVER_INVALID_RESULT | requestId:U,checkId:SafeCheckId |
| STORAGE_QUOTA_EXCEEDED | stage:PREFLIGHT/PREPARE/COMMIT/BACKUP/RESTORE/MIGRATION |
| TRANSACTION_ABORTED | commandId:U? |
ErrorRef w audycie: dokładnie code,correlationId, bez details. BACKUP_AUTHENTICATION_FAILED tylko uwierzytelnienie PASSWORD, CHECKSUM_MISMATCH osobno; malformed plik VALIDATION_FAILED. Nie zapisywać hasła, stack trace, całego payloadu ani treści pliku.
## CommandEnvelopeV1
Zachować 25: contractVersion=1, commandId:UUID, idempotencyKey:ASCII 1..256 (proponowany limit 25), authority:{databaseId:UUID,installationId:UUID,dataGenerationId:UUID,authorityEpoch:R,fencingToken:R,environment:TEST/PROD}, revisions:{expectedBusinessRevision:R,expectedDraftRevision:R|null,expectedIntentRevision:R|null}, issuedAt:UTC,payload:ścisła unia,commandHash:SHA256. Dla zapisu technicznego warunkowa kontrola odpowiedniej rewizji rekordu i ROOT w transakcji; nie używać starego snapshotu do zastąpienia całego rekordu. commandHash wylicza silnik zgodnie z DEC-527 i 42 z niezmiennej treści polecenia w odrębnej domenie PL5:COMMAND:1; hash OPERATION_PLAN dotyczy wyłącznie trwałego planu. Nie uwzględniać zmiennego fencing/issuedAt w kluczu zgodnego ponowienia. Idempotencja w transakcji: autoryzacja aktualnej generacji, lookup trwałego klucza, zgodny hash zwraca istniejący wynik bez zapisu, konflikt odrzucany, następnie CAS dla nowej operacji. DEC-525: receipt w istniejącym obowiązkowym zdarzeniu audytu. DEC-526: autosave i ustawienia techniczne stosują CAS i lastWrite zgodnie z 42. DEC-531 rozszerza wyjątek wyłącznie na COUNTING_RETURN_TO_PLAY, COMPLETED_RETURN_READY i ALLOCATION_ACCEPT (41, 42 §9); szczegółowe warunki CAS i semantyczna kompletność pozostałych ścieżek nadal do weryfikacji.
## Publiczne polecenia finansowe — granice
- OPENING_BALANCE: rzeczywiste salda graczy, rzeczywista gotówka i inwentaryzacja; zero puli; brak historii księgowanej jako operacja.
- BUY_IN: sessionId,playerId,gotówka,cel,zaakceptowany przydział; rezerwa, wkład i nadwyżka wyliczane przez silnik wg DEC341.
- REBUY: sessionId,playerId,source CASH/RESERVE,żądana kwota,zaakceptowany przydział; rozłączne źródła, actual przez obserwacje.
- CASH_WITHDRAWAL: playerId,żądana kwota; wyłącznie dopuszczony stan; rzeczywisty skutek w obserwacji.
- GAME_SETTLEMENT: sessionId,liczenia per participantId i colorId; wartości liczone niezależnie, wszystkie kolory zgodne.
- GAME_CANCELLATION: sessionId,decyzje REFUND/KEEP per fundingId i zwroty żetonów, pula zero.
- CORRECTION: gameId,baseRevisionId,proposedSnapshot,reason,correctionMode; plan z różnic silnika.
CARRY_IN, RESERVE_TRANSFER, REFUND, REVERSAL nie są samodzielnymi publicznymi poleceniami. UI nie dostarcza ledgerEntries ani arbitralnej kwoty skutku. Plan niezmienny, obserwacje osobne. Nie uznawać tej listy za pełną ścisłą unię payloadów; dokładne pola zagnieżdżone, wszystkie polecenia pozafinansowe i wynik COMMITTED/ALREADY_COMMITTED/REJECTED/RECOVERY_REQUIRED nadal do finalizacji. Zachować 25/27 i reguły 13/14/19.
## Testy i otwarte kwestie
NC23,NC25–32,NC41–49,NC96,HOM01,HOM08,HOM09,HOM12. Nie dodano ID. GAP001 nadal OPEN, nie wykonano testów.

## Kontrola identyfikatorów błędów
DBI: zamknięta lista DBI-01–DBI-30 dokładnie wg 21. NC i AV są identyfikatorami testów, nie automatycznie identyfikatorami kontroli runtime; nie dopuszczać całych zakresów ani RTM bez przypisania do rzeczywistej kontroli. Finalny SafeCheckId i ContractName pozostają otwarte do ścisłej inwentaryzacji walidatorów/kontraktów, bez dowolnych stringów. Nie deklarować kompletności.

## Uzupełnienie CAS i kontroli — DEC-525–534
Koperta 40 wymaga oczekiwanej tożsamości szkicu (expectedDraftId:UUID|null w revisions) wraz z expectedDraftRevision; para obie null tylko gdy polecenie nie dotyczy istniejącego szkicu. Dla poleceń zmieniających szkic i stan sprawdzić sessionId/gameId, draftId, expectedDraftRevision oraz expectedBusinessRevision; dla ALLOCATION_ACCEPT dodatkowo aktualność wejścia solvera i planHash. Dla technicznego SETTING_CHANGE dokładny key i expectedSettingRevision, nie nadpisywać ROOT z pamięci. Dla poleceń intent sprawdzić intentId i expectedIntentRevision. Dla powrotu do READY sprawdzić trwały stan COMPLETED, właściwy gameId i expectedBusinessRevision. REVISION_CONFLICT wymaga doprecyzowania wariantów braku rekordu i rodzaju SETTING/PLAYER oraz rozróżnienia błędu stanu od rewizji; obecny enum nie opisuje tych przypadków bez fikcyjnej wartości. Nie zmieniać liczby kodów błędów bez potrzeby, nie wymyślać actual dla nieistniejącego rekordu.
SafeCheckId: DBI-01..DBI-30 wg 21 i AV-01..AV-20 wg sekcji niezależnej walidacji 24 (AV to rzeczywiste kontrole, nie tylko testy). Dokładnie prefiksy z łącznikiem i dwie cyfry. DATA_INVALID używa DBI dla niezmienników bazy, SOLVER_INVALID_RESULT AV dla niezależnych kontroli solvera. Nie akceptować dowolnych NC/RTM jako kontroli runtime. Pozostałe kontrole, których nie da się opisać istniejącymi DBI/AV, wymagają jawnego katalogu; ContractName również niekompletny z uwagi na otwarte struktury. Nie deklarować pełnego domknięcia GAP-001.

## Doprecyzowanie błędów CAS
Proponowany ścisły payload istniejącego REVISION_CONFLICT: revisionKind BUSINESS/TECHNICAL/RECOVERY/DRAFT/INTENT/SETTING/PLAYER; expected:R; actual:R|null (null wyłącznie gdy wymagany rekord nie istnieje); nie zwracać fikcyjnej rewizji 0. Zmieniony stan bez konfliktu rewizji jest VALIDATION_FAILED z bezpieczną ścieżką i regułą INVARIANT, jeśli nie istnieje bardziej szczegółowy kod. Zmiana generacji pozostaje GENERATION_MISMATCH. Nie dodano kodów błędów; przed domknięciem zweryfikować pełną unię i wszystkie ścieżki.

DEC-536: MAIN_COMMITTED to etap wewnętrzny, nie piąta publiczna faza wyniku. Nie zwracać FINAL przed krokiem 5. Wznowienie pod aktualnym kontekstem i binding, bez autoryzacji starego polecenia do zapisu w nowej generacji. Dokładne mapowanie odpowiedzi nieterminalnej w CommandResultV1 pozostaje otwarte; nie utożsamiać jej z nieznanym skutkiem fizycznym.

Proponowana techniczna reprezentacja odpowiedzi nieukończonego przejścia DEC-536: [44 §3](44-p1-staged-receipts-and-validation.md), PREPARED z jawnie wskazanym stage, bez piątej publicznej fazy. Wymaga kontroli zgodności z DEC-528. Import transferu w istniejących poleceniach wymaga doprecyzowania, nie dodawać polecenia.

Projekt wyniku nieterminalnego i bootstrap authority w [45 §2–3](45-p1-contract-completion-review.md); nie wprowadzać fikcyjnych rewizji przed ROOT.

DEC-537/538 zatwierdzone: RESTORE STANDARD/TRANSFER oraz PREPARED dla niezakończonego przejścia; ścisłe warianty i warunki w [46 §1–2](46-p1-approved-restore-and-cash-contracts.md). Bez nowych faz i poleceń.

P1-INIT: [50](50-p1-init-bootstrap-contract.md) — bootstrap authority, pierwszy commit, bezpieczne wznowienie i proponowana rezygnacja pre-main oparta na local CAS. Granica wyjątku idempotencji wymaga akceptacji, pozostałe zależności P1-DATA/P1-FINAL otwarte. G1 BLOCKED.

DEC-541 zatwierdzone: rezygnacja bootstrap pre-main przez local CAS, [50 §6](50-p1-init-bootstrap-contract.md). Kontrakty P1-INIT opracowane; zależności w P1-DATA/P1-FINAL. P1-SOLVER rozpoczęty: [51](51-p1-solver-contracts.md). G1 BLOCKED.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

P1-FINAL: ContractName HomeBackupV1 wg 30, nie BackupEnvelopeV1. Pełna lista zależy od konsolidacji typów; [56](56-p1-final-audit.md).

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

CommandResultV1 i utrwalony StoredOutcome wg [62 §2](62-final-03-atomic-write-and-recovery-contracts.md), bez nowych publicznych statusów/kodów. RECOVERY_REQUIRED po trwałym zapisie różni się od braku commita. Procesy techniczne wg 63.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.


---

### Źródło 48-p1-fin-final-contracts

# 48 — P1-FIN: DEC-540 i końcowy przegląd finansowy
2026-12-02; baza b9f4c68a6ea507bdb9232665a2d249a8c8dd5f5d. Wyłącznie specyfikacja. DEC-540 wariant C zatwierdzony przez właściciela. Kontrakty poniżej doprecyzowują 47; nie zmieniają reguł biznesowych. G1 BLOCKED.

## 1. Finansowanie w aktualnej rewizji — DEC-540
Wariant C: niezmienione zdarzenia finansowania zachowują fundingId; zmienione otrzymują nowe ID i referencje do zastępowanego finansowania. Aktualna migawka obejmuje wyłącznie skuteczne finansowanie, bez podwójnego zliczania; wcześniejsze rewizje pozostają niezmienne. Odtworzenie pominiętego finansowania wyłącznie na podstawie udokumentowanych rzeczywistych faktów. Korekta ewidencyjna nie tworzy fikcyjnego zamiaru fizycznego ani czasu przekazania gotówki; korekta fizyczna wymaga istniejącego OperationIntent. Zachować reguły korekt, księgi, CAS i audytu. Bez nowych tabel, poleceń, typów audytu i funkcjonalności.
Ścisły projekt struktury FundingEvent: wszystkie pola bazowe 25/45 zachowane poza ujednoliceniem pochodzenia i nullable czasu faktycznego potwierdzenia. fundingId:U, playerId:U, type:OPENING|REBUY, cashReceivedCents:M,cashReturnedCents:M,reserveUsedCents:M,allocatedCents:M,cashAddedToReserveCents:M,issuedChips:ChipCount[],transactionIds:U[],movementIds:U[],confirmedAt:UTC?,operationIntentId:U?,provenance:FundingProvenance. U UUIDv4; M nieujemne bezpieczne grosze; P dodatnie; ? jawne null. Wszystkie pola wymagane, dodatkowe odrzucić.
FundingProvenance:
- RECONSTRUCTED {kind:RECONSTRUCTED,controlId:U,batchId:U}; wyłącznie DEC-553, operationIntentId=null, confirmedAt rzeczywisty czas lub null; źródło w niezmiennym batchu 64, kopia w migawce nie jest drugim źródłem.
- ORIGINAL {kind:ORIGINAL}; operationIntentId wymagany, confirmedAt rzeczywiste potwierdzenie.
- CORRECTED {kind:CORRECTED,correctionBatchId:U,previousRevisionId:U,previousFundingId:U?,physicalIntentId:U?}; correctionBatchId wskazuje zatwierdzoną partię i audyt CORRECTION_COMMITTED; previousRevisionId wskazuje bezpośrednio poprzednią rewizję tej samej gry; previousFundingId wskazuje zdarzenie w poprzedniej migawce albo null dla udokumentowanego pominiętego finansowania. operationIntentId wskazuje faktyczny pierwotny intent jeśli istnieje i jest związany z finansowaniem, inaczej null; physicalIntentId wskazuje faktyczny zamiar korekty fizycznej, nie zastępuje pierwotnego intent. confirmedAt zachować, jeśli rzeczywiście znane; nieznane null, czas zatwierdzenia korekty z gameRevisions.createdAt/audytu, nie udawać daty gotówki. Null czasu nie oznacza nieznanej kwoty, o ile kwota i źródło rzeczywiście udokumentowane. Nie nadawać fikcyjnego czasu.
Wariant C: tożsamość porównywać po skutecznych danych finansowania, nie po kolejności tablicy. Niezmienione zdarzenie zachować w całości, w tym provenance i referencje; zmienione tworzy nowy fundingId i lineage. Weryfikować unikalność fundingId w aktualnej migawce, brak cykli, zgodność gracza i gry, brak jednoczesnego ujęcia poprzednika i następcy. Nie dodawać nowego dokupienia wyłącznie dlatego, że powstała korekta. Usunięty błędny wpis zostaje w poprzedniej rewizji. Odtworzenie pominiętej operacji wymaga dowodu i istniejącego wzorca finansowego, nie samodzielnej wpłaty.
Granica decyzji: DEC-540 nie rozstrzyga podziału jednego rzeczywistego dokupienia na kilka ani scalenia kilku w jedno. Nie implementować automatycznego split/merge ani zmieniać liczby rzeczywistych dokupień na podstawie podziału księgi. Jeżeli udokumentowana korekta wymaga takiej rekonstrukcji, brak jednoznacznego kontraktu blokuje dany przypadek; nie tworzyć nowej funkcji. Zmiana źródła finansowania wymaga udowodnienia faktycznego źródła, zgodności rezerw i reguł korekty; nie automatyzować.
Dla REBUY z nadwyżką zwróconą wg 19 B: skuteczne finansowanie aktualnej migawki nie jest dziennikiem przepływów brutto. cashReceivedCents w migawce nie może samodzielnie dowodzić faktycznie przyjętej gotówki; dowodem są niezmienne ledger i PhysicalObservation. Semantykę doprecyzowano w 49 §1: cashReturnedCents, D+R=A+E+F; zachować księgę brutto.

## 2. Przypisanie gotówki w transakcjach grupowych
Techniczne doprecyzowanie 47: CashAssignment LEDGER wskazuje cashEntryId (istniejące entryId), fact, amountCents; właściciel i fundingId odczytywane z faktu 46 i sprawdzane z planem oraz właściwym zdarzeniem finansowania. Dodatkowo w istniejącym ResolutionEvidence przechować CashSourceAllocation[] z elementami {fact:CashFactRef,cashEntryId:U,amountCents:P,playerId:U?,fundingId:U?,counterparts:[{entryId:U,amountCents:P}]}.
To dowód rozdziału, nie dodatkowe księgowanie. Każdy element odpowiada dokładnie jednemu istniejącemu CashAssignment LEDGER (unikalny klucz fact+cashEntryId; sumować identyczne pary przed zapisem). playerId/fundingId muszą odpowiadać faktowi i udokumentowanemu źródłu. counterparts wskazują pozycje przeciwstawnego znaku z tej samej transakcji; ich suma równa amountCents, żadna pozycja nie może zostać wykorzystana ponad wartość bezwzględną. Nie przypisywać tej samej pozycji CASH jako przeciwstawnej. Dla PLAYER_RESERVE ownerId zgodny z właścicielem faktu; dla GAME_POOL ownerId zgodny z sessionId i planem finansowania danego gracza, nie samą wspólną pulą. Dla transakcji mieszanej (carry+cash, zwrot z puli i nadwyżki) rozdział na część gotówkową i bezgotówkową generuje silnik z tego samego wzorca, nie z dowolnej proporcji. Pozostałe wartości pozycji muszą dokładnie odpowiadać zatwierdzonej części bezgotówkowej. Nie wymuszać pełnego rozdziału całej pozycji przeciwstawnej przez cash, gdy legalnie obejmuje też carry.
Przykład: Wn CASH 3000 i REZERWA A 700, Ma PULA 2500 i REZERWA B 1200 — sama równowaga nie dowodzi właściciela. Przy udokumentowanej wpłacie A 1800, carry A 700, wpłacie B 1200 do rezerwy tylko w ramach legalnego finansowania (nie samodzielna wpłata), dowód przypisuje A do puli 1800 oraz B do rezerwy 1200, a 700 pozostaje częścią carry. Jeżeli brak legalnego zdarzenia B, odrzucić całą partię. Przykład wyłącznie ilustruje rachunek alokacji, nie upoważnia do grupowego przyjęcia wpłaty.
Preferować istniejące oddzielne transakcje per finansowanie tam, gdzie 13 już ich wymaga. Grupowe anulowanie i korekta pozostają jedną atomową partią, niekoniecznie jedną transakcją księgową. Nie wprowadzać nowych typów transakcji. Pełny rozdział przeciwstawnych pozycji w przypadkach kompensacji mieszanej wymaga dowodu planu i sprawdzenia per typ, nie heurystyki.

## 3. Semantyka fizyczna księgi
Istniejące cztery znaczenia cashEffectType z 13: brak przepływu, rzeczywista wpłata, rzeczywisty zwrot/wypłata, korekta ewidencyjna. Nie zmieniać istniejących nazw enum bez źródła normatywnego. Rzeczywista wpłata: dodatnia pozycja CASH i pełne przypisanie do faktów CASH_IN; rzeczywisty zwrot/wypłata analogicznie ujemna i CASH_OUT. Brak przepływu: brak rzeczywistego CashAssignment; ewidencyjna korekta może zmieniać saldo CASH, ale nie dokumentuje nowego fizycznego przekazania. Otwarcie jest zapisaniem stanu zastanego, nie fikcyjną wpłatą; rozliczenie gry i carry nie są przepływem gotówki. Jeśli jedna partia zawiera oba kierunki fizyczne i korekty ewidencyjne, oddzielić istniejące transakcje według rzeczywistego znaczenia, zachowując atomowość partii. Nie zmieniać istniejących wzorców 13/15/19 ani tworzyć nowych typów. Brak jednoznacznego zamkniętego katalogu literalnych wartości cashEffectType w 21/25 pozostaje technicznym zadaniem P1-DATA. 
NON_LEDGER pozostaje ograniczone do zatwierdzonych przypadków 19, z rzeczywistym controlId i reason. Nie używać do zamaskowania braku źródła. Kompensacje 47: wyłącznie udokumentowane odwrócenie i brak obowiązku ujęcia brutto. Wzorzec 19 B wymaga ujęcia obu przepływów. Wszystkie fakty rozliczone dokładnie raz; wszystkie wymagane pozycje CASH pokryte.

## 4. Korekta — kolejność walidacji i atomowość
Przed PREPARED lub ewidencyjnym commit sprawdzić ostatnią dopuszczalną grę, currentRevisionId i hash, niezmienionych uczestników/nominały, brak zależnych późniejszych operacji, wszystkie salda, gotówkę/żetony i limit pojemności. Plan wyprowadza silnik z różnic, nie z dowolnych pozycji UI. METADATA_ONLY zachowuje funding w całości. RECORD_CORRECTION odwraca tylko błędne zapisy i generuje poprawne zgodnie z 13/15, bez nowych fizycznych faktów. PHYSICAL_CORRECTION dodatkowo istniejący intent i dowody faktycznych skutków. W razie fizycznego efektu nie anulować przez reset szkicu. 
Atomowy commit: odwrócenie rozliczenia gdy wymagane, odwrócenia błędnych wkładów/ruchów, poprawne finansowanie, ponowne rozliczenie, nowa migawka z DEC-540, aktualizacja currentRevisionId, dowody/terminalny intent jeśli dotyczy, CAS/ROOT, obowiązkowy CORRECTION_COMMITTED oraz właściwe zdarzenia towarzyszące i receipt wg 41/42. Nigdy nie odwrócić drugi raz tej samej transakcji/ruchu. Walidacja przed commit obejmuje końcowe nieujemne salda naturalne, sumę Wn=Ma, CASH=sum rezerw+pule, pełną zgodność kolorów DEC-111/534 i aktualne finansowanie. Stany pośrednie niewidoczne. Identyczny retry nie tworzy nowej rewizji ani odwróceń.
Provenance/ResolutionEvidence nie są niezależnymi poleceniami ani dowodami samymi w sobie: referencje do istniejących rekordów, V0–V6, pełna walidacja źródeł i zgodności partii. Korekta ewidencyjna wymaga rzeczywistego uzasadnienia i weryfikacji, ale nie fikcyjnego intent. Dokładna struktura evidenceReferences i dowodu pominiętego finansowania nadal zależy od P1-DATA.

## 5. Kontrola dokumentacyjna
Przykłady: 10+30+20 -> 10+20+20, jeden zastąpiony fundingId, dwa dokupienia, suma 5000 gr. Ponowna korekta zachowuje łańcuch poprzedników, nie zlicza historii. Wpłata 2000, pula 1500, zwrot 500: dwie transakcje bilansują, CASH netto +1500. Zwroty A5000/B3000/C2000 i fakty A5000/B2000/C3000: suma zgodna, ale PARTIAL i blokada, nie kompensować właścicieli. Pełne fizyczne odwrócenie niezaksięgowanego zamiaru: zachować brutto i zero netto. Ewidencyjne odwrócenie zmienia księgę bez nowego przepływu. Uzupełnienie niedoboru bez zmiany sald. Nie są to wykonane testy aplikacji.
Pojemność: uwzględnić CashSourceAllocation, counterparts, provenance, pełne migawki historyczne i nowe oraz wszystkie odwrócenia; granice z rzeczywistego planu i przyszłych obowiązkowych ścieżek. Brak pełnego kontraktu zwrotu nadwyżki i dowodu korekty uniemożliwia ostateczny dowód GAP-011.

## 6. Status
DEC-540 APPROVED. P1-FIN: decyzja pochodzenia finansowania rozwiązana, projekt grupowego rozdziału gotówki i sekwencji korekty uszczegółowiony. Nie deklarować CLOSED: nadal otwarte semantyka pól finansowania przy zwrotach brutto, dowody rekonstrukcji i split/merge (brak reguły, nie rozszerzać funkcji), literalny enum cashEffectType i pełna kontrola alokacji per typ. Można prowadzić P1-INIT/SOLVER/DATA równolegle dokumentacyjnie, ale P1-FINAL musi sprawdzić te warunki. GAP-001/002/011 OPEN. 540 decyzji; 19 tabel, 56 poleceń, 24 typy/86 nazw akcji, 596 aktywnych ID i 28 wariantów zachowane; bez implementacji i wykonanych testów. G1 BLOCKED.

## 7. Kontrola zwrotu nadwyżki
Aktualny kontrakt [49](49-p1-fin-funding-surplus-contract.md) zastępuje wcześniejszą niejednoznaczność i równanie bez zwrotu. Pozostałe zależności P1-DATA/P1-FINAL nadal OPEN.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


---

### Źródło 49-p1-fin-funding-surplus-contract

# 49 — P1-FIN: kontrakt zwrotu nadwyżki i kontrola końcowa
2026-12-02; baza bbb8a6faa6e07430794bb67ac946f9894e7fe797. Wyłącznie specyfikacja. DEC-054/102/188/344/346/351/539/540 oraz 13/15/19 obowiązują. Doprecyzowanie techniczne istniejącego FundingEvent, nie nowa funkcja ani decyzja biznesowa.

## 1. Normatywna semantyka
W aktualnej migawce skutecznego finansowania (DEC-351/540) rozróżnić:
- cashReceivedCents (D): udokumentowana kwota brutto przyjęta od gracza, przypisana do tego finansowania po uwzględnieniu korekt błędów ewidencyjnych, nie suma wszystkich zapisów Wn CASH.
- cashReturnedCents (F): nowa techniczna składowa istniejącego FundingEvent; udokumentowana kwota brutto zwrócona z tego finansowania w ramach jego uzgodnienia, w tym nadwyżka oraz rzeczywisty zwrot przy dopuszczonej korekcie tego finansowania. Nie obejmuje późniejszych niezależnych wypłat z rezerwy ani rozliczeń innych finansowań.
- reserveUsedCents (R): skuteczna kwota wykorzystana z istniejącej rezerwy.
- allocatedCents (A): skuteczna wartość faktycznego wkładu do puli.
- cashAddedToReserveCents (E): skuteczna kwota z tego finansowania pozostawiona w rezerwie po uzgodnieniu, nie przejściowa kwota przed zwrotem.
Wszystkie pięć pól wymagane, nieujemne bezpieczne całkowite grosze; A>0 dla skutecznego FundingEvent. Pozostałe pola, provenance i reguły tożsamości 48 §1 pozostają. Brak skutecznego finansowania po pełnym odwróceniu nie tworzy zdarzenia w aktualnej migawce; fakty brutto pozostają w intent/audycie/księdze zgodnie z istniejącymi regułami. Historyczna nieznana informacja nie jest zerem: historyczne fundingEvents=null wg 25, jeśli brak szczegółów; nie fabrykować zdarzeń.
Niezmiennik D+R=A+E+F, F<=D, przy bezpiecznej arytmetyce BigInt pośrednio. D-F = A+E-R; skuteczny przyrost rezerwy związany z finansowaniem E-R. Wartość wydanych skutecznie żetonów A, według historycznej wersji; wymiany i zwroty przy rozliczeniu nie są dodatkowym finansowaniem. Te równania są konieczne, niewystarczające: zachować ograniczenie wpisowego, pierwszeństwo rezerwy, źródło CASH/RESERVE dokupienia, saldo i reguły 13/19. Dla fizycznego zwrotu z wkładu przy korekcie A jest skorygowanym skutecznym wkładem, a F obejmuje rzeczywisty zwrot przypisany do tego finansowania; nie wolno automatycznie uznać każdej różnicy migawek za zwrot. Ewidencyjna korekta D nie tworzy F ani przepływu.
W przypadku zwrotu nadwyżki wg 19 B księga nadal ujmuje D brutto, pierwotną nadwyżkę i odrębny rzeczywisty zwrot; E w migawce to pozostawiona nadwyżka. Nie przepisywać dawnych ledgerEntries ani kompensować ich do pojedynczego zapisu netto. transactionIds obejmują skuteczne powiązane zapisy przyjęcia, wykorzystania rezerwy i zwrotu przypisanego do tego finansowania, również jeśli w tej samej atomowej partii; historyczne odwrócenia pozostają w księdze i provenance korekty. Nie zliczać tych referencji jako liczby dokupień.
RefundChoice przy późniejszym anulowaniu/usunięciu uczestnika: zwrot tylko jeszcze nierozliczonej części gotówki właściwego źródła, bazowo D-F, po weryfikacji wcześniejszych skutecznych zwrotów i zależności; nie zwracać ponownie F. Zwrot rezerwy wg 13/15. Nie traktować D-F jako samodzielnego uprawnienia do wypłaty ani dowodu dostępności rezerwy. KEEP nie powoduje fizycznego przepływu. Nie zmieniać pierwotnej migawki po późniejszym anulowaniu; historia finansowania i zwrotów pozostaje w zatwierdzonych rekordach.
Statystyki: wkład A, nie D ani D-F; jedno skuteczne fundingId typu REBUY = jedno rzeczywiste dokupienie, nie liczba transakcji. openingCashReceivedCents jest sumą D dla skutecznych OPENING, nie wpływem netto; raport fizycznej gotówki pochodzi z księgi i dowodów, a nie tego pola.

## 2. Kontrola arytmetyczna
Przykłady PLN; w danych grosze. Ostatni przykład czysto arytmetyczny, dopuszczalny tylko gdy faktyczny przebieg i istniejące reguły recovery pozwalają na taki zwrot.
| Wzorzec | D | R | A | E | F | D-F | E-R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| carry only | 0 | 10 | 10 | 0 | 0 | 0 | -10 |
| cash rebuy | 20 | 0 | 20 | 0 | 0 | 20 | 0 |
| surplus kept | 20 | 0 | 15 | 5 | 0 | 20 | 5 |
| surplus returned | 20 | 0 | 15 | 0 | 5 | 15 | 0 |
| mixed opening | 25 | 10 | 20 | 15 | 0 | 25 | 5 |
| mixed opening returned surplus | 25 | 10 | 20 | 0 | 15 | 10 | -10 |
| partial surplus return | 20 | 0 | 15 | 3 | 2 | 18 | 3 |
Sprawdzono programowo 7/7 równań D+R=A+E+F oraz D-F=A+E-R, nie testy aplikacji.
Wzorzec 19 B: D=2000,A=1500,F=500,E=0,R=0. Wn CASH2000/Ma PULA1500,REZERWA500; Wn REZERWA500/Ma CASH500. Netto CASH+1500,PULA+1500,REZERWA0. Przy późniejszym dopuszczonym anulowaniu nie zwracać 2000, gdy 500 już zwrócono; ponownie sprawdzić właściwy stan i źródło.
Korekta błędnie zapisanej wpłaty 3000 na rzeczywistą 2000: D=2000,F=0 (jeśli nie było fizycznego zwrotu), nie D=3000,F=1000. Rzeczywista wpłata 3000 i późniejszy zwrot 1000 z tego wkładu przy dopuszczonej korekcie: D=3000,F=1000,A=2000 przy R=E=0. Obie sytuacje mogą dać ten sam skutek netto, lecz odmienne fakty fizyczne i księgowe; DEC-540 nowe ID dla zmienionego zdarzenia.
Przypadki negatywne: F>D, brak dowodu F, przypisanie zwrotu innego gracza, ponowne użycie faktu, D+R!=A+E+F, niezgodność wartości wydania z A, nieznane źródło -> brak zatwierdzenia. Null tylko zgodnie z kontraktem historycznym, nie automatyczne zero. Niezależnie DEC-111/534 i wszystkie reguły domenowe.

## 3. Dowody i kontrola P1-FIN
CashAssignment LEDGER: ujednolicić nazwę pola do entryId (ID pozycji CASH), CashSourceAllocation.cashEntryId wskazuje to samo ID; nie przyjmować dwóch aliasów. Rozdział owner/funding i counterparts wg 48, sprawdzić dokładne wykorzystanie faktów i pozycji per plan. Wzorzec 19 B zachowuje oba przypisania fizyczne; korekta ewidencyjna nie wymaga fikcyjnego faktu. Przy anulowaniu wieloosobowym weryfikować indywidualnie, nie tylko łączną kwotę. Zachować NON_LEDGER tylko w zatwierdzonych przypadkach 19. Nie rozszerzać CASH_DEPOSIT ani automatycznego split/merge finansowania.
| Warunek | Wynik |
|---|---|
| Zwrot nadwyżki i semantyka FundingEvent | doprecyzowane, 7/7 przykładów arytmetycznych |
| Tożsamość po korekcie | DEC-540 zatwierdzone |
| Zachowanie brutto i skutecznego wkładu | doprecyzowane, bez zmiany księgi |
| Grupowe przypisania | kontrakt 48 + ujednolicenie entryId; pełna kontrola per typ w P1-FINAL |
| Dowody rekonstrukcji i enum cashEffectType | P1-DATA, nadal OPEN |
| Split/merge rzeczywistych zdarzeń | brak rozstrzygnięcia; nie rozszerzać zakresu; przypadki niejednoznaczne blokują |
| Granice pojemności | P1-FINAL, nadal OPEN |
P1-FIN: zakończono pracę nad semantyką zwrotu nadwyżki; gotowy do przekazania zależności P1-DATA/P1-FINAL, nie formalne CLOSED. Nie obiecywać kompletności przypadków korekty bez dowodu rekonstrukcji i weryfikacji grupowych zapisów. GAP-001/002/011 OPEN, G1 BLOCKED. W preflight doliczyć cashReturnedCents w każdej skutecznej migawce i zachowanych rewizjach oraz fakty i referencje zwrotów. Bez zmian limitów, decyzji, tabel, poleceń, akcji audytu, testów i funkcjonalności. Nie wykonano testów aplikacji ani formalnego dowodu współbieżności.

DEC-546–550 APPROVED. Obowiązujące doprecyzowania w [58](58-p1-final-approved-contracts.md) — START, ACTIVATE, bootstrap, ruchy i granica pojemności. Pozostałe warunki FINAL-02/03/04, GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


---

### Źródło 53-p1-data-contracts

# 53 — P1-DATA: kontrakty zależne i kontrola spójności
2026-12-02; baza 46dc9c3e40db61bf50518315b94250ddfd087ae4. Wyłącznie specyfikacja. Zachować DEC-187–214,253–259,406–435 w zakresie Home,500,502,518,525–541. Zod strict, bez coercion; U UUIDv4, N nieujemny safe integer, P dodatni, M nieujemne grosze safe integer, S signed safe integer, H SHA256 lowercase, UTC ISO, Date rzeczywista YYYY-MM-DD, T uzasadnienie 1..2000 znaków; ? jawne null. Wszystkie pola wymagane, dodatkowe odrzucać. Nie zmieniać funkcjonalności ani katalogów. G1 BLOCKED.

## 1. Statystyki — reprezentacja i kwalifikacja
StatisticsProjectionContextV1={databaseId:U,dataGenerationId:U,businessRevision:N,statisticsDefinitionVersion:P,settingsHash:H,filtersHash:H}. Domeny PL5:STATISTICS_SETTINGS:1 i PL5:STATISTICS_FILTERS:1 + LF + JCS. Settings projekcja dokładnie pięciu kluczy statistics.* z 40, bez motywu i backupu. Filtr po rozwiązaniu okresu względnego do konkretnych dat, bez timestampu wygenerowania. Przed publikacją i eksportem ponownie porównać cały kontekst; nie publikować starej generacji. Odczyt spójny, obliczenia bez zapisów. 
MetricValueV1 ścisła unia po kind:
MONEY {cents:SignedIntegerString}; INTEGER {value:N}; RATIONAL {value:ExactRationalV1}; DECIMAL {value:CanonicalDecimalString,precision:N}; SQUARE_ROOT {radicand:ExactRationalV1}; UNAVAILABLE {reason:MetricUnavailableReason}. Liczby tekstowe kanoniczne, bez plusa, -0, zer wiodących, wykładnika; ułamki skrócone, mianownik dodatni, zero 0/1; radicand>=0. MONEY tylko całkowite grosze; średnia/mediana ułamkowa w groszach RATIONAL, nie zaokrąglać do MONEY. DECIMAL wyłącznie prezentacja, nie źródło rankingu; precision opisuje miejsca po przecinku w wartości prezentacyjnej. HALF_AWAY_FROM_ZERO tylko na wyjściu, dwa miejsca kwot/procentów. Ułamki ROI i WinRate w jednostkach procentowych (100*iloraz); PF bez jednostki; KPI-26 radicand w groszach^2. Nie przekształcać dużych agregatów do Number; liczniki safe integer, kontrolowany błąd zakresu zamiast zawinięcia.
MetricUnavailableReason=NO_ELIGIBLE_GAMES|UNKNOWN_REQUIRED_DATA|ZERO_DENOMINATOR|NO_LOSSES_WITH_PROFIT; ostatni wyłącznie PF. MetricWarning=INCOMPLETE_DATA|SMALL_SAMPLE. MetricResultV1={metricId:KPI-01..KPI-28|GKPI-01..GKPI-15,value:MetricValueV1,eligibleGameCount:N,excludedGameCount:N,totalGameCount:N,warnings:MetricWarning[]}. eligible+excluded=total; total to zakres gier danego gracza albo pełnej grupy po filtrach, przed kwalifikacją per metryka. Warnings unikalne, INCOMPLETE_DATA przy wykluczeniu z powodu danych, SMALL_SAMPLE przy odchyleniu n=1. Nieznane nie jest zerem. Dla gier historycznych klasy wyliczane z flag i weryfikacji, nie zapisane jako dodatkowy stan.
| KPI | Dane wymagane w każdej kwalifikującej się grze | wynik |
|---|---|---|
| 01–04 | zweryfikowany P | INTEGER |
| 05 | B | MONEY |
| 06 | R | MONEY |
| 07 | I | MONEY |
| 08 | F | MONEY |
| 09 | P | MONEY |
| 10 | P oraz I>0, ten sam zbiór | RATIONAL % |
| 11 | P | RATIONAL grosze |
| 12 | P | RATIONAL % |
| 13–14 | P | MONEY |
| 15 | I | RATIONAL grosze |
| 16 | liczba skutecznych REBUY | INTEGER |
| 17 | R i znana liczba REBUY, suma liczby>0 | RATIONAL grosze |
| 18 | P | RATIONAL grosze |
| 19–20 | P | INTEGER |
| 21 | P | wymaga rozstrzygnięcia reprezentacji kierunku serii, niżej |
| 22–23 | P | MONEY |
| 24 | P | RATIONAL lub UNAVAILABLE |
| 25 | P w kolejności | MONEY |
| 26 | P | SQUARE_ROOT |
| 27 | P w kolejności, okno od pierwszej gry | RATIONAL grosze |
| 28 | znany rebuyCount | RATIONAL % |
Zweryfikowany wynik to warunek dopuszczenia historii do statystyk finansowych; niezweryfikowane wyłącznie informacyjnie. Wymagane B/R/I/F muszą być faktycznie znane wg flag i dowodów. P=F-I tylko gdy wszystkie znane; wynik historyczny potwierdzony może być znany niezależnie od wkładu. Operacyjne niespójne dane = DATA_INVALID, nie pominięcie. Brak gier: liczniki 0, średnie/ekstrema/ROI UNAVAILABLE, sumy pustego kwalifikującego się zbioru 0 tylko gdy brak rzeczywistych gier; gdy są gry, lecz wszystkie wymagane dane nieznane, UNAVAILABLE. Neutralna gra przerywa dodatnią/ujemną serię; nieznany wynik nie jest neutralny, nie łączyć przez nieznany odcinek bez zatwierdzonej reguły. KPI-21 obecna unia INTEGER nie reprezentuje kierunku serii przy nieujemnym N; proponowany signed integer dla tego KPI (ujemny=straty, dodatni=zyski, zero=neutralna), wymaga sprawdzenia istniejącego UI/definicji; nie dodawać siódmego wariantu.
GKPI-01/02/03: zweryfikowane kwalifikujące się gry i pełny skład (INTEGER/INTEGER/RATIONAL); 04/05/06 pełne B/R/I per gra (MONEY); 07/08 pełna pula I (RATIONAL/MONEY); 09/10 znane P uczestników, bez cichej selekcji niepełnej gry (MONEY); 11/12 pełne liczby dokupień (INTEGER/RATIONAL); 13 gry miesięcznie jest szeregiem, nie pojedynczą liczbą — osobny okresowy MetricResult per miesiąc; 14/15 licznik historycznych VERIFIED/UNVERIFIED (INTEGER, informacyjny). Nie zmieniać pełnego składu grupy przez filtr rankingu. PENDING historyczne poza rankingiem, kwalifikacja do GKPI-15 wymaga doprecyzowania, nie utożsamiać automatycznie z UNVERIFIED.
RankingEntryV1={playerId:U,playerName:T,rank:P?,metricId:KPI,metricValue:MetricValueV1,eligibleGameCount:N,eligible:boolean,exclusionReason:RankingExclusionReason?}. RankingExclusionReason=ARCHIVED|INSUFFICIENT_GAMES|METRIC_UNAVAILABLE; rank i reason rozłączne wg eligible. Rank competition 1,1,3; porównanie dokładne, nazwa normalizowana i UUID tylko prezentacja remisów. Mapowanie NET=09,ROI=10,WIN_RATE=12,MEAN_NET=11,GAME_COUNT=01,BEST_NET=13,PROFIT_FACTOR=24. Progi 1 dla NET/GAME_COUNT/BEST_NET, ustawienie minimumEfficiencyGames dla pozostałych. Brak strat z zyskiem nie jest Infinity ani najwyższym miejscem.
StatisticsFiltersV1={fromDate:Date?,toDate:Date?,playerIds:U[],playerStatus:ALL|ACTIVE|ARCHIVED,origin:ALL|OPERATIONAL|HISTORICAL,verification:ALL|VERIFIED|UNVERIFIED|PENDING,result:ALL|PROFIT|LOSS|NEUTRAL,rebuy:ALL|YES|NO,minimumInvestmentCents:M?,maximumInvestmentCents:M?,minimumParticipants:P?,maximumParticipants:P?,corrections:ALL|YES|NO,minimumGames:P?}. Null brak ograniczenia, [] wszyscy, zakresy domknięte, min<=max, participants 2..12. Ranking dopuszcza wyłącznie daty, graczy/status, origin, minimumGames; reszta neutralna. Nie filtrować nieznanych jako zero/NO. Zakresy 30/90/365 obejmują dzień bieżący i odpowiednio 29/89/364 poprzednie dni w wybranej strefie; nie zmieniać zapisanej gameDate.
TimeSeriesPoint={periodStart:Date,periodEnd:Date,value:MetricValueV1,eligibleGameCount:N}; dla agregacji GAME dodatkowa gameId w gałęzi FULL, w PSEUDONYMIZED lokalny numer w raporcie; seria max1000 punktów prezentacyjnych, bez redukcji raportu. Kolejność gameDate/gameNumber/UUID. Nie dodawać metryk, CH-01..12 i REP-01..10 zachowane. Redukcja prezentacyjna i dokładny schemat każdej osi/raportu nadal wymagają kontroli z istniejącymi 23/27F.

## 2. Eksport — kontrakt i granice
StatisticsExportV1 wg 27F: format=POKER_LICZNIK_STATISTICS,exportFormatVersion=1,statisticsDefinitionVersion:P,reportType:REP-01..10,privacyMode:FULL|PSEUDONYMIZED,currency=PLN,generatedAt:UTC,businessRevision:N?,dataGenerationId:U?,filters,players,metrics,warnings. FULL wymaga rzeczywistych revisions/generation i filtrów 1; PSEUDONYMIZED oba null, filtry bez trwałych UUID (playerIds zastąpione lokalnymi aliasami w osobnej ścisłej gałęzi), gracze tylko aliasy per eksport, spójne między wierszami, bez trwałych ID gry/sesji/rewizji/uczestnika i bez nazw, także w zagnieżdżonych danych. Nie umieszczać surowych powodów korekt lub dowodów w pseudonimizowanym eksporcie, gdy ujawniają tożsamość. Nie gwarantować anonimowości. 
PlayerSummary FULL={playerId:U,displayName:T,gamesPlayed:N,totalInvestmentCents:SignedIntegerString?,netProfitCents:SignedIntegerString?,roiEligibleGames:N,roiNumeratorCents:SignedIntegerString?,roiDenominatorCents:SignedIntegerString?}; PSEUDONYMIZED zastępuje playerId/displayName przez playerAlias:string lokalny do raportu. Licznik ROI z tego samego zbioru, denominator>0 gdy dostępny, oba null przy braku kwalifikacji. Agregaty nie są źródłem księgi. CSV zgodnie z 23, ochronę formuł stosować tylko do tekstu, nie do typowanych liczb ujemnych. PRINT ten sam kontekst. 
Macierz wymaganych danych raportów: REP-01 grupa GKPI; 02 ranking NET i kwalifikacja; 03 indywidualne KPI; 04 aktualne gry i uczestnicy; 05/06 okresowe agregaty; 07 porównanie maks.6; 08 skuteczne dokupienia; 09 historia korekt z aktualną rewizją; 10 kompletność i wykluczenia. Wspólna koperta 27F nie opisuje wszystkich wymaganych wierszy 04/08/09 ani mapowania CSV per raport. Nie deklarować ścisłego eksportu każdego raportu na podstawie samego PlayerSummary. Pozostaje OPEN dokładna rozłączna unia reportType i pełne payloady, bez usuwania istniejących danych raportów.

## 3. Migracja schematu Home
MigrationDescriptorV1={descriptorVersion:1,migrationKey:MigrationKey,fromSchemaVersion:P,toSchemaVersion:P,minimumAppVersion:SemVer,requiresBackup:true,financialImpact:NONE|REPRESENTATION_ONLY,validationProfile:HOME_FULL,migrationHash:H}. MigrationKey wyłącznie klucz skompilowanego katalogu rzeczywistych migracji, nie dowolny string/plik; przed pierwszym PROD brak fikcyjnej migracji, katalog może być pusty. to=from+1; hash deskryptora bez własnego pola, domena techniczna PL5:MIGRATION_DESCRIPTOR:1 + LF + JCS (konwencja zachowuje hash deskryptora, nie przywraca hashy pełnych baz). Nie traktować hasha jako podpisu kodu.
MigrationValidationResultV1={validationVersion:1,migrationKey:MigrationKey,valid:boolean,sourceSchemaVersion:P,targetSchemaVersion:P,checks:MigrationCheck[],financialComparison:FinancialComparison,completedAt:UTC}. Usunąć sourceSnapshotHash/targetSnapshotHash zgodnie z DEC-500, zachować hash migawki gry. MigrationCheck={checkId:MigrationCheckId,status:PASS|FAIL|NOT_EVALUATED}; checkId zamknięty zbiór SCHEMA,IDENTITY,ACCOUNT_BALANCES,LEDGER,SESSION_RESULTS,REVISION_HISTORY,CHIP_STOCK,CHIP_MOVEMENTS,INTENTS,AUDIT,CONTROLS,AUTHORITY,REFERENCES,SETTINGS,OTHER_PRESERVED_RECORDS. To techniczne identyfikatory wewnętrzne, nie nowe testy/kody błędów. Każdy dokładnie raz; valid iff wszystkie PASS, porównania zgodne, źródło i cel poprawne V0–V6. NOT_EVALUATED nigdy sukces.
FinancialComparison={cashBeforeCents:M,cashAfterCents:M,accountBalances:[{accountId:U,beforeCents:S,afterCents:S}],sessionBalances:[{sessionId:U,beforeCents:M,afterCents:M}],playerResults:[{gameId:U,revisionId:U,playerId:U,beforeCents:S?,afterCents:S?}],colorCounts:[{colorId:U,bucket:AVAILABLE|IN_GAME|DISABLED|MISSING,before:N,after:N}]}. Pełne klucze i identyczne wartości, bez sumowania zastępującego porównanie indywidualne; signed saldo jedynie zgodnie z typem konta, cash/rezerwy/pule nieujemne. Null historyczny zachowany. Dodatkowo każdy zachowany rekord i jego tożsamość, kolejność i semantyka porównane przed commitem wg DEC-410/500, także transakcje/pozycje i odwrócenia, wszystkie rewizje, historyczne nominały, zamiary/obserwacje, audyt/receipt, uprawnienia, kontrole i FK. Nie porównywać samych liczników, nie przywracać redundantnych hashy pełnych baz. Wersjonowany adapter reprezentacji musi mieć jawny mapping pól źródło->cel; żadna migracja nie może zmieniać skutków biznesowych, null->0, właściciela, identyfikatora ani historii. Dopuszczone techniczne zmiany schemaVersion/revisions/blokady i obowiązkowy ślad migracji oddzielnie od porównania danych zachowanych.
Blokada i aktualny VERIFIED zewnętrzny backup przed versionchange, atomowa migracja, walidacja przed commit i po otwarciu zgodnym kodem; abort przed commit, po commit brak automatycznego downgrade. Nie odblokować na podstawie flagi valid bez kontroli aktualnej bazy. 
Ryzyko: pełne listy porównania per revision/player mogą przekroczyć 2 MiB jednego migrationHistory. Nie wolno obcinać ani zastąpić samego porównania sumą. Przed migracją sprawdzić pełny rozmiar; jeśli nie mieści się, blokada. Czy przechowywać pełne szczegóły wszystkich par historycznych, czy tylko wynik ścisłego porównania i ograniczony dowód trwały, wymaga uzgodnienia z DEC-500/33; nie zmieniać retencji lub tabel samodzielnie. P1-FINAL musi rozstrzygnąć granicę, nie deklarować kompletności.

## 4. Szkice i rekonstrukcja wejścia solvera
PreparationDraft={kind:PREPARATION,payloadSchemaVersion:1,gameDate:Date,selectedPlayerIds:U[],fundingProposals:FundingProposal[],acceptedAllocation:AcceptedAllocationV1?}.
FundingProposal={playerId:U,proposedCashCents:M?,proposedTargetCents:M?}; null oznacza nieuzupełnione pole formularza, nie potwierdzony brak wpłaty; zero jawna propozycja. Lista dokładnie dla SELECTED, max12, unikalne ID; roster autorytatywnie z gameParticipants, szkic nie zmienia składu ani nie przyjmuje gotówki. Rezerwa B i limit L z bieżącej księgi/gry, target=min(L,B+D) wg 24 dla START; proposedTargetCents nie może zastępować tej reguły; jeśli formularz dopuszcza niższy jawny cel, nie rozstrzygać bez źródła, sprawdzić 13/14. Propozycja nie jest FundingEvent. Już zatwierdzone finansowanie odczytać z ewidencji, nie dodawać ponownie do propozycji; nie rezerwować ani wydawać żetonów przez autosave. Gdy brak wymaganej wartości, solver nie startuje; zmiana składu, propozycji, źródła, zapasu, profilu lub wersji unieważnia acceptedAllocation. Zmiana samego UI nie.
CountingDraft wg 45: {kind:COUNTING,payloadSchemaVersion:1,counts:[{participantId:U,counts:[{colorId:U,quantity:N?}]}],completedPlayerIds:U[],countingStartedAt:UTC}. Ujednolicić completedPlayerIds jako ID graczy (nie participantId) z mapowania gameParticipants; dokładnie ci z pełnymi wartościami, bez duplikatów. Nie zamieniać null na zero. FinalCount pełny bez null, DEC-111/534.
CorrectionDraft={kind:CORRECTION,payloadSchemaVersion:1,baseGameRevisionId:U,baseSnapshotHash:H,proposedSnapshot:GameSnapshotV1,reason:T,correctionMode:METADATA_ONLY|RECORD_CORRECTION|PHYSICAL_CORRECTION}. Migawka robocza nie jest zatwierdzonym dowodem; dopuszczalne zapisywać tylko strukturalnie kompletną propozycję, nie fabrykować transakcji/intentów/czasów. UI może trzymać chwilowy niepełny formularz poza kontraktem, ale nie obiecywać autosave niepełnej korekty bez doprecyzowania osobnego typu roboczego. Pozostaje OPEN kontrakt trwałego niepełnego szkicu korekty, w tym brak referencji do przyszłych skutków; nie używać GameSnapshotV1 jako obejścia V3/V4.
Wspólny gameDrafts wg 21, draftId/gameId, payloadSchemaVersion zgodny z payload, state zgodny z kind, baseBusinessRevision, draftRevision, baseGameRevisionId tylko korekta. CAS expectedDraftId/revision + businessRevision/generacja, lastWrite DEC-526/531 atomowo; nie odtwarzać starego szkicu na nowszej bazie. ALLOCATION_ACCEPT zachowuje wejściowy inputHash i planHash z 52, własny commit zwiększa draftRevision; przed fizycznym planem odtworzyć merytoryczne wejście z bieżących danych z uwzględnieniem wyłącznie udowodnionej własnej akceptacji (lastWrite i właściwa rewizja), ponownie AV/P0/finanse, bez automatycznego rebase. Jeśli nie da się wykazać niezmienności, ponowna akceptacja przed fizycznym działaniem. Hash ALLOCATION_PLAN nie zastępuje OPERATION_PLAN. Szczegółowe pole propozycji częściowo sfinansowanego START pozostaje do weryfikacji z istniejącą ścieżką 13/14.

## 5. Dowody finansowe, historyczne i referencje
cashEffectType: techniczny enum NONE|CASH_IN|CASH_OUT|RECORD_CORRECTION odpowiada czterem zatwierdzonym znaczeniom 13/48. NONE obejmuje zapis stanu zastanego OPENING_BALANCE, nie fizyczną wpłatę; może zmieniać CASH tylko zgodnie z istniejącym wzorcem otwarcia. RECORD_CORRECTION wyłącznie ewidencyjna zmiana/odwrócenie, nie nowy fakt. CASH_IN/OUT pełne przypisania faktów wg 47–49, oddzielne transakcje kierunków w jednej atomowej partii. Nie zmieniać typów transakcji ani reguł księgowych.
Ledger wg 28: {transactionIds:U[],balanceChanges:[{accountId:U,beforeCents:M,afterCents:M}]}; nie dodawać entryIds do tej struktury (wcześniejsza 50 §6 używała ich opisowo). Puste obie tablice tylko przy braku skutku księgowego, w tym rzeczywistym zerowym otwarciu. Nie zerować nieznanej gotówki. Dla otwarcia zero wymagane rzeczywiste kontrole; DATABASE_INITIALIZED FINAL wskazuje ten sam dowód Ledger, nie ponawia księgi. Wartości zmian z rzeczywistych pozycji, unikalne konta, pełna zgodność. Chips wg 28, analogiczne zasady. 
EvidenceReferenceV1 — projekt ścisłej unii: {kind:LEDGER_TRANSACTION,id:U}|{kind:CHIP_MOVEMENT,id:U}|{kind:CASH_RECONCILIATION,id:U}|{kind:CHIP_INVENTORY,id:U}|{kind:AUDIT_EVENT,id:U}|{kind:GAME_REVISION,id:U}|{kind:OPERATION_INTENT,id:U}|{kind:PHYSICAL_OBSERVATION,intentId:U,observationId:U}. Unikalne typed keys, rzeczywiste referencje i zgodna sesja/właściciel; nie tworzyć fikcyjnego rekordu dla brakującego dowodu. GameVerification wg 27A: {status:VERIFIED|UNVERIFIED|PENDING,source:OPERATIONAL_LEDGER|HISTORICAL_MANUAL,verifiedAt:UTC?,reason:T?,evidenceReferences:EvidenceReferenceV1[]}. VERIFIED operacyjne wymaga rzeczywistej księgi i kontroli 13/19/DEC-111; nie dowodzi fizycznej gotówki samą referencją. Historyczne nie tworzą księgi. Nie wymagać FK do przyszłego zdarzenia w chwili przygotowania; walidować kompletność po atomowym commicie.
Historyczne bilanse z 06: netResult = closing-opening tylko gdy ustalone znaczenie obu kwot. Nie uznawać automatycznie historycznego opening za faktyczny całkowity wkład do puli, closing za końcowe żetony, ani odtwarzać dokupień; flagi B/R/I/F tylko gdy odrębnie udokumentowane. VERIFIED wynik może być znany przy nieznanym wkładzie; ROI wyklucza parę. Brakuje zatwierdzonego ścisłego typu ręcznego potwierdzenia znaczenia historycznego opening/closing oraz dowodu pominiętego finansowania bez intentu. Proponowane EvidenceReferenceV1 nie dowodzi samo faktu zewnętrznego, a fikcyjny AUDIT_EVENT nie jest rozwiązaniem. Zachować istniejące potwierdzenie operatora i uzasadnienie, nie zatwierdzać nieudowodnionej kwoty. OPEN wymaga rozstrzygnięcia, czy udokumentowane oświadczenie operatora z kwotami, zakresem i rzeczywistą podstawą jest wystarczającym dowodem i jak przechować je w istniejącej strukturze bez nowej funkcji. 
FundingEvent wg 48/49, D+R=A+E+F, F<=D, A>0, dowody brutto, aktualny fundingId i lineage DEC-540. CashAssignment LEDGER.entryId i CashSourceAllocation.cashEntryId ten sam wpis, pełna alokacja przeciwstawnych pozycji. Nie automatyzować split/merge. Rekonstrukcja finansowania bez rzeczywistego intentu wymaga dowodu błędu i aktualnej korekty, nie fikcyjnego intentu. Typowanie zewnętrznego dowodu nadal OPEN.

## 6. Błędy i wyniki poleceń
Normatywna koperta 40 zachowana, 23 kody Home po DEC-502. REVISION_CONFLICT aktualizacja: revisionKind BUSINESS|TECHNICAL|RECOVERY|DRAFT|INTENT|SETTING|PLAYER, expected:N,actual:N? (null tylko brak wymaganego rekordu); brak ROOT przed bootstrapem nie jest zwykłą rewizją. AUTHORITY_DENIED reason NOT_ACTIVE|TRANSITION_PENDING|LOCAL_MISSING|CONTEXT_MISMATCH|SAFETY_LOCK, zgodnie z DEC-541. SafeCheckId dokładnie DBI-01..30 i AV-01..20, per code rozłączne; nie używać NC/RTM. SafeFieldPath ścieżka ze znanego schematu, indeksy liczbowe, ASCII max256, bez nazw/treści użytkownika; nieznane pole zgłosić na znanym rodzicu, UNKNOWN_FIELD. ValidationRule REQUIRED|UNKNOWN_FIELD|TYPE|RANGE|ENUM|FORMAT|DUPLICATE|RELATION|INVARIANT|LIMIT. max100 issues, deterministycznie wg kolejności walidacji. messageKey=error.<code>. Severity: CRITICAL dla potwierdzonej utraty integralności/nieznanego fizycznego skutku, ERROR dla odrzuconej operacji/błędu trwałego, WARNING dla przewidywalnego konfliktu/nieaktualności, INFO tylko bezpieczny stan informacyjny, nie maskować błędu. retryable oznacza możliwą nową kontrolowaną próbę techniczną, nie automatyczny replay fizyczny; przy niepewności fizycznej recoveryRequired=true, blokada. Przy uszkodzonej bazie brak obowiązku zapisywania audytu do niej.
ContractName zamknięty katalog publicznych kopert wersjonowanych używanych w Home: CommandEnvelopeV1,CommandResultV1,DomainErrorV1,HomeSnapshotV1,HomeBackupV1,AuditEventV1,GameSnapshotV1,MigrationDescriptorV1,MigrationValidationResultV1,SolverInputV1,SolverResultV1,SolverProtocolV1,StatisticsExportV1,InstallationAuthorityRecordV1,CheckpointV1,PreparationDraft,CountingDraft,CorrectionDraft,SettingValue,OperationPayload. Nazwy techniczne do porównania z rzeczywistym katalogiem 30/31/38; nie zgłaszać arbitrary string. Nieznana wersja pod znanym kontraktem UNKNOWN_CONTRACT_VERSION; nieznany typ/kod/dyskryminator VALIDATION_FAILED. Przed ostatecznym zamknięciem sprawdzić wszystkie wersjonowane zagnieżdżenia, brak dowodu kompletności listy.
CommandResultV1 wg 41/46/50, zachować wszystkie 4 statusy i fazy. Standard receipt: podstawowa referencja to ID zdarzenia zawierającego receipt, intentId jeśli występuje; proponowane resultReferenceIds=[eventId] (nie duplikować eventId jako nowe pole), typ wynika z action, nie dowolna lista UUID. Wynik transactionIds/movementIds z Ledger/Chips albo jawnych list payloadu lub terminalnego intentu/batchu, dokładnie zakres commita; auditEventIds wszystkie zdarzenia tego commita identyfikowane technicalRevision i zachowaną gałęzią. Nie wyprowadzać zakresu z czasu. Gdy action nie niesie pełnej listy skutków towarzyszących, wymagana kontrola per polecenie przed zamknięciem; nie zwracać pustej listy jako zastępstwa brakującego dowodu. SESSION_CANCELLED referencja historyczna do audytu, nie FK do usuniętej gry. CAS-only brak historycznego receipt, tylko aktualny lastWrite. DEC-536 zachowuje odrębny TRANSITION i dwa eventId, nie stosować standardowego [eventId] do FINAL przejścia. DEC-541 brak receipt pre-main, stary retry odrzucony. Pełne pokrycie 56 poleceń i warunkowych ścieżek P1-FINAL.

## 7. Kontrola i status
Przegląd dokumentacyjny: 28 KPI,15 GKPI,12 CH,10 REP zachowane; 23 kody błędów Home, DBI30/AV20 bez nowych kodów; 19 tabel,56 poleceń,24 typy/86 nazw akcji,541 decyzji,596 aktywnych ID+28 wariantów. Bez kodu, testów aplikacji, benchmarków i zmian GOLDEN.
P1-DATA: uszczegółowiono statystyki, migrację, szkice, dowody, błędy i referencje. Nie deklarować CLOSED: nadal otwarte dokładne payloady eksportu i wykresów, znaczenie historycznych bilansów i dowody zewnętrzne, niepełny CorrectionDraft i częściowo sfinansowany START, reprezentacja KPI-21/PENDING w GKPI-15, granica trwałego dowodu migracji, pełny katalog ContractName i mapowanie receipt per akcja. P1-FINAL musi zweryfikować pełne ścieżki, pojemność i spójność. GAP-001/002/011 OPEN, G1 BLOCKED. Nie rozszerzać funkcjonalności, nie rozstrzygać nowych reguł biznesowych samodzielnie.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


---

### Źródło 55-p1-data-approved-consolidation

# 55 — P1-DATA: zatwierdzone DEC-542–545 i konsolidacja
2026-12-02; baza 3fb8a70fba4d72ca95d0405bedb18a88fa2f88e3. Wyłącznie specyfikacja. Właściciel zatwierdził cztery decyzje. 54 jest dokumentem historycznego przeglądu, jego warianty B i semantyka DEC-545 obowiązują z doprecyzowaniami poniżej. Bez nowych funkcjonalności, tabel, poleceń, akcji audytu, testów. G1 BLOCKED.

## 1. Obowiązujące rozstrzygnięcia
- DEC-542 APPROVED: Wariant B: typowane potwierdzenia operatora dla historycznych wyników i udokumentowanej rekonstrukcji finansowania w istniejących strukturach, z rzeczywistą podstawą, zakresem, kwotami i czasem potwierdzenia. Rozróżnić dowód wewnętrzny i ręczny; nie fabrykować referencji, zamiarów ani dat fizycznych. Nie zastępować kontroli finansowych ani traktować oświadczenia jako niezależnego dowodu autentyczności. Bez nowych tabel, załączników i funkcjonalności.
- DEC-543 APPROVED: Wariant B: istniejący CorrectionDraft zawiera ścisłą roboczą CorrectionProposal z niepełnymi wartościami i bez fikcyjnych referencji przyszłych skutków; finalną migawkę i plan generuje silnik. Zachować CAS, reguły korekty, DEC-540, trwały zamiar przed skutkiem fizycznym i atomowość. Bez nowego typu szkicu, polecenia lub funkcjonalności.
- DEC-544 APPROVED: Wariant B: pełne indywidualne porównanie danych migracji bez próbkowania, trwały ograniczony wynik pokrycia i niezgodności zamiast powielania wszystkich par. Zachować DEC-410/500, obowiązkową zweryfikowaną kopię, adapter, blokady i walidację, bez dodatkowych hashy pełnych baz ani tabel. Nie gwarantować późniejszego odtworzenia par po utracie kopii lub kodu.
- DEC-545 APPROVED: KPI-21 jako INTEGER ze znakiem: dodatnia seria zysków, ujemna strat, zero neutralna; nieznany wynik przerywa ciągłość, nie jest neutralny, aktualna seria UNAVAILABLE gdy ostatni wynik nieznany lub brak kwalifikacji. KPI-19/20 nie łączą serii przez nieznany odcinek. GKPI-15 obejmuje historyczne UNVERIFIED i PENDING informacyjnie, GKPI-14 VERIFIED; PENDING poza rankingiem finansowym. Bez nowych KPI, statusów lub funkcjonalności.

## 2. Dowody i korekta
Normatywnie GameVerification.evidenceItems:EvidenceItemV1[] zamiast evidenceReferences, unia INTERNAL/MANUAL z 54 DATA-01. FundingProvenance CORRECTED.evidence:EvidenceItemV1[]; ORIGINAL bez fikcyjnego dowodu ręcznego. Potwierdzenie HISTORICAL_RESULT przypisane do konkretnego gracza i gry, potwierdza porównywalność bilansów i faktyczne znaczenie kwot. Wartości I/F tylko przy rzeczywistym dowodzie; B/R/I/F/P i flagi zgodne z 25/53, nie wyprowadzać B lub R z samego I. VERIFIED na podstawie całej wymaganej weryfikacji, nie samego istnienia jednego oświadczenia; historyczne rozbieżności nadal wg DEC-057. Żadnej księgi historycznej. FUNDING_RECONSTRUCTION tylko istniejąca dopuszczona korekta; dowód przypisać do konkretnej dyspozycji roboczej i wynikowego fundingId, a nie do dowolnej podobnej kwoty. D+R=A+E+F, F<=D, A>0. Ustalenie nieznanej daty rzeczywistej nie jest wymagane, gdy istniejące reguły dopuszczają null; data oświadczenia nie zastępuje daty przepływu. Nie wprowadzać nowych metod uwierzytelniania operatora.
CorrectionDraft.proposal:CorrectionProposalV1 z 54 DATA-02 zamiast proposedSnapshot. Pole reason w szkicu nullable, w CORRECTION wymagane. CORRECTION payload {type:CORRECTION,gameId,baseRevisionId,proposal,mode,reason}; baseSnapshotHash i CAS z trwałego szkicu, nie ufać danym UI. Wszystkie poprzednie fundingId dokładnie raz w KEEP/REMOVE/REPLACE, RECONSTRUCT bez poprzednika; niezmienione zdarzenie nie może otrzymać nowego ID tylko przez REPLACE identycznych wartości. Silnik wyprowadza dozwolone różnice i generuje referencje; brak pełnego dowodu blokuje zatwierdzenie, nie autosave. Nie dopuszczać dowolnych edycji historii lub zmiany uczestników/nominałów. HISTORICAL_GAME_VERIFY pozostaje istniejącym poleceniem z gameId,baseRevisionId,reason oraz evidenceItems (wyłącznie właściwy historyczny scope i istniejące referencje); silnik wyprowadza status i flagi, nie przyjmuje dowolnego VERIFIED z UI. HISTORICAL_GAME_RECORD nadal jednorazowa inicjalizacja 06, bez rozszerzenia późniejszego importu. Dokładna ścieżka przyjęcia historycznej migawki z 06 i ograniczenie momentu VERIFY wymagają kontroli w P1-FINAL.
Nie przyjmować równoległych aliasów evidenceReferences/evidenceItems, proposedSnapshot/proposal. Historyczne dokumenty zachować jako ślad projektu, 55 ma pierwszeństwo. Przed produkcją nie wymyślać migracji nieistniejącego formatu.

## 3. Migracja
MigrationValidationResultV1 wg 53 z FinancialComparisonSummary i MigrationCheck z 54 DATA-03 zamiast pełnych tablic par. 15 checków i cztery coverage; każdy klucz i jego wartości rzeczywiście porównane. PASS tylko przy pełnym pokryciu i zgodności kluczy/wartości; przy FAIL zapisać faktyczny zakres, nie deklarować pełności. Dla firstMismatch użyć stałego typu klucza: ROOT, SETTING{key:SettingKey}, UUID{id:U}, COMPOSITE{ids:U[],bucket:InventoryBucket?}; max3 UUID, wyłącznie klucz znanej domeny; nie zawierać dowolnego tekstu rekordu. Jeśli błąd dotyczy niepoprawnego klucza, wskazać tabelę i rule, key=null; nie kopiować surowego wejścia. TableName to 19 tabel wg 21/Home. Brak dowodu zewnętrznego po rotacji backupu jawny. Wynik nie zastępuje porównania, brak dodatkowego hasha baz.
Konserwatywny szacunek samego summary: 15 checków, każdy do 1024 bajtów przy nazwach z zamkniętego katalogu, maks.16 cyfr safe integer i ograniczonych UUID; 4 coverage po 256 bajtów; zapas 4096 na kopertę i descriptor daje 20480 bajtów. To projektowy szacunek, nie dowód rozmiaru całego migrationHistory ani quota. Wymaga sprawdzenia dokładnego UTF8 i innych pól w preflight. Nie ograniczać zakresu skanu do liczby zapisanych mismatch.

## 4. KPI i projekcje
KPI-21 INTEGER.value signed safe integer; dla liczników N. KPI-19/20 nie łączą przez nieznane lub neutralne wyniki; KPI-21 brak kwalifikacji lub ostatni nieznany -> UNAVAILABLE, ostatni neutralny ->0. Przykłady [+10,+20,null,+5] -> aktualna +1 i max dodatnia 2; [+10,null] -> UNAVAILABLE; [-5,-10,0] ->0. GKPI-14 historyczne VERIFIED, GKPI-15 UNVERIFIED/PENDING, rozłączne i informacyjne; nie dopuszczać PENDING do rankingu. Zachować kwalifikację po filtrach i pełny skład agregatów grupy. Poprawić 53: statistics.* kluczy jest pięć wg 40 (rankingMetric,minimumEfficiencyGames,movingAverageWindow,includeArchivedPlayers,timeZone); hash tylko tych pięciu. 
PlayerGameProjection: {gameId,sessionId,revisionId,playerId,gameDate,origin,verificationStatus,initialInvestmentCents:M?,rebuyInvestmentCents:M?,totalInvestmentCents:M?,rebuyCount:N?,finalValueCents:M?,netProfitCents:S?,roiEligible:boolean,isCorrected:boolean,dataCompleteness:DataCompleteness}; bieżąca zatwierdzona rewizja, wartości zgodne z 23, niezweryfikowane wyłącznie informacyjnie. roiEligible wymaga VERIFIED i znane P/I>0, bez fałszywych zer. GameResultProjection: gameId,sessionId,revisionId,gameDate,origin,verificationStatus,participants:PlayerGameProjection[]; komplet uczestników. PlayerStatisticsProjection / GroupStatisticsProjection / RankingProjection / TimeSeriesProjection / ReportProjection / DataCompletenessProjection korzystają z tych samych typowanych wyników i kontekstu 53/54, bez trwałego cache.
Wartości okresowe nie są średnią ROI poszczególnych gier. Średnia krocząca od pierwszej kwalifikującej się gry zgodnie z 25, okno max configured, nie uzupełniać nieznanych jako zero. Nie zmieniać MDD i odchylenia populacyjnego. Nie deklarować że wszystkie statystyczne fixtures sprawdzone.

## 5. CSV — deterministyczne spłaszczenie
Jeden plik na istniejący raport, jeden nagłówek, bez nowego formatu. Polskie nazwy kolumn, kolejność poniżej. Kwoty groszowe wyświetlać jako PLN z przecinkiem i 2 miejscami; wartości metryk dokładne w JSON, w CSV tak jak UI. Null puste; UNAVAILABLE wartość pusta z przyczyną. Dla każdego wiersza metryki dodać kolumny „Jednostka;Kwalifikowane;Wykluczone;Łącznie;Przyczyna niedostępności;Ostrzeżenia” (ostrzeżenia w kolejności katalogowej, separator przecinek). Nie powielać wierszy gry przez join z wieloma dowodami. FULL identyfikatory wg typów raportu; PSEUDONYMIZED zamiast kolumn trwałych ID i nazw tylko odpowiednie aliasy. Bez surowych uzasadnień w pseudonimizowanym.
| Raport | Jeden wiersz | Kolumny podstawowe w kolejności |
|---|---|---|
| REP-01 | metryka grupowa | Wskaźnik;Wartość |
| REP-02 | pozycja rankingu | Gracz ID;Gracz;Miejsce;Wskaźnik;Wartość;Kwalifikacja;Przyczyna wykluczenia;Kwalifikowane gry |
| REP-03 | gracz i metryka | Gracz ID;Gracz;Wskaźnik;Wartość |
| REP-04 | gra i uczestnik | Gra ID;Numer gry;Rewizja ID;Numer rewizji;Data;Pochodzenie;Weryfikacja;Gracz ID;Gracz;Wpisowe;Dokupienia kwota;Wkład;Wartość końcowa;Wynik;Dokupienia liczba;Korekta;7 flag kompletności w kolejności 27A |
| REP-05 | miesiąc i metryka | Od;Do;Wskaźnik;Wartość |
| REP-06 | rok i metryka | Od;Do;Wskaźnik;Wartość |
| REP-07 | gracz i metryka | Gracz ID;Gracz;Wskaźnik;Wartość |
| REP-08 | gra i gracz | Gra ID;Numer gry;Data;Gracz ID;Gracz;Dokupienia liczba;Dokupienia kwota |
| REP-09 | korekta i uczestnik | Gra ID;Numer gry;Poprzednia rewizja ID;Poprzednia rewizja numer;Nowa rewizja ID;Nowa rewizja numer;Czas korekty;Tryb;Gracz ID;Gracz;Wynik przed;Wynik po;Uzasadnienie (tylko FULL) |
| REP-10 | gracz i metryka | Gracz ID;Gracz;Wskaźnik;Kwalifikowane;Wykluczone;Łącznie;Ostrzeżenia |
Dla REP-02 wynik i kwalifikacja z tej samej projekcji UI, nie dodawać pozornych danych coverage brakujących w RankingEntry; REP-10 jawne pola bez powtórzenia suffixu. Dla REP-01/03/05/06/07 suffix metryk dokładnie raz. Kodowanie UTF8 BOM, średnik, CRLF, poprawne CSV quoting, neutralizować formuły tylko w polach tekstowych (także po wiodących whitespace/control), nie w liczbach ujemnych. Przed eksportem sprawdzić kontekst i tryb prywatności; nie eksportować starego wyniku. Kolumny są techniczną propozycją zgodną z opisem 23/54, nie zatwierdzony GOLDEN; sprawdzić dokładne oczekiwania istniejących ST61–65. Nie obiecywać kompletności raportu korekt wyłącznie na podstawie wyniku netto, jeśli istniejące wymagania przewidują dodatkowe wartości.

## 6. Wykresy — redukcja prezentacyjna
Macierz CH-01–12 z 54 zachowana. Dla n>1000 kolejnych punktów, grupować rozłączne przedziały indeksów [floor(k*n/1000),floor((k+1)*n/1000)) dla k=0..999. Nie tworzyć nowych zapisów ani zmieniać raportów. Dla sumowalnych wartości okresowych (NET,OPENING,REBUY,GAME_COUNT) sumować dokładnie z właściwą kwalifikacją; brak kwalifikacji -> UNAVAILABLE, okres bez gier odróżniony od neutralnej gry. Dla kumulacji wybrać koniec grupy, ROI przeliczać z dokładnych skumulowanych sum P/I, nie średnia ROI. Dla DRAWDOWN pokazać maksimum w grupie, nie przeliczać MDD z redukowanych punktów. Dla MOVING_AVERAGE wybrać ostatnią istniejącą wartość grupy, nie średnią średnich; dla POOL nie sumować jako pojedynczej puli, wybrać ostatnią wartość i jawnie oznaczyć redukcję. CH-02 przy grupowaniu reprezentuje sumę kolejnych gier, nie pojedynczą grę. Zachować przedział dat/indeksów, licznik kwalifikowanych, informację o redukcji; nie interpolować braku danych, nie ukrywać nieznanych w serii jako zero. Wspólny techniczny ReducedPoint={firstIndex:N,lastIndex:N,periodStart:Date,periodEnd:Date,value:MetricValueV1,eligibleGameCount:N,sourcePointCount:P,hasUnavailable:boolean}; typ tylko projekcji prezentacyjnej. Dla wielu serii porównawczych wspólne uporządkowane osie, nie grupować niezależnie tak, aby zestawić różne okresy. Nie dodawać kategorii wykresów. To projekt konwencji technicznej, wymaga kontroli UI/ST68, szczególnie zachowania czytelności CH-02/09 przy redukcji. Raport i obliczone KPI pozostają pełne.

## 7. Kontrola i przekazanie do P1-FINAL
DEC-542–545 APPROVED, 545 decyzji. Zaktualizowano główne kontrakty oraz techniczne propozycje CSV/redukcji. Pozostałe warunki: dokładna ścieżka częściowo sfinansowanego START (nie dodawać już zaksięgowanej gotówki do D), kompletne ContractName, semantyczne mapowanie wszystkich 56 poleceń i wewnętrznych zapisów/receipt, pełny kontrakt dowodów w atomowej korekcie i historycznej inicjalizacji, weryfikacja CSV i wykresów względem istniejących fixtures oraz ścisłe granice pojemności. Nie ukrywać tych warunków pod statusem CLOSED. P1-DATA główne decyzje rozstrzygnięte, gotowy do dalszej konsolidacji technicznej; GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji, testów aplikacji i zmian GOLDEN.

P1-FINAL (2026-12-02): [56](56-p1-final-audit.md) i [macierz przeglądu](traceability/p1-final-review.json). 19/56/86 zinwentaryzowane; FINAL-01–04 pozostają rzeczywistymi blokerami kontraktów. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


---

### Źródło 58-p1-final-approved-contracts

# 58 — P1-FINAL: zatwierdzone DEC-546–550 i kontrakty wykonania
2026-12-02; baza 1680dbfb027605b3a20ecb9a4da0077fa407e755. Wyłącznie specyfikacja. DEC-546–550 APPROVED w rejestrze 09/traceability. Poniższe kontrakty mają pierwszeństwo przed sprzecznymi propozycjami 56/57. Bez nowych tabel, poleceń, akcji audytu, typów ruchów, funkcjonalności i testów. G1 BLOCKED. U UUIDv4,N nieujemny safe integer,P dodatni,M nieujemne grosze,H SHA256 lowercase,UTC ISO,K ASCII 1..256,T uzasadnienie 1..2000,? null; wszystkie obiekty strict.

## 1. FINAL-01 / DEC-546 — częściowy START
Normatywnie operationIntents.terminalFundingEvents:FundingEvent[] (48/49/55), przed terminalnym puste; zatwierdzony BUY_IN/REBUY dokładnie jedno skuteczne ORIGINAL, pełne fizyczne odwrócenie zero. Wartości generowane przez silnik z rzeczywistego planu/evidence/księgi/ruchów w atomowym terminalnym commicie. fundingId rezerwowany w planie, zgodny z faktami, audytem i referencjami. Terminalny intent immutable. Ewidencyjna korekta po zakończeniu gry nadal źródło w nowej migawce DEC-540, nie sztuczny intent; fizyczna korekta zachowuje rzeczywisty intent i CORRECTED w finalnej migawce, bez podwójnego zliczania.
Dla aktywnej sesji odczytać unię terminalnych intentów i fundingEvents z batchy DEC-553 w kolejności zatwierdzonej księgi i przypisać finansowanie per fundingId/sessionId/playerId. Dla usunięcia uczestnika/anulowania utrwalić fundingClosures:[{fundingId:U,action:REFUND|KEEP,refundedCashCents:M,transactionIds:U[],movementIds:U[]}]; dla pozostałych puste. Każde faktycznie zamknięte źródło raz; zwrot nie większy od rzeczywiście nierozliczonej kwoty D-F, KEEP nie powoduje fizycznego zwrotu; zgodność 13/15/49. Zamknięcia nie usuwają ORIGINAL; ponowny wybór gracza nie reaktywuje starego fundingId, nowa faktyczna operacja ma nowe ID. Gdy nie ma skutku fizycznego nie fabrykować intentu. Aktualne finansowanie = skuteczne ORIGINAL i RECONSTRUCTED minus rzeczywiście zamknięte źródła, nie sumy wpłat ani liczba transakcji. Settlement zamyka pulę, nie eliminuje skutecznych FundingEvent z migawki. Po korekcie bieżąca migawka i lineage DEC-540 są źródłem statystyk. Brak dowodu źródła => odmowa, nie rekonstruować na podstawie samego salda.
StartExecutionPlanV1={version:1,sessionId:U,allocation:AcceptedAllocationV1,input:SolverInputV1,players:[{participantId:U,playerId:U,fundingId:U,reserveBeforeCents:M,cashOfferedCents:M,targetCents:P,allocatedCents:P,issuedChips:ChipCount[]}]}.
input zachowuje zaakceptowane rzeczywiste wejście START, w tym wersje i rewizje, inputHash 51/52; allocation.planHash odpowiada pełnej macierzy, T=min(L,B+D), A zgodne z przydziałem, lista dokładnie SELECTED 2..12 i kolory właściwej wersji. W PreparationDraft startExecutionPlan nullable przed akceptacją. W pierwszym BUY_IN intent payload startPlanRef FIRST{startExecutionPlan:StartExecutionPlanV1}; w kolejnych CONTINUATION{firstIntentId:U,firstPlanHash:H}, pełny plan zachowany nawet po usunięciu szkicu; nie powielać w każdym intencie. Silnik wylicza fundingId i plan, UI nie dostarcza własnego planu fizycznego. ALLOCATION_ACCEPT zachowuje dowód pełnego input i wartości B,D, bez wydania. Własny commit akceptacji nie jest automatycznym rebase starego wyniku: sprawdzić lastWrite i aktualny stan, zgodność oryginalnego wejścia sprzed akceptacji.
Od pierwszego trwałego PREPARED plan niezmienny. Kolejny BUY_IN tylko dla niewykonanego elementu, pod aktualnym CAS i ponowną walidacją planu, różnic księgi i stock wynikających wyłącznie z udokumentowanych własnych operacji, niezmienionych parametrów pozostałych graczy, braku zależnych modyfikacji i aktywnego nierozliczonego intentu. Każdy element najwyżej jedno skuteczne wydanie; ponowna próba po udowodnionym NONE/CANCELLED tylko jawna, z nowym commandId i po sprawdzeniu niezmienności planu i braku rozliczenia fundingId. Nie wykonywać automatycznego retry fizycznego. Hash solvera historyczny, hash konkretnego planu fizycznego odrębny. Nie podawać nowego B+D z już zaksięgowanym D, nie uruchamiać re-solve nawet dla jednego pozostałego. Zmiana składu/propozycji/źródła/wersji/stock poza udowodnionym planem blokuje dalsze wykonanie; istniejące recovery albo rozliczenie/anulowanie przygotowania. Po wycofaniu wszystkich skutków i braku niepewności nowa jawna akceptacja z aktualnym kontekstem. SESSION_START tylko gdy każdy SELECTED ma dodatni skuteczny wkład zgodny z planem/rozliczonym recovery i pula = stan IN_GAME. Znany częściowy skutek wg 19/DEC-102/533/534; jeśli odbiega od planu, nie uznawać pozostałych alokacji automatycznie za aktualne. Nie zmieniać P0–P7.
Przykład B=1000,D=1500,A=2000,F=0,E=500: R=1000 i rezerwa po=500. Retry nie pobiera ponownie 1500 i nie tworzy drugiego fundingId. Rozstrzygnięcie wariantu zamknięte; ścisłe zależności FINAL-02/03 nadal wymagają sprawdzenia.

## 2. FINAL-05 / DEC-548 — trzy warianty ACTIVATE
RecoveryAuthorityBinding w ROOT i docelowym kontekście LOCAL, null poza RECOVERY_PENDING: unia {reason:RESTORE,restoreId:U,backupId:U,checksum:H,newGenerationId:U}|{reason:PLANNED_TRANSFER,transferId:U,backupId:U,checksum:H,newGenerationId:U}|{reason:EMERGENCY,transferId:U,backupId:U,checksum:H,newGenerationId:U}. Zapis atomowo przy main RESTORE/EMERGENCY, identyczny w local po finalizacji; zgodność z rzeczywistym źródłem i audytem. Nie importować authority z pliku.
TRANSFER_ACTIVATE payload poza type:
- STANDARD {mode:STANDARD,restoreId:U,backupId:U,cashReconciliationId:U,chipInventoryId:U,confirmed:true}
- TRANSFER {mode:TRANSFER,transferId:U,backupId:U,cashReconciliationId:U,chipInventoryId:U,sourceRetiredConfirmed:true,confirmed:true}
- EMERGENCY {mode:EMERGENCY,transferId:U,backupId:U,cashReconciliationId:U,chipInventoryId:U,sourceUnavailableConfirmed:true,noOtherActiveTargetConfirmed:true,confirmed:true}.
Mode odpowiada binding, bez fikcyjnego transferId dla STANDARD; rzeczywiste potwierdzenia awaryjne zgodne z 31, nie dowód kryptograficzny. Wszystkie: aktualna kontrola gotówki MATCHED/RESOLVED z różnicą zero, inwentaryzacja zakończona z pełną zgodnością, aktualne względem rzeczywistych skutków w docelowej generacji, brak nierozliczonego zamiaru/różnicy i innych blokad niedopuszczających aktywacji; pełne DBI. Nie wymagać READY jeśli restore dotyczy dozwolonej aktywnej gry. Web Lock i dwuetapowy receipt. MAIN_COMMITTED docelowe ACTIVE z nadal obowiązującą blokadą transition, local etap 4, FINAL usuwa wyłącznie blokadę przejścia, nie inne blokady. Recovery binding zachować w immutable TransitionBinding.from oraz etapowym audycie; po aktywacji nie zostawiać aktywnego recovery reason. Transfer record status ACTIVATED tylko TRANSFER/EMERGENCY; STANDARD nie tworzy deviceTransfers. 
DEVICE_ACTIVATED payload: action,transitionId,transitionStage,mode,backupId,checksum,newGenerationId,cashReconciliationId,chipInventoryId oraz restoreId dla STANDARD lub transferId dla TRANSFER/EMERGENCY; właściwe potwierdzenia z payloadu. Oba etapy ten sam faktyczny kontekst. FINAL dopiero po ROOT/LOCAL. Zwykły RESTORE nie reaktywuje RETIRED. Dokładna projekcja ROOT i aktualność kontroli po samej blokadzie zależne od FINAL-02/03.

## 3. FINAL-06 / DEC-549 — historyczny bootstrap
OPENING_BALANCE rozszerzony o historicalGame:HistoricalBootstrapRequest?; null oznacza brak historii. Wyłącznie jednorazowa pusta PROD wg 06, bez rozszerzenia zakresu historii. HistoricalBootstrapRequest={commandId:U,idempotencyKey:K,payload:HistoricalRecordPayload}; payload to istniejące HISTORICAL_GAME_RECORD {type:HISTORICAL_GAME_RECORD,gameId:U,sessionId:U,snapshot:GameSnapshotV1}. Historyczna migawka: origin HISTORICAL, chipSet i limit null gdy nieznane, fundingEvents null, ledgerTransactionIds/chipMovementIds puste, żadnej puli/ruchów, faktyczne daty/kwoty i EvidenceItemV1 DEC-542, brak przyszłej daty, znani gracze z OpeningPlayer; silnik waliduje i wylicza derived values/flags/status, nie ufa UI. Hash podrzędnego polecenia wg DEC-527 z jego własnego payloadu; commandHash OPENING_BALANCE obejmuje cały HistoricalBootstrapRequest, bez cyklu. Odrębne commandId/key, zakaz kolizji z nadrzędnym, trwały binding I1 obejmuje hash całości; pre-main local bez kwot, wznowienie wymaga identycznego wejścia.
I2: jeden main commit ROOT, graczy, otwarcie i kontrole, historyczne game/gameParticipants/gameRevisions/migrationHistory INITIALIZATION jeśli wymaga 06, obowiązkowy audyt. OPENING_BALANCE_COMMITTED TRANSITION MAIN_COMMITTED dla głównego żądania oraz HISTORICAL_GAME_RECORDED STANDARD receipt dla odrębnego podrzędnego żądania, jeżeli istnieje. Nie dwa receipt tej samej komendy; DEC-525 zachowane. Podrzędny receipt dataGenerationId nowej bazy, phase NON_PHYSICAL, requestScope B:installationId — wąski techniczny wariant indeksu STANDARD wyłącznie dla tego historycznego subcommand w I2, wyprowadzany z HISTORICAL_GAME_RECORDED i tego samego commita INITIALIZE MAIN_COMMITTED. Nie dublować indeksu. Odczytywalny po pełnym I4 z aktualną autoryzacją i zgodnym nadrzędnym bindingiem/audytem; przed I4 nie daje uprawnienia zwykłego zapisu ani deklaracji ukończenia bootstrapu. Nie dopuszczać samodzielnego HISTORICAL_GAME_RECORD przed I2/po I2, nie przyjmować nowego żądania jako retry. I4 DATABASE_INITIALIZED FINAL, brak powtórzenia historii i sald. DEC-541 przed I2 jawne porzucenie całości pod CAS; po I2 wyłącznie wznowienie. HISTORICAL_GAME_VERIFY później tylko dla istniejącej historycznej gry w dopuszczonym stanie, nowa rewizja z udokumentowanym potwierdzeniem DEC-542, bez nowej gry/księgi.
Osobny klucz subcommand i receipt w I2 to techniczna realizacja zatwierdzonej wspólnej inicjalizacji; sprawdzić V6 indeksu, hash i pełne typy historycznej migawki. Nie fabrykować historycznego wkładu z bilansu otwarcia.

## 4. FINAL-07 / DEC-550 — zamknięta macierz zwykłych ruchów
MovementEndpoint=AVAILABLE|IN_GAME|DISABLED|MISSING|EXTERNAL; EXTERNAL granica ewidencji, nie koszyk salda.
| Typ | Źródło | Cel |
|---|---|---|
| INITIAL_STOCK | EXTERNAL | AVAILABLE |
| INITIAL_DEAL | AVAILABLE | IN_GAME |
| REBUY_ISSUE | AVAILABLE | IN_GAME |
| EXCHANGE_IN | IN_GAME | AVAILABLE |
| EXCHANGE_OUT | AVAILABLE | IN_GAME |
| PLAYER_REMOVAL_RETURN | IN_GAME | AVAILABLE |
| SETTLEMENT_RETURN | IN_GAME | AVAILABLE |
| CANCELLATION_RETURN | IN_GAME | AVAILABLE |
| STOCK_ADD | EXTERNAL | AVAILABLE |
| STOCK_REMOVE | AVAILABLE/DISABLED | EXTERNAL |
| STOCK_DISABLE | AVAILABLE | DISABLED |
| STOCK_ENABLE | DISABLED | AVAILABLE |
| STOCK_MISSING | AVAILABLE/DISABLED | MISSING |
| STOCK_FOUND | MISSING | AVAILABLE/DISABLED |
| INVENTORY_ADJUSTMENT | wyłącznie udokumentowana krawędź istniejącej dozwolonej operacji | odpowiadający cel |
| REVERSAL | oryginalny destination | oryginalny source |
STOCK_* wyłącznie w istniejących stanach poza grą/korektą, brak niepewności i właściwa kontrola. INVENTORY_ADJUSTMENT nie daje dowolnego kierunku: odzwierciedla rzeczywiście potwierdzoną dozwoloną krawędź, zachowuje wszystkie preconditions, kontekst, przyczynę i skutki. W COUNTING wyjątek istniejącego recovery 19/DEC-534: tylko potwierdzona niezarejestrowana równa wartościowo wymiana AVAILABLE↔IN_GAME lub rzeczywisty dozwolony zwrot/dokończenie istniejącego intentu; nie pozwala dowolnie zmieniać wartości puli. Nie dopuszczać IN_GAME->MISSING jako sposobu zamknięcia gry ani MISSING->EXTERNAL bez zatwierdzonej procedury. REVERSAL dokładnie odwraca istniejący ruch, ten sam kolor, wersja, ilość, nominał, tylko raz. Nie samodzielne uprawnienie do fizycznego ruchu.
CHIP_STOCK_CHANGE payload {versionId,action,counts:StockMovementCount[],reason}; StockMovementCount={colorId:U,quantity:P,source:MovementEndpoint,destination:MovementEndpoint}. Krawędź zgodna z action, unikalny (colorId,source,destination), sumy per kolor i wersję sprawdzone, brak ujemnych ilości. Jeden typ counts, nie dwa aliasy. Rzeczywiste potwierdzenie wymagane; samo pole source nie jest dowodem. Bez nowej akcji.

## 5. FINAL-04 / DEC-547 — granica pojemności
Zachować 2 MiB rekord, 256 MiB plik/payload, depth32, 5 mln rekordów. 582,70 MiB dolnej granicy z 57 oznacza, że benchmarki są oddzielnymi obciążeniami, nie jednoczesnym maksimum. Nie zmieniać limitów, nie obcinać historii, brak licznika limitu rebuy. Przed każdym nowym zobowiązaniem i dodatkowym fizycznym krokiem sprawdzić pełne konkretne terminalne rekordy i obrazy (także REMOVED, historyczny subreceipt, startExecutionPlan, fundingClosures, terminalFundingEvents); B=cała NONE UTF8, H=PASSWORD z pustym payloadem, H+4*ceil((B+16)/3). Osobno fizyczna quota i rezerwa, staging/rotacja. Przy nieprzewidywalnym przekroczeniu fail closed i ręcznie zabezpieczyć brakujące fakty według 39, bez fikcyjnego commita/replay. Akceptacja granicy gwarancji nie zastępuje dowodu preflight dla konkretnych ścieżek.

## 6. Status
DEC-546–550 zatwierdzone, FINAL-01/05/06/07 rozstrzygnięcia wariantów domknięte, FINAL-04 granica gwarancji rozstrzygnięta, szczegółowe typy/ścieżki i wyliczalność pozostają zależne od FINAL-02/03/04. GAP-001/002/011 OPEN, G1 BLOCKED. Bez kodu, testów i nowych funkcji. Techniczne nazwy pól i historyczny subreceipt przyjęto w celu realizacji decyzji, wymagają sprawdzenia pełnego kontraktu.

Konkretny rekord zamiaru i kontrole, w tym trwałe finansowanie START, w [60](60-final-02-operation-and-control-contracts.md).

Ścisły ROOT/LOCAL, historyczna migawka i statusy kopii/transferu w [61](61-final-02-root-history-and-backup-contracts.md); historyczny subreceipt zakres B:installationId wg 44 z wyjątkiem DEC-549. Pozostałe warunki FINAL-03/04.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


## Doprecyzowanie audytu DEC-553
DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.
Pełna walidacja pozostałych schematów i ścieżek nie została wykonana. GAP-001/002/011 OPEN; G1 BLOCKED.


---

### Źródło 60-final-02-operation-and-control-contracts

# 60 — FINAL-02-CLOSE: OperationPayload, zamiary i kontrole fizyczne
2026-12-02; źródło 40218b989a03463dd4b0a2d338847a59a54a7643. Wyłącznie specyfikacja. DEC-100–117, 525–550, 13–21, 41–49, 58–59 obowiązują. Niniejszy dokument zastępuje niepełne techniczne propozycje tych struktur w 19/21/25/59, bez zmiany dopuszczonych operacji biznesowych. U UUIDv4; N safe integer >=0; P dodatni safe integer; M nieujemne grosze safe integer; S signed safe integer; H lowercase SHA256; K ASCII 1..256; UTC ISO; T uzasadnienie 1..2000 znaków; ? jawne null. Każdy obiekt strict, brak coercion. Unikalność tablic wg kluczy domenowych; nie przyjmować nieznanych pól. Limity 21/39/DEC-547. G1 BLOCKED.

## 1. OperationPayload — rozłączna unia
Dyskryminator operationType występuje w rekordzie i w payload jako kind, wartości identyczne; w payload nie powtarzać type polecenia. Payload przechowuje wyłącznie niezmienne wejście domenowe i techniczne dane planu wygenerowane przez silnik, a nie UI snapshot. Wszystkie pola z poniższej tabeli obowiązkowe, inne odrzucać. CommonPlan w §2 jest wspólnym polem planData każdego wariantu. Identyfikatory nowych rekordów rezerwowane przed PREPARED, nie generować ponownie przy retry. Powiązanie idempotencyKey i hash wg 42/44/46. Dla operacji bez fizycznego skutku nie tworzyć sztucznego intentu; zapis w istniejącej ścieżce nie-fizycznej. OPENING_BALANCE to stan zastany, nie intent. CARRY_IN jest częścią BUY_IN, REFUND/RESERVE_TRANSFER/REVERSAL częścią dopuszczonej operacji nadrzędnej; nie nowe typy poleceń.
| kind | Pola poza kind i planData |
|---|---|
| BUY_IN | sessionId:U,participantId:U,playerId:U,fundingId:U,cashOfferedCents:M,reserveBeforeCents:M,targetCents:P,allocation:AcceptedAllocationV1,startPlanRef:StartPlanRef |
| REBUY | sessionId:U,participantId:U,playerId:U,fundingId:U,source:CASH/RESERVE,requestedCents:P,reserveBeforeCents:M,allocation:AcceptedAllocationV1 |
| CASH_WITHDRAWAL | playerId:U,requestedCents:P,reserveBeforeCents:M |
| GAME_SETTLEMENT | sessionId:U,gameId:U,counts:FinalCount[],revisionId:U |
| GAME_CANCELLATION | sessionId:U,gameId:U,refundChoices:RefundChoice[],returnedChips:ChipCount[],reason:T |
| SESSION_PLAYER_REMOVE | sessionId:U,participantId:U,playerId:U,refundChoices:RefundChoice[] |
| CORRECTION | gameId:U,sessionId:U,baseRevisionId:U,baseSnapshotHash:H,proposal:CorrectionProposalV1,mode:literal PHYSICAL_CORRECTION,reason:T,correctionBatchId:U,revisionId:U |
| CHIP_EXCHANGE | sessionId:U,playerId:U,returned:ChipCount[],issued:ChipCount[] |
| CHIP_STOCK_CHANGE | versionId:U,action:StockAction,counts:StockMovementCount[],reason:T |
| CASH_SHORTAGE_REPLENISH | controlId:U,amountCents:P,reason:T |
| CASH_CONTROL_RESOLVE | controlId:U,cause:CR08,reason:T,amountCents:P,evidence:CashControlEvidenceInput (wyłącznie fizyczny OperationPayload; publiczne polecenie ma rozłączny stage wg 64, ewidencyjne i końcowe bez OperationIntent) |
| CHIP_CONTROL_RESOLVE | inventoryId:U,reason:T |
Dwa ostatnie warianty są technicznym użyciem istniejących poleceń tylko gdy już dopuszczony rzeczywisty fizyczny skutek: CR08 udokumentowany zwrot zidentyfikowanych środków obcych (19 I), nie wypłata z rezerwy i nie fikcyjny gracz; CHIP_CONTROL_RESOLVE wyłącznie dozwolona rzeczywista czynność uzgodnienia z 19 i DEC-550, nie dowolny ruch. Jeżeli istniejący intent jest nierozliczony, dodatkowy krok należy do niego, a nie do nowego intentu. Potwierdzony wcześniejszy przepływ z 19 F/G albo wcześniejsza rzeczywista wymiana z 19 nie wymaga ponownego fizycznego wykonania; ewidencyjna ścieżka rozliczenia musi zachować udokumentowane fakty i zależności, brak nowego PREPARED dla przeszłego działania. Nie utożsamiać braku intentu z brakiem dowodu. Techniczny sposób dowodu przypisania przeszłej operacji kasowej spoza finansowania w §5; brak podstawy blokuje.
StartPlanRef={kind:FIRST,startExecutionPlan:StartExecutionPlanV1}|{kind:CONTINUATION,firstIntentId:U,firstPlanHash:H}, 58. Pełna macierz i oryginalny input niezmienne. Pozostałe typy 41,54,55,58. W BUY_IN allocation równe planowi, nie nowy solver; tylko wiersz danego uczestnika jest skutkiem. REBUY source=RESERVE => brak planowanego cash in, D=0; CASH => nie zużywać rezerwy. Wypłata poza grą. GAME_SETTLEMENT/CANCELLATION/REMOVE odnoszą się do rzeczywistego zbioru skutecznych fundingId, zwrot nie wyższy niż pozostała udokumentowana gotówka, KEEP bez wypłaty. Korekta nie zmienia uczestników/nominałów ani nie wydaje ponownie żetonów. Wymiana równowartościowa, stock według 58 §4. Uzupełnienie niedoboru bez księgowania.

## 2. Niezmienny plan i dowody
CommonPlan={cashBeforeCents:M,accountBalances:[{accountId:U,balanceCents:M}],stock:[{colorId:U,chipSetVersionId:U,bucket:AVAILABLE|IN_GAME|DISABLED|MISSING,quantity:N}],transactions:PlannedTransaction[],movements:PlannedMovement[],fundingIds:U[],closingFundingIds:U[]}.
PlannedTransaction={transactionId:U,type:LedgerTransactionType,sessionId:U?,playerId:U?,revisionId:U?,reversalOf:U?,correctionBatchId:U?,cashEffectType:NONE|CASH_IN|CASH_OUT|RECORD_CORRECTION,reason:T?,idempotencyKey:K,entries:[{entryId:U,accountId:U,signedAmountCents:S,lineNumber:N}]}.
PlannedMovement={movementId:U,movementPlanId:U?,movementKey:K,operationId:U,type:ChipMovementType,sessionId:U?,playerId:U?,transactionId:U?,chipColorId:U,chipSetVersionId:U,quantity:P,denominationCents:P,source:MovementEndpoint,destination:MovementEndpoint,reversalOf:U?,reason:T?}.
LedgerTransactionType wg 59 §1.1; ChipMovementType 16 nazw wg 58. Rzeczywiste pola zatwierdzonego rekordu (timestamp, revision, sequence) generować w commicie, nie udawać że są znane w PREPARED. PlannedTransaction entries >=2, nonzero, Wn=Ma, unikalne ID i lineNumber; accountBalances i stock obejmują wszystkie dotknięte klucze i rzeczywiste wartości odniesienia, nie pełną kopię bazy. Stock stan fizycznej ewidencji po colorId; wersja określa nominał i nie tworzy osobnego zapasu. PlannedMovement movementPlanId odnosi się do fizycznego planu 46, null tylko dla ewidencyjnego ruchu bez nowego fizycznego skutku. Dla pełnej realizacji planowane pozycje i ruchy dokładnie zgodne z 13/15/19/47/48, plan wartości brutto (nie sumy zastępujące właściciela), wartości skutków wyliczyć z tych samych wzorców co commit. Dla części/recovery nie mutować pierwotnego planu: obliczyć dopuszczalny terminalny skutek z wybranych faktów i istniejących wzorców; nowe rekordy częściowego rozliczenia mają własne rzeczywiste ID i deterministyczne klucze podrzędne komendy terminalnej. Nie zużywać zarezerwowanego ID na inny skutek; brak zapisu niewykonanego planowanego rekordu nie jest brakującym FK. Ponowny fizyczny krok wymaga osobnego trwałego RecoveryStep.plan wg 46, nigdy samodzielny replay. planHash domena OPERATION_PLAN, kanoniczny obiekt {operationType,sessionId,playerId,amountCents,plan,payload} (JCS; bez zmiennych rewizji, timestampów zatwierdzenia, obserwacji, statusu i efektów terminalnych); obejmuje wszystkie zarezerwowane ID i stan odniesienia. Pole plan:PhysicalEffectPlan z 46, wartości cashIn/out i cashMovements, chipMovements dokładne i sumowane. commandHash niezależny DEC-527. 
Rozdział cash plan per player/funding/owner, cash assignments i kompensacje 47/48/49, wszystkie wybrane fakty zużyte dokładnie raz. Settlement nie jest wypłatą gotówki, exchange nie jest finansowaniem, NON_LEDGER tylko 19 H/I. Brak przypisania blokuje. PlannedMovement nie jest źródłem salda, fakty nie są księgą.

## 3. Rekord operationIntents — komplet pól
{id:U,idempotencyKey:K,planHash:H,operationType:OperationType,sessionId:U?,playerId:U?,status:IntentStatus,expectedBusinessRevision:N,intentRevision:P,dataGenerationId:U,authorityEpoch:N,amountCents:M?,plan:PhysicalEffectPlan,payload:OperationPayload,observations:PhysicalObservation[],recoverySteps:RecoveryStep[],selectedObservations:SelectedObservation[],resolutionEvidence:ResolutionEvidence?,committedTransactionIds:U[],committedMovementIds:U[],terminalFundingEvents:FundingEvent[],fundingClosures:FundingClosure[],resolutionType:RecoveryResolution?,resolutionReason:T?,createdAt:UTC,confirmedAt:UTC?,resolvedAt:UTC?}; dodatkowy sparse activeSlot=ACTIVE iff nieterminalny. OperationType dokładnie 12 wierszy §1; IntentStatus sześć z 19; RecoveryResolution COMMIT_FULL/COMMIT_PARTIAL/CANCEL_NO_NET_EFFECT z 41. cashBeforeCents w payload.planData, nie alias na top-level. Nie przyjmować payloadHash ani starych planned/actual pól. Indeksy 21 zachowane. amountCents tylko gdy kwota ma jedno znaczenie domenowe, inaczej null; nie domyślnie zero. 
PREPARED: brak terminalnego evidence, listy committed/funding puste, resolvedAt=null. PHYSICAL_CONFIRMED: znany pełny skutek i jawny zgodny wybór, confirmedAt rzeczywiste potwierdzenie; restart nie daje prawa ponowienia. RECOVERY_REQUIRED: częściowy/nieznany/sprzeczny skutek albo przerwanie, utrzymywać blokadę, confirmedAt może wskazywać wcześniejsze potwierdzenie, nie dowód aktualności. COMMITTED/CANCELLED/RESOLVED_PARTIAL: evidence nie-null, resolvedAt i resolutionType zgodne, brak activeSlot, immutable; CANCELLED bez netto i bez nowych skutecznych fundingów, przy obowiązkowym zapisie brutto stosować właściwe wzorce 19, nie fałszować statusu. Wybrane obserwacje 59 §1.2; resolutionEvidence 47 + CashSourceAllocation[] z 48; cashAssignments LEDGER.entryId, nie cashEntryId (tylko CashSourceAllocation.cashEntryId). Evidence listy skutków identyczne z committed*. FundingClosure wg 58. Dla restore zachować pierwotną dataGenerationId/authorityEpoch oraz plan/hash; uprawnienie do wznowienia wynika z rzeczywistego INTENT_RECOVERY_AUTHORIZED w docelowej generacji i aktualnego ROOT/CAS, nie modyfikować historii planu. Dokładna atomowa ścieżka autoryzacji i odtwarzanie wyniku FINAL-03.
RecoveryStep={stepId:U,version:1,sequence:P,action:FINISH|REVERSE_PHYSICAL,status:PREPARED|PHYSICAL_CONFIRMED|RECOVERY_REQUIRED|CANCELLED,plannedEffect:PhysicalEffectPlan,observations:PhysicalObservation[],createdAt:UTC,confirmedAt:UTC?,reason:T}; sequence rosnąca w intencie, brak duplikatów. Plan wymagany także po anulowaniu; known facts i jawne potwierdzenie, UNKNOWN utrzymuje RECOVERY_REQUIRED, CANCELLED wyłącznie przy ustaleniu braku nierozliczonego skutku kroku, brutto zachowane. Nie rozpoczynać drugiego nieuzgodnionego kroku. Observations append-only, zakres ORIGINAL/STEP i identyfikatory wg 46/59. Nie zakładać wykonania po restarcie.
 
## 4. Kontrole — ścisłe rekordy
ControlTrigger wg 41: INITIALIZATION,BEFORE_GAME,AFTER_GAME,MANUAL,AFTER_INTERRUPTION,CORRECTION,RESTORE,TRANSFER,CHIP_CONFIGURATION,COLOR_MISMATCH; ostatnie dwa tylko CHIP. Nie rozszerzać warunków obowiązkowości 19. Wspólny status PENDING/MATCHED/MISMATCH/RESOLVED: PENDING bez kompletnego aktualnego wyniku, MATCHED pierwsza pełna zgodność bez różnicy, MISMATCH niewyjaśniona różnica (także po ponownym liczeniu, jeśli przyczyna nieustalona), RESOLVED uprzednia różnica rzeczywiście wyjaśniona i końcowa zgodność. Nie odblokować na podstawie samego reason. Wybór tych samych czterech technicznych nazw dla CHIP nie dodaje stanu biznesowego. Kontrola zakończona iff MATCHED lub RESOLVED i terminalny timestamp, wszystkie wymagane dane znane. Zakończony rekord immutable; nowe liczenie = nowa kontrola. Aktualność nie jest statusem.
cashReconciliations={id:U,sessionId:U?,trigger:CashControlTrigger,businessRevision:N,dataGenerationId:U,expectedCashCents:M,actualCashCents:M?,differenceCents:S?,count:CashCount?,status:ControlStatus,causeCode:CR01..CR10?,reason:T?,resolutionType:CashResolutionType?,resolutionTransactionIds:U[],operationIntentIds:U[],resolutionEvidence:CashControlEvidenceBatch[],finalExpectedCashCents:M?,finalActualCashCents:M?,observations:CashObservation[],createdAt:UTC,resolvedAt:UTC?}.
CashCount TOTAL {kind:TOTAL,totalCents:M} lub DENOMINATIONS {kind:DENOMINATIONS,denominations:[{denominationCents:1|2|5|10|20|50|100|200|500|1000|2000|5000|10000|20000|50000,quantity:N}],totalCents:M}; pełne 15 nominałów, sumę przeliczyć. CashObservation wg 59 §1.1, count immutable, expected z tej chwili, difference=actual−expected. count/actual/difference na rekordzie oznaczają pierwsze pełne liczenie i zachowują pierwotną różnicę, późniejsze append-only; końcowe pola wyłącznie przy zakończeniu. denominationCounts wycofane na rzecz count, nie dwa aliasy. PENDING bez obserwacji null; po pierwszym liczeniu zachować wartości. causeCode/reason/resolutionType wymagane dla RESOLVED, MATCHED może mieć null, MISMATCH może mieć nieustaloną przyczynę CR10 albo null; CR10 nigdy RESOLVED. 
CashResolutionType=RECOUNT|INTENT_RECOVERY|RECONSTRUCT|REVERSE_AND_CORRECT|REVERSE_DUPLICATE|SHORTAGE_FOUND|SHORTAGE_REPLENISHED|FOREIGN_CASH_RETURNED. Zamknięta macierz: CR01 RECOUNT; CR02 INTENT_RECOVERY; CR03/04 RECONSTRUCT; CR05 REVERSE_AND_CORRECT; CR06 REVERSE_DUPLICATE; CR07 SHORTAGE_FOUND/SHORTAGE_REPLENISHED; CR08 RECONSTRUCT/FOREIGN_CASH_RETURNED; CR09 RECONSTRUCT/INTENT_RECOVERY (wyłącznie gdy potwierdzone fakty, nie sam brak historii); CR10 brak terminalnego rozwiązania. Jeśli podczas dochodzenia wystąpi więcej przyczyn, nie udawać że jedna przyczyna dowodzi wszystkich: istniejący reason dokumentuje całość, referencje obejmują wszystkie legalne skutki, finalizacja wymaga rzeczywistego usunięcia wszystkich rozbieżności. Nie rozszerzać katalogu CR. 
chipInventories={id:U,chipSetId:U,chipSetVersionId:U,sessionId:U?,trigger:ControlTrigger,businessRevision:N,dataGenerationId:U,expectedCounts:InventoryColorCount[],actualCounts:InventoryColorCount[]?,differences:InventoryDifference[]?,finalCounts:InventoryColorCount[]?,status:ControlStatus,causeCodes:ChipControlCause[],reason:T?,movementIds:U[],operationIntentIds:U[],observations:InventoryObservation[],createdAt:UTC,completedAt:UTC?}.
InventoryColorCount,InventoryDifference,InventoryObservation wg 41/59; dla każdej obserwacji użyć dodatkowo expectedCounts:InventoryColorCount[] rzeczywistego stanu w chwili liczenia (inaczej po zmianie ewidencji nie można zweryfikować różnicy); dokładne signed różnice recompute. Właściwa wersja i wszystkie kolory pozostające w ewidencji fizycznej (także nieaktywne z niezerowym zapasem oraz wszystkie aktywne z zerami); nie sumować stanów różnych wersji. Brak klasyfikacji automatycznej do MISSING; pole missing stan ewidencyjny potwierdzonej utraty, nie fizyczne znalezione sztuki. Pierwsze actualCounts i differences zachowane; finalCounts z końcowego zgodnego liczenia, expected z końcowej obserwacji = finalCounts. ChipControlCause=COUNT_ERROR|INTERRUPTED_OPERATION|UNRECORDED_EXCHANGE|CONFIRMED_LOSS|FOUND|DAMAGED|RESTORED|STOCK_ADDED|STOCK_REMOVED|RECORD_ERROR|UNKNOWN. Techniczne nazwy odpowiadają 19 i DEC-550; tablica unikalna, nie tworzy nowych procedur. COUNT_ERROR wymaga ponownego pełnego liczenia, INTERRUPTED_OPERATION zgodnego terminalnego intentu; UNRECORDED_EXCHANGE udokumentowanej równej wartości i obu kierunków, LOSS/FOUND/DAMAGED/RESTORED/ADD/REMOVE rzeczywistych ruchów właściwego typu 58, RECORD_ERROR legalnego REVERSAL/INVENTORY_ADJUSTMENT. UNKNOWN nie pozwala zakończyć (po ustaleniu rzeczywistej przyczyny zastąpić w bieżącym causeCodes, zachować opis i wcześniejsze obserwacje/audyt). Nie zakładać możliwości STOCK_REMOVE z MISSING albo IN_GAME. 
Zgodność w momencie kontroli: dataGenerationId zapisany przy rozpoczęciu; po restore historyczna kontrola zachowana, lecz nigdy aktualna dla nowej generacji. Przed finalizacją i użyciem kontroli porównać bieżącą księgę/ilości/wersję oraz rzeczywiste skutki od ostatniego liczenia, CAS. Samo równe saldo nie dowodzi braku późniejszego przepływu. Wymagany dowód kolejności z istniejących businessRevision i audytu; końcowe liczenie i terminalny audit identyfikują aktualną granicę, nie używać timestamp jako CAS. Zmiany tylko technicznego locka nie unieważniają kontroli, jeśli brak zmian odpowiednich skutków fizycznych. Dokładny algorytm aktualności kontroli dla wszystkich branchy FINAL-03.
 
## 5. Granica dowodu przeszłej operacji kasowej
19 F/G/I, CR03/04/05/06/08/09 wymagają dowodu rzeczywistego właściciela, kwoty i podstawy, nie fikcyjnego intentu. DEC-542 zatwierdza MANUAL HISTORICAL_RESULT i FUNDING_RECONSTRUCTION, ale nie rozstrzyga osobnego ścisłego typu ręcznego dowodu pominiętej wypłaty lub środków obcych poza finansowaniem. Istniejące reason/obserwacje i rzeczywiste referencje z 19 są zachowane; gdy nie pozwalają jednoznacznie ustalić tych faktów, nie commitować i nie konstruować FundingEvent dla wypłaty. Nie uznawać tej granicy za nową funkcjonalność ani automatycznie rozszerzać DEC-542. W FINAL-03 sprawdzić, czy istniejące powiązania cash control i audytu dają kompletny dowód każdego zatwierdzonego wzorca, w przeciwnym razie wskazać wąskie rozstrzygnięcie właściciela. 
Wynik: ścisłe deklaracje OperationPayload (12 wariantów) i operationIntents, statusy i typy kontroli zapisane; nie jest to dowód semantyczny wszystkich ścieżek, pozostałości §5 i FINAL-03/04. Bez nowych tabel/poleceń/akcji audytu, bez kodu/testów. GAP-001/002/011 OPEN.

FINAL-03: obserwacje kontroli z bieżącą generacją i rewizjami, autoryzacja po restore, zakres dowodów i pozostałe blokery [62 §3–5](62-final-03-atomic-write-and-recovery-contracts.md); nie używać starych obserwacji jako automatycznego uprawnienia.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


FINAL-05: [67](67-final-05-semantic-close.md) — ścisły projekt wejścia DEC-553, macierz i rachunek parametryczny; pełna walidacja nadal OPEN. G1 BLOCKED.


---

### Źródło 61-final-02-root-history-and-backup-contracts

# 61 — FINAL-02-CLOSE: ROOT/LOCAL, historia, backup, transfer i wersje
2026-12-02; baza b92bee6f1dd32488bb31da3ac0652872d8758d74. Wyłącznie specyfikacja. DEC-455–500,518,525–550 oraz 30/31/44/50/55/58/60 obowiązują. 21 i 25 wskazują niniejsze ścisłe typy; wcześniejsze sprzeczne projekty 22/27/34/42/59 nie są alternatywnymi schematami Home. U UUIDv4,N safe integer >=0,P dodatni safe integer,M nieujemne grosze safe integer,S signed safe integer,H lowercase SHA256,UTC ISO,K ASCII 1..256,T uzasadnienie 1..2000,Name z 21,Date rzeczywista YYYY-MM-DD,V SemVer,? null. Strict, bez coercion, brak nieznanych pól; sparse wyjątki wg 44 i 60. Bez nowych tabel, komend, akcji audytu, funkcjonalności i testów. G1 BLOCKED.

## 1. AuthorityContext, ROOT i LOCAL
AuthorityContext={databaseId:U?,installationId:U,dataGenerationId:U?,authorityEpoch:N,authorityStatus:UNASSIGNED|ACTIVE|TRANSFER_PENDING|RECOVERY_PENDING|RETIRED,transferId:U?,environment:TEST|PROD,recoveryAuthorityBinding:RecoveryAuthorityBinding?}. RecoveryAuthorityBinding ścisła unia 58 §2. UNASSIGNED: databaseId/generation/transferId/recoveryAuthorityBinding=null, epoch=0; pozostałe: databaseId/generation wymagane. ACTIVE i RETIRED nie mają aktywnego recoveryAuthorityBinding; TRANSFER_PENDING/RETIRED wymagają transferId. ACTIVE może zachować rzeczywiste historyczne transferId po aktywacji; anulowanie transferu czyści bieżące transferId, historia w deviceTransfers. RECOVERY_PENDING: binding wymagany, generation zgodna z binding, dla RESTORE transferId=null, dla PLANNED_TRANSFER/EMERGENCY identyczny transferId. Nie importować uprawnień z kopii. 
TransitionBinding={transitionId:U,kind:INITIALIZE|RESTORE|TRANSFER_LOCK|RETIRE|TRANSFER_CANCEL|ACTIVATE|EMERGENCY,commandId:U,commandKey:K,commandHash:H,from:AuthorityContext,to:AuthorityContext,sourceBackupId:U?,frozenChecksum:H?,acceptedLocalRevision:P?,protectedBranch:ProtectedBranch?,createdAt:UTC}. acceptedLocalRevision wymagane wyłącznie pre-main bootstrap 50. ProtectedBranch={backupId:U,databaseId:U,sourceInstallationId:U,dataGenerationId:U,environment:TEST|PROD,schemaVersion:P,businessRevision:N,recoveryRevision:N,checksum:H}. Właściwa zweryfikowana ochrona poprzedniej poprawnej gałęzi wg 30/57, sprawdzona przed blokadą; null tylko gdy procedura nie wymaga poprzedniej poprawnej gałęzi (np. bootstrap, jawne recovery uszkodzonej bazy według 30, planowany transfer korzystający z własnego frozen proof). Nie fałszować aktualności po zmianie R: wykazać wyłącznie zmiany tego samego protokołu, FINAL-03. sourceBackupId i frozenChecksum dotyczą rzeczywistego artefaktu używanego przez przejście; oba null jeśli nie dotyczy, dla RESTORE/EMERGENCY oba wymagane; TRANSFER_LOCK przed zamrożeniem oba null; RETIRE/ACTIVATE oba wymagane. TRANSFER_CANCEL może mieć oba null przed zamrożeniem, w innym przypadku oba rzeczywiste. Hash żądania nie obejmuje danych generowanych dopiero przez koordynator, ale wiąże jego wejście; binding immutable i identyczny między main/local. Identyczność from/to, środowisko, właściwe przejścia 39/44/50/58; target generation rezerwowana raz.
SafetyGates={cashCheckRequired:boolean,chipInventoryRequired:boolean,locks:SafetyLock[]}. SafetyLock={lock:Lock,reason:T,activatedAt:UTC}; Lock dokładnie CASH_PENDING/RECOVERY_REQUIRED/CASH_MISMATCH/DATA_INVALID/READ_ONLY/RESTORING/UPDATING/MIGRATING wg 28; maks. jeden na typ, bez dodatkowego stanu gry. NORMAL/SAVING wyłącznie stan wykonawczy, nie trwała blokada. Chip mismatch nie jest nowym Lock: wynika z nierozwiązanej inwentaryzacji, chipInventoryRequired i DEC-111/534; nigdy nie odblokować na podstawie flagi przy sprzecznych faktach. DATA_INVALID jeśli nie można zapisać bezpiecznie jest również stanem runtime; nie wymaga fikcyjnego zapisu w uszkodzonej bazie. Zmiana trwałego locka B, lease T, nie używać timestamp jako CAS. Blokada transition odrębna od locks i nie jest usuwana przy zwykłym uzgodnieniu; FINAL usuwa wyłącznie własną blokadę. 
ROOT pełny ścisły rekord:
{id:ROOT,databaseId:U,installationId:U,dataGenerationId:U,schemaVersion:P,appVersion:V,businessRevision:N,technicalRevision:N,recoveryRevision:N,initializationMarker:INITIALIZED,environment:TEST|PROD,authorityEpoch:N,authorityStatus:ACTIVE|TRANSFER_PENDING|RECOVERY_PENDING|RETIRED,transferId:U?,recoveryAuthorityBinding:RecoveryAuthorityBinding?,activeGameId:U?,activeDraftId:U?,activeOperationIntentId:U?,nextGameNumber:P,safetyGates:SafetyGates,writerFencingToken:N,lease:WriterLease?,transition:RootTransition?,pendingMigrationId:U?,lastRestoreId:U?,lastWrite:LastWrite?,activatedAt:UTC?,lastTransferAt:UTC?,lastBusinessCommitAt:UTC?,lastTechnicalCommitAt:UTC?,createdAt:UTC}.
WriterLease={ownerId:U,fencingToken:N,expiresAt:UTC}; gdy lease obecny fence=writerFencingToken, po release fence zachowany. RootTransition={binding:TransitionBinding,phase:PREPARED|MAIN_COMMITTED}; activeTransitionId pochodny, nie duplikować. LastWrite wg 42. cashCheckRequired/chipInventoryRequired wyłącznie wewnątrz safetyGates, nie dwa aliasy. INITIALIZED oznacza faktyczne istnienie pierwszego main, nie FINAL i nie ACTIVE; pusty main bez ROOT, DEC-541. ActiveGameId wskazuje bieżącą operacyjną grę w PREPARATION/IN_PROGRESS/COUNTING albo ostatnią COMPLETED tylko gdy stan UI/domeny jeszcze COMPLETED; CORRECTION gdy zgodny draft CORRECTION i gra COMPLETED. READY gdy brak aktywnej gry/szkicu; historyczna gra nie staje się activeGameId. activeDraftId wskazuje istniejące gameDrafts.draftId, status i gameId zgodne; activeOperationIntentId i sparse activeSlot zgodne DBI-11/28. ROOT nie przechowuje sald ani solvera. pendingMigrationId wskazuje istniejący rekord procesu migracji, null poza nim; lastRestoreId rzeczywisty restoreId w audycie tej gałęzi, nie dowód aktualności. Nie przywracać fingerprint/hash chain. 
InstallationAuthorityRecordV1={recordVersion:1,context:AuthorityContext,revision:P,transition:TransitionBinding?,lastCompletedTransitionId:U?,retiredTransferId:U?,retiredBackupId:U?,retiredChecksum:H?}. Jedyny rekord lokalnego uprawnienia poza 19 tabelami i backupem; brak rekordu to ABSENT, nie UNASSIGNED z rewizją 0. RETIRED wymaga spójnej trójki artefaktu; retained retired fields wolno zachować przy jawnym awaryjnym przejęciu jako historyczny ślad, nie zwykły restore; trójka zawsze kompletna albo cała null. Po przejściu 4 lastCompletedTransitionId=transitionId, transition=null. Wznowienie wg 39/44/50: tylko zgodne trwałe pary stanów i wspólny Web Lock, CAS obu kontekstów i local.revision, nie zgadywać na podstawie zegara. Fencing chroni main, nie zastępuje Web Lock. Local recordVersion nie jest wersją DB; nieznana blokuje. 
ROOT delta 63: appProcess:AppProcessBinding? i activeBuild:BuildIdentity (appVersion zgodne), nie importować uprawnień procesu SW. pendingMigrationId i ścisły proces 63 §2; ochrona plików 63 §1.
## 2. Backup projection i restore
HomeSnapshotV1 nagłówek i dokładne 19 tablic wg 30. metadata zawiera dokładnie jeden rekord RootBackupProjection = ROOT bez lease i writerFencingToken (wykonawcze wykluczenia 30), reszta ścisła; business/technical/recoveryRevision, blokady, transition, pendingMigrationId i lastWrite zachowane jako stan źródła, nie jako uprawnienia celu. Backup przy trwającym transition/migracji wyłącznie w dopuszczonym protokole (np. zamrożony TRANSFER po FINAL TRANSFER_LOCK); nie uznać innego niezakończonego procesu za zwykłą poprawną kopię. Staging weryfikuje pełną projekcję i źródłowy kontekst, nie wymagając lease. W docelowym ROOT podczas atomowej wymiany: zachować databaseId źródła, schemaVersion po dopuszczonej migracji, środowisko, business/recovery/technicalRevision źródła z inkrementacją commita wg 39, nextGameNumber i spójne activeGameId/activeDraftId/activeOperationIntentId; nadać nową dataGenerationId, installationId celu, authorityEpoch zgodnie z binding, status RECOVERY_PENDING, transferId/recoveryAuthorityBinding wg 58, nowy transition MAIN_COMMITTED, lease=null i nowy fence=0 w nowej generacji (następny lease +1); zachować trwałe domenowe blokady nierozwiązanych skutków, wymusić cashCheckRequired/chipInventoryRequired=true. Nie kopiować źródłowej blokady wykonawczej RESTORING/UPDATING/MIGRATING/READ_ONLY jako uprawnienia ani kończyć źródłowego procesu na celu; jeśli źródło ma niezakończone przejście wymagające tych stanów, odrzucić zwykłą kopię do czasu rozpoznania właściwej procedury. Nie usuwać DATA_INVALID przez samą zmianę pól: pełne V6 przed przyjęciem poprawnej kopii. pendingMigrationId=null wyłącznie po prawidłowym zakończeniu staging, lastRestoreId=nowy restoreId, lastWrite=null we wszystkich przenoszonych slots (metadata/gameDrafts/settings), nie zmieniać treści historycznych audytów, zamiarów, migawki gry ani hashy ich planu; aktualne appVersion zgodnego builda, activatedAt=null przed ACTIVATE, lastTransferAt rzeczywiste w przypadku transferu, timestamps rzeczywiste. Zachować ślad źródłowej generacji w audycie i rekordach; brak fikcyjnego powtórnego zapisu księgi. Autoryzacja intentu z innej generacji jawna i oddzielna wg 60. lastWrite nie stanowi dowodu z innej generacji. 
Rozgraniczenie: source V6 przed importem sprawdza provenance i historyczne receipt względem ich zachowanej gałęzi; docelowe nowe rekordy muszą mieć nową generację. Nie przepisywać wszystkich dataGenerationId w całej historii. Brak pliku poprzedniej kopii nie unieważnia historycznej referencji do artefaktu, lecz nie wolno użyć jej jako dowodu aktualnego zabezpieczenia. Dokładne przejścia procesu migracji i APP_UPDATE/ROLLBACK z bindingiem procesu (w tym awarie między SW i ROOT) pozostają FINAL-03; nie deklarować, że pole pendingMigrationId samo wystarcza do dowodu.

## 3. Historyczna migawka i inicjalizacja
GameSnapshotV1 ścisła unia po origin=OPERATIONAL|HISTORICAL. Wspólne pola:
{snapshotSchemaVersion:1,gameId:U,sessionId:U,gameNumber:P,gameDate:Date,origin,chipSet:ChipSetSnapshot?,startingLimitCents:M?,participants:ParticipantResult[],fundingEvents:FundingEvent[]?,totals:GameTotals,verification:GameVerification,ledgerTransactionIds:U[],chipMovementIds:U[],startedAt:UTC?,completedAt:UTC?}. ChipSetSnapshot={chipSetId:U,chipSetVersionId:U,configurationHash:H,colors:ColorDefinition[]} wg 59. 
ParticipantResult wspólne pola {playerId:U,playerNameSnapshot:Name,openingContributionCents:M?,rebuyContributionCents:M?,totalContributionCents:M?,openingCashReceivedCents:M?,openingCarryCents:M?,rebuyCount:N?,finalChips:ChipCount[]?,finalValueCents:M?,netResultCents:S?,dataCompleteness:DataCompleteness}. DataCompleteness siedem boolean openingKnown,rebuyKnown,totalContributionKnown,finalValueKnown,finalChipsKnown,netResultKnown,fundingDetailsKnown. GameTotals={participantCount:N,openingContributionCents:M?,rebuyContributionCents:M?,totalContributionCents:M?,finalValueCents:M?,netResultCents:S?,rebuyCount:N?}. GameVerification={status:VERIFIED|UNVERIFIED|PENDING,source:OPERATIONAL_LEDGER|HISTORICAL_MANUAL,verifiedAt:UTC?,reason:T?,evidenceItems:EvidenceItemV1[]}; DEC-542 unia 54/55, bez aliasu evidenceReferences.
OPERATIONAL: chipSet,startingLimit,fundingEvents,startedAt,completedAt i wymagane kwoty uczestników/totals nie-null, wszystkie 7 flag true, 2..12 SELECTED, suma wyniku 0, pełna zgodność kolorów i księgi DEC-111/534. finalChips pełna zamrożona lista aktywnych kolorów; referencje do aktualnej rewizji/partii i wcześniejszych skutecznych fundingów, nie wszystkie historyczne odwrócone finansowania. verification VERIFIED/OPERATIONAL_LEDGER, rzeczywiste kontrole i dowody. 
HISTORICAL: każdy ParticipantResult dodatkowo dokładnie historicalBalances:{openingBalanceCents:S,closingBalanceCents:S}. Są to surowe ręcznie wprowadzone dane z 06, zachowane także gdy niezweryfikowane, a nie potwierdzenie semantyki. netResultCents = closing-opening (dokładne, bez overflow) tylko gdy ustalone jest znaczenie obu bilansów; status weryfikacji oddzielny. Jeżeli znaczenie nieustalone, zachować raw historicalBalances, netResultCents=null, netResultKnown=false i status nie VERIFIED; nie nadawać pozornej wiedzy przez odejmowanie nieporównywalnych kwot. Wartość deklarowaną można obliczyć informacyjnie z raw, nie używać jako znanego wyniku KPI. Wariant techniczny zapewnia trwałość danych wymaganych przez 06, nie fabrykuje wkładu. openingContribution/rebuyContribution/totalContribution/finalValue/rebuyCount tylko jeżeli faktycznie znane i udokumentowane wg DEC-542, inaczej null; openingCashReceived/Carry null gdy nieznane, nie wnioskować z bilansu. B+R=I, F-I=P tylko gdy wszystkie składniki znane. fundingEvents=null, finalChips=null, chipSet=null, startingLimitCents=null, startedAt/completedAt=null gdy brak udokumentowanych danych, nie kopiować z inicjalizacji; źródło 06 nie przewiduje wprowadzania historycznych nominałów, przyjąć null dla chipSet/finalChips i fundingDetailsKnown/finalChipsKnown=false w bootstrapie. ledgerTransactionIds/chipMovementIds=[] bez wyjątku. Historical uczestnicy unikalni i powiązani z rzeczywistymi graczami inicjalizacji; nie narzucać historycznej grze fikcyjnego limitu operacyjnych uczestników (2..12) bez źródła, limit rekordu/preflight zachowany. verifiedAt wymagane dla VERIFIED; dowody zgodne z każdym właściwym uczestnikiem i surowymi bilansami, jeśli różne sumy wymagane wyjaśnienie DEC-057, brak automatycznego uznania na podstawie sumy. UNVERIFIED/PENDING poza rankingiem finansowym, zgodnie z DEC-545 GKPI-15. Każdy agregat null jeśli brak choć jednego wymaganego składnika; participantCount znane; historyczna suma net nie musi być zero. 
HISTORICAL_GAME_RECORD: jeden opcjonalny HistoricalBootstrapRequest 58 §3, historyczna gałąź powyżej. Silnik wyprowadza derived values/flags/status i weryfikuje dane, nie tworzy operacyjnych kont puli ani ruchów. Pierwsza rewizja HISTORY/HISTORICAL według literalnego revisionType HISTORICAL w 21, revisionNumber=1, previousRevisionId=null, snapshotHash GAME_SNAPSHOT, reason zgodnie z inicjalizacją. Weryfikacja późniejsza (HISTORICAL_GAME_VERIFY) nowa immutable revisionType HISTORICAL z poprzednikiem, nie edytować źródłowych bilansów ani dopisywać gry; tylko zatwierdzone dowody 542 i wynik ich walidacji. Nie pozwalać na weryfikację jako ukrytą zmianę źródłowych kwot. Wspólny I2 zapis historii i rzeczywistego otwarcia, oddzielne receipt wg 58. Historii nie rejestrować w TEST w tym bootstrapie; brak importera v4.
## 4. backupHistory — pełny rekord i statusy
BackupHistoryRecord={id:U,backupType:LOCAL|EXTERNAL|TRANSFER,databaseId:U,sourceInstallationId:U,dataGenerationId:U,businessRevision:N,technicalRevision:N,recoveryRevision:N,schemaVersion:P,formatVersion:1,environment:TEST|PROD,checksum:H,fileSize:P,fileName:string?,protection:NONE|PASSWORD,status:GENERATED|EXPORTED|VERIFIED|FAILED,createdAt:UTC,exportedAt:UTC?,verifiedAt:UTC?,errorCode:DomainErrorCode?}. Brak encryptionType/fileChecksum/kluczy, salt/iv tylko w obudowie. fileName null lub bezpieczna nazwa bez ścieżki, P fileSize rzeczywisty rozmiar artefaktu UTF8 <=256 MiB, nie rozmiar samego payloadu; LOCAL zawsze NONE. checksum SHA256 dokładnych UTF8 payloadu, formatVersion=backupVersion. 
GENERATED: artefakt zamrożony i rzeczywiście zapisany w technicznym magazynie, brak potwierdzenia eksportu/weryfikacji. EXPORTED: faktyczny zakończony krok przekazania pliku systemowi; exportedAt wymagane, nie dowód zapisu na nośniku. VERIFIED: ponowny odczyt, integralność i V6; verifiedAt wymagane, exportedAt może być null dla LOCAL i dla już istniejącego zewnętrznego pliku zweryfikowanego ponownym odczytem; nie oznacza aktualności. FAILED: rzeczywisty błąd procedury dotyczący już zidentyfikowanego zamrożonego artefaktu, errorCode nie-null, zachować faktyczne wcześniejsze daty; przy błędzie przed powstaniem artefaktu nie tworzyć fikcyjnego checksum/fileSize, BACKUP_FAILED z backupId null lub rzeczywistym przydzielonym ID, brak wymogu rekordu artefaktu. Zgodnie z 38 nie używać niezwiązanego backupId. Udane statusy errorCode=null. Ponowna próba odczytu tego samego artefaktu może zweryfikować ten sam backupId tylko przy zgodnej tożsamości i checksum; nie zastępować innego pliku pod tym ID. Zmiana opakowania NONE->PASSWORD wymaga jednoznacznego powiązania faktycznego artefaktu: w historii rekord opisuje rzeczywiście wyeksportowany plik, lokalny rekord NONE pozostaje odrębny, nowy zewnętrzny snapshot z własnym ID zgodnie z 30 (zamrożonego TRANSFER nie zmieniać po RETIRED). Nie wymagać jednoczesnego magazynowania kilku różnych artefaktów pod jednym backupId. Jeżeli istniejące eksporty przewidują ponowne opakowanie tej samej kopii z tym samym ID, dokładna ścieżka identyfikacji artefaktu i statusu jest nierozstrzygnięta FINAL-03; nie udawać że checksum payloadu sam rozróżnia ciphertext.
Rotacja usuwa plik lokalny po zweryfikowaniu nowego, nie automatycznie zapis historii/audyt; brak piątego pliku przy większej liczbie rekordów nie oznacza błędu FK. Aktualność pod lock/CAS 30; re-read gdy konieczne, brak dostępu do pliku nie może dowodzić faktycznej możliwości restore. Indeksy 21 zachowane. 
## 5. deviceTransfers — pełny rekord i statusy
DeviceTransferRecord={id:U,databaseId:U,sourceInstallationId:U,targetInstallationId:U?,sourceEpoch:N,targetEpoch:N,backupId:U?,checksum:H?,transferType:PLANNED|EMERGENCY,status:PREPARING|RETIRED|EXPORTED|VERIFIED|RECOVERY_PENDING|ACTIVATED|CANCELLED,sourceBusinessRevision:N,sourceDataGenerationId:U,sourceRecoveryRevision:N,cashReconciliationId:U?,chipInventoryId:U?,createdAt:UTC,updatedAt:UTC,sourceRetiredAt:UTC?,activatedAt:UTC?,completedAt:UTC?,reason:T?}. Ujednolicić 31 type -> transferType zgodnie z 21, jeden literal, bez nonce/podpisów. targetEpoch z rzeczywistego zatwierdzonego binding, nie niższy od sourceEpoch; dokładny przyrost według 39/DEC-496, CAS, nie globalna blokada. targetInstallationId null na źródle, wymagany na celu. PLANNED:
- PREPARING: źródło TRANSFER_PENDING, targetInstallationId=null, kontrole aktywacji null; w frozen snapshot backupId/checksum oba null, identyfikacja przez backupId nagłówka i transferId ROOT. Nie samoreferencja checksum. Po zamrożeniu w bieżącym rekordzie oba rzeczywiste; frozen pliku nie modyfikować.
- RETIRED: źródło, oba identyfikatory artefaktu nie-null, sourceRetiredAt rzeczywista trwała emerytura main, zgodność local i FINAL dodatkowo weryfikowana przed eksportem; status main RETIRED nie jest sam w sobie dowodem FINAL.
- EXPORTED: po FINAL RETIRE i przekazaniu identycznego artefaktu, sourceRetiredAt i para artefaktu zachowane; VERIFIED po rzeczywistym readback tego pliku. Źródło nie udaje wiedzy o aktywacji celu.
- RECOVERY_PENDING: na celu po RESTORE TRANSFER, lokalny targetInstallationId, para artefaktu, sourceRetiredAt może być null (ręczne potwierdzenie nie dowodzi daty wycofania); kontrole mogą jeszcze nie istnieć. 
- ACTIVATED: targetInstallationId, oba controlId, activatedAt nie-null; completedAt po FINAL, stan main może mieć completedAt=null przed FINAL. Zwykłe finanse tylko po zgodności ROOT/LOCAL i zakończeniu transition.
- CANCELLED: wyłącznie źródło przed rozpoczęciem RETIRE, brak sourceRetiredAt/activatedAt, completedAt po FINAL, reason wymagany; ewentualny frozen proof historyczny, plik unieważniony do transferu.
EMERGENCY: tylko RECOVERY_PENDING/ACTIVATED w istniejącej procedurze 31, rzeczywisty backup i source context z artefaktu, targetInstallationId i reason wymagane; sourceRetiredAt może pozostać null, bez fikcyjnego wycofania. Identyfikator awaryjnego transferu rezerwowany raz w binding. Nie synchronizować rekordów między urządzeniami. STANDARD RESTORE nie tworzy deviceTransfers. Dla kontroli ID wyłącznie rzeczywiste rekordy w docelowej generacji. backupId w provenance nie jest obowiązkową FK do lokalnego backupHistory jeśli kopia pochodzi spoza bieżącej gałęzi; wymagany dowód rzeczywistego artefaktu w procedurze i ślad audytu, nie fikcyjny rekord. 
## 6. ContractName — zamknięta lista bram wersji
UNKNOWN_CONTRACT_VERSION tylko dla znanej ścisłej koperty i rzeczywiście odczytanej nieobsługiwanej wersji numerycznej N. Pole receivedVersion z 40 nie przyjmuje SemVer; nieobsługiwany build/solverVersion obsłużyć istniejącym VALIDATION_FAILED albo SOLVER_STALE_RESULT według kontekstu, bez sztucznego mapowania na integer. Nieznany dyskryminator lub typ pola -> VALIDATION_FAILED, nieznana wersja trwałego rekordu -> blokada bez resetu; brak wymaganej wersji to błąd schematu, nie zmyślone 0.
| ContractName | Pole |
|---|---|
| HomeBackupV1 | backupVersion |
| HomeSnapshotV1 | schemaVersion |
| RootRecord | schemaVersion |
| InstallationAuthorityRecordV1 | recordVersion |
| CommandEnvelopeV1 | contractVersion |
| CommandResultV1 | contractVersion |
| DomainErrorV1 | errorSchemaVersion |
| AuditEventV1 | eventSchemaVersion |
| GameSnapshotV1 | snapshotSchemaVersion |
| MigrationDescriptorV1 | descriptorVersion |
| MigrationValidationResultV1 | validationVersion |
| SolverInputV1 | contractVersion |
| SolverResultV1 | contractVersion |
| SolverProtocolV1 | protocolVersion |
| SolverWorkUnit | workUnitVersion |
| CheckpointV1 | checkpointVersion |
| StatisticsExportV1 | exportFormatVersion |
| StatisticsDefinition | statisticsDefinitionVersion |
| PreparationDraft | payloadSchemaVersion |
| CountingDraft | payloadSchemaVersion |
| CorrectionDraft | payloadSchemaVersion |
| SettingValue | valueSchemaVersion |
| StartExecutionPlanV1 | version |
| RecoveryStep | version |
24 zamknięte nazwy bram, SolverWorkUnit/StatisticsDefinition wyodrębnione dla jednoznacznej diagnostyki odrębnych wersji numerycznych. RootRecord i HomeSnapshotV1 rozróżniają DB i zewnętrzną projekcję. OperationPayload bez niezależnej wersji, walidowany przez schemat operationIntents/ROOT.schemaVersion; RecoveryStep ma literal 1, nie wersję zmiany statusu. AcceptedAllocationV1, FundingEvent, EvidenceItemV1, ResolutionEvidence, TransitionBinding, receipt itd. bez własnej jawnej wersji, wersjonowane przez rodzica. BackupHistory.formatVersion kontrola HomeBackupV1, gameRevisions.snapshotSchemaVersion zgodna z GameSnapshotV1; nie tworzyć dodatkowych aliasów. Nie przywracać wycofanych formatów podpisanych i hashy. CapacityPreflightV1 jest wewnętrzną projekcją bez pola wersji w 39, nie samodzielna brama. Jeśli późniejszy przegląd ujawni rzeczywiste pole wersji nie ujęte w katalogu, nie uznać nieznanej nazwy za akceptowaną i skorygować specyfikację przed implementacją.
## 7. Status FINAL-02
60 i 61 ustanawiają ścisłe deklaracje żądanych rodzin typów, aktualizacje w 21/25/30/31/34/40/06/58/59/44. Nie ma jeszcze pełnego dowodu semantycznego: w szczególności 60 §5 (dowód przeszłej operacji kasowej), ścieżka opakowań i identyfikacji artefaktu §4, rzeczywisty lifecycle migracji/PWA, kontrola aktualności i odtwarzanie RECOVERY_REQUIRED, spójność CSV/fixtures oraz pojemność. FINAL-02: główne deklaracje opracowane, pozostaje kontrola powiązań w FINAL-03 i konkretna decyzja, jeśli dowody nie wystarczą. Nie oznaczać GAP-001/002/011 CLOSED. Techniczne nazwy statusów, pól i katalogu ContractName są konwencjami na podstawie istniejących decyzji, bez rozszerzenia zasad biznesowych. Testów nie wykonano. 550 decyzji, 19 tabel, 56 poleceń, 24 typy/86 akcji, 23 błędy, 596 aktywnych ID +28 wariantów. G1 BLOCKED.

FINAL-03: aktualność kontroli i autoryzacja zamiarów po restore wg [62 §3–4](62-final-03-atomic-write-and-recovery-contracts.md). Procesy techniczne i tożsamość backupu wg 63.

FINAL-03-CLOSE: [62](62-final-03-atomic-write-and-recovery-contracts.md) oraz [63](63-final-03-technical-process-contracts.md) — aktualna macierz i procesy techniczne, jawne blokery semantyki dowodów i nieudanych procesów. GAP-001/002/011 OPEN, G1 BLOCKED; bez implementacji.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.

DEC-551–552 APPROVED; [64](64-final-03-approved-cash-and-process-contracts.md) oraz [65](65-final-04-capacity-proof.md) — aktualny kontrakt, dokładny rachunek pojemności i warunkowy dowód zachowania rezerwy. Wąski pozostały konflikt aktywnego pominiętego finansowania bez intentu/rewizji (§7 w 65), nie rozszerzać decyzji samodzielnie. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


---

### Źródło 63-final-03-technical-process-contracts

# 63 — FINAL-03-CLOSE: pliki, migracja, aktualizacja i rollback
2026-12-02; baza 7f705a905f01258cbc7aa7a1a1e8d9f0a60474b7. Wyłącznie specyfikacja. DEC-525–550 zatwierdzone. 62 — macierz 56 poleceń, 60/61 — ścisłe typy z niniejszymi deltami. Żadna operacja nie zostaje rozszerzona na nowy stan gry. Nie dodawać tabel, poleceń, akcji audytu, kodów błędów ani testów. G1 BLOCKED.

## 1. Backup — tożsamość i rzeczywiste etapy
Rozdzielić snapshot (backupId w HomeSnapshotV1, checksum jego dokładnego payloadu) od pliku (dokładne zamrożone bajty). Checksum nie identyfikuje różnych obudów PASSWORD tego samego payloadu; nie dowodzi identyczności szyfrogramu ani autentyczności NONE. Normatywna techniczna reguła 30/61: zwykły nowy eksport wybiera ochronę przed wygenerowaniem artefaktu, ma własny backupId w nagłówku i własny rekord backupHistory; lokalna kopia NONE to odrębny artefakt, nie zmieniać jej rekordu na PASSWORD. Ponowienie eksportu tego samego artefaktu używa tych samych dokładnych bajtów, nie nowej soli/IV ani regeneracji pod tym samym ID. Jawny wybór nowego eksportu tworzy nowe ID i nową migawkę zgodnego aktualnego stanu, nie ukryte opakowanie starego pliku. Zasada nie odbiera możliwości restore lokalnej kopii; przy zwykłym eksporcie nie twierdzić, że przekształcenie starej kopii jest nową aktualną kopią. Dla TRANSFER od początku wybór ochrony, zamrożony dokładny plik zachowany aż do zakończenia i możliwości powtórnego eksportu; po RETIRED zakaz regeneracji. Nie wprowadzać fileChecksum ani hash chain. Gdy nie ma oryginalnego artefaktu i operator przedstawia plik o tym samym backupId/checksum, samo dopasowanie payloadu wystarczy do zwykłego RESTORE po V6, ale nie jest dowodem identyczności zamrożonego transferu przy jego wydawaniu. Weryfikacja transferu na celu nadal 31/46 (payload, provenance, ręczne potwierdzenie, brak globalnej gwarancji).

Techniczny magazyn istniejących lokalnych snapshotów i zamrożonego pliku, poza 19 tabelami: ArtifactRecord={backupId:U,databaseId:U,dataGenerationId:U,sourceInstallationId:U,environment:TEST|PROD,businessRevision:N,recoveryRevision:N,schemaVersion:P,checksum:H,protection:NONE|PASSWORD,backupType:LOCAL|EXTERNAL|TRANSFER,fileSize:P,createdAt:UTC,bytes:Blob}. bytes są dokładnym niezmiennym artefaktem (nie JSON w HomeSnapshotV1, nie przechowywać hasła/klucza). Pojedynczy atomowy zapis technicznego rekordu z jego bytes i odczyt zwrotny przed main GENERATED; sprawdzić fileSize, format, checksum wewnętrzny i rzeczywistą V6. PASSWORD klucz wyłącznie w RAM; po utracie procesu operator ponownie podaje hasło do faktycznego odczytu, nigdy nie odtwarzać go z bindingu. Temporary external export używa tego samego istniejącego magazynu technicznego, tylko do ukończenia procedury; wliczyć jego pełne bytes do quota/preflight i nie liczyć jako dodatkowej poprawnej lokalnej kopii. Nie utrzymywać dowolnej retencji zewnętrznych plików w aplikacji.
BACKUP_RECORD jest wyłącznie poleceniem koordynatora po rzeczywistym etapie, nie deklaracją UI; każdy etap odrębny commandId/key i jeden STANDARD receipt. Deterministyczna tożsamość logicznego etapu per backupId/action, dla realnej kolejnej próby odczytu/eksportu nowy jawny commandId; identyczny retry nie otwiera ponownie pickera. W main CAS kontekstu i rzeczywistego statusu artefaktu, nie żądać aktualności B/R dla samej historycznej rejestracji, lecz aktualność obowiązkowej kopii przed dalszym skutkiem. Wszystkie wpisy historii, poza rzeczywistą zmianą trwałej blokady, T. 
| Etap | Trwały dowód / warunek | Commit main / receipt | Awaria |
|---|---|---|---|
| A0 odczyt | jedna spójna transakcja odczytu 19 tabel z projekcją 61 | brak | brak skutku; nowy jawny odczyt |
| A1 zamrożenie | pełna walidacja, checksum, plik, preflight, atomowy ArtifactRecord, readback | brak | przed A1 brak pliku; po A1 osierocony plik nie VERIFIED |
| A2 GENERATED | zgodny techniczny record + faktyczny odczyt | backupHistory GENERATED + BACKUP_GENERATED | jeśli po A1 przed A2, tylko zgodna rejestracja; po A2 lookup receipt |
| A3 EXPORTED | operator jawnie uruchamia systemowy picker/share po A2, dla transferu dopiero FINAL RETIRE | backupHistory EXPORTED + BACKUP_EXPORTED po rzeczywistym wyniku | jeśli utracono wynik pickera, nie udawać eksportu; ponowny odczyt pliku albo jawny ponowny eksport tych samych bajtów |
| A4 VERIFIED | rzeczywisty ponowny odczyt odpowiedniego pliku, V0–V6 i zgodny backupId/checksum/protection/fileSize | backupHistory VERIFIED + BACKUP_VERIFIED; dla transferu rzeczywisty deviceTransfers VERIFIED | brak readback nie VERIFIED; aktualność osobno |
| A5 ROTATED | nowa poprawna lokalna VERIFIED i utrzymanie pięciu ostatnich, rzeczywiście usunięte wskazane starsze artefakty | LOCAL_BACKUP_ROTATED, zachować historyczne rekordy i audyt | po usunięciu przed main potwierdzić trwały dowód usunięcia, nie wnioskować z braku pliku o udanej rotacji |
| AF FAILED | rzeczywisty błąd etapu, ErrorRef bez sekretów | BACKUP_FAILED + status FAILED tylko dla rzeczywistego znanego rekordu zgodnie z 61 | jeżeli brak możliwości zapisu, zachować stan i informować o niepewności, nie deklarować audytu |
A3 status EXPORTED nie gwarantuje obecności pliku. A4 może nastąpić po przerwanym A3, jeśli faktycznie wybrano i przeczytano zgodny zewnętrzny plik; exportedAt null gdy fakt przekazania nieznany. Nie cofać wcześniej udowodnionej integralności przez samo nieudane ponowne udostępnienie; FAILED opisuje błąd bieżącej próby, wcześniejsze audyty i verifiedAt zachowane, obowiązkowa kopia wymaga aktualnego VERIFIED i dostępnego dowodu. A4 nie wymaga, aby historyczny backup był aktualny. Zapis BACKUP_FAILED przy braku artefaktu używa backupId null albo prawdziwej zarezerwowanej tożsamości zgodnie z 38, nie tworzy checksum/size. BACKUP_RECORD action FAILED utrwala faktyczny wynik kroku technicznego, COMMITTED tego faktu nie znaczy udanej kopii; UI pokazuje status kopii FAILED. 
A5 wymaga trwałej informacji w istniejącym technicznym magazynie: RotationProof={commandId:U,commandKey:K,commandHash:H,backupId:U,removedBackupIds:U[]} w tej samej atomowej operacji technicznej co usunięcie starych bytes, przechować do potwierdzonego main receipt. Nie wprowadzać osobnej tabeli main; wykorzystać istniejący rekord najnowszego lokalnego artefaktu (pole rotationProof nullable, jawny CAS, brak modyfikacji bytes). Po main receipt usunąć jedynie marker techniczny; jeśli awaria, zgodny lookup i cleanup, bez drugiego usunięcia. Brak pliku bez takiego dowodu nie jest udaną rotacją. Jeżeli techniczny magazyn nie zapewnia atomowego usunięcia i markera, nie wykonywać A5 automatycznie; zachować kopie, blokada nowych zobowiązań przy braku miejsca, wykazać w FINAL-04 i testach. Zawsze najpierw nowa zweryfikowana kopia, potem rotacja. Techniczny marker i plik poza backupem, nie przenosić. Nie usuwać jedynej użytecznej kopii.
Źródło transferu: TRANSFER_BEGIN FINAL przed A1, zamrożona PREPARING z backupId/checksum null w samym rekordzie transferu, nagłówek backupId rzeczywisty. A2/A4 wewnętrznego odczytu zamrożonego pliku może zaktualizować bieżący PREPARING backupId/checksum, lecz nie zmienia statusu transferu na VERIFIED przed wydaniem pliku. RETIRE trwały ROOT PREPARED blokuje zwykłe zapisy, local pending jest trwałym zakazem przed MAIN_COMMITTED, FINAL oba RETIRED. A3/A4 zewnętrznego pliku dopiero potem; źródło pozostaje RETIRED. Lokalny marker nigdy nie uprawnia do automatycznej reaktywacji, utrata pliku => jawna procedura 31.

## 2. MIGRATION — rzeczywisty versionchange
Wyłącznie istniejący descriptor z katalogu 53/55, to=from+1, aktualna zewnętrzna VERIFIED, READY/COMPLETED bez intentu/korekty i uzgodnione kontrole, właściwe środowisko, pełna V6 źródła, zgodny build, preflight źródło+staging+cel. Nie tworzyć fikcyjnej migracji przed pierwszym PROD. Nie używać DEC-536 dla procesu jednej bazy.
W istniejącym migrationHistory ścisły wariant SCHEMA:
{id:U,migrationKey:MigrationKey,migrationType:SCHEMA,source:string,fromSchemaVersion:P,toSchemaVersion:P,historicalGameId:null,backupId:U,status:STARTED|COMMITTED|FAILED,startedAt:UTC,migratedAt:UTC?,validationResult:MigrationValidationResultV1?,errorCode:DomainErrorCode?,descriptor:MigrationDescriptorV1,processBinding:MigrationProcessBinding}.
MigrationProcessBinding={commandId:U,commandKey:K,commandHash:H,installationId:U,databaseId:U,dataGenerationId:U,authorityEpoch:N,sourceSchemaVersion:P,targetSchemaVersion:P,sourceAppVersion:V,targetAppVersion:V,protectedBranch:ProtectedBranch,createdAt:UTC}; source string wyłącznie identyfikator skompilowanego adaptera migrationKey, nie dowolny plik/kod. Status COMMITTED oznacza commit schematu i pełnego porównania w versionchange, nie automatyczną zgodność runtime. INITIALIZATION dotychczasowy oddzielny typ 21: tylko jeśli rzeczywiście wymagany ślad ręcznej historii 06/58, nie SCHEMA, nie wymyślać przejścia 0→1. Dla INITIALIZATION source=HISTORICAL_MANUAL, fromSchemaVersion=null, toSchemaVersion=aktualna, historicalGameId właściwa gra, backupId=null przy I2, status COMMITTED, migratedAt rzeczywisty czas I2, validationResult=null (nie porównanie migracji schematu), errorCode=null; descriptor/processBinding nie występują w tym wariancie. Nie tworzyć rekordów dla nieistniejącej historii.
W ROOT pendingMigrationId wskazuje rzeczywisty STARTED lub COMMITTED/FAILED do czasu zgodnego zakończenia; MIGRATING trwała blokada. Koordynator nie jest zwykłym writerem: pod wspólną wyłącznością (preferowany Web Lock; przy braku możliwości wykluczenia wszystkich połączeń i CAS nie zaczynać versionchange). W żadnym razie nie używać fallback jako obejścia trwałej blokady. Każdy etap pod CAS kontekstu i bindingu, statusy nie są publiczną fazą wyniku. 
| Etap | Warunki | Atomowy zapis | Wznowienie |
|---|---|---|---|
| M0 | pełny preflight, aktualna kopia i descriptor | brak | powtórna walidacja |
| M1 | pod CAS i wyłącznością tuż po M0 | ROOT MIGRATING,pendingMigrationId, nowy fence, migrationHistory STARTED+binding, MIGRATION_STARTED, SAFETY_LOCK_ACTIVATED gdy nowa blokada | lookup binding; tylko to samo żądanie, nie druga migracja; brak końcowego receipt |
| M2 | zgodny build, zamknięte inne połączenia, DB faktycznie from, ten sam binding i zabezpieczenie | jedna transakcja versionchange: adapter, indeksy, walidacja i pełne porównanie DEC-544, schemaVersion=to, migrationHistory COMMITTED+valid summary, migratedAt, ROOT nadal MIGRATING; zachować identity, księgę i generację | odczyt wersji bez upgrade: from+STARTED -> M2 po kontroli; to+COMMITTED -> tylko M3; inne pary fail closed |
| M3 | fizycznie target schema, zgodny uruchomiony build i V6, proof M2, brak innych skutków | ROOT odblokowanie wyłącznie MIGRATING/pendingMigrationId, MIGRATION_COMPLETED z jedynym STANDARD receipt terminalnego polecenia, SAFETY_LOCK_RESOLVED jeśli rzeczywisty | po utracie odpowiedzi lookup, żadnego versionchange |
| MF | rzeczywisty abort M2 i nadal from; zachować stary schemat i wartości | migrationHistory FAILED+errorCode i rzeczywisty zakres porównania jeśli istnieje, ROOT MIGRATING, MIGRATION_FAILED | brak automatycznego downgrade/odblokowania; jawne odzyskanie wyłącznie po walidacji źródła i dowodzie że adapter nie zatwierdził zmian |
M2 porównanie musi być pełne w odniesieniu do rzeczywiście odczytanego źródła tej samej gałęzi (nie tylko do podobnej sumy), bez sieci/UI/crypto poza dozwolonym przygotowaniem, żadnego częściowego zatwierdzenia; jeżeli implementacja nie potrafi wykonać atomowo transformacji i porównania, abort. M3 nie powtarza adaptera. Do czasu M3 zwykłe zapisy zakazane nawet przy to. Rewizje wg rzeczywistego commita: M1 B (blokada), M2 R dla wyłącznie reprezentacyjnego skutku, B jeśli zmienia blokadę/istotny stan zgodnie z decyzjami, M3 B (zwolnienie blokady). MF R lub B jeśli faktyczna zmiana blokady. Nie zmieniać businessRevision danych źródłowych przez samą reprezentację. W razie migracji wielu wersji każde rzeczywiste przejście ma własny istniejący descriptor i polecenie; po każdej wymaganej zmianie R sprawdzić obowiązkową aktualną kopię przed kolejnym zobowiązaniem, nie przyjmować starego pliku jako aktualnego. Staging restore odrębny, nie modyfikuje głównego źródła przed atomic replace.
**Granica DEC-525:** M1 i M2 są rzeczywistymi trwałymi etapami przed końcowym receipt w MIGRATION_COMPLETED; binding i status zapobiegają replay. MF ma istniejący MIGRATION_FAILED, lecz brak zatwierdzonej semantyki odtwarzania terminalnej awarii procesu oraz retry po FAILED przy unikalnym migrationKey. Nie generować drugiego niezmiennego receipt ani statusu COMMITTED dla nieudanej migracji. Rekomendowany wariant do zatwierdzenia: w istniejącym STANDARD dopuścić outcome PROCESS_FAILED{error:DomainErrorV1}, zwraca REJECTED jako nieudany wynik polecenia z udokumentowanym skutkiem technicznym, nie twierdzi że brak zapisów; jedyny receipt w MIGRATION_FAILED. Dla skutku M2 zachować trwały binding i proof do M3; DEC-525 doprecyzować: proces wieloetapowy jednej bazy ma trwały etapowy binding, jeden terminalny receipt (success/failure), nie etapowy drugi receipt jak DEC-536. Ponowna rzeczywiście nowa próba po bezpiecznej weryfikacji źródła i jawnym zwolnieniu blokady wymaga nowej tożsamości żądania, a unikalny migrationKey musi zachować historię prób (np. jeden rekord per migrationKey z immutable attempt facts albo unikalny klucz próby z zachowaniem unikalności sukcesu descriptor). Wyboru nie wdrażać bez akceptacji: 21 obecnie zakłada &migrationKey, nie wolno nadpisać nieudanej historii ani automatycznie ponowić. Przy braku potwierdzenia utrzymać blokadę; nie deklarować pełnego domknięcia M1/M2/MF.

## 3. APP_UPDATE_ACTIVATE / APP_ROLLBACK_ACTIVATE
Źródła 03/10/14/22: spójny kompletny build, poprzedni działający cache, pobranie podczas gry, aktywacja tylko READY/COMPLETED bez oczekującej operacji i zapisu. Rollback kodu tylko dla kompatybilnego schematu, brak downgrade lub cofnięcia danych. Nie instalować SW automatycznie skipWaiting podczas aktywnej gry. Wersja SemVer nie identyfikuje jednoznacznie zestawu bajtów.
BuildIdentity={version:V,buildId:H,environment:TEST|PROD,minSchemaVersion:P,maxSchemaVersion:P}; buildId identyfikuje rzeczywisty niezmienny manifest kompletnego buildu (z hashami istniejących zasobów wg 22), nie podpis i nie hash bazy. Lista zasobów i ich hashe w istniejącym cache/manifest, nie ROOT ani backup. HTML, JS, CSS, Worker i SW muszą należeć do identycznego buildId; żadnego mieszania wersji/fallbacku pojedynczego zasobu. Jeśli nie można zweryfikować kompletności, nie przełączać. Nie kasować poprzedniego kompletnego działającego cache przed pomyślną weryfikacją nowej wersji. Brak sieci nie jest sam w sobie powodem do aktywacji starego kodu z niekompatybilnym schematem.
ROOT delta 61: appProcess:AppProcessBinding? (jawne null poza procesem). AppProcessBinding={commandId:U,commandKey:K,commandHash:H,kind:UPDATE|ROLLBACK,from:BuildIdentity,to:BuildIdentity,databaseId:U,installationId:U,dataGenerationId:U,authorityEpoch:N,schemaVersion:P,createdAt:UTC,reason:T?}. UPDATE reason null, ROLLBACK wymagane. Wartości from/to z rzeczywistych manifestów, nie tylko version podane przez UI; commandHash z 41 pozostaje, binding wiąże dokładny targetBuildId. Nie pozwalać na podmianę manifestu przy retry. W main ROOT.appVersion deklaruje ostatni potwierdzony zgodny build, rzeczywiste to musi być potwierdzone podczas startu. appProcess i UPDATING blokują zwykłe zapisy. W RootBackupProjection zachować appProcess jako informację o stanie źródła, zwykły restore nie przenosi niedokończonego procesu SW; poprawny kompatybilny build celu i staging, odrzucić nierozpoznaną niespójność.
| Etap | Warunki | Trwały skutek | Awaria |
|---|---|---|---|
| U0 pobranie | cały build i manifest, weryfikacja hashy zasobów | wyłącznie cache staging, bez ROOT | stary build działa; porzuć niekompletny staging |
| U1 przyjęcie | READY/COMPLETED, brak write/intent/korekty/blokad, kompatybilny target, aktualna kopia gdy wymagane 22/30 | ROOT appProcess+UPDATING+fence, SAFETY_LOCK_ACTIVATED, B | tylko ten binding; brak zwykłych zapisów |
| U2 przełączenie | jeszcze raz zgodny binding i kompletny cache, wyłączność, zamknij/odśwież stare writery | poza main: SW przełącza cały build, nowy uruchomiony klient nie ma jeszcze prawa zapisu | restart odczytuje faktycznie kontrolujący build; nie uznawać samego event activate/reload za dowód |
| U3 potwierdzenie | rzeczywisty klient+kontrolujący SW+Worker ten sam target buildId, kompletny offline boot, zgodny schema, V6 i CAS binding | atomowo ROOT.appVersion=to.version, appProcess=null, zwolnienie wyłącznie UPDATING, APP_UPDATE_ACTIVATED albo APP_ROLLBACK_ACTIVATED z jedynym STANDARD receipt, SAFETY_LOCK_RESOLVED jeśli rzeczywiste | po utracie odpowiedzi lookup, nie ponawiać przełączenia |
| UF | niekompletny target / niezgodny klient / błąd przełączenia | przed U1 brak zapisu; po U1 blokada pozostaje | jeśli from wciąż kompletny i zgodny, odczyt/naprawa; retry wyłącznie zgodnego binding, brak automatycznego odblokowania |
Stare karty nie zapisują, bo appProcess/UPDATING i fence sprawdzane w ROOT w transakcji, po U3 dodatkowo wersja/build zgodny z aktualnym uruchomionym klientem; sam appVersion nie identyfikuje builda, dlatego ROOT.activeBuild:BuildIdentity (pole obowiązkowe dla poprawnej bazy po bootstrap, appVersion=activeBuild.version; nie wprowadzać odrębnego swVersion jako aliasu). W backupie activeBuild opisuje źródło, import ustawia właściwy zgodny build celu. Przed U1 zatwierdzenie zwykłych zapisów serializuje się z blokadą ROOT, po U1 żaden zwykły writer nie zapisze. Nie opierać bezpieczeństwa na samym BroadcastChannel. Gdy schemat wymaga migracji, odrębny MIGRATION M0–M3 i kompatybilny build w trybie zablokowanego koordynatora; nigdy nie otwierać DB z automatycznym upgrade przed preflight. Dokładna kolejność przy braku wspólnego kompatybilnego builda wymaga sprawdzenia zakresów wersji i nie może obchodzić MIGRATING. Jeżeli nie ma bezpiecznego ciągu kompatybilnych buildów, blokada, nie automatyczny downgrade.
Brak zatwierdzonej ścieżki terminalnej nieudanej aktywacji po U1, w której stary build jest sprawdzony i pozostaje aktywny: APP_UPDATE_ACTIVATED/ROLLBACK_ACTIVATED nie mogą być użyte, jeśli skutek nie wystąpił; sam SAFETY_LOCK_RESOLVED jest rzeczywistą akcją tylko po usunięciu przyczyny. Rekomendowany kierunek do akceptacji wspólnie z §2: po dowiedzionym powrocie do niezmienionego zgodnego from i pełnej V6, jawne zakończenie nieudanej próby pod CAS, jeden PROCESS_FAILED receipt w rzeczywistym SAFETY_LOCK_RESOLVED, bez fikcyjnego APP_*_ACTIVATED; jeśli nie można dowieść zgodności, nadal blokada i naprawa. Nie dodawać polecenia CANCEL_UPDATE ani nowej akcji. Przed zatwierdzeniem nie deklarować pełnego kontraktu przerwań.

## 4. Ocena gotowości
Zamknięte technicznie na poziomie deklaracji: tożsamość backupId i dokładnych zamrożonych bajtów, oddzielenie VERIFIED od aktualności, trwały marker rotacji, main/plik i readback, M0–M3 i U0–U3 z bindingiem, odrębne zasady rollback kodu i danych. Otwarte rzeczywiste warunki decyzji: 62 §5 — typowany dowód pominiętych operacji poza funding oraz uczciwa akcja dla ewidencyjnej rekonstrukcji przed ponownym liczeniem; 63 §2–3 — terminalna awaria procesów jednej bazy, semantyka receipt i historia prób migracji. Pozostałości techniczne: dokładna walidacja przekrojowa źródeł oraz FINAL-04-PROOF na finalnych strukturach, P2/P3/P4 niezależnie. Bez automatycznego zamknięcia GAP-001/002/011. G1 BLOCKED. 
Konwencje przyjęte samodzielnie: StoredOutcome dla trwałego RECOVERY_REQUIRED (62), pola obserwacji, ArtifactRecord/RotationProof, MigrationProcessBinding, AppProcessBinding/BuildIdentity; nie nowe funkcje. Wersjonowanie tych struktur przez nadrzędny schemat (nie rozszerzać ContractName bez nowej jawnej wersji). Dokładny zapis bytes/markerów, działanie SW, atomowość versionchange i quota wymagają implementacji/testów dopiero po G1 i osobnej zgodzie. Nie wykonano testów.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.

DEC-551–552 APPROVED; [64](64-final-03-approved-cash-and-process-contracts.md) oraz [65](65-final-04-capacity-proof.md) — aktualny kontrakt, dokładny rachunek pojemności i warunkowy dowód zachowania rezerwy. Wąski pozostały konflikt aktywnego pominiętego finansowania bez intentu/rewizji (§7 w 65), nie rozszerzać decyzji samodzielnie. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


---

### Źródło 64-final-03-approved-cash-and-process-contracts

# 64 — FINAL-02/03: zatwierdzone DEC-551–552
2026-12-02, baza 2caf774a4a5da127fbff1e22fb73da24d316419f. Wyłącznie specyfikacja. Obie decyzje APPROVED w 09 i traceability. 64 zastępuje otwarte projekty 60 §5, 62 §5 i 63 §2–3. Bez nowych tabel, komend, nazw akcji, kodów, funkcjonalności i implementacji. 552 decyzje. G1 BLOCKED.

## 1. DEC-551: ścisły dowód kontroli kasowej
U,N,P,M,S,H,T,UTC wg 60. Obiekty strict, ? jawne null. CashReconciliation z 60 otrzymuje obowiązkowe resolutionEvidence:CashControlEvidenceBatch[] (puste przy rozpoczęciu; append-only).
CashControlFact={factId:U,kind:OMITTED_WITHDRAWAL|OMITTED_RECEIPT|FOREIGN_CASH,playerId:U?,amountCents:P,occurredAt:UTC?,observedAt:UTC,basis:T,referenceIds:EvidenceReferenceV1[]}. Nazwa referenceIds oznacza tablicę typowanych obiektów 53, nie tablicę nieopisanych UUID. Wszystkie kwoty dodatnie; occurredAt tylko rzeczywiście znany czas, observedAt faktyczne potwierdzenie, nie czas fikcyjnej wypłaty. FOREIGN_CASH playerId=null, basis dokumentuje zidentyfikowanego faktycznego właściciela i podstawę zwrotu, nie dane nadmiarowe; brak właściciela => CR10/nieustalone, bez zatwierdzenia. Omitted receipt wyłącznie istniejący legalny wzorzec z 13/19, playerId wymagane, powiązanie sesji/finansowania przez rzeczywiste referencje; nie tworzyć niezależnego CASH_DEPOSIT, nie omijać DEC-540/542. Omitted withdrawal playerId wymagane, zgodność z realną podstawą wypłaty, stanem i zależnościami; nie obciążać przypadkowego gracza. Brak dowodu co do którejkolwiek wymaganej przesłanki blokuje rekonstrukcję. Potwierdzenie operatora jest udokumentowanym oświadczeniem, nie niezależnym dowodem ani kryptograficznym potwierdzeniem.
CashControlEvidenceBatch={batchId:U,cause:CR03|CR04|CR05|CR06|CR08|CR09,kind:RECORD_CORRECTION|FOREIGN_CASH_RETURN,facts:CashControlFact[],references:EvidenceReferenceV1[],assignments:CashControlAssignment[],fundingSessionId:U?,fundingEvents:FundingEvent[],fundingProofs:FundingProof[],fundingBindings:[{proofIndex:N,fundingId:U}],transactionIds:U[],operationIntentId:U?,reason:T,confirmedAt:UTC,technicalRevision:N,dataGenerationId:U}.
Typy U,N,P,M,T,UTC,? wg 60; obiekty strict, wszystkie pola wymagane, null jawne. CashControlEvidenceInput z 64 rozszerzyć o fundingProofs:FundingProof[] (puste poza RECORD_COMMITTED CR03/CR09). FundingProof={sessionId:U,participantId:U,playerId:U,type:OPENING|REBUY,source:CASH|RESERVE|MIXED,receivedFactIds:U[],returnedFactIds:U[],reserveUsedCents:M,allocatedCents:P,cashAddedToReserveCents:M,issuedChips:ChipCount[],occurredAt:UTC?,basis:T,references:EvidenceReferenceV1[]}. ChipCount dokładnie istniejący typ 60; historyczna wersja zamrożona sesji, dodatnie ilości, unikalne kolory. basis dokumentuje rzeczywiste wydanie per kolor, źródło rezerwy i przebieg finansowania, nie sam wynik równania; references istniejące, nie fikcyjne. Operator jawnie potwierdza fakty w istniejącym poleceniu, nie jest to niezależny dowód. D/F wylicza silnik z odpowiednio OMITTED_RECEIPT/OMITTED_WITHDRAWAL tej samej partii i właściciela, bez FOREIGN_CASH. Każdy factId najwyżej w jednym proof i jednym kierunku; fakt nie może być równocześnie niezależną wpłatą/wypłatą. Brak gotówki nie uprawnia do użycia kontroli kasowej dla samodzielnej rekonstrukcji carry-only: wymagana legalna przyczyna i ścieżka 19/64; nie rozszerzać CR. MIXED wyłącznie legalny OPENING, REBUY CASH R=0, RESERVE D=0; wszystkie pozostałe ograniczenia 13/15/19/58 obowiązują, w tym brak dołączania w grze. Nie rekonstruować gdy brak możliwości udowodnienia stanu rezerwy w chwili operacji lub istnieją zależności uniemożliwiające legalne odtworzenie. Brak jednoznacznego czasu => null, nie zastępować czasem commita.
FundingProofs, fundingEvents i fundingBindings puste oraz fundingSessionId=null poza legalną rekonstrukcją DEC-553. W rekonstrukcji bijekcja proof/event/binding wg 67 §1, pełne referencje ledger i ruchów, bez fikcyjnego intentu.
CashControlAssignment={factId:U,entryId:U?,amountCents:P}; dla ewidencyjnej rekonstrukcji brak nowego fizycznego przepływu, cashEffectType=RECORD_CORRECTION, entryId wskazuje rzeczywisty CASH w prawidłowym zapisie rekonstruującym, zgodny znak i właściciel pozycji przeciwstawnych, suma przypisań dokładnie kwota faktu i właściwy CASH. Przy odwróceniu błędnej/duplikowanej transakcji references wskazuje oryginał, ledger reversalKey i dokładne odwrócenie, nie tworzyć fikcyjnego faktu wypłaty z samego odwrócenia; facts/assignments puste dla czystego odwrócenia, transactionIds pełna legalna partia. Dla fizycznego zwrotu obcej gotówki kind FOREIGN_CASH_RETURN, facts rzeczywiste, operationIntentId obowiązkowe, transactionIds=[], assignment.entryId=null, pełne pokrycie rzeczywistego zwrotu przez NON_LEDGER resolutionEvidence tego intentu z 47, nie księgować. Nie przedstawiać faktycznej czynności po przygotowaniu jako przeszłej. Nie wiązać jednej kwoty arbitralnie z wieloma właścicielami. Gdy przeszły przepływ wymaga korekty zależnej gry, obowiązuje pełna CORRECTION 48/54/55, nie dowolna samodzielna rekonstrukcja. Dla już legalnie skorygowanej partii references/transactionIds wskazują istniejące skutki, nie duplikować wpisu.
Engine rezerwuje batchId i factId przed przyjęciem komendy, sprawdza ich unikalność w zachowanej gałęzi (także inne kontrole), zgodne ponowienie ten sam hash/receipt; inna identyczna kwota sama nie dowodzi duplikatu ani nowego faktu. Wymaga porównania udokumentowanej podstawy, historycznego kontekstu, skutecznych wpisów i poprzednich batchy; jeżeli nie można rozstrzygnąć czy już rozliczono, fail closed. Nie ma gwarancji wykrywania fałszywych oświadczeń lub faktów utraconych z gałęzi backupu. Nie przypisywać samego różnego factId do tej samej rzeczywistej wypłaty.
CASH_CONTROL_RESOLVE payload poza type: {controlId:U,cause:CR01..CR10,reason:T,stage:RECORD_COMMITTED|FINAL_RECONCILED|FOREIGN_CASH_RETURN,evidence:CashControlEvidenceInput?}. Input={batchId:U,facts:CashControlFact[],references:EvidenceReferenceV1[],fundingProofs:FundingProof[]}; wymagany dla RECORD_COMMITTED/FOREIGN_CASH_RETURN, null dla FINAL_RECONCILED. UI nie dostarcza ledger IDs, assignments ani daty commita; referencje do istniejących danych walidowane. stage żądany nie stanowi dowodu, engine odrzuca gałąź bez właściwych przesłanek. FOREIGN_CASH_RETURN tylko CR08 (rzeczywisty zwrot), P z 60, planData i payload intentu zawierają niezmienny evidence input, actual amount wyliczony, wyłącznie NON_LEDGER; nie tworzyć dwóch aktywnych intentów. F dopisuje batch do kontroli i właściwe dowody, utrzymuje MISMATCH do ponownego liczenia; receipt w terminalnym INTENT_COMMITTED/RESOLVED_PARTIAL, bez CASH_MISMATCH_RESOLVED RECORD_COMMITTED (ten etap dotyczy rekonstrukcji ewidencyjnej). Dla częściowego zwrotu assignments odzwierciedlają wyłącznie faktycznie potwierdzoną część, suma per fakt <= udokumentowana kwota źródłowa; pełny zwrot wymaga równości. Brak dalszego zwrotu bez planu kroku; nierozliczona reszta blokuje. Jeżeli brak odpowiedniego dowodu, nie emitować fikcyjnej akcji.
RECORD_COMMITTED: tylko dozwolona rekonstrukcja/odwrócenie/korekta ewidencyjna CR03/04/05/06/08/09. Jedna transakcja: ledger i odpowiednie rekordy legalnej partii (bez nowego intentu), append batch, resolutionTransactionIds dokładna unia rzeczywistych referencji, status MISMATCH, finalExpected/Actual=null, ROOT blokada pozostaje, B gdy ledger się zmieniła, audyt CASH_MISMATCH_RESOLVED stage RECORD_COMMITTED i jeden STANDARD receipt NON_PHYSICAL; inne obowiązkowe domenowe akcje towarzyszą. Nie używać nazwy MISMATCH_RESOLVED jako uprawnienia do zdjęcia blokady. Nie kończyć kontroli na podstawie wyliczonego salda.
FINAL_RECONCILED: po nowym pełnym liczeniu, ostatni observationId z tej samej generacji, późniejszy od wszystkich skutków uzgodnienia, przyczyna rzeczywiście wyjaśniona, różnica zero. CR01/02/07 także tu (odpowiednie dowody z 19/60); CR10 nigdy. Atomowo RESOLVED, finalExpected/Actual, resolvedAt, właściwe gates, CASH_MISMATCH_RESOLVED stage FINAL_RECONCILED i CASH_RECONCILIATION_COMPLETED (receipt tylko w COMPLETED), B gdy rzeczywista zmiana blokady. Pierwsze MATCHED nadal COUNT_RECORD i COMPLETED towarzyszące z 62. Żadnej zmiany historii pierwotnej różnicy. 
Audit payload unia pod tą samą nazwą CASH_MISMATCH_RESOLVED:
- {action:CASH_MISMATCH_RESOLVED,stage:RECORD_COMMITTED,controlId:U,batchId:U,observationId:U,reason:T}; observationId oznacza ostatnie rzeczywiste liczenie przed uzgodnieniem; batchId wskazuje trwały batch, nie duplicować faktów.
- {action:CASH_MISMATCH_RESOLVED,stage:FINAL_RECONCILED,controlId:U,observationId:U,reason:T}; observationId końcowe pełne liczenie. 
Przykład 19 F: CASH księgowe 25000, fizyczne 23000; rzeczywista wypłata 2000 gr dla A z rezerwą >=2000, brak niedozwolonych zależności: Wn rezerwa A 2000/Ma CASH 2000, RECORD_CORRECTION, batch z factId i przypisaniem do Ma CASH. Status nadal MISMATCH. Nowe liczenie 23000/23000 i właściwy FINAL_RECONCILED kończy kontrolę. Nie wypłacać ponownie. CR06 wskazany duplikat: odwrócenie rzeczywistej transakcji bez fikcyjnego cash fact. CR08 obca gotówka: dowód właściciela, P/F bez ledger, ponowne liczenie. CR09 nie daje ogólnego prawa odtwarzania wszystkich operacji spoza kopii; wyłącznie potwierdzony dozwolony skutek. 
CHIP_CONTROL_RESOLVE: gdy ewidencyjne uzgodnienie przed końcowym liczeniem, receipt w rzeczywiście obowiązkowym CHIP_INVENTORY_ADJUSTED, nie fikcyjnym CHIP_MISMATCH_RESOLVED; status MISMATCH, po rzeczywistym F z intentu receipt w terminalnej akcji intentu, adjustment towarzyszący. Po nowym pełnym liczeniu i wyjaśnieniu wszystkich kolorów FINAL z CHIP_MISMATCH_RESOLVED i CHIP_INVENTORY_COMPLETED (receipt w COMPLETED), bez zmiany nazwy/semantyki akcji. Nie uznać samego przybliżonego salda za dowód. 
## 2. DEC-552: StoredOutcome, procesy i niepowodzenie
STANDARD w 44/62 ma dokładnie outcome:{kind:COMMITTED,error:null}|{kind:RECOVERY_REQUIRED,error:DomainErrorV1}|{kind:PROCESS_FAILED,error:DomainErrorV1}. PROCESS_FAILED wyłącznie terminalne niepowodzenie istniejących MIGRATION, APP_UPDATE_ACTIVATE, APP_ROLLBACK_ACTIVATE; phase NON_PHYSICAL, intentId=null, resultReferenceIds=[własny auditEventId], error rzeczywisty dopuszczony kod 40, correlationId zgodny z audytem, retryable=false dla tego klucza. REJECTED zwraca utrwalony error, również przy zgodnym retry, nie oznacza braku trwałych technicznych efektów. Przed przyjęciem lub abort bez zapisu REJECTED bez receipt. COMMITTED/ALREADY_COMMITTED dotychczasowe, brak drugiego receipt po PROCESS_FAILED. RECOVERY_REQUIRED dotychczasowe. Nie zmieniać publicznych czterech faz/statusów ani 23 kodów. 
Procesy M/U przed końcowym receipt mają trwały binding (63), nie wyjątek od idempotencji: pod wyłącznością i CAS najpierw sprawdzić receipt, następnie pending binding/commandId/hash; przy zgodnym pending tylko odczyt stanu albo wznowienie dopuszczalnego etapu, żadnego re-play zatwierdzonego skutku. Jeżeli zwracany wynik nieterminalny po rzeczywistym commicie M1/U1, COMMITTED/ALREADY_COMMITTED phase PREPARED (changed=true dla utrwalonego etapu), revisions i auditEventIds rzeczywistego startowego commita; utrwalić startEventId:U i startRevisions:{businessRevision:N,recoveryRevision:N,technicalRevision:N} w bindingu, a dla U1 startEventId wskazuje faktyczne SAFETY_LOCK_ACTIVATED. Nie tworzyć zdarzenia tylko dla wyniku. Nie podawać fikcyjnego FINAL i nie używać transition (wyłącznie DEC-536). Utrata binding/niezgodność => blokada. M2 odczyt statusu i schema bez ponowienia versionchange. Jedyny terminalny receipt w M3/MF albo U3/UF. 
SCHEMA migrationHistory: istniejący rekord per próba (id nowy UUID, migrationKey deskryptora NIE unikalny). Wymagane dodatkowe derived sparse successKey:MigrationKey iff status COMMITTED po M2; INITIALIZATION successKey pominięte, nie fikcyjny descriptor. Index id,migrationKey,&successKey,migrationType,status,toSchemaVersion,startedAt. Unikalność sukcesu per zachowana gałąź; M1 pod ROOT CAS sprawdza brak successKey i innej aktywnej próby, zgodną wersję from; M2 atomowo ustawia successKey przy pełnym porównaniu. Import/V6 wylicza pole, nie ufa wartości z pliku. FAILED bez successKey; poprzednie próby niezmienne po terminalnym FAILED lub M3, M2 COMMITTED immutable co do wyniku i descriptor. INITIALIZATION tylko I2 i jednorazowa historia wg 58. Przywrócenie starszej gałęzi nie jest globalną gwarancją unikalności poza zachowaną historią.
MF: tylko po dowodzie abort i fizycznym from+poprawnym źródle albo gdy awaria przed zmianą schematu jest udokumentowana, nie na podstawie timeout. W jednym commicie migrationHistory FAILED+actual error/summary, MIGRATION_FAILED z PROCESS_FAILED, ROOT pozostaje MIGRATING jeżeli przyczyna nadal istnieje. Nie nazywać target+COMMITTED nieudanym abortem; M2 zatwierdzony wymaga wyłącznie M3 lub zgodnego kodu/naprawy, bez downgrade. Gdy źródło zgodne i V6 i operator jawnie potwierdza zakończenie, bezpieczne usunięcie tylko własnej blokady/pendingMigrationId w MF lub późniejszym wewnętrznym commicie tego samego protokołu, SAFETY_LOCK_RESOLVED towarzyszące/bez drugiego receipt. Nie wznawiać tej samej nieudanej próby, nowa jawna MIGRATION z nowym id/key dopiero po zwolnieniu i aktualnym preflight; nowy rekord zachowuje wszystkie stare. Jeśli źródło/target nieznane, nie fabrykować FAILED z twierdzeniem o abort: pozostaje zablokowany proces do wyjaśnienia. 
UF: po U1, tylko przy rzeczywistym powrocie do dokładnego from.buildId, kompatybilny schema, pełny spójny offline boot i V6, jawne potwierdzenie operatora, pod CAS: ROOT.activeBuild i appVersion zgodne z from, appProcess=null, zwolnienie tylko UPDATING, SAFETY_LOCK_RESOLVED z PROCESS_FAILED. Nie udawać APP_UPDATE_ACTIVATED/ROLLBACK_ACTIVATED. Jeśli brak dowodu bezpiecznego buildu/DB, nie odblokować i nie emitować terminalnego receipt; zgodny binding może kontynuować tylko ustalony etap. Nie cofać migracji przy nieudanej zmianie SW. U3 sukces wg 63 i właściwa akcja. Doprecyzowanie audit 38: SAFETY_LOCK_RESOLVED przy terminalnym UF dodatkowo {processKind:UPDATE|ROLLBACK,fromBuildId:H,targetBuildId:H,error:ErrorRef}; w innych przypadkach zwykły wariant bez tych pól. MIGRATION_FAILED audit zachowuje rzeczywistą tożsamość próby; PROCESS_FAILED.error w receipt, ErrorRef zgodny. Żadnych nowych nazw akcji. 
## 3. Dodatkowe kontrole spójności 60–63
- PhysicalObservation zapisuje dodatkowo dataGenerationId:U i technicalRevision:N wygenerowane przez silnik w commicie (publiczny input nie dostarcza tych pól); obserwacja historyczna bez bieżącej generacji nie jest automatycznie nowym dowodem. RECOVERY_AUTHORIZE po restore usuwa wybór, nie obserwacje. Do terminalnego rozliczenia wyłącznie jawny wybór aktualnie potwierdzonych faktów; nowa obserwacja tego samego scope to pełny obraz, nie dodatek. 
- 21 indeksy auditEvents: &[requestScope+requestKey], &[transitionIndexId+transitionIndexStage] z 44, sparse, zachować pozostałe. Konto POOL.ownerId rzeczywisty sessionId (nie FK do usuniętego games). settings/gameDrafts lastWrite nullable wg 42; 15 kluczy 40, bez application.preferences. 
- CashControlFact.referenceIds nie dowodzi sam rzeczywistej operacji, źródło i owner wymagają basis; nie wprowadzać załącznika ani sekretów. CashControlEvidenceBatch nie drugi FundingEvent, nie zamieniać historycznych danych na operacyjne.
- Aktualność kontroli wg 62; record_committed zawsze unieważnia stare liczenie dla zamknięcia, nowe liczenie wymagane nawet jeśli wyliczony CASH pasuje do wcześniejszego fizycznego count. 
- Zmiana trybu backupu i dopuszczenie procesów wg 63, bez nowej bramy ContractName dla nieversionowanych typów. 
## 4. Status
DEC-551 i DEC-552 usuwają dwa blokery decyzyjne 62/63. Typy i ścieżki powyżej normatywne. Szczegóły indeksu sukcesu, outcome i batch to techniczne wybory realizujące zatwierdzone warianty. Nie twierdzić, że dowiedziono semantykę wszystkich pól lub wykonano testy. FINAL-04-PROOF i końcowy przegląd przekrojowy pozostają; GAP-001/002/011 OPEN do wykazania warunków. Bez zmian katalogów.

DEC-551–552 APPROVED; [64](64-final-03-approved-cash-and-process-contracts.md) oraz [65](65-final-04-capacity-proof.md) — aktualny kontrakt, dokładny rachunek pojemności i warunkowy dowód zachowania rezerwy. Wąski pozostały konflikt aktywnego pominiętego finansowania bez intentu/rewizji (§7 w 65), nie rozszerzać decyzji samodzielnie. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


FINAL-05: [67](67-final-05-semantic-close.md) — ścisły projekt wejścia DEC-553, macierz i rachunek parametryczny; pełna walidacja nadal OPEN. G1 BLOCKED.


## Doprecyzowanie audytu DEC-553
DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.
Pełna walidacja pozostałych schematów i ścieżek nie została wykonana. GAP-001/002/011 OPEN; G1 BLOCKED.


---

### Źródło 66-final-04-approved-funding-reconstruction

# 66 — DEC-553 / FINAL-04 uzupełnienie
2026-12-02; baza f0d01d246e384e8213d1f6ad045c54b4ddc9b5e1. APPROVED przez właściciela. G1 BLOCKED. Wyłącznie dokumentacja.

## Decyzja
Wariant B – rekonstrukcja na podstawie rzeczywistych dowodów. Dopuszcza się ewidencyjną rekonstrukcję rzeczywiście wykonanego, pominiętego finansowania aktywnej gry bez istniejącego OperationIntent, wyłącznie na podstawie kompletnych, spójnych i zweryfikowanych dowodów oraz zgodnie z istniejącymi regułami finansowymi. Kompletny skuteczny FundingEvent zostaje utrwalony w istniejącym CashControlEvidenceBatch z jednoznacznym provenance rekonstrukcji. Standardowe finansowania i finansowania zrekonstruowane tworzą wspólną projekcję skutecznego finansowania aktywnej sesji, z globalną kontrolą unikalności i zakazem podwójnego rozliczenia. Rekonstrukcja wymaga atomowego zapisu wszystkich skutków księgowych, ruchów żetonów, dowodów, rewizji, audytu i receipt, z zachowaniem CAS, generation, idempotencji i preflight pojemności. Nie tworzy się fikcyjnego OperationIntent, fikcyjnej wcześniejszej rewizji gry ani nie powtarza się fizycznej operacji. Blokada pozostaje aktywna do wykonania wymaganych ponownych kontroli fizycznych i potwierdzenia zgodności zgodnie z obowiązującymi regułami. Jeżeli istnieje wcześniejszy OperationIntent, stosuje się standardowe recovery. Jeżeli dowody są niekompletne, sprzeczne lub nie pozwalają odtworzyć legalnego finansowania, rekonstrukcja jest niedopuszczalna. Bez nowych tabel, poleceń, akcji audytowych i rozszerzania funkcjonalności biznesowej. Zachować DEC-540, DEC-542, DEC-547 i DEC-551 oraz jawnie ujednolicić kontrakt DEC-546 w zakresie źródeł finansowania aktywnej sesji.

## Kontrakt normatywny — pierwszeństwo w zakresie DEC-553
58 §1: źródła aktywnego finansowania to unia terminalFundingEvents i skutecznych fundingEvents w batchach 64. 48 §1: dodać strict wariant provenance {kind:RECONSTRUCTED,controlId:U,batchId:U}; operationIntentId=null, confirmedAt tylko rzeczywiście znany czas lub null. Nie zmieniać ORIGINAL/CORRECTED; przy późniejszej korekcie zachować niezmienione zdarzenie, zmienione otrzymuje lineage DEC-540. Kontekst sessionId wynika z jawnego powiązania batcha. 64: każdy batch ma wymagane fundingEvents:FundingEvent[] i fundingSessionId:U?; puste/null poza tą ścieżką. Wyłącznie RECORD_CORRECTION CR03/CR09, aktywna sesja, istniejący legalny uczestnik i legalny OPENING/REBUY; nie dopuszczać dołączenia w grze, split/merge, zmiany limitów ani fikcyjnego czasu. Batch immutable po commicie. Silnik wyprowadza fundingId i referencje; UI nie dostarcza gotowych wpisów księgi. D+R=A+E+F, A>0, grosze safe integer, pełne kolory i ilości, nieujemne salda, CASH=rezerwy+pule. Przepływy brutto zachowane jako RECORD_CORRECTION, nie nowy fizyczny skutek.

## Granica ścisłego wejścia
Dotychczasowe CashControlEvidenceInput nie zawiera pełnego typowanego dowodu żetonów, carry, przypisania sesji i rozdziału brutto per finansowanie. Nie uznawać basis ani samej różnicy za wystarczające. Wymagany dalszy ścisły wariant wejścia z powiązaniem rzeczywistych faktów gotówki i żetonów oraz źródła rezerwy; brak kontraktu oznacza odmowę. Nie wymyślać niezależnego źródła dowodowego. Nie deklarować kompletności schematu.

## Zapis i projekcja
CASH_CONTROL_RESOLVE RECORD_COMMITTED: pod ROOT CAS i aktualną generation/authority, sprawdzić istniejące intenty, batchy, fundingId, fakty, transakcje i ruchy we wszystkich zachowanych źródłach. Jeśli tożsamość rzeczywistego zdarzenia niejednoznaczna, odmowa; UUID sam nie dowodzi odrębności. Istniejący intent -> recovery. Atomowo ledger/entries, chipMovements, batch z fundingEvents, resolutionTransactionIds, B wg 62, audyt CASH_MISMATCH_RESOLVED RECORD_COMMITTED i jeden STANDARD NON_PHYSICAL receipt; MISMATCH i właściwe blokady pozostają. Brak nowego intentu i wcześniejszej rewizji. Retry odczytuje receipt, abort nie zapisuje części. Nowe pełne liczenie gotówki i właściwe kontrole kolorów po commicie, ta sama generacja, zero różnicy; FINAL_RECONCILED wg 64 nie usuwa innych blokad. Restore nie zmienia historycznego provenance; ponowne potwierdzenie bieżących faktów, brak gwarancji deduplikacji poza zachowaną historią.
Projekcja per sessionId/playerId/fundingId w kolejności zatwierdzonej księgi; zamknięcia REFUND/KEEP obejmują oba źródła dokładnie raz; settlement kopiuje skuteczne zdarzenia do migawki, statystyki zakończonych gier tylko z aktualnej rewizji. Nie sumować kopii snapshotu z batchami. V0–V6: strict typ, referencje do batch/control/session/player, zgodność księgi i ruchów, brak podwójnego wykorzystania faktów, zgodność zamknięć, niezmienność historii. Backup obejmuje batch i migawki, restore waliduje całą projekcję; nie dopisywać pustych pól do historycznych hashy bez zgodnej migracji.

## FINAL-04 — uzupełnienie rodziny I
Dla konkretnego zaakceptowanego wejścia dodać pełny obraz RECORD_COMMITTED: istniejący rekord cashReconciliation powiększony o batch, pełne fundingEvents, fakty i przypisania, ledger/entries/movements, ROOT, audit/receipt, następne kontrole gotówki/żetonów, FINAL_RECONCILED i obowiązkowy backup z bookkeeping. Dla każdego nowego fundingId uwzględnić wszystkie legalne zamknięcia REFUND/KEEP, settlement i cancellation oraz rzeczywiste powielenie w gameRevision. Liczyć rozmiary dokładnie wg 65 §1–4, również maksymalny pojedynczy rekord cashReconciliation; nie sumować alternatywnych światów. B/R/T i generation pod CAS. Nieznana granica wejścia/dowodów -> RESTRICTED; nie usuwać historii. Dowód warunkowy 65 zachowany, kompletność I nadal nieudowodniona bez ścisłego wejścia i pełnej walidacji.

## Kontrola przekrojowa — wynik dokumentacyjny
19/58: konflikt dopuszczalności źródła rozstrzygnięty DEC-553. 48/49: odrębne provenance, równanie zachowane. 64/62: istniejąca ścieżka NON_PHYSICAL i receipt, brak nowego polecenia. 21/25/27/60/61: wymagają ścisłego wejścia, walidacji referencji, kompatybilności snapshotów i pełnego sprawdzenia schematów. 13/15: wzorce księgowe bez zmian; wymagane sprawdzenie każdego legalnego wariantu brutto/carry. 65: rodzina rozszerzona symbolicznie, brak kompletnego dowodu liczności. Nie wykonano niezależnego walidatora 19 rekordów/86 wariantów ani testów.
GAP-001 OPEN: ścisły dowód wejściowy i walidacja przekrojowa. GAP-002 OPEN: pełna macierz skutków i dowodów dla tej gałęzi oraz niezależna kontrola. GAP-011 OPEN: kompletność I i quota/benchmarki. G1 BLOCKED; 553 decyzje, brak zgody na implementację. Techniczne nazwy RECONSTRUCTED/fundingEvents/fundingSessionId są wyborem realizacyjnym, nie nową decyzją biznesową.


FINAL-05: [67](67-final-05-semantic-close.md) — ścisły projekt wejścia DEC-553, macierz i rachunek parametryczny; pełna walidacja nadal OPEN. G1 BLOCKED.


---

### Źródło 67-final-05-semantic-close

# 67 — FINAL-05-SEMANTIC-CLOSE
2026-12-02; baza 94e9917bfeeb3a4e2988d252d801c32bffa5a393. DEC-553 APPROVED. Wyłącznie specyfikacja. G1 BLOCKED.

## 1. Ścisłe wejście DEC-553
Typy U,N,P,M,T,UTC,? wg 60; obiekty strict, wszystkie pola wymagane, null jawne. CashControlEvidenceInput z 64 rozszerzyć o fundingProofs:FundingProof[] (puste poza RECORD_COMMITTED CR03/CR09). FundingProof={sessionId:U,participantId:U,playerId:U,type:OPENING|REBUY,source:CASH|RESERVE|MIXED,receivedFactIds:U[],returnedFactIds:U[],reserveUsedCents:M,allocatedCents:P,cashAddedToReserveCents:M,issuedChips:ChipCount[],occurredAt:UTC?,basis:T,references:EvidenceReferenceV1[]}. ChipCount dokładnie istniejący typ 60; historyczna wersja zamrożona sesji, dodatnie ilości, unikalne kolory. basis dokumentuje rzeczywiste wydanie per kolor, źródło rezerwy i przebieg finansowania, nie sam wynik równania; references istniejące, nie fikcyjne. Operator jawnie potwierdza fakty w istniejącym poleceniu, nie jest to niezależny dowód. D/F wylicza silnik z odpowiednio OMITTED_RECEIPT/OMITTED_WITHDRAWAL tej samej partii i właściciela, bez FOREIGN_CASH. Każdy factId najwyżej w jednym proof i jednym kierunku; fakt nie może być równocześnie niezależną wpłatą/wypłatą. Brak gotówki nie uprawnia do użycia kontroli kasowej dla samodzielnej rekonstrukcji carry-only: wymagana legalna przyczyna i ścieżka 19/64; nie rozszerzać CR. MIXED wyłącznie legalny OPENING, REBUY CASH R=0, RESERVE D=0; wszystkie pozostałe ograniczenia 13/15/19/58 obowiązują, w tym brak dołączania w grze. Nie rekonstruować gdy brak możliwości udowodnienia stanu rezerwy w chwili operacji lub istnieją zależności uniemożliwiające legalne odtworzenie. Brak jednoznacznego czasu => null, nie zastępować czasem commita.
D+R=A+E+F, F<=D, A=sum(quantity*denomination), BigInt pośrednio; sprawdzić safe integer, historyczny nominał, dostępny zapas, rezerwę, limit wpisowego i kolejność operacji. Dowód musi odpowiadać rzeczywistym ruchom; nie inferować kolorów z kwoty ani uruchamiać solvera dla przeszłości. Silnik wyprowadza wpisy z legalnych wzorców 13/15/19; D i F oddzielnie brutto, R i E zgodnie z wzorcem, cashEffectType RECORD_CORRECTION. Brak legalnego wzorca => odmowa.
Batch 66 dodatkowo przechowuje fundingProofs dokładnie zaakceptowanego wejścia i fundingBindings:[{proofIndex:N,fundingId:U}] (puste poza rekonstrukcją). Bijekcja proof/event, indeks od 0, wspólna sessionId, identyczny playerId, typ, kwoty i kolory. Referencje ledger/movement wygenerowane przez silnik, nie UI. Każdy fakt przypisany do rzeczywistych CASH entries wg 64, suma dokładna, przeciwstawne pozycje per właściciel/pula zgodne z 48; nie kompensować brutto. FundingEvent z 48/49/66, provenance RECONSTRUCTED, operationIntentId=null. Batch immutable. Historyczne rekordy i hashe nie modyfikowane; brak zatwierdzonego deskryptora migracji dla nowego kształtu pozostaje do rozstrzygnięcia technicznego przed kodem.

## 2. Unikalność i atomowość
Pod tym samym ROOT CAS i generation/authority sprawdzić receipt przed wykonaniem, następnie istniejące intenty, wszystkie batchy, fundingId, factId, ledger/movement refs, wcześniejsze zamknięcia i aktualne migawki. Kopia tego samego fundingId w migawce nie jest drugim źródłem; różna treść bez legalnego lineage => DATA_INVALID. Nie uznawać równej kwoty za dowód duplikatu ani różnych UUID za dowód odrębności. Niepewność rzeczywistej tożsamości => odmowa. Globalność dotyczy zachowanej gałęzi, nie utraconych danych po restore. Wcześniejszy intent => standard recovery.
Macierz: odrzucone wejście/konflikt CAS/abort => brak skutków; zgodny retry => istniejący receipt; RECORD_COMMITTED => cashReconciliations append batch, ledgerTransactions/Entries, chipMovements, metadata ROOT B/R/T wg 62, audit CASH_MISMATCH_RESOLVED stage RECORD_COMMITTED i jeden STANDARD NON_PHYSICAL receipt, inne obowiązkowe akcje tylko gdy rzeczywiście spełnione warunki. Nie tworzyć intentu, gameRevision, nowego gracza ani fikcyjnego audytu. MISMATCH i blokady pozostają; nowe pełne liczenie gotówki i kolorów po commicie. FINAL_RECONCILED => aktualna obserwacja tej samej generacji, zero różnicy, wyjaśniona przyczyna, kontrola RESOLVED i właściwe ROOT gates, CASH_MISMATCH_RESOLVED oraz CASH_RECONCILIATION_COMPLETED z jedynym receipt wg 64. Nie usuwać innych blokad. Szczegółowe literalne inkrementy i obowiązkowe akcje domenowe dla wszystkich legalnych wzorców wymagają dalszej weryfikacji 41/62/38; nie deklarować zamknięcia.
Projekcja 58/66: oba źródła, zamknięcia REFUND/KEEP dokładnie raz, settlement kopiuje do migawki, statystyki tylko aktualna rewizja, korekta DEC-540. V0–V6 obejmuje proof/binding, referencje, kwoty, kolory, historię i receipt. Backup/restore zachowuje batch i provenance; nie auto-replay.

## 3. FINAL-04 — rachunek
Dla konkretnego wejścia n=liczba proofs, f=liczba faktów, c=sum rzeczywistych niezerowych komórek kolorów, q=liczba references, a=liczba rzeczywistych assignments, t/e/m=liczby wygenerowanych transakcji/entries/movements. n bindings, n FundingEvent, n proofs; dokładnie policzyć pełne tablice wg 65 (2+sum(size)+max(n-1,0)), pełny powiększony cashReconciliation, wszystkie skutki ROOT/audit/receipt i późniejsze kontrole. Nie ograniczać n arbitralnie; c wynika z rzeczywistych proof i zamrożonej wersji. Dla każdej legalnej alternatywy REFUND/KEEP, settlement/cancellation, uwzględnić n dodatkowych źródeł i ich pełne kopie w snapshot/closures. P<=268435456, rekord<=2097152, count<=5000000, depth<=32, NONE B<=201326414 dla PASSWORD; W=216+4ceil((B+16)/3). Osobno quota, staging, rotacja, B/R/T i generation. Brak skończonego obrazu lub nieznany wzorzec => RESTRICTED. Jest to rozszerzenie warunkowego dowodu, nie dowód pełnej enumeracji ani fizycznej quota.

## 4. Inwentaryzacja przekrojowa 19 tabel
Statusy poniżej oznaczają analizę wpływu, nie pełną walidację pól.
| Tabela | Kontrola DEC-553 |
|---|---|
| players | tożsamość |
| accounts | rezerwa i pula |
| games | aktywna sesja |
| gameParticipants | legalny uczestnik |
| gameRevisions | snapshot i lineage |
| ledgerTransactions | legalny wzorzec i brutto |
| ledgerEntries | bilans i przypisania |
| chipSets | zamrożony nominał |
| chipMovements | kolory i rzeczywisty ruch |
| gameDrafts | brak nadpisania szkicu |
| settings | brak zmiany reguł |
| metadata | CAS i gates |
| migrationHistory | zgodna migracja kształtu |
| auditEvents | receipt i stage |
| operationIntents | źródło alternatywne, brak fikcyjnego intentu |
| cashReconciliations | proof/binding/batch, append-only |
| chipInventories | ponowne liczenie |
| backupHistory | pełny obraz i quota |
| deviceTransfers | zachowanie historii i generacji |

## 5. Inwentaryzacja audytu
Odczytano 86 wierszy / 24 typów z 38. Poniżej klasyfikacja wpływu; nie jest to niezależna walidacja wszystkich payloadów, warunków i receipt.
| Typ | Akcja | Kontrola |
|---|---|---|
| DATABASE_INITIALIZED | DATABASE_INITIALIZED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DATABASE_INITIALIZED | OPENING_BALANCE_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_FAILED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_RESTORED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| SAFETY_STATUS_CHANGED | SAFETY_LOCK_ACTIVATED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| SAFETY_STATUS_CHANGED | SAFETY_LOCK_RESOLVED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| PLAYER_CHANGED | PLAYER_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| PLAYER_CHANGED | PLAYER_RENAMED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| PLAYER_CHANGED | PLAYER_ARCHIVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| PLAYER_CHANGED | PLAYER_REACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_CREATED | SESSION_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_ADDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_REMOVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_STARTED | SESSION_STARTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_COUNTING_STARTED | SESSION_COUNTING_STARTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_SETTLED | SESSION_SETTLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| SESSION_CANCELLED | SESSION_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_RECORDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_VERIFIED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| FINANCIAL_OPERATION_COMMITTED | BUY_IN_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | REBUY_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | CARRY_IN_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | RESERVE_TRANSFER_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| FINANCIAL_OPERATION_COMMITTED | CASH_WITHDRAWAL_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| FINANCIAL_OPERATION_COMMITTED | REFUND_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | LEDGER_REVERSAL_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_SET_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_SET_VERSION_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_COLOR_ADDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_COLOR_ARCHIVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_EXCHANGE_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_ADDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_REMOVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_DISABLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_ENABLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_MISSING | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_FOUND | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_INVENTORY_ADJUSTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CORRECTION_CHANGED | CORRECTION_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CORRECTION_CHANGED | CORRECTION_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CORRECTION_CHANGED | CORRECTION_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| INTENT_STATUS_CHANGED | INTENT_PREPARED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_PHYSICAL_CONFIRMED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_RECOVERY_REQUIRED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| INTENT_STATUS_CHANGED | INTENT_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_CANCELLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_RESOLVED_PARTIAL | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_RECOVERY_AUTHORIZED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_OBSERVATION_RECORDED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STEP_PREPARED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STEP_CONFIRMED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STEP_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_BLOCKED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_STARTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_COUNT_RECORDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_MISMATCH_DETECTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_MISMATCH_RESOLVED | RECORD_COMMITTED / FINAL_RECONCILED wg 64 |
| CASH_CONTROL_CHANGED | CASH_SHORTAGE_REPLENISHED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_COMPLETED | terminalny receipt po liczeniu |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_COUNT_RECORDED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CHIP_CONTROL_CHANGED | CHIP_MISMATCH_DETECTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_CONTROL_CHANGED | CHIP_MISMATCH_RESOLVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_GENERATED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_EXPORTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_VERIFIED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_FAILED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | LOCAL_BACKUP_ROTATED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_FAILED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| DEVICE_TRANSFER_CHANGED | TRANSFER_LOCKED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | DEVICE_RETIRED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | DEVICE_ACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | TRANSFER_CANCELLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | EMERGENCY_TAKEOVER | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| MIGRATION_STATUS_CHANGED | MIGRATION_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| MIGRATION_STATUS_CHANGED | MIGRATION_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| MIGRATION_STATUS_CHANGED | MIGRATION_FAILED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| APP_VERSION_CHANGED | APP_UPDATE_ACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| APP_VERSION_CHANGED | APP_ROLLBACK_ACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| BUSINESS_SETTING_CHANGED | BUSINESS_SETTING_CHANGED | bez proponowanej zmiany; pełna walidacja nadal wymagana |

## 6. Wynik
GAP-001 OPEN: ścisły projekt wejścia i binding określony; wymaga sprawdzenia wszystkich zależnych typów, migracji i V0–V6. GAP-002 OPEN: macierz główna określona, literalne skutki i audyt per wariant nadal nieudowodnione. GAP-011 OPEN: rachunek parametryczny, brak kompletnego dowodu rodziny i quota. G1 BLOCKED. Brak nowych decyzji biznesowych, tabel, poleceń, akcji i implementacji. Nazwy pól i source MIXED są techniczną propozycją realizacji istniejących wzorców, nie uprawnieniem do nowego finansowania. Nie wykonano testów aplikacji ani pełnej niezależnej kontroli semantycznej.

## 7. Kontrola konkretnej sprzeczności — blokada
38 wymaga BUY_IN_COMMITTED allocationId:U, 58 wymaga rzeczywistego zaakceptowanego planu START, 64 wymaga towarzyszących obowiązkowych akcji domenowych, 553 zabrania fikcyjnych danych i dopuszcza udokumentowane pominięte finansowanie bez intentu. Dla OPENING bez zachowanego allocationId nie można spełnić jednocześnie tych kontraktów. Nie generować fikcyjnej alokacji. Wymaga rozstrzygnięcia czy istniejący CASH_MISMATCH_RESOLVED RECORD_COMMITTED wystarcza jako audyt rekonstrukcji bez BUY_IN_COMMITTED, czy dopuścić odrębny ścisły wariant istniejącej akcji z referencją batch zamiast allocationId, czy ograniczyć rekonstrukcję OPENING do zachowanego planu. Wariant B zatwierdzony przez właściciela; poniższy §8 zastępuje otwarty wybór. GAP-001/002/011 OPEN, G1 BLOCKED. Kontrola dotyczy konkretnego konfliktu, nie pełnej walidacji 19/86/56.


## 8. Rozstrzygnięcie techniczne wariantu B
DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.
Pełna walidacja pozostałych schematów i ścieżek nie została wykonana. GAP-001/002/011 OPEN; G1 BLOCKED.

## 9. Bezpośrednia konsolidacja
Zaktualizowano 48 (F i provenance), 58 (unia źródeł), 64 (ścisłe pola batch/input), 60 (rozróżnienie fizycznego OperationPayload od publicznej komendy), 62 (atomowa ścieżka). Kontrola statyczna pięciu asercji: gross field PASS; provenance PASS; projection PASS; batch PASS; input PASS. Nie jest to pełna walidacja semantyczna 19/56/86 ani dowód pojemności. GAP-001/002/011 OPEN, G1 BLOCKED.

## 10. Uzupełnienie FINAL-04
65 §8 zawiera rozszerzoną rodzinę obrazów DEC-553 i obliczone granice PASSWORD oraz tablicy bindings. Dowód warunkowy, nie pełna enumeracja. GAP-001/002/011 OPEN; G1 BLOCKED.

