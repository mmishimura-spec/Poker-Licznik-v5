# Maszyna stanów i odzyskiwanie operacji 1.1
DEC-059–068 zatwierdzone. Reguły obowiązują w domenie, nie tylko UI.
## Stany i przejścia
READY (S00), PREPARATION (S01), IN_PROGRESS (S02), COUNTING (S03), COMPLETED (S04), CORRECTION (S05). Brak trwałego stanu CANCELLED i osobnego rekordu anulowanej gry (DEC-059). Anulowanie S01/S02/S03 → READY po pełnym rozliczeniu środków i żetonów. Zachować niezmienne księgowania, odwrócenia, ruchy i ślad audytowy, bez pozycji w historii gier/statystykach. Identyfikator sesji anulowanej może pozostać w śladzie księgowym; szczegółowy kontrakt referencji po usunięciu rekordu wymaga dopracowania, bez osieroconych referencji.
READY/COMPLETED → PREPARATION: spójna baza, brak niewyjaśnionej różnicy gotówki/żetonów, wymaganej inwentaryzacji i oczekującej operacji. PREPARATION → IN_PROGRESS: 2–12 graczy, potwierdzone finansowanie i rozdanie, dodatnia wartość dla każdego uczestnika, dodatnia pula. IN_PROGRESS → COUNTING: brak niedokończonych operacji. COUNTING → IN_PROGRESS: przed rozliczeniem, unieważnij końcowe podliczenie, zachowaj księgę. COUNTING → COMPLETED: zgodna pula, salda, pełna zgodność ilości każdego koloru. READY/COMPLETED → CORRECTION: tylko ostatnia zakończona gra operacyjna bez zależności zgodnie z 13. CORRECTION → COMPLETED: atomowa korekta albo bezpieczne anulowanie szkicu. COMPLETED → READY: bez zmiany historii.
Przy aktywnej grze DEC-580–582 dopuszczają dodatni zwrot do własnej rezerwy i osobną deklarację wyjścia bez żetonów. Przy pełnym wyjściu dwóch aktywnych lub zwrocie ostatnich żetonów puli obowiązuje routing do standardowego liczenia i rozliczenia przed ruchem. EXITED nie wraca do gry po COUNTING_RETURN_TO_PLAY. Dodatni terminalny zwrot lub trwałe zerowe wyjście blokują anulowanie. CORRECTION dopuszcza wyłącznie METADATA_ONLY. Ta reguła zawęża wcześniejsze opisy przejść i poniższą macierz uprawnień. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)

## Macierz uprawnień
| Operacja | READY | PREPARATION | IN_PROGRESS | COUNTING | COMPLETED | CORRECTION |
|---|---|---|---|---|---|---|
| Nowa gra | tak | nie | nie | nie | tak | nie |
| Skład | nie | warunkowo | nie | nie | nie | nie |
| Data, wpisowe, carry | nie | tak | nie | nie | nie | szkic |
| Rozdanie startowe | nie | tak | nie | nie | nie | nie |
| Dokupienie gotówką/rezerwą | nie | nie | tak | nie | nie | szkic |
| Wymiana | nie | nie | tak | nie | nie | nie |
| Usunięcie błędnego dokupienia | nie | nie | nie | nie | nie | odwrócenie |
| Podliczanie | nie | nie | nie | tak | nie | szkic |
| Powrót do gry | nie | nie | nie | tak | nie | nie |
| Rozliczenie | nie | nie | nie | tak | nie | tak |
| Anulowanie gry | nie | tak | tak | tak | nie | nie |
| Wypłata | tak | nie | nie | nie | tak | nie |
| Otwarcie korekty | warunkowo | nie | nie | nie | warunkowo | nie |
| Anulowanie korekty | nie | nie | nie | nie | nie | warunkowo |
| Nominały | tak | nie | nie | nie | tak | nie |
| Kontrola gotówki / eksport | tak | tak | tak | tak | tak | tak |
| Import / aktywacja aktualizacji | warunkowo | nie | nie | nie | warunkowo | nie |
Usunięcie uczestnika po wpisowym/carry przed startem wyłącznie po rozliczeniu środków według źródeł i zwrocie wydanych żetonów. Po starcie skład niezmienny. Korekta nie wydaje fizycznie żetonów ponownie. Przejścia finansowe atomowe.
## Stany techniczne
Niezależne od etapu gry: NORMAL, SAVING, CASH_PENDING, RECOVERY_REQUIRED, CASH_MISMATCH, DATA_INVALID, READ_ONLY, RESTORING, UPDATING, MIGRATING. Blokady techniczne mają pierwszeństwo przed macierzą. Przy niepewnej operacji blokada wszystkich nowych operacji finansowych, importu i aktywacji aktualizacji; dozwolone kontrola, odzyskiwanie, bezpieczny odczyt. Przy uszkodzeniu danych nie resetować automatycznie.
## Trwały zamiar operacji
1. Walidacja kwoty, salda, gracza, żetonów i rewizji.
2. Trwały PREPARED z unikalnym ID/idempotencyKey, planem księgowań i ruchów, oczekiwaną rewizją; bez zmiany sald. Dopiero po potwierdzonym zapisie wolno przekazać gotówkę.
3. Fizyczne przekazanie gotówki i żetonów, potwierdzenie przez operatora.
4. Jedna transakcja: księga, ruchy, stan gry, rewizja i COMMITTED. Sukces UI dopiero po commit.
5. Restart: sprawdź trwały status i klucz idempotencji. COMMITTED nigdy nie powtarzać. PREPARED traktować jako niepewny, nawet gdy brak zapisu potwierdzenia.
Odzyskiwanie: jeśli pełne przekazanie potwierdzone, zweryfikuj rzeczywistą gotówkę i żetony, dokończ zapis bez ponownego fizycznego przekazania. Jeśli brak wszystkich fizycznych skutków potwierdzony, oznacz CANCELLED (status zamiaru, nie gry). Jeśli niepewność, częściowe przekazanie lub sprzeczne dane, RECOVERY_REQUIRED, blokada do wyjaśnienia. Nie zgaduj, nie ponawiaj automatycznie wypłaty. Obsługa częściowego przekazania i usuwania różnic według 19. Korekta z fizycznym skutkiem nie może zostać po prostu anulowana.
## Restart i zapis
Odtwórz ostatni zatwierdzony stan, uczestników, podliczenie i szkic korekty. Dane robocze zapisuj przy zmianie; operacje finansowe i ruchy natychmiast po zatwierdzeniu. Status zapisuję/zapisano/błąd; nie deklaruj sukcesu przed commit. Ponowienie rzeczywiście ponawia nieudaną operację z tym samym kluczem, nie tworzy duplikatu. Dwa świadome dokupienia mają różne klucze.
## Instancje, backup, aktualizacja
Jedna instancja zapisująca, pozostałe tylko odczyt; komunikacja zmian i CAS w transakcji jako dodatkowa ochrona. Eksport ze spójnego aktualnego snapshotu, nie pamięci starej karty; oczekujące zamiary muszą być jawne w backupie. Lokalna blokada nie obejmuje niezależnych urządzeń. Pobranie aktualizacji podczas gry dozwolone, aktywacja tylko READY/COMPLETED bez oczekujących operacji i zapisu. Obowiązkowa kopia przed migracją schematu; brak potwierdzonej kopii blokuje migrację. Szczegóły weryfikacji kopii i migracji pozostają do dopracowania.
## Dane
19 tabel, w tym operationIntents, cashReconciliations i chipInventories (04). Kontrola gotówki nie zmienia automatycznie księgi. Testy SM w 07. Brak implementacji.

DEC-076–079: obowiązkowa inwentaryzacja po różnicy kolorów przed kolejną grą; niepewność blokuje także ruchy żetonów. Częściowe fizyczne przekazanie odzyskać według rzeczywistych ilości lub bezpiecznie dokończyć, z walidacją finansów. Szczegóły [17](17-chip-engine-specification.md); częściowa gotówka według 19.

DEC-083–099: standardowy import poza grą; specjalny tryb odzyskiwania może odtworzyć aktywną grę. RESTORING/MIGRATING blokują zapisy, kontrola fizyczna i zamiary przed odblokowaniem. TRANSFER_PENDING/RETIRED blokują zapisy trwale, bez automatycznego odblokowania. VERIFIED bieżącego stanu przed migracją i transferem.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED. Kontrola gotówki obowiązkowa przed grą i po rozliczeniu. Jeden aktywny zamiar; PHYSICAL_CONFIRMED nieterminalny, RESOLVED_PARTIAL terminalny. Brak obejścia blokad.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

## DEC-245–280
Odrębne szkice i trwałe obserwacje, bez zmiany przejść. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

## Doprecyzowanie DEC-111 — DEC-534
Doprecyzowanie DEC-111: rozliczenie rozgrywki wymaga jednoczesnej pełnej zgodności wartości finansowej puli oraz ilości żetonów każdego koloru ze stanem ewidencyjnym wynikającym ze wszystkich zatwierdzonych ruchów. Dopuszcza się uwzględnianie rzeczywistych, udokumentowanych i zweryfikowanych ruchów nieplanowanych zgodnie z DEC-532 i DEC-533. Uzgodnienie nie może polegać na modyfikacji pierwotnej historii, fikcyjnych ruchach, automatycznym wyrównywaniu różnic ani zmianie wyników finansowych. Niewyjaśniona rozbieżność wartości lub ilości dowolnego koloru uniemożliwia rozliczenie. Zachowuje się zerową tolerancję, obowiązek inwentaryzacji po wykryciu różnicy oraz zakaz rozliczenia niezweryfikowanego.
Oczekiwane ilości wynikają z zatwierdzonej ewidencji netto danej sesji (w tym rzeczywistych, prawidłowo zatwierdzonych ruchów recovery), nie z samego planu wydania ani z niezatwierdzonej obserwacji. Pozostałe warunki domenowe i bezpieczeństwa zachowane. Szczegóły: [42 §11](42-p1-write-safety.md).
