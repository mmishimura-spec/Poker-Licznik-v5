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

## DEC-554 — źródło zamknięcia w istniejących akcjach
`SESSION_PLAYER_REMOVED` i `SESSION_CANCELLED` mają wymagane `fundingClosures` z 58. Bez intentu zdarzenie wraz z własnym receipt jest trwałym źródłem. Dla fizycznego skutku zdarzenie wskazuje terminalny intent i zachowuje jego identyczną listę jako projekcję bez drugiego receipt. Kontekst, kompletność i referencje waliduje się także po restore. [Reguły FC](58-p1-final-approved-contracts.md).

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

Normatywne warunki wystąpienia akcji i StoredOutcome w istniejącym STANDARD wg [62](62-final-03-atomic-write-and-recovery-contracts.md); CASH_MISMATCH_RESOLVED FINAL_RECONCILED tylko po rzeczywistej końcowej zgodności. Wcześniejszy RECORD_COMMITTED jest osobnym wariantem zatwierdzonym przez DEC-551 i dokumentuje rzeczywisty zapis bez zdjęcia blokady. 86 nazw bez zmian.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.

DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.
