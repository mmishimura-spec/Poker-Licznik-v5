# Model danych
Zatwierdzona księga podwójnego zapisu. Zatwierdzony zakres 16 tabel:
players: id UUID, displayName, normalizedName, createdAt, updatedAt, archivedAt.
accounts: id, ownerId, type, currency PLN; saldo wyliczane z księgi.
games: id, gameNumber, gameDate, status, createdAt, startedAt, completedAt, chipSetSnapshot, startingLimitCents, currentRevisionId, revisionNumber.
gameParticipants: id, gameId, playerId, playerNameSnapshot, position, createdAt.
gameRevisions: id, gameId, revisionNumber, snapshot, previousRevisionId, createdAt, reason.
ledgerTransactions: id, type, gameId, idempotencyKey, createdAt, effectiveAt, reversalOf, revisionId, playerId, correctionBatchId, reason, cashEffectType.
ledgerEntries: id, transactionId, accountId, signedAmountCents; suma wpisów transakcji zero.
chipSets: id, colors, denominationsCents, stock, version.
chipMovements: id, gameId, playerId, transactionId, type, chipColorId, quantity, denominationCents, createdAt.
gameDrafts: gameId, state, revision, payload, updatedAt.
settings: key, value.
metadata: schemaVersion, revision, initializationMarker, environment.
migrationHistory: id, source, migratedAt, historicalGameId.
auditEvents: id, type, entityId, timestamp, reason.
Typy księgi: OPENING_BALANCE, BUY_IN, REBUY, CARRY_IN, RESERVE_TRANSFER, GAME_SETTLEMENT, CASH_WITHDRAWAL, REFUND, REVERSAL, CORRECTION. Korekta przez odwrócenie i nowe zapisy, nie kasowanie księgi. Statystyki tylko aktualna rewizja. Walidacja referencji, unikalności, całkowitych groszy i sum, CAS, transakcje wielotabelowe, checksum backupu. Plan kont: CASH, PLAYER_RESERVE per gracz, GAME_POOL per gra operacyjna, opcjonalne OPENING_EQUITY. Dodatnie signedAmountCents = Wn, ujemne = Ma. Typ GAME_CANCELLATION dodatkowo; brak samodzielnego CASH_DEPOSIT. Historyczna gra bez wpisów księgi, z oznaczeniem pochodzenia i weryfikacji wyniku. Kontrole gotówki w cashReconciliations; auditEvents może wskazywać kontrolę. Szczegóły [13](13-financial-ledger-specification.md); indeksy i procedura odzyskiwania pozostają otwarte.
operationIntents: id, idempotencyKey, operationType, gameId, playerId, amountCents, status PREPARED/COMMITTED/CANCELLED/RECOVERY_REQUIRED, expectedRevision, payload, createdAt, resolvedAt, resolutionReason.
cashReconciliations: id, expectedCashCents, actualCashCents, differenceCents, status, reason, createdAt, resolvedAt, resolutionTransactionIds.
DEC-059: brak osobnego rekordu anulowanej gry; zachować księgę i ślad audytowy. Kontrakt referencji anulowanej sesji do dopracowania przed implementacją. [14](14-state-machine-specification.md).
