# 40 — P1-A: ustawienia, błędy i koperta poleceń
Status: projekt szczegółowy do akceptacji/przeglądu P3; nie kod. Źródła 21,25,27,34,38,39; DEC-518. Nie zastępuje niezmienionych reguł domenowych.
## Ustawienia
Wspólny rekord wg 21: key, value, valueSchemaVersion=1, revision:R, updatedAt:UTC. Ścisła unia po key. BusinessKey i SettingValue audytu: klucz wyłącznie BUSINESS, previousValue/newValue dokładnie tego samego typu per key; nie null chyba że typ dopuszcza. Inicjalizacja wartości w transakcji inicjalizacji, bez fikcyjnej zmiany. Brak dowolnych obiektów. Klasy i proponowane reprezentacje:
| key | value | class | default / ograniczenie |
|---|---|---|---|
| finance.startingLimitCents | positive safe integer grosze | BUSINESS | 1000; zakres 1..10000000 |
| finance.defaultBuyInCents | positive safe integer grosze | BUSINESS | 1000; zakres 1..10000000 |
| finance.quickRebuyAmounts | ordered unique positive money[] | BUSINESS | 0..12 elementów (propozycja techniczna), każda 1..10000000; domyślnie [500,1000,2000,5000], własna kwota niezależnie od listy (DEC-519) |
| finance.businessTimeZone | IANA zone | BUSINESS | Europe/Warsaw; nie zmienia zapisanej gameDate |
| chips.activeChipSetVersionId | UUIDv4 | BUSINESS | istniejąca wersja chipSets; zmiana wg 20 |
| chips.startProfile | {smallPercent,mediumPercent,largePercent} | BUSINESS | 20/50/30, każdy 0..100 max 4 miejsca, suma dokładnie 100 |
| chips.rebuyProfile | literal MIN_CHIP_COUNT | BUSINESS | stały zatwierdzony cel REBUY wg 24, DEC-524 |
| ui.theme | LIGHT/DARK | TECHNICAL | DARK (DEC-520) |
| ui.language | literal pl-PL | TECHNICAL | DEC-521, polski w pierwszym PROD |
| backup.reminders | literal true | TECHNICAL | przypomnienia obowiązkowe DEC-522; nie wyłączać |
| statistics.rankingMetric | NET/ROI/WIN_RATE/MEAN_NET/GAME_COUNT/BEST_NET/PROFIT_FACTOR | TECHNICAL | NET; definicje 23 |
| statistics.minimumEfficiencyGames | positive safe integer | TECHNICAL | 5; gier kwalifikowanych, limit techniczny do potwierdzenia |
| statistics.movingAverageWindow | positive safe integer | TECHNICAL | 5; limit techniczny do potwierdzenia |
| statistics.includeArchivedPlayers | boolean | TECHNICAL | false |
| statistics.timeZone | IANA zone | TECHNICAL | Europe/Warsaw |

Strefa: walidować znaną strefę IANA, nie dowolny offset; data biznesowa bez ponownego przeliczenia historii. Profil REBUY nie zmienia priorytetów. Limity finansowe 21 obowiązują niezależnie od ustawień. Ustawienia nie mogą omijać obowiązkowych blokad. Zmiany biznesowe tylko w dopuszczonym stanie i z audytem. TECHNICAL według 39, zmiana statystyk unieważnia odpowiedni hash projekcji, nie recoveryRevision. DEC-519–524 zatwierdzone. application.preferences odrzucony jako nieznany klucz (DEC-523). Limit liczby szybkich kwot i okien statystycznych pozostaje techniczny do przeglądu.
## DomainErrorV1
Koperta 27F: errorSchemaVersion=1,code enum poniżej,severity INFO/WARNING/ERROR/CRITICAL,messageKey,correlationId UUID,retryable boolean,recoveryRequired boolean,details ścisły obiekt zależny od code. Wszystkie pola wymagane, ? jawne null. U/H/N/P/M wg 28; brak dowolnych tekstów wejściowych w details. SafeFieldPath wyłącznie ścieżka z nazw pól znanego schematu i indeksów numerycznych, bez wartości, max 256 ASCII; ValidationRule proponowany enum REQUIRED/UNKNOWN_FIELD/TYPE/RANGE/ENUM/FORMAT/DUPLICATE/RELATION/INVARIANT/LIMIT; max 100 issues, nie zwracać surowego wejścia. ContractName zamknięty katalog 24 bram wersji w [61 §6](61-final-02-root-history-and-backup-contracts.md); SafeCheckId wyłącznie DBI-01–30/AV-01–20 zależnie od kodu, bez NC/RTM. AuthorityReason proponowany enum NOT_ACTIVE/TRANSITION_PENDING/LOCAL_MISSING/CONTEXT_MISMATCH/SAFETY_LOCK. messageKey deterministycznie error.<code> (propozycja); nie dowolny komunikat. retryable nigdy nie zezwala na powtórzenie fizycznego skutku; niepewność zawsze recoveryRequired, blokada. Szczegółowy mapping severity/retryable zależny od kontekstu, nie od samego kodu.
| code | details |
|---|---|
| VALIDATION_FAILED | issues:[{path:SafeFieldPath,rule:ValidationRule}] |
| UNKNOWN_CONTRACT_VERSION | contract:ContractName,receivedVersion:N |
| DATA_INVALID | checkId:SafeCheckId |
| REVISION_CONFLICT | revisionKind:BUSINESS/TECHNICAL/RECOVERY/DRAFT/INTENT/SETTING/PLAYER,expected:N,actual:N? |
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
Zachować 25: contractVersion=1, commandId:UUID, idempotencyKey:ASCII 1..256 (proponowany limit 25), authority:{databaseId:UUID,installationId:UUID,dataGenerationId:UUID,authorityEpoch:R,fencingToken:R,environment:TEST/PROD}, revisions:{expectedBusinessRevision:R,expectedDraftRevision:R|null,expectedIntentRevision:R|null}, issuedAt:UTC,payload:ścisła unia,commandHash:SHA256. Dla zapisu technicznego warunkowa kontrola odpowiedniej rewizji rekordu i ROOT w transakcji; nie używać starego snapshotu do zastąpienia całego rekordu. commandHash wylicza silnik zgodnie z DEC-527 i 42 z niezmiennej treści polecenia w odrębnej domenie PL5:COMMAND:1; hash OPERATION_PLAN dotyczy wyłącznie trwałego planu. Nie uwzględniać zmiennego fencing/issuedAt w kluczu zgodnego ponowienia. Idempotencja w transakcji: autoryzacja aktualnej generacji, lookup trwałego klucza, zgodny hash zwraca istniejący wynik bez zapisu, konflikt odrzucany, następnie CAS dla nowej operacji. DEC-525: receipt w istniejącym obowiązkowym zdarzeniu audytu. DEC-526: autosave i ustawienia techniczne stosują CAS i lastWrite zgodnie z 42. DEC-531 rozszerza wyjątek wyłącznie na COUNTING_RETURN_TO_PLAY, COMPLETED_RETURN_READY i ALLOCATION_ACCEPT (41, 42 §9); szczegółowe warunki CAS i semantyczna kompletność pozostałych ścieżek nadal do weryfikacji.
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

## Kontrola identyfikatorów błędów
DBI: zamknięta lista DBI-01–DBI-30 dokładnie wg 21. NC i AV są identyfikatorami testów, nie automatycznie identyfikatorami kontroli runtime; nie dopuszczać całych zakresów ani RTM bez przypisania do rzeczywistej kontroli. Finalny SafeCheckId i ContractName pozostają otwarte do ścisłej inwentaryzacji walidatorów/kontraktów, bez dowolnych stringów. Nie deklarować kompletności.

## Uzupełnienie CAS i kontroli — DEC-525–534
Koperta 40 wymaga oczekiwanej tożsamości szkicu (expectedDraftId:UUID|null w revisions) wraz z expectedDraftRevision; para obie null tylko gdy polecenie nie dotyczy istniejącego szkicu. Dla poleceń zmieniających szkic i stan sprawdzić sessionId/gameId, draftId, expectedDraftRevision oraz expectedBusinessRevision; dla ALLOCATION_ACCEPT dodatkowo aktualność wejścia solvera i planHash. Dla technicznego SETTING_CHANGE dokładny key i expectedSettingRevision, nie nadpisywać ROOT z pamięci. Dla poleceń intent sprawdzić intentId i expectedIntentRevision. Dla powrotu do READY sprawdzić trwały stan COMPLETED, właściwy gameId i expectedBusinessRevision. REVISION_CONFLICT wymaga doprecyzowania wariantów braku rekordu i rodzaju SETTING/PLAYER oraz rozróżnienia błędu stanu od rewizji; obecny enum nie opisuje tych przypadków bez fikcyjnej wartości. Nie zmieniać liczby kodów błędów bez potrzeby, nie wymyślać actual dla nieistniejącego rekordu.
SafeCheckId: DBI-01..DBI-30 wg 21 i AV-01..AV-20 wg sekcji niezależnej walidacji 24 (AV to rzeczywiste kontrole, nie tylko testy). Dokładnie prefiksy z łącznikiem i dwie cyfry. DATA_INVALID używa DBI dla niezmienników bazy, SOLVER_INVALID_RESULT AV dla niezależnych kontroli solvera. Nie akceptować dowolnych NC/RTM jako kontroli runtime. Pozostałe kontrole, których nie da się opisać istniejącymi DBI/AV, wymagają jawnego katalogu; ContractName również niekompletny z uwagi na otwarte struktury. Nie deklarować pełnego domknięcia GAP-001.

## Doprecyzowanie błędów CAS
Proponowany ścisły payload istniejącego REVISION_CONFLICT: revisionKind BUSINESS/TECHNICAL/RECOVERY/DRAFT/INTENT/SETTING/PLAYER; expected:R; actual:R|null (null wyłącznie gdy wymagany rekord nie istnieje); nie zwracać fikcyjnej rewizji 0. Zmieniony stan bez konfliktu rewizji jest VALIDATION_FAILED z bezpieczną ścieżką i regułą INVARIANT, jeśli nie istnieje bardziej szczegółowy kod. Zmiana generacji pozostaje GENERATION_MISMATCH. Nie dodano kodów błędów; przed domknięciem zweryfikować pełną unię i wszystkie ścieżki.

DEC-536: MAIN_COMMITTED to etap wewnętrzny, nie piąta publiczna faza wyniku. Nie zwracać FINAL przed krokiem 5. Wznowienie pod aktualnym kontekstem i binding, bez autoryzacji starego polecenia do zapisu w nowej generacji. Dokładne mapowanie odpowiedzi nieterminalnej w CommandResultV1 pozostaje otwarte; nie utożsamiać jej z nieznanym skutkiem fizycznym.

Proponowana techniczna reprezentacja odpowiedzi nieukończonego przejścia DEC-536: [44 §3](44-p1-staged-receipts-and-validation.md), PREPARED z jawnie wskazanym stage, bez piątej publicznej fazy. Wymaga kontroli zgodności z DEC-528. Import transferu w istniejących poleceniach wymaga doprecyzowania, nie dodawać polecenia.

Projekt wyniku nieterminalnego i bootstrap authority w [45 §2–3](45-p1-contract-completion-review.md); nie wprowadzać fikcyjnych rewizji przed ROOT.

DEC-537/538 zatwierdzone: RESTORE STANDARD/TRANSFER oraz PREPARED dla niezakończonego przejścia; ścisłe warianty i warunki w [46 §1–2](46-p1-approved-restore-and-cash-contracts.md). Bez nowych faz i poleceń.

P1-INIT: [50](50-p1-init-bootstrap-contract.md) — bootstrap authority, pierwszy commit, bezpieczne wznowienie i proponowana rezygnacja pre-main oparta na local CAS. Granica wyjątku idempotencji wymaga akceptacji, pozostałe zależności P1-DATA/P1-FINAL otwarte. G1 BLOCKED.

DEC-541 zatwierdzone: rezygnacja bootstrap pre-main przez local CAS, [50 §6](50-p1-init-bootstrap-contract.md). Kontrakty P1-INIT opracowane; zależności w P1-DATA/P1-FINAL. P1-SOLVER rozpoczęty: [51](51-p1-solver-contracts.md). G1 BLOCKED.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

P1-FINAL: ContractName HomeBackupV1 wg 30, nie BackupEnvelopeV1. Pełna lista zależy od konsolidacji typów; [56](56-p1-final-audit.md).

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

CommandResultV1 i utrwalony StoredOutcome wg [62 §2](62-final-03-atomic-write-and-recovery-contracts.md), bez nowych publicznych statusów/kodów. RECOVERY_REQUIRED po trwałym zapisie różni się od braku commita. Procesy techniczne wg 63.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.
