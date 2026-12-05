# Specyfikacja księgi finansowej 1.1
Zatwierdzone DEC-049–058, 2026-12-01. Dokument normatywny w zakresie finansów.
## Plan kont
100 CASH: aktywa, saldo Wn; jedno konto PLN. 200 PLAYER_RESERVE: zobowiązanie, saldo Ma, jedno konto na UUID gracza. 300 GAME_POOL: zobowiązanie, saldo Ma, jedno konto na operacyjną grę. 900 OPENING_EQUITY opcjonalne techniczne konto otwarcia, zero po inicjalizacji; nie służy do wyrównywania różnic. Preferowane bezpośrednie otwarcie CASH/PLAYER_RESERVE.
## Niezmienniki
Wn=Ma każdej transakcji; signedAmountCents dodatnie Wn, ujemne Ma. Wszystkie kwoty i sumy w bezpiecznych całkowitych groszach; brak ujemnych sald naturalnych. CASH = suma rezerw + suma aktywnych pul; zamknięte/anulowane pule zero. Żetony nie są dodatkową gotówką. Kontrola fizycznej gotówki odrębna od bilansu księgi. Salda wyłącznie pochodne księgi. UUID, unikalny klucz idempotencji, CAS, atomowość wielotabelowa, niezmienność zatwierdzonych zapisów, walidacja referencji i sum. Walidacja całej partii korekty przed commit; stany pośrednie niewidoczne.
## Finansowanie
Najpierw rezerwa do limitu startowego, następnie proponowana dopłata do limitu; tylko potwierdzona rzeczywista wpłata. Wartość wydania A jest osiągalna dokładnie przy dostępnych żetonach i nie przekracza limitu ani sumy rezerwy B i nowej wpłaty D. Carry=min(B,A), nowa wpłata do puli=A-carry, końcowa rezerwa=B+D-A. Niewykorzystane środki pozostają w rezerwie. Limit nie dotyczy dokupień. Dokupienia z gotówki lub rezerwy dozwolone tylko uczestnikom podczas gry; osobne transakcje, wydanie automatyczne/ręczne, nadwyżka do rezerwy. Samodzielna wpłata CASH_DEPOSIT niedozwolona; nie udostępniać takiej funkcji. Wypłaty tylko poza przygotowaniem, grą, podliczaniem i korektą, dowolna dodatnia liczba groszy do salda.
## Korekty

Obowiązuje wyłącznie METADATA_ONLY ostatniej dopuszczalnej zakończonej gry operacyjnej. Zachować powód, CAS, niezmienny finansowy snapshot, aktualny hash i historię rewizji. Techniczne recovery nie zmienia zatwierdzonych faktów. Dodatni zwrot w aktywnej grze przenosi saldo puli do własnej rezerwy bez zmiany CASH. Wyjście bez żetonów pozostawia wszystkie salda bez zmian. [DEC-578–582](dev/DEV-04-CLOSE-R2-results.md)

### Dawny proces finansowej korekty — materiał historyczny
Tylko ostatnia zakończona gra operacyjna, bez kolejnej rozpoczętej gry i zależnych operacji; konserwatywnie blokować po późniejszej operacji finansowej uczestnika. Robocza rewizja nie zmienia księgi; można zmienić datę, wpisowe, dokupienia i końcowe wartości/ilości żetonów, nie uczestników ani nominałów. Zachować oryginał. Przy zatwierdzeniu odwrócić bieżące rozliczenie, odwrócić błędne zapisy wkładu, wprowadzić poprawne i ponownie rozliczyć; jedna atomowa partia z CAS i idempotencją. Bez ponownego fizycznego wydawania żetonów. Wymagane uzasadnienie i podgląd różnic. Statystyki tylko aktualna rewizja, jedna gra. Anulowanie szkicu bez skutków księgowych, restart umożliwia wznowienie. Backup po korekcie.
Rozróżnić błąd ewidencyjny (brak fizycznego przepływu) od faktycznej wpłaty/zwrotu (potwierdzenie fizyczne). Nie anulować bez rozliczenia już przekazanej gotówki. Fizyczna gotówka nie jest atomowa z IndexedDB: trwały zapis zamiaru, potwierdzenie i odzyskanie według dokumentu 14; częściowe przekazanie według 19; nie ponawiać automatycznie fizycznej wypłaty.
## Kontrola kasy
Rejestrować oczekiwane i przeliczone saldo, różnicę, czas, uzasadnienie i status wyjaśnienia. Niewyjaśniona różnica blokuje operacje finansowe. Nie zmieniać automatycznie sald ani tworzyć fikcyjnych wpłat. Kontrola obowiązkowa przy inicjalizacji, korekcie gotówkowej, odtworzeniu PROD i zmianie urządzenia; obowiązkowa przed każdą grą i po rozliczeniu. Procedura według 19; zero tolerancji, bez dodatkowych kont.
## Migracja
Historyczna gra (data, otwarcie i zamknięcie per gracz) nie generuje księgowań. Rzeczywiste początkowe salda oddzielnie, suma zgodna z przeliczoną gotówką. Wynik historyczny tylko zweryfikowany; różnica wymaga wyjaśnienia, niezweryfikowane wyniki poza rankingiem. Nie fabrykować transakcji.
## Metadane
Transakcja: id, type, gameId, playerId, revisionId, idempotencyKey, createdAt, effectiveAt, reversalOf, correctionBatchId, reason, cashEffectType (brak przepływu, rzeczywista wpłata, rzeczywisty zwrot/wypłata, korekta ewidencyjna). Wpisy: id, transactionId, accountId, signedAmountCents. Odwrócenie wskazuje oryginał; zakaz podwójnego odwrócenia. Szczegółowe indeksy i procedury awaryjne pozostają otwarte.
Wzorce: [15-financial-scenarios.md](15-financial-scenarios.md).
DEC-059–068: [maszyna stanów i odzyskiwanie](14-state-machine-specification.md). Anulowanie bez osobnego rekordu gry, z zachowaniem księgi; niepewna operacja blokuje finanse.

DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED. Uzupełnienie fizycznego niedoboru bez księgowania, z trwałym zamiarem i audytem. 
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

Statystyki zgodnie z DEC-187–214: aktualna migawka weryfikowana z księgą, wkład faktycznie w puli, ROI na wspólnym zbiorze kwalifikujących się par.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).

## DEC-245–280
Koperta i unie finansowe; pozycje wyłącznie z silnika; grosze całkowite. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

## Doprecyzowanie DEC-111 — DEC-534
Doprecyzowanie DEC-111: rozliczenie rozgrywki wymaga jednoczesnej pełnej zgodności wartości finansowej puli oraz ilości żetonów każdego koloru ze stanem ewidencyjnym wynikającym ze wszystkich zatwierdzonych ruchów. Dopuszcza się uwzględnianie rzeczywistych, udokumentowanych i zweryfikowanych ruchów nieplanowanych zgodnie z DEC-532 i DEC-533. Uzgodnienie nie może polegać na modyfikacji pierwotnej historii, fikcyjnych ruchach, automatycznym wyrównywaniu różnic ani zmianie wyników finansowych. Niewyjaśniona rozbieżność wartości lub ilości dowolnego koloru uniemożliwia rozliczenie. Zachowuje się zerową tolerancję, obowiązek inwentaryzacji po wykryciu różnicy oraz zakaz rozliczenia niezweryfikowanego.
Oczekiwane ilości wynikają z zatwierdzonej ewidencji netto danej sesji (w tym rzeczywistych, prawidłowo zatwierdzonych ruchów recovery), nie z samego planu wydania ani z niezatwierdzonej obserwacji. Pozostałe warunki domenowe i bezpieczeństwa zachowane. Szczegóły: [42 §11](42-p1-write-safety.md).

P1-FIN: [47](47-p1-fin-evidence-and-corrections.md) doprecyzowuje dowody fizyczne i wzorce bez zmian reguł księgi. Korekta ewidencyjna nie tworzy fikcyjnego zamiaru ani przepływu. Kontrakt pochodzenia funding nadal OPEN.

P1-FIN po DEC-540: [48](48-p1-fin-final-contracts.md) — tożsamość finansowania, dowody przypisania grupowego i atomowa korekta; pozostałe warunki jawnie OPEN. Bez zmiany reguł finansowych.

P1-FIN: [49](49-p1-fin-funding-surplus-contract.md) — cashReturnedCents, skuteczna nadwyżka E, równanie D+R=A+E+F, zachowanie brutto i zakaz ponownego zwrotu. Zależności P1-DATA/P1-FINAL nadal OPEN; G1 BLOCKED.


## DEV-04-FINAL — obowiązujące doprecyzowanie 2026-12-04

DEC-576: Wariant C. Zachować legalne korekty istniejącego finansowania: REPLACE wartości lub źródła, REMOVE udowodnionego błędnego wpisu, ewidencyjna zmiana CASH netto bez nowego fizycznego przepływu. Wymaga rzeczywistego poprzednika, dowodów FUNDING_CORRECTION, ostatniej zakończonej gry bez późniejszych zależności, zgodności właściciela, kwot, źródła, puli i każdego koloru, nieujemnych sald oraz aktualnych kontroli wg 19/62/64. KEEP zachowuje tożsamość; REPLACE nowe fundingId i lineage; REMOVE zachowuje historię. Odwrócenie i poprawne zapisy oraz ponowne rozliczenie atomowo, CAS, audyt, receipt; fizyczny skutek wyłącznie po trwałym intencie. Nie zmieniać uczestników ani nominałów, nie dopuszczać split/merge, nowego finansowania bez poprzednika, fikcyjnych faktów ani podwójnego odwrócenia. Domknąć brakujące mechanizmy reprezentatywnymi dodatnimi i negatywnymi testami rzeczywistego kodu, bez macierzy kombinatorycznej i nowych modeli. Zachowuje DEC-540/542/543/562/573.

Powyższe bramy mają pierwszeństwo przed wcześniejszymi opisami dodatnich ścieżek w tym dokumencie. Zachować historyczne kształty kontraktów; ich poprawność strukturalna nie upoważnia do wykonania. Nie zmieniać historycznych wyników testów.


## DEC-577 — obowiązujące doprecyzowanie REMOVE

DEC-577 — wariant B, APPROVED 2026-12-04. Dodatni REMOVE wyłącznie dla udowodnionego błędnego duplikatu istniejącego finansowania. Wymagany typowany FUNDING_REMOVAL w dyspozycji REMOVE, odrębny od dodatniego FUNDING_CORRECTION; trwały dowód w istniejącym CORRECTION_COMMITTED, atomowo z rewizją, odwróceniem i receipt. Dowód wiąże gameId, playerId, baseRevisionId, previousFundingId, odrębny retainedFundingId, basis, evidenceReferences istniejących trwałych faktów, confirmedAt, confirmedByOperator. Referencje muszą pozytywnie dowodzić jednego rzeczywistego faktu oraz jednoznacznych skutków błędnego wpisu; sama deklaracja, zgodna kwota, brak dowodu drugiej operacji lub zgodność sum nie wystarczają. Retained pozostaje KEEP; brak cykli, sprzecznych dyspozycji, podwójnego odwrócenia, późniejszych zależności, fikcyjnego finansowania i fizycznego ruchu. Historia niezmienna, pełne rozliczenie i kontrole DEC-576. Brak dowodu oznacza odmowę. Dowód musi być odtwarzalny po restarcie i restore. Minimalny wyjątek od zamrożenia schematów: REMOVE, typ dowodu i istniejący audyt; bez nowych tabel, poleceń, akcji, modeli formalnych. Dokładne ścisłe schematy, zakres dopuszczalnych referencji i walidacja semantyczna do wykonania w FINAL-C; jeżeli rzeczywisty legalny przypadek nie jest reprezentowalny, zgłosić bloker, nie fabrykować danych. DEC-575 B i DEC-576 C pozostają, dla REMOVE niniejsza decyzja zastępuje wymaganie dodatniego FUNDING_CORRECTION.


## DEC-580 B1 — obowiązujące rozszerzenie DEC-578/579

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą bieżącego schematu, docelowo 56/86 po 02; historyczne dowody bez zmian.
