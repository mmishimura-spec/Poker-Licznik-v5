# 41 — P1-A/B: katalog poleceń i macierz ścieżek zapisu
Status: projekt kontraktów do kontroli semantycznej; nie implementacja. DEC-519–530 zatwierdzone. Źródła 13,14,17,19,21,25,27,30–34,38–40. Nie rozszerzać dostępnych przejść domenowych na podstawie samej nazwy polecenia.
## Notacja i granice
U UUIDv4; N nieujemny safe integer; P dodatni safe integer (dla kwoty obowiązuje limit 21); M nieujemne grosze safe integer; T uzasadnienie 1..2000 znaków; Name znormalizowana nazwa gracza wg 21, 1..80 znaków; Date rzeczywista YYYY-MM-DD; ? jawne null. Każdy obiekt strict, wszystkie pola wymagane, tablice unikalne według domenowego ID, bez coercion. Payload ma type równy nazwie wiersza i dokładnie wymienione pola. Identyfikatory tworzone raz przed próbą i zachowywane w retry. Zewnętrzny plik/hasło nie jest polem trwałego polecenia: jednorazowe wejście do staging, bez logowania. Backup/restore/transfer/migracja/aktualizacja to wewnętrzne polecenia koordynatora, nie dowolne wywołania z UI. OPENING_BALANCE jest bootstrapem, nie wymaga ACTIVE przed inicjalizacją; wymaga pustej bazy, lokalnego kontekstu inicjalizacji i trwałego protokołu 39, nie można użyć do naprawy istniejącej bazy. Dokładna koperta bootstrapu do P1-C.
## Katalog
B=BUSINESS, R=RECOVERY, T=TECHNICAL. Gwiazdka oznacza wieloetapowość albo klasę zależną od rzeczywistego skutku; samo PREPARED/obserwacja R, końcowy zapis B tylko jeśli zmienia dane biznesowe. Każda trwała zmiana blokady bezpieczeństwa B zgodnie z 21; zwykła obserwacja R. Każda transakcja main obejmuje ROOT i wymagany audyt. Tabele w wierszu są głównymi skutkami, nie zamkniętym zakresem transakcji; walidacyjne odczyty i dodatkowe zależności zgodnie z 21. Fizyczne operacje zawsze przez durable intent 19; żaden wiersz nie upoważnia do fizycznego skutku przed PREPARED.
| type | payload poza type | klasa docelowa | główne tabele |
|---|---|---|---|
| PLAYER_CREATE | playerId:U,displayName:Name | B | players |
| PLAYER_RENAME | playerId:U,displayName:Name,expectedPlayerRevision:N | B | players |
| PLAYER_ARCHIVE | playerId:U,expectedPlayerRevision:N,reason:T | B | players |
| PLAYER_REACTIVATE | playerId:U,expectedPlayerRevision:N | B | players |
| SESSION_CREATE | gameId:U,sessionId:U,gameDate:Date | B | games,accounts,gameDrafts |
| SESSION_PLAYER_ADD | sessionId:U,playerId:U | B | gameParticipants,gameDrafts |
| SESSION_PLAYER_REMOVE | sessionId:U,participantId:U,refundChoices:RefundChoice[] | B* | gameParticipants,gameDrafts |
| SESSION_START | sessionId:U | B | games,gameDrafts |
| COUNTING_START | sessionId:U | B | games,gameDrafts |
| COUNTING_RETURN_TO_PLAY | sessionId:U | B | games,gameDrafts |
| COMPLETED_RETURN_READY | gameId:U | B* | metadata |
| DRAFT_SAVE_PREPARATION | sessionId:U,draft:PreparationDraft | R | gameDrafts |
| DRAFT_SAVE_COUNTING | sessionId:U,draft:CountingDraft | R | gameDrafts |
| DRAFT_SAVE_CORRECTION | gameId:U,draft:CorrectionDraft | R | gameDrafts |
| ALLOCATION_ACCEPT | sessionId:U,allocation:AcceptedAllocationV1 | R | gameDrafts |
| OPENING_BALANCE | players:OpeningPlayer[],cash:CashCount,chipSet:InitialChipSet,inventory:InventoryColorCount[],historicalGame:HistoricalBootstrapRequest? | B* | players,accounts,chipSets,chipMovements,ledgerTransactions,ledgerEntries,cashReconciliations,chipInventories,settings,migrationHistory |
| BUY_IN | sessionId:U,participantId:U,cashOfferedCents:M,targetCents:P,allocation:AcceptedAllocationV1 | B* | ledgerTransactions,ledgerEntries,chipMovements,gameDrafts |
| REBUY | sessionId:U,participantId:U,source:CASH/RESERVE,requestedCents:P,allocation:AcceptedAllocationV1 | B* | ledgerTransactions,ledgerEntries,chipMovements |
| CASH_WITHDRAWAL | playerId:U,requestedCents:P | B* | ledgerTransactions,ledgerEntries |
| GAME_SETTLEMENT | sessionId:U,counts:FinalCount[] | B* | games,gameRevisions,ledgerTransactions,ledgerEntries,chipMovements,accounts,gameDrafts |
| GAME_CANCELLATION | sessionId:U,refundChoices:RefundChoice[],returnedChips:ChipCount[],reason:T | B* | games,gameParticipants,gameDrafts,accounts,ledgerTransactions,ledgerEntries,chipMovements |
| CORRECTION_START | gameId:U,baseRevisionId:U,mode:CorrectionMode,reason:T | B | gameDrafts |
| CORRECTION_CANCEL | gameId:U,reason:T | B | gameDrafts |
| CORRECTION | gameId:U,baseRevisionId:U,proposal:CorrectionProposalV1,mode:CorrectionMode,reason:T | B* | games,gameRevisions,ledgerTransactions,ledgerEntries,chipMovements,gameDrafts |
| HISTORICAL_GAME_RECORD | gameId:U,sessionId:U,snapshot:GameSnapshotV1 | B | games,gameParticipants,gameRevisions |
| HISTORICAL_GAME_VERIFY | gameId:U,baseRevisionId:U,reason:T,evidenceItems:EvidenceItemV1[] | B | games,gameRevisions |
| CHIP_SET_VERSION_CREATE | previousVersionId:U,colors:ColorDefinition[],reason:T | B | chipSets,settings |
| CHIP_EXCHANGE | sessionId:U,playerId:U,returned:ChipCount[],issued:ChipCount[] | B* | chipMovements |
| CHIP_STOCK_CHANGE | versionId:U,action:StockAction,counts:StockMovementCount[],reason:T | B* | chipMovements |
| CASH_CONTROL_START | controlId:U,sessionId:U?,trigger:ControlTrigger | R | cashReconciliations |
| CASH_COUNT_RECORD | controlId:U,observationId:U,count:CashCount,reason:T? | R | cashReconciliations |
| CASH_CONTROL_RESOLVE | ścisłe stage/evidence wg 64 §1, controlId:U,cause:CR01..CR10,reason:T | R* | cashReconciliations |
| CASH_SHORTAGE_REPLENISH | controlId:U,amountCents:P,reason:T | R* | cashReconciliations |
| CHIP_CONTROL_START | inventoryId:U,sessionId:U?,versionId:U,trigger:ControlTrigger | R | chipInventories |
| CHIP_COUNT_RECORD | inventoryId:U,observationId:U,counts:InventoryColorCount[],reason:T? | R | chipInventories |
| CHIP_CONTROL_RESOLVE | inventoryId:U,reason:T | R* | chipInventories |
| INTENT_CONFIRM | intentId:U,observation:PhysicalObservationInput | R | operationIntents |
| INTENT_COMMIT | intentId:U | B* | operationIntents + plan tables |
| INTENT_CANCEL | intentId:U,reason:T | R | operationIntents |
| RECOVERY_AUTHORIZE | intentId:U,reason:T | R | operationIntents |
| RECOVERY_OBSERVE | intentId:U,scope:Scope,observation:PhysicalObservationInput | R | operationIntents |
| RECOVERY_STEP_PREPARE | intentId:U,stepId:U,action:RecoveryAction,reason:T | R | operationIntents |
| RECOVERY_STEP_CONFIRM | intentId:U,stepId:U,observation:PhysicalObservationInput | R | operationIntents |
| RECOVERY_STEP_CANCEL | intentId:U,stepId:U,reason:T | R | operationIntents |
| RECOVERY_RESOLVE | intentId:U,action:RecoveryResolution,selectedObservations:SelectedObservation[],reason:T | B* | operationIntents + plan tables |
| SETTING_CHANGE | key:SettingKey,value:SettingValue,expectedSettingRevision:N | B/T | settings |
| BACKUP_RECORD | backupId:U,action:BackupAction | T | backupHistory |
| RESTORE | unia STANDARD/TRANSFER wg DEC-537, 46 §1 | R | all 19 |
| TRANSFER_BEGIN | transferId:U | R | deviceTransfers |
| TRANSFER_RETIRE | transferId:U | R | deviceTransfers |
| TRANSFER_CANCEL | transferId:U,reason:T | R | deviceTransfers |
| TRANSFER_ACTIVATE | ścisła unia STANDARD/TRANSFER/EMERGENCY wg DEC-548, 58 §2 | R | deviceTransfers tylko dla TRANSFER/EMERGENCY |
| EMERGENCY_TAKEOVER | backupId:U,reason:T | R | deviceTransfers |
| MIGRATION | migrationKey:MigrationKey | R | all affected tables |
| APP_UPDATE_ACTIVATE | version:SemVer | R | metadata |
| APP_ROLLBACK_ACTIVATE | version:SemVer,reason:T | R | metadata |
## Struktury pomocnicze
OpeningPlayer={playerId:U,displayName:Name,reserveCents:M}; unikalne ID i normalizedName; suma rezerw równa rzeczywistej gotówce. InitialChipSet={chipSetId:U,versionId:U,colors:ColorDefinition[]}; 1–12 ACTIVE, unikalne nominały aktywne i colorId; bez inGame przy otwarciu. ChipCount={colorId:U,quantity:N} (limit 100000 per kolor); pełne liczenie obejmuje wszystkie aktywne kolory, również zero; ruchy wyłącznie dodatnie. FinalCount={participantId:U,counts:ChipCount[]}; każdy SELECTED dokładnie raz i pełne kolory właściwej migawki. RefundChoice={fundingId:U,action:REFUND/KEEP}; decyzja dla każdego właściwego finansowania gotówką, rezerwa wraca wg 13/15; nie pozwala dowolnie zmienić salda. CashCount wg 25/19, DENOMINATIONS: denominations:[{denominationCents:enum 1,2,5,10,20,50,100,200,500,1000,2000,5000,10000,20000,50000,quantity:N}], totalCents:M; pełne unikalne nominały, suma dokładna. InventoryColorCount wg 25: colorId,available,inGame,disabled,missing wszystkie N, suma <=100000. StockAction=STOCK_ADD/STOCK_REMOVE/STOCK_DISABLE/STOCK_ENABLE/STOCK_MISSING/STOCK_FOUND; korekta ewidencyjna i odwrócenie wewnętrzne, nie dowolny ruch. CorrectionMode=METADATA_ONLY/RECORD_CORRECTION/PHYSICAL_CORRECTION. RecoveryAction=FINISH/REVERSE_PHYSICAL (plan generuje silnik z ustalonych faktów); RecoveryResolution=COMMIT_FULL/COMMIT_PARTIAL/CANCEL_NO_NET_EFFECT. To proponowane nazwy techniczne; nie zmieniają 19. ControlTrigger proponowany zamknięty zbiór INITIALIZATION/BEFORE_GAME/AFTER_GAME/MANUAL/AFTER_INTERRUPTION/CORRECTION/RESTORE/TRANSFER/CHIP_CONFIGURATION/COLOR_MISMATCH; ograniczyć per typ kontroli wg 19. BackupAction=GENERATED/EXPORTED/VERIFIED/FAILED/ROTATED; status i checksum wynikają wyłącznie z rzeczywiście wykonanej procedury 30, nie z deklaracji UI. SettingKey/Value wg 40 (bez application.preferences), CashCount/PhysicalObservation/RecoveryStep/PreparationDraft/CountingDraft/CorrectionDraft wg 25 i 27, GameSnapshotV1 wg 25/27, AcceptedAllocationV1 wg 27F. Nie akceptować gotowej migawki korekty jako dowodu prawidłowości: silnik odtwarza derived values i porównuje referencje, nie ufa ID transakcji z UI. Pozostaje potrzeba domknięcia dokładnych pól tych odwołanych struktur i triggerów, zwłaszcza planu recovery.
## Wynik i ponowienia
CommandResultV1 proponowana unia: wspólne contractVersion=1,commandId,correlationId,status; COMMITTED/ALREADY_COMMITTED mają result:{businessRevision,technicalRevision,recoveryRevision,dataGenerationId,intentId:U?,transactionIds:U[],movementIds:U[],auditEventIds:U[]}; REJECTED ma error:DomainErrorV1; RECOVERY_REQUIRED ma intentId:U? i error:DomainErrorV1. COMMITTED przy przygotowaniu oznacza wyłącznie trwały PREPARED, nie zatwierdzenie finansowe; DEC-528: result zawiera obowiązkową phase PREPARED/PHYSICAL_CONFIRMED/FINAL/NON_PHYSICAL; przy no-op NON_PHYSICAL i changed=false, bez dodatkowego statusu. Idempotentny zwrot musi odpowiadać etapowi, nie powodować ponownej instrukcji fizycznej. Dla fizycznych operacji trwały intent + klucze księgi/ruchów; dla operacji nie-fizycznych z audytem obowiązkowy receipt w istniejącym wymaganym zdarzeniu zgodnie z DEC-525 i 42; dla autosave i ustawień technicznych CAS i porównanie aktualnego rekordu nie gwarantują historycznego wyniku po kolejnej zmianie. Nie deklarować pełnej idempotencji bez rozstrzygnięcia tych przypadków. Nie dodawać tabeli.
## P1-B — reguły
Dla B: +1 business,technical,recovery; R: +1 technical,recovery; T: +1 technical; brak zapisu: zero. Zmiana draft/intent/setting/player zwiększa właściwą rewizję raz na commit; startowe wartości wg 21 do ujednolicenia. Mieszany commit max B>R>T. Klasyfikacja po faktycznych polach, nie wyłącznie nazwie. Zmiana blokady bezpieczeństwa B, nie R (rozstrzygnięcie sprzeczności z 39 na podstawie 21). Techniczne: bookkeeping backupu, UI/statystyki, techniczny lease i timestamp bez zmiany uprawnień. Dodatkowe wewnętrzne ścieżki: INTENT_PREPARE/PHYSICAL_CONFIRM/RECOVERY_MARK R; księgowe CARRY_IN/RESERVE_TRANSFER/REFUND/REVERSAL B w partii nadrzędnej; ustawienie/usunięcie trwałej blokady B; authority transition R (B jeśli zmiana blokady biznesowej); lease renew/acquire T bez zmiany uprawnień; rezerwa techniczna poza main bez inkrementacji; staging/odczyt/solver/statystyki/eksport/no-op/abort bez zapisu; audit dziedziczy klasę transakcji. APP_UPDATE/ROLLBACK konserwatywnie R. Restore nowa generacja i rewizje źródłowe + commit, wykluczyć stare fencing; szczegóły P1-C. Nieznana ścieżka blokowana przed zapisem. Nie wykluczać nieznanej zmiany z recoveryRevision. Przypomnienia obowiązkowe, niezmienny true; język i REBUY literal, no-op przy identycznej wartości.
## Status
56 proponowanych dyskryminatorów poleceń, wszystkie z przypisaną klasą; nie liczba nowych funkcji. Pełne pokrycie wszystkich ścieżek niepotwierdzone, zwłaszcza bootstrap, recovery i idempotencja bez ledger/intent. SafeCheckId/ContractName nadal wymagają zamkniętej listy. Nie zamykać GAP001/002/011. Testy HOM01/05/06/08/12, NC23–49, NC96, FT/SM/AR/CE/TR wg katalogu; bez nowych ID i bez wykonania.

Proponowane rozstrzygnięcia otwartych kwestii w [42](42-p1-write-safety.md). DEC-525–530 obowiązują; 42 określa zakres zatwierdzonych rozstrzygnięć i pozostałe blokery.

## Kontrola pokrycia receipt — 2026-12-02
Poniższa macierz obejmuje wszystkie 56 istniejące dyskryminatory; nie jest nowym katalogiem poleceń. Przy fizycznym PREPARED receipt w INTENT_PREPARED, przy potwierdzeniu INTENT_PHYSICAL_CONFIRMED, przy terminalnym skutku właściwa akcja poniżej albo INTENT_COMMITTED dla osobnego INTENT_COMMIT. Dokładnie jeden receipt na klucz etapu; audyt towarzyszący bez receipt. Nie nadawać dwóch receipt temu samemu commitowi polecenia; DEC-536 dopuszcza dwa receipt w dwóch odrębnych commitach przejścia ROOT/LOCAL. Nie tworzyć zdarzenia tylko dla receipt. Jeżeli obowiązkowa akcja nie występuje, nie udawać pokrycia.

| Polecenie | Istniejąca akcja lub wyjątek / luka |
|---|---|
| PLAYER_CREATE | PLAYER_CREATED |
| PLAYER_RENAME | PLAYER_RENAMED |
| PLAYER_ARCHIVE | PLAYER_ARCHIVED |
| PLAYER_REACTIVATE | PLAYER_REACTIVATED |
| SESSION_CREATE | SESSION_CREATED |
| SESSION_PLAYER_ADD | SESSION_PLAYER_ADDED |
| SESSION_PLAYER_REMOVE | SESSION_PLAYER_REMOVED |
| SESSION_START | SESSION_STARTED |
| COUNTING_START | SESSION_COUNTING_STARTED |
| COUNTING_RETURN_TO_PLAY | CAS lastWrite DEC-531; BUSINESS |
| COMPLETED_RETURN_READY | CAS lastWrite DEC-531; BUSINESS przy trwałej zmianie |
| DRAFT_SAVE_PREPARATION | CAS lastWrite DEC-526 |
| DRAFT_SAVE_COUNTING | CAS lastWrite DEC-526 |
| DRAFT_SAVE_CORRECTION | CAS lastWrite DEC-526 |
| ALLOCATION_ACCEPT | CAS lastWrite DEC-531; RECOVERY |
| OPENING_BALANCE | OPENING_BALANCE_COMMITTED |
| BUY_IN | BUY_IN_COMMITTED |
| REBUY | REBUY_COMMITTED |
| CASH_WITHDRAWAL | CASH_WITHDRAWAL_COMMITTED |
| GAME_SETTLEMENT | SESSION_SETTLED |
| GAME_CANCELLATION | SESSION_CANCELLED |
| CORRECTION_START | CORRECTION_STARTED |
| CORRECTION_CANCEL | CORRECTION_CANCELLED |
| CORRECTION | CORRECTION_COMMITTED |
| HISTORICAL_GAME_RECORD | HISTORICAL_GAME_RECORDED |
| HISTORICAL_GAME_VERIFY | HISTORICAL_GAME_VERIFIED |
| CHIP_SET_VERSION_CREATE | CHIP_SET_VERSION_CREATED |
| CHIP_EXCHANGE | CHIP_EXCHANGE_COMMITTED |
| CHIP_STOCK_CHANGE | CHIP_STOCK_ADDED/REMOVED/DISABLED/ENABLED/MISSING/FOUND według action |
| CASH_CONTROL_START | CASH_RECONCILIATION_STARTED |
| CASH_COUNT_RECORD | CASH_COUNT_RECORDED |
| CASH_CONTROL_RESOLVE | CASH_MISMATCH_RESOLVED RECORD_COMMITTED / CASH_RECONCILIATION_COMPLETED / INTENT_PREPARED według 64 |
| CASH_SHORTAGE_REPLENISH | CASH_SHORTAGE_REPLENISHED |
| CHIP_CONTROL_START | CHIP_INVENTORY_STARTED |
| CHIP_COUNT_RECORD | CHIP_INVENTORY_COUNT_RECORDED |
| CHIP_CONTROL_RESOLVE | CHIP_INVENTORY_ADJUSTED / CHIP_INVENTORY_COMPLETED / INTENT_PREPARED według 64 |
| INTENT_CONFIRM | INTENT_PHYSICAL_CONFIRMED / INTENT_RECOVERY_REQUIRED / RECOVERY_OBSERVATION_RECORDED wg rzeczywistego stanu (59 §2) |
| INTENT_COMMIT | INTENT_COMMITTED |
| INTENT_CANCEL | INTENT_CANCELLED |
| RECOVERY_AUTHORIZE | INTENT_RECOVERY_AUTHORIZED |
| RECOVERY_OBSERVE | RECOVERY_OBSERVATION_RECORDED |
| RECOVERY_STEP_PREPARE | RECOVERY_STEP_PREPARED |
| RECOVERY_STEP_CONFIRM | RECOVERY_STEP_CONFIRMED albo RECOVERY_OBSERVATION_RECORDED dla UNKNOWN (59 §2) |
| RECOVERY_STEP_CANCEL | RECOVERY_STEP_CANCELLED |
| RECOVERY_RESOLVE | INTENT_COMMITTED / INTENT_RESOLVED_PARTIAL / INTENT_CANCELLED według wyniku; RECOVERY_COMPLETED pozostaje audytem towarzyszącym |
| SETTING_CHANGE | BUSINESS_SETTING_CHANGED dla B; CAS lastWrite DEC-526 dla T |
| BACKUP_RECORD | BACKUP_GENERATED/EXPORTED/VERIFIED/FAILED lub LOCAL_BACKUP_ROTATED według action |
| RESTORE | RESTORE_COMPLETED |
| TRANSFER_BEGIN | TRANSFER_LOCKED |
| TRANSFER_RETIRE | DEVICE_RETIRED |
| TRANSFER_CANCEL | TRANSFER_CANCELLED |
| TRANSFER_ACTIVATE | DEVICE_ACTIVATED |
| EMERGENCY_TAKEOVER | EMERGENCY_TAKEOVER |
| MIGRATION | MIGRATION_COMPLETED |
| APP_UPDATE_ACTIVATE | APP_UPDATE_ACTIVATED |
| APP_ROLLBACK_ACTIVATE | APP_ROLLBACK_ACTIVATED |

Kontrola mechaniczna nazw pojedynczych akcji względem 38: bez brakujących nazw. Nie jest to dowód semantyczny obowiązkowości akcji w każdej gałęzi. Trzy ścieżki otrzymały zatwierdzony wyjątek DEC-531; szczegóły lastWrite i CAS oraz semantyczne pokrycie gałęzi pozostają do weryfikacji. Dla RESTORE/TRANSFER/MIGRATION wieloetapowe receipt wymagają osobnego sprawdzenia zakresu generacji i terminalności; nie utożsamiać MAIN_COMMITTED z finalizacją obu magazynów.

## Techniczne doprecyzowanie macierzy — DEC-525–534
Kontrola statyczna: 56 unikalnych wierszy poleceń, 56 wierszy receipt, każdy dyskryminator występuje w obu; 86 wariantów i 24 typy audytu w 38; wszystkie proste przypisania akcji istnieją. Wyjątki: trzy DRAFT_SAVE wg DEC-526, trzy polecenia DEC-531 oraz techniczna gałąź SETTING_CHANGE. Miejsce i unieważnienie lastWrite w 42 §12.2; kontrola CAS w 40. Każdy zapis main obejmuje ROOT i właściwe rekordy, a dla obowiązkowego audytu także auditEvents. Wewnętrzne etapy PREPARED/obserwacja/recovery bez skutku B mają klasę R; zapis ustawiający/usuwający trwałą blokadę B; finalizacja biznesowa B; techniczne bookkeeping T. Audyt towarzyszący dziedziczy klasę commita, nie osobny przyrost. Dla CASH_CONTROL_RESOLVE i CHIP_CONTROL_RESOLVE, gdy obie akcje rozwiązania różnicy i zakończenia są obowiązkowe w tym samym commicie, receipt umieścić w akcji zakończenia; jeśli tylko rozwiązanie różnicy, w tej akcji. Brak obowiązkowej akcji nie zezwala na wykonanie trwałego polecenia bez potwierdzenia. Dla RECOVERY_RESOLVE receipt w właściwej terminalnej akcji intent; RECOVERY_COMPLETED towarzysząca. Fizyczne polecenie inicjujące zapisuje PREPARED; osobne polecenie INTENT_CONFIRM/COMMIT zapisuje własny receipt z osobnym kluczem, nie drugi receipt pierwotnego klucza. Dla powtórzenia pierwotnego PREPARED po terminalnym zamiarze odczytać bieżący status bez ponowienia skutku. Wieloetapowe polecenia między magazynami pozostają niekompletne w zakresie terminalnego receipt, szczególnie po zmianie generacji. Nie uznawać tej macierzy za dowód kompletności wewnętrznych ścieżek zapisu ani wszystkich warunkowych gałęzi.

## Kontrola po DEC-535
Klasyfikacja PARTIAL obejmuje również znane skutki nadmiarowe i odmienne. RECOVERY_OBSERVE/INTENT_CONFIRM/RECOVERY_STEP_CONFIRM wykorzystują zakres obserwacji opisany w 42 §14; nie sumować ponownych pomiarów. Dla operacji między magazynami pozostaje konflikt terminu obowiązkowego receipt z trwałym skutkiem main i końcem przejścia, opisany w 42 §14.3. Nie oznaczać wszystkich ścieżek jako zamkniętych na podstawie samego przypisania akcji.

Cztery obszary P1: [43](43-p1-transition-recovery-closure.md). Wznowienie przejścia z trwałego binding nie jest replay starego polecenia. Atomowy terminalny commit recovery ma jednoznacznie wskazywać wybrane fakty i referencje; dokładny kontrakt jeszcze otwarty.

DEC-536 zatwierdzone: mapowanie etapów w 43 §6. Standardowe operacje nadal jeden receipt na klucz etapu; wyjątek wyłącznie dla przejść ROOT/LOCAL. Nie rozszerzać na migrację bez wykazania, że rzeczywiście obejmuje oba magazyny.

DEC-536: 7 rodzajów przejść, 14 przypisań do istniejących akcji zweryfikowanych mechanicznie; [44 §2](44-p1-staged-receipts-and-validation.md). Otwarta ścieżka importu transferowego do RECOVERY_PENDING przed ACTIVATE; nie deklarować pełnego pokrycia. Klasy rewizji per commit, nie per całe przejście.

Projekt unii RESTORE i bootstrap authority w [45 §1–3](45-p1-contract-completion-review.md); bez nowego dyskryminatora type. Nie traktować niezatwierdzonej propozycji jako finalnego kontraktu.

RECOVERY_OBSERVE używa unii Scope z 59 §1.2. STEP wskazuje dokładny stepId, a intentId wewnątrz scope jest zgodne z kopertą. Audyt ma skrócony ORIGINAL/STEP i identyfikator obserwacji unikalny w intencie.

DEC-537–539: obowiązują 46 §1–4; RECOVERY_OBSERVE/INTENT_CONFIRM/RECOVERY_STEP_CONFIRM przyjmują szczegółowe obserwacje gotówki; plan silnika obejmuje CashMovementPlan. Klasa faktycznego commita bez zmian.

P1-FIN: terminalny commit z evidence wg [47](47-p1-fin-evidence-and-corrections.md); klasy rewizji i katalog poleceń bez zmian. Nie deklarować kompletności grupowych przypisań i korekt.

P1-FIN po DEC-540: [48](48-p1-fin-final-contracts.md) — tożsamość finansowania, dowody przypisania grupowego i atomowa korekta; pozostałe warunki jawnie OPEN. Bez zmiany reguł finansowych.

P1-FIN: [49](49-p1-fin-funding-surplus-contract.md) — cashReturnedCents, skuteczna nadwyżka E, równanie D+R=A+E+F, zachowanie brutto i zakaz ponownego zwrotu. Zależności P1-DATA/P1-FINAL nadal OPEN; G1 BLOCKED.

P1-INIT: [50](50-p1-init-bootstrap-contract.md) — bootstrap authority, pierwszy commit, bezpieczne wznowienie i proponowana rezygnacja pre-main oparta na local CAS. Granica wyjątku idempotencji wymaga akceptacji, pozostałe zależności P1-DATA/P1-FINAL otwarte. G1 BLOCKED.

DEC-541 zatwierdzone: rezygnacja bootstrap pre-main przez local CAS, [50 §6](50-p1-init-bootstrap-contract.md). Kontrakty P1-INIT opracowane; zależności w P1-DATA/P1-FINAL. P1-SOLVER rozpoczęty: [51](51-p1-solver-contracts.md). G1 BLOCKED.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.

P1-FINAL: [56 §3–4](56-p1-final-audit.md) — jawny scope i wybór obserwacji, rzeczywiste nierozstrzygnięte gałęzie receipt. Nie deklarować kompletności.

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Obowiązujące doprecyzowania w [58](58-p1-final-approved-contracts.md) — START, ACTIVATE, bootstrap, ruchy i granica pojemności. Pozostałe warunki FINAL-02/03/04, GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

OperationPayload i ścisłe kontrole wg [60](60-final-02-operation-and-control-contracts.md); publiczne polecenia nadal 56, payload intentu nie jest publiczną komendą. CASH_CONTROL_RESOLVE/CHIP_CONTROL_RESOLVE tylko w rzeczywiście dopuszczonych przypadkach 19; warunki zapisów FINAL-03.

Normatywna macierz warunkowych commitów 56 poleceń: [62 §1](62-final-03-atomic-write-and-recovery-contracts.md); zastępuje niepełne mapowania receipt powyżej, zachowuje payload 41 i warunki domenowe. Procesy techniczne wg 63. Pozostały blokery wskazane w 62 §5 i 63, nie implementować.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.

DEC-551–552 APPROVED; [64](64-final-03-approved-cash-and-process-contracts.md) oraz [65](65-final-04-capacity-proof.md) — aktualny kontrakt, dokładny rachunek pojemności i warunkowy dowód zachowania rezerwy. Wąski pozostały konflikt aktywnego pominiętego finansowania bez intentu/rewizji (§7 w 65), nie rozszerzać decyzji samodzielnie. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.
