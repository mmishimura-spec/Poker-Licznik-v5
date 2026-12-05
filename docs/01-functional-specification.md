# Specyfikacja funkcjonalna
Język polski, PLN, 2–12 uczestników, pięć początkowych kolorów żetonów. Jedna aktywna gra. Moduły: Rozgrywka, Kasa, Kasetka, Historia, Statystyki, Gracze, Ustawienia.
- Gracze: dodawanie, wybór, zmiana nazwy, archiwizacja, stabilne ID, blokada kolizji znormalizowanych nazw. Każda gra wybór od zera.
- Przygotowanie: data, uczestnicy, wpisowe domyślnie 10 zł konfigurowalne, niezależny limit startowy domyślnie 10 zł, automatyczne wykorzystanie kasy do limitu. Podgląd automatycznego lub ręcznego rozdania, potwierdzenie, pozostały stan kasetki, unieważnienie podglądu po zmianie danych.
- Gra: zablokowany skład, oddzielne dokupienia, konfigurowalne szybkie kwoty i własna kwota, automatyczne/ręczne wydanie, nadwyżka do kasy, wymiana nominałów, ewidencja ruchów. Nie usuwać dokupień podczas gry.
- Podliczanie: liczby żetonów per kolor i gracz, czyszczenie wprowadzonych wartości, suma ilości i wartości, wynik, pula, kontrola zgodności, pojedynczy atomowy zapis. Powrót do wcześniejszego etapu tylko zgodnie z regułami stanu.
- Kasa: salda indywidualne i suma, zachowanie środków nieobecnych, wypłaty częściowe/pełne w groszach, potwierdzenie, czas i pozostałe saldo, historia; blokada od przygotowania do rozliczenia.
- Historia: data, uczestnicy, pula, otwarcie, nowe wpłaty, zamknięcie, wynik, nominały, powiązanie poprzedniej gry, eksport CSV rozgrywek i graczy. Korekta tylko ostatniej gry z kontrolą zależności.
- Statystyki: ranking, liczba gier, wygrane/przegrane/remisy, procent wygranych, wkład, salda końcowe, wynik netto, średnia, najlepsza/najgorsza gra, profil, wykres narastający, historia gracza. Wypłaty z kasy nie są wynikiem gry.
- Ustawienia: pięć początkowych kolorów, nominały i zapas, walidacja, konfiguracja następnej gry, motyw, limity, szybkie kwoty, wersja i changelog.
- Backup .pokerbackup (wersjonowany JSON, PROD szyfrowany): eksport, udostępnienie, import z walidacją i podglądem, potwierdzenie, odzyskanie, transfer między urządzeniami; przypomnienie po rozliczeniu, korekcie, wypłacie i anulowaniu. Brak importera v4 i trybu demo w PROD.
- PWA: offline, autosave, status zapisu, restart, obsługa konfliktów, aktualizacja bez utraty danych, komunikaty błędów. PROD mobilna zainstalowana PWA; TEST także komputer.
## Uzupełnienia DEC-049–058
Najpierw środki z kasy, potem proponowana dopłata do limitu. Dokupienia z rezerwy dozwolone. Brak samodzielnej wpłaty do kasy. Kontrola rzeczywistej gotówki i blokada nowej gry przy niewyjaśnionej różnicy. Korekta bez zmiany uczestników i nominałów, z rozróżnieniem przepływu fizycznego i błędu ewidencji. Historyczna gra bez księgowań; niezweryfikowane wyniki poza rankingiem. [Specyfikacja finansowa](13-financial-ledger-specification.md).

## DEC-059–068
Anulowanie bez osobnego rekordu gry, zachować ślad finansowy. Usunięcie uczestnika po wpisowym przed startem po rozliczeniu środków i żetonów. Powrót z podliczania przed rozliczeniem. Trwały zamiar, odzyskiwanie i blokada przy niepewności. Autosave przy zmianie, jedna instancja zapisująca, odroczona aktywacja aktualizacji, obowiązkowy backup przed migracją. [14](14-state-machine-specification.md).

## DEC-069–082
Globalne rozdanie, profile start/dokupienie, częściowy start po akceptacji i dodatnie wydanie każdemu, cztery kategorie zapasu, inwentaryzacja i blokada nowej gry przy różnicy, progi per kolor, odzyskanie częściowego wydania. Pięć kolorów w konfiguracji początkowej. Wymaganie rozszerzalności zgłoszone przez użytkownika: model i algorytm operują na kolekcji kolorów o trwałych ID, bez zakodowanego wymiaru pięć. DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. Snapshoty historyczne pozostają niezmienne.
[17](17-chip-engine-specification.md).

DEC-083–099: 5 lokalnych punktów i 5 zewnętrznych kopii bez dodatkowej retencji, weryfikacja obowiązkowych kopii, podgląd odtworzenia, specjalny tryb odzyskania aktywnej gry, kontrolowany transfer i awaryjne przejęcie.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED. Kontrola gotówki przed/po grze, kwota lub nominały, zero tolerancji, blokada finansów przy nieznanej różnicy, odzyskiwanie częściowe.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

Statystyki: 28 KPI indywidualnych, 15 grupowych, 7 rankingów, 12 wykresów, 10 raportów, CSV/JSON/druk. Archiwalni domyślnie poza rankingiem, jawne włączenie; historia zachowana.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## Aktywna delta DEC-578–582

Aktywny model Home dopuszcza po zakończeniu wyłącznie METADATA_ONLY. Podczas gry zachowuje legalny zwrot, trwałe EXITED i odrębne recovery. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
