# DEV-04-CLOSE-R1 — decyzje i schematy

Punkt wejścia `513d30c`, PR #5 na `codex/dev-04`. Obowiązują DEC-578–581. Odbiór **PARTIAL** z powodu nierozstrzygniętego wyjścia uczestnika, który utracił wszystkie żetony. Nie jest to przeszkoda dla legalnego standardowego rozliczenia gry. [Zadanie](../../tasks/DEV-04-SIMPLIFY-01-CLOSE-R1.md) · [DEC-581](../89-dec-581-participant-exit.md)

## Routing i stan uczestników

Pod lock/CAS odczytać bieżący stan sesji IN_PROGRESS, zamrożony zestaw, dokładne ilości puli per kolor i aktywny skład. Aktywny oznacza SELECTED w trwającej grze bez terminalnego wyjścia. Nie wyprowadzać aktywności z salda, wkładu ani liczby posiadanych żetonów. Własność, zgoda i przy pełnym zwrocie kompletność to jawne deklaracje operatora. Brak śledzenia posiadania per gracz.

| Żądanie lub zdarzenie | Dyspozycja |
|---|---|
| Dodatni zwrot częściowy, pula po planie dodatnia | CHIP_REDEMPTION. Uczestnik pozostaje SELECTED także przy dwóch aktywnych. |
| Pełny zwrot, minimum trzech aktywnych, pula po planie dodatnia | CHIP_REDEMPTION. Terminalny pełny skutek zapisuje EXITED atomowo z dowodem zwrotu i receiptem. |
| Pełny zwrot przy dwóch aktywnych | Skierować do istniejącego COUNTING_START i GAME_SETTLEMENT przed PREPARED indywidualnego zwrotu. |
| Plan zwraca ostatnie żetony całej puli | Standardowe GAME_SETTLEMENT, także przy deklaracji częściowego zwrotu. Ponowne aktualne liczenie i CAS. |
| Żądanie sprzeczne z puli per kolor, ujemne, zerowe albo niezwiązane z aktywnym graczem | Odmowa przed planem. Sam zerowy stan gracza nie ustala wyjścia. |
| Recovery legalnego planu pełnego, potwierdzony tylko właściwy podzbiór | Dodatni terminalny PARTIAL księguje wyłącznie dowiedziony podzbiór i nie zmienia SELECTED. Legalne dokończenie wszystkich zakresów w tym samym intencie może zakończyć udział. |
| NONE lub skutek w całości skompensowany | Bez zwrotu netto, EXITED i triggera backupu. UNKNOWN blokuje. |

Routing nie tworzy indywidualnego intentu, receipt sukcesu ani wpisu RESERVE_TRANSFER. Istniejące polecenia liczenia i rozliczenia mają własne CAS, autoryzację i receipt. Kwalifikacja na odczytanym stanie wskazuje istniejącą ścieżkę standardową. Dispatcher niezależnie ponawia predykat przy próbie indywidualnego zapisu i odmawia przez istniejącą kopertę walidacji lub konfliktu CAS. Bez nowego polecenia, kodu błędu ani akcji audytu. Bez ponownego użycia poprzedniego FULL przy nowym planie. Przy standardowym settlement ostatni zwrot jest częścią wyniku końcowego, a nie odrębnym redemption. [88](../88-dec-580-chip-redemption.md) · [89](../89-dec-581-participant-exit.md)

Po EXITED odrzucić ponowne dołączenie, REBUY, CHIP_EXCHANGE, CHIP_REDEMPTION oraz inne komendy wymagające SELECTED. SESSION_PLAYER_REMOVE zachowuje dotychczasowe zastosowanie w przygotowaniu i nie anuluje wyjścia. COUNTING_START i DRAFT_SAVE_COUNTING przyjmują aktualny pełny skład SELECTED, bez deklarowania żetonów za EXITED. COUNTING_RETURN_TO_PLAY nie reaktywuje EXITED i zachowuje dotychczasowe wymogi unieważnienia liczenia. Ścieżka pozostaje pod kontrolą istniejącej blokady nierozliczonego intentu. Przy końcowym liczeniu aktywny może mieć zero żetonów, natomiast migawka obejmuje wszystkich uczestników gry z zachowaniem historii.

## Osiągalność zerowej puli

Dla legalnego aktywnego obrazu niech P oznacza saldo puli, V sumę wartości żetonów per kolor, a A liczbę aktywnych. Po SESSION_START P=V>0 i A≥2, ponieważ skład ma dodatnie skuteczne finansowanie. Zera w PREPARATION i w zamkniętym obrazie pozostają legalne.

| Ścieżka | Niezmiennik aktywnego lub terminalnego obrazu |
|---|---|
| BUY_IN, START, REBUY | START wymaga dodatniego skutecznego finansowania i zgodności puli z kolorami. Dodatni REBUY zwiększa P i V, a brak skutku ich nie zmienia. |
| CHIP_EXCHANGE, kontrole i ruchy kasetki | Legalna wymiana zachowuje wartość. Kontrola liczy i blokuje przy rozbieżności. Nie ma legalnego odpisu puli przez zmianę stock. |
| Indywidualny CHIP_REDEMPTION | Plan X spełnia 0<X<P. Rzeczywisty legalny skutek S w recovery spełnia 0≤S≤X, więc P−S>0. Przy pełnym wyjściu A≥3 w chwili P, po F A≥2. |
| PARTIAL, kroki recovery i kompensacja | Ten sam intent i rozłączne zakresy. Dokończenie nie omija granicy X, kompensacja zmniejsza skutek netto. UNKNOWN lub nadmiar przekraczający plan pozostaje w recovery i nie uzyskuje dodatniego terminalnego zapisu. Reale fizyczne zero przy rozbieżności nadal może wystąpić i wymaga wyjaśnienia, bez deklarowania zamkniętego salda. |
| GAME_SETTLEMENT | Legalnie zużywa pozostałe P i oddaje każdy kolor. Terminalne P=V=0 ma stan COMPLETED, także gdy ostatnie żetony skierowano do rozliczenia. |
| GAME_CANCELLATION | Wcześniejszy dodatni zwrot blokuje anulowanie. Legalne anulowanie zamyka pulę i usuwa aktywną sesję w jednym commicie. |
| Restart, konkurencja, restore | Wyłączny slot i CAS uniemożliwiają dwóm planom zużycie tej samej puli. Retry zwraca istniejący receipt. Stabilna kopia ma być sprawdzona z ledgerem, statusem i dowodami. Odtworzony rzekomo aktywny obraz P=0 nie uzyskuje autoryzacji przez specjalny settlement. Odróżnić fizyczne zero podczas otwartego recovery od stabilnego obrazu. |

Wniosek projektowy: osobna gałąź zerowego GAME_SETTLEMENT z wcześniejszego CLOSE nie jest potrzebna dla legalnych, stabilnych stanów według DEC-581. Jej poprzedni bloker zastąpiono analizą osiągalności. Gdy zwrot nieprzewidzianych ostatnich żetonów faktycznie wyprzedził routing, pozostaje istniejąca blokada i rzeczywiste ustalenie skutków. Nie przyjmować terminalnego zwrotu poza ograniczeniem planu i nie fabrykować nowej recepty rozliczenia. To analiza kontraktu, nie dowód wykonania handlera lub restore. [89](../89-dec-581-participant-exit.md) · [Ścieżki bazowe](../../app/game/operations.ts) · [Recovery](../../app/game/recovery.ts)

## Dokładna projekcja docelowa do odbioru

Notacja U, P, M, N, S, H i UTC zachowuje bieżące znaczenie w grafie. Nowe obiekty i gałęzie unii są ścisłe i odrzucają dodatkowe pola. Zmiany dotyczą tylko przyszłego grafu, z zachowaniem odmowy nieobsługiwanej wersji bez resetu wg DEC-555. Właściciel potwierdził brak wymagających migracji danych użytkowych v5; inspekcji urządzeń nie wykonywano.

| Element | Docelowa projekcja oraz walidacja semantyczna |
|---|---|
| gameParticipants | Zachować wspólne id, gameId, playerId, playerNameSnapshot, position, createdAt, indeksy i klucze. Trzecia gałąź status=EXITED z removedAt=null, exitedAt:UTC, exitOperationIntentId:U. SELECTED i REMOVED zachowują odpowiednio removedAt=null i removedAt:UTC, bez pól wyjścia. Referencja EXITED musi wskazywać jeden terminalny pełny efekt tego gracza i sesji. |
| Command_CHIP_REDEMPTION | type literal CHIP_REDEMPTION, sessionId:U, playerId:U, returnMode enum PARTIAL/FULL, playerConsentConfirmed literal true, returnedChips niepusta lista ścisłych {colorId:U, quantity:P}, unikalny kolor. FULL jest deklaracją zwrotu wszystkich własnych żetonów, PARTIAL deklaruje pozostawienie części. Brak ilości pieniężnej w publicznym wejściu. |
| OperationPayload i OperationType | Jeden wariant kind CHIP_REDEMPTION z tymi samymi danymi domenowymi, chipSetVersionId:U i planData:CommonPlan. Immutable scope, hash, zaplanowane ruchy, plan puli i niezmienny returnMode. PREPARED tylko przy 0<X<P oraz FULL tylko przy A≥3. Krok recovery dziedziczy właściciela, sesję, tryb i granicę planu. |
| OperationIntent / RedemptionEventV1 | Dodać nullable terminalRedemption. Dodatni fakt: operationIntentId:U jako trwała tożsamość, sessionId:U, playerId:U, chipSetVersionId:U, returnMode:PARTIAL/FULL z planu, participationEnded:boolean, amountCents:P, returnedChips jak wyżej, transactionIds:U[] dokładnie jeden, movementIds:U[] niepuste i unikalne, confirmedAt:UTC oraz playerConsentConfirmed literal true. participationEnded=true tylko dla planu FULL i pełnego zatwierdzonego skutku wszystkich zakresów. PARTIAL po planie FULL ma false. NULL przed F, przy cancel i przy innych typach. |
| ChipMovementType / LedgerTransactionType | Dodać CHIP_REDEMPTION_RETURN z krawędzią IN_GAME→AVAILABLE, ilościami z terminalnych dowodów i referencjami do transakcji oraz intentu. Użyć istniejącego RESERVE_TRANSFER, bez nowego typu. Wn GAME_POOL sesji, Ma PLAYER_RESERVE gracza i CASH bez zmian. |
| Audit i receipt | Dodać CHIP_REDEMPTION_COMMITTED w istniejącym AuditType FINANCIAL_OPERATION_COMMITTED, tej samej rodzinie co RESERVE_TRANSFER_COMMITTED i REBUY_COMMITTED według 38. Payload: literal action, redemption:RedemptionEventV1. Towarzyszące zdarzenie bez drugiego receipt. Jedyny terminalny receipt istniejącej akcji INTENT_COMMITTED lub INTENT_RESOLVED_PARTIAL w F. Routing do settlement bez receipt sukcesu CHIP_REDEMPTION. |
| GameSnapshotV1 | OPERATIONAL dodać redemptions:RedemptionEventV1[] unikalne po operationIntentId. OperationalParticipant dodać participation jako rozłączną unię {status:ACTIVE_AT_SETTLEMENT} i {status:EXITED, exitedAt:UTC, exitOperationIntentId:U}. Dodać redemptionCount:N, redemptionValueCents:M, netContributionCents:S dla gracza oraz sumy w OperationalTotals; nie zmieniać totalContributionCents. EXITED ma finalChips komplet zer aktywnych kolorów i finalValueCents=0. Wynik = finalValue + zwroty − wkład brutto, suma zero. Historyczne dane zachowują dotychczasową osobną gałąź bez imputacji zwrotów. |
| Potwierdzenie DEC-579 | Command_INTENT_CONFIRM i Command_RECOVERY_STEP_CONFIRM otrzymują wariant PLAN_CONFIRMED w istniejącym polu observation według raportu CLOSE. Zachować PhysicalObservationInput, PhysicalObservation, ResolutionEvidence i RecoveryStep dla trwałego zapisu oraz szczegółowych danych brutto. Hash kroku zachowuje PL5:RECOVERY_STEP_PLAN:1. |
| Korekta DEC-578 | Tylko METADATA_ONLY z pustymi tablicami participants i funding. W gameRevisions metadane kopiują redemptions, participation, niezmienne wartości finansowe, referencje oraz wyniki. Klasyfikacja starszych kształtów jako dowody historyczne nie uprawnia do ich przyjęcia jako nowych zapisów. |

Otwarta kwestia kontraktowa: brak pozytywnej ścieżki deklaratywnego wyjścia bez żetonów, ponieważ zatwierdzona operacja wymaga dodatniego zwrotu, a naturalna utrata nie kończy udziału. Zachować SELECTED i możliwość normalnego liczenia do decyzji właściciela.

W 02 zmiany źródłowe obejmą tools/spec-validation/{operations,schemas,contracts,audit}.py i odpowiednie definicje poleceń, a `scripts/generate-contracts.mjs` zachowa istniejące generowanie ścisłych unii. Przeglądy handlerów obejmują app/game/{sessions,operations,recovery,terminal,closures,revisions,physical,capacity,index}.ts, księgę i projekcje oraz storage/internal/{financial,writer}.ts. Obecne 369 definicji, aktywne JSON, generator i kod pozostają na bazowym SHA. Docelowy przyrost publiczny to jedno polecenie i jedna akcja, bez tabel, 19/56/86.

## Dowody i odtworzenie

CLOSE-R1 planuje R01–R06 w powiązaniu z U01–U05 i P01–P08. Historyczny katalog pozostaje punktem odniesienia: 735 wykonań, 30 scenariuszy, 17 regresji v4 i 244 wcześniejsze testy aplikacji. Testy wykonawcze i fixtures pozostają bez zmian. Pokrycie testów, fixtures i przegląd plików należą do kolejnych odrębnie odbieranych etapów, poza R1. Macierz nie podnosi semanticVerified ani statusów GAP.

Awaria CI przed poprawką wynika z listy zatwierdzonych przyrostów po G1 zakończonej na DEC-580 oraz brakującego nowego wiersza w macierzy. Lekka kontrola zachowuje dotychczasowe sprawdzenie hashy i zgodności inwentarzy; pełny przebieg pozostaje w istniejącym CI.

```bash
python tools/spec-validation/validate.py --check-catalog
git diff --name-only 513d30c..HEAD
```

## Liczniki R1

| Obszar | Identyfikatory | BLOCKED przed → po | Dyspozycje po |
|---|---:|---:|---|
| Decyzje | 581 | 65 → 0 | 54 HISTORICAL, 401 KEEP, 124 RESTRICT, 2 SUPERSEDED |
| Definicje | 369 | 11 → 0 | 314 KEEP, 55 RESTRICT |

Rozstrzygnięcie katalogu decyzji i definicji nie zastępuje otwartego rozstrzygnięcia biznesowego EXIT_WITHOUT_CHIPS. Zachowano pozostałe blokery przeglądu katalogu testów i plików poza R1.
