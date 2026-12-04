# 43 — P1: cztery obszary domknięcia

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
Stan 2026-12-02, baza przeglądu 37c622b489ced94a98454439de0e1d1d6ccea131. Dokumentacja, nie implementacja. DEC-525–535 APPROVED; bez nowych decyzji biznesowych, tabel, poleceń, akcji audytu i test ID. Poniższe kontrakty są technicznym projektem do kontroli, nie dowodem wykonania ani zgodą na zmianę reguł. W razie konfliktu decyzja nadrzędna; nie zamykać GAP bez pełnego kontraktu.

## 1. Przejścia dwóch magazynów i receipt
Rozdzielić commit zmiany danych od potwierdzenia zakończenia protokołu. Nie dodawać fazy do publicznego CommandResult (DEC-528). MAIN_COMMITTED jest wewnętrzną fazą transition, nie wynikiem FINAL. W istniejącym ROOT i local zachować identyczny immutable TransitionBinding={transitionId,kind,commandId,commandKey,commandHash,from,to,sourceBackupId|null,frozenChecksum|null,createdAt}; from/to to ścisły AuthorityContext z 42, z environment TEST/PROD ustalonym i zgodnym z origin. ROOT przechowuje binding i phase PREPARED/MAIN_COMMITTED, local binding i lastCompletedTransitionId wg 42. Nie przechowywać hasła ani zawartości kopii w binding. Każdy etap pod wspólnym Web Lock, z CAS pełnego kontekstu i etapu; identyczny binding jest warunkiem wznowienia. Dla RESTORE targetGeneration zarezerwować przed zmianą i użyć dokładnie raz; po commicie danych nie generować nowej ponownie. Nie przenosić źródłowego lease, fencing ani lokalnych uprawnień z backupu.
| Krok | Trwały zapis | Zachowanie przy awarii |
|---|---|---|
| 1 | ROOT PREPARED z blokadą i nowym fence | Normalne zapisy blokowane; kontynuacja wyłącznie tego binding |
| 2 | local pending z identycznym binding | Wznowienie pod Web Lock; brak normalnych zapisów |
| 3 | Atomowy main commit, MAIN_COMMITTED, blokada, obowiązkowy ślad rzeczywistego skutku | Nie powtarzać main commit; nowe dane nie są jeszcze podstawą zwykłych finansów |
| 4 | local docelowy, lastCompletedTransitionId=transitionId | Wznowić tylko finalizację ROOT |
| 5 | Atomowa finalizacja ROOT po kontroli local, trwałe potwierdzenie zakończenia | Po utracie odpowiedzi odczytać istniejący wynik, nie ponawiać skutku |

RESTORE_COMPLETED z 38 opisuje wymianę bazy i nową generację z blokadą do kontroli; musi być zapisane w kroku 3. DEVICE_RETIRED opisuje zgodność obu magazynów, więc nie może być zapisane jako fakt w kroku 3 przed local. DEVICE_ACTIVATED analogicznie dopiero po zgodności i kontrolach. TRANSFER_LOCKED i TRANSFER_CANCELLED wymagają odrębnej kontroli warunku obowiązkowego zdarzenia. W kroku 5 nie wolno mutować zdarzenia z kroku 3. Rozważany wariant minimalny: receipt skutku main w zdarzeniu obowiązkowym z istniejącą fazą NON_PHYSICAL, z referencją transitionId; końcowy wynik FINAL wyliczany z trwałego dowodu ukończenia tego samego transition, nie z nowego fizycznego skutku. Dla zdarzeń wymagających obu magazynów receipt dopiero w ich obowiązkowym zdarzeniu terminalnym. Ten wariant NIE jest jeszcze kompletny: NON_PHYSICAL nie oznacza obecnie rozpoczętego przejścia, lastCompletedTransitionId zostaje zastąpiony przez kolejne przejście, a znormalizowane receipt historyczne muszą odróżnić ukończenie protokołu od samego main commit. Nie używać FINAL przed końcem i nie dodawać fikcyjnego audytu. Brak trwałego historycznego dowodu finalizacji RESTORE bez zmiany semantyki DEC-525/528 pozostaje blokerem. Rekomendowany kierunek do rozstrzygnięcia: dwa niezmienne ślady w istniejących obowiązkowych akcjach tam, gdzie rzeczywiście istnieją; jeśli brak właściwej akcji terminalnej, rozważyć jawne doprecyzowanie DEC-525/528 zamiast ukrytego wyjątku.
Retry ze starej generacji: nie może autoryzować zapisu w nowej. Wznowienie protokołu jest wyłącznie wewnętrzną operacją pod bieżącą władzą z trwałym binding, nie wykonaniem dawnego publicznego polecenia. Po zakończeniu bezpieczny odczyt wyniku musi rozróżniać oryginalną generację polecenia od generacji commita, wymagać zgodności commandId/key/hash oraz aktualnej autoryzacji; brak dowodu -> odmowa bez ponowienia. Dokładna semantyka takiego odczytu pozostaje do rozstrzygnięcia razem z terminalnym receipt.
Kontrola logiczna: zwykły writer może wygrać przed krokiem 1 (koordynator ponawia CAS), nie po kroku 1. Utrata lease nie jest utratą Web Lock; opóźniony koordynator bez lock nie zapisuje local. Niezgodny binding, brak local lub nierozpoznana para stanów fail closed. Nie jest to formalny dowód ani test.

## 2. Powiązanie obserwacji z zatwierdzonymi skutkami
W istniejącym operationIntents zachować pierwotne obserwacje i obserwacje kroków. Proponowany ścisły techniczny kontrakt SelectedObservation={scope:ORIGINAL{intentId}|STEP{intentId,stepId},observationId}; po jednej wybranej obserwacji dla każdego rzeczywiście wykonanego zakresu, żadnej dla niewykonanego zakresu bez potwierdzenia NONE. Wybrany obraz jawnie potwierdzony przez operatora w istniejącym INTENT_CONFIRM/RECOVERY_STEP_CONFIRM lub RECOVERY_RESOLVE. Zapis RECOVERY_OBSERVE sam nie wybiera ani nie księguje. Jeżeli po wyborze pojawi się sprzeczna obserwacja przed terminalnym commitem, unieważnić możliwość finalizacji, zachować historię i wymagać ponownego potwierdzenia w tej samej procedurze. Po terminalnym commicie nie zmieniać historii zamiaru; stosować istniejącą korektę z 13/19.
ResolutionEvidence={selectedObservations:SelectedObservation[],cashInCents:M,cashOutCents:M,chipMovementIds:U[],ledgerTransactionIds:U[]}. Propozycja osadzenia w istniejącym operationIntents, nie osobny rekord. Tablice ID bez duplikatów, referencje do faktycznego commita zamiaru; cash brutto sumowane wyłącznie z rozłącznych zakresów. Dla każdego zatwierdzonego ruchu wskazać źródło obserwacji poprzez {observationId,observationMovementId}, zgodnie z ilością/kolorem/nominałem/kierunkiem. Jeżeli pojedynczy ruch księgowy agreguje kilka faktów lub jeden fakt wymaga wielu ruchów, użyć ścisłej tablicy {observationId,observationMovementId,quantity:P}; suma przypisań musi być zgodna z ilością ruchu i nie przekraczać ilości faktu. Nie wymuszać fikcyjnego ruchu księgowego dla fizycznego zwrotu kompensującego wcześniejszy skutek; zachować oba fakty brutto i uzgodniony skutek netto zgodnie z 19. Dla gotówki rozdzielić in/out i nie utożsamiać sumy brutto z księgowaniem netto. Nie wymuszać transakcji dla równej wymiany żetonów. Potrzebny jeszcze ścisły kontrakt mapowania kompensacji i finansowania na księgę dla wszystkich typów intent; nie zatwierdzać automatycznego księgowania.
Atomowa finalizacja: CAS intentRevision, ROOT/generacja, aktywny slot i właściwe rewizje; odczyt wybranych faktów; klasyfikacja DEC-535; pełna walidacja domeny; zapis terminalnego zamiaru, evidence, księgi/ruchów i audytu/receipt w jednej transakcji. Identyczny retry nie tworzy drugiego zestawu ruchów. UNKNOWN blokuje. Rozliczenie DEC-111/534 ponownie sprawdza aktualny stan ewidencji per kolor oraz wartość puli, nie same obserwacje.
Przykłady asercji: pomiary 8,9,9 tego samego scope -> wybrany 9, nie 26; wydano 11 zamiast 10 i zwrócono 1 w odrębnym kroku -> brutto 11 wydanych +1 zwrócony, skutek netto 10, nie NONE; identyczny observationId z inną treścią -> konflikt; nieznany krok -> blokada; powtórzenie terminalnego commita -> brak nowych rekordów. Nie są to wykonane testy.

## 3. Bootstrap
Nie tworzyć ROOT automatycznie przy odczycie. Pod Web Lock po jawnym wyborze inicjalizacji sprawdzić wszystkie 19 tabel i local; brak ROOT przy niepustej tabeli = DATA_INVALID. Local wcześniejszej instalacji (w tym RETIRED) nie wolno zastąpić na podstawie pustki main. Pusta nowa instalacja: proponowana sekwencja local PREPARED z installationId, zarezerwowanymi databaseId/generationId i transitionId oraz jawnym INITIALIZE; następnie atomowa inicjalizacja wszystkich wymaganych rekordów main, ROOT MAIN_COMMITTED z blokadą, audyt rzeczywistej inicjalizacji; local docelowy; ROOT finalizacja zgodnie z §1. Nie wykonywać żadnego fizycznego przepływu pieniędzy/żetonów podczas tworzenia stanu otwarcia; wprowadzić faktyczne stany i obowiązkowe kontrole według 21/41. OPENING_BALANCE nie oznacza ponownej wpłaty.
| Main | Local | Dozwolone postępowanie |
|---|---|---|
| Wszystkie tabele puste | brak rekordu | Jawna inicjalizacja/restore pod Web Lock |
| Wszystkie tabele puste | rozpoznany bootstrap PREPARED | Wznowienie po sprawdzeniu identycznego binding i jawnego kontekstu; bez finansów automatycznie |
| Dane z ROOT MAIN_COMMITTED i blokadą | identyczny bootstrap PREPARED | Finalizacja tylko tego przejścia |
| Dane z ROOT MAIN_COMMITTED i blokadą | zgodny local docelowy | Finalizacja ROOT |
| Dane bez ROOT | dowolny | DATA_INVALID |
| Dane z ROOT | brak local | Blokada; nie rekonstruować automatycznie uprawnień |
| Pusty main | local wcześniejszej bazy | Blokada zwykłej inicjalizacji; wyłącznie zatwierdzona procedura odzyskiwania |
| dowolny | niespójny binding | Fail closed |

Wyjątek bootstrap: local powstaje pierwszy, bo ROOT nie istnieje; nie daje prawa do finansów. Nie usuwać znacznika po samym błędzie. Nie inicjalizować na podstawie timeoutu. Restore do pustej instalacji wymaga osobnego binding źródłowego backupu i nowej generacji, bez automatycznej aktywacji; nie tworzyć fikcyjnego salda otwarcia. Dokładny kontrakt trwałego śladu pierwszego etapu, w tym obsługa lokalnego zapisu bez danych main oraz receipt OPENING_BALANCE/INITIALIZE, nadal zależy od §1. Nie traktować utraty obu magazynów jako wykrywalnej: bez zewnętrznego dowodu aplikacja nie odróżni całkowitego skasowania origin od nowej instalacji.

## 4. Schematy zależne i pojemność
Przegląd wszystkich 19 tabel 21/33. Rozdzielić kontrakty trwale serializowane w backupie od przejściowych komunikatów solvera i statystyk. Obowiązujące prymitywy 21/25/28, ścisłe unie i brak dowolnego JSON. Poniższa macierz wskazuje rzeczywiste pozostałe zależności, nie deklaruje pełnego schematu.
| Tabela | Zależność do domknięcia / źródło |
|---|---|
| players | prymitywy, normalizacja i revision 21 |
| accounts | klucz/owner/status 21, typy 13 |
| games | zamrożony ChipSetSnapshot, status/weryfikacja 21/25 |
| gameParticipants | 21/33, pozycje i SELECTED/REMOVED |
| gameRevisions | GameSnapshotV1, FundingEvent, ParticipantResult, GameTotals, GameVerification 25/27/42 |
| ledgerTransactions | typy 13, cashEffectType, klucze i odwrócenia 21 |
| ledgerEntries | ścisłe pozycje 21/13 |
| chipSets | ColorDefinition/StockThreshold 21/25 |
| chipMovements | endpoint, dopuszczalne kierunki i dowody §2/42 |
| gameDrafts | trzy ścisłe szkice, AcceptedAllocation, lastWrite |
| settings | ścisła unia kluczy 40, lastWrite |
| metadata | ROOT, transition, lease, lastWrite, inicjalizacja §1/3 |
| migrationHistory | ścisłe checks/financialComparison i dowód porównania 27E |
| auditEvents | 86 akcji 38, koperta i receipt §1 |
| operationIntents | OperationPayload, plan, observation, steps, evidence §2 |
| cashReconciliations | CashCount, CashObservation, trigger, resolution 19/25/41 |
| chipInventories | InventoryColorCount, obserwacje, przyczyny i rozliczenia 19/25 |
| backupHistory | kontrakt Home 30/33, bez wycofanych hashy |
| deviceTransfers | kontrakt Home 31/33, lokalny stan i kontrola przejścia §1 |

Doprecyzowania wyprowadzone z istniejących kontraktów:
- CashCount ścisła unia TOTAL{totalCents}/DENOMINATIONS{denominations,totalCents}, nominały 41, wszystkie unikalne, suma bezpieczna. CashObservation zachowuje observationId,countedAt,count,expectedCashCents,differenceCents,reason|null; różnica signed, przeliczana z danych, nie z deklaracji UI.
- InventoryColorCount={colorId,available,inGame,disabled,missing}; każda liczba całkowita nieujemna, suma <=100000. InventoryObservation={observationId,chipSetVersionId,countedAt,counts,reason|null}; komplet kolorów właściwej migawki, również zera. Brakujące nie jest domyślną klasyfikacją różnicy.
- AcceptedAllocationV1 allocation jest tablicą {playerId,chips:[{colorId,count}],allocatedCents,unallocatedCents} wg 24/27F; unikalni gracze/kolory, max 12 aktywnych uczestników i 12 aktywnych kolorów, liczby nieujemne, wartości przeliczone, MANUAL nie udaje dowodu solvera. Nieznane typy odrzucić; AV przed akceptacją. Limit 64 KiB dotyczy wejścia/wyniku solvera, nie zakładać automatycznie limitu innych rekordów.
- GameSnapshotV1 zachowuje wszystkie pola 25; flags dokładnie siedem z 27A. W operacyjnym snapshot pełne dane, w historycznym null tylko zgodnie z 25; identyfikatory transakcji i ruchów pochodzą z trwałej ewidencji. FundingEvent zachowuje wszystkie źródłowe pola i referencje; brak pełnego kontraktu fundingu po korekcie i fundingProposals w szkicu, nie uzupełniać fikcyjnymi wartościami. CountingDraft używa FinalCount z 41, rozróżnia nieukończone liczenie i jawne zero; szczegół niepełnej reprezentacji pozostaje otwarty. CorrectionDraft nie pozwala przyjąć gotowych wartości jako dowodu.
- MigrationValidationResult zachowuje porównanie poszczególnych kont, gier, ruchów, rewizji, audytu, zamiarów i uprawnień z 27E, nie tylko sum. Dokładny zamknięty typ checks i financialComparison pozostaje otwarty. SolverProof, objectiveVector, warnings/metrics i katalog statystyk nadal wymagają pełnej inwentaryzacji 23/24/27F; nie udawać, że ograniczenie bajtowe zastępuje walidację.

### Granice pojemności
Dla każdego nowego zobowiązania zbudować osobne hipotetyczne obrazy: PREPARED, PHYSICAL_CONFIRMED, terminalny commit, settlement oraz cancellation z pełną historią i wymaganym audytem. Dla kolejnego kroku recovery dodać jego plan, najgorszą dopuszczoną obserwację, evidence i obowiązkowe terminalne rekordy. Nie sumować alternatywnych obrazów jako jednej bazy; maksimum per limit. Dla tablic referencji rozmiar UUID w JSON to 38 bajtów z cudzysłowami; tablica n>0 zajmuje 39*n+1 bajtów (dla n=0:2). To część rozmiaru rekordu, nie całkowity limit liczby dokupień. Ująć osobno klucze, liczby, teksty, zagnieżdżenie i escaping. Dla hipotetycznego rekordu z k tablicami referencji sprawdzić sumę ich długości z pełną serializacją pozostałych pól <=2097152. Dla całego obrazu sprawdzić 5 mln rekordów, depth32, 256 MiB payload i obudowę NONE/PASSWORD wg 39. Rezerwa techniczna i estymacja quota dodatkowo, nie gwarancja. Brak granicy któregokolwiek obowiązkowego pola -> RESTRICTED przed nowym zobowiązaniem; nie obcinać historii. Nie ma gwarancji zapisania nieskończonej liczby obserwacji ani zachowania danych przez przeglądarkę. GAP-011 wymaga kompletnej specyfikacji przyszłych rekordów, testy limitów pozostają w TEST.

## 5. Wynik kontroli
| GAP | Status | Zrealizowane | Pozostałe warunki |
|---|---|---|---|
| GAP-001 | OPEN | Macierz 19 tabel; zakres/evidence obserwacji; propozycja binding i bootstrap; doprecyzowanie cash/inventory/allocation | Ścisłe zależności tabel, mapowanie kompensacji, końcowy receipt, pełne enum i walidacja |
| GAP-002 | OPEN | Rozdzielenie etapów main/local, reguły wznowienia i terminalnego CAS | Semantyka trwałego dowodu finalizacji i retry po zmianie generacji; pełne pokrycie warunkowych zapisów |
| GAP-011 | OPEN | Warunki bootstrap, model obrazów i dokładna długość tablic UUID | Pełne granice przyszłych rekordów; domknięcie bootstrap i terminalnego receipt |

Historyczny bloker wyboru wariantu rozwiązano później przez DEC-536 (zob. §6). Pozostałe elementy traktować jako techniczne projekty; nie rozstrzygać nowych reguł finansowych bez zgody. Zachowano 535 wpisów decyzji, 19 tabel, 56 poleceń, 24 typy/86 akcji audytu, 596 aktywnych ID i 28 obowiązkowych wariantów. Bez kodu, bez wykonania testów. G1 BLOCKED.

## 6. DEC-536 — zatwierdzone 2026-12-02
Wariant D, doprecyzowanie DEC-525/528: dla istniejących przejść ROOT/LOCAL dopuszcza się dwa powiązane, niezmienne potwierdzenia etapowe w auditEvents. Pierwsze atomowo z trwałym skutkiem głównej operacji, drugie atomowo z finalizacją protokołu po potwierdzeniu zgodności obu magazynów. Powiązanie przez TransitionBinding, transitionId, identyfikator i hash pierwotnego polecenia oraz kontekst generacji. MAIN_COMMITTED pozostaje etapem wewnętrznym, FINAL wyłącznie po wszystkich wymaganych etapach. Ponowienie nie może powtórzyć skutku main; wznowienie pod aktualnymi uprawnieniami, Web Locks, CAS, fencing i trwałymi blokadami. Niezmienność audytu i dotychczasowe zasady idempotencji pozostałych operacji zachowane. Bez nowych tabel, publicznych poleceń, typów audytu i funkcjonalności. Dopuszczalne doprecyzowanie istniejących akcji audytu o rzeczywisty etap, bez fikcyjnego zdarzenia i bez zmiany znaczenia historycznych danych.

### 6.1. Kontrakt techniczny i indeksy
Proponowana rozłączna unia receipt: STANDARD wg 42 §1/12.2, TRANSITION z commandId,commandKey,commandHash,transitionId,transitionStage:MAIN_COMMITTED|FINAL,requestGenerationId:U|null,committedGenerationId:U,businessRevision:R,technicalRevision:R,recoveryRevision:R,committedAt:UTC. requestGenerationId=null wyłącznie dla rzeczywiście nowej instalacji bez poprzedniego ROOT, nie dla utraconego kontekstu. committedGenerationId zgodny z kopertą zdarzenia i trwałym commitem. MAIN_COMMITTED oraz FINAL mają ten sam binding i identyczną tożsamość polecenia; FINAL wskazuje istniejący receipt main tego przejścia. Nie zmieniać publicznej unii faz DEC-528. Standardowy indeks sparse [dataGenerationId+commandKey] musi obejmować wyłącznie standardowe receipt (osobne pola indeksowe, nie indeksować wspólnego commandKey obu etapów). Dla TRANSITION unikalny sparse [transitionId+transitionStage]; dodatkowy unikalny indeks tożsamości żądania w receipt MAIN_COMMITTED, obejmujący instalację i generację żądania oraz commandKey (dla bootstrapu jawny techniczny zakres bez null w kluczu indeksu). FINAL nie zajmuje ponownie tego klucza. Kontrola tożsamości i lookup pod Web Lock przed rezerwacją nowego transitionId; sprawdzenie istniejącego pending binding; nie dopuścić innego transitionId dla tego samego polecenia. Dokładne nazwy pól indeksowych i sposób kodowania bootstrapu wymagają kontroli z fizycznym schematem. Nie obiecywać historycznego wyniku po zastąpieniu historii inną kopią; stary kontekst nie uprawnia do zapisu.

### 6.2. Kandydaci istniejących akcji audytu
| Przejście | MAIN_COMMITTED (rzeczywisty fakt) | FINAL (rzeczywisty fakt) |
|---|---|---|
| INITIALIZE | OPENING_BALANCE_COMMITTED | DATABASE_INITIALIZED |
| RESTORE | RESTORE_COMPLETED z etapem wymiany i blokadą | RESTORE_COMPLETED z etapem finalizacji protokołu |
| TRANSFER_LOCK | TRANSFER_LOCKED z etapem main | TRANSFER_LOCKED z etapem zgodności ROOT/local |
| RETIRE | DEVICE_RETIRED z etapem main, bez deklaracji obu magazynów | DEVICE_RETIRED z etapem zgodności obu magazynów |
| TRANSFER_CANCEL | TRANSFER_CANCELLED z etapem main | TRANSFER_CANCELLED z etapem finalizacji |
| ACTIVATE | DEVICE_ACTIVATED z etapem main, bez zezwolenia na finanse | DEVICE_ACTIVATED z etapem zgodności obu magazynów |
| EMERGENCY | EMERGENCY_TAKEOVER z etapem main | EMERGENCY_TAKEOVER z etapem finalizacji |

To kandydaci do ścisłej unii payloadów, nie potwierdzenie kompletności. Jeżeli nazwa lub dotychczasowy warunek akcji nie pozwala prawdziwie opisać wcześniejszego etapu, wymagane jest jawne etapowe doprecyzowanie warunku i odczytu, bez udawania terminalnego skutku. INITIALIZE nie może deklarować zakończenia przed spełnieniem obowiązkowych kontroli. FINAL nie oznacza ACTIVE: RESTORE/EMERGENCY mogą pozostawać RECOVERY_PENDING. Zwykłe finanse dopiero przy zgodności kontekstu, braku pending transition i spełnieniu warunków domeny. Nie dodano nowych nazw akcji/typów. Liczba 86 istniejących nazw akcji zachowana, lecz ścisłe warianty etapowe wymagają uzupełnienia. Przegląd wszystkich warunków, payloadów i mapowania odpowiedzi pozostaje do wykonania. GAP-001/002/011 OPEN, G1 BLOCKED; bez implementacji i testów.

## 7. Kontrola po zatwierdzeniu DEC-536
Aktualne doprecyzowanie [44](44-p1-staged-receipts-and-validation.md), z konkretnymi indeksami i warunkami etapów. Otwarty kontrakt importu transferowego, wynik nieterminalny, bootstrap pre-main i zależności. Nie uznawać poprzedniego wariantu NON_PHYSICAL za obowiązujący dla nieukończonego przejścia.
