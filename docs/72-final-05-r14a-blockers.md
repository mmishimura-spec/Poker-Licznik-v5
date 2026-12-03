# FINAL-05-R1.4A — analiza B03–B05

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

Baza `96c64f4c24bf0547b49d8fc728346db2df75e4d2` na gałęzi PR #1. **641 testów PASS, 0 FAIL, 0 pominiętych**. Zachowano wszystkie 635 wcześniejszych przypadków. Dla każdego problemu wykonano osobno kontrprzykład i próbę ze świadectwem wystarczającym do rozstrzygnięcia. Próby sprawdzają projekcje określonych kontraktów, więc ich wynik PASS nie oznacza zatwierdzenia niejednoznacznego wejścia ani kompletnej walidacji V2–V4. **GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** Schematy oraz zasady biznesowe pozostają bez zmian. [Testy](../tests/spec/test_r14a_blockers.py) · [Macierz z wynikami](traceability/final-05-r1-invariant-coverage.json).

| Problem | Rozstrzygalny w obecnym modelu, gdy | Decyzja właściciela potrzebna, gdy |
|---|---|---|
| B03 — tożsamość rzeczywistego faktu | Zachowana referencja identyfikuje fakt na tyle dokładnie, by ustalić wcześniejszy intent lub ponowne użycie. Nierozstrzygnięta tożsamość blokuje rekonstrukcję. | Projekt ma dopuścić przypadki, w których obecne referencje nie wystarczają. Trzeba określić źródło, zakres i sposób ponownego użycia dowodu. |
| B04 — część bezgotówkowa przypisana do fundingId | Zatwierdzony plan i istniejące powiązania wyznaczają jedno przypisanie, np. przy rozłącznych transakcjach dopuszczonych przez wzorzec. | Niejednoznaczne partie mają być dopuszczone na podstawie dodatkowego trwałego świadectwa lub zmienionej reguły przypisania. |
| B05 — para ruchów w recovery | Niezależny dowód ustala zakres konkretnej wymiany. Kierunek, właściciel, wersja, wartość i ilości są wtedy sprawdzalne. | Projekt ma użyć nowego trwałego powiązania albo przyjąć normatywną semantykę istniejącego pola dla każdej udokumentowanej wymiany. |

Zastosowanie obowiązującej odmowy przy niewystarczającym dowodzie nie wymaga dodatkowej decyzji. Żaden z trzech kontrprzykładów nie jest podstawą do zamknięcia DBI-12 ani DBI-24.

## B03 — identyfikacja rzeczywistego faktu DEC-553

**Kontrakt.** DEC-553 i dokument 66 dopuszczają odtworzenie rzeczywiście wykonanego, pominiętego finansowania aktywnej sesji, przy braku wcześniejszego intentu i przy kompletnych zweryfikowanych dowodach. DEC-542 i DEC-551 rozdzielają referencję wewnętrzną od potwierdzenia operatora. Dokument 64 §1 określa `CashControlFact.factId`, rodzaj, właściciela, kwotę, opcjonalny `occurredAt`, `observedAt`, podstawę i typowane `referenceIds`. `FundingProof.receivedFactIds/returnedFactIds` wiążą dowód z faktami, a `fundingBindings` z rezultatem. Unikalność w zachowanej gałęzi obejmuje zapis, jego referencje i skutki. Wcześniejszy intent oznacza recovery. DEC-554 wymaga jednokrotnego zużycia skutecznego źródła i zakazuje ponownego użycia zamknięcia po restore. [Decyzje](09-project-decisions.md) · [Kontrakt faktów](64-final-03-approved-cash-and-process-contracts.md#1-dec-551-ścisły-dowód-kontroli-kasowej) · [DEC-553](66-final-04-approved-funding-reconstruction.md) · [DEC-554](58-p1-final-approved-contracts.md).

**Minimalny kontrprzykład.** Istnieje jeden udokumentowany wpis 2000 gr dla gracza, z którego 1500 gr trafiło do puli, a 500 gr do rezerwy. W drugim batchu zgłoszono 2000 gr dla tej samej osoby i sesji. Zapis ma świeże identyfikatory, czas zdarzenia jest nieznany, a oba oświadczenia wskazują tę samą zbiorczą inwentaryzację. Druga deklaracja może opisywać ponownie pierwsze zdarzenie albo osobne legalne dokupienie o tej samej wartości. Zawartość sprawdzanej drugiej partii jest identyczna w obu interpretacjach. Test dostarcza oraklowi na zmianę tożsamość poprzedniego zdarzenia oraz tożsamość odrębnego zdarzenia. W pierwszym przypadku wywołanie wykrywa duplikat, w drugim przechodzi. Tych tożsamości test nie wyprowadza z wpisanej kwoty, opisu ani UUID. Osobna próba wykazuje odmowę po wskazaniu obserwacji wcześniejszego intentu tego finansowania. [Próby B03](../tests/spec/test_r14a_blockers.py).

**Warianty i konsekwencje.**

- Wykorzystać istniejącą typowaną referencję, o ile zakres dowodu pozwala wskazać konkretne zdarzenie i sprawdzić, czy było już rozliczone. Brak identyfikacji utrzymuje odmowę. Zachowuje to obecny schemat i ogranicza zakres możliwej rekonstrukcji do faktycznie rozstrzygalnych przypadków.
- Uzgodnić trwałe źródło identyfikacji faktu oraz jego zakres, jeśli przypadki nierozstrzygalne mają być obsługiwane. Właściciel musi zdecydować, co uprawnia do powołania się na zdarzenie i jak rozpoznać ponowne użycie po restore w zachowanej gałęzi. Samo dodatkowe losowe ID nie wnosi takiego dowodu. Brak starszej gałęzi nadal ogranicza możliwość deduplikacji.

**Rekomendacja.** Zachować pierwszą ścieżkę. Decyzja właściciela jest potrzebna do określenia dodatkowej podstawy dowodowej, jeśli ma ona dopuścić dziś nierozstrzygalny przypadek. Nie jest potrzebna do wykazanej odmowy lub odesłania do recovery.

## B04 — przypisanie części bezgotówkowej mieszanej partii

**Kontrakt.** Dokument 47 §1 wymaga przypisania faktu CASH do rzeczywistej pozycji i rozliczenia skutku dokładnie raz. Dokument 48 §2–4 wymaga `CashSourceAllocation` z `fact`, `cashEntryId`, `amountCents`, `playerId`, `fundingId` i listą pozycji przeciwstawnych. Przydział CASH ma pozostać w tej samej transakcji i nie może przekroczyć wartości pozycji. Reszta pozycji musi odpowiadać zatwierdzonej części bezgotówkowej. `FundingEvent.transactionIds` wskazuje wspólne transakcje, podczas gdy `CommonPlan.transactions[].entries` i pozycja księgi wskazują konto, kwotę i ID pozycji, bez odrębnego per-pozycja powiązania carry z fundingId. DEC-049/050 określają konta i bilans, a DEC-149 wymaga odwrócenia zamiast edycji historii. DEC-539 wiąże gotówkę z właścicielem i źródłem. DEC-540/543 wymagają zachowania tożsamości i dowodów korekty. Dokumenty 13/15 rozróżniają atomową partię i jej poszczególne transakcje. [Kontrakt dowodu](47-p1-fin-evidence-and-corrections.md) · [Transakcje grupowe](48-p1-fin-final-contracts.md#2-przypisanie-gotówki-w-transakcjach-grupowych) · [Plan i pozycje](60-final-02-operation-and-control-contracts.md#2-niezmienny-plan-i-dowody) · [Wzorce księgowań](15-financial-scenarios.md).

**Minimalny kontrprzykład.** Dwa źródła F1 i F2 tego samego gracza mają po 5 gr CASH i 5 gr z rezerwy. Wspólna transakcja ma Wn CASH 10, dwa Wn REZERWA po 5 i dwa Ma PULA po 10. Utrwalone przypisania CASH wiążą F1 z pierwszą pozycją puli i F2 z drugą, po 5 gr. Dwie reszty po 5 gr można przypisać zgodnie z kolejnością lub krzyżowo. Przy całkowitych groszach istnieje sześć matematycznie poprawnych podziałów reszty, w tym oba te warianty. Wszystkie przechodzą kontrolę sum i właścicieli, a suma wkładu każdego źródła pozostaje taka sama. Różni się tożsamość pozycji, którą konkretne źródło powinno wykorzystać zgodnie z planem. Sam przykład nie wykazuje zmiany salda ani różnicy w kwocie wyniku. [Próba sześciu rozwiązań](../tests/spec/test_r14a_blockers.py).

**Warianty i konsekwencje.**

- Wybierać istniejące oddzielne zapisy per finansowanie tam, gdzie zezwala na to wzorzec, oraz zachować całą korektę lub anulowanie jako jeden commit. Test rozłącznych `transactionIds` wykazuje jedno przypisanie i odrzucenie rozbieżnych wartości. Tam, gdzie inne wiążące dane planu już wyznaczają jedno przypisanie, rozbijanie transakcji jest zbędne.
- Utrwalać jednoznaczne przypisanie części bezgotówkowej jako dodatkowy dowód w mieszanej partii. To wymaga zatwierdzenia zakresu i sposobu walidacji przez właściciela przed zmianą kontraktu. Zachowuje grupowanie, lecz zwiększa rozmiar i liczbę danych do weryfikacji. Nie można retrospektywnie wygenerować prawdziwego przypisania z niejednoznacznego obrazu.

**Rekomendacja.** Korzystać z jednoznacznych powiązań dostępnych w istniejących wzorcach. Decyzja właściciela jest potrzebna do dopuszczenia mieszanej partii, której dowód obecnie nie rozstrzyga przypisania. Rozwiązanie nie obejmuje automatycznego podziału, scalenia ani zmiany identyfikatorów finansowania.

## B05 — trwała identyfikacja wymiany w recovery

**Kontrakt.** DEC-111 i DEC-534 wymagają zgodności puli i każdego koloru po zweryfikowanych ruchach. DEC-113 nakazuje zachować równą wartość przy dokończeniu lub fizycznym odwróceniu przerwanej wymiany. Dokument 19 i AR36 wykluczają zatwierdzenie nierównej wymiany. DEC-532/533/535 rozdzielają fakty planowane, nieplanowane i nieznane, z blokadą przy niepewności. DEC-550 i dokument 58 §4 wymagają rzeczywistego dozwolonego ruchu. W COUNTING wyjątek obejmuje potwierdzoną niezarejestrowaną zamianę AVAILABLE↔IN_GAME o równej wartości albo rzeczywisty dozwolony zwrot lub dokończenie intentu. `ChipAssignment` wiąże fakt z konkretnym ruchem, a `ChipCompensation` paruje ruchy przeciwne tego samego koloru, nominału i wersji. `operationId` istnieje w ewidencji, ale przytoczone kontrakty nie nadają mu dla wszystkich nieplanowanych adjustmentów znaczenia identyfikatora jednej fizycznie stwierdzonej wymiany. [Decyzje](09-project-decisions.md) · [Recovery](19-operational-recovery-and-reconciliation.md) · [Krawędzie ruchów](58-p1-final-approved-contracts.md#4-final-07--dec-550--zamknięta-macierz-zwykłych-ruchów) · [Dowód rozliczenia](47-p1-fin-evidence-and-corrections.md).

**Minimalny kontrprzykład.** W obrębie tego samego gracza, wersji, commita i intentu zwrócono 2×5 gr oraz 4×5 gr, a wydano 1×10 gr oraz 1×20 gr. Jeden zachowany obraz obserwacji zawiera cztery ruchy z przypisaniami do ewidencji. Cały obraz ma 30 gr w każdym kierunku i tę samą projekcję kolorów dla obu interpretacji. Dwie rzeczywiste wymiany mogły mieć pary 10↔10 i 20↔20 albo 10↔20 i 20↔10. Tylko pierwsza interpretacja spełnia regułę per wymiana. Kwota, kolejność i wspólny `operationId` nie identyfikują fizycznej pary. Test zachowuje identyczny obraz, a druga próba sprawdza każdą wymianę po niezależnym ustaleniu jej granicy. [Próby B05](../tests/spec/test_r14a_blockers.py).

**Warianty i konsekwencje.**

- Walidować wykazaną pojedynczą wymianę w osobnym, udokumentowanym zakresie. Istniejące plany kroków i referencje faktów pozwalają sprawdzić przypadek, w którym rzeczywista granica jest znana. Same obserwacje tego samego kroku nie są dowodem, że doszło w nim tylko do jednej wymiany. Przy zsumowanej obserwacji bez rozstrzygalnych granic utrzymać recovery.
- Nadać `operationId` ścisłe znaczenie identyfikatora jednej udokumentowanej wymiany w tym wariancie, jeśli właściciel zatwierdzi jego zakres i sposób powiązania z obserwacjami. Kształt może pozostać ten sam, ale zmienia się kontrakt pola. Istniejące niejednoznaczne wpisy pozostają nierozstrzygalne.
- Zatwierdzić trwałe powiązanie faktów w grupę wymiany w istniejącym dowodzie recovery, jeżeli semantyka `operationId` nie wystarcza do odwzorowania rzeczywistych relacji. Zwiększa to koszt walidacji i pojemności. Powiązanie musi wynikać z dowodu, a nie z dopasowania kwot po fakcie.

**Rekomendacja.** W obecnym kontrakcie rozliczać wyłącznie wymiany z wykazanym zakresem. Dla szerszej obsługi preferować doprecyzowanie istniejącego `operationId` dopiero po zatwierdzeniu przez właściciela i wykazaniu, że rzeczywiście wiąże obserwowane fakty. Bez pokrycia tej zależności pozostawić DBI-24 jako PARTIAL.

## Niezależne odtworzenie

Wymagane są Python 3.12 i Node.js 24.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_r14a_blockers
python tools/spec-validation/validate.py --verify-artifacts
```

Pierwszy przebieg wykonuje sześć prób. Drugi uruchamia pełny zestaw i weryfikuje zapisane wyniki. Oczekiwany kod obu poleceń testowych to `0`.
