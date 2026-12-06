# DEC-594 C1 — Konfiguracja przed bilansem otwarcia

**APPROVED, 2026-12-06.** Lista graczy oraz definicje kolorów, nominałów i wyglądu są niezależne od fizycznego liczenia gotówki, rezerw i żetonów. W dowolnej kolejności użyj sekcji Gracze i Ustawienia. Sekcja Kasa służy do zatwierdzenia bilansu pieniężnego według [DEC-595](93-dec-595-monetary-opening.md). Fizycznym zapasem zarządza Kasetka.

## Trwałość i granica finansowa

Przy LOCAL `UNASSIGNED` i bez ROOT mogą istnieć wyłącznie rekordy `players` i maksymalnie jeden bazowy rekord `chipSets`. Zapis wymaga braku oczekującego przejścia, Web Lock, porównania bieżącej konfiguracji z odczytaną i jednej transakcji IndexedDB. Brak ROOT przy rekordach operacyjnych oznacza DATA_INVALID. Definicje nie tworzą kont, ruchów, księgi ani audytu finansowego. Aktywacja zapisu finansowego i rozpoczęcie gry wymagają zakończonego bilansu.

`OPENING_BALANCE` wiąże zapisane identyfikatory, nazwy i pełne definicje żetonów z faktycznie policzoną gotówką. Pod blokadą sprawdza aktualność konfiguracji. Atomowy MAIN zachowuje tożsamość zapisanych rekordów, dodaje ROOT, konta, zapisy księgi, kontrolę gotówki oraz receipt. Abort pozostawia konfigurację. Kontynuacja używa zamrożonego polecenia lub istniejącego receipt według etapu. Dawne kompletne polecenie instalacyjne może dokończyć wcześniej przygotowany bilans bez zapisanej konfiguracji.

## Kopia i odtworzenie

Kopia konfiguracji używa tego samego `HomeBackupV1`, JSON NONE UTF-8 i SHA-256. Ścisły payload `PreOpeningSnapshotV1` ma `kind: PRE_OPENING`, `configurationVersion: 1`, `environment`, `players`, `chipSet`. Walidacja odrzuca m.in. obce środowisko, nieznaną wersję, nadmiarowe pola, duplikaty i niespójny hash definicji. Import STANDARD przed bilansem atomowo zastępuje wyłącznie konfigurację po potwierdzeniu operatora. Odtworzenie tej kopii nie otwiera księgi ani nie potwierdza stanu fizycznego. Operator przechowuje jedną aktualną kopię zewnętrzną konfiguracji.

Pełne kopie finansowe zachowują dotychczasowe formaty, retencję 2+1+1 oraz odtworzenie z kontrolami, również na pierwszej instalacji. Import pełnego obrazu zastępuje lokalną konfigurację wyłącznie po potwierdzeniu operatora i zachowaniu CAS. Import konfiguracji do zainicjalizowanej bazy i użycie jej jako źródła EMERGENCY są zabronione.

## Próba TEST na iPadOS

1. W Ustawieniach zapisz kolor i nominał, w Graczach dodaj dwie osoby. Zamknij i uruchom PWA. Sprawdź zapis oraz blokadę rozpoczęcia gry.
2. Pobierz kopię konfiguracji do Plików. Otwórz ją przez STANDARD przed bilansem i sprawdź zachowanie definicji oraz graczy. Kasetka nadal czeka na fizyczne liczenie.
3. W Kasie zatwierdź bilans pieniężny. Następnie zapisz policzone ilości w Kasetce po przejęciu zapisu.
