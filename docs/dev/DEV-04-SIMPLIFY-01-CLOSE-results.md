# DEV-04-SIMPLIFY-01-CLOSE — końcowy przegląd DEC-578–582

Baza PR #5: `6d1b902c6052c860cf73464566c957f41bf549a3`. Przegląd kontraktowy zakończony bez otwartych blokerów. Wynik **PASS wymaga SUCCESS wszystkich kontroli GitHub Actions dla commita odbiorowego** oraz pozostawia decyzję o rozpoczęciu implementacji właścicielowi. [Zadanie R4](../../tasks/DEV-04-SIMPLIFY-01-CLOSE-R4.md) · [Macierz](../traceability/dec-578-impact.json)

## Rozstrzygnięcie blokera

`INDIVIDUAL_SEMANTIC_REVIEW` powstał jako zbiorczy wpis dla nieukończonych klasyfikacji, a nie odrębna reguła biznesowa. Poniższe zaakceptowane wyniki rozstrzygają jego zakres. R4 porównał je z indywidualnymi wpisami, sprawdził identyfikatory, klasyfikacje, źródła i spójność przekazania do implementacji. Macierz zachowuje identyfikator blokera i dowody rozstrzygnięcia w `r4Projection.resolvedReview`.

| Zakres | Początkowo nierozstrzygnięte | Po R4 | Dowód rozstrzygnięcia |
|---|---:|---:|---|
| 582 decyzje, 369 obecnych definicji | 65 decyzji, 11 definicji | 0 | [R1 i projekcja](DEV-04-CLOSE-R1-results.md) · [R1-FINAL i DEC-582](DEV-04-CLOSE-R1-FINAL-results.md) |
| 276 plików | 172 | 0 | [R2 i punkty zmian](DEV-04-CLOSE-R2-results.md) |
| 621 testów i 197 fixtures | 482 testy, 93 fixtures | 0 | [R3 i wspólne asercje](DEV-04-CLOSE-R3-results.md) |
| Rejestr blokerów kontraktowych etapu | 1 | 0 | [Macierz](../traceability/dec-578-impact.json) |

Weryfikacja objęła również 22 wymagania, wszystkie trzy sekcje inwentarza publicznego i 19 kryteriów U/P/R. Zachowano 735 historycznych wyników modelowych, 244 wpisy testów aplikacji, 30 scenariuszy i 17 regresji v4. GAP-001–014, B06 i FINAL-05 pozostają otwarte. R1.4E pozostaje PAUSED, G2 NOT EVALUATED. G1 pozostaje READY zgodnie z odrębnym odbiorem. [Rejestr GAP](../traceability/gaps.json) · [Gotowość](../37-home-implementation-readiness.md)

## Obowiązujące rozstrzygnięcia

- **DEC-578.** Zatwierdzona księga, finansowa treść migawki, wyniki i dowody są niezmienne. Korekta publiczna pozostawia wyłącznie METADATA_ONLY z pustymi `participants` i `funding`. Zachować poprzednią rewizję, audyt, CAS i receipt. RECORD_CORRECTION, PHYSICAL_CORRECTION, REPLACE, REMOVE i ponowne rozliczenie zakończonej gry są wycofane. DEC-576 i DEC-577 pozostają historią. CR05/06 nie tworzą napraw historycznych, CR03/04 wymagają legalnego istniejącego intentu. Zachować CR08/09, EMERGENCY, legalne anulowania i rzeczywiste techniczne recovery z ograniczeniami zatwierdzonych decyzji. Brak danych użytkowych wymagających migracji wynika z deklaracji właściciela. Nieobsługiwane wejścia i rekordy kończą się kontrolowaną odmową według DEC-555. [Kontrakt DEC-578](../86-dec-578-active-contract.md)
- **DEC-579.** Ścisły wariant `PLAN_CONFIRMED` w polu `observation` poleceń INTENT_CONFIRM i RECOVERY_STEP_CONFIRM zawiera `observationId`, `planHash` i `confirmedByOperator: true`. ORIGINAL wiąże `OperationIntent.planHash`; STEP używa `hashDomain("RECOVERY_STEP_PLAN", {intentId, stepId, plannedEffect})` z istniejącą kanonikalizacją i domeną `PL5:RECOVERY_STEP_PLAN:1\n`. Dowód jest deklaracją wykonania związaną z trwałym planem. Normalizacja utrwala szczegółową obserwację z identyfikatorami przypisanymi raz. Zachować RECOVERY_OBSERVE, PARTIAL, NONE, UNKNOWN, legalne UNPLANNED, stany P/C/F oraz rzeczywiste kontrole gotówki i każdego koloru. [Kontrakt DEC-579](../87-dec-579-plan-confirmation.md)
- **DEC-580–581.** Dodatni zwrot ma wartość z ilości i zamrożonych nominałów, obciąża GAME_POOL i uznaje własną PLAYER_RESERVE przez istniejący RESERVE_TRANSFER. CASH pozostaje bez zmian. Ruchy IN_GAME → AVAILABLE odpowiadają każdemu kolorowi. Trwały fakt identyfikuje intent, sesję, właściciela, transakcję i ruchy. Częściowy zwrot zachowuje SELECTED, pełny terminalny efekt daje EXITED. Przy dwóch aktywnych żądanie pełnego zwrotu kieruje do standardowego liczenia i rozliczenia przed PREPARED lub ruchem. Zwrot ostatnich żetonów puli kieruje tam niezależnie od liczby aktywnych. Wynik każdego gracza = końcowe żetony + dodatnie zwroty − wkład brutto. Migawka obejmuje wszystkich uczestników i liczy każdy zwrot raz. [Dodatni zwrot](../88-dec-580-chip-redemption.md) · [Wyjście i routing](../89-dec-581-participant-exit.md)
- **Zerowa pula.** Po legalnym starcie pula jest dodatnia. Indywidualny plan zużywa mniej niż bieżąca pula, a legalny terminalny skutek recovery mieści się w granicach tego planu. Settlement lub legalne anulowanie zamykają pulę i aktywną sesję. Fizyczne zero przy rozbieżności pozostaje w recovery do ustalenia rzeczywistych skutków. Aktywny stabilny obraz z zerową pulą podlega odmowie. Projekt nie przewiduje dodatkowej gałęzi zerowego GAME_SETTLEMENT. [Analiza ścieżek, w tym recovery](DEV-04-CLOSE-R1-results.md)
- **DEC-582.** Ta sama komenda CHIP_REDEMPTION przyjmuje rozłączny tryb EXIT_WITHOUT_CHIPS z jawną zgodą i potwierdzonym zerem. Przy co najmniej trzech aktywnych powstaje jeden MAIN commit B z `gameParticipants`, `auditEvents` i ROOT. Audyt zawiera główny receipt NON_PHYSICAL, bez fizycznego intentu, transakcji i ruchów. Przy dwóch aktywnych obowiązuje COUNTING_START/GAME_SETTLEMENT bez receipt sukcesu indywidualnego wyjścia. Dowód EXITED w rekordzie i migawce wiąże odpowiednio terminalny intent pełnego zwrotu albo audyt z receipt zerowego wyjścia. Naturalna utrata żetonów pozostawia SELECTED. [Ścisły kontrakt](DEV-04-CLOSE-R1-FINAL-results.md)

Dodatni terminalny zwrot lub EXITED bez żetonów blokują anulowanie również po restore. Legalna pełna kompensacja dodatniego planu bez skutku netto zachowuje dotychczasową kwalifikację anulowania, jeżeli brak innego blokującego faktu. EXITED blokuje ponowny udział i REBUY. Stabilny commit zwrotu lub zerowego wyjścia uruchamia AUTO dokładnie raz, bez naruszania chronionej kopii 3+1+2. Retry receipt i błąd kopii pozostawiają zatwierdzony stan. [Backup](../30-home-backup-and-restore.md)

## Kryteria odbioru SIMPLIFY-02A–C

| Etap | Zakres i kryterium wykonawcze |
|---|---|
| 02A · U01–U05 | Ścisłe wejścia JSON i wygenerowany Zod przyjmują METADATA_ONLY. Dispatcher, bramy kontroli i silnik odmawiają wycofanych operacji przed PREPARED lub mutacją. Aktualizacja metadanych zachowuje poprzednią rewizję i identyczną treść finansową. Rzeczywisty IndexedDB potwierdza abort, CAS, receipt, restart, trwały recovery i brak częściowych zapisów przy odmowie. Zachować 19/55/85. |
| 02B · P01–P08 | FULL dokładnie odwzorowuje trwały plan albo krok oraz właścicieli, ilości i kierunki. Obcy intent, krok, hash, nieaktualna rewizja, generacja lub brak autoryzacji odmawiają przed zapisem. Po awarii, restarcie i retry brak powtórki działań fizycznych oraz obserwacji, księgi lub receipt. Zachować PARTIAL/NONE/UNKNOWN i kompensacje. Sprawdzić trwałą obserwację i niezależny oracle gotówki, sald i kolorów. Zachować 19/55/85. |
| 02C · R01–R06 | Jedna komenda i jedna akcja audytu o rozłącznych kształtach dają 19/56/86. Sprawdzić dodatni i wielokrotny zwrot, ponowne wydanie z rezerwy, częściowy skutek przerwanego pełnego zwrotu, routing przy dwóch i ostatnich żetonach, jawne EXIT_WITHOUT_CHIPS, blokady rejoin/REBUY/anulowania oraz wynik z podpisanym wkładem netto. Rzeczywisty abort, CAS i utrata odpowiedzi potwierdzają atomowy dowód, niezmienny CASH i pojedynczy receipt. Sprawdzić preflight, trwały skutek zdarzenia dla AUTO i dane wymagane do rewalidacji. Pełny runtime backup/restore/transfer pozostaje w DEV-05. |

W każdym etapie stosować mapę plików i symboli z R2 oraz zatwierdzone projekcje R1/R1-FINAL. Współdzielić próby z R3, zachować historię wymienianych asercji i podać wykonaną regresję rzeczywistego kodu. Kryteria wspólne obejmują istniejące typecheck, lint, testy aplikacji i przeglądarkowe, build TEST/PROD i CI evidence. Żaden etap nie uzyskuje PASS z samego katalogu. [Mapa wykonania R2](DEV-04-CLOSE-R2-results.md) · [Dowody R3](DEV-04-CLOSE-R3-results.md)

## Odtworzenie kontroli R4

```bash
python tools/spec-validation/validate.py --check-catalog
git diff --check 6d1b902..HEAD
git diff --name-only 6d1b902..HEAD
gh pr checks 5
```

Lokalnie przeszły lekka kontrola katalogu, kontrola macierzy względem bazowych inwentarzy i `git diff --check`. Pełne przebiegi obsługuje dotychczasowy CI. Obecne 369 definicji i graf 19/55/85 są niezmienione. R4 nie zmienia aplikacji, schematów, generatora, testów, fixtures ani modeli formalnych. Przegląd zostaje przekazany właścicielowi w PR #5.
