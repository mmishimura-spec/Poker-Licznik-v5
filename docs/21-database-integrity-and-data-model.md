# 21 – Model danych i integralność IndexedDB
Zatwierdzone DEC-137–160. Dokumentacja, nie implementacja. 19 tabel. W razie rozbieżności obowiązują zatwierdzone decyzje, zwłaszcza DEC-111 i DEC-143.

## Typy i schemat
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
Pola: gameId,draftId:UUID; state:enum; draftRevision,baseBusinessRevision:R; baseGameRevisionId:UUID?; payload:Snapshot; payloadSchemaVersion:int; updatedAt:TS.
Indeksy: `gameId, &draftId, state, updatedAt`.

### 11. settings
Pola: key:string; value:typed JSON; valueSchemaVersion:int; revision:R; updatedAt:TS.
Indeksy: `key`.

### 12. metadata
Pola: id:ROOT; databaseId,installationId,dataGenerationId:UUID; schemaVersion:int; businessRevision,technicalRevision:R; initializationMarker:enum; environment:TEST/PROD; authorityEpoch:int; authorityStatus:enum; activeGameId,activeDraftId,activeOperationIntentId:UUID?; nextGameNumber:int; cashCheckRequired,chipInventoryRequired:boolean; activatedAt,lastTransferAt:TS?; transferId:UUID?; lastBusinessCommitAt,lastTechnicalCommitAt:TS?; createdAt:TS.
Indeksy: `id`.

### 13. migrationHistory
Pola: id:UUID; migrationKey:string; migrationType:INITIALIZATION/SCHEMA; source:string; fromSchemaVersion:int?; toSchemaVersion:int; historicalGameId,backupId:UUID?; status:enum; startedAt:TS; migratedAt:TS?; validationResult:Snapshot?; errorCode:string?.
Indeksy: `id, &migrationKey, migrationType, status, toSchemaVersion, startedAt`.

### 14. auditEvents
Rekord AuditEventV1 normatywnie w 27 (DEC-438); payloady w 28 po akceptacji.
Indeksy: `id, &eventKey, eventType, sessionId, playerId, operationIntentId, correlationId, &[technicalRevision+sequenceInCommit], occurredAt`.

### 15. operationIntents
Pola: id:UUID; idempotencyKey:string; payloadHash:H; operationType:enum; sessionId,playerId:UUID?; status:PREPARED/PHYSICAL_CONFIRMED/RECOVERY_REQUIRED/COMMITTED/CANCELLED/RESOLVED_PARTIAL; activeSlot:ACTIVE or absent; expectedBusinessRevision,intentRevision:R; dataGenerationId:UUID; authorityEpoch:int; amountCents:M?; plannedCashInCents,plannedCashOutCents,cashBeforeCents:M; actualCashInCents,actualCashOutCents:M?; plannedChipMovements:array; actualChipMovements:array?; recoverySteps:array; payload:Snapshot; committedTransactionIds,committedMovementIds:UUID[]; resolutionType:enum?; resolutionReason:string?; createdAt:TS; confirmedAt,resolvedAt:TS?.
Indeksy: `id, &idempotencyKey, &activeSlot, status, sessionId, playerId, createdAt`.

### 16. cashReconciliations
Pola: id:UUID; sessionId:UUID?; trigger:enum; businessRevision:R; expectedCashCents:M; actualCashCents:M?; differenceCents:signed M?; denominationCounts:array?; status:PENDING/MATCHED/MISMATCH/RESOLVED; causeCode:CR01–CR10?; reason:string?; resolutionType:enum?; resolutionTransactionIds,operationIntentIds:UUID[]; finalExpectedCashCents,finalActualCashCents:M?; observations:array; createdAt:TS; resolvedAt:TS?.
Indeksy: `id, sessionId, status, trigger, businessRevision, createdAt`.

### 17. chipInventories
Pola: id,chipSetId,chipSetVersionId:UUID; sessionId:UUID?; trigger:enum; businessRevision:R; expectedCounts:array; actualCounts,differences,finalCounts:array?; status:enum; causeCodes:array; reason:string?; movementIds,operationIntentIds:UUID[]; observations:array; createdAt:TS; completedAt:TS?.
Indeksy: `id, chipSetId, chipSetVersionId, sessionId, status, createdAt`.

### 18. backupHistory
Pola: id:UUID; backupType:LOCAL/EXTERNAL/TRANSFER; databaseId,dataGenerationId:UUID; businessRevision,technicalRevision:R; schemaVersion,formatVersion:int; environment:TEST/PROD; checksum:H; fileSize:int; fileName:string?; encryptionType:AES_256_GCM/NONE; status:enum; createdAt:TS; exportedAt,verifiedAt:TS?; errorCode:string?.
Indeksy: `id, backupType, status, businessRevision, createdAt, verifiedAt`.

### 19. deviceTransfers
Pola: id,databaseId:UUID; sourceInstallationId,targetInstallationId:UUID?; sourceEpoch,targetEpoch:int; backupId:UUID?; transferType:PLANNED/EMERGENCY; status:enum; sourceBusinessRevision:R; cashReconciliationId,chipInventoryId:UUID?; createdAt:TS; sourceRetiredAt,activatedAt,completedAt:TS?; reason:string?.
Indeksy: `id, status, databaseId, backupId, createdAt`.

ColorDefinition: colorId UUID, displayName string, displayColor HEX RGB, denominationCents M, displayOrder int, status ACTIVE/DISABLED/ARCHIVED, lowStockThreshold procent lub sztuki, createdAt TS, archivedAt TS?. 1–12 aktywnych, unikalne nazwy i nominały 5–10000 gr, niezmienne wersje. Settings: finance.startingLimitCents, finance.defaultBuyInCents, finance.quickRebuyAmounts, chips.activeChipSetVersionId, chips.startProfile, chips.rebuyProfile, ui.theme, ui.language, backup.reminders, application.preferences; ścisły schemat per klucz. Nazwy NFC, trim, redukcja spacji, ujednolicenie wielkości liter, zachowanie polskich znaków. Bez automatycznego scalania. Archiwizacja tylko bez dodatniego salda i aktywnego uczestnictwa.

## Referencje i anulowanie
FK logiczne, nie natywne: playerId → players; gameId → games; revisionId/baseGameRevisionId/currentRevisionId/previousRevisionId → gameRevisions (ta sama gra); accountId → accounts; transactionId i reversalOf księgi → ledgerTransactions; reversalOf ruchu → chipMovements; chipSetVersionId/previousVersionId → chipSets; operationIntentId i tablice ID → odpowiednie rekordy; backupId → backupHistory; transferId → deviceTransfers; cashReconciliationId → cashReconciliations; chipInventoryId → chipInventories; activeDraftId → gameDrafts.draftId. ownerId zależnie od typu: gracz, sesja albo null. accountKey CASH:PLN, RESERVE:<playerId>, POOL:<sessionId>, OPENING:PLN. Każda sesja operacyjna ma trwałe SESSION_CREATED w audycie. sessionId w księdze, ruchach, zamiarach, kontrolach i audycie wskazuje tę sesję nawet po usunięciu games. Zdarzenie zawiera numer, UUID gry i konfigurację. SESSION_CANCELLED zachowuje skład, wynik uzgodnienia i ID transakcji. Atomowo zamknąć pulę (zero), uzgodnić żetony i gotówkę, usunąć games, gameParticipants i gameDrafts, zachować księgę, ruchy, konto, zamiary i audyt. Bez CANCELLED w games. DEC-143: numer anulowanej gry wraca do nextGameNumber w tym samym commit; kolejna gra dostaje ten numer, ale nowe gameId i sessionId. Numer nie jest kluczem referencyjnym; unikalny tylko w istniejących games. Nie usuwać danych finansowych kaskadowo. Uczestnik REMOVED może zostać ponownie wybrany w przygotowaniu przez ten sam rekord, bez kolizji pozycji. 2–12 aktywnych przy starcie.

## Transakcje i rewizje
Każdy zapis przez warstwę domenową, nie UI ani Worker. Walidacja typów Zod, referencji, unikalności, niezmienników i stanu w transakcji. Zakres obejmuje wszystkie odczyty i zapisy operacji, w tym ROOT i audyt. PREPARED i PHYSICAL_CONFIRMED w osobnych trwałych transakcjach; końcowy commit atomowo księga, ruchy, zamiar, stan, rewizje i audyt. Nie oczekiwać na UI, sieć, Worker, plik ani kryptografię wewnątrz transakcji; przygotować poza nią, sprawdzić ponownie CAS. Nie połykać błędów zapisu. Sukces dopiero po zakończeniu transakcji. Atomowość nie gwarantuje trwałości fizycznej gotówki ani nośnika.
Zakresy zapisu (plus wszystkie odczyty walidacyjne, metadata i auditEvents):
- inicjalizacja: players, accounts, games, gameParticipants, gameRevisions, ledgerTransactions, ledgerEntries, chipSets, chipMovements, settings, migrationHistory;
- przygotowanie: games, gameParticipants, accounts, gameDrafts;
- zamiar/potwierdzenie: operationIntents;
- wpisowe/dokupienie: ledgerTransactions, ledgerEntries, chipMovements, operationIntents, gameDrafts jeśli dotyczy;
- wymiana: chipMovements, operationIntents;
- wypłata: ledgerTransactions, ledgerEntries, operationIntents;
- rozliczenie/korekta: games, gameRevisions, accounts jeśli dotyczy, ledgerTransactions, ledgerEntries, chipMovements jeśli dotyczy, gameDrafts, operationIntents jeśli dotyczy;
- anulowanie: games, gameParticipants, gameDrafts, accounts, ledgerTransactions, ledgerEntries, chipMovements, operationIntents;
- kontrola gotówki: cashReconciliations; inwentaryzacja: chipInventories, chipMovements jeśli dotyczy; konfiguracja: chipSets, settings.
businessRevision +1 przy zmianie biznesowej, technicalRevision +1 przy każdym zatwierdzonym zapisie głównej bazy; draftRevision i intentRevision +1 przy zmianie odpowiedniego rekordu. Numer rewizji gry osobny. Backup bookkeeping i motyw UI tylko techniczne. Blokady bezpieczeństwa biznesowe. CAS wewnątrz transakcji: databaseId, dataGenerationId, installationId, authorityEpoch, oczekiwana rewizja biznesowa oraz właściwa lokalna; dla zapisu technicznego odpowiednia rewizja/warunki. Po restore nowy dataGenerationId; stare instancje odrzucane nawet przy identycznej rewizji. Fizycznie wykonana operacja przy konflikcie wymaga recovery.
Idempotencja: trwały klucz, hash niezmiennego planu, deterministyczne klucze podrzędne; zgodny retry zwraca zapisany wynik przed odrzuceniem starej rewizji, po sprawdzeniu kontekstu generacji i uprawnień. Inny hash = konflikt. Unikalny reversalKey tylko dla odwróceń. Aktywny zamiar activeSlot=ACTIVE, zakończony bez pola; ROOT zgodny. Audyt Home append-only bez previousEventHash i eventHash (33/38/44), kolejność technicalRevision+sequenceInCommit w zachowanej gałęzi, nie zegar. Format kanoniczny hashy do doprecyzowania przed kodem.

## DBI
- DBI-01: Dokładnie jeden ROOT.
- DBI-02: Jedno CASH.
- DBI-03: Jedna rezerwa per gracz.
- DBI-04: Jedna pula per sesja operacyjna.
- DBI-05: Suma pozycji transakcji zero.
- DBI-06: Salda naturalne nieujemne.
- DBI-07: CASH = rezerwy + aktywne pule.
- DBI-08: Zamknięta/anulowana pula zero.
- DBI-09: Maksymalnie jedna aktywna gra.
- DBI-10: Maksymalnie jeden szkic.
- DBI-11: Maksymalnie jeden aktywny zamiar.
- DBI-12: Wszystkie wymagane referencje istnieją.
- DBI-13: Brak podwójnego odwrócenia transakcji.
- DBI-14: Brak podwójnego odwrócenia ruchu.
- DBI-15: Ilości nieujemne.
- DBI-16: 1–12 aktywnych kolorów.
- DBI-17: Nominały 5–10000 gr.
- DBI-18: Unikalne aktywne nominały.
- DBI-19: Nominał historyczny zgodny z wersją.
- DBI-20: Aktualna rewizja należy do gry.
- DBI-21: Brak cykli rewizji.
- DBI-22: Numer unikalny w istniejących grach; numer anulowanej sesji ponownie używany, sessionId nigdy.
- DBI-23: Historyczna gra poza księgą.
- DBI-24: Zgodność wartości puli i ilości każdego koloru przed rozliczeniem (DEC-111).
- DBI-25: Wycofane urządzenie bez zapisu.
- DBI-26: Izolacja TEST/PROD.
- DBI-27: Nieznane fizyczne wartości nie są zerem.
- DBI-28: ROOT zgodny z aktywną grą/szkicem/zamiarem.
- DBI-29: Brak nieuzasadnionych przerw audytu.
- DBI-30: Zatwierdzone rewizje, księga i ruchy niezmienne.
## Limity i wydajność
Kwota użytkowa 1 gr–100000 zł; rezerwa 1000000 zł; CASH 10000000 zł; pula 1000000 zł; 100000 żetonów per kolor; nazwa gracza 80, koloru 40, uzasadnienie 2000 znaków; głębokość importu 32. Limity pojedynczej operacji nie ograniczają sumy atomowej korekty; kontrola overflow obowiązkowa. Cele testowe, nie automatyczna retencja: 1000 graczy, 10000 gier, 250000 transakcji, po 1000000 pozycji, ruchów i zdarzeń audytu. Projekcje sald, kasetki i statystyk wyłącznie odbudowywalne w pamięci. Brak dodatkowych tabel.
## Start, backup, migracja
Pełna walidacja przed finansami; brak ROOT przy danych = DATA_INVALID, bez resetu. Pusta baza wymaga jawnego wyboru inicjalizacji/restore, nie automatycznej inicjalizacji. TEST/PROD osobne origin i nazwy PokerLicznik5_TEST/PokerLicznik5_PROD, import między nimi zakazany. Restore według 16: zabezpieczenie aktualnych danych, pełna walidacja, atomowa wymiana, nowa generacja, kontrola gotówki i kasetki, bez automatycznego przeniesienia uprawnień. Pięć lokalnych snapshotów poza 19 tabelami, pięć zewnętrznych kopii. Weryfikacja backupu nie może unieważniać samej siebie przez techniczny zapis historii; zmiana szkicu/zamiaru istotna dla odzyskania wymaga aktualnej kopii. Szczegóły protokołu transferu, statusów, zagnieżdżonych snapshotów, kanonizacji, limitów bajtowych i wydajności pozostają do dopracowania przed implementacją. Brak globalnej blokady niezależnych urządzeń offline.
## Testy DI
- DI01: 19 tabel.
- DI02: Klucze główne.
- DI03: Unikalność ID.
- DI04: Duplikat nazwy.
- DI05: Duplikat CASH.
- DI06: Duplikat rezerwy.
- DI07: Duplikat puli.
- DI08: Duplikat numeru istniejącej gry.
- DI09: Duplikat uczestnika.
- DI10: Duplikat pozycji.
- DI11: Brak FK.
- DI12: Błędny typ.
- DI13: Błędny UUID.
- DI14: Błędna data.
- DI15: Nieznany enum.
- DI16: Nominał poza zakresem.
- DI17: Limit kwoty.
- DI18: Overflow.
- DI19: Brak ROOT przy danych.
- DI20: Jawna inicjalizacja pustej bazy.
- DI21: Niezbilansowana transakcja.
- DI22: Jedna pozycja.
- DI23: Pozycja bez nagłówka.
- DI24: Ujemne saldo.
- DI25: Niezgodność CASH.
- DI26: Edycja księgi.
- DI27: Podwójne odwrócenie transakcji.
- DI28: Podwójne odwrócenie ruchu.
- DI29: Ujemna ilość.
- DI30: Niezgodny historyczny nominał.
- DI31: Zmiana migawki.
- DI32: Niezgodna pula.
- DI33: Różne kolory mimo zgodnej wartości: blokada.
- DI34: Anulowanie bez osierocenia.
- DI35: Anulowana gra poza statystykami.
- DI36: Ponowne użycie numeru anulowanej sesji z nowymi UUID, bez scalenia historii.
- DI37: Błąd w połowie zapisu.
- DI38: Awaria po nagłówku.
- DI39: Awaria przed ruchami.
- DI40: Awaria po commit przed komunikatem.
- DI41: Stara rewizja biznesowa.
- DI42: Stara rewizja szkicu.
- DI43: Stara rewizja zamiaru.
- DI44: Zmiana tylko techniczna.
- DI45: Podwójne kliknięcie.
- DI46: Ten sam klucz inny plan.
- DI47: Dwie świadome identyczne operacje.
- DI48: Drugi aktywny zamiar.
- DI49: Druga aktywna gra.
- DI50: Równoczesny zapis.
- DI51: Uszkodzona FK w kopii.
- DI52: Odtworzenie starszej generacji.
- DI53: Zapis starej generacji.
- DI54: Wycofane urządzenie.
- DI55: TEST do PROD.
- DI56: Awaria migracji.
- DI57: Uszkodzenie łańcucha audytu.
- DI58: Brak miejsca.
- DI59: Losowe operacje i DBI.
- DI60: Pojemność i wydajność fizycznych urządzeń.
Wszystkie obowiązkowe, minimum 95% pokrycia linii warstwy integralności. Testy niewykonane. 369 scenariuszy projektowych łącznie.
## Decyzje
- DEC-137: UUID v4, osobna numeracja biznesowa.
- DEC-138: Całkowite grosze, bezpieczna arytmetyka i BigInt pośrednio.
- DEC-139: Unikalne znormalizowane nazwy także archiwalnych.
- DEC-140: Archiwizacja blokowana przy dodatnim saldzie lub aktywnym uczestnictwie.
- DEC-141: Unikalny accountKey, saldo z księgi.
- DEC-142: Trwały sessionId, SESSION_CREATED i SESSION_CANCELLED.
- DEC-143: Ponowne wykorzystanie numeru anulowanej sesji.
- DEC-144: Walidacja wszystkich referencji w domenie.
- DEC-145: Osobne rewizje biznesowa, techniczna, szkicu i zamiaru.
- DEC-146: Nowy dataGenerationId po odtworzeniu lub zastąpieniu.
- DEC-147: CAS w transakcji z generacją i urządzeniem.
- DEC-148: Trwały klucz, hash planu, deterministyczne klucze podrzędne.
- DEC-149: Niezmienne księga i ruchy, odwrócenia i nowe rekordy.
- DEC-150: Unikalny activeSlot i metadata.
- DEC-151: Niezmienny audyt z łańcuchem SHA-256.
- DEC-152: Pełna walidacja przed finansami.
- DEC-153: DATA_INVALID bez automatycznego resetu.
- DEC-154: Limity rozdziału 14 specyfikacji.
- DEC-155: Cele pojemnościowe do testów.
- DEC-156: Projekcje w pamięci, bez tabel.
- DEC-157: Atomowe skutki, osobne etapy fizycznego zamiaru.
- DEC-158: Osobne origin, nazwy baz i walidacja środowiska.
- DEC-159: 19 tabel, indeksy i 30 DBI.
- DEC-160: 60 DI i minimum 95% pokrycia linii integralności.

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

Rozszerzenia pól metadata, backupHistory, deviceTransfers, migrationHistory, auditEvents i operationIntents: rozdział 17 dokumentu 22. Magazyn techniczny poza 19 tabelami.

DEC-211–212: projekcje w pamięci, klucz generacja/rewizja biznesowa/wersja definicji/hash ustawień i filtrów. Nadal 19 tabel.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
19 ścisłych schematów; pozycja REMOVED zachowana, nowy gracz nowa pozycja. JCS z domenami hashy. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

## Doprecyzowanie DEC-111 — DEC-534
Doprecyzowanie DEC-111: rozliczenie rozgrywki wymaga jednoczesnej pełnej zgodności wartości finansowej puli oraz ilości żetonów każdego koloru ze stanem ewidencyjnym wynikającym ze wszystkich zatwierdzonych ruchów. Dopuszcza się uwzględnianie rzeczywistych, udokumentowanych i zweryfikowanych ruchów nieplanowanych zgodnie z DEC-532 i DEC-533. Uzgodnienie nie może polegać na modyfikacji pierwotnej historii, fikcyjnych ruchach, automatycznym wyrównywaniu różnic ani zmianie wyników finansowych. Niewyjaśniona rozbieżność wartości lub ilości dowolnego koloru uniemożliwia rozliczenie. Zachowuje się zerową tolerancję, obowiązek inwentaryzacji po wykryciu różnicy oraz zakaz rozliczenia niezweryfikowanego.
Oczekiwane ilości wynikają z zatwierdzonej ewidencji netto danej sesji (w tym rzeczywistych, prawidłowo zatwierdzonych ruchów recovery), nie z samego planu wydania ani z niezatwierdzonej obserwacji. Pozostałe warunki domenowe i bezpieczeństwa zachowane. Szczegóły: [42 §11](42-p1-write-safety.md).

P1-FIN po DEC-540: [48](48-p1-fin-final-contracts.md) — tożsamość finansowania, dowody przypisania grupowego i atomowa korekta; pozostałe warunki jawnie OPEN. Bez zmiany reguł finansowych.

P1-FINAL (2026-12-02): [56](56-p1-final-audit.md) i [macierz przeglądu](traceability/p1-final-review.json). 19/56/86 zinwentaryzowane; FINAL-01–04 pozostają rzeczywistymi blokerami kontraktów. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.
