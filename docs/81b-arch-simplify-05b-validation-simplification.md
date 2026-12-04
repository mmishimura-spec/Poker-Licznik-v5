# ARCH-SIMPLIFY-05B — końcowe uproszczenie walidacji

Zapis bazowy 05B. Obowiązujące doprecyzowania S08, S10, S11, S14, S24 i S25 po DEC-573/574 są w [aktywnym katalogu](35-home-active-tests.json) i [G1-FINAL-CLOSE](83-g1-final-close.md).

HEAD PR #1 przed zmianami to `7299f5f600e22e25dfdf42b711fa51ac5d09f4af`, a bieżący `main` to jego przodek `f450589e38cded0d6207e018f398998b6d8537fc` (0 commitów tylko na `main`, 23 tylko na gałęzi PR). Właściciel zatwierdził **DEC-566–572**. Niniejszy raport określa zakres prac na podstawie tego zatwierdzenia. Po 05B pozostaje jedno zadanie przygotowawcze **ARCH-SIMPLIFY-05C**, zawierające niezbędny zakres wcześniej nazywany 05D i RBV-01–03. [Rejestr decyzji](09-project-decisions.md) · [Ocena ryzyka](81a-arch-simplify-05a-risk-assessment.md) · [Zadanie 05C](../tasks/ARCH-SIMPLIFY-05C.md)

## Katalog 30 scenariuszy

Podział DEC-566 to **8** finanse i rozliczenia, **6** integralność i recovery, **4** backup, **3** restore, **2** transfer, **2** EMERGENCY, **3** pojemność i **2** PWA oraz aktualizacje. Każdy scenariusz ma warunek odbioru i może obejmować wiele asercji. Pozostają testy jednostkowe, integracyjne i próby bezpieczeństwa. Scenariusze G2 oczekują na implementację. Maszynowa macierz wskazuje istniejące wykonane próby jako dowody częściowe, pośrednie albo historyczne w zakresie retencji. [Macierz scenariuszy i dowodów](traceability/arch-simplify-05b-results.json)

| ID | Scenariusz | Warunek odbioru w aplikacji |
|---|---|---|
| S01 | Rozpoczęcie gry i buy-in | Zatwierdzony skład, plan i dodatnie wpłaty; jeden skutek, zgodne CASH/rezerwa/pula/kolory, po starcie automatyczny lokalny backup bez zewnętrznego zalecenia. |
| S02 | Wielokrotne rebuy | Oddzielne finansowania, brak powtórnego zapisu po retry i brak arbitralnego limitu rebuy; historia rośnie i pozostaje rozliczalna. |
| S03 | Finansowanie z rezerwy | Prawidłowy właściciel, rozliczenie dokładnej kwoty, odmowa o 1 gr powyżej rezerwy i przy nierozstrzygniętym przypisaniu. |
| S04 | Wypłata i zwrot | Wypłata tylko przy dopuszczalnym stanie i rezerwie, REFUND/KEEP rozłączne, brak podwójnego fizycznego wypływu. |
| S05 | Wymiana żetonów | Wartość i każdy kolor zgodne; przy recovery trwałe granice rzeczywistych wymian, odmowa dopasowania wyłącznie do sumy. |
| S06 | Rozliczenie gry | Dokładne zobowiązania indywidualne i pula zero, zwrot właściwych kolorów, atomowy skutek, osobne lokalne miejsca kopii i obowiązek zewnętrzny. |
| S07 | Anulowanie gry | Zwykłe i ze zwrotem, dokładne zamknięcia, brak drugiego zwrotu, zarejestrowany stabilny efekt uruchamia backup tylko w przewidzianej gałęzi. |
| S08 | Korekta rozliczenia | Legalna korekta istniejącego zapisu, zachowane poprzednie rekordy, odwrócenie i poprawny nowy wynik. Finansowa korekta zaleca eksport. |
| S09 | Przerwanie przed zatwierdzeniem operacji | Brak przygotowanego i zatwierdzonego skutku nie upoważnia do fizycznego działania; częściowa transakcja nie pozostawia wpisów. |
| S10 | Przerwanie po fizycznym skutku | Trwały intent, efekty FULL/PARTIAL/NONE/UNKNOWN ze śladem i bez automatycznego powtórzenia. Obowiązkowa odmowa przy niepewności. |
| S11 | Ponowienie zatwierdzonej operacji | Identyczny receipt i jeden skutek; sprzeczna treść, nieaktualna generacja lub nieaktualne uprawnienia odmawiają. |
| S12 | Restart aplikacji | Ponowny odczyt trwałych intencji, bram, zobowiązań i oczekującej kopii, bez resetu i podwójnego skutku. |
| S13 | Konflikt dwóch kart | Na rzeczywistych IndexedDB, Dexie i Web Locks tylko jeden uprawniony writer wygrywa, nie ma fallbacku cross-store. |
| S14 | Odmowa przy niespójnych danych | DATA_INVALID, rozbieżność ROOT/LOCAL, nieznany skutek lub plik diagnostyczny odmawiają bez resetu, aktywacji i zmian finansowych. |
| S15 | Rotacja trzech kopii operacyjnych | Trzy miejsca, przestrzeń na kandydata, zachowanie historii i odczyt VERIFIED przed usunięciem starszej kopii. Oddzielny slot końcowy nie jest ofiarą rotacji. |
| S16 | Ochrona i zastąpienie kopii końcowej | Poprawny pełny lokalny snapshot ostatniej rozliczonej gry pozostaje odrębny. Nieudany zapis/odczyt zachowuje poprzednią kopię, weryfikacja nowej umożliwia zastąpienie. |
| S17 | Eksport i rotacja dwóch kopii zewnętrznych | Dwie poprawne kopie w gestii operatora. Brak rutynowego eksportu po starcie. Obowiązek po rozliczeniu trwa, a wyjątki dla korekty, migracji i transferu pozostają. |
| S18 | Awaria zapisu lub weryfikacji kopii | Częściowy plik, brak miejsca lub brak readback zachowuje poprawny poprzedni punkt, zatwierdzone finanse i możliwość retry bez kolejnego księgowania. |
| S19 | Odtworzenie poprawnej kopii | 19 tabel i trwała historia, ochrona obecnej bazy, nowa generacja, wspólny koordynator, osobna aktywacja po zgodności fizycznej. |
| S20 | Odrzucenie uszkodzonej kopii | Uszkodzony checksum, nieznana wersja, inny TEST/PROD, niestabilny obraz, nieterminalny intent lub diagnostyka nie zmieniają MAIN/LOCAL. |
| S21 | Odtworzenie starszej kopii i kontrola zobowiązań | Poprzednia poprawna gałąź zabezpieczona, nowa RECOVERY_PENDING; żadnego ukrytego łączenia ani zapisu finansów przy niepełnym uzgodnieniu. |
| S22 | Poprawny transfer urządzenia | Dwie aktualne kopie przed rozpoczęciem, RETIRED obu magazynów źródła przed udostępnieniem, niezmienne frozen bytes i osobna aktywacja docelowa. |
| S23 | Przerwany transfer i ochrona przed dwiema aktywnymi gałęziami | Przerwanie przed lub po wycofaniu pozwala wyłącznie na legalny kolejny etap, nie przywraca źródła z samego braku odpowiedzi ani timeoutu. |
| S24 | Utrata urządzenia z możliwością uzgodnienia zobowiązań | Zweryfikowana zewnętrzna kopia i jawne potwierdzenia, indywidualne rzeczywiste zobowiązania dowiedzione, aktywacja po kontrolach. |
| S25 | Utrata urządzenia bez możliwości uzgodnienia zobowiązań | Ten sam CASH/kolory mogą ukryć innych wierzycieli; UNKNOWN pozostawia finanse zablokowane bez wypłaty, fikcyjnego wpisu i zerowania. |
| S26 | Baza zawierająca 480 gier | Reprezentatywne długie gry i wiele rebuy, pomiar pliku, zapasu i czasu na docelowym urządzeniu. Prawidłowy odczyt historii, rozliczenie i weryfikacja kopii. |
| S27 | Brak miejsca podczas operacji finansowej | Brak miejsca przed efektem odmawia zobowiązania, po przyjęciu przechodzi bezpieczne zakończenie lub recovery bez utraty dotychczasowych zapisów i ponownej fizycznej operacji. |
| S28 | Brak miejsca podczas backupu lub restore | Przerwanie zapisu, weryfikacji lub staging, także na wspólnej ścieżce transferu. Zachować poprawne kopie i dane oraz wznowić pod właściwym CAS. |
| S29 | Praca offline i ponowne uruchomienie | Docelowy build startuje offline po restarcie i kontynuuje właściwe recovery. TEST/PROD oraz dane pozostają oddzielone. |
| S30 | Aktualizacja aplikacji z zachowaniem danych | Spójny Service Worker i zasoby, możliwy bezpieczny rollback kodu, trwałe dane bez niewspieranej migracji albo downgrade. |

## Backup 3+1+2

Trzy lokalne kopie operacyjne rotują. Niezależna lokalna kopia ostatniej rozliczonej gry pozostaje w oddzielnym miejscu poza rotacją i zachowuje ostatni prawidłowy punkt do trwałego zapisu i weryfikacji następcy. Operator utrzymuje dwie kopie zewnętrzne. Każdy artefakt zawiera pełny obraz bazy. `EXPORTED` nie oznacza `VERIFIED`. Przy rozliczeniu stabilna migawka może stanowić podstawę obu lokalnych kopii. Niezależność oznacza odrębną retencję i ochronę przed operacyjną rotacją. Szczegóły wiązania z istniejącymi rekordami technicznymi należą do 05C. [Polityka obowiązująca i tabela 12 zdarzeń](30-home-backup-and-restore.md#3-ostateczna-polityka-dec-560)

Zmiany DEC-560 obejmują retencję 5+5, dodatkową kopię końcową po rozliczeniu i usunięcie zalecenia eksportu po rozpoczęciu gry. Rozliczenie zachowuje obowiązek zewnętrzny. Korekta finansowa zachowuje zalecenie. Migracja i transfer wciąż wymagają aktualnych, odczytanych i zweryfikowanych kopii LOCAL i EXTERNAL. Transfer używa odrębnego zamrożonego artefaktu. DEC-565 zachowuje trwały obowiązek zewnętrzny bez blokowania kolejnej gry po obowiązujących kontrolach. Błąd backupu nie cofa finansów. [Aktualność i stabilność](30-home-backup-and-restore.md#2-stabilność-i-aktualność) · [Transfer](31-home-device-transfer.md)

## Pojemność CAP-01–06

| ID | Zachowany wymóg | Scenariusze |
|---|---|---|
| CAP-01 | Kontrola dostępnej przestrzeni przed fizycznym zobowiązaniem, odmowa przy zbyt małym lub nieznanym zapasie. | S26–28 |
| CAP-02 | Konserwatywna rezerwa dla już przyjętego zobowiązania z uwzględnieniem rzeczywiście współistniejących danych, kopii, staging i stanów technicznych. | S26–28 |
| CAP-03 | Rzeczywista obsługa błędu zapisu przed i po skutku. | S27–28 |
| CAP-04 | Ochrona poprzedniej poprawnej bazy i kopii przy przerwaniu zapisu lub importu. | S26, S28 |
| CAP-05 | Wznowienie ze sprawdzalnych trwałych dowodów bez podwójnego działania. | S27–28 |
| CAP-06 | Wykonanie prób na rzeczywistym urządzeniu docelowym. | S26–28 |

DEC-568 zastępuje wymóg pełnego formalnego dowodu 59 etykiet. Pozostają pomiary 23 przykładowych etykiet oraz 59/59 wykonanych odmów z 04C.2. **480 gier** to profil reprezentatywnego zestawu prób, z długimi grami i wieloma rebuy. Obowiązujące limity to 256 MiB pliku i payloadu, 2 MiB rekordu, 5 mln rekordów i głębokość 32. Brak miejsca wymaga odmowy nowego zobowiązania albo bezpiecznego zakończenia lub recovery już zaakceptowanego. Brak limitu liczby gier lub rebuy. GAP-011 pozostaje OPEN do wymaganych dowodów. [Rachunek pojemności](65-final-04-capacity-proof.md) · [Próbki 04C.2](80b-arch-simplify-04c2.md)

## Rozdział prac i bram

| Termin | Zakres |
|---|---|
| **05C i G1 — IMPLEMENTATION READY** | Rozstrzygnąć krytyczne reguły i ujednolicić kontrakty, potwierdzić dokładną matematykę, opisać granice atomowości, CAS, receipt/replay i recovery oraz realny projekt rezerwy. Związać aktywne decyzje z asercjami i przygotować plan implementacji oraz testów. Wymagana oddzielna zgoda właściciela przed rozpoczęciem kodu. |
| **Podczas implementacji** | Egzekwować kontrakty w prawdziwych IndexedDB/Dexie, Web Locks, Service Worker i magazynie plików. Wykonać właściwe testy modułów, niezależne fixture, rzeczywiste przerwania i próby na docelowym urządzeniu. Rozdzielić TEST i PROD. |
| **G2 — PRODUCTION READY** | Wykonać S01–S30 i potrzebne warianty, zachować wszystkie 17 regresji v4, niezależne orakle i audyt, minimum 95% linii krytycznych domen, wszystkie krytyczne gałęzie i zero Critical/High. Urządzenie docelowe ma priorytet. Wsparcie kolejnych platform wymaga ich weryfikacji. Oddzielna zgoda właściciela przed publikacją. |
| **Zastąpione** | Katalogowe liczności jako nadrzędna brama, dawny podział G0–G5, wymóg formalnego dowodu wszystkich 59 etykiet, rozbudowa modeli jako oddzielny program prac oraz pełna regresja przy każdej redakcji dokumentacji. Retencja 5+5 i zalecenie eksportu przy rozpoczęciu gry są zapisami historycznymi. |

**Rzeczywiste blokery G1** to brak pełnej spójności aktywnych reguł źródła i zobowiązań kasowych przy korekcie i EMERGENCY, brak kompletu krytycznych powiązań i granic trwałego skutku w GAP-001/002, projekt rezerwy w GAP-011 oraz spójny kontrakt i plan z krytycznymi oczekiwaniami. Uzgodnienie finansów wymaga wiarygodnego dowodu per właściciel, także gdy agregaty są zgodne. Przy niedostatecznym dowodzie obowiązuje odmowa bez księgowania i bez odblokowania. DEC-566–572 nie wprowadzają nowej metody rozliczenia niesprawdzonych roszczeń. [Ocena 05A](81a-arch-simplify-05a-risk-assessment.md) · [Bramy](37-home-implementation-readiness.md)

Każdy z **14 GAP** ma w macierzy osobne pola przed G1, podczas implementacji, w G2 i dla zastąpionego zakresu. GAP-007/008/009/010/013 zachowują przed G1 spójność krytyczną, śledzenie i plan, a wykonanie techniczne przenosi się do odpowiedniego modułu. GAP-003/004/005/006/012/014 pozostają przypisane do właściwych etapów, z niezależnym krytycznym oczekiwaniem przed kodem i działającym dowodem przed G2. B03 zachowuje odmowę po DEC-562, B04 wymaga jednoznacznego przypisania, B05 trwałych granic wymiany, B06 dowodów działających po restarcie i imporcie. Żaden GAP nie zmienia statusu w tym etapie. [Rejestr GAP](traceability/gaps.json) · [Macierz 05B](traceability/arch-simplify-05b-results.json)

## Zachowanie dowodów i kolejny krok

Zachowano wszystkie testy i artefakty 735 modeli, w tym modelowe próby 5+5. Generator dowodów FINAL-05 nadal odtwarza historyczny zakres 565 decyzji. DEC-566–572 mają odrębny ślad w rejestrach i macierzy 05B. Prowadzenie jednego wzorca dowodu zamiast powtarzanych modeli wymaga utrzymania powiązania do indywidualnych decyzji. W 05C trzeba jawnie rozliczyć próby sprzeczne z nową polityką, w tym 5+5 i zalecenie eksportu po rozpoczęciu gry, bez nadpisywania ich historycznych wyników. Dopiero po konsolidacji wykonać jedną regresję aktywnych modeli. [Zapis 735 prób](traceability/final-05-results.json) · [Zadanie 05C](../tasks/ARCH-SIMPLIFY-05C.md)

**GAP-001–014 OPEN · B06 OPEN · FINAL-05 OPEN · R1.4E PAUSED · G1 BLOCKED.** Zakres 05B obejmuje zatwierdzone decyzje, dokumentację, macierz oraz zachowanie odtwarzalności wcześniejszych dowodów.
