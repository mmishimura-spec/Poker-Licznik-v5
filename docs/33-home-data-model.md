# 33 – Home Edition: model danych (28D)

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
Status: DEC-518 zatwierdzona; 19 tabel. DEC-484/485 zastąpione; 486/487 zachowują cele integralności. Źródła 21,30,31,32. Dokumentacja bez implementacji.
## Rekomendacja
19 tabel logicznych wg 21 i DEC-518. Magazyn techniczny poza liczbą tabel.
## Przegląd wszystkich tabel
| Tabela | Rekomendacja | Uzasadnienie |
|---|---|---|
| players | KEEP | Tożsamość, unikalne nazwy, archiwizacja; niezależnie od historii gier. |
| accounts | KEEP | Trwałe konta CASH/rezerw/pul, unikalny accountKey i status zamknięcia; saldo nadal wyliczane. |
| games | KEEP | Stan i numer gry, odrębna tożsamość sesji, wskaźnik rewizji. |
| gameParticipants | KEEP | Osobna tabela, UUID, unikalne [gameId+playerId] i [gameId+position]. |
| gameRevisions | KEEP | Niezmienne migawki i korekty; nie nadpisywać w games. |
| ledgerTransactions | KEEP | Nagłówek i idempotencja, odwrócenia; odrębnie od pozycji. |
| ledgerEntries | KEEP | Indeks accountId, nieograniczanie rozmiaru transakcji korekty przez zagnieżdżenie; kontrola sumy. |
| chipSets | KEEP | Niezmienne wersje zestawów i nominałów. |
| chipMovements | KEEP | Niezmienna historia fizycznych ruchów, odwrócenia i indeksy. |
| gameDrafts | KEEP | Częste autosave i CAS szkicu niezależne od games; tylko jeden aktywny. |
| settings | KEEP | Ścisłe wartości per klucz; ustawienia biznesowe/techniczne. |
| metadata | KEEP | ROOT, generacja, rewizje, recoveryRevision, aktywne blokady. |
| migrationHistory | KEEP | Trwałe wyniki porównania i ślad migracji; nie zastępować samym audytem. |
| auditEvents | KEEP | 24 typy, trwały ślad sesji anulowanej i pochodzenia. |
| operationIntents | KEEP | Trwały plan, status i idempotencja; odrębny od audytu. |
| cashReconciliations | KEEP | Odrębne kontrole gotówki i obserwacje; nie utożsamiać z kasetką. |
| chipInventories | KEEP | Odrębne kontrole kolorów, wersje i ruchy. |
| backupHistory | KEEP | Statusy plików, checksum, aktualność i dowód weryfikacji; oddzielnie od samych plików. |
| deviceTransfers | KEEP | Trwały identyfikator, etapy i możliwość wznowienia; uproszczone pola bez podpisów. |
## Uczestnicy
Osobna gameParticipants wg 21. Zachować UUID, gameId, playerId, nazwę migawkową, pozycję, SELECTED/REMOVED, createdAt, removedAt. Ponowny wybór przywraca ten sam rekord i pozycję. Nowy gracz dostaje nową pozycję. Maks. 12 SELECTED, po starcie skład zamrożony. Anulowanie zachowuje pełny skład w trwałym audycie przed usunięciem rekordów. Zmiana składu atomowa z ROOT, audytem i ewentualnymi zwrotami. Statystyki wg gameRevisions.
## Odrzucone konsolidacje
ledgerTransactions+ledgerEntries: odrębny indeks konta i ryzyko rozmiaru korekty; accounts jako projekcja: utrata trwałej tożsamości kont i stanu zamknięcia; gameRevisions+games: wzrost bez granic i ryzyko edycji historii; gameDrafts+games: współdzielenie często zapisywanego rekordu i konflikt CAS; cashReconciliations+chipInventories: niezależne cykle, odrębne warunki zgodności; backupHistory+deviceTransfers+migrationHistory do auditEvents: stan procesu nie jest zdarzeniem append-only, wymagałby odtwarzania z logu; operationIntents do auditEvents: brak prostego unikalnego activeSlot i ryzyko ponowienia fizycznego skutku. settings+metadata: zbyteczne sprzężenie zapisów UI z ROOT.
## Rewizje i pola
Zachować businessRevision, technicalRevision, draftRevision, intentRevision, revisionNumber gry; dodać recoveryRevision zgodnie z 455. authorityEpoch zachowany wg DEC-496. Usunąć tylko pola wycofanych mechanizmów: eventHash, previousEventHash, backup tableHashes/snapshotHash/recoveryStateHash/fileChecksum, lokalne klucze szyfrujące i parametry GZIP, transferNonce/klucze/odciski/podpisy/pakiety. Nie usuwać snapshotHash gry, hashy planów, idempotencji, solvera i zasobów PWA. backupHistory: checksum payloadu, recoveryRevision, sourceInstallationId, protection NONE (DEC-559), statusy i daty; bez sekretów. deviceTransfers wg 31, utrzymać identyfikatory kontroli gotówki i kolorów potrzebne do aktywacji. migrationHistory nadal wynik porównania sald per gracz i historii, dokładne pola hashy do 28E. auditEvents wg 32; indeksy po ID/eventKey/typie/session/player/intent/correlation/technicalRevision+sequenceInCommit/time, doprecyzowanie 28E.
## Pojemność i bezpieczeństwo
Zachować limity formatu z [30](30-home-backup-and-restore.md), w tym 2 MiB rekordu i 256 MiB pliku oraz payloadu. Wykonać trzy nadrzędne scenariusze S26–S28 zgodnie z DEC-568 i [CAP-01–06](39-p1-revisions-locks-capacity.md). Uprzednie prognozy liczby rekordów pozostają historyczne. Nie usuwać historii. Wzrost snapshotów gry, uczestników, kroków recovery i pełnego backupu musi przejść CapacityPreflight przed działaniem fizycznym. Brak miejsca lub niepewność: blokada nowych działań, nie blokować bezpiecznego rozliczenia/recovery z powodu sztucznego limitu. Zasady szacowania i rezerwy określa 39. Rzeczywista quota wymaga pomiaru docelowego urządzenia. Odmówić nowego zobowiązania przy przekroczeniu obowiązujących limitów; zachować możliwość bezpiecznego zamknięcia albo recovery zgodnie z 39.
## Backup i zmiana schematu
HomeSnapshotV1 obejmuje dokładnie 19 tabel. Bez fikcyjnej migracji przed pierwszym PROD. DI01/NC13/TR31/DR01/HOM07 dostosować do 19 tabel i osobnego roster; zachować wszystkie asercje integralności. Nie wykonano testów.
## Historyczne decyzje DEC484–493
484: 18 tabel, konsolidacja wyłącznie uczestników, warunek bezpiecznej pojemności; 485: ścisły embedded participant z zachowaniem UUID, statusu i pozycji; 486: unikalność i atomowość składu; 487: trwałe ślady uczestników anulowanej sesji; 488: zachować osobne tabele księgi, ruchów i rewizji; 489: zachować osobne szkice, zamiary i kontrole; 490: zachować historię backupu, migracji i transferu jako stan procesów; 491: usunąć pola wyłącznie wycofanych mechanizmów; 492: pełne kopie aktualnego schematu, brak fikcyjnej migracji przed pierwszym PROD; 493: pojemność i testy przed ostatecznym zatwierdzeniem fizycznego schematu. Historyczne: 484/485 zastąpione DEC-518, 486/487 częściowo; pozostałe obowiązują. G1 otwarta.
