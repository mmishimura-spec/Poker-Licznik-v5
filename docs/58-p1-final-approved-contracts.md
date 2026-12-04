# 58 — P1-FINAL: zatwierdzone DEC-546–550 i kontrakty wykonania

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
2026-12-02; baza 1680dbfb027605b3a20ecb9a4da0077fa407e755. Wyłącznie specyfikacja. DEC-546–550 APPROVED w rejestrze 09/traceability. Poniższe kontrakty mają pierwszeństwo przed sprzecznymi propozycjami 56/57. Bez nowych tabel, poleceń, akcji audytu, typów ruchów, funkcjonalności i testów. G1 BLOCKED. U UUIDv4,N nieujemny safe integer,P dodatni,M nieujemne grosze,H SHA256 lowercase,UTC ISO,K ASCII 1..256,T uzasadnienie 1..2000,? null; wszystkie obiekty strict.

## 1. FINAL-01 / DEC-546 — częściowy START
Normatywnie operationIntents.terminalFundingEvents:FundingEvent[] (48/49/55), przed terminalnym puste; zatwierdzony BUY_IN/REBUY dokładnie jedno skuteczne ORIGINAL, pełne fizyczne odwrócenie zero. Wartości generowane przez silnik z rzeczywistego planu/evidence/księgi/ruchów w atomowym terminalnym commicie. fundingId rezerwowany w planie, zgodny z faktami, audytem i referencjami. Terminalny intent immutable. Ewidencyjna korekta po zakończeniu gry nadal źródło w nowej migawce DEC-540, nie sztuczny intent; fizyczna korekta zachowuje rzeczywisty intent i CORRECTED w finalnej migawce, bez podwójnego zliczania.
Dla aktywnej sesji odczytać unię terminalnych intentów i fundingEvents z batchy DEC-553 w kolejności zatwierdzonej księgi i przypisać finansowanie per fundingId/sessionId/playerId. Dla usunięcia uczestnika/anulowania utrwalić fundingClosures:[{fundingId:U,action:REFUND|KEEP,refundedCashCents:M,transactionIds:U[],movementIds:U[]}]; dla pozostałych puste. Każde faktycznie zamknięte źródło raz; zwrot nie większy od rzeczywiście nierozliczonej kwoty D-F, KEEP nie powoduje fizycznego zwrotu; zgodność 13/15/49. Zamknięcia nie usuwają ORIGINAL; ponowny wybór gracza nie reaktywuje starego fundingId, nowa faktyczna operacja ma nowe ID. Gdy nie ma skutku fizycznego nie fabrykować intentu. Aktualne finansowanie = skuteczne ORIGINAL i RECONSTRUCTED minus rzeczywiście zamknięte źródła, nie sumy wpłat ani liczba transakcji. Settlement zamyka pulę, nie eliminuje skutecznych FundingEvent z migawki. Po korekcie bieżąca migawka i lineage DEC-540 są źródłem statystyk. Brak dowodu źródła => odmowa, nie rekonstruować na podstawie samego salda.
StartExecutionPlanV1={version:1,sessionId:U,allocation:AcceptedAllocationV1,input:SolverInputV1,players:[{participantId:U,playerId:U,fundingId:U,reserveBeforeCents:M,cashOfferedCents:M,targetCents:P,allocatedCents:P,issuedChips:ChipCount[]}]}.
input zachowuje zaakceptowane rzeczywiste wejście START, w tym wersje i rewizje, inputHash 51/52; allocation.planHash odpowiada pełnej macierzy, T=min(L,B+D), A zgodne z przydziałem, lista dokładnie SELECTED 2..12 i kolory właściwej wersji. W PreparationDraft startExecutionPlan nullable przed akceptacją. W pierwszym BUY_IN intent payload startPlanRef FIRST{startExecutionPlan:StartExecutionPlanV1}; w kolejnych CONTINUATION{firstIntentId:U,firstPlanHash:H}, pełny plan zachowany nawet po usunięciu szkicu; nie powielać w każdym intencie. Silnik wylicza fundingId i plan, UI nie dostarcza własnego planu fizycznego. ALLOCATION_ACCEPT zachowuje dowód pełnego input i wartości B,D, bez wydania. Własny commit akceptacji nie jest automatycznym rebase starego wyniku: sprawdzić lastWrite i aktualny stan, zgodność oryginalnego wejścia sprzed akceptacji.
Od pierwszego trwałego PREPARED plan niezmienny. Kolejny BUY_IN tylko dla niewykonanego elementu, pod aktualnym CAS i ponowną walidacją planu, różnic księgi i stock wynikających wyłącznie z udokumentowanych własnych operacji, niezmienionych parametrów pozostałych graczy, braku zależnych modyfikacji i aktywnego nierozliczonego intentu. Każdy element najwyżej jedno skuteczne wydanie; ponowna próba po udowodnionym NONE/CANCELLED tylko jawna, z nowym commandId i po sprawdzeniu niezmienności planu i braku rozliczenia fundingId. Nie wykonywać automatycznego retry fizycznego. Hash solvera historyczny, hash konkretnego planu fizycznego odrębny. Nie podawać nowego B+D z już zaksięgowanym D, nie uruchamiać re-solve nawet dla jednego pozostałego. Zmiana składu/propozycji/źródła/wersji/stock poza udowodnionym planem blokuje dalsze wykonanie; istniejące recovery albo rozliczenie/anulowanie przygotowania. Po wycofaniu wszystkich skutków i braku niepewności nowa jawna akceptacja z aktualnym kontekstem. SESSION_START tylko gdy każdy SELECTED ma dodatni skuteczny wkład zgodny z planem/rozliczonym recovery i pula = stan IN_GAME. Znany częściowy skutek wg 19/DEC-102/533/534; jeśli odbiega od planu, nie uznawać pozostałych alokacji automatycznie za aktualne. Nie zmieniać P0–P7.
Przykład B=1000,D=1500,A=2000,F=0,E=500: R=1000 i rezerwa po=500. Retry nie pobiera ponownie 1500 i nie tworzy drugiego fundingId. Rozstrzygnięcie wariantu zamknięte; ścisłe zależności FINAL-02/03 nadal wymagają sprawdzenia.

### Zamknięcia finansowania — DEC-554 A
`FundingClosure={fundingId:U,action:REFUND|KEEP,refundedCashCents:M,transactionIds:U[],movementIds:U[]}`. Wymagana lista zamknięć w obu dotychczasowych akcjach `SESSION_PLAYER_REMOVED` i `SESSION_CANCELLED`. Lista jest pusta wyłącznie przy braku zamykanych źródeł. Per gracz lub sesja uwzględnić wszystkie dotychczas skuteczne ORIGINAL i RECONSTRUCTED, bez zliczania kopii z migawek. CORRECTED dotyczy historii rewizji, a zamknięcie dotyczy skutecznego źródła aktywnej sesji. `KEEP` nie zwraca gotówki; `REFUND` ma rzeczywiście udowodniony zwrot najwyżej D−F, także po wcześniejszym zwrocie części. Zakaz wnioskowania z sald.

| Kontrola | Wymagana właściwość |
|---|---|
| FC-01 | Jeden skuteczny zapis zamknięcia każdego fundingId w zachowanej gałęzi. |
| FC-02 | Źródło faktycznie wcześniejsze i skuteczne. |
| FC-03 | Ta sama sesja i właściwy uczestnik, również po usunięciu gry. |
| FC-04 | KEEP ma zero i brak fizycznego zwrotu. |
| FC-05 | REFUND oparty na rzeczywistym przepływie i nie przekracza nierozliczonego brutto. |
| FC-06 | Rzeczywiste ledger/ruchy tego samego commita i zakresu. |
| FC-07 | Fizyczna projekcja wiernie powtarza źródłowy terminalny intent. |
| FC-08 | Projekcja nie zużywa fundingId po raz drugi. |
| FC-09 | Zamknięcie oraz źródłowy audyt/terminalny intent niezmienne. |
| FC-10 | Ponowne wybranie, retry i odczyt po restore nie reaktywują źródła. |
| FC-11 | Brak jednoznacznego dowodu blokuje zapis lub walidację gałęzi. |
| FC-12 | Lista obejmuje wszystkie faktycznie zamykane źródła i tylko te źródła. |
| FC-13 | Receipt jednoznaczny dla commita; standardowy CAS, generacja i fencing. |
| FC-14 | Zamknięcie, finansowy i fizyczny skutek, stan, B/R/T i audyt mają jeden atomowy commit z rezerwą pojemności. |

Źródło dla zapisu bez intentu to akcja audytu z receipt. Dla fizycznego F źródłem jest terminalny intent, audyt ma identyczną listę w ustalonej kolejności oraz nie posiada drugiego receipt. Fizyczny `INTENT_COMMIT` lub `RECOVERY_RESOLVE` jest właścicielem terminalnego receipt. Ewidencyjne rozliczenie nie tworzy sztucznego intentu. Aktualność kontroli (62) pozostaje wymagana.

## 2. FINAL-05 / DEC-548 — trzy warianty ACTIVATE
RecoveryAuthorityBinding w ROOT i docelowym kontekście LOCAL, null poza RECOVERY_PENDING: unia {reason:RESTORE,restoreId:U,backupId:U,checksum:H,newGenerationId:U}|{reason:PLANNED_TRANSFER,transferId:U,backupId:U,checksum:H,newGenerationId:U}|{reason:EMERGENCY,transferId:U,backupId:U,checksum:H,newGenerationId:U}. Zapis atomowo przy main RESTORE/EMERGENCY, identyczny w local po finalizacji; zgodność z rzeczywistym źródłem i audytem. Nie importować authority z pliku.
TRANSFER_ACTIVATE payload poza type:
- STANDARD {mode:STANDARD,restoreId:U,backupId:U,cashReconciliationId:U,chipInventoryId:U,confirmed:true}
- TRANSFER {mode:TRANSFER,transferId:U,backupId:U,cashReconciliationId:U,chipInventoryId:U,sourceRetiredConfirmed:true,confirmed:true}
- EMERGENCY {mode:EMERGENCY,transferId:U,backupId:U,cashReconciliationId:U,chipInventoryId:U,sourceUnavailableConfirmed:true,noOtherActiveTargetConfirmed:true,confirmed:true}.
Mode odpowiada binding, bez fikcyjnego transferId dla STANDARD; rzeczywiste potwierdzenia awaryjne zgodne z 31, nie dowód kryptograficzny. Wszystkie: aktualna kontrola gotówki MATCHED/RESOLVED z różnicą zero, inwentaryzacja zakończona z pełną zgodnością, aktualne względem rzeczywistych skutków w docelowej generacji, brak nierozliczonego zamiaru/różnicy i innych blokad niedopuszczających aktywacji; pełne DBI. Nie wymagać READY jeśli restore dotyczy dozwolonej aktywnej gry. Web Lock i dwuetapowy receipt. MAIN_COMMITTED docelowe ACTIVE z nadal obowiązującą blokadą transition, local etap 4, FINAL usuwa wyłącznie blokadę przejścia, nie inne blokady. Recovery binding zachować w immutable TransitionBinding.from oraz etapowym audycie; po aktywacji nie zostawiać aktywnego recovery reason. Transfer record status ACTIVATED tylko TRANSFER/EMERGENCY; STANDARD nie tworzy deviceTransfers. 
DEC-574 B doprecyzowuje ten kontrakt. Wariant EMERGENCY zachowuje powyższą postać wejścia, ale przy obecnych źródłach danych musi zostać odrzucony przed PREPARE i pozostawić RECOVERY_PENDING. Powiązanie kopii i identyfikatory kontroli nie rozstrzygają indywidualnych zobowiązań po utracie danych. Obowiązuje [31 §5](31-home-device-transfer.md#5-awaryjne-przejęcie). Dalszy opis zapisu aktywacji ma zastosowanie do dopuszczonych STANDARD i TRANSFER.

DEVICE_ACTIVATED payload: action,transitionId,transitionStage,mode,backupId,checksum,newGenerationId,cashReconciliationId,chipInventoryId oraz restoreId dla STANDARD lub transferId dla TRANSFER/EMERGENCY; właściwe potwierdzenia z payloadu. Oba etapy ten sam faktyczny kontekst. FINAL dopiero po ROOT/LOCAL. Zwykły RESTORE nie reaktywuje RETIRED. Dokładna projekcja ROOT i aktualność kontroli po samej blokadzie zależne od FINAL-02/03.

## 3. FINAL-06 / DEC-549 — historyczny bootstrap
OPENING_BALANCE rozszerzony o historicalGame:HistoricalBootstrapRequest?; null oznacza brak historii. Wyłącznie jednorazowa pusta PROD wg 06, bez rozszerzenia zakresu historii. HistoricalBootstrapRequest={commandId:U,idempotencyKey:K,payload:HistoricalRecordPayload}; payload to istniejące HISTORICAL_GAME_RECORD {type:HISTORICAL_GAME_RECORD,gameId:U,sessionId:U,snapshot:GameSnapshotV1}. Historyczna migawka: origin HISTORICAL, chipSet i limit null gdy nieznane, fundingEvents null, ledgerTransactionIds/chipMovementIds puste, żadnej puli/ruchów, faktyczne daty/kwoty i EvidenceItemV1 DEC-542, brak przyszłej daty, znani gracze z OpeningPlayer; silnik waliduje i wylicza derived values/flags/status, nie ufa UI. Hash podrzędnego polecenia wg DEC-527 z jego własnego payloadu; commandHash OPENING_BALANCE obejmuje cały HistoricalBootstrapRequest, bez cyklu. Odrębne commandId/key, zakaz kolizji z nadrzędnym, trwały binding I1 obejmuje hash całości; pre-main local bez kwot, wznowienie wymaga identycznego wejścia.
I2: jeden main commit ROOT, graczy, otwarcie i kontrole, historyczne game/gameParticipants/gameRevisions/migrationHistory INITIALIZATION jeśli wymaga 06, obowiązkowy audyt. OPENING_BALANCE_COMMITTED TRANSITION MAIN_COMMITTED dla głównego żądania oraz HISTORICAL_GAME_RECORDED STANDARD receipt dla odrębnego podrzędnego żądania, jeżeli istnieje. Nie dwa receipt tej samej komendy; DEC-525 zachowane. Podrzędny receipt dataGenerationId nowej bazy, phase NON_PHYSICAL, requestScope B:installationId — wąski techniczny wariant indeksu STANDARD wyłącznie dla tego historycznego subcommand w I2, wyprowadzany z HISTORICAL_GAME_RECORDED i tego samego commita INITIALIZE MAIN_COMMITTED. Nie dublować indeksu. Odczytywalny po pełnym I4 z aktualną autoryzacją i zgodnym nadrzędnym bindingiem/audytem; przed I4 nie daje uprawnienia zwykłego zapisu ani deklaracji ukończenia bootstrapu. Nie dopuszczać samodzielnego HISTORICAL_GAME_RECORD przed I2/po I2, nie przyjmować nowego żądania jako retry. I4 DATABASE_INITIALIZED FINAL, brak powtórzenia historii i sald. DEC-541 przed I2 jawne porzucenie całości pod CAS; po I2 wyłącznie wznowienie. HISTORICAL_GAME_VERIFY później tylko dla istniejącej historycznej gry w dopuszczonym stanie, nowa rewizja z udokumentowanym potwierdzeniem DEC-542, bez nowej gry/księgi.
Osobny klucz subcommand i receipt w I2 to techniczna realizacja zatwierdzonej wspólnej inicjalizacji; sprawdzić V6 indeksu, hash i pełne typy historycznej migawki. Nie fabrykować historycznego wkładu z bilansu otwarcia.

## 4. FINAL-07 / DEC-550 — zamknięta macierz zwykłych ruchów
MovementEndpoint=AVAILABLE|IN_GAME|DISABLED|MISSING|EXTERNAL; EXTERNAL granica ewidencji, nie koszyk salda.
| Typ | Źródło | Cel |
|---|---|---|
| INITIAL_STOCK | EXTERNAL | AVAILABLE |
| INITIAL_DEAL | AVAILABLE | IN_GAME |
| REBUY_ISSUE | AVAILABLE | IN_GAME |
| EXCHANGE_IN | IN_GAME | AVAILABLE |
| EXCHANGE_OUT | AVAILABLE | IN_GAME |
| PLAYER_REMOVAL_RETURN | IN_GAME | AVAILABLE |
| SETTLEMENT_RETURN | IN_GAME | AVAILABLE |
| CANCELLATION_RETURN | IN_GAME | AVAILABLE |
| STOCK_ADD | EXTERNAL | AVAILABLE |
| STOCK_REMOVE | AVAILABLE/DISABLED | EXTERNAL |
| STOCK_DISABLE | AVAILABLE | DISABLED |
| STOCK_ENABLE | DISABLED | AVAILABLE |
| STOCK_MISSING | AVAILABLE/DISABLED | MISSING |
| STOCK_FOUND | MISSING | AVAILABLE/DISABLED |
| INVENTORY_ADJUSTMENT | wyłącznie udokumentowana krawędź istniejącej dozwolonej operacji | odpowiadający cel |
| REVERSAL | oryginalny destination | oryginalny source |
STOCK_* wyłącznie w istniejących stanach poza grą/korektą, brak niepewności i właściwa kontrola. INVENTORY_ADJUSTMENT nie daje dowolnego kierunku: odzwierciedla rzeczywiście potwierdzoną dozwoloną krawędź, zachowuje wszystkie preconditions, kontekst, przyczynę i skutki. W COUNTING wyjątek istniejącego recovery 19/DEC-534: tylko potwierdzona niezarejestrowana równa wartościowo wymiana AVAILABLE↔IN_GAME lub rzeczywisty dozwolony zwrot/dokończenie istniejącego intentu; nie pozwala dowolnie zmieniać wartości puli. Nie dopuszczać IN_GAME->MISSING jako sposobu zamknięcia gry ani MISSING->EXTERNAL bez zatwierdzonej procedury. REVERSAL dokładnie odwraca istniejący ruch, ten sam kolor, wersja, ilość, nominał, tylko raz. Nie samodzielne uprawnienie do fizycznego ruchu.
CHIP_STOCK_CHANGE payload {versionId,action,counts:StockMovementCount[],reason}; StockMovementCount={colorId:U,quantity:P,source:MovementEndpoint,destination:MovementEndpoint}. Krawędź zgodna z action, unikalny (colorId,source,destination), sumy per kolor i wersję sprawdzone, brak ujemnych ilości. Jeden typ counts, nie dwa aliasy. Rzeczywiste potwierdzenie wymagane; samo pole source nie jest dowodem. Bez nowej akcji.

## 5. FINAL-04 / DEC-547 — granica pojemności
Zachować 2 MiB rekord, 256 MiB plik/payload, depth32, 5 mln rekordów. 582,70 MiB dolnej granicy z 57 oznacza, że benchmarki są oddzielnymi obciążeniami, nie jednoczesnym maksimum. Nie zmieniać limitów, nie obcinać historii, brak licznika limitu rebuy. Przed każdym nowym zobowiązaniem i dodatkowym fizycznym krokiem sprawdzić pełne konkretne terminalne rekordy i obrazy (także REMOVED, historyczny subreceipt, startExecutionPlan, fundingClosures, terminalFundingEvents); B=cała NONE UTF8, H=PASSWORD z pustym payloadem, H+4*ceil((B+16)/3). Osobno fizyczna quota i rezerwa, staging/rotacja. Przy nieprzewidywalnym przekroczeniu fail closed i ręcznie zabezpieczyć brakujące fakty według 39, bez fikcyjnego commita/replay. Akceptacja granicy gwarancji nie zastępuje dowodu preflight dla konkretnych ścieżek.

## 6. Status
DEC-546–550 zatwierdzone, FINAL-01/05/06/07 rozstrzygnięcia wariantów domknięte, FINAL-04 granica gwarancji rozstrzygnięta, szczegółowe typy/ścieżki i wyliczalność pozostają zależne od FINAL-02/03/04. GAP-001/002/011 OPEN, G1 BLOCKED. Bez kodu, testów i nowych funkcji. Techniczne nazwy pól i historyczny subreceipt przyjęto w celu realizacji decyzji, wymagają sprawdzenia pełnego kontraktu.

Konkretny rekord zamiaru i kontrole, w tym trwałe finansowanie START, w [60](60-final-02-operation-and-control-contracts.md).

Ścisły ROOT/LOCAL, historyczna migawka i statusy kopii/transferu w [61](61-final-02-root-history-and-backup-contracts.md); historyczny subreceipt zakres B:installationId wg 44 z wyjątkiem DEC-549. Pozostałe warunki FINAL-03/04.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


## Doprecyzowanie audytu DEC-553
DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.
Pełna walidacja pozostałych schematów i ścieżek nie została wykonana. GAP-001/002/011 OPEN; G1 BLOCKED.
