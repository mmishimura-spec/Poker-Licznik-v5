# Rejestr decyzji
001 limit startowy konfigurowalny 10 zł; 002 dokupienia oddzielne; 003 brak dołączania w grze; 004 wypłaty w dowolnych pełnych groszach; 005 blokada wypłat w grze; 006 rozbieżność kolorów ostrzeżenie; 007 korekta przez ponowne otwarcie ostatniej zakończonej gry; 008 nowy UI.
009 wpisowe konfigurowalne 10 zł; 010 szybkie kwoty konfigurowalne i własna; 011 automatyczne lub ręczne rozdanie dokupienia; 012 ewidencja ruchów kasetki; 013 wybór uczestników od zera; 014 oddzielny TEST zamiast demo PROD; 015 jasny/ciemny; 016 iPadOS/iOS/Android, komputery tylko TEST; 017 backup po rozliczeniu/korekcie.
018 minimum 2; 019 automatyczne użycie kasy do limitu; 020 nadwyżka przy braku żetonów do kasy; 021 ewidencja wymiany; 022 anulowanie: zwrot lub kasa; 023 brak usuwania dokupienia do końca gry; 024 blokada wypłat od przygotowania; 025 zgodna wartość i rozbieżne kolory: potwierdzenie i przyczyna.
026 Offline First React/TS/Dexie/PWA niezależne silniki bez serwera; 027 TEST w chmurze; 028 TEST automatycznie po CI; 029 PROD po akceptacji; 030 izolacja origin i baz; 031 lokalna baza PROD; 032 brak danych PROD w chmurze; 033 jedno główne urządzenie; 034 wspólny kod; 035 PC/Mac tylko TEST; 036 PROD tylko zainstalowana PWA; 037 księga podwójnego zapisu; 038 Poker Premium.
039 ręczna inicjalizacja; 040 gracze/data/otwarcie/zamknięcie; 041 historyczna gra w historii; 042 w statystykach; 043 rzeczywista kasa oddzielnie; 044 brak importera v4; 045 pokrycie finansów min. 95%; 046 fizyczne iPadOS/iOS/Android; 047 niezależny audyt każdego PROD; 048 zero błędów krytycznych i wysokich.
## Zatwierdzone 2026-12-01
- DEC-049: CASH, PLAYER_RESERVE, GAME_POOL, opcjonalne OPENING_EQUITY.
- DEC-050: Gotówka = salda graczy + aktywna pula.
- DEC-051: Najpierw środki z kasy, następnie proponowana dopłata do limitu.
- DEC-052: Dokupienia z kasy dozwolone podczas gry.
- DEC-053: Nowe wpłaty tylko w ramach wpisowego i dokupień (oraz jednorazowe otwarcie).
- DEC-054: Rozróżnienie korekt ewidencyjnych i rzeczywistych przepływów.
- DEC-055: Zakaz zmiany uczestników i nominałów podczas korekty.
- DEC-056: Historyczna gra oddzielona od księgi operacyjnej.
- DEC-057: Wyjaśnienie różnicy historycznej; niezweryfikowane wyniki poza rankingiem.
- DEC-058: Kontrola fizycznej gotówki; niewyjaśniona różnica blokuje nową grę.
Specyfikacja: [13](13-financial-ledger-specification.md), [15](15-financial-scenarios.md).
Otwarte: hosting, szczegółowa procedura odzyskiwania po fizycznym przepływie gotówki, usuwanie różnic kasowych, indeksy, prototyp UI i pozostałe ustalenia audytu. Propozycje techniczne nie są automatycznie decyzjami użytkownika.
## DEC-059–068 zatwierdzone
- DEC-059: Brak osobnego rekordu anulowanej gry; zachować księgę i ślad audytowy.
- DEC-060: Usunięcie uczestnika po wpisowym przed startem tylko po rozliczeniu środków i żetonów.
- DEC-061: Powrót z podliczania do gry przed zatwierdzeniem rozliczenia.
- DEC-062: Trwały zapis zamiaru i procedura odzyskiwania.
- DEC-063: Blokada operacji finansowych przy niepewności.
- DEC-064: Automatyczny zapis danych roboczych przy zmianie.
- DEC-065: Jedna instancja zapisująca, pozostałe tylko odczyt.
- DEC-066: Pobranie aktualizacji podczas gry dozwolone, aktywacja odroczona.
- DEC-067: Obowiązkowy backup przed migracją schematu.
- DEC-068: operationIntents i cashReconciliations, 16 tabel.
[Specyfikacja maszyny stanów](14-state-machine-specification.md).
