# 40 — P1-A: ustawienia, błędy i koperta poleceń
Status: projekt szczegółowy do akceptacji/przeglądu P3; nie kod. Źródła 21,25,27,34,38,39; DEC-518. Nie zastępuje niezmienionych reguł domenowych.
## Ustawienia
Wspólny rekord wg 21: key, value, valueSchemaVersion=1, revision:R, updatedAt:UTC. Ścisła unia po key. BusinessKey i SettingValue audytu: klucz wyłącznie BUSINESS, previousValue/newValue dokładnie tego samego typu per key; nie null chyba że typ dopuszcza. Inicjalizacja wartości w transakcji inicjalizacji, bez fikcyjnej zmiany. Brak dowolnych obiektów. Klasy i proponowane reprezentacje:
| key | value | class | default / ograniczenie |
|---|---|---|---|
| finance.startingLimitCents | positive safe integer grosze | BUSINESS | 1000; zakres 1..10000000 |
| finance.defaultBuyInCents | positive safe integer grosze | BUSINESS | 1000; zakres 1..10000000 |
| finance.quickRebuyAmounts | ordered unique positive money[] | BUSINESS | 0..12 elementów (propozycja techniczna), każda 1..10000000; domyślne kwoty do potwierdzenia |
| finance.businessTimeZone | IANA zone | BUSINESS | Europe/Warsaw; nie zmienia zapisanej gameDate |
| chips.activeChipSetVersionId | UUIDv4 | BUSINESS | istniejąca wersja chipSets; zmiana wg 20 |
| chips.startProfile | {smallPercent,mediumPercent,largePercent} | BUSINESS | 20/50/30, każdy 0..100 max 4 miejsca, suma dokładnie 100 |
| chips.rebuyProfile | literal MIN_CHIP_COUNT | BUSINESS | stały zatwierdzony cel P0–P7; brak alternatyw bez decyzji |
| ui.theme | LIGHT/DARK | TECHNICAL | DARK proponowany w 05 |
| ui.language | literal pl-PL | TECHNICAL | proponowany zakres pierwszego wydania; języki dodatkowe wymagają decyzji |
| backup.reminders | literal true | TECHNICAL | przypomnienia obowiązkowe DEC086/457; nie wyłączać |
| statistics.rankingMetric | NET/ROI/WIN_RATE/MEAN_NET/GAME_COUNT/BEST_NET/PROFIT_FACTOR | TECHNICAL | NET; definicje 23 |
| statistics.minimumEfficiencyGames | positive safe integer | TECHNICAL | 5; gier kwalifikowanych, limit techniczny do potwierdzenia |
| statistics.movingAverageWindow | positive safe integer | TECHNICAL | 5; limit techniczny do potwierdzenia |
| statistics.includeArchivedPlayers | boolean | TECHNICAL | false |
| statistics.timeZone | IANA zone | TECHNICAL | Europe/Warsaw |
| application.preferences | brak określonych pól | OPEN | rekomendacja usunięcia klucza po potwierdzeniu zakresu, nie akceptować dowolnego JSON |
Strefa: walidować znaną strefę IANA, nie dowolny offset; data biznesowa bez ponownego przeliczenia historii. Profil REBUY nie zmienia priorytetów. Limity finansowe 21 obowiązują niezależnie od ustawień. Ustawienia nie mogą omijać obowiązkowych blokad. Zmiany biznesowe tylko w dopuszczonym stanie i z audytem. TECHNICAL według 39, zmiana statystyk unieważnia odpowiedni hash projekcji, nie recoveryRevision. Do rozstrzygnięcia: domyślne szybkie kwoty, zakres języków, usunięcie application.preferences, reprezentacja przypomnień i REBUY; nie przedstawiać jako zatwierdzonych nowych decyzji.
## DomainErrorV1
Koperta 27F: errorSchemaVersion=1,code enum poniżej,severity INFO/WARNING/ERROR/CRITICAL,messageKey,correlationId UUID,retryable boolean,recoveryRequired boolean,details ścisły obiekt zależny od code. Wszystkie pola wymagane, ? jawne null. U/H/N/P/M wg 28; brak dowolnych tekstów wejściowych w details. SafeFieldPath wyłącznie ścieżka z nazw pól znanego schematu i indeksów numerycznych, bez wartości, max 256 ASCII; ValidationRule proponowany enum REQUIRED/UNKNOWN_FIELD/TYPE/RANGE/ENUM/FORMAT/DUPLICATE/RELATION/INVARIANT/LIMIT; max 100 issues, nie zwracać surowego wejścia. ContractName i SafeCheckId zamknięte katalogi kontraktów i kontroli (DBI/NC/AV/RTM), wymagają finalnej listy. AuthorityReason proponowany enum NOT_ACTIVE/TRANSITION_PENDING/LOCAL_MISSING/CONTEXT_MISMATCH/SAFETY_LOCK. messageKey deterministycznie error.<code> (propozycja); nie dowolny komunikat. retryable nigdy nie zezwala na powtórzenie fizycznego skutku; niepewność zawsze recoveryRequired, blokada. Szczegółowy mapping severity/retryable zależny od kontekstu, nie od samego kodu.
| code | details |
|---|---|
| VALIDATION_FAILED | issues:[{path:SafeFieldPath,rule:ValidationRule}] |
| UNKNOWN_CONTRACT_VERSION | contract:ContractName,receivedVersion:N |
| DATA_INVALID | checkId:SafeCheckId |
| REVISION_CONFLICT | revisionKind:BUSINESS/TECHNICAL/RECOVERY/DRAFT/INTENT,expected:N,actual:N |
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
Zachować 25: contractVersion=1, commandId:UUID, idempotencyKey:ASCII 1..256 (proponowany limit 25), authority:{databaseId:UUID,installationId:UUID,dataGenerationId:UUID,authorityEpoch:R,fencingToken:R,environment:TEST/PROD}, revisions:{expectedBusinessRevision:R,expectedDraftRevision:R|null,expectedIntentRevision:R|null}, issuedAt:UTC,payload:ścisła unia,payloadHash:SHA256. Dla zapisu technicznego warunkowa kontrola odpowiedniej rewizji rekordu i ROOT w transakcji; nie używać starego snapshotu do zastąpienia całego rekordu. payloadHash wylicza silnik z niezmiennej treści polecenia wg domeny OPERATION_PLAN tylko gdy jest planem; dokładne rozdzielenie hash polecenia i planu wymaga domknięcia, nie wprowadzać nowej domeny bez uzgodnienia. Nie uwzględniać zmiennego fencing/issuedAt w kluczu zgodnego ponowienia. Idempotencja w transakcji: autoryzacja aktualnej generacji, lookup trwałego klucza, zgodny hash zwraca istniejący wynik bez zapisu, konflikt odrzucany, następnie CAS dla nowej operacji. Dla operacji bez ledger/intent trwały wynik idempotencji wymaga wskazania konkretnego rekordu (otwarte, brak nowej tabeli).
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
