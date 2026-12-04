# 67 — FINAL-05-SEMANTIC-CLOSE

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
2026-12-02; baza 94e9917bfeeb3a4e2988d252d801c32bffa5a393. DEC-553 APPROVED. Wyłącznie specyfikacja. G1 BLOCKED.

## 1. Ścisłe wejście DEC-553
Typy U,N,P,M,T,UTC,? wg 60; obiekty strict, wszystkie pola wymagane, null jawne. CashControlEvidenceInput z 64 rozszerzyć o fundingProofs:FundingProof[] (puste poza RECORD_COMMITTED CR03/CR09). FundingProof={sessionId:U,participantId:U,playerId:U,type:OPENING|REBUY,source:CASH|RESERVE|MIXED,receivedFactIds:U[],returnedFactIds:U[],reserveUsedCents:M,allocatedCents:P,cashAddedToReserveCents:M,issuedChips:ChipCount[],occurredAt:UTC?,basis:T,references:EvidenceReferenceV1[]}. ChipCount dokładnie istniejący typ 60; historyczna wersja zamrożona sesji, dodatnie ilości, unikalne kolory. basis dokumentuje rzeczywiste wydanie per kolor, źródło rezerwy i przebieg finansowania, nie sam wynik równania; references istniejące, nie fikcyjne. Operator jawnie potwierdza fakty w istniejącym poleceniu, nie jest to niezależny dowód. D/F wylicza silnik z odpowiednio OMITTED_RECEIPT/OMITTED_WITHDRAWAL tej samej partii i właściciela, bez FOREIGN_CASH. Każdy factId najwyżej w jednym proof i jednym kierunku; fakt nie może być równocześnie niezależną wpłatą/wypłatą. Brak gotówki nie uprawnia do użycia kontroli kasowej dla samodzielnej rekonstrukcji carry-only: wymagana legalna przyczyna i ścieżka 19/64; nie rozszerzać CR. MIXED wyłącznie legalny OPENING, REBUY CASH R=0, RESERVE D=0; wszystkie pozostałe ograniczenia 13/15/19/58 obowiązują, w tym brak dołączania w grze. Nie rekonstruować gdy brak możliwości udowodnienia stanu rezerwy w chwili operacji lub istnieją zależności uniemożliwiające legalne odtworzenie. Brak jednoznacznego czasu => null, nie zastępować czasem commita.
D+R=A+E+F, F<=D, A=sum(quantity*denomination), BigInt pośrednio; sprawdzić safe integer, historyczny nominał, dostępny zapas, rezerwę, limit wpisowego i kolejność operacji. Dowód musi odpowiadać rzeczywistym ruchom; nie inferować kolorów z kwoty ani uruchamiać solvera dla przeszłości. Silnik wyprowadza wpisy z legalnych wzorców 13/15/19; D i F oddzielnie brutto, R i E zgodnie z wzorcem, cashEffectType RECORD_CORRECTION. Brak legalnego wzorca => odmowa.
Batch 66 dodatkowo przechowuje fundingProofs dokładnie zaakceptowanego wejścia i fundingBindings:[{proofIndex:N,fundingId:U}] (puste poza rekonstrukcją). Bijekcja proof/event, indeks od 0, wspólna sessionId, identyczny playerId, typ, kwoty i kolory. Referencje ledger/movement wygenerowane przez silnik, nie UI. Każdy fakt przypisany do rzeczywistych CASH entries wg 64, suma dokładna, przeciwstawne pozycje per właściciel/pula zgodne z 48; nie kompensować brutto. FundingEvent z 48/49/66, provenance RECONSTRUCTED, operationIntentId=null. Batch immutable. Historyczne rekordy i hashe nie modyfikowane; DEC-555 wyklucza adapter dla wcześniejszych niewdrożonych kształtów.

Potwierdzenie DEC-555 z `90842ae` wyklucza obowiązek migracji wcześniejszych projektowanych kształtów v5. Pierwszy kompletny zaakceptowany model stanie się bazą. Nie dopisywać fikcyjnych rekordów migracji ani nie uznawać starych kształtów. [Bramy wersji](61-final-02-root-history-and-backup-contracts.md).

## 2. Unikalność i atomowość
Pod tym samym ROOT CAS i generation/authority sprawdzić receipt przed wykonaniem, następnie istniejące intenty, wszystkie batchy, fundingId, factId, ledger/movement refs, wcześniejsze zamknięcia i aktualne migawki. Kopia tego samego fundingId w migawce nie jest drugim źródłem; różna treść bez legalnego lineage => DATA_INVALID. Nie uznawać równej kwoty za dowód duplikatu ani różnych UUID za dowód odrębności. Niepewność rzeczywistej tożsamości => odmowa. Globalność dotyczy zachowanej gałęzi, nie utraconych danych po restore. Wcześniejszy intent => standard recovery.
Macierz: odrzucone wejście/konflikt CAS/abort => brak skutków; zgodny retry => istniejący receipt; RECORD_COMMITTED => cashReconciliations append batch, ledgerTransactions/Entries, chipMovements, metadata ROOT B/R/T wg 62, audit CASH_MISMATCH_RESOLVED stage RECORD_COMMITTED i jeden STANDARD NON_PHYSICAL receipt, inne obowiązkowe akcje tylko gdy rzeczywiście spełnione warunki. Nie tworzyć intentu, gameRevision, nowego gracza ani fikcyjnego audytu. MISMATCH i blokady pozostają; nowe pełne liczenie gotówki i kolorów po commicie. FINAL_RECONCILED => aktualna obserwacja tej samej generacji, zero różnicy, wyjaśniona przyczyna, kontrola RESOLVED i właściwe ROOT gates, CASH_MISMATCH_RESOLVED oraz CASH_RECONCILIATION_COMPLETED z jedynym receipt wg 64. Nie usuwać innych blokad. Szczegółowe literalne inkrementy i obowiązkowe akcje domenowe dla wszystkich legalnych wzorców wymagają dalszej weryfikacji 41/62/38; nie deklarować zamknięcia.
Projekcja 58/66: oba źródła, zamknięcia REFUND/KEEP dokładnie raz, settlement kopiuje do migawki, statystyki tylko aktualna rewizja, korekta DEC-540. V0–V6 obejmuje proof/binding, referencje, kwoty, kolory, historię i receipt. Backup/restore zachowuje batch i provenance; nie auto-replay.

## 3. FINAL-04 — rachunek
Dla konkretnego wejścia n=liczba proofs, f=liczba faktów, c=sum rzeczywistych niezerowych komórek kolorów, q=liczba references, a=liczba rzeczywistych assignments, t/e/m=liczby wygenerowanych transakcji/entries/movements. n bindings, n FundingEvent, n proofs; dokładnie policzyć pełne tablice wg 65 (2+sum(size)+max(n-1,0)), pełny powiększony cashReconciliation, wszystkie skutki ROOT/audit/receipt i późniejsze kontrole. Nie ograniczać n arbitralnie; c wynika z rzeczywistych proof i zamrożonej wersji. Dla każdej legalnej alternatywy REFUND/KEEP, settlement/cancellation, uwzględnić n dodatkowych źródeł i ich pełne kopie w snapshot/closures. P<=268435456, rekord<=2097152, count<=5000000, depth<=32, NONE B<=201326414 dla PASSWORD; W=216+4ceil((B+16)/3). Osobno quota, staging, rotacja, B/R/T i generation. Brak skończonego obrazu lub nieznany wzorzec => RESTRICTED. Jest to rozszerzenie warunkowego dowodu, nie dowód pełnej enumeracji ani fizycznej quota.

## 4. Inwentaryzacja przekrojowa 19 tabel
Statusy poniżej oznaczają analizę wpływu, nie pełną walidację pól.
| Tabela | Kontrola DEC-553 |
|---|---|
| players | tożsamość |
| accounts | rezerwa i pula |
| games | aktywna sesja |
| gameParticipants | legalny uczestnik |
| gameRevisions | snapshot i lineage |
| ledgerTransactions | legalny wzorzec i brutto |
| ledgerEntries | bilans i przypisania |
| chipSets | zamrożony nominał |
| chipMovements | kolory i rzeczywisty ruch |
| gameDrafts | brak nadpisania szkicu |
| settings | brak zmiany reguł |
| metadata | CAS i gates |
| migrationHistory | zgodna migracja kształtu |
| auditEvents | receipt i stage |
| operationIntents | źródło alternatywne, brak fikcyjnego intentu |
| cashReconciliations | proof/binding/batch, append-only |
| chipInventories | ponowne liczenie |
| backupHistory | pełny obraz i quota |
| deviceTransfers | zachowanie historii i generacji |

## 5. Inwentaryzacja audytu
Odczytano 86 wierszy / 24 typów z 38. Poniżej klasyfikacja wpływu; nie jest to niezależna walidacja wszystkich payloadów, warunków i receipt.
| Typ | Akcja | Kontrola |
|---|---|---|
| DATABASE_INITIALIZED | DATABASE_INITIALIZED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DATABASE_INITIALIZED | OPENING_BALANCE_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_FAILED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SAFETY_STATUS_CHANGED | DATA_INTEGRITY_RESTORED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| SAFETY_STATUS_CHANGED | SAFETY_LOCK_ACTIVATED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| SAFETY_STATUS_CHANGED | SAFETY_LOCK_RESOLVED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| PLAYER_CHANGED | PLAYER_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| PLAYER_CHANGED | PLAYER_RENAMED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| PLAYER_CHANGED | PLAYER_ARCHIVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| PLAYER_CHANGED | PLAYER_REACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_CREATED | SESSION_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_ADDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_ROSTER_CHANGED | SESSION_PLAYER_REMOVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_STARTED | SESSION_STARTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_COUNTING_STARTED | SESSION_COUNTING_STARTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| SESSION_SETTLED | SESSION_SETTLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| SESSION_CANCELLED | SESSION_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_RECORDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| HISTORICAL_GAME_CHANGED | HISTORICAL_GAME_VERIFIED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| FINANCIAL_OPERATION_COMMITTED | BUY_IN_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | REBUY_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | CARRY_IN_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | RESERVE_TRANSFER_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| FINANCIAL_OPERATION_COMMITTED | CASH_WITHDRAWAL_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| FINANCIAL_OPERATION_COMMITTED | REFUND_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| FINANCIAL_OPERATION_COMMITTED | LEDGER_REVERSAL_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_SET_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_SET_VERSION_CREATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_COLOR_ADDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_SET_CHANGED | CHIP_COLOR_ARCHIVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_EXCHANGE_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_ADDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_REMOVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_DISABLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_ENABLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_MISSING | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_STOCK_FOUND | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_MOVEMENT_COMMITTED | CHIP_INVENTORY_ADJUSTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CORRECTION_CHANGED | CORRECTION_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CORRECTION_CHANGED | CORRECTION_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CORRECTION_CHANGED | CORRECTION_COMMITTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| INTENT_STATUS_CHANGED | INTENT_PREPARED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_PHYSICAL_CONFIRMED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_RECOVERY_REQUIRED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| INTENT_STATUS_CHANGED | INTENT_COMMITTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_CANCELLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_RESOLVED_PARTIAL | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| INTENT_STATUS_CHANGED | INTENT_RECOVERY_AUTHORIZED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_OBSERVATION_RECORDED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STEP_PREPARED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STEP_CONFIRMED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_STEP_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RECOVERY_RECORDED | RECOVERY_BLOCKED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_STARTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_COUNT_RECORDED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_MISMATCH_DETECTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_MISMATCH_RESOLVED | RECORD_COMMITTED / FINAL_RECONCILED wg 64 |
| CASH_CONTROL_CHANGED | CASH_SHORTAGE_REPLENISHED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CASH_CONTROL_CHANGED | CASH_RECONCILIATION_COMPLETED | terminalny receipt po liczeniu |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_COUNT_RECORDED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| CHIP_CONTROL_CHANGED | CHIP_MISMATCH_DETECTED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_CONTROL_CHANGED | CHIP_MISMATCH_RESOLVED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| CHIP_CONTROL_CHANGED | CHIP_INVENTORY_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_GENERATED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_EXPORTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_VERIFIED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | BACKUP_FAILED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| BACKUP_STATUS_CHANGED | LOCAL_BACKUP_ROTATED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_FAILED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| RESTORE_STATUS_CHANGED | RESTORE_CANCELLED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| DEVICE_TRANSFER_CHANGED | TRANSFER_LOCKED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | DEVICE_RETIRED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | DEVICE_ACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | TRANSFER_CANCELLED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| DEVICE_TRANSFER_CHANGED | EMERGENCY_TAKEOVER | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| MIGRATION_STATUS_CHANGED | MIGRATION_STARTED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| MIGRATION_STATUS_CHANGED | MIGRATION_COMPLETED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| MIGRATION_STATUS_CHANGED | MIGRATION_FAILED | zależność do sprawdzenia per warunek; nie emitować fikcyjnie |
| APP_VERSION_CHANGED | APP_UPDATE_ACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| APP_VERSION_CHANGED | APP_ROLLBACK_ACTIVATED | bez proponowanej zmiany; pełna walidacja nadal wymagana |
| BUSINESS_SETTING_CHANGED | BUSINESS_SETTING_CHANGED | bez proponowanej zmiany; pełna walidacja nadal wymagana |

## 6. Wynik
GAP-001 OPEN: ścisły projekt wejścia i binding określony; wymaga sprawdzenia wszystkich zależnych typów, migracji i V0–V6. GAP-002 OPEN: macierz główna określona, literalne skutki i audyt per wariant nadal nieudowodnione. GAP-011 OPEN: rachunek parametryczny, brak kompletnego dowodu rodziny i quota. G1 BLOCKED. Brak nowych decyzji biznesowych, tabel, poleceń, akcji i implementacji. Nazwy pól i source MIXED są techniczną propozycją realizacji istniejących wzorców, nie uprawnieniem do nowego finansowania. Nie wykonano testów aplikacji ani pełnej niezależnej kontroli semantycznej.

## 7. Kontrola konkretnej sprzeczności — blokada
38 wymaga BUY_IN_COMMITTED allocationId:U, 58 wymaga rzeczywistego zaakceptowanego planu START, 64 wymaga towarzyszących obowiązkowych akcji domenowych, 553 zabrania fikcyjnych danych i dopuszcza udokumentowane pominięte finansowanie bez intentu. Dla OPENING bez zachowanego allocationId nie można spełnić jednocześnie tych kontraktów. Nie generować fikcyjnej alokacji. Wymaga rozstrzygnięcia czy istniejący CASH_MISMATCH_RESOLVED RECORD_COMMITTED wystarcza jako audyt rekonstrukcji bez BUY_IN_COMMITTED, czy dopuścić odrębny ścisły wariant istniejącej akcji z referencją batch zamiast allocationId, czy ograniczyć rekonstrukcję OPENING do zachowanego planu. Wariant B zatwierdzony przez właściciela; poniższy §8 zastępuje otwarty wybór. GAP-001/002/011 OPEN, G1 BLOCKED. Kontrola dotyczy konkretnego konfliktu, nie pełnej walidacji 19/86/56.


## 8. Rozstrzygnięcie techniczne wariantu B
DEC-553, wariant B zatwierdzony przez właściciela: BUY_IN_COMMITTED ma rozłączny strict payload ORIGINAL (allocationId rzeczywiste, wymagane) albo RECONSTRUCTED (controlId i batchId wymagane, allocationId niedopuszczalne). Oba zachowują session, playerId, fundingId, ledger, chips. RECONSTRUCTED wyłącznie jako towarzysząca akcja RECORD_COMMITTED dla udowodnionego legalnego OPENING aktywnej gry; receipt wyłącznie CASH_MISMATCH_RESOLVED. Brak planu w zachowanej historii nie zwalnia z dowodu legalności pierwotnego finansowania i START; nie tworzyć planu, intentu ani fikcyjnej alokacji, nie autoryzować nowego START ani wydania żetonów. Jeśli nie można wykazać legalności, odmowa. Istniejący intent => recovery. Nie zmieniać liczby nazw akcji.
Pełna walidacja pozostałych schematów i ścieżek nie została wykonana. GAP-001/002/011 OPEN; G1 BLOCKED.

## 9. Bezpośrednia konsolidacja
Zaktualizowano 48 (F i provenance), 58 (unia źródeł), 64 (ścisłe pola batch/input), 60 (rozróżnienie fizycznego OperationPayload od publicznej komendy), 62 (atomowa ścieżka). Kontrola statyczna pięciu asercji: gross field PASS; provenance PASS; projection PASS; batch PASS; input PASS. Nie jest to pełna walidacja semantyczna 19/56/86 ani dowód pojemności. GAP-001/002/011 OPEN, G1 BLOCKED.

## 10. Uzupełnienie FINAL-04
65 §8 zawiera rozszerzoną rodzinę obrazów DEC-553 i obliczone granice PASSWORD oraz tablicy bindings. Dowód warunkowy, nie pełna enumeracja. GAP-001/002/011 OPEN; G1 BLOCKED.
