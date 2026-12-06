# 32 – Home Edition: audyt (28C)

[DEC-595](93-dec-595-monetary-opening.md) określa pieniężny bilans otwarcia od zera albo z jedną historyczną grą. Ewidencja fizyczna żetonów jest odrębna.

[DEC-594 C1](92-dec-594-pre-opening-configuration.md) zachowuje audyt i receipt bilansu otwarcia w istniejącym przejściu. Przygotowanie konfiguracji przed ROOT nie zapisuje audytu finansowego.

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
Status: DEC-474–483 zatwierdzone; nadrzędna specyfikacja audytu Home. Szczegółowe payloady i indeksy do 28E. Bez implementacji. Źródło pełnego katalogu: 28, commit 7074c40ad567e821e62a3ded502e9d14c5062f19.
## Zasada
24 typy zamiast 92. Konsolidacja nazw nie oznacza utraty trwałych obserwacji ani pomijania przejść. Księga, ruchy, zamiary, kontrole i rewizje pozostają źródłem prawdy. Każdy wariant akcji ścisły, bez dowolnego JSON. Zdarzenie odwołuje się do trwałych ID zamiast powtarzać wszystkie salda i ilości. Jeżeli rekord może zostać usunięty lub nadpisany, audyt musi zachować niezbędną treść samodzielnie (np. sesja anulowana, poprzednia nazwa, anulowany szkic). Nie usuwać historii księgi ani obserwacji recovery.
## Katalog
| Typ | Dotychczasowe zdarzenia | Zakres |
|---|---|---|
| DATABASE_INITIALIZED | DATABASE_INITIALIZED, OPENING_BALANCE_COMMITTED | Zapis inicjalizacji i referencje do sald, kontroli gotówki i inwentaryzacji. |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_FAILED, DATA_INTEGRITY_RESTORED, SAFETY_LOCK_ACTIVATED, SAFETY_LOCK_RESOLVED | Zmiana trwałej blokady, przyczyna i dowód usunięcia; błąd uszkodzonej bazy tylko jeśli zapis bezpieczny. |
| PLAYER_CHANGED | PLAYER_CREATED, PLAYER_RENAMED, PLAYER_ARCHIVED, PLAYER_REACTIVATED | Akcja CREATE/RENAME/ARCHIVE/REACTIVATE, ID i poprzednie/nowe dane. |
| SESSION_CREATED | SESSION_CREATED | Trwałe ID sesji, numer i konfiguracja. |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_ADDED, SESSION_PLAYER_REMOVED | ADD/REMOVE i referencje zwrotów. |
| SESSION_STARTED | SESSION_STARTED | Uczestnicy i finansowanie. |
| SESSION_COUNTING_STARTED | SESSION_COUNTING_STARTED | Referencja szkicu. |
| SESSION_SETTLED | SESSION_SETTLED | Rewizja, transakcje, ruchy i uzgodnienie kolorów. |
| SESSION_CANCELLED | SESSION_CANCELLED | Zachować pełny kontrakt anulowania i zwolnienia numeru. |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_RECORDED, HISTORICAL_GAME_VERIFIED | RECORDED/VERIFIED, rewizja i dowody. |
| FINANCIAL_OPERATION_COMMITTED | BUY_IN_COMMITTED, REBUY_COMMITTED, CARRY_IN_COMMITTED, RESERVE_TRANSFER_COMMITTED, CASH_WITHDRAWAL_COMMITTED, REFUND_COMMITTED, LEDGER_REVERSAL_COMMITTED | Typ księgowania i referencje do trwałych transakcji; wpisowe, rebuy, wypłata, zwrot, odwrócenie. |
| CHIP_SET_CHANGED | CHIP_SET_CREATED, CHIP_SET_VERSION_CREATED, CHIP_COLOR_ADDED, CHIP_COLOR_ARCHIVED | Wersja poprzednia/nowa, akcja, powód. |
| CHIP_MOVEMENT_COMMITTED | CHIP_EXCHANGE_COMMITTED, CHIP_STOCK_ADDED, CHIP_STOCK_REMOVED, CHIP_STOCK_DISABLED, CHIP_STOCK_ENABLED, CHIP_STOCK_MISSING, CHIP_STOCK_FOUND, CHIP_INVENTORY_ADJUSTED | Typ ruchu, identyfikatory ruchów i kontroli. |
| CORRECTION_CHANGED | CORRECTION_STARTED, CORRECTION_CANCELLED, CORRECTION_COMMITTED | STARTED/CANCELLED/COMMITTED; przy commit zachować rewizje, odwrócenia i efekty fizyczne. |
| INTENT_STATUS_CHANGED | INTENT_PREPARED, INTENT_PHYSICAL_CONFIRMED, INTENT_RECOVERY_REQUIRED, INTENT_COMMITTED, INTENT_CANCELLED, INTENT_RESOLVED_PARTIAL, INTENT_RECOVERY_AUTHORIZED | Poprzedni/nowy status, rewizja zamiaru, planHash, obserwacje, autoryzacja generacji. |
| RECOVERY_RECORDED | RECOVERY_STARTED, RECOVERY_OBSERVATION_RECORDED, RECOVERY_STEP_PREPARED, RECOVERY_STEP_CONFIRMED, RECOVERY_STEP_CANCELLED, RECOVERY_COMPLETED, RECOVERY_BLOCKED | Akcja, ID obserwacji/kroku, trwały stan i powód. |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_STARTED, CASH_COUNT_RECORDED, CASH_MISMATCH_DETECTED, CASH_MISMATCH_RESOLVED, CASH_SHORTAGE_REPLENISHED, CASH_RECONCILIATION_COMPLETED | Akcja, kontrola, obserwacja, pierwotna i końcowa różnica; uzupełnienie z intentId. |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_STARTED, CHIP_INVENTORY_COUNT_RECORDED, CHIP_MISMATCH_DETECTED, CHIP_MISMATCH_RESOLVED, CHIP_INVENTORY_COMPLETED | Akcja, kontrola, obserwacja, różnice kolorów. |
| BACKUP_STATUS_CHANGED | BACKUP_GENERATED, BACKUP_EXPORTED, BACKUP_VERIFIED, BACKUP_FAILED, LOCAL_BACKUP_ROTATED | GENERATED/EXPORTED/VERIFIED/FAILED/ROTATED; checksum payloadu, bez starych hashy. |
| RESTORE_STATUS_CHANGED | RESTORE_STARTED, RESTORE_COMPLETED, RESTORE_FAILED, RESTORE_CANCELLED | STARTED/COMPLETED/FAILED/CANCELLED; przy commit źródło, poprzednia kopia i nowa generacja. |
| DEVICE_TRANSFER_CHANGED | TRANSFER_LOCKED, DEVICE_RETIRED, DEVICE_ACTIVATED, TRANSFER_CANCELLED, EMERGENCY_TAKEOVER | LOCKED/RETIRED/ACTIVATED/CANCELLED/EMERGENCY; lokalne etapy bez podpisów. |
| MIGRATION_STATUS_CHANGED | MIGRATION_STARTED, MIGRATION_COMPLETED, MIGRATION_FAILED | STARTED/COMPLETED/FAILED; wersje, backup i wynik porównania. |
| APP_VERSION_CHANGED | APP_UPDATE_ACTIVATED, APP_ROLLBACK_ACTIVATED | UPDATE/ROLLBACK, wersje i zgodność schematu. |
| BUSINESS_SETTING_CHANGED | BUSINESS_SETTING_CHANGED | Klucz i typowane stare/nowe wartości. |
## Wycofane osobne zdarzenia
- CHIP_ALLOCATION_ACCEPTED: Przydział zapisany w planie i szkicu; trwała akceptacja nadal obowiązkowa.
- TRANSFER_REQUESTED: Brak podpisanego żądania w Home.
- TRANSFER_TARGET_READY: Brak podpisanego potwierdzenia gotowości.
- TRANSFER_COMPLETED: Brak zwrotnego potwierdzenia aktywacji; źródło nie zna stanu celu.
- TECHNICAL_SETTING_CHANGED: Ustawienia prezentacyjne w settings; bez trwałego audytu.
- STATISTICS_EXPORTED: Eksport statystyk bez trwałego audytu.
## Koperta
Propozycja: id UUIDv4, eventVersion=1, eventKey unikalny, eventType enum24, dataGenerationId UUID, technicalRevision safe int, sequenceInCommit safe int od0, occurredAt UTC, correlationId UUID, payload ścisła unia. databaseId/installationId zachować dla pochodzenia, businessRevision zachować dla korelacji; sessionId/playerId/intentId jawne null lub UUID. Zachować kolejność rewizja+sequence, CAS i atomowość wymaganego audytu. Proponowana rezygnacja z previousEventHash/eventHash i niezależnej kanonizacji audytu: integralność strukturalna i biznesowa, checksum backupu; brak kryptograficznej detekcji dowolnej zmiany historii na żywo. Nie mylić z usunięciem hashy planu/solvera. Restore zapisuje poprzednią generację, ID zabezpieczającej kopii, źródłowy backupId/checksum; nie scala historii. Brak automatycznego usuwania. Diagnostyka bez sekretów. Wszystkie istotne zmiany recoveryRevision atomowo wg 30; techniczne BACKUP_STATUS_CHANGED nie zwiększają jej, chyba że transakcja zmienia również stan istotny. Status urządzenia i blokady nadal wymuszane niezależnie od audytu.
## Wpływ decyzji
Proponowane zastąpienie DEC355,357,369,440; częściowe DEC151,356,359,366–368,438–439; zachować 358,360–365,370–375 w zakresie celów (374 cel pojemności do 28D). DEC376 do 28F. Testy DI57,NC50,NC51,NC96 dostosować do braku łańcucha: kolejność, niezmienność przez API, zgodność z księgą, atomowość/CAS; nie deklarować wykrywania wszystkich ręcznych zmian w IndexedDB. Testy AR/FT/CE/DR/TR zachować cele. Pełne typy wariantów i indeksy w 28E; macierz mapowania 92/92 w osobnym JSON. Nie zmieniono katalogu 621.
## Propozycje
DEC474 katalog24; DEC475 ścisłe warianty akcji; DEC476 referencje zamiast duplikowania danych; DEC477 zachowanie pełnej historii fizycznej i finansowej; DEC478 rezygnacja z łańcucha hashy audytu; DEC479 niezmienność i atomowość; DEC480 brak audytu technicznych preferencji/eksportów; DEC481 prosty dziennik użytkownika; DEC482 zachowanie pochodzenia po restore; DEC483 mapowanie historycznych zdarzeń i testów. Zatwierdzone DEC-474–483. G1 otwarta.
