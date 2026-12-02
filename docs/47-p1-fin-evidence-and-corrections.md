# 47 — P1-FIN: dowody skutków, kompensacja i korekty finansowania
2026-12-02; baza b28c96391393eb67a4c9438550e7e0389fa3a14e. Wyłącznie specyfikacja. DEC-054/055/101/102/108/111/149/256/344/346/348/351/362/525–539 zachowane. Dokument doprecyzowuje 46 §4; nie dodaje reguł biznesowych. G1 BLOCKED.

## 1. Ścisły dowód rozliczenia zamiaru
U UUIDv4; P dodatni safe integer, M nieujemny safe integer, T uzasadnienie 1..2000 znaków; wszystkie pola wymagane, dodatkowe odrzucić. FactRef={observationId:U,observationMovementId:U}; typy CashFactRef/ChipFactRef rozłączne kontekstowo. SelectedObservation wg 43/46. ResolutionEvidence w istniejącym operationIntents, null przed terminalnym rozstrzygnięciem:
{selectedObservations:SelectedObservation[],cashInCents:M,cashOutCents:M,cashCompensations:CashCompensation[],chipCompensations:ChipCompensation[],cashAssignments:CashAssignment[],chipAssignments:ChipAssignment[],ledgerTransactionIds:U[],chipMovementIds:U[]}.
CashCompensation={inFact:CashFactRef,outFact:CashFactRef,amountCents:P}; ChipCompensation={firstFact:ChipFactRef,oppositeFact:ChipFactRef,quantity:P}. Pary wg 46; zachować chronologię i rzeczywiste powiązanie zwrotu z wcześniejszym faktem, a nie dopasowywać automatycznie po kwocie. Wyłącznie skutki tego samego intent, właściciel i źródło zgodne. Nie stosować kompensacji między odrębnymi finansowaniami, chyba że udokumentowane źródło jest to samo. Nieznane przypisanie blokuje.
CashAssignment — ścisła unia:
- LEDGER {kind:LEDGER,fact:CashFactRef,amountCents:P,entryId:U}
- NON_LEDGER {kind:NON_LEDGER,fact:CashFactRef,amountCents:P,controlId:U,reason:T}
ChipAssignment={fact:ChipFactRef,quantity:P,movementId:U}.
LEDGER wskazuje wyłącznie pozycję konta CASH, nie pozycję przeciwstawną, co zapobiega podwójnemu liczeniu podwójnego zapisu. entryId rozwiązuje się do transactionId w zatwierdzonej partii; CASH_IN wymaga dodatniego signedAmountCents (Wn), CASH_OUT ujemnego (Ma). Suma przypisań do entryId odpowiada wartości bezwzględnej pozycji rzeczywistego przepływu. Właściciel/źródło sprawdzane także przez finansowanie, pozycje przeciwstawne i kontekst transakcji, nie tylko przez saldo CASH. Nie przypisywać obserwacji do ewidencyjnego odwrócenia bez faktycznego przepływu. NON_LEDGER dozwolone wyłącznie dla istniejących procedur 19 (np. fizyczne uzupełnienie niedoboru DEC-108; udokumentowany zwrot środków obcych bez fikcyjnej wpłaty), controlId musi wskazywać rzeczywistą kontrolę i właściwą przyczynę, nie dowolne zwolnienie z księgowania. Nie wymuszać konta niedoboru.
ChipAssignment wskazuje rzeczywisty zatwierdzony ruch chipMovements w tym samym intent/partii; ilość, kolor, wersja, nominał, kierunek, sesja i kontekst odbiorcy zgodne. Suma przypisań do movementId dokładnie równa quantity ruchu fizycznego; ewidencyjne odwrócenie nie wymaga fikcyjnej obserwacji. Równa wymiana wymaga obu kierunków, nie kompensować różnych kolorów.
Dla każdego wybranego faktu suma kompensacji i przypisań = jego kwota/ilość, bez przekroczenia i pominięcia. Dla każdej pozycji CASH oznaczającej rzeczywisty skutek tego zamiaru pełne pokrycie przez przypisania. Obserwacje nie są księgą. Lista ledgerTransactionIds/chipMovementIds odpowiada wszystkim rekordom zatwierdzonej partii, także ewidencyjnym bez faktu fizycznego; nie dublować list w receipt. Wszystkie referencje sprawdzić w transakcji i przy V6/import; terminalne evidence niezmienne.
WAŻNE: kompensacja bez księgi tylko gdy faktycznie odwrócono nierozliczony skutek zgodnie z 19 (AR12) i brak obowiązku osobnego ujęcia. Nie zastępuje obowiązkowych przepływów brutto z 19 wzorzec B. Dla częściowego dokupienia z przyjętą nadwyżką i jej zwrotem zachować Wn CASH/Ma rezerwa i następnie Wn rezerwa/Ma CASH w tej samej partii, z przypisaniami obu faktów. Nie kompensować ich w celu ukrycia zwrotu. Dla pełnego fizycznego odwrócenia przed jakimkolwiek księgowaniem, przy CANCELLED i potwierdzonym zerowym skutku netto, dowód kompensacji może nie tworzyć księgi ani ruchu netto; wszystkie fakty brutto pozostają. Dla częściowej kompensacji żetonów zachować fakty brutto i zatwierdzony skutek netto zgodnie z 43/46.
Pozostała niejednoznaczność: nie wszystkie istniejące typy ledgerTransactions mają ścisłe znaczenie cashEffectType i jednoznaczne przypisanie owner/funding przy wielu osobach w jednej transakcji. Silnik nie może uznać samej zgodności CASH za dowód. Jeśli transakcja grupowa nie pozwala ustalić przypisania z istniejących pól, potrzebne jednoznaczne powiązanie źródła w jej kontrakcie, bez wymuszania nowych reguł księgowania. Kontrakt powyżej nie rozwiązuje samodzielnie tej kwestii.

## 2. Macierz rozliczenia rzeczywistych skutków
| Operacja / przypadek | Warunek księgowania i dowód |
|---|---|
| BUY_IN | A>0, A<=min(L,B+D); carry=min(B,A), Wn CASH D + REZERWA carry, Ma PULA A + REZERWA D-(A-carry); cash assignment do CASH D, wydanie A do ruchów |
| REBUY gotówka | Wn CASH D, Ma PULA A + REZERWA D-A; wydanie A, 0<A<=D; nadwyżka do rezerwy domyślnie DEC-102 |
| REBUY zwrot nadwyżki | dodatkowy rzeczywisty zwrot Wn REZERWA/Ma CASH w tej samej partii recovery, nie samodzielna wypłata w grze |
| REBUY rezerwa / CARRY_IN | Wn REZERWA/Ma PULA, brak przepływu CASH; wydanie zgodne z planem |
| Wypłata | Wn REZERWA/Ma CASH w faktycznej kwocie, dopuszczony stan i saldo |
| Wydanie bez gotówki | brak commit bez potwierdzonego pobrania, zwrotu żetonów lub zaakceptowanego finansowania z rezerwy (19 D) |
| Wymiana | równa wartość obu kierunków, bez księgi, zgodność per kolor |
| Anulowanie/usunięcie uczestnika | zwroty przypisane do fundingId i RefundChoice, zachowanie wcześniejszej rezerwy; brak fikcyjnego zwrotu |
| Rozliczenie | Wn PULA/Ma REZERWY, pełne liczenie i DEC-111/534; bez gotówki z samego rozliczenia |
| Korekta ewidencyjna | odwrócenia i poprawne zapisy, nie fizyczne przypisanie; zachować dowód błędu i zależności |
| Korekta fizyczna | rzeczywisty przepływ potwierdzony w intent, oddzielić od ewidencyjnych odwróceń |
| Uzupełnienie niedoboru | NON_LEDGER z kontrolą, bez wzrostu sald |
| Nieznana nadwyżka | blokada, nie fikcyjna wpłata |
| Potwierdzona utrata żetonów poza grą | rzeczywisty dozwolony ruch, bez księgi; nie obejście DEC-111 |
| Pełne fizyczne odwrócenie | CANCELLED tylko przy braku nierozliczonego skutku netto, dowód brutto i audyt |
Każdy terminalny commit sprawdza aktualny ROOT/intentRevision/generację/slot, wybrane fakty, brak UNKNOWN, wszystkie limity i niezmienniki, zapisuje evidence, księgę, ruchy, stan i wymagany audyt/receipt atomowo. PARTIAL wg DEC-535 nie jest zgodą na commit. Powtórzenie nie dodaje zapisów. Zmiana trwałej blokady B; obserwacja R, zgodnie z 39/41. Nie zmieniono klas rewizji.

## 3. Finansowanie po korekcie
DEC-351: tylko skuteczne finansowanie aktualnej rewizji. Oryginalna migawka i wszystkie transakcje/ruchy niezmienne. Korekta wyłącznie ostatniej dopuszczalnej gry, nie zmienia uczestników/nominałów, kontroluje późniejsze zależności. Silnik generuje plan z różnic, nie akceptuje pozycji księgowych z UI. Trzy tryby:
- METADATA_ONLY: zachować fundingEvents i referencje bez zmian; brak zbędnych księgowań.
- RECORD_CORRECTION: odwrócić rzeczywiście błędne zapisy i utworzyć poprawne w atomowej partii; brak fikcyjnego fizycznego intent, brak ponownego wydania.
- PHYSICAL_CORRECTION: dodatkowo trwały intent i rzeczywiste obserwacje dla faktycznych przepływów; odróżnić od odwróceń ewidencyjnych.
Rekomendowany techniczny kontrakt FundingEvent rozszerza istniejący 25/45 o origin: ORIGINAL|CORRECTED i provenance rozłączną unię:
ORIGINAL {kind:ORIGINAL,operationIntentId:U}
CORRECTED {kind:CORRECTED,correctionBatchId:U,previousRevisionId:U,previousFundingId:U?,physicalIntentId:U?}.
Zachować pozostałe pola fundingId/playerId/type/cashReceivedCents/reserveUsedCents/allocatedCents/cashAddedToReserveCents/issuedChips/transactionIds/movementIds/confirmedAt z 25; wcześniejsze operationIntentId jako pole nullable tylko w CORRECTED bez fizycznego zamiaru, nie fikcyjny UUID. Nie nadawać nowego fundingId dla niezmienionego finansowania; zmienione zdarzenie otrzymuje nowy ID i wskazuje poprzednie; nowo zrekonstruowane pominięte finansowanie previousFundingId=null. Usunięte błędne finansowanie nie trafia do aktualnej migawki, pozostaje w historii odwróceń. Referencje aktualnego zdarzenia wskazują skuteczne zapisy po uwzględnieniu odwróceń; nie zliczać oryginału i jego zastąpienia jako dwóch dokupień. Nie zmieniać pierwotnego potwierdzenia czasu na fikcyjny czas przepływu. Przy korekcie fizycznej cashReceivedCents musi oznaczać uzgodnioną skuteczną wartość finansowania, a rzeczywisty dodatkowy zwrot/wpłata wynika z evidence i księgi, nie automatycznie z różnicy dwóch migawek.
OPEN: zatwierdzone decyzje nie rozstrzygają wprost tożsamości finansowania przy podziale/scaleniu lub zmianie źródła, znaczenia confirmedAt dla odtworzonego zdarzenia bez znanej daty fizycznej, ani tego czy korekta może wprowadzić nowe logiczne zdarzenie finansowania bez pierwotnego intent. Propozycja powyżej nie jest zatwierdzonym kontraktem. Rekomendacja: zachować niezmienione ID, zmienione zdarzenie z nowym ID i jawnie typowanym pochodzeniem korekty; dozwolone odtworzenie wyłącznie na podstawie ustalonych faktów i istniejących reguł, bez fikcyjnego intent/czasu. Nie dodawać funkcjonalności. Wymaga rozstrzygnięcia właściciela, jeśli oznacza zmianę znaczenia istniejących pól.

## 4. Kontrola przykładów (arytmetyka dokumentacyjna, nie testy)
A. REBUY D=2000,A=1500, zwrot 500: Wn C2000/Ma P1500,R500; Wn R500/Ma C500. Netto C+1500,P+1500,R0. Oba fakty gotówki przypisane, nie ukryte.
B. Wypłata plan 3000, faktycznie 2000, rezerwa 5000: Wn R2000/Ma C2000, rezerwa 3000; nie księgować planowanych 1000.
C. Anulowanie carry 1000, wpłata 2500, pula 2000, nadwyżka 1500: Wn P2000,R1500/Ma R1000,C2500; zachowanie wcześniejszej rezerwy. Wybór KEEP: Wn P2000/Ma R2000, brak CASH.
D. Błędne finansowanie 3000 zamiast 2000: po odwróceniu rozliczenia Wn P3000/Ma C3000, Wn C2000/Ma P2000, poprawne rozliczenie; brak nowego fizycznego przepływu. Nie wstawiać CashAssignment do odwrócenia ewidencyjnego.
E. Zwrot rzeczywisty 1000 po korekcie: po odwróceniu rozliczenia Wn P1000/Ma C1000 i ponowne rozliczenie, cash fact przypisany do Ma CASH; nie powtarzać zwrotu.
F. Przesunięcie 1000 między zwrotami B/C przy zgodnej sumie: PARTIAL, brak finalizacji do uzgodnienia; nie kompensować różnych właścicieli.
G. Uzupełnienie fizycznego niedoboru 1000 przy poprawnej księdze: NON_LEDGER z controlId, bez zmian sald, ponowna kontrola.
H. Pełne fizyczne odwrócenie niezaksięgowanego wydania: brutto zachowane, skutek netto zero; CANCELLED po pełnej walidacji, bez fikcyjnego wpisu.
Wszystkie wzorce pieniężne A–E bilansują Wn/Ma, ale to nie dowód prawidłowości dowolnego stanu początkowego. Sprawdzić nieujemność i CASH=sum rezerw+pule, zależności korekty i DEC-111/534. Nie zmieniać katalogu testów.

## 5. Pojemność i status
Przed nowym zobowiązaniem liczyć przyszłe evidence: wszystkie wybrane scope, referencje faktów, pary i przypisania, pełne ledger/movement IDs i aktualną migawkę; przy korekcie zarówno zachowaną historię jak nową rewizję oraz odwrócenia. Każda para/przypisanie ma konkretny rozmiar, lecz liczba faktów zależy od rzeczywistych operacji. Nie ograniczać arbitralnie dokupień. Brak pełnego kontraktu źródła finansowania i korekt uniemożliwia wykazanie pełnej granicy obowiązkowych rekordów.
P1-FIN: uszczegółowiono ścisłą unię evidence i wzorce, ale OPEN dla pochodzenia finansowania po korekcie oraz kompletnego owner/funding/cashEffectType w grupowych zapisach. GAP-001/002/011 pozostają OPEN; nie wykonano testów ani dowodu wszystkich ścieżek. Brak nowych decyzji, tabel, poleceń, akcji audytu i funkcjonalności. G1 BLOCKED.

## 6. DEC-540 — zatwierdzone
Wariant C zatwierdzony; aktualny kontrakt i kontrola P1-FIN w [48](48-p1-fin-final-contracts.md). Historyczna propozycja §3 rozwiązana w zakresie decyzji; szczegóły semantyki zwrotów i dowodów pozostają otwarte.
