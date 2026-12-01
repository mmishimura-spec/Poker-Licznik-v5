# Model danych
Zatwierdzona księga podwójnego zapisu. Proponowany schemat 14 tabel:
players: id UUID, displayName, normalizedName, createdAt, updatedAt, archivedAt.
accounts: id, ownerId, type, currency PLN; saldo wyliczane z księgi.
games: id, gameNumber, gameDate, status, createdAt, startedAt, completedAt, chipSetSnapshot, startingLimitCents, currentRevisionId, revisionNumber, cancelledAt.
gameParticipants: id, gameId, playerId, playerNameSnapshot, position, createdAt.
gameRevisions: id, gameId, revisionNumber, snapshot, previousRevisionId, createdAt, reason.
ledgerTransactions: id, type, gameId, idempotencyKey, createdAt, reversalOf, revisionId.
ledgerEntries: id, transactionId, accountId, signedAmountCents; suma wpisów transakcji zero.
chipSets: id, colors, denominationsCents, stock, version.
chipMovements: id, gameId, playerId, transactionId, type, chipColorId, quantity, denominationCents, createdAt.
gameDrafts: gameId, state, revision, payload, updatedAt.
settings: key, value.
metadata: schemaVersion, revision, initializationMarker, environment.
migrationHistory: id, source, migratedAt, historicalGameId.
auditEvents: id, type, entityId, timestamp, reason.
Typy księgi: OPENING_BALANCE, BUY_IN, REBUY, CARRY_IN, RESERVE_TRANSFER, GAME_SETTLEMENT, CASH_WITHDRAWAL, REFUND, REVERSAL, CORRECTION. Korekta przez odwrócenie i nowe zapisy, nie kasowanie księgi. Statystyki tylko aktualna rewizja. Walidacja referencji, unikalności, całkowitych groszy i sum, CAS, transakcje wielotabelowe, checksum backupu. Szczegółowy plan kont i indeksy do przeglądu przed implementacją.