# 49 — P1-FIN: kontrakt zwrotu nadwyżki i kontrola końcowa
2026-12-02; baza bbb8a6faa6e07430794bb67ac946f9894e7fe797. Wyłącznie specyfikacja. DEC-054/102/188/344/346/351/539/540 oraz 13/15/19 obowiązują. Doprecyzowanie techniczne istniejącego FundingEvent, nie nowa funkcja ani decyzja biznesowa.

## 1. Normatywna semantyka
W aktualnej migawce skutecznego finansowania (DEC-351/540) rozróżnić:
- cashReceivedCents (D): udokumentowana kwota brutto przyjęta od gracza, przypisana do tego finansowania po uwzględnieniu korekt błędów ewidencyjnych, nie suma wszystkich zapisów Wn CASH.
- cashReturnedCents (F): nowa techniczna składowa istniejącego FundingEvent; udokumentowana kwota brutto zwrócona z tego finansowania w ramach jego uzgodnienia, w tym nadwyżka oraz rzeczywisty zwrot przy dopuszczonej korekcie tego finansowania. Nie obejmuje późniejszych niezależnych wypłat z rezerwy ani rozliczeń innych finansowań.
- reserveUsedCents (R): skuteczna kwota wykorzystana z istniejącej rezerwy.
- allocatedCents (A): skuteczna wartość faktycznego wkładu do puli.
- cashAddedToReserveCents (E): skuteczna kwota z tego finansowania pozostawiona w rezerwie po uzgodnieniu, nie przejściowa kwota przed zwrotem.
Wszystkie pięć pól wymagane, nieujemne bezpieczne całkowite grosze; A>0 dla skutecznego FundingEvent. Pozostałe pola, provenance i reguły tożsamości 48 §1 pozostają. Brak skutecznego finansowania po pełnym odwróceniu nie tworzy zdarzenia w aktualnej migawce; fakty brutto pozostają w intent/audycie/księdze zgodnie z istniejącymi regułami. Historyczna nieznana informacja nie jest zerem: historyczne fundingEvents=null wg 25, jeśli brak szczegółów; nie fabrykować zdarzeń.
Niezmiennik D+R=A+E+F, F<=D, przy bezpiecznej arytmetyce BigInt pośrednio. D-F = A+E-R; skuteczny przyrost rezerwy związany z finansowaniem E-R. Wartość wydanych skutecznie żetonów A, według historycznej wersji; wymiany i zwroty przy rozliczeniu nie są dodatkowym finansowaniem. Te równania są konieczne, niewystarczające: zachować ograniczenie wpisowego, pierwszeństwo rezerwy, źródło CASH/RESERVE dokupienia, saldo i reguły 13/19. Dla fizycznego zwrotu z wkładu przy korekcie A jest skorygowanym skutecznym wkładem, a F obejmuje rzeczywisty zwrot przypisany do tego finansowania; nie wolno automatycznie uznać każdej różnicy migawek za zwrot. Ewidencyjna korekta D nie tworzy F ani przepływu.
W przypadku zwrotu nadwyżki wg 19 B księga nadal ujmuje D brutto, pierwotną nadwyżkę i odrębny rzeczywisty zwrot; E w migawce to pozostawiona nadwyżka. Nie przepisywać dawnych ledgerEntries ani kompensować ich do pojedynczego zapisu netto. transactionIds obejmują skuteczne powiązane zapisy przyjęcia, wykorzystania rezerwy i zwrotu przypisanego do tego finansowania, również jeśli w tej samej atomowej partii; historyczne odwrócenia pozostają w księdze i provenance korekty. Nie zliczać tych referencji jako liczby dokupień.
RefundChoice przy późniejszym anulowaniu/usunięciu uczestnika: zwrot tylko jeszcze nierozliczonej części gotówki właściwego źródła, bazowo D-F, po weryfikacji wcześniejszych skutecznych zwrotów i zależności; nie zwracać ponownie F. Zwrot rezerwy wg 13/15. Nie traktować D-F jako samodzielnego uprawnienia do wypłaty ani dowodu dostępności rezerwy. KEEP nie powoduje fizycznego przepływu. Nie zmieniać pierwotnej migawki po późniejszym anulowaniu; historia finansowania i zwrotów pozostaje w zatwierdzonych rekordach.
Statystyki: wkład A, nie D ani D-F; jedno skuteczne fundingId typu REBUY = jedno rzeczywiste dokupienie, nie liczba transakcji. openingCashReceivedCents jest sumą D dla skutecznych OPENING, nie wpływem netto; raport fizycznej gotówki pochodzi z księgi i dowodów, a nie tego pola.

## 2. Kontrola arytmetyczna
Przykłady PLN; w danych grosze. Ostatni przykład czysto arytmetyczny, dopuszczalny tylko gdy faktyczny przebieg i istniejące reguły recovery pozwalają na taki zwrot.
| Wzorzec | D | R | A | E | F | D-F | E-R |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| carry only | 0 | 10 | 10 | 0 | 0 | 0 | -10 |
| cash rebuy | 20 | 0 | 20 | 0 | 0 | 20 | 0 |
| surplus kept | 20 | 0 | 15 | 5 | 0 | 20 | 5 |
| surplus returned | 20 | 0 | 15 | 0 | 5 | 15 | 0 |
| mixed opening | 25 | 10 | 20 | 15 | 0 | 25 | 5 |
| mixed opening returned surplus | 25 | 10 | 20 | 0 | 15 | 10 | -10 |
| partial surplus return | 20 | 0 | 15 | 3 | 2 | 18 | 3 |
Sprawdzono programowo 7/7 równań D+R=A+E+F oraz D-F=A+E-R, nie testy aplikacji.
Wzorzec 19 B: D=2000,A=1500,F=500,E=0,R=0. Wn CASH2000/Ma PULA1500,REZERWA500; Wn REZERWA500/Ma CASH500. Netto CASH+1500,PULA+1500,REZERWA0. Przy późniejszym dopuszczonym anulowaniu nie zwracać 2000, gdy 500 już zwrócono; ponownie sprawdzić właściwy stan i źródło.
Korekta błędnie zapisanej wpłaty 3000 na rzeczywistą 2000: D=2000,F=0 (jeśli nie było fizycznego zwrotu), nie D=3000,F=1000. Rzeczywista wpłata 3000 i późniejszy zwrot 1000 z tego wkładu przy dopuszczonej korekcie: D=3000,F=1000,A=2000 przy R=E=0. Obie sytuacje mogą dać ten sam skutek netto, lecz odmienne fakty fizyczne i księgowe; DEC-540 nowe ID dla zmienionego zdarzenia.
Przypadki negatywne: F>D, brak dowodu F, przypisanie zwrotu innego gracza, ponowne użycie faktu, D+R!=A+E+F, niezgodność wartości wydania z A, nieznane źródło -> brak zatwierdzenia. Null tylko zgodnie z kontraktem historycznym, nie automatyczne zero. Niezależnie DEC-111/534 i wszystkie reguły domenowe.

## 3. Dowody i kontrola P1-FIN
CashAssignment LEDGER: ujednolicić nazwę pola do entryId (ID pozycji CASH), CashSourceAllocation.cashEntryId wskazuje to samo ID; nie przyjmować dwóch aliasów. Rozdział owner/funding i counterparts wg 48, sprawdzić dokładne wykorzystanie faktów i pozycji per plan. Wzorzec 19 B zachowuje oba przypisania fizyczne; korekta ewidencyjna nie wymaga fikcyjnego faktu. Przy anulowaniu wieloosobowym weryfikować indywidualnie, nie tylko łączną kwotę. Zachować NON_LEDGER tylko w zatwierdzonych przypadkach 19. Nie rozszerzać CASH_DEPOSIT ani automatycznego split/merge finansowania.
| Warunek | Wynik |
|---|---|
| Zwrot nadwyżki i semantyka FundingEvent | doprecyzowane, 7/7 przykładów arytmetycznych |
| Tożsamość po korekcie | DEC-540 zatwierdzone |
| Zachowanie brutto i skutecznego wkładu | doprecyzowane, bez zmiany księgi |
| Grupowe przypisania | kontrakt 48 + ujednolicenie entryId; pełna kontrola per typ w P1-FINAL |
| Dowody rekonstrukcji i enum cashEffectType | P1-DATA, nadal OPEN |
| Split/merge rzeczywistych zdarzeń | brak rozstrzygnięcia; nie rozszerzać zakresu; przypadki niejednoznaczne blokują |
| Granice pojemności | P1-FINAL, nadal OPEN |
P1-FIN: zakończono pracę nad semantyką zwrotu nadwyżki; gotowy do przekazania zależności P1-DATA/P1-FINAL, nie formalne CLOSED. Nie obiecywać kompletności przypadków korekty bez dowodu rekonstrukcji i weryfikacji grupowych zapisów. GAP-001/002/011 OPEN, G1 BLOCKED. W preflight doliczyć cashReturnedCents w każdej skutecznej migawce i zachowanych rewizjach oraz fakty i referencje zwrotów. Bez zmian limitów, decyzji, tabel, poleceń, akcji audytu, testów i funkcjonalności. Nie wykonano testów aplikacji ani formalnego dowodu współbieżności.

DEC-546–550 APPROVED. Obowiązujące doprecyzowania w [58](58-p1-final-approved-contracts.md) — START, ACTIVATE, bootstrap, ruchy i granica pojemności. Pozostałe warunki FINAL-02/03/04, GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.
