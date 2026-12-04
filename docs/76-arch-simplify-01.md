# ARCH-SIMPLIFY-01 — przegląd architektury Poker Licznik v5

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

Baza przeglądu to `139b11964c9a380a8df0303740d350e194c008a7` na PR #1 po R1.4D. Warianty i macierze są propozycją do decyzji właściciela. **R1.4E wstrzymano na czas przeglądu. B06 OPEN, GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** [Wynik R1.4D](75-final-05-r14d-durable-contracts.md) · [Macierz wpływu](traceability/arch-simplify-01-impact.json).

## Warianty i rekomendacja

| Wariant | Odtwarzanie i przewidziane zobowiązania | Koszt wyboru |
|---|---|---|
| **A — obecny model** | Jedna rodzina HomeSnapshotV1, obudowy NONE i PASSWORD. Zachowuje dopuszczone przypadki backupu i restore nierozliczonego intentu pod szczególnym recovery, odrębnymi bramami i nową generacją. DEC-553 pozwala na rekonstrukcję pominiętego finansowania przy kompletnym wiarygodnym dowodzie. | Największy zbiór ścieżek zweryfikowania. B03 pozostaje zablokowany przy braku reguły wiarygodności DEC-557. Zachowuje ochronę szyfrowanych kopii zewnętrznych. |
| **B — stabilne kopie i lokalne recovery** | Ścisły JSON NONE z SHA-256, również przy stabilnej aktywnej grze. Nierozliczony intent pozostaje źródłem lokalnym. Zwykłe przywrócenie, import transferowy i przejęcie awaryjne współdzielą koordynator, ale zachowują własne warunki. Pięć poprawnych kopii lokalnych i pięć zewnętrznych. Diagnostyka osobno. Nowa rekonstrukcja aktywnego finansowania bez intentu wyłączona. | Mniej gałęzi importu i formatów. Nierozliczona przerwa może opóźnić bieżącą odtwarzalną kopię. Stara kopia może pominąć realne zobowiązania. NONE obniża ochronę prywatności pliku. |
| **B z ochroną PASSWORD** | Ten sam stabilny zakres i lokalne recovery co B, z obydwiema obecnymi obudowami. | Zachowuje opcjonalną poufność i większość uproszczeń domenowych. Pozostawia trzy typy kryptograficzne w grafie backupu oraz drugi profil pojemności i testów. |
| **C — B i procedura awaryjnego zakończenia** | Stosuje blokadę po utracie urządzenia. Przy kompletnych dowodach prowadzi do istniejącego rozliczenia albo anulowania. Odrębny tryb finansowego zamknięcia przy niepełnych dowodach wymaga osobnego kontraktu wierzytelności i pozostaje poza rekomendacją. | Procedura bez rozstrzygnięcia sald chroni przed dalszym ryzykiem, a zamknięcie może nie być możliwe. Ścieżka wydzielania roszczeń spornych byłaby nową regułą biznesową. |

Rekomendowany jest **B pod warunkiem zaakceptowania jawnego ryzyka prywatności oraz mierzalnej polityki kopii poza urządzeniem**. Jeśli pliki mogą trafiać na współdzielone nośniki albo właściciel wymaga ochrony pliku poza kontrolowanym urządzeniem, rekomendowany jest B z PASSWORD. Dla sytuacji katastroficznej rekomenduję procedurę zatrzymania i uzgodnienia z C oraz użycie istniejących ścieżek zamknięcia po uzyskaniu dowodów. [Normatywny backup](30-home-backup-and-restore.md) · [Transfer](31-home-device-transfer.md) · [Decyzje](09-project-decisions.md).

## Kopia, lokalne recovery i diagnostyka

**Kandydat predykatu stabilności.** W spójnym odczycie wszystkich 19 tabel V0–V6 oraz aktualne uprawnienia przechodzą. Brak nieterminalnego `operationIntent` i nierozliczonego kroku, niedokończonego przejścia ROOT/LOCAL lub procesu wersji, niewyjaśnionej różnicy, `UNKNOWN` i innego otwartego ryzyka fizycznego. Stan gry sam nie rozstrzyga. Trwały szkic bez efektu fizycznego może pozostać częścią migawki, również przy aktywnej grze. Ukończone przejście blokady transferowej dopuszcza zamrożenie `TRANSFER_PENDING` z rekordem `PREPARING`, pod warunkami planowanego transferu. Stabilna kopia aktywnej gry nie rozszerza uprawnień do planowanego transferu w grze. Otwarta kontrola z niepotwierdzonym wymaganym wynikiem odracza zwykłą kopię. Koszt takiego odroczenia należy zmierzyć. [ROOT i projekcja](61-final-02-root-history-and-backup-contracts.md) · [Reguły aktualności kontroli](62-final-03-atomic-write-and-recovery-contracts.md).

Po atomowym odczycie można obliczyć JSON i checksum poza transakcją. Rejestracja i użycie kopii jako aktualnej wymagają ponownego porównania pod blokadą/CAS z bazą, środowiskiem, instalacją, generacją, schematem, B/R i stabilnością. `technicalRevision` nadal chroni właściwe write set i preflight. Jeśli podczas eksportu powstał intent lub nowa rewizja, poprawnie zamrożony plik może pozostać starszym stabilnym punktem. Nie otrzymuje automatycznie statusu aktualnej kopii. Same timestamps nie wystarczają. Nie zwiększać R wyłącznie przez ponowny odczyt i bookkeeping. Nie zwalniać rezerwy terminalnej, aby wygenerować kopię. [Rewizje i zabezpieczenia](34-home-contracts-and-safety.md) · [Cykl artefaktu A1–A5 i AF](63-final-03-technical-process-contracts.md).

Po przerwaniu operacji ten sam lokalny plan, intent, obserwacje i receipt służą do ustalenia rzeczywistych skutków. Dopuszczone są tylko dotychczasowe dokończenie brakującej części, zapis potwierdzonego skutku albo rzeczywiste fizyczne odwrócenie po odpowiedniej procedurze. Niedokończony intent pozostaje w bazie przy odmowie backupu. Utrata odpowiedzi po commicie kieruje do historycznego receipt, a nie do powtórki gotówki albo ruchu żetonów. Kopia stabilna nadal zawiera terminalne intenty, wszystkie zatwierdzone dowody, historię rewizji, audyt i księgę. [Recovery](19-operational-recovery-and-reconciliation.md) · [Zapis i receipt](62-final-03-atomic-write-and-recovery-contracts.md).

**Retencja i diagnostyka.** Lokalnie rotować dopiero po trwałym zapisie i ponownym odczycie nowej kopii, z zachowaniem pięciu dotychczasowych poprawnych plików do tego momentu. Operator utrzymuje pięć osobnych zewnętrznych kopii. Plik lokalny na utraconym urządzeniu nie wchodzi do RPO katastroficznego. Rutynowa diagnostyka ma osobny rozpoznawalny typ i kontrolę dostępu, minimalny raport błędów, bez sekretów i jawnych danych graczy. Jeśli baza jest uszkodzona lub niestabilna, zachowanie surowych danych do postępowania dowodowego musi być odrębne od zredagowanego raportu, ograniczone dostępem, po jawnej autoryzacji i z ochroną danych odpowiednią dla nośnika. Żaden plik diagnostyczny nie wchodzi do rotacji, nie jest `VERIFIED`, nie nadaje uprawnień i nie jest wejściem restore. Jeżeli nie da się bezpiecznie zachować dostępnego źródła i dowodów, zatrzymać wymianę danych zamiast niszczyć jedyny zapis. [Backup i prywatność](30-home-backup-and-restore.md) · [Kontrakty błędów](40-p1-settings-errors-commands.md).

## Wspólny import, authority i wersje

Wspólna ścieżka obejmuje sprawdzenie dokładnych bajtów, parser i staging V0–V6, ochronę istniejącej gałęzi, Web Lock oraz ponowienie kontroli preconditions pod CAS. Następnie następuje atomowa wymiana wszystkich 19 tabel w MAIN, nowa generacja i lokalna tożsamość docelowa, dwa powiązane receipt z etapem LOCAL pomiędzy nimi, a po FINAL odrębna aktywacja dopiero po wymaganych kontrolach fizycznych. Dostęp do finansów wymaga zgodności obu magazynów. Trwały stan `RETIRED` poza importowaną bazą nie może pochodzić z pliku i nie może zostać nadpisany zwykłym restore. [Staging](46-p1-approved-restore-and-cash-contracts.md) · [Etapy](44-p1-staged-receipts-and-validation.md) · [Macierz zapisu](62-final-03-atomic-write-and-recovery-contracts.md).

| Wejście | Niezależne warunki |
|---|---|
| STANDARD | Dopuszczona stabilna kopia LOCAL/EXTERNAL, zgodny cel, ochrona poprzedniej poprawnej gałęzi i autoryzacja starszej kopii. Przy niestabilnym celu najpierw lokalne recovery. Przy prawdziwie niedostępnym lub uszkodzonym źródle właściwa procedura awaryjna. |
| TRANSFER | Wyłącznie rzeczywisty zgodny zamrożony artefakt z transferId i właściwym pochodzeniem. Dostępne źródło doprowadza oba magazyny do trwałego RETIRED i FINAL **przed** udostępnieniem pliku. Po awarii udostępnia tylko identyczny plik. Cel używa jawnego potwierdzenia, pozostaje RECOVERY_PENDING, a replay nie nadpisuje późniejszej gałęzi. |
| EMERGENCY | Ostatnia dostępna poprawna zewnętrzna kopia i jawne potwierdzenia istniejącej procedury utraty. Gdy źródło wróci, operator je wycofuje. Brak kontaktu ze źródłem nie stanowi dowodu, że zostało wycofane. Brak globalnej blokady offline. |

Zachować niezależne wersje buildu, schematu i kontraktów oraz 24 bramy. Nieznana wersja, tryb, niedopuszczona obudowa i różne środowiska powodują odmowę bez resetu. W A PASSWORD nadal działa zgodnie z kontraktem. W B PASSWORD stanowi niewspieraną obudowę, nigdy „zły checksum” ani niejawna konwersja. DEC-555 pozwala na ścisłą bazę przed pierwszym PROD, bez tworzenia fikcyjnej migracji. Jeśli istnieje rzeczywiście wdrożony format, obsługa lub odrzucenie wymaga odrębnej decyzji i zgodnego staging. Migracje pozostają sekwencyjne, porównują indywidualne salda, ruchy i historię, wymagają aktualnej zweryfikowanej kopii i nie wykonują automatycznego downgrade. Zmiana ochrony backupu nie zmienia hashy domenowych. [Wersje i projekcja](61-final-02-root-history-and-backup-contracts.md) · [DEC-555](09-project-decisions.md) · [Domeny hasha](34-home-contracts-and-safety.md).

## DEC-551, DEC-553 i DEC-556–558

| Decyzja | Skutek w B i utrzymane bariery |
|---|---|
| DEC-551 **MODIFY** | Zachować ponowne liczenie i powiązany istniejący intent (CR01/02), odwrócenie konkretnej błędnej/zdublowanej pozycji (CR05/06), uzupełnienie faktycznego niedoboru bez zwiększenia sald (CR07) i udokumentowany zwrot obcej gotówki właściwemu właścicielowi przez intent (CR08). Ewidencyjna pominięta wypłata CR04 lub dozwolona korekta niewchodząca w DEC-553 wymaga dowodu właściciela, właściwego miejsca w historii, podstawy i braku drugiego skutku. CR03/09 nie mogą stworzyć nowego finansowania aktywnej gry bez istniejącego intentu. `RECORD_COMMITTED` nie odblokowuje kasy. `FINAL_RECONCILED` wymaga objaśnionej przyczyny i nowego pełnego liczenia z różnicą zero. CR10 pozostaje blokadą. |
| DEC-553 **SUPERSEDE** | W B odmowa każdej nowej rekonstrukcji aktywnego funding bez intentu i bez odtwarzania fizycznego ruchu. Zachować historię dokumentacyjną, decyzję, testy A i dowody zachowanego finansowania. Nie zamieniać wcześniejszych faktycznych zapisów na inny rodzaj provenance. Udokumentowana korekta istniejącego finansowania przez legalny proces z DEC-540 jest odrębną operacją. |
| DEC-556 **KEEP** | Wszystkie wymagane dowody zatwierdzonego skutku pozostają trwałe, atomowe i niezmienne oraz przechodzą po restarcie i imporcie. Nie powierzać walidacji poprzedniemu procesowi, diagnostyce ani oraklowi. |
| DEC-557 **MODIFY** | Polityka wiarygodności pozostaje warunkiem dla zachowanych rzeczywistych rekonstrukcji i dla wariantu A. Techniczny lokator pozwala sprawdzać zasięg i ponowne użycie tej samej referencji w gałęzi. Nie dowodzi tożsamości fizycznego faktu pomiędzy różnymi referencjami. B ogranicza nowe użycie. Nie przypisuje automatycznie źródła do już istniejących zobowiązań. |
| DEC-558 **KEEP** | Zarówno w lokalnym recovery, jak i dla terminalnego skutku później odtworzonego z kopii, wymiana ma uprzednio zapisane granice faktów. Każda grupa bilansuje per sesja, właściciel, wersja zestawu i kierunek, z trwałymi linkami do rzeczywistych ruchów. Nie grupować z samych sum albo późniejszego audytu. |

B03 ubywa jako pozytywna ścieżka nowego commita B. Brak tożsamości pozostaje problemem przy ocenie wcześniejszych zapisów i w A. B04 wymaga tych samych jednoznacznych przypisań części CASH i carry albo rozłącznych transakcji. B05 zachowuje dowód granic. B06 nadal wymaga pełnej trwałej walidacji wszystkich dopuszczonych źródeł i ścieżek utraty. DEC-554 nadal chroni REFUND/KEEP, globalną unikalność i jednokrotne zużycie w zachowanej gałęzi. Odmowa rekonstrukcji nie jest zwolnieniem ze zobowiązania. [DEC-551](64-final-03-approved-cash-and-process-contracts.md) · [DEC-553](66-final-04-approved-funding-reconstruction.md) · [DEC-554](58-p1-final-approved-contracts.md) · [Dowody i braki R1.4D](75-final-05-r14d-durable-contracts.md).

## Awaryjne zakończenie gry po utracie danych

1. **Zatrzymać operacje.** Zachować ostatnią poprawną kopię, dostępne ślady, stan źródła i jego pochodzenie. Import do nowej generacji ma stan zablokowany. W rejestrze sprawy odnotować przedział utraty, potwierdzone i sporne roszczenia oraz podstawę. Robocza lista roszczeń nie zmienia księgi ani wyniku.
2. **Odtworzyć zakres faktów.** Nieuwzględnione zmiany po kopii obejmują gotówkę brutto, rezerwy, pulę, żetony per kolor i właściciela oraz zamknięcia, zwroty i już wykonane wypłaty. Sprawdzić również możliwy skutek między fizycznym krokiem a zapisem. Równość łączna nie dowodzi kompletności.
3. **Zamknąć tylko przy dowodzie.** Jeśli istnieją kompletne rzeczywiste dowody i można użyć obowiązującego settlement albo cancellation, stosować istniejące zasady. Do zatwierdzenia potrzebna jest jednoznaczna podstawa źródeł i zobowiązań, brak ponownego wydania/zwrotu, prawidłowe kontrole gotówki i każdego koloru, nieujemne indywidualne salda, atomowa księga i audyt. Bez równoczesnej zgodności nie ma rozliczenia. Nawet wiarygodny ślad nie otwiera settlement, jeśli jego ujęcie w B wymaga niedopuszczonego nowego finansowania bez intentu. Taka sprawa nadal wymaga uzgodnionego sposobu zamknięcia. Nie zastępować tej gałęzi historycznym bootstrapem.
4. **Przy niepewności pozostawić spór otwarty.** Można zakończyć rozgrywkę organizacyjnie i zabezpieczyć aktywa. System nie przyznaje rozliczenia ani nowego uprawnienia do finansów. Żadnego kasowania puli, rozdziału proporcjonalnego, wyrównania przez fikcyjne konto, „technicznego” salda zero, nowego intentu wstecz ani prywatnej wypłaty traktowanej jako pełne zamknięcie. Dobrowolne uzgodnienie stron może być rzeczywistym dowodem zawartej ugody, jeśli właściciel przyjmie kontrakt, lecz nie dopisuje dowodu historycznej wpłaty.

Minimalny kontrprzykład utraty. Kopia zawiera rezerwę A 1000 gr, rezerwę B 1000 gr i pulę 2000 gr. Po kopii gracz A albo B z istniejącego składu dokupuje za 500 gr w gotówce i odbiera ten sam zestaw żetonów. W obu historiach gotówka netto oraz łączne ilości kolorów są identyczne. Finansowanie należy jednak do innego gracza. Księgowanie według kwoty różnicy może wskazać złego wierzyciela. Ponowne wykonanie dokupienia może podwoić rzeczywisty wpłacony skutek. Wariant C z finansowym zamknięciem bez kompletu danych wymaga określenia podstaw uznania wierzycieli, spornej części i odpowiedzialności, jawnego trybu zatwierdzania i reguły późniejszej korekty. Bez tej decyzji jedynym bezpiecznym wynikiem jest zatrzymanie z niezamkniętymi zobowiązaniami. Nie ma gwarancji odtworzenia zobowiązania, którego jedyny zapis został utracony. [Wzorce księgowe](15-financial-scenarios.md) · [Kontrole i stany](19-operational-recovery-and-reconciliation.md).

## Zachowanie przy awarii

| Moment | A — obecnie | B — stabilne kopie | C — B z procedurą awaryjnego zatrzymania |
|---|---|---|---|
| Przed operacją fizyczną | Przed PREPARED brak uprawnienia do ruchu. Po PREPARED weryfikacja rzeczywistego NONE przed anulowaniem lub jawne recovery. | Ten sam plan i dowód NONE lokalnie. Oczekujący intent wyklucza nową kopię odtwarzalną. | Jak B. Wstrzymanie bez wpisów, jeśli fizyczny skutek nie jest znany. |
| Po ruchu fizycznym, przed trwałą obserwacją | Ostatni trwały intent i blokada, ustalenie fizycznych faktów. Kopia nie ustanawia brakującego dowodu. | Lokalna baza z intentem jest podstawą recovery. Nie udostępniać niestabilnego obrazu jako kopii. | Jak B. Zachować ślady i zabezpieczyć aktywa w razie utraty jedynego źródła. |
| Po zapisaniu obserwacji, przed finalnym commitem | Abort zachowuje trwały plan i obserwację. Przy dopuszczonej kopii po restore nowa autoryzacja i potwierdzenie bieżących faktów. | Abort zachowuje te same dane lokalnie. Do następnego stabilnego obrazu odtwarzanie używa wcześniejszej kopii. | Jak B. Kontynuować wyłącznie po ustaleniu uprawnionych i pełnego skutku. |
| Po commicie, przed odpowiedzią | Idempotentny odczyt receipt, bez drugiego skutku. | Jak A. Nowa kopia po weryfikacji stabilności. | Jak B. Istniejący receipt chroni przed podwojeniem wypłaty. |
| Po backupie, przed kolejną weryfikacją lub rotacją | Zachować stare poprawne kopie. Sam EXPORTED nie uprawnia do użycia. | Jak A. Nowy intent lub zapis unieważnia aktualność kopii. Poprawną wcześniejszą wersję można nadal zachować. | Jak B. Przy późniejszej utracie sprawdzić przedział od kopii, nawet jeśli była VERIFIED. |
| Podczas restore / transferu | Przed MAIN stara baza. Po MAIN nowa z blokadą. LOCAL i FINAL wymagają zgodnego bindingu. Źródło transferu RETIRED przed wydaniem pliku. | Ten sam protokół i bezpieczeństwo. Staging odrzuca niestabilną kopię przed zmianą celu. | Jak B. Po imporcie z utraty zakaz finansów do uzgodnienia, także przy technicznie poprawnym FINAL. |
| Utrata urządzenia lub origin | Ostatnia zweryfikowana kopia dostępna poza urządzeniem. Dowód późniejszego faktu warunkuje odzyskanie. Brak globalnego pojedynczego writera. | Ostatnia zweryfikowana stabilna kopia poza urządzeniem. Zwiększona ekspozycja w trakcie nierozliczonego intentu. Brak replay i uznawania salda z pliku za pełną listę zobowiązań. | Jak B. Organizacyjne zatrzymanie od razu. Finansowe zamknięcie dopiero po spełnieniu standardowych warunków albo pozostawienie zobowiązań otwartych. |

Ruch wykonany poza istniejącym planem pozostaje możliwym faktem fizycznym. Każdy wariant wymaga ustalenia i blokady przy niepewności. Brak planu nie uzasadnia wstecznego tworzenia intentu.

W B z PASSWORD zachowanie awarii fizycznej, commita, importu i utraty jest takie samo jak w B. Przy odczycie dodatkowo występuje odmowa przed MAIN przy złym haśle, błędnym tagu albo braku dostępu do klucza po utracie urządzenia. Plik po eksporcie jest tak samo poddany ponownemu odczytowi. Nie rotować przed potwierdzeniem poprawnej kopii.

## Zmierzona powierzchnia i granice danych

| Miara | A | B | Interpretacja |
|---|---:|---:|---|
| Tabele / polecenia / akcje audytu / typy audytu | 19 / 56 / 86 / 24 | 19 / 56 / 86 / 24 | Katalog i identyfikatory pozostają. Zmienia się dopuszczalność niektórych ścieżek. |
| Osiągalne nazwane definicje zagnieżdżone i koperty po wyłączeniu 19 korzeni tabel | 281 | 278 | Symulacja grafu R1.1 na 22 korzeniach po wyborze tylko gałęzi NONE. Wypadają `Ciphertext`, `IV`, `Salt`. Liczba obejmuje współdzielone prymitywy. W A jest 375 wszystkich nazwanych definicji, również poza tym grafem. Typy zachowanych rekonstrukcji pozostają w tej projekcji. Osobny nieodtwarzalny kontrakt diagnostyczny jest do określenia i nie wchodzi do grafu. |
| Stany authority / intent / transfer record / backup record | 5 / 6 / 7 / 4 | 5 / 6 / 7 / 4 | B zachowuje lokalne recovery i tożsamość stanów historycznych. |
| Rodzaje przejść authority / etapy protokołu / trwałe receipt na ukończone przejście | 7 / 5 / 2 | 7 / 5 / 2 | 14 etapowych przypisań receipt. Współdzielenie koordynatora nie usuwa granicy transakcji między magazynami. |
| Wiersze macierzy zapisu | 56 | 56 | Wiersz polecenia może zawierać wiele atomowych ścieżek. |
| Pozytywne ścieżki w przekroju przeglądu | 10 | 7 | Jedna ścieżka nowej rekonstrukcji oraz dwa warianty importu z autoryzacją nierozliczonego intentu stają się testami odmowy. Dokładna lista w macierzy. Ogólna liczba wszystkich wykonalnych kombinacji atomowych pozostaje nieznana w GAP-002. Inwentarz preflight A obejmuje 14 rodzin i 70 etykiet etapów, które nie są liczbą wykonalnych transakcji. |
| Odtwarzalne obudowy / cele kopii / tryby RESTORE / wszystkie wejścia importu | 2 / 3 / 2 / 3 | 1 / 3 / 2 / 3 | LOCAL, EXTERNAL i TRANSFER są celami artefaktu. Tryby RESTORE to STANDARD oraz TRANSFER. Trzecie wejście stanowi EMERGENCY_TAKEOVER. |
| Bramki wersji | 24 | 24 | Zachowane wartości bazowe DEC-555, brak adaptera dla niewdrożonych projektów. |

B z PASSWORD zachowuje 281 definicji i dwie obudowy. Wspólna ścieżka awaryjna z C, która korzysta z istniejących rozliczeń, zachowuje liczby B. Ewentualny nowy kontrakt rozliczenia roszczeń C wymaga decyzji i nie ma wiarygodnej liczby typów ani stanów przed określeniem polityki.

Plik NONE i payload mają nadal limit po 268 435 456 B, rekord 2 097 152 B, pięć milionów rekordów i głębokość 32. W A możliwość dodatkowego opakowania PASSWORD ogranicza podlegający mu wewnętrzny NONE do 201 326 414 B. B usuwa tę granicę eksportu i narzut Base64 oraz KDF, zyskując do **67 109 042 B** w tej konkretnej granicy. Istniejący limit dla samego NONE się nie zmienia. Escaping nadal powiększa plik, a 256 MiB nie jest limitem wolnego miejsca ani gwarantowaną pojemnością instalacji. Pięć lokalnych kopii i nowa przed bezpieczną rotacją może zajmować do 1 610 612 736 B samych plików przy skrajnej granicy formatu. Staging, stara gałąź, rezerwa terminalna, pamięć i cache wymagają odrębnych pomiarów. Największy pojedynczy rekord i długotrwałe lokalne recovery nadal mogą być pierwszą barierą. [Osiągalne typy R1.1](traceability/final-05-r1-results.json) · [Katalogi R1.4D](traceability/final-05-results.json) · [Granice](65-final-04-capacity-proof.md).

## RPO, RTO, prywatność i poprawność finansowa

| Zdarzenie | Obowiązujący cel techniczny | Zmiana B |
|---|---|---|
| Zamknięcie / restart przy zachowanej bazie | 0 utraconych zatwierdzonych transakcji, odpowiednio 10 s i 30 s | Ten sam cel. Intent i dowody lokalne zachowują granicę awarii. |
| Przerwana operacja fizyczna | 0 utraconych zatwierdzonych transakcji przy zachowanej bazie. Czas zależy od kontroli fizycznych. | Lokalna ścieżka nie zamienia nierozstrzygniętej obserwacji w transakcję. Przy równoczesnej utracie bazy działa RPO kopii. |
| Uszkodzenie bazy | Ostatnia poprawna kopia, 5 min na techniczne odtworzenie | Tylko stabilny punkt. Czas oczekiwania na następny stabilny punkt może zwiększyć lukę. |
| Utrata urządzenia | Ostatnia poprawna kopia zewnętrzna, 15 min na przygotowanym urządzeniu | Tylko stabilny punkt poza urządzeniem. Brak stałej górnej granicy czasu lub liczby utraconych commitów bez polityki potwierdzania eksportu. |
| Awaria migracji | 0 przy aktualnej wymaganej kopii, 5 min technicznego odzyskania | Zachowane. Niestabilny stan nie rozpoczyna migracji. |

Mierzyć na iPadOS, iOS i Android wiek ostatniej zweryfikowanej kopii poza urządzeniem i liczbę zatwierdzonych partii po niej. Oddzielić czas do stabilności, czas pliku i weryfikacji, techniczny MAIN/FINAL oraz fizyczne odblokowanie lub nierozstrzygnięty spór. Dla przykładu po zewnętrznym checkpoint R=120 i dwóch zatwierdzonych partiach w R=121 i R=124 przywrócenie R=120 traci obie partie, mimo że różnica R wynosi cztery. Jeżeli właściciel chce próg np. najwyżej jednej nieodłożonej partii, wymaga to blokady kolejnej partii po następnym stabilnym checkpoint oraz realnego zewnętrznego readback. Nie zapewni ochrony niezatwierdzonego ruchu fizycznego między checkpointami. Wymaga odrębnej akceptacji użyteczności i testu przerwania. Żaden benchmark urządzenia nie został tu wykonany. [Cele DEC-098](16-backup-and-recovery.md) · [Wymóg TR72](35-home-active-tests.json).

NONE ujawnia zawartość pliku posiadaczowi. SHA-256 wykrywa niespójne bajty, ale każdy posiadacz pliku może przeliczyć sumę po zmianie. Weryfikacja biznesowa pozostaje niezależna. B wymaga świadomej decyzji o prywatności, rozdzielenia TEST/PROD i zasad nośników oraz zakazu użycia niezabezpieczonych kopii na współdzielonych ścieżkach. A i B z PASSWORD mogą chronić plik przed odczytem i nieuprawnioną modyfikacją przy zachowaniu tajemnicy hasła. Hasło i GCM nie dowodzą rzeczywistej płatności, aktualności ani prawa do zapisu. Kryterium finansowe we wszystkich wariantach obejmuje niezmienną podwójną księgę, całkowite grosze, prawidłowych wierzycieli, CASH = rezerwy + pule, dokładne zgodne kolory, udokumentowane zamknięcia i brak podwójnego skutku po replay. [Backup](30-home-backup-and-restore.md) · [Kontrakty finansowe](13-financial-ledger-specification.md).

## Macierze i decyzje do zatwierdzenia

Przegląd porównuje tekst każdej decyzji i jej już obowiązujące zastąpienia z proponowanymi zmianami pliku, importu, zakresu recovery i bezpieczeństwa. Dla reguł poza tym zakresem KEEP utrzymuje ich dotychczasowe zastosowanie. Macierz A→B zawiera **558 decyzji** z obowiązującymi statusami, tekstem i powiązaniami wcześniejszych zastąpień. Proponowane rozstrzygnięcia to 517 KEEP, 36 MODIFY i 5 SUPERSEDE. KEEP przy historycznie zastąpionym wpisie oznacza zachowanie śladu. **Macierz testów obejmuje 621 historycznych ID oraz 596 aktywnych ID, 28 wariantów i 676 wykonanych wcześniej prób modelowych.** Wśród aktywnych ID proponuje 572 KEEP, 17 REWRITE i 7 RETIRE. REWRITE zachowuje cel bezpieczeństwa i poziom testowania. RETIRE proponuje zakończenie wykonywania ścieżki nieprzewidzianej w B, przy zachowaniu udokumentowanych wyników i testów A. Testy pozytywnego PASSWORD i aktywnego intentu w backupie pozostają wykonywalne na obowiązującym A. [Macierz kompletna](traceability/arch-simplify-01-impact.json) · [Aktywny katalog](35-home-active-tests.json).

| Luka | Wpływ decyzji A→B |
|---|---|
| GAP-001 | Dodać predykat stabilności i rozdzielenie diagnostyki. Zachować dowody lokalne i terminalne. |
| GAP-002 | Dowieść wyścigu do niestabilnego stanu, CAS, receipt i negatywnych zamienników usuniętych ścieżek. |
| GAP-003 | Przy NONE ubywają nowe przypadki GCM. Pozostają wektory parsera, SHA-256 i zachowanych domen. |
| GAP-004 | PCG32 i jego wektory bez zmian. |
| GAP-005 | Potrzebne fixtures stabilnej gry, lokalnego intentu, diagnostyki i utraty po kopii. |
| GAP-006 | Niezależny oracle rozbieżności i zobowiązań. Zachować obowiązujące GOLDEN do zatwierdzenia. |
| GAP-007 | Proponowana macierz nie zamyka indywidualnej weryfikacji RTM. |
| GAP-008 | Powiązać przepisane testy z trybem i warunkami stabilności, zachować warianty obowiązkowe. |
| GAP-009 | Ujednolicić 30/31/44/46/61–66/75 po decyzji właściciela. |
| GAP-010 | Dopiero wybrany wariant ustala kolejność prac i bramy odbioru. |
| GAP-011 | Nadal trzeba wykazać komplet terminalnych obrazów i bezpieczną rezerwę na urządzeniach. |
| GAP-012 | Hosting ani rozdzielenie TEST/PROD nie ulegają zmianie. |
| GAP-013 | Sprawdzić ponownie powielone opisy recovery i zapobiegania replay między katalogami. |
| GAP-014 | Zachować 17 regresji v4, brak fikcyjnego importu/migracji. |

1. **O1 — profil pliku.** Zatwierdzić B wyłącznie po przyjęciu jawnego ryzyka NONE oraz polityki nośników. Jeżeli poufność pliku jest wymagana, wybrać B z PASSWORD i zachować testy kryptograficzne.
2. **O2 — stabilność i cele kopii.** Zatwierdzić kryteria stabilności, 5+5, momenty kopii podczas gry i oczekiwany maksymalny wiek zewnętrznej kopii. Ustalić, czy przekroczenie progu ogranicza dalsze przyjmowanie zobowiązań.
3. **O3 — wspólny import.** Zatwierdzić jeden koordynator z trzema niezależnymi wejściami i odrębną aktywacją. Zachować trwałe RETIRED, ochronę poprzedniej gałęzi i wymagane odczyty.
4. **O4 — dowody finansowania.** Zatwierdzić zmianę DEC-551/553 i zakres historyczny DEC-557. Jeśli A ma nadal dopuszczać nowe rekonstrukcje, wskazać rzeczywiste źródło, jego wiarygodność offline, zakres unikalności i wykrycie wcześniejszego użycia.
5. **O5 — utrata danych.** Zatwierdzić zatrzymanie i istniejące zamknięcie wyłącznie po pełnym uzgodnieniu. Wariant spornego zamknięcia finansowego wymaga odrębnego rozstrzygnięcia właściciela.
6. **O6 — diagnostyka i akceptacja.** Zatwierdzić zakres diagnostyki, ochronę jedynych zachowanych śladów i plan przepisania testów. Następnie ustalić wznowienie lub zmianę zakresu R1.4E.

## Odtworzenie inwentarza

Liczby wejściowe bazują na repozytorium i istniejących wynikach. Prognoza B jest analizą projekcji, a nie wynikiem implementacji. Na gałęzi PR #1 polecenia odtwarzają źródłową walidację, sprawdzają składnię macierzy i pokazują zmianę osiągalnych typów bez modyfikacji plików. Wymagane są Python 3.12 i Node.js 24.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
python -m json.tool docs/traceability/arch-simplify-01-impact.json >/dev/null
PYTHONPATH=tools/spec-validation python - <<'PY'
import contracts
from schemas import schema
from structure_r11 import ROOTS, nodes

def reachable(definitions):
    todo, seen = list(ROOTS), set()
    while todo:
        key = todo.pop()
        if key in seen:
            continue
        seen.add(key)
        todo.extend(node["$ref"][8:] for _, node in nodes(definitions[key])
                    if isinstance(node, dict) and "$ref" in node)
    return seen

definitions = schema()["$defs"]
current = reachable(definitions)
projection = {**definitions, "HomeBackupV1": definitions["HomeBackupV1"]["oneOf"][0]}
simplified = reachable(projection)
print(len(current) - 19, len(simplified) - 19, sorted(current - simplified))
PY
```

Oczekiwany wynik ostatniego polecenia to `281 278 ['Ciphertext', 'IV', 'Salt']`.
