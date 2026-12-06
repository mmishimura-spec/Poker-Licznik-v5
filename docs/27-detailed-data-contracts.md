# 27 – Szczegółowe kontrakty danych

**DEC-591–593:** [aktywny kontrakt 52](52-p1-solver-work-proof-validation.md) zastępuje fragmenty o checkpointach solvera, RESUME, księgowaniu pracy/pamięci i odpowiadających im dowodach. Te fragmenty poniżej są historyczne. Recovery danych pozostaje aktywne.

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
DEC-329–376 zatwierdzone. 19 tabel, 621 testów. Dokumentacja bez implementacji.
## 27A–B: zasady i finanse
- DEC-329: Jedno normatywne źródło każdej struktury, pełna definicja pól.
- DEC-330: Procenty maksymalnie cztery miejsca po przecinku, dokładna arytmetyka ułamkowa.
- DEC-331: Jawne null dla wartości nieznanych lub niedotyczących operacji.
- DEC-332: Rozdzielenie publicznych poleceń domenowych od wewnętrznych zapisów księgowych.
- DEC-333: Jednoznaczne zasady zer, null, unikalności i kompletności kolorów.
- DEC-334: Rozłączne warianty PERCENT i COUNT.
- DEC-335: Rozróżnienie nieznanego wykonania od potwierdzonego braku wykonania.
- DEC-336: Ścisły kontrakt per klucz oraz klasyfikacja biznesowa lub techniczna.
- DEC-337: Brak ustawień umożliwiających wyłączenie obowiązkowych blokad.
- DEC-338: Wszystkie kontrakty powiązane z istniejącymi wymaganiami i testami, bez zwiększania liczby 621.
- DEC-339: Rozdzielenie polecenia, planu, zamiaru, zapisów księgowych i wyniku.
- DEC-340: Typowany OPENING_BALANCE z rzeczywistą gotówką, rezerwami i inwentaryzacją.
- DEC-341: Silnik wylicza wykorzystanie rezerwy, wkład i nadwyżkę.
- DEC-342: Rozłączne źródła CASH i RESERVE; statystyki według rzeczywistego wkładu.
- DEC-343: CARRY_IN, RESERVE_TRANSFER i REVERSAL wyłącznie w zatwierdzonych procesach domenowych.
- DEC-344: Kwoty rzeczywiste z obserwacji fizycznych; zwrot powiązany ze źródłem finansowania.
- DEC-345: Typowane liczenie uczestników, wyliczenie wartości przez silnik, pełna zgodność kolorów.
- DEC-346: Decyzje o zwrocie lub zachowaniu gotówki powiązane ze zdarzeniami finansowania.
- DEC-347: METADATA_ONLY, RECORD_CORRECTION, PHYSICAL_CORRECTION.
- DEC-348: Plan korekty generowany przez silnik z różnic migawek, bez zbędnych księgowań.
- DEC-349: Pełny GameSnapshotV1.
- DEC-350: Jawne flagi kompletności wyliczane i sprawdzane przez walidator.
- DEC-351: Tylko skuteczne finansowanie aktualnej rewizji w migawce.
- DEC-352: GameTotals wyliczane i niezależnie weryfikowane.
- DEC-353: VERIFIED, UNVERIFIED, PENDING; zakończona gra operacyjna wyłącznie VERIFIED.
- DEC-354: Ścisła unia COMMITTED, ALREADY_COMMITTED, REJECTED, RECOVERY_REQUIRED.
Normatywne kontrakty bazowe w 25; precyzja procentów maks. 4 miejsca. BUY_IN: A>0, A<=min(L,B+D), carry=min(B,A), reserveAfter=B+D-A. Publiczne polecenia nie przyjmują pozycji księgowych. Korekta ewidencyjna nie oznacza fizycznego przepływu. GameSnapshotV1 i FundingEvent według 25; kompletność flag openingKnown, rebuyKnown, totalContributionKnown, finalValueKnown, finalChipsKnown, netResultKnown, fundingDetailsKnown. GameTotals: participantCount, openingContributionCents, rebuyContributionCents, totalContributionCents, finalValueCents, netResultCents, rebuyCount; historyczne nieznane null. Weryfikacja status VERIFIED/UNVERIFIED/PENDING, source OPERATIONAL_LEDGER/HISTORICAL_MANUAL. Szczegółowe typy dowodów i finansowanie po korekcie pozostają otwarte.
## 27C: audyt
- DEC-355: 14 logicznych kategorii zdarzeń.
- DEC-356: AuditEventV1 ze ścisłym payloadem i kontekstem generacji, rewizji i uprawnień.
- DEC-357: 92 typy zdarzeń, zachowanie zatwierdzonych nazw.
- DEC-358: Zapis audytu wyłącznie przez warstwę domenową.
- DEC-359: Typowane payloady finansowe z referencjami do transakcji, ruchów i zmian sald.
- DEC-360: Trwałe SESSION_CREATED i SESSION_CANCELLED.
- DEC-361: Audyt pełnej zgodności kolorów, zamknięcia puli i obowiązku kontroli gotówki.
- DEC-362: Powiązanie poprzedniej i nowej rewizji, odwróceń oraz rzeczywistych przepływów.
- DEC-363: Audyt wszystkich trwałych przejść statusu zamiaru.
- DEC-364: Niezmienna historia obserwacji i kroków odzyskiwania.
- DEC-365: Zachowanie pierwotnych różnic i potwierdzonych wyników końcowych.
- DEC-366: Hash źródłowej migawki sprzed BACKUP_GENERATED.
- DEC-367: Kontynuacja przywróconego łańcucha z referencją do poprzedniej gałęzi.
- DEC-368: Typowane zdarzenia powiązane z pakietami i zmianami uprawnień.
- DEC-369: SHA-256 z domeną PL5:AUDIT_EVENT:1, pełne zdarzenie bez eventHash.
- DEC-370: Kolejność technicalRevision i sequenceInCommit; sequenceInCommit od zera w transakcji, rewizja techniczna narastająca.
- DEC-371: Błąd zapisu wymaganego audytu wycofuje transakcję biznesową.
- DEC-372: Bez audytu każdego autosave, odczytu, kliknięcia i kroku solvera.
- DEC-373: Zakaz zapisu haseł, kluczy prywatnych i poufnych danych diagnostycznych.
- DEC-374: Pełna historia bez automatycznego usuwania; milion zdarzeń jako cel pojemnościowy.
- DEC-375: Dziennik audytowy tylko do odczytu, filtrowanie i stronicowanie.
- DEC-376: Rozszerzenie parametrów istniejących testów bez zwiększania liczby 621.
AuditEventV1: id,eventSchemaVersion=1,eventKey,eventType,databaseId,installationId,dataGenerationId,authorityEpoch,businessRevision,technicalRevision,sequenceInCommit,correlationId,occurredAt,sessionId|null,playerId|null,operationIntentId|null,payload,previousEventHash|null,eventHash. UUID v4, rewizje całkowite, UTC, SHA256. Kategoria po typie. Hash PL5:AUDIT_EVENT:1 + LF + JCS bez eventHash. CAS głowy; atomowość. Nie zapisywać do uszkodzonej bazy na siłę.
### SYS
- DATABASE_INITIALIZED
- DATA_INTEGRITY_FAILED
- DATA_INTEGRITY_RESTORED
- SAFETY_LOCK_ACTIVATED
- SAFETY_LOCK_RESOLVED
### PLR
- PLAYER_CREATED
- PLAYER_RENAMED
- PLAYER_ARCHIVED
- PLAYER_REACTIVATED
### SES
- SESSION_CREATED
- SESSION_PLAYER_ADDED
- SESSION_PLAYER_REMOVED
- SESSION_STARTED
- SESSION_COUNTING_STARTED
- SESSION_SETTLED
- SESSION_CANCELLED
- HISTORICAL_GAME_RECORDED
- HISTORICAL_GAME_VERIFIED
### FIN
- OPENING_BALANCE_COMMITTED
- BUY_IN_COMMITTED
- REBUY_COMMITTED
- CARRY_IN_COMMITTED
- RESERVE_TRANSFER_COMMITTED
- CASH_WITHDRAWAL_COMMITTED
- REFUND_COMMITTED
- LEDGER_REVERSAL_COMMITTED
### CHP
- CHIP_SET_CREATED
- CHIP_SET_VERSION_CREATED
- CHIP_COLOR_ADDED
- CHIP_COLOR_ARCHIVED
- CHIP_ALLOCATION_ACCEPTED
- CHIP_EXCHANGE_COMMITTED
- CHIP_STOCK_ADDED
- CHIP_STOCK_REMOVED
- CHIP_STOCK_DISABLED
- CHIP_STOCK_ENABLED
- CHIP_STOCK_MISSING
- CHIP_STOCK_FOUND
- CHIP_INVENTORY_ADJUSTED
### COR
- CORRECTION_STARTED
- CORRECTION_CANCELLED
- CORRECTION_COMMITTED
### INT
- INTENT_PREPARED
- INTENT_PHYSICAL_CONFIRMED
- INTENT_RECOVERY_REQUIRED
- INTENT_COMMITTED
- INTENT_CANCELLED
- INTENT_RESOLVED_PARTIAL
- INTENT_RECOVERY_AUTHORIZED
### REC
- RECOVERY_STARTED
- RECOVERY_OBSERVATION_RECORDED
- RECOVERY_STEP_PREPARED
- RECOVERY_STEP_CONFIRMED
- RECOVERY_STEP_CANCELLED
- RECOVERY_COMPLETED
- RECOVERY_BLOCKED
### RCN
- CASH_RECONCILIATION_STARTED
- CASH_COUNT_RECORDED
- CASH_MISMATCH_DETECTED
- CASH_MISMATCH_RESOLVED
- CASH_SHORTAGE_REPLENISHED
- CASH_RECONCILIATION_COMPLETED
- CHIP_INVENTORY_STARTED
- CHIP_INVENTORY_COUNT_RECORDED
- CHIP_MISMATCH_DETECTED
- CHIP_MISMATCH_RESOLVED
- CHIP_INVENTORY_COMPLETED
### BAK
- BACKUP_GENERATED
- BACKUP_EXPORTED
- BACKUP_VERIFIED
- BACKUP_FAILED
- LOCAL_BACKUP_ROTATED
### RST
- RESTORE_STARTED
- RESTORE_COMPLETED
- RESTORE_FAILED
- RESTORE_CANCELLED
### TRF
- TRANSFER_REQUESTED
- TRANSFER_LOCKED
- TRANSFER_TARGET_READY
- DEVICE_RETIRED
- DEVICE_ACTIVATED
- TRANSFER_COMPLETED
- TRANSFER_CANCELLED
- EMERGENCY_TAKEOVER
### MIG
- MIGRATION_STARTED
- MIGRATION_COMPLETED
- MIGRATION_FAILED
- APP_UPDATE_ACTIVATED
- APP_ROLLBACK_ACTIVATED
### CFG
- BUSINESS_SETTING_CHANGED
- TECHNICAL_SETTING_CHANGED
- STATISTICS_EXPORTED
## Status
Katalog 92 nazw zweryfikowany strukturalnie. Pełne ścisłe payloady wszystkich typów nadal otwarte; GAP-001 i G1 niezamknięte. Nie uznawać tego skrótu za pełną specyfikację 27A–C. 27D–G oczekują.

## 27D — zatwierdzone zasady backupu
- DEC-377: LOCAL, EXTERNAL i TRANSFER; transfer jako specjalny wariant kopii zewnętrznej.
- DEC-378: Ścisły BackupManifestV1 z niezależnymi wersjami kanonizacji i hashy.
- DEC-379: Minimalny nagłówek zewnętrzny bez danych biznesowych.
- DEC-380: Uwierzytelnienie wszystkich pól nagłówka poza payload.
- DEC-381: Odrębne funkcje fileChecksum, tableHash, snapshotHash i recoveryStateHash.
- DEC-382: Zakres recoveryStateHash według rozdziału 7 etapu 27D.
- DEC-383: Uwzględnienie tożsamości, uprawnień, stanu i blokad bezpieczeństwa.
- DEC-384: Uwzględnienie ustawień biznesowych, wyłączenie prezentacyjnych.
- DEC-385: Rozdzielenie zastosowania biznesowego i prezentacyjnego strefy czasowej.
- DEC-386: Zamknięta lista siedmiu typów zdarzeń wyłączonych z projekcji aktualności.
- DEC-387: Wyłączenie hashy łańcucha i technicznych rewizji z projekcji audytu, zachowanie kolejności.
- DEC-388: Ocena na podstawie businessRevision i recoveryStateHash.
- DEC-389: Wieloetapowa walidacja zgodnie z rozdziałem 10 etapu 27D.
- DEC-390: Integralność kopii nie oznacza automatycznie aktualności ani uprawnień do restore.
- DEC-391: Zachowanie zatwierdzonych limitów bez usuwania historii.
- DEC-392: Weryfikacja przez istniejące TR, NC i DR bez zwiększania liczby 621.
### Kontrakty
Zewnętrzny nagłówek: format=POKER_LICZNIK_BACKUP, backupFormatVersion=1, cipher=AES-256-GCM, kdf=PBKDF2-SHA256, iterations=600000..2000000, salt Base64 16B, iv Base64 12B, tagLength=128, compression NONE/GZIP, payload Base64 ciphertext+tag. AAD JCS nagłówka bez payload. Lokalny klucz osobny nieeksportowalny; lokalna obudowa wymaga odrębnego kontraktu, nie udawać PBKDF2. Manifest: backupId,backupType LOCAL/EXTERNAL/TRANSFER,environment TEST/PROD,databaseId,sourceInstallationId,dataGenerationId,authorityEpoch,businessRevision,technicalRevision,schemaVersion,appVersion,createdAt,gameState,pendingIntentId|null,tableCounts,tableHashes,snapshotHash,recoveryStateHash,auditHeadHash|null,transferContext|null,manifestVersion=1,canonicalizationVersion=1,snapshotHashVersion=1,recoveryStateHashVersion=1. TableCounts i TableHashes dokładnie 19 kluczy nazw tabel, wartości nieujemne safe integer i SHA256 hex. BackupPayload manifest+tables, wszystkie 19 tabel. Limity 256 MiB plik,512 MiB dekompresja,5 mln rekordów,2 MiB rekord,głębokość32. Retencja 5/5. Weryfikacja: rozmiar, JSON bez duplikatów, nagłówek, parametry, GCM, dekompresja, manifest, środowisko, tabele, liczby/hash, snapshotHash,recoveryStateHash,audyt,FK,finanse,żetony,stany,uprawnienia/transfer. VERIFIED nie oznacza aktualności.
### Projekcja
Pełne players,accounts,games,gameParticipants,gameRevisions,ledgerTransactions,ledgerEntries,chipSets,chipMovements,cashReconciliations,chipInventories. gameDrafts: dane i rewizje. operationIntents: plany, obserwacje, statusy, kroki. migrationHistory: dane schematu i integralności. deviceTransfers: stan i uprawnienia. backupHistory wyłączona tylko z aktualności. metadata: databaseId,installationId,dataGenerationId,schemaVersion,environment,initializationMarker,businessRevision,authorityEpoch,authorityStatus,activeGameId,activeDraftId,activeOperationIntentId,nextGameNumber,cashCheckRequired,chipInventoryRequired,transferId,installationKeyFingerprint,pendingMigrationId,lastRestoreId. Wyłączone technicalRevision,writerFencingToken i czysto techniczne znaczniki czasu. settings: biznesowe finanse, żetony, strefa daty biznesowej; wyłączone prezentacja, przypomnienia, filtry statystyk i strefa prezentacji. Audyt: wyłączyć dokładnie BACKUP_GENERATED,BACKUP_EXPORTED,BACKUP_VERIFIED,BACKUP_FAILED,LOCAL_BACKUP_ROTATED,TECHNICAL_SETTING_CHANGED,STATISTICS_EXPORTED; w pozostałych pominąć eventHash,previousEventHash,technicalRevision,sequenceInCommit, zachować kolejność. Pełny audyt nadal w snapshotHash. Aktualność businessRevision + recoveryStateHash. Nieznane pola odrzucać, nie wykluczać automatycznie.
### Otwarte kwestie
Dokładne pola projekcji migrationHistory, deviceTransfers, gameDrafts, operationIntents oraz lokalna obudowa i samoreferencje transferu wymagają finalizacji. TR31–48, NC53–63, TR49–60, TR72 pozostają istniejącymi testami; brak dowodów wykonania. GAP-001 i G1 otwarte.

## 27E — zatwierdzone kontrakty transferu i migracji
- DEC-393: Cztery ścisłe warianty SignedTransferPackageV1.
- DEC-394: Pierwsze żądanie nie wymaga jeszcze identyfikatora bazy ani hashy migawki.
- DEC-395: Losowy transferNonce o długości 32 bajtów.
- DEC-396: Pełne powiązanie instalacji, kluczy, epok, żądania i migawki.
- DEC-397: Podpisane potwierdzenie zweryfikowanej migawki bez aktywacji.
- DEC-398: Powiązanie z trwałym zdarzeniem DEVICE_RETIRED.
- DEC-399: Powiązanie nowej generacji, zdarzenia aktywacji i kontroli fizycznych.
- DEC-400: Rozdzielenie hashy migawki, manifestu i późniejszych zdarzeń protokołu.
- DEC-401: Ścisły publiczny profil EC P-256 z polami kty, crv, x, y.
- DEC-402: RFC 7638, SHA-256, prezentacja szesnastkowa.
- DEC-403: ECDSA P-256 SHA-256, P1363 64 B, Base64, JCS bez signature.
- DEC-404: InstallationAuthorityRecordV1 poza importowanym backupem i 19 tabelami.
- DEC-405: Blokada zapisu przy konflikcie rekordów uprawnień lub braku lokalnej tożsamości.
- DEC-406: Niezależne wersje kodu, schematu i kontraktów.
- DEC-407: Ścisły MigrationDescriptorV1.
- DEC-408: Migracja bez zmiany wartości biznesowych; NONE lub REPRESENTATION_ONLY.
- DEC-409: Ścisły MigrationValidationResultV1.
- DEC-410: Porównanie indywidualnych sald, wyników, żetonów, zamiarów i audytu.
- DEC-411: Trwałe blokady, atomowość versionchange i brak automatycznego downgrade.
- DEC-412: Wykorzystanie istniejących TR, NC i MG bez zwiększania liczby 621.
SignedTransferPackageV1: packageType,protocolVersion=1,packageId,issuedAt,signerInstallationId,signerPublicKey,payload,signatureAlgorithm=ECDSA-P256-SHA256,signature Base64 64B. PublicKeyJwkV1: kty=EC,crv=P-256,x,y Base64URL bez paddingu 32B; bez d i dodatkowych pól. RFC7638 SHA256, odcisk hex. Podpis JCS bez signature.
TRANSFER_REQUEST (.pokerrequest), podpis celu: transferId,transferNonce Base64 32B,targetInstallationId,targetKeyFingerprint,environment,supportedProtocolVersion=1,supportedSchemaVersions positive integer[].
TransferBindingV1: protocolVersion=1,transferId,transferNonce,databaseId,sourceInstallationId,targetInstallationId,sourceKeyFingerprint,targetKeyFingerprint,sourceDataGenerationId,sourceBusinessRevision,sourceEpoch,targetEpoch,backupId,snapshotHash,recoveryStateHash,requestHash. targetEpoch=sourceEpoch+1.
TARGET_READY (.pokerreceipt), podpis celu: binding,stagedSnapshotHash,backupFileChecksum,validationProfileVersion,validationPassed=true,readyAt.
SOURCE_ACTIVATION (.pokeractivation), podpis źródła: binding,readyReceiptHash,sourceAuthorityStatus=RETIRED,retirementEventHash,retiredAt,retirementTechnicalRevision.
ACTIVATION_COMPLETED (.pokerreceipt), podpis celu: binding,activationPackageHash,targetDataGenerationId,targetAuthorityStatus=ACTIVE,activationEventHash,cashReconciliationId,chipInventoryId,activatedAt.
Źródło ACTIVE -> TRANSFER_PENDING przed snapshotem -> RETIRED przed wydaniem aktywacji; cel UNASSIGNED -> ACTIVATION_PENDING -> ACTIVE po walidacji podpisu i kontroli fizycznej. Retry idempotentny, anulowanie wyłącznie przed RETIRED i wydaniem pakietu. Brak timeout unlock. Snapshot przed zapisem własnych hashy; manifest poza hashowanymi tabelami; DEVICE_RETIRED nie zawiera hasha przyszłego pakietu.
InstallationAuthorityRecordV1: installationId,databaseId,keyFingerprint,authorityStatus,highestKnownEpoch,retirementTransferId|null,retirementEventHash|null,retiredAt|null. Magazyn techniczny poza backupem i 19 tabelami. Konflikt lub brak lokalnej tożsamości blokuje zapis; restore nie przywraca ACTIVE z pliku. Brak globalnej blokady offline, usunięcie pamięci może usunąć rekord.
MigrationDescriptorV1: descriptorVersion=1,migrationKey,fromSchemaVersion,toSchemaVersion,minimumAppVersion,requiresBackup=true,financialImpact NONE/REPRESENTATION_ONLY,validationProfile,migrationHash. MigrationValidationResultV1: validationVersion=1,migrationKey,valid,sourceSchemaVersion,targetSchemaVersion,sourceSnapshotHash,targetSnapshotHash,checks,financialComparison,completedAt. Porównanie CASH, rezerw każdego gracza, pul każdej sesji, skutków księgi, tożsamości/statusu graczy, wszystkich rewizji, ilości kolorów, historycznych nominałów, zamiarów, audytu, uprawnień i FK. Sekwencyjnie: preflight, aktualny VERIFIED backup, trwała blokada, przygotowanie, versionchange, walidacja przed commit, ponowna walidacja, odblokowanie zgodnego kodu. Abort przed commit; po commit zgodny kod/tryb naprawczy, bez downgrade i automatycznego rollback księgi. TR01–30, TR59–72, NC65–68; MG według istniejącego katalogu.
Otwarte: atomowość między magazynami, dokładne hashy pakietów, profil walidacji migracji i typy zagnieżdżone, pełne payloady audytu i projekcja backupu. G1 i GAP-001 pozostają otwarte. Nie implementować.

## 27F — zatwierdzone kontrakty
- DEC-413: Ścisły kontrakt wejścia SolverInputV1 z kontekstem danych, wersjami i budżetem.
- DEC-414: Zamknięte warianty komunikatów Controller–Worker.
- DEC-415: Odrębny attemptId dla każdej próby solvera.
- DEC-416: Ścisły SolverResultV1, zachowanie dziesięciu statusów.
- DEC-417: Kanoniczne skrócone ułamki, dodatni mianownik i zero 0/1.
- DEC-418: Odrębne struktury START i REBUY, bez zmiany priorytetów.
- DEC-419: Typowany SolverProofV1; timeout i heurystyka nie dowodzą optimum.
- DEC-420: AcceptedAllocationV1, niezależna walidacja i CAS.
- DEC-421: Brak zapisów finansowych i trwałych tabel wyników solvera.
- DEC-422: StatisticsProjectionContextV1, odrzucanie nieaktualnych projekcji.
- DEC-423: Ścisła unia sześciu wariantów MetricValueV1, w tym SQUARE_ROOT.
- DEC-424: MetricResultV1 z licznikami kwalifikacji danych.
- DEC-425: HALF_AWAY_FROM_ZERO wyłącznie na potrzeby prezentacji.
- DEC-426: RankingEntryV1, dokładne porównania i jawne przyczyny wykluczenia.
- DEC-427: Wersjonowany StatisticsExportV1.
- DEC-428: Odrębne ścisłe warianty FULL i PSEUDONYMIZED.
- DEC-429: Pseudonimy generowane osobno dla każdego eksportu, spójne wewnątrz raportu.
- DEC-430: Zatwierdzony format CSV oraz ochrona pól tekstowych przed formułami.
- DEC-431: Ścisły DomainErrorV1 z wersją i typowanymi szczegółami.
- DEC-432: Zachowanie wszystkich 23 istniejących kodów podstawowych.
- DEC-433: INFO, WARNING, ERROR, CRITICAL.
- DEC-434: Retryable nie zezwala na automatyczne powtarzanie działań fizycznych.
- DEC-435: Bez haseł, kluczy, surowych payloadów i stack trace w komunikatach użytkownika.
- DEC-436: Wykorzystanie istniejących SV, AV, NC i ST bez zwiększania liczby 621.
SolverInputV1: requestId,contractVersion=1,solverVersion SemVer,workUnitVersion=1,mode START/REBUY,databaseId,dataGenerationId,installationId,authorityEpoch,businessRevision,draftRevision|null,sessionId,gameNumber,chipSetVersionId,players[{playerId,targetCents}],colors[{colorId,denominationCents,availableCount,workingStockCount,reserveThresholdCount}],profile{smallPercent,mediumPercent,largePercent},budget{maxTimeMs,maxMemoryBytes,maxWorkUnits},inputHash. Limity wg 24. Komunikaty SOLVE(input), CANCEL(requestId), RESUME(requestId,inputHash,resumeToken); STARTED(requestId,inputHash), PROGRESS(requestId,metrics,phase), INCUMBENT(requestId,allocation,objectiveVector), RESULT(requestId,result), CANCELLED(requestId,metrics), ERROR(requestId,error); wspólna wersja i attemptId. Bez fikcyjnego procentu postępu.
SolverResultV1: contractVersion,requestId,attemptId,inputHash,solverVersion,workUnitVersion,status,allocation|null,allocatedValues|null,unallocatedValues|null,remainingStock|null,objectiveVector|null,proof,warnings,metrics,elapsedMs,workUnits,terminationReason,resumeToken|null. Statusy EXACT_OPTIMAL,EXACT_FEASIBLE,PARTIAL_OPTIMAL,PARTIAL_FEASIBLE,INFEASIBLE_PROVEN,TIMEOUT_UNKNOWN,CANCELLED,INVALID_INPUT,STALE_RESULT,ERROR. Tylko pierwsze cztery mogą zostać zaakceptowane po AV; częściowe wymagają jawnej zgody. ExactRationalV1 numerator/denominator kanoniczne ciągi cyfr, skrócone, dodatni mianownik, zero 0/1. START: exactFulfillment,minimumFulfillmentRatio,totalAllocatedCents,maximumPairDistance,totalPairDistance,profileDeviation,incrementalStockShortage,tieBreakVector; REBUY: allocatedCents,chipCount,smallDenominationUsageVector,incrementalStockShortage,tieBreakVector. Kierunki i wzory wg 24. SolverProofV1: proofType NONE/EXHAUSTIVE/BOUND/CONTRADICTION,searchComplete,exactFeasibility FEASIBLE/INFEASIBLE_PROVEN/UNKNOWN,provenObjectives,nodesVisited,nodesPruned,truncated,terminationReason. AcceptedAllocationV1: allocationId,source SOLVER/MANUAL,inputHash,planHash,solverVersion|null,solverStatus|null,allocation,partialAccepted,partialAcceptanceReason|null,acceptedAt. AV i CAS, przed fizycznym wydaniem trwały zamiar.
StatisticsProjectionContextV1: databaseId,dataGenerationId,businessRevision,statisticsDefinitionVersion,settingsHash,filtersHash. MetricValueV1: MONEY{cents},INTEGER{value},RATIONAL{value},DECIMAL{value,precision},SQUARE_ROOT{radicand},UNAVAILABLE{reason}. MetricResultV1: metricId,value,eligibleGameCount,excludedGameCount,totalGameCount,warnings. RankingEntryV1: playerId,playerName,rank|null,metricId,metricValue,eligibleGameCount,eligible,exclusionReason|null. Dokładne porównania, remisy 1,1,3; HALF_AWAY_FROM_ZERO tylko prezentacja.
StatisticsExportV1: format=POKER_LICZNIK_STATISTICS,exportFormatVersion=1,statisticsDefinitionVersion,reportType,privacyMode FULL/PSEUDONYMIZED,currency=PLN,generatedAt,businessRevision|null,dataGenerationId|null,filters,players,metrics,warnings. Odrębne ścisłe warianty; pseudonimizowany bez trwałych ID, generacji i rewizji, pseudonimy per eksport. CSV UTF8 BOM, średnik, przecinek dziesiętny, CRLF, YYYY-MM-DD, ochrona tekstów przed formułami, nie zmieniać ujemnych kwot. PRINT przez systemowy druk.
DomainErrorV1: errorSchemaVersion=1,code,severity INFO/WARNING/ERROR/CRITICAL,messageKey,correlationId,retryable,recoveryRequired,details ścisła unia wg 23 kodów z 25. Retryable nie powtarza fizycznych działań; niepewność oznacza recovery. Bez poufnych danych i stack trace. SV01–84, AV01–20, NC69–95, ST wg 23. Otwarte: typy pomocnicze, zakresy hashy, metryki, payloady błędów, eksport per raport. G1 i GAP-001 otwarte.

## 27G – zatwierdzone decyzje
- DEC-437: Rozdzielenie reguł domenowych, schematów tabel i szczegółowych kontraktów.
- DEC-438: AuditEventV1 zastępuje starszą definicję auditEvents.
- DEC-439: Aktualizacja indeksów AuditEventV1.
- DEC-440: Współdzielone ścisłe struktury pomocnicze i osobny kontrakt każdego z 92 zdarzeń.
- DEC-441: LocalBackupEnvelopeV1 z kluczem LOCAL_KEY.
- DEC-442: Pełne rekordy szkiców, zamiarów, migracji i transferów z zatwierdzonymi wykluczeniami.
- DEC-443: Weryfikacja kopii transferowej względem zamrożonej migawki i podpisanego protokołu.
- DEC-444: Trwały AuthorityTransitionIntentV1 w magazynie technicznym.
- DEC-445: Blokada finansów przy niedokończonym przejściu; zgodność obu magazynów przed aktywacją lub wydaniem pakietu.
- DEC-446: backupId jawne null przed utworzeniem zweryfikowanego backupu transferowego.
- DEC-447: CapacityPreflightV1 przed operacją fizyczną z uwzględnieniem rozliczenia i recovery.
- DEC-448: Siedem pakietów 27G bez rozszerzania funkcjonalności i katalogu testów.
Szczegółowy projekt katalogu: [28](28-audit-event-contracts.md). LocalBackupEnvelopeV1: format POKER_LICZNIK_LOCAL_BACKUP, backupFormatVersion=1,cipher AES-256-GCM,keySource LOCAL_KEY,keyId UUID,iv Base64 12B,tagLength128,compression NONE/GZIP,payload Base64; AAD bez payload. Pełne rekordy gameDrafts,operationIntents,migrationHistory,deviceTransfers w recoveryStateHash. AuthorityTransitionIntentV1: transitionId,contractVersion=1,databaseId,installationId,transferId|null,previousStatus,targetStatus,previousEpoch,targetEpoch,transitionStatus PREPARED/MAIN_COMMITTED/TECHNICAL_COMMITTED/COMPLETED,createdAt,completedAt|null. Niedokończone przejście blokuje finanse. CapacityPreflightV1 wymaga dalszego projektu. G1 otwarta.

Doprecyzowania SolverInputV1/SolverResultV1 i komunikatów 27F w [51](51-p1-solver-contracts.md). Otwarte jednostki pracy i pełna kontrola typów pomocniczych; nie zmieniać celów solvera.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.
