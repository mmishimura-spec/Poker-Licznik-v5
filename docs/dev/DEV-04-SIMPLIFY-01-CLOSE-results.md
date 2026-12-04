# DEV-04-SIMPLIFY-01-CLOSE — DEC-578–580

Baza PR #5 to `58b490e`. Status **PARTIAL**. Ten etap dokumentuje kontrakty i warunki odbioru. Obecny graf zachowuje 19 tabel, 55 poleceń, 85 akcji. Docelowy graf po odbiorze implementacji obejmie 19 tabel, 56 poleceń i 86 akcji. Historyczne wyniki obejmują 735 wykonań, a katalog pozostaje przy 30 scenariuszach i 17 regresjach v4. [Zadanie](../../tasks/DEV-04-SIMPLIFY-01-CLOSE.md) · [Macierz](../traceability/dec-578-impact.json)

## CLOSE-01 i CLOSE-02 — kontrakty

**DEC-578.** Potwierdzenie właściciela zamyka bramę danych dla projektowania. Nie przeprowadzano inspekcji urządzeń. Bez adapterów, fikcyjnych migracji i automatycznego resetu. W nowym formacie nieobsługiwane wejścia i rekordy kończą się kontrolowaną odmową zgodnie z DEC-555. Historyczne dowody i schemat z bieżącego commita zachować jako samodzielny punkt odtworzenia. Docelowy publiczny zapis korekty ograniczyć do trybu METADATA_ONLY i pustych participants/funding. Zachować datę, reason, CAS, powiązanie poprzedniej rewizji, audyt i receipt. Finansowy fragment migawki, również nowe zwroty, przepisać bez różnic. CR05/06 nie tworzą napraw historycznych. CR03/04 tylko legalne recovery, CR08/09 oraz EMERGENCY zachowują wcześniejsze ograniczenia. [86](../86-dec-578-active-contract.md)

**DEC-579.** W istniejącym polu `observation` obu poleceń potwierdzenia dodać rozłączny ścisły wariant `{kind:"PLAN_CONFIRMED", observationId:U, planHash:H, confirmedByOperator:true}`. Dotychczasowy szczegółowy kształt zachować w osobnej gałęzi unii, bez zmian dla RECOVERY_OBSERVE. ORIGINAL wiąże istniejący `OperationIntent.planHash`; dla STEP zastosować `hashDomain("RECOVERY_STEP_PLAN", {intentId, stepId, plannedEffect})`, czyli SHA-256 z UTF-8 prefiksu `PL5:RECOVERY_STEP_PLAN:1\n` i istniejącej kanonizacji JSON. Hash nadrzędny pozostaje OPERATION_PLAN. Powiązać hash kroku z instrukcją wydaną po trwałym PREPARED, a nie z samą kopertą UI. Receipt lookup przed CAS, świeże uprawnienia, generacja i stan zakresu przed potwierdzeniem. Wygenerować trwałe ruchy z niezmienionego planu i identyfikatory przypisane każdemu ruchowi, utrwalone raz wraz z obserwacją. Retry zwraca ten sam receipt i obserwację. `observedAt` oznacza czas deklaracji, bez wymyślania czasu fizycznego. Szczegółowa obserwacja brutto zasila istniejące ResolutionEvidence. Potwierdzenie nie księguje i nie nadpisuje wcześniejszych obserwacji. [87](../87-dec-579-plan-confirmation.md) · [Implementacja hashDomain](../../app/game/context.ts)

**DEC-580.** Wejście CHIP_REDEMPTION przyjmuje sessionId, playerId, returnedChips i playerConsentConfirmed literal true. Używać niepustej unii ilości dodatnich safe integer, jeden colorId na listę, kontrola per kolor wobec sessionCount z zamrożonej wersji i wartość wyprowadzona przez BigInt. Zarezerwować pojemność przed PREPARED. Dopuszczalny uczestnik SELECTED w IN_PROGRESS i rezerwa tego samego uczestnika. PARTIAL księguje wyłącznie określone dodatnie fakty jednego intentu, FULL używa potwierdzenia z 87, UNKNOWN blokuje. NONE i pełna legalna kompensacja nie tworzą faktu ani triggera backupu. Zgoda odnosi się do tego samego gracza i zakresu; nadmiar lub obcy kolor wymaga dozwolonego recovery albo odmowy.

**RESERVE_TRANSFER jest zgodny z istniejącym wzorcem kierunkowym.** Validator dopuszcza Wn GAME_POOL / Ma PLAYER_RESERVE, a `reserveTransfer(pool,reserve,amount)` buduje dokładnie te dwie pozycje. Należy zaostrzyć powiązanie dla tej operacji: jedna transakcja, cashEffectType NONE, ta sama sesja, właściciel rezerwy zgodny z intentem, wszystkie ruchy CHIP_REDEMPTION_RETURN z IN_GAME do AVAILABLE. Nie interpretować każdego RESERVE_TRANSFER jako zwrotu. [Księga](../../app/finance/ledger.ts) · [88](../88-dec-580-chip-redemption.md)

**Zerowa pula.** Samo wcześniejsze zakończenie przez standardowe rozliczenie jest zgodne z DEC-580. `settlementCounts` potrafi porównać komplet zerowych liczeń z zerową pulą i ewidencją. Aktualny `GAME_SETTLEMENT` jednak zawsze wywołuje `transaction`, która wymaga co najmniej dwóch linii. Dla zera `settle` zwraca pustą listę, a `prepare` odrzuca pusty plan fizyczny. Docelowa dyspozycja techniczna do odbioru właściciela to atomowa gałąź bez fizycznego skutku istniejącego GAME_SETTLEMENT po aktualnym liczeniu i pełnym sprawdzeniu kolorów, bez intentu, z pustymi listami zapisów, zamknięciem puli, migawką, audytem i receipt FINAL. **BLOCKED** dla tej gałęzi, dopóki nie zostanie rozstrzygnięte dokładne powiązanie istniejącego SESSION_SETTLED z receipt bez INTENT_COMMITTED. Zerowy ledger i fikcyjne ruchy nie są rozwiązaniem. [Handler](../../app/game/operations.ts) · [Plan fizyczny](../../app/game/physical.ts)

### Plan docelowej projekcji

| Warstwa | Definicje i punkty wykonania po odbiorze |
|---|---|
| Kontrakty, JSON, Zod | W źródłach `tools/spec-validation/{operations,schemas,contracts}.py` i istniejącej macierzy poleceń dodać Command_CHIP_REDEMPTION i warianty OperationType/OperationPayload, ChipMovementType, AuditPayload i Audit_CHIP_REDEMPTION_COMMITTED w istniejącym AuditType. Przeliczyć CommandPayload i OrdinaryCommandPayload, unie schematów tabel i indeksów. Generator `scripts/generate-contracts.mjs` musi wygenerować Zod z tego samego źródła i zachować ścisłą rozłączność. Druga gałąź confirmation wyłącznie w dwóch komendach. Definicje PhysicalObservation, ResolutionEvidence i RecoveryStep zachowują shape. |
| Tożsamość | Jeden dodatni terminalny zwrot na intent, więc redemptionId równy intentId. Ścisły RedemptionEventV1 zawiera sessionId, playerId, amountCents, returnedChips, chipSetVersionId, operationIntentId, transactionIds, movementIds, confirmedAt, literalną zgodę. Pole nullable dla intentów bez dodatniego efektu. Audyt i migawka są projekcjami zgodnymi z intentem, liczyć przez klucz intentu, bez przypisania do fundingId i bez nowego konta. |
| Dispatcher i recovery | `app/game/index.ts`, `operations.ts`, `physical.ts`, `recovery.ts`, `terminal.ts`, `capacity.ts`. Wpiąć regułę, autoryzację, preflight bieżącego planu i warianty FULL, PARTIAL, NONE, UNKNOWN. W F walidować przed atomowym zapisem z audytem i historycznym receipt. Zmiany `controls.ts` i `cash-correction.ts` ograniczyć do bram 578, bez usuwania technicznego recovery i rzeczywistych kontroli. |
| Saldo i statystyki | `app/finance/{ledger,chips,funding}.ts`, `app/storage/internal/financial.ts`, `app/game/{terminal,revisions}.ts`. Pula = wkład brutto minus zwroty. Uczestnik: redemptionCount:N, redemptionValueCents:M, netContributionCents:S = wkład brutto minus zwroty. Wynik = końcowe żetony minus wkład netto. Sumy w GameTotals i lista faktów w migawce, hash obejmuje nowe pola. Zachować brutto w totalContributionCents. Historyczne snapshoty bez informacji zachowują nieznane wartości wg źródłowego kontraktu. |
| Anulowanie i kopie | `app/game/closures.ts` sprawdza dowolny dodatni terminalny fakt sesji przed PREPARED także po rebuys. Zero netto nie blokuje. Rozliczenie usuwa z puli tylko pozostałe żetony. Trigger AUTO po dodatnim FULL lub PARTIAL, bez zmiany chronionej kopii i polityki 3+1+2. Ponowienie receipt nie generuje drugiej kopii. DEV-05 rewaliduje fakty i blokadę po restore. |

Przykład niezależnej arytmetyki: A i B wnieśli po 200. A zwraca 150, następnie wydaje 100 z rezerwy, później zwraca 200. Suma wejść wynosi 500, zwroty 350, pula 150. A ma wkład netto −50, B 200. Jeżeli pozostałe liczenie przypisuje 150 B, wyniki to A +50 i B −50. Gotówka pozostaje stała. Nominał 50 pozwala niezależnie porównać kolejno 8, 5, 7 i 3 żetony w puli. Przykład jest oracle projektowym, bez wykonanej implementacji.

## CLOSE-03 — wspólne dowody

Macierz zawiera 19 kryteriów U/P/R, z odnośnikami do istniejących scenariuszy i wybranych wykonawczych prób. S08 i S14 współdzielą ochronę metadanych i odmowy. G05/G06 oraz RF-REC współdzielą zakresy i skutki brutto, restart, UNKNOWN i kompensację z U03, P03–05 i R04. G02/G04/G07 oraz RF-FIN i RF-CHIP dostarczają podstawy oracle P07/R01/R02. G08 i RF-CAN zachowują legalne anulowania i dostarczą odmowę R03. G10/G11 i istniejące próby audytu, Web Locks i fault injection współdzielą U05/P06/R05/R06. Dowód po restore pozostaje przypisany DEV-05. Próby dodatniej historycznej korekty zachować historycznie i przekierować ich asercje bezpieczeństwa do U01/U02. Brak nowych modeli i zmian istniejących prób.

## CLOSE-04 i CLOSE-05 — stan odbioru

| Obszar | Inwentarz | BLOCKED przed → po |
|---|---:|---:|
| Decyzje | 580 | 66 → 65 |
| Schemat | 369 obecnych definicji | 20 → 11 |
| Testy katalogowe | 621 | 482 → 482 |
| Fixtures | 197 | 93 → 93 |
| Pliki | 269 | 180 → 172 |
| Historyczne wykonania / testy aplikacji | 735 / 244 | Zachowane |

Zależności główne 578–580 otrzymały powiązania, natomiast indywidualna semantyczna kontrola pozostałych wierszy nadal jest otwarta. Kryterium zero nie zostało spełnione. Ustalono źródło dokumentowe dla planu zmian i potwierdzono brak zmian aktywnych norm wykonywalnych. Miarą sukcesu etapu nie jest sam komplet identyfikatorów.

Odtworzenie lekkiej kontroli:
```bash
python tools/spec-validation/validate.py --check-catalog
git diff --name-only 58b490e..HEAD
```

Błąd evidence na bazie wynikał z jawnego rejestru przyrostów po G1 zakończonego na 578 i brakujących wierszy 579–580 w macierzy. Po ujednoliceniu checker nadal waliduje historyczne skróty, rejestr i indeks decyzji, zgodność inwentarzy, wyniki 735 przypadków oraz referencje wszystkich kryteriów do obowiązujących scenariuszy. Lokalnie wykonano wyłącznie lekką kontrolę. Pełny przebieg jest uruchamiany przez istniejącą regułę CI dla zmienionego checkera.
