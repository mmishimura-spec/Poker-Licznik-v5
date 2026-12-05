# DEV-04-CLOSE-R2 — kontrakty i mapa implementacji

Baza PR #5 to `51bc027f32aa9a7888a40ee7d90ac93f69a41bbe`. Zakres obejmuje DEC-578–582 i zatwierdzony CLOSE-R1-FINAL. W [macierzy](../traceability/dec-578-impact.json) rozstrzygnięto 172/172 wcześniejszych wpisów plików. Uzasadnienie, dyspozycja i odnośnik są zapisane dla każdego identyfikatora. `RESTRICT` oznacza ograniczenie lub przyszłą czynność, a `HISTORICAL` zachowany dowód z jego pierwotnego zakresu. Oceny decyzji i definicji z R1 pozostają dostępne. Otwarte wiersze dotyczące prób i fixtures pozostają w zakresie późniejszego R3.

## Obowiązujące pierwszeństwo

- DEC-578 zachowuje METADATA_ONLY i niezmienność zatwierdzonych faktów. Opisy ponownego rozliczenia zakończonych gier, korekty wpisów i CR05/06 jako naprawy księgowej są historyczne. CR03/04 pozostają w granicach udokumentowanego technicznego recovery. Legalny REFUND/KEEP w aktywnej sesji, wypłaty i rzeczywista kompensacja zachowują uprawnienia. [86](../86-dec-578-active-contract.md)
- DEC-579 dodaje możliwość jawnego FULL z trwałego planu lub kroku. Szczegółowa obserwacja, PARTIAL/NONE/UNKNOWN, aktualne kontrole, dowód brutto i blokada techniczna pozostają. Potwierdzenie utrwala obserwację, osobny terminalny commit rozlicza. [87](../87-dec-579-plan-confirmation.md)
- DEC-580–582 rozdzielają dodatni zwrot, pełne wyjście i dobrowolne wyjście z zerem. Przy dwóch aktywnych pełne wyjście kieruje do liczenia. Zwrot ostatnich żetonów puli również trafia do standardowego settlement przed ruchem. EXITED jest trwałe, blokuje ponowny udział i istniejące czynności aktywnego gracza. Gra zachowuje historię wszystkich i wynik. Zero żetonów bez deklaracji nie zmienia statusu. Terminalny dodatni zwrot albo faktyczne zerowe wyjście blokują anulowanie. [88](../88-dec-580-chip-redemption.md) · [89](../89-dec-581-participant-exit.md) · [90](../90-dec-582-exit-without-chips.md)

## 02A — odcięcie dodatniej historycznej korekty

- Źródła: `tools/spec-validation/{operations,schemas,commands,audit,contracts}.py`, tabele 38/40/41/44 i `scripts/generate-contracts.mjs`. Klucze, magazyny i liczniki inwentarza pozostają. Zawęzić aktywne `CorrectionMode`, `CorrectionDraft`, `CorrectionProposalV1`, wejścia czterech poleceń, nowy skutek CORRECTION_COMMITTED i politykę odmowy według 86. Odłączyć nieaktywne gałęzie korekty od payloadu planowanego skutku; leksyka historyczna w archiwalnym grafie. Przed zmianą formatu zweryfikować bramy wersji DEC-555. Zachować ścisłe odrzucanie nieznanego wejścia i bezpieczną odmowę formatu bez resetu.
- `app/game/revisions.ts`: zachować kwalifikację, hash, metadane, zapis rewizji, odrzucić plany ewidencyjne i fizyczne oraz wyjąć `finishPhysicalCorrection` z nowej ścieżki. `app/game/{terminal,recovery,controls,cash-correction,context}.ts`: zablokować historyczną naprawę i nie tworzyć nowego fizycznego retry. Zachować kontrolę niedoboru, pomiar, legalne dokończenie intentu i dowód kompensacji. `app/storage/internal/{writer,financial}.ts`: odłączyć możliwość nowej mutacji księgi przez CORRECTION bez usuwania walidacji księgi, immutable history, preflight i audytu.

## 02B — deklaracja wykonania planu

- W źródłach grafu i generatorze dodać rozłączną gałąź w `Command_INTENT_CONFIRM` i `Command_RECOVERY_STEP_CONFIRM`. Zachować `PhysicalObservation`, `ResolutionEvidence`, istniejącą szczegółową gałąź oraz kształt trwałych dowodów. Regeneracja Zod i grafu w jednym planowanym pakiecie 02.
- `app/game/physical.ts` (`actualObservation`, `matchesFull`), `app/game/recovery.ts` (oba potwierdzenia, przygotowanie kroków i rozliczenie), `app/game/context.ts` (`hashDomain`), `app/game/index.ts` (`gameDispatcher`): wiązać scope, hash, intent i poszczególny stepId. Normalizować FULL do istniejącej trwałej obserwacji w transakcji, bez zastępowania czasu fizycznego. Zachować wyłączność, pojemność, wyniki odmowy oraz rollback. Odczyt receipt przed CAS po autoryzacji, bez kolejnej instrukcji lub potwierdzenia.

## 02C — zwrot i zakończenie udziału

- Dodać wyłącznie `CHIP_REDEMPTION` i `CHIP_REDEMPTION_COMMITTED` w źródłach grafu, zachowując istniejący AuditType FINANCIAL_OPERATION_COMMITTED i rozłączne payloady. Dodać EXITED, rozłączne exitEvidence i projekcję operacyjnego snapshotu. Bieżące 19/55/85, docelowe 19/56/86. Brak zmiany stałych historycznych. [Ścisła projekcja](DEV-04-CLOSE-R1-FINAL-results.md)
- `app/game/operations.ts` (`operationRules`, `settlementCounts`), `sessions.ts` (`sessionRules`), `closures.ts` (`closureRules`), `index.ts` (`gameRules`): pod aktualnym CAS kwalifikować SELECTED, liczyć z zamrożonych kolorów i skierować pełne wyjście przy dwóch albo ostatnie żetony do istniejącego liczenia i rozliczenia. Blokada anulowania bazuje na trwałym fakcie, a EXITED odcina rejoin, REBUY i inne operacje aktywnego uczestnika. Liczenia obejmują aktywnych, migawka zachowuje wszystkich.
- `app/game/physical.ts` (`prepare`, `materialize`, `verifyProposal`), `recovery.ts` (`RECOVERY_RESOLVE` i scope), `terminal.ts` (`finish` i projekcja rozliczenia), `capacity.ts` (`gameRecoveryReserve`): dodatni zwrot stosuje standardowy intent, RESERVE_TRANSFER, ruch per kolor i pełne recovery. Terminalny PARTIAL przerwanego pełnego zwrotu pozostawia gracza aktywnego. Zachować Wn/Ma, CASH bez zmian, kontrolę liczby żetonów i pulę dodatnią do settlement.
- Przy zerowym dobrowolnym wyjściu po jawnym potwierdzeniu oraz przy co najmniej trzech aktywnych, `app/storage/internal/writer.ts` (`createInternalWriter`, `auditRecord`), `state.ts` (`checkReceipt`, `checkStoredRecords`), `app/game/result.ts` (`commandResult`) obsługują jeden MAIN commit B z gameParticipants, audytem i ROOT, bez nowego intentu, treści księgowej lub ruchu. Zachować autoryzację, preflight, NON_PHYSICAL i lookup dokładnie raz. Po komunikacie lub utracie odpowiedzi ponowny odczyt nie jest nowym skutkiem.
- `app/finance/ledger.ts` (`reserveTransfer`, `validateLedger`), `chips.ts` (`projectChips`, `validateSettlement`), `funding.ts` (`validateFunding`), `app/storage/internal/financial.ts` (`validateFinancialCommit`): oddzielić tożsamość zwrotu od fundingId, a saldo i właściciela sprawdzać z pierwotnym faktem. Snapshot liczy udział brutto, zwroty, podpisany wkład netto i finalny wynik raz. EXITED bez ruchu nie zwiększa liczby zwrotów.

## Granice DEV-05–07

DEV-05 sprawdzi rewalidację terminalnego dowodu, referencji EXITED i blokady anulowania w pełnym obrazie restore/transfer; AUTO po obu zatwierdzonych skutkach bez zastępowania chronionej kopii, bez powtórki od receipt i bez cofania efektu przy awarii. `app/storage/internal/transition.ts` zachowuje istniejące bramy. DEV-06 zachowa cele solvera i podpisaną arytmetykę statystyk, korzystając z zatwierdzonego snapshotu zamiast rekonstruować fakty z UI. DEV-07 powiąże interakcje w `app/main.tsx` z aktualnym planem, deklaracją użytkownika i routingiem. Te zadania pozostają przyszłe.

## Weryfikacja

Odbiór R2 sprawdza klasyfikację plików i zgodność zakresu dokumentacyjnego. Testy wykonawcze, fixtures, kod biznesowy, źródła i wygenerowany graf oraz historyczne dowody pozostają bez zmian. R3/R4 zachowują własne kryteria. G2 pozostaje NOT EVALUATED. Kontrola odtworzenia: `python tools/spec-validation/validate.py --check-catalog` i `git diff --name-only 51bc027..HEAD`.

| Wcześniejszy stan plików | KEEP | RESTRICT | HISTORICAL | BLOCKED |
|---:|---:|---:|---:|---:|
| 172 BLOCKED | 34 | 37 | 101 | 0 |

R2 nie zidentyfikował dodatkowej decyzji biznesowej potrzebnej do tej mapy. Potwierdzenie zgodności runtime, aktualizacja prób i potwierdzenie importu należą do ich właściwych etapów. Przejściowo wykonywalny graf i kod nadal mają kształt bazowy.
