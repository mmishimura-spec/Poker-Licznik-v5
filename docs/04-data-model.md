# Model danych
Zatwierdzona księga podwójnego zapisu. Zatwierdzony zakres 19 tabel:
players: id UUID, displayName, normalizedName, createdAt, updatedAt, archivedAt.
accounts: id, ownerId, type, currency PLN; saldo wyliczane z księgi.
games: id, gameNumber, gameDate, status, createdAt, startedAt, completedAt, chipSetSnapshot, startingLimitCents, currentRevisionId, revisionNumber.
gameParticipants: id, gameId, playerId, playerNameSnapshot, position, createdAt.
gameRevisions: id, gameId, revisionNumber, snapshot, previousRevisionId, createdAt, reason.
ledgerTransactions: id, type, gameId, idempotencyKey, createdAt, effectiveAt, reversalOf, revisionId, playerId, correctionBatchId, reason, cashEffectType.
ledgerEntries: id, transactionId, accountId, signedAmountCents; suma wpisów transakcji zero.
chipSets: id, version, colors (kolekcja trwałych ID, nominałów w groszach, początkowych ilości i progów); stan pochodny ruchów.
chipMovements: id, operationId, gameId, playerId, transactionId (opcjonalny dla ruchu bez księgowania), type, source, destination, chipColorId, chipSetVersion, quantity, denominationCents, createdAt, reversalOf, reason.
gameDrafts: gameId, state, revision, payload, updatedAt.
settings: key, value.
metadata: schemaVersion, revision, initializationMarker, environment.
migrationHistory: id, source, migratedAt, historicalGameId.
auditEvents: id, type, entityId, timestamp, reason.
Typy księgi: OPENING_BALANCE, BUY_IN, REBUY, CARRY_IN, RESERVE_TRANSFER, GAME_SETTLEMENT, CASH_WITHDRAWAL, REFUND, REVERSAL, CORRECTION. Korekta przez odwrócenie i nowe zapisy, nie kasowanie księgi. Statystyki tylko aktualna rewizja. Walidacja referencji, unikalności, całkowitych groszy i sum, CAS, transakcje wielotabelowe, checksum backupu. Plan kont: CASH, PLAYER_RESERVE per gracz, GAME_POOL per gra operacyjna, opcjonalne OPENING_EQUITY. Dodatnie signedAmountCents = Wn, ujemne = Ma. Typ GAME_CANCELLATION dodatkowo; brak samodzielnego CASH_DEPOSIT. Historyczna gra bez wpisów księgi, z oznaczeniem pochodzenia i weryfikacji wyniku. Kontrole gotówki w cashReconciliations; auditEvents może wskazywać kontrolę. Szczegóły [13](13-financial-ledger-specification.md); indeksy i procedura odzyskiwania pozostają otwarte.
operationIntents: id, idempotencyKey, operationType, gameId, playerId, amountCents, status PREPARED/PHYSICAL_CONFIRMED/RECOVERY_REQUIRED/COMMITTED/CANCELLED/RESOLVED_PARTIAL, expectedRevision, payload, createdAt, resolvedAt, resolutionReason.
cashReconciliations: id, expectedCashCents, actualCashCents, differenceCents, status, reason, createdAt, resolvedAt, resolutionTransactionIds.
DEC-059: brak osobnego rekordu anulowanej gry; zachować księgę i ślad audytowy. Kontrakt referencji anulowanej sesji do dopracowania przed implementacją. [14](14-state-machine-specification.md).

chipInventories: id, chipSetId, chipSetVersion, expectedCounts, actualCounts, differences, status, reason, movementIds, createdAt, completedAt, revision.
operationIntents.payload zawiera planowane i rzeczywiste ruchy; gameRevisions.snapshot zawiera wydane/zwrócone ilości; auditEvents rejestruje rozbieżności. Pięć kolorów w konfiguracji początkowej. Wymaganie rozszerzalności zgłoszone przez użytkownika: model i algorytm operują na kolekcji kolorów o trwałych ID, bez zakodowanego wymiaru pięć. DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. Snapshoty historyczne pozostają niezmienne.
[17](17-chip-engine-specification.md).

backupHistory: id, backupType, databaseRevision, schemaVersion, createdAt, exportedAt, verifiedAt, checksum, status, fileSize, environment.
deviceTransfers: id, databaseId, sourceInstallationId, targetInstallationId, sourceEpoch, targetEpoch, backupId, transferType, status, createdAt, completedAt, reason.
metadata: dodatkowo databaseId, installationId, authorityEpoch, authorityStatus, activatedAt, lastTransferAt, transferId. Techniczny magazyn 5 snapshotów poza 19 tabelami; nie archiwizować rekurencyjnie. Rozdzielenie rewizji biznesowej i technicznej do dopracowania.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

DEC-115: operationIntents rozszerzyć o plannedCashInCents, plannedCashOutCents, actualCashInCents, actualCashOutCents, plannedChipMovements, actualChipMovements, cashBeforeCents, recoverySteps, resolutionType, committedTransactionIds, confirmedAt; nieznane wartości null. cashReconciliations: denominationCounts, causeCode, resolutionType, operationIntentIds, finalExpectedCashCents, finalActualCashCents. chipInventories: causeCodes, operationIntentIds, finalCounts. Jeden aktywny zamiar; indeksy do dopracowania. Nadal 19 tabel.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. chipSets: id wersji, chipSetId, version, previousVersionId, colors, createdAt, changeReason, configurationHash. Dynamiczne kolekcje i historyczne nominały, 19 tabel.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).
