# UI Poker Premium

Zakres DEV-07 stosuje politykę backupu 2+1+1 i STANDARD RESTORE / EMERGENCY z [aktywnego kontraktu](30-home-backup-and-restore.md). Poniższe opisy transferu, hasła i starych retencji są historyczne. Korekty finansowe zastąpił DEC-578. [Raport](dev/DEV-07-results.md).
Zatwierdzony nowy interfejs Poker Premium, jasny/ciemny. Proponowane głęboka zieleń, złote akcenty, czytelna typografia bezszeryfowa, ciemny domyślny, cele dotykowe min. 48 px, ograniczone animacje. Tablet wielokolumnowy, telefon kompaktowy, pion i poziom. Nawigacja: Rozgrywka, Kasa, Kasetka, Historia, Statystyki, Gracze, Ustawienia. Ekran gry: stan, pula, uczestnicy, wpisowe/dokupienia, stan zapisu i offline. Przygotowanie → rozdanie → gra → podliczenie → weryfikacja → rozliczenie → backup. Potwierdzenia operacji finansowych, widoczne błędy i przyczyny blokad, blokada rozliczenia przy rozbieżności kolorów z ekranem uzgodnienia. TEST jednoznacznie oznaczony, odrębna ikona. Motyw lokalnie zapamiętany. Szczegóły wizualne do akceptacji prototypu.
Kasa: kontrola gotówki (oczekiwane, rzeczywiste, różnica, przyczyna, status); brak samodzielnej wpłaty. Przygotowanie: najpierw rezerwa, proponowana dopłata. Dokupienie: wybór gotówki lub rezerwy. Korekta: podgląd różnic, przyczyna, rodzaj przepływu, potwierdzenie fizyczne; blokada zmiany uczestników i nominałów. Historia: oznaczenie niezweryfikowanego wyniku. Blokada nowej gry przy niewyjaśnionej różnicy.

Ekran odzyskiwania pokazuje operację, kwotę, gracza i pytanie o fizyczne przekazanie gotówki/żetonów: tak, nie, niepewność. Niepewność blokuje finanse. Status zapisu: zapisuję/zapisano/błąd. Druga instancja tylko odczyt. Anulowana gra nie pojawia się w historii gier. [14](14-state-machine-specification.md).

Kasetka: cztery kategorie, stan per kolor, progi, inwentaryzacja oczekiwane/rzeczywiste/różnica/przyczyna, blokada nowej gry. Rozdanie: globalny podgląd, ręczna zmiana, nadwyżka, akceptacja częściowego startu, anulowanie/ponowienie obliczeń. Odzyskiwanie: rzeczywiste ilości obu kierunków. Dynamiczna lista kolorów jako kierunek rozszerzalności. [17](17-chip-engine-specification.md).

Panel bezpieczeństwa: ostatnia zweryfikowana kopia i rewizja, niezabezpieczone zmiany, eksport/hasło, ponowny odczyt, porównanie przed importem, transfer, punkty odzyskiwania, ostrzeżenia o chmurze i utracie hasła, status wycofanej instalacji. Retencja 5/5.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

Kontrola gotówki przed/po grze, kwota lub nominały (w tym 500 zł); ekran odzyskiwania z planem, rzeczywistymi kwotami/ilościami i krokami, bez przycisku obejścia. DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

Konfigurator 1–12 kolorów, archiwizacja, historia wersji, profile START 20/50/30 i REBUY, ostrzeżenia progów i nieudowodnionej optymalności.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

Statystyki: Przegląd, Rankingi, Gracze, Trendy, Raporty; archiwalni domyślnie wykluczeni z rankingów (DEC-199), jawny filtr, profile i historia zachowane. Dostępne 12 wykresów, 6 porównywanych serii, CSV/JSON/druk.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.


## Aktywna delta DEC-578–582

Przyszły UI łączy FULL z odczytanym trwałym planem. Wymaga jawnego potwierdzenia, pozwala udokumentować skutki rzeczywiste i nie ponawia wykonania fizycznego po restarcie. Routing i wyjście bez żetonów podlegają DEC-581/582. Dla kopii obowiązuje Home NONE i 3+1+2. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
