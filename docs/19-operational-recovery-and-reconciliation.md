# Procedury awaryjne i uzgodnienia — specyfikacja 1.1
DEC-100–117 zatwierdzone. DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED.
- DEC-100: Rozszerzenie do sześciu statusów, w tym PHYSICAL_CONFIRMED i RESOLVED_PARTIAL.
- DEC-101: Dokończenie, zatwierdzenie rzeczywistej części lub fizyczne odwrócenie.
- DEC-102: Domyślnie rezerwa gracza, z możliwością zwrotu lub dokończenia rozdania.
- DEC-103: Maksymalnie jeden niezakończony zamiar operacji w danym momencie.
- DEC-104: Obowiązkowa kontrola gotówki przed każdą grą i po jej rozliczeniu.
- DEC-105: Wprowadzenie kwoty całkowitej lub przeliczenie według nominałów.
- DEC-106: Tolerancja różnic kasowych: zero groszy.
- DEC-107: Bez dodatkowych kont, różnice ewidencjonowane w cashReconciliations.
- DEC-108: Fizyczne uzupełnienie niedoboru z trwałym zapisem zamiaru i audytem, bez zwiększania sald graczy.
- DEC-109: Blokada operacji finansowych do rzeczywistego wyjaśnienia nieznanej różnicy kasowej.
- DEC-110: Tolerancja wartości puli żetonów: zero groszy.
- DEC-111: Blokada rozliczenia do pełnego uzgodnienia kolorów.
- DEC-112: Potwierdzona utrata żetonów: przeniesienie do kategorii brakujące, bez wpływu na finanse.
- DEC-113: Przerwana wymiana: dokończenie lub fizyczne odwrócenie z zachowaniem równej wartości.
- DEC-114: Brak funkcji administracyjnego pomijania blokad.
- DEC-115: Rozszerzenie istniejących tabel, nadal 19 tabel.
- DEC-116: Trwała historia wszystkich kroków, przyczyn i powiązanych transakcji.
- DEC-117: Minimum 95% pokrycia linii oraz wszystkie wymagane scenariusze AR.
## Zasady
Oddzielić fizyczną gotówkę, księgę i fizyczne żetony. Nie ponawiać fizycznego przekazania automatycznie, nie usuwać zatwierdzonych transakcji, nie tworzyć fikcyjnych zapisów ani obciążać graczy niedoborem. Uzasadnienie i audyt każdego kroku. Offline, idempotencja, CAS, atomowy commit księgi i ruchów. Niepewność blokuje nowe operacje finansowe i ruchy.
## Zamiar
Maksymalnie jeden niezakończony zamiar na bazę. PREPARED, PHYSICAL_CONFIRMED, RECOVERY_REQUIRED są nieterminalne; COMMITTED, CANCELLED, RESOLVED_PARTIAL terminalne. Przed każdym fizycznym przekazaniem zapisać trwały zamiar z planem, rewizją, ID i kluczem idempotencji. Dotyczy wpisowego, carry, dokupień, wypłat, wymiany, zwrotu przy rozliczeniu, anulowania, fizycznej korekty i uzupełnienia niedoboru. Czysta korekta ewidencyjna nie wymaga fizycznego zamiaru. Potwierdzenie operatora PHYSICAL_CONFIRMED nie jest niezależnym dowodem. Atomowo zapisać księgę, ruchy, stan, rewizję i status terminalny; sukces dopiero po commit. PREPARED/PHYSICAL_CONFIRMED/RECOVERY_REQUIRED po restarcie wymagają weryfikacji; terminalne nigdy nie są ponawiane. CANCELLED tylko po potwierdzeniu braku skutków netto; zachować ślad wszystkich fizycznych kroków. RESOLVED_PARTIAL księguje faktycznie wykonaną część, nie automatycznie resztę. Nieznana kwota/ilość to null, nie zero.
## Odzyskiwanie
Ustalić rzeczywiste wpłaty, wypłaty, ilości każdego koloru i oba kierunki ruchu; porównać z planem i stanem odniesienia. Pełne potwierdzenie: commit bez powtórnego przekazania. Częściowe: zatwierdzić rzeczywistą część jeśli spełnia wszystkie reguły, dokończyć lub fizycznie odwrócić. Przed każdym dodatkowym fizycznym krokiem trwale zapisać jego plan w tym samym zamiarze (nie tworzyć drugiego aktywnego zamiaru), potem potwierdzenie; restart nie może zakładać wykonania. Nierówna wymiana nie może być zatwierdzona. Niepewność pozostawia blokadę. Korekta wieloetapowa nie może być anulowana po fizycznym skutku bez jego rozliczenia. Szczegółowy kontrakt identyfikatorów kroków, CAS rewizji technicznej/biznesowej i rekonstrukcji zależności pozostaje do dopracowania.
## Wzorce księgowań (PLN, Wn/Ma)
A: wpisowe 10, gotówka i żetony przekazane przed awarią: Wn CASH 10, Ma GAME_POOL 10; bez ponownego przekazania.
B: dokupienie 20 gotówki, żetony 15: Wn CASH 20, Ma GAME_POOL 15, Ma PLAYER_RESERVE 5. Domyślnie rezerwa, alternatywnie dokończenie wydania lub zwrot nadwyżki; przy zwrocie zachować oba rzeczywiste przepływy (np. pierwotna wpłata jak wyżej, Wn rezerwa 5 Ma CASH 5 w tej samej partii odzyskania; nie zwykła wypłata w grze).
C: wypłata plan 30, rzeczywista 20, saldo 50: Wn PLAYER_RESERVE 20 Ma CASH 20, saldo 30. Dokończenie najwyżej pozostałych 10.
D: wydano żetony 20 bez gotówki: blokada do potwierdzonego pobrania, zwrotu żetonów lub zaakceptowanego finansowania z rezerwy; przy rezerwie Wn PLAYER_RESERVE 20 Ma GAME_POOL 20.
E: awaria po commit przed komunikatem: żadnego dodatkowego zapisu.
F: księga 250, fizycznie 230, wypłata 20 powiązana z wcześniejszym trwałym intentem i potwierdzonym skutkiem: recovery księguje Wn PLAYER_RESERVE 20 Ma CASH 20 dokładnie raz. Przy CR04 bez takiego śladu obowiązuje odmowa zgodnie z DEC-573 i 64.
G: podwójnie zapisana wpłata 20 do rezerwy: Wn PLAYER_RESERVE 20 Ma CASH 20, odwrócenie wskazuje błędny zapis; przy zależnej grze wymagana spójna korekta według 13.
H: księga 250, fizycznie 240, księga poprawna: odnalezienie lub fizyczne uzupełnienie 10 z trwałym zamiarem i audytem, bez księgowania i bez zmiany sald.
I: księga 250, fizycznie 260, nieznane źródło: blokada do identyfikacji pominiętej operacji lub właściciela i rzeczywistego zwrotu środków obcych; bez fikcyjnej wpłaty.
## Kontrola gotówki
Różnica = rzeczywista minus księgowa, tolerancja zero. Kwota całkowita albo licznik nominałów PLN (banknoty 10/20/50/100/200/500 zł, monety 1/2/5 zł i 1/2/5/10/20/50 gr). Obowiązkowo przed każdą grą, po rozliczeniu, przy inicjalizacji, po przerwanym przepływie, korekcie gotówkowej, odtworzeniu i transferze. Przed nową grą kontrola aktualna; po rozliczeniu wymagana przed kolejną zwykłą operacją finansową (proponowany szczegół egzekwowania). Opcjonalna po zwykłej wpłacie/wypłacie i na żądanie. CR01 błąd liczenia: przeliczyć; CR02 przerwana operacja: odzyskać; CR03/04 pominięta wpłata/wypłata: stosować ograniczenia DEC-562 i DEC-573 z 64. Nowe dodatnie CR04 bez intentu jest wyłączone przy obecnych dowodach; CR05 błędna kwota: odwrócenie i poprawny zapis; CR06 duplikat: odwrócenie; CR07 fizyczny niedobór: odnaleźć/uzupełnić; CR08 nadwyżka: ustalić źródło/właściciela; CR09 starszy backup: rekonstrukcja potwierdzonych operacji; CR10 nieznana: blokada. Sam powód nie wystarcza; ponowne przeliczenie i zero różnicy. CASH = rezerwy + pule; brak dodatkowych kont niedoborów/nadwyżek. Trwały nieuzupełniony niedobór pozostaje zablokowany; brak zatwierdzonej procedury odpisu. Rekonstrukcja nie może omijać ograniczeń korekty ani tworzyć ujemnych sald.
## Żetony
DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED.
Wartość podliczona musi być identyczna z GAME_POOL, tolerancja zero. Porównać per kolor oczekiwane wydane netto i rzeczywiście podliczone/odebrane ilości. Przykład: 20/30/40/20/28 szt. nominałów 5/10/20/50/100 gr = 50 zł; 20/30/45/18/28 = 50 zł, ale +5 zielonych i -2 czarne: blokada. Przeliczyć, sprawdzić kasetkę, wyjaśnić i udokumentować rzeczywistą niezarejestrowaną wymianę (jeśli potwierdzona: 2×50 gr do kasetki, 5×20 gr do gry, bez księgowania gotówki), ponownie porównać wszystkie kolory i wartość. Nie wymuszać zgodności fikcyjnym ruchem ani zmieniać wyniku. Jeśli nie da się uzgodnić, pozostawić blokadę. W trakcie odzyskiwania zachować rzeczywiste obserwacje bez przedwczesnego zamknięcia puli; szczegółowy kontrakt korekty ruchów w COUNTING wymaga audytu. Po uzgodnieniu zwrot rzeczywistych ilości i rozliczenie atomowo; inwentaryzacja po wykrytej różnicy przed następną grą.
Per kolor całkowite = dostępne + w grze + wyłączone + brakujące. Inwentaryzacja per kolor/kategoria: błąd liczenia przeliczyć; potwierdzona utrata STOCK_MISSING, odnalezienie STOCK_FOUND, uszkodzenie STOCK_DISABLE, przywrócenie STOCK_ENABLE, zakup STOCK_ADD, wycofanie STOCK_REMOVE, błąd ewidencji REVERSAL/INVENTORY_ADJUSTMENT. Nieznana różnica blokuje. Przykład poza grą: 100 zielonych i 100 pomarańczowych, fizycznie 98/99; potwierdzona utrata przenosi 2/1 do brakujących, nominalnie 1,40 zł, bez zmiany gotówki i sald. Nie trzeba odkupywać żetonów po potwierdzonym braku, ale nie wolno w ten sposób obejść uzgodnienia aktywnej puli. Przerwana wymiana 1 zł na 10×10 gr, wydano 6: wydać pozostałe 40 gr w dostępnych nominałach albo odebrać 6 i zwrócić 1 zł; brak księgowania finansowego.
## Blokady
Niepewny zamiar lub nieznana różnica kasowa: blokada nowych finansów, rozdawania, wymiany, rozliczenia, aktualizacji i zwykłego importu; dozwolone odczyt, kontrola, inwentaryzacja, odzyskanie, eksport i ściśle naprawcza operacja. Niezgodna kasetka: blokada nowej gry, wydawania i rozliczenia przy różnicy kolorów; wypłata tylko poza grą przy zgodnej gotówce i braku niepewności. Brak administracyjnego obejścia. Specjalne odtworzenie zgodnie z 16, nie jako sposób ominięcia blokady.
## Model (19 tabel)
Normatywne ścisłe rekordy operationIntents/cashReconciliations/chipInventories w [60](60-final-02-operation-and-control-contracts.md). Reguły domenowe i sześć statusów intentu powyżej bez zmian. Cztery statusy kontroli, macierze przyczyn/rozwiązań i pełna historia obserwacji; żadnego bypass.

## Testy
- AR01: Awaria przed zapisem zamiaru: brak skutków.
- AR02: Awaria po zapisie: odzyskiwanie.
- AR03: Po pobraniu gotówki: bez ponownego pobrania.
- AR04: Po wydaniu żetonów: weryfikacja finansowania.
- AR05: Po potwierdzeniu: dokończenie księgowania.
- AR06: Po commit: brak duplikatu.
- AR07: Częściowa wpłata: rzeczywista kwota.
- AR08: Częściowa wypłata: rzeczywista kwota.
- AR09: Częściowe wydanie: nadwyżka do rezerwy.
- AR10: Wydanie bez finansowania: blokada.
- AR11: Dokończenie operacji: poprawny commit.
- AR12: Fizyczne odwrócenie: brak fikcyjnych zapisów.
- AR13: Ponowna awaria odzyskiwania: wznowienie.
- AR14: Podwójne zatwierdzenie: jedno księgowanie.
- AR15: Nieznana kwota: null i blokada.
- AR16: Zgodna gotówka: brak różnicy.
- AR17: Błąd liczenia: ponowne przeliczenie.
- AR18: Niedobór 1 gr: blokada.
- AR19: Nadwyżka 1 gr: blokada.
- AR20: Pominięta wpłata: poprawna korekta.
- AR21: Pominięta wypłata: poprawna korekta.
- AR22: Podwójna transakcja: odwrócenie.
- AR23: Nieznany niedobór: brak fikcyjnych zapisów.
- AR24: Uzupełnienie niedoboru: salda bez zmian.
- AR25: Nieznana nadwyżka: blokada.
- AR26: Próba pominięcia blokady: odrzucenie.
- AR27: Niezgodna wartość żetonów: blokada.
- AR28: Niezgodne kolory mimo zgodnej wartości: blokada do uzgodnienia.
- AR29: Samo uzasadnienie różnicy kolorów nie odblokowuje.
- AR30: Brak wymaganej inwentaryzacji: blokada nowej gry; rozbieżność kolorów blokuje rozliczenie.
- AR31: Potwierdzona utrata: STOCK_MISSING.
- AR32: Odnalezienie: STOCK_FOUND.
- AR33: Uszkodzenie: STOCK_DISABLE.
- AR34: Nieznana różnica ilościowa: blokada.
- AR35: Przerwana wymiana: bezpieczne dokończenie.
- AR36: Nierówna wymiana: brak zatwierdzenia.
- AR37: Backup oczekującej operacji: zachowanie zamiaru.
- AR38: Starsza kopia: wyjaśnienie rzeczywistych różnic.
- AR39: Losowe awarie: niezmienniki.
- AR40: Odzyskiwanie offline na iPadOS/iOS/Android.
Minimum 95% pokrycia linii procedur awaryjnych; wszystkie AR obowiązkowe. Dodatkowo sprawdzić jeden aktywny zamiar, obowiązkową kontrolę przed/po grze, brak obejścia DEC-111 w korekcie i ponowną awarię każdego kroku fizycznego. Testy niewykonane.

Uzgadnianie i odzyskiwanie obejmuje wszystkie colorId z właściwej migawki i rzeczywiste ilości, bez stałej liczby kolorów; DEC-111 bez zmian.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

## DEC-245–280
Niezmienne plany, osobne obserwacje, wersjonowane kroki i zachowanie pierwotnych różnic. DEC-111 bez zmian. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

## Doprecyzowanie DEC-111 — DEC-534
Doprecyzowanie DEC-111: rozliczenie rozgrywki wymaga jednoczesnej pełnej zgodności wartości finansowej puli oraz ilości żetonów każdego koloru ze stanem ewidencyjnym wynikającym ze wszystkich zatwierdzonych ruchów. Dopuszcza się uwzględnianie rzeczywistych, udokumentowanych i zweryfikowanych ruchów nieplanowanych zgodnie z DEC-532 i DEC-533. Uzgodnienie nie może polegać na modyfikacji pierwotnej historii, fikcyjnych ruchach, automatycznym wyrównywaniu różnic ani zmianie wyników finansowych. Niewyjaśniona rozbieżność wartości lub ilości dowolnego koloru uniemożliwia rozliczenie. Zachowuje się zerową tolerancję, obowiązek inwentaryzacji po wykryciu różnicy oraz zakaz rozliczenia niezweryfikowanego.
Oczekiwane ilości wynikają z zatwierdzonej ewidencji netto danej sesji (w tym rzeczywistych, prawidłowo zatwierdzonych ruchów recovery), nie z samego planu wydania ani z niezatwierdzonej obserwacji. Pozostałe warunki domenowe i bezpieczeństwa zachowane. Szczegóły: [42 §11](42-p1-write-safety.md).

## Klasyfikacja skutków recovery — DEC-535
Wariant A, doprecyzowanie DEC-533: PARTIAL obejmuje wszystkie znane, niezerowe skutki fizyczne niezgodne z planem, w tym wykonanie częściowe, przekroczenie planowanej ilości i odmienne ruchy. Jeśli choć jeden wymagany skutek pozostaje nieznany, obowiązuje UNKNOWN. NONE wymaga potwierdzenia braku skutków fizycznych brutto, nie tylko zerowego bilansu netto. FULL oznacza znany skutek w pełni zgodny z planem. Klasyfikacja nie stanowi zgody na automatyczne rozliczenie; zachować DEC-111, DEC-532–534 i trwały plan przed każdym dodatkowym krokiem fizycznym. Bez dodatkowych klasyfikacji, stanów, tabel, poleceń, zdarzeń audytowych i funkcjonalności.
Szczegóły: [42 §13](42-p1-write-safety.md). Nie zmienia statusów OperationIntent ani warunków rozliczenia.

P1-FIN: [47 §1–2](47-p1-fin-evidence-and-corrections.md). Kompensacja nie zastępuje obowiązkowego ujęcia rzeczywistych przepływów brutto (wzorzec B); dowody rozliczenia pozostają w istniejącym zamiarze.

P1-FIN po DEC-540: [48](48-p1-fin-final-contracts.md) — tożsamość finansowania, dowody przypisania grupowego i atomowa korekta; pozostałe warunki jawnie OPEN. Bez zmiany reguł finansowych.

P1-FIN: [49](49-p1-fin-funding-surplus-contract.md) — cashReturnedCents, skuteczna nadwyżka E, równanie D+R=A+E+F, zachowanie brutto i zakaz ponownego zwrotu. Zależności P1-DATA/P1-FINAL nadal OPEN; G1 BLOCKED.

DEC-551–552 APPROVED: [64](64-final-03-approved-cash-and-process-contracts.md) — normatywne dowody kasowe, rozłączne stage CASH_MISMATCH_RESOLVED, terminalne PROCESS_FAILED i historia prób migracji. Zastępuje wcześniejsze otwarte propozycje, bez rozszerzenia funkcjonalności. GAP-001/002/011 do kontroli końcowej, G1 BLOCKED.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.


## DEV-04-FINAL — obowiązujące doprecyzowanie 2026-12-04

DEC-575: Wariant B. Przy obecnym kontrakcie dowodowym wyłączyć dodatnią ścieżkę CR08 FOREIGN_CASH_RETURN: brak trwałego jednoznacznego dowodu rzeczywistego właściciela, podstawy i nierozliczenia faktu. Odmowa przed PREPARED i instrukcją fizyczną; zachować MISMATCH, blokadę, historię, księgę i salda. Nie tworzyć fikcyjnego gracza, finansowania, faktu ani receipt sukcesu. Ponowienie, restart i restore nie obchodzą bramy. Zachować rozpoznanie przyczyny, ponowne liczenie i inne niezależnie legalne uzgodnienia; FINAL_RECONCILED tylko po udowodnionej przyczynie i aktualnym pełnym liczeniu z różnicą zero. Nie dodawać dowodu ani struktury. Doprecyzowuje DEC-551/556/562/573.

Powyższe bramy mają pierwszeństwo przed wcześniejszymi opisami dodatnich ścieżek w tym dokumencie. Zachować historyczne kształty kontraktów; ich poprawność strukturalna nie upoważnia do wykonania. Nie zmieniać historycznych wyników testów.
