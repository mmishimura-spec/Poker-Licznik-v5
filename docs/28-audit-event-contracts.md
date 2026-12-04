# 28 – Katalog kontraktów audytu (27G.2)

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
Status: szczegółowy projekt do kontroli semantycznej; nowe pola pomocnicze są propozycją, nie nowymi zatwierdzonymi decyzjami. Normatywny po akceptacji. DEC-355–376, 438–440. Bez kodu.
## Reguły wspólne
Każdy wiersz definiuje osobny zamknięty payload, wszystkie wymienione pola obowiązkowe, ? oznacza jawne null, [] tablicę. Brak dodatkowych kluczy. U UUIDv4; H SHA256 lowercase hex; T niepusty tekst NFC maks. 2000 znaków (nazwy graczy 80); N safe integer >=0; P safe integer >0; M nieujemne grosze safe integer; S signed safe integer; B boolean; Zero literal 0; True literal true; V SemVer. Tablice ID bez duplikatów, referencje do odpowiednich tabel lub trwałej historii sesji; kolejność biznesowa zachowana. Wszystkie payloady niezmienne po commit. V0–V2 typy, V3 referencje, V4 warunek wiersza, V5 atomowość/CAS, V6 łańcuch i spójność historii. Hash i koperta wg 27; bez eventHash w preimage. Brak audytu w uszkodzonej bazie jeśli zapis niebezpieczny. Zdarzenie opisuje skutek, nie wykonuje go. Wymagany audyt w tej samej transakcji co skutek główny; operacje zewnętrzne potwierdzane po rzeczywistym zakończeniu. ID kopii/restore/transfer mogą odnosić się do zewnętrznego artefaktu lub trwałego kontekstu protokołu, nie wymuszać fikcyjnego FK. Kontekst envelope zgodny z payloadem. Żadne hasło, klucz prywatny, surowy payload diagnostyczny.
## Typy pomocnicze
Session={sessionId:U,gameId:U,gameNumber:P}; Rev={revisionId:U,revisionNumber:N,snapshotHash:H}; Ledger={transactionIds:U[],balanceChanges:[{accountId:U,beforeCents:M,afterCents:M}]}; Chips={movementIds:U[],quantityChanges:[{colorId:U,chipSetVersionId:U,bucket:AVAILABLE/IN_GAME/DISABLED/MISSING,before:N,after:N}]}; ErrorRef={code:DomainErrorV1.code,correlationId:U}; Lock=CASH_PENDING/RECOVERY_REQUIRED/CASH_MISMATCH/DATA_INVALID/READ_ONLY/RESTORING/UPDATING/MIGRATING; Verification=VERIFIED/UNVERIFIED/PENDING; FundingSource=CASH/RESERVE; CorrectionMode=METADATA_ONLY/RECORD_CORRECTION/PHYSICAL_CORRECTION; IntentStatus=PREPARED/PHYSICAL_CONFIRMED/RECOVERY_REQUIRED/COMMITTED/CANCELLED/RESOLVED_PARTIAL; Privacy=FULL/PSEUDONYMIZED; ExportFormat=CSV/JSON/PRINT. BusinessKey/TechnicalKey i SettingValue zależne od ścisłego katalogu settings; ReportType zależny od katalogu raportów 23/27F (do domknięcia 27G.6). Ledger: zmiany wyliczone z wymienionych transakcji, unikalne accountId, puste tablice tylko przy braku skutku; Chips analogicznie, unikalna trójka colorId/version/bucket, ilości zgodne z ruchami. Kontrola sumy księgi i ilości według 13/17/21. Obserwacje i kroki identyfikowane w trwałym rekordzie nadrzędnym, nie nadpisywane. Dla zdarzeń statusowych walidować poprzedni stan w transakcji; nie odtwarzać stanu z samego audytu.
## 92 kontrakty
### 1. DATABASE_INITIALIZED
Payload (zamknięty): `migrationId:U cashReconciliationId:U chipInventoryId:U ledger:Ledger`.
Warunek V4/V5: Inicjalizacja zakończona, DBI spełnione.

### 2. DATA_INTEGRITY_FAILED
Payload (zamknięty): `error:ErrorRef`.
Warunek V4/V5: Wykryto błąd; zapis tylko gdy bezpieczny.

### 3. DATA_INTEGRITY_RESTORED
Payload (zamknięty): `validationHash:H reason:T`.
Warunek V4/V5: Pełna walidacja poprawna.

### 4. SAFETY_LOCK_ACTIVATED
Payload (zamknięty): `lock:Lock reason:T`.
Warunek V4/V5: Blokada trwała.

### 5. SAFETY_LOCK_RESOLVED
Payload (zamknięty): `lock:Lock reason:T`.
Warunek V4/V5: Przyczyna usunięta, nie bypass.

### 6. PLAYER_CREATED
Payload (zamknięty): `playerId:U name:T`.
Warunek V4/V5: Nowy unikalny gracz.

### 7. PLAYER_RENAMED
Payload (zamknięty): `playerId:U previousName:T newName:T`.
Warunek V4/V5: Zmiana nazwy bez zmiany ID.

### 8. PLAYER_ARCHIVED
Payload (zamknięty): `playerId:U reason:T`.
Warunek V4/V5: Saldo zero, brak aktywnego udziału.

### 9. PLAYER_REACTIVATED
Payload (zamknięty): `playerId:U`.
Warunek V4/V5: Przywrócenie istniejącego ID.

### 10. SESSION_CREATED
Payload (zamknięty): `session:Session chipSetVersionId:U startingLimitCents:M`.
Warunek V4/V5: Nowa sesja i pula.

### 11. SESSION_PLAYER_ADDED
Payload (zamknięty): `session:Session participantId:U playerId:U position:N`.
Warunek V4/V5: PREPARATION.

### 12. SESSION_PLAYER_REMOVED
Payload (zamknięty): `session:Session participantId:U playerId:U ledger:Ledger chips:Chips`.
Warunek V4/V5: Rozliczony zwrot przed usunięciem.

### 13. SESSION_STARTED
Payload (zamknięty): `session:Session participantIds:U[] poolCents:M`.
Warunek V4/V5: 2–12 dodatnio finansowanych uczestników.

### 14. SESSION_COUNTING_STARTED
Payload (zamknięty): `session:Session draftId:U`.
Warunek V4/V5: Przejście do COUNTING.

### 15. SESSION_SETTLED
Payload (zamknięty): `session:Session revision:Rev ledger:Ledger chips:Chips inventoryId:U cashCheckRequired:B closedPoolBalanceCents:Zero`.
Warunek V4/V5: Pełna zgodność kolorów, pula zero, kontrola gotówki wymagana.

### 16. SESSION_CANCELLED
Payload (zamknięty): `sessionId:U formerGameId:U gameNumber:P participantIds:U[] transactionIds:U[] movementIds:U[] closedPoolBalanceCents:Zero cashReconciliationId:U chipInventoryId:U? numberReleased:True reason:T`.
Warunek V4/V5: Atomowe anulowanie i zwolnienie numeru.

### 17. HISTORICAL_GAME_RECORDED
Payload (zamknięty): `gameId:U revision:Rev verificationStatus:Verification`.
Warunek V4/V5: Bez księgowania.

### 18. HISTORICAL_GAME_VERIFIED
Payload (zamknięty): `gameId:U revision:Rev reason:T`.
Warunek V4/V5: Dowody zweryfikowane.

### 19. OPENING_BALANCE_COMMITTED
Payload (zamknięty): `ledger:Ledger cashReconciliationId:U`.
Warunek V4/V5: Rzeczywista gotówka i rezerwy zgodne.

### 20. BUY_IN_COMMITTED
Payload (zamknięty): `session:Session playerId:U fundingId:U allocationId:U ledger:Ledger chips:Chips`.
Warunek V4/V5: Skuteczne wpisowe.

### 21. REBUY_COMMITTED
Payload (zamknięty): `session:Session playerId:U fundingId:U source:FundingSource ledger:Ledger chips:Chips`.
Warunek V4/V5: Skuteczne dokupienie.

### 22. CARRY_IN_COMMITTED
Payload (zamknięty): `session:Session playerId:U amountCents:M ledger:Ledger`.
Warunek V4/V5: Przeniesienie rezerwy do puli.

### 23. RESERVE_TRANSFER_COMMITTED
Payload (zamknięty): `session:Session playerId:U amountCents:M ledger:Ledger`.
Warunek V4/V5: Wyłącznie zatwierdzony proces.

### 24. CASH_WITHDRAWAL_COMMITTED
Payload (zamknięty): `playerId:U amountCents:M ledger:Ledger`.
Warunek V4/V5: Potwierdzona wypłata poza grą.

### 25. REFUND_COMMITTED
Payload (zamknięty): `playerId:U fundingId:U amountCents:M ledger:Ledger`.
Warunek V4/V5: Zwrot powiązany z finansowaniem.

### 26. LEDGER_REVERSAL_COMMITTED
Payload (zamknięty): `originalTransactionId:U reversalTransactionId:U ledger:Ledger reason:T`.
Warunek V4/V5: Dokładne odwrócenie, bez duplikatu.

### 27. CHIP_SET_CREATED
Payload (zamknięty): `chipSetId:U versionId:U configurationHash:H`.
Warunek V4/V5: Pierwsza wersja.

### 28. CHIP_SET_VERSION_CREATED
Payload (zamknięty): `chipSetId:U previousVersionId:U versionId:U configurationHash:H reason:T`.
Warunek V4/V5: Nowa niezmienna wersja.

### 29. CHIP_COLOR_ADDED
Payload (zamknięty): `versionId:U colorId:U`.
Warunek V4/V5: Kolor w nowej wersji.

### 30. CHIP_COLOR_ARCHIVED
Payload (zamknięty): `versionId:U colorId:U reason:T`.
Warunek V4/V5: Zachowana historia.

### 31. CHIP_ALLOCATION_ACCEPTED
Payload (zamknięty): `allocationId:U inputHash:H planHash:H partialAccepted:B reason:T?`.
Warunek V4/V5: Niezależna walidacja i CAS.

### 32. CHIP_EXCHANGE_COMMITTED
Payload (zamknięty): `chips:Chips`.
Warunek V4/V5: Równa wartość wymiany.

### 33. CHIP_STOCK_ADDED
Payload (zamknięty): `chips:Chips reason:T`.
Warunek V4/V5: Potwierdzony ruch.

### 34. CHIP_STOCK_REMOVED
Payload (zamknięty): `chips:Chips reason:T`.
Warunek V4/V5: Potwierdzony ruch.

### 35. CHIP_STOCK_DISABLED
Payload (zamknięty): `chips:Chips reason:T`.
Warunek V4/V5: Przeniesienie do disabled.

### 36. CHIP_STOCK_ENABLED
Payload (zamknięty): `chips:Chips reason:T`.
Warunek V4/V5: Przeniesienie z disabled.

### 37. CHIP_STOCK_MISSING
Payload (zamknięty): `chips:Chips reason:T`.
Warunek V4/V5: Ubytek bez księgowania.

### 38. CHIP_STOCK_FOUND
Payload (zamknięty): `chips:Chips reason:T`.
Warunek V4/V5: Odnalezienie bez księgowania.

### 39. CHIP_INVENTORY_ADJUSTED
Payload (zamknięty): `inventoryId:U chips:Chips reason:T`.
Warunek V4/V5: Udokumentowana korekta ilości.

### 40. CORRECTION_STARTED
Payload (zamknięty): `gameId:U draftId:U baseRevision:Rev mode:CorrectionMode reason:T`.
Warunek V4/V5: Ostatnia dopuszczalna gra.

### 41. CORRECTION_CANCELLED
Payload (zamknięty): `gameId:U draftId:U reason:T`.
Warunek V4/V5: Oryginał zachowany.

### 42. CORRECTION_COMMITTED
Payload (zamknięty): `gameId:U previousRevision:Rev newRevision:Rev correctionBatchId:U mode:CorrectionMode ledger:Ledger chips:Chips reason:T`.
Warunek V4/V5: Atomowe skutki, bez zbędnych księgowań.

### 43. INTENT_PREPARED
Payload (zamknięty): `intentId:U planHash:H`.
Warunek V4/V5: Przed działaniem fizycznym.

### 44. INTENT_PHYSICAL_CONFIRMED
Payload (zamknięty): `intentId:U observationId:U planHash:H`.
Warunek V4/V5: Trwałe potwierdzenie obserwacji.

### 45. INTENT_RECOVERY_REQUIRED
Payload (zamknięty): `intentId:U previousStatus:IntentStatus reason:T`.
Warunek V4/V5: Niepewność blokuje finanse.

### 46. INTENT_COMMITTED
Payload (zamknięty): `intentId:U ledger:Ledger chips:Chips`.
Warunek V4/V5: Atomowy commit.

### 47. INTENT_CANCELLED
Payload (zamknięty): `intentId:U reason:T`.
Warunek V4/V5: Brak nierozliczonych skutków.

### 48. INTENT_RESOLVED_PARTIAL
Payload (zamknięty): `intentId:U ledger:Ledger chips:Chips reason:T`.
Warunek V4/V5: Rzeczywisty częściowy skutek.

### 49. INTENT_RECOVERY_AUTHORIZED
Payload (zamknięty): `intentId:U previousGenerationId:U newGenerationId:U planHash:H reason:T`.
Warunek V4/V5: Jawna autoryzacja po restore.

### 50. RECOVERY_STARTED
Payload (zamknięty): `intentId:U reason:T`.
Warunek V4/V5: Rozpoczęcie odzyskiwania.

### 51. RECOVERY_OBSERVATION_RECORDED
Payload (zamknięty): `intentId:U observationId:U`.
Warunek V4/V5: Niezmienna obserwacja.

### 52. RECOVERY_STEP_PREPARED
Payload (zamknięty): `intentId:U stepId:U`.
Warunek V4/V5: Przed działaniem.

### 53. RECOVERY_STEP_CONFIRMED
Payload (zamknięty): `intentId:U stepId:U observationId:U`.
Warunek V4/V5: Potwierdzony skutek.

### 54. RECOVERY_STEP_CANCELLED
Payload (zamknięty): `intentId:U stepId:U reason:T`.
Warunek V4/V5: Bez nierozliczonego skutku.

### 55. RECOVERY_COMPLETED
Payload (zamknięty): `intentId:U finalStatus:IntentStatus`.
Warunek V4/V5: Stan terminalny.

### 56. RECOVERY_BLOCKED
Payload (zamknięty): `intentId:U reason:T`.
Warunek V4/V5: Nieznany skutek.

### 57. CASH_RECONCILIATION_STARTED
Payload (zamknięty): `controlId:U expectedCashCents:M`.
Warunek V4/V5: Utrwalenie oczekiwania.

### 58. CASH_COUNT_RECORDED
Payload (zamknięty): `controlId:U observationId:U actualCashCents:M differenceCents:S`.
Warunek V4/V5: Różnica actual minus expected.

### 59. CASH_MISMATCH_DETECTED
Payload (zamknięty): `controlId:U observationId:U differenceCents:S`.
Warunek V4/V5: Różnica niezerowa.

### 60. CASH_MISMATCH_RESOLVED
Payload (zamknięty): `controlId:U observationId:U reason:T`.
Warunek V4/V5: Końcowa różnica zero.

### 61. CASH_SHORTAGE_REPLENISHED
Payload (zamknięty): `controlId:U intentId:U amountCents:M`.
Warunek V4/V5: Bez zwiększenia sald.

### 62. CASH_RECONCILIATION_COMPLETED
Payload (zamknięty): `controlId:U finalExpectedCashCents:M finalActualCashCents:M`.
Warunek V4/V5: Równość końcowa.

### 63. CHIP_INVENTORY_STARTED
Payload (zamknięty): `inventoryId:U versionId:U`.
Warunek V4/V5: Zapis oczekiwań.

### 64. CHIP_INVENTORY_COUNT_RECORDED
Payload (zamknięty): `inventoryId:U observationId:U`.
Warunek V4/V5: Pełne liczenie.

### 65. CHIP_MISMATCH_DETECTED
Payload (zamknięty): `inventoryId:U observationId:U`.
Warunek V4/V5: Co najmniej jedna różnica koloru.

### 66. CHIP_MISMATCH_RESOLVED
Payload (zamknięty): `inventoryId:U observationId:U reason:T`.
Warunek V4/V5: Wszystkie różnice wyjaśnione.

### 67. CHIP_INVENTORY_COMPLETED
Payload (zamknięty): `inventoryId:U observationId:U`.
Warunek V4/V5: Pełna zgodność.

### 68. BACKUP_GENERATED
Payload (zamknięty): `backupId:U snapshotHash:H recoveryStateHash:H`.
Warunek V4/V5: Hash migawki sprzed zdarzenia.

### 69. BACKUP_EXPORTED
Payload (zamknięty): `backupId:U fileChecksum:H`.
Warunek V4/V5: Eksport zakończony.

### 70. BACKUP_VERIFIED
Payload (zamknięty): `backupId:U fileChecksum:H snapshotHash:H`.
Warunek V4/V5: Integralność, nie aktualność.

### 71. BACKUP_FAILED
Payload (zamknięty): `backupId:U? error:ErrorRef`.
Warunek V4/V5: Bez sekretów.

### 72. LOCAL_BACKUP_ROTATED
Payload (zamknięty): `backupId:U removedBackupIds:U[]`.
Warunek V4/V5: Retencja pięciu.

### 73. RESTORE_STARTED
Payload (zamknięty): `restoreId:U sourceBackupId:U snapshotHash:H`.
Warunek V4/V5: Przed zastąpieniem.

### 74. RESTORE_COMPLETED
Payload (zamknięty): `restoreId:U sourceBackupId:U previousGenerationId:U sourceAuditHeadHash:H? previousBranchAuditHeadHash:H? previousBranchBackupId:U? newGenerationId:U`.
Warunek V4/V5: Nowa generacja i kontynuacja gałęzi.

### 75. RESTORE_FAILED
Payload (zamknięty): `restoreId:U error:ErrorRef`.
Warunek V4/V5: Bez automatycznego resetu.

### 76. RESTORE_CANCELLED
Payload (zamknięty): `restoreId:U reason:T`.
Warunek V4/V5: Przed zastąpieniem.

### 77. TRANSFER_REQUESTED
Payload (zamknięty): `transferId:U requestHash:H`.
Warunek V4/V5: Podpisane żądanie.

### 78. TRANSFER_LOCKED
Payload (zamknięty): `transferId:U sourceEpoch:N targetEpoch:N`.
Warunek V4/V5: Trwała blokada przed kopią.

### 79. TRANSFER_TARGET_READY
Payload (zamknięty): `transferId:U backupId:U readyReceiptHash:H`.
Warunek V4/V5: Podpis celu, bez aktywacji.

### 80. DEVICE_RETIRED
Payload (zamknięty): `transferId:U readyReceiptHash:H sourceEpoch:N targetEpoch:N`.
Warunek V4/V5: Bez hasha przyszłego pakietu.

### 81. DEVICE_ACTIVATED
Payload (zamknięty): `transferId:U activationPackageHash:H newGenerationId:U cashReconciliationId:U chipInventoryId:U`.
Warunek V4/V5: Kontrole i zgodność uprawnień.

### 82. TRANSFER_COMPLETED
Payload (zamknięty): `transferId:U activationReceiptHash:H`.
Warunek V4/V5: Zweryfikowane potwierdzenie.

### 83. TRANSFER_CANCELLED
Payload (zamknięty): `transferId:U reason:T`.
Warunek V4/V5: Przed RETIRED.

### 84. EMERGENCY_TAKEOVER
Payload (zamknięty): `transferId:U sourceBackupId:U newGenerationId:U targetEpoch:N reason:T`.
Warunek V4/V5: Jawne przejęcie, kontrole przed finansami.

### 85. MIGRATION_STARTED
Payload (zamknięty): `migrationId:U backupId:U fromSchemaVersion:P toSchemaVersion:P migrationHash:H`.
Warunek V4/V5: Preflight i blokada.

### 86. MIGRATION_COMPLETED
Payload (zamknięty): `migrationId:U validationHash:H`.
Warunek V4/V5: Porównanie biznesowe poprawne.

### 87. MIGRATION_FAILED
Payload (zamknięty): `migrationId:U error:ErrorRef`.
Warunek V4/V5: Blokada, bez downgrade.

### 88. APP_UPDATE_ACTIVATED
Payload (zamknięty): `previousVersion:V newVersion:V schemaVersion:P`.
Warunek V4/V5: Kompletny zgodny build.

### 89. APP_ROLLBACK_ACTIVATED
Payload (zamknięty): `previousVersion:V newVersion:V schemaVersion:P reason:T`.
Warunek V4/V5: Wyłącznie zgodny kod.

### 90. BUSINESS_SETTING_CHANGED
Payload (zamknięty): `key:BusinessKey previousValue:SettingValue newValue:SettingValue`.
Warunek V4/V5: Typ zależny od klucza.

### 91. TECHNICAL_SETTING_CHANGED
Payload (zamknięty): `key:TechnicalKey previousValue:SettingValue newValue:SettingValue`.
Warunek V4/V5: Bez wpływu na finanse.

### 92. STATISTICS_EXPORTED
Payload (zamknięty): `reportType:ReportType privacyMode:Privacy format:ExportFormat`.
Warunek V4/V5: Bez danych raportu.

## Weryfikacja
Porównanie dokładnej kolejności i zbioru nazw z 27: 92/92, brak duplikatów, brak dodatkowych nazw. Każdy ma osobny zestaw pól i warunek. DI57, DI37–40, TR39–42, TR45–46 oraz istniejące AR/NC/FT wymagają mapowania semantycznego per zdarzenie; nie dodano testów do 621. Nie wykonano testów aplikacji. Otwarte: dokładne typy zależne od settings, raportów i błędów; pełne reguły referencji i walidacji semantycznej każdego payloadu, wektory hashy, bezpieczeństwo pojemności. GAP-001 pozostaje otwarty.
