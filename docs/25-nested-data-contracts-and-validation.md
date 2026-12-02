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
|migrationHistory|MigrationValidationResult|
|auditEvents|AuditPayload, łańcuch hashy|
|operationIntents|OperationPayload, PhysicalEffectPlan, PhysicalObservation, RecoveryStep|
|cashReconciliations|CashCount, CashObservation|
|chipInventories|InventoryCounts, InventoryDifference, InventoryObservation|
|backupHistory|BackupVerification, BackupFingerprint|
|deviceTransfers|TransferBinding, TransferReceipt|
Pełne deklaracje pól głównych w 21/22; nie dodawać tabel.

## 3. Polecenia finansowe
CommandEnvelope: contractVersion,commandId,idempotencyKey,authority{databaseId,installationId,dataGenerationId,authorityEpoch,fencingToken,environment},revisions{expectedBusinessRevision,expectedDraftRevision|null,expectedIntentRevision|null},issuedAt,payload,payloadHash. Wynik COMMITTED/ALREADY_COMMITTED/REJECTED/RECOVERY_REQUIRED. Sukces po commit, retry zgodnego planu po sprawdzeniu uprawnień przed odrzuceniem starej rewizji.
Unie według typu: OPENING_BALANCE (gracze,rezerwy,gotówka,kontrola); BUY_IN (sesja,gracz,gotówka,rezerwa,cel,przydział,hash planu); REBUY (sesja,gracz,źródło CASH/RESERVE,kwota,przydział); CARRY_IN (sesja,gracz,kwota); RESERVE_TRANSFER (źródło,cel,kwota,operacja nadrzędna); GAME_SETTLEMENT (sesja,końcowe ilości,rewizja); CASH_WITHDRAWAL (gracz,kwota); REFUND (źródło,kwota,powód); GAME_CANCELLATION (sesja,decyzje zwrotów,żetony); REVERSAL (oryginalna transakcja,powód); CORRECTION (gra,rewizja,migawka,powód,skutki fizyczne). Silnik generuje pozycje i przelicza wartości, UI nie dostarcza dowolnych pozycji. Brak samodzielnej wpłaty.

## 4. Migawki i szkice
GameSnapshotV1: snapshotSchemaVersion,gameId,sessionId,gameNumber,gameDate,origin,chipSet|null,startingLimitCents|null,participants,fundingEvents|null,totals,verification,ledgerTransactionIds,chipMovementIds,startedAt|null,completedAt|null.
ParticipantResult: playerId,playerNameSnapshot,openingContributionCents,rebuyContributionCents,totalContributionCents,openingCashReceivedCents,openingCarryCents,rebuyCount,finalChips,finalValueCents,netResultCents,dataCompleteness. Null tylko rzeczywiście nieznane historyczne. FundingEvent: fundingId,operationIntentId,playerId,type OPENING/REBUY,cashReceivedCents,reserveUsedCents,allocatedCents,cashAddedToReserveCents,issuedChips,transactionIds,movementIds,confirmedAt. GameVerification: status,source,verifiedAt|null,reason|null,evidenceReferences. Operacyjne pełne dane, suma netto zero, zgodność każdego koloru DEC-111. Historyczne poza księgą.
PreparationDraft: gameDate,selectedPlayerIds,fundingProposals,acceptedAllocation|null. CountingDraft: counts,completedPlayerIds,countingStartedAt. CorrectionDraft: baseGameRevisionId,baseSnapshotHash,proposedSnapshot,reason,correctionMode. Każdy z kind i payloadSchemaVersion. Szkic bez skutku księgowego.

## 5. Żetony i ustawienia
ChipCount={colorId,quantity}; pełna lista aktywnych kolorów także z zerem, null tylko nieukończone liczenie; ruchy dodatnie. ColorDefinition wg 20/21; StockThreshold unia PERCENT{percent}/COUNT{quantity}. Plan ruchu: movementPlanId,colorId,chipSetVersionId,denominationCents,quantity,source,destination,playerId|null. Ustawienia ścisłe per klucz: finance.startingLimitCents/defaultBuyInCents/quickRebuyAmounts, chips.activeChipSetVersionId/startProfile/rebuyProfile, ui.theme/language, backup.reminders, statistics.rankingMetric/minimumEfficiencyGames/movingAverageWindow/includeArchivedPlayers/timeZone, application.preferences. Finanse i konfiguracja żetonów biznesowe; prezentacja i filtry techniczne, wpływ na hash projekcji. Nie wyłączać obowiązkowych zabezpieczeń.

## 6. Recovery i audyt
PhysicalEffectPlan={cashInCents,cashOutCents,chipMovements}; PhysicalObservation={observationId,observedAt,cashInCents|null,cashOutCents|null,chipMovements|null,confirmedByOperator,reason|null}. Plan niezmienny, obserwacje trwałe, append-only. RecoveryStep={stepId,version,sequence,action,status,plannedEffect|null,observations,createdAt,confirmedAt|null,reason}. Przed fizycznym krokiem trwały zapis. Jeden root zamiar; nie powtarzać fizycznych działań automatycznie.
CashCount TOTAL{totalCents}/DENOMINATIONS{denominations,totalCents}; CashObservation={observationId,countedAt,count,expectedCashCents,differenceCents,reason|null}. InventoryColorCount={colorId,available,inGame,disabled,missing}; InventoryObservation={observationId,chipSetVersionId,countedAt,counts,reason|null}. Zachować pierwotne i końcowe różnice. Missing ewidencyjne, nie automatyczna klasyfikacja.
AuditPayload ścisła unia według typu z 21/22. SESSION_CANCELLED: sessionId,formerGameId,gameNumber,participantIds,transactionIds,movementIds,closedPoolBalanceCents=0,cashReconciliationId,chipInventoryId|null,numberReleased=true,reason. Hash bez eventHash, z previousEventHash, kolejność technicalRevision+sequenceInCommit. CAS głowy audytu. Pełny katalog payloadów do finalizacji.

## 7. Backup, transfer, migracje
EncryptedBackupV1 i manifest zgodnie z 22: AES256GCM, PBKDF2-SHA256 600000–2000000, salt16B, IV12B, tag128, Base64, opcjonalne GZIP, JCS AAD nagłówka bez payload. BackupPayload={manifest,tables}, dokładnie 19 tabel. Bez kluczy prywatnych, haseł, cache, checkpointów. tableHash wiąże nazwę tabeli; snapshotHash wersję schematu i hashe tabel. recoveryStateHash obejmuje księgę, gry, szkice, zamiary, konfigurację, ruchy, kontrole, uprawnienia i blokady bezpieczeństwa. Wykluczenia tylko bookkeeping backupu, prezentacja UI/statystyk, blokady procesowe i techniczne znaczniki zapisu oraz odpowiadające im zdarzenia audytu. Zamknięta lista konkretnych pól i zdarzeń do finalizacji, nie wykluczać nieznanych domyślnie. Aktualność businessRevision + recoveryStateHash. Restore nowa generacja i atomowa wymiana.
TransferBinding: protocolVersion,transferId,transferNonce,databaseId,sourceInstallationId,targetInstallationId,sourceKeyFingerprint,targetKeyFingerprint,sourceDataGenerationId,sourceBusinessRevision,sourceEpoch,targetEpoch,snapshotHash,recoveryStateHash. Cztery typy request, ready, activation, completed. SignedTransferPackage: packageType,protocolVersion,packageId,issuedAt,signerInstallationId,signerPublicKey,payload,signatureAlgorithm,signature. JWK P-256, P1363 64B Base64, SHA256, JCS bez signature. RETIRED przed aktywacją. Dokładne warianty i profil JWK do finalizacji.
MigrationDescriptor: migrationKey,fromSchemaVersion,toSchemaVersion,minimumAppVersion,requiresBackup,financialImpact,validationProfile,migrationHash. MigrationValidationResult: valid,sourceSchemaVersion,targetSchemaVersion,sourceSnapshotHash,targetSnapshotHash,checks,financialComparison,completedAt. Porównanie sald każdego gracza, puli, transakcji, wyników, ruchów i referencji, nie tylko sum. Niezależne wersje app/schema/backup/snapshot/payload/value/contract/protocol/solver/workUnit/statisticsDefinition/canonicalization. Nieznane wersje odrzucać.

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
