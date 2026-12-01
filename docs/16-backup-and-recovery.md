# Kopie zapasowe, odzyskiwanie, transfer i migracje — specyfikacja 1.1
DEC-083–099 zatwierdzone. Bez implementacji.
- DEC-083: Pełna wersjonowana kopia .pokerbackup zawierająca dane JSON.
- DEC-084: Obowiązkowe AES-256-GCM z hasłem operatora.
- DEC-085: Automatyczne, ostatnie 5 lokalnych punktów odzyskiwania.
- DEC-086: Przypomnienia po rozliczeniu, korekcie, wypłacie i anulowaniu gry.
- DEC-087: Ponowny odczyt i pełna walidacja zapisanego pliku obowiązkowej kopii.
- DEC-088: Wyłącznie lokalne nośniki, bez chmury.
- DEC-089: Ostatnie 5 kopii zewnętrznych bez dodatkowej retencji.
- DEC-090: Starsza kopia po ostrzeżeniu, zabezpieczeniu bieżących danych i akceptacji.
- DEC-091: Odtwarzanie aktywnej gry w specjalnym trybie odzyskiwania.
- DEC-092: Dedykowany transfer, stare urządzenie tylko do odczytu.
- DEC-093: Awaryjne odzyskanie z kopii i obowiązkowa kontrola gotówki oraz kasetki.
- DEC-094: Obsługa wszystkich produkcyjnych schematów 5.x.
- DEC-095: Wersjonowane migracje z walidacją i możliwością odzyskania.
- DEC-096: backupHistory i deviceTransfers – 19 tabel.
- DEC-097: Lokalna blokada, generacja urządzenia i kontrolowany transfer bez serwera.
- DEC-098: Cele RPO/RTO do weryfikacji w testach.
- DEC-099: Minimum 95% pokrycia linii modułu bezpieczeństwa danych.
## Zakres i harmonogram
Pełne kopie, bez przyrostowych. Snapshot wszystkich 19 tabel, w tym szkice, rewizje, zamiary i historia transferów; wykluczyć cache SW, kod, blokady instancji, wyniki solvera i zawartość magazynu snapshotów. Metadane urządzenia odtwarzać świadomie, nie kopiować aktywnej blokady/autoryzacji. Automatyczne ostatnie 5 lokalnych punktów: inicjalizacja, rozliczenie, korekta, wypłata, anulowanie, zmiana konfiguracji żetonów, inwentaryzacja, przed importem/migracją/transferem gdy możliwe. Lokalny snapshot nie chroni przed usunięciem origin ani utratą urządzenia. Proponowany odrębny techniczny magazyn snapshotów poza 19 tabelami logicznymi; nie rekurencyjny. Zewnętrzny eksport ręczny, przypomnienie po rozliczeniu, korekcie, wypłacie i anulowaniu, również po inicjalizacji. Obowiązkowy zweryfikowany eksport przed migracją schematu, transferem i zastąpieniem istniejących poprawnych danych. Retencja DEC-089: ostatnie 5 kopii zewnętrznych, bez miesięcznych/rocznych ani specjalnych dodatkowych okresów. Operator zarządza plikami, aplikacja ich nie usuwa. Lokalny katalog, USB-C, dysk, inne urządzenie jako magazyn plików; bez iCloud/Drive/OneDrive/GitHub. Systemowy picker może nie ujawniać chmurowej lokalizacji; ostrzeżenie operatora, brak automatycznego uploadu.
## Format i kryptografia
.pokerbackup: wersjonowana kopia JSON, opcjonalna kompresja (do dopracowania). Nazwa PokerLicznik_PROD_YYYY-MM-DD_HHMMSS_R0042.pokerbackup; rewizja nie jest wersją aplikacji. Manifest: format, backupFormatVersion, schemaVersion, appVersion, backupId, databaseId, environment, sourceInstallationId, databaseRevision, authorityEpoch, backupType, createdAt, encryption, integrity, payload. Wrażliwe metadane i podsumowania wewnątrz szyfrogramu. Zewnętrzny nagłówek minimalny, uwierzytelniony jako AAD. PROD obowiązkowo AES-256-GCM z hasłem; proponowane Web Crypto, PBKDF2-HMAC-SHA256 minimum 600000 iteracji, losowy salt >=128 bitów, unikalny IV 96 bitów, SHA-256 jednoznacznie serializowanej zawartości. Parametry i limity KDF, rozmiaru, dekompresji oraz kanonizacji do weryfikacji przed implementacją. Nie przechowywać hasła; brak odzyskania zapomnianego hasła. Hasło niezależnie od urządzenia. Szyfrowanie kopii nie oznacza szyfrowania IndexedDB. Brak danych PROD w TEST.
## Eksport i weryfikacja
Spójny snapshot w transakcji odczytu wszystkich tabel, aktualna rewizja, walidacja, manifest, szyfrowanie, eksport systemowy. GENERATED = wygenerowano; EXPORTED = przekazano mechanizmowi zapisu, nie dowód trwałego zapisu; VERIFIED = ponownie wskazano zapisany plik, odszyfrowano i zwalidowano. Obowiązkowa kopia musi być VERIFIED i odpowiadać bieżącemu stanowi biznesowemu. Metadane historii backupu nie mogą same unieważniać weryfikacji: proponowane rozdzielenie rewizji biznesowej i technicznej, dokładny kontrakt CAS otwarty. Panel: ostatnia zweryfikowana kopia, aktualna rewizja, niezabezpieczone zmiany, eksport, weryfikacja, import, transfer, snapshoty.
## Walidacja BK01–15
BK01 format; BK02 uwierzytelnienie i hasło; BK03 checksum; BK04 kompletność tabel właściwych dla schematu; BK05 typy; BK06 referencje; BK07 unikalność i idempotencja; BK08 księga i salda; BK09 żetony i pula; BK10 stan gry; BK11 zamiary i korekty; BK12 środowisko (blokada w obu kierunkach); BK13 kompatybilność; BK14 pochodzenie i rewizja; BK15 limity wejścia. Nie usuwać błędnych rekordów. Niepewny zamiar może być poprawnym stanem backupu, ale wymaga blokady po odtworzeniu. Uszkodzone dane diagnostyczne eksportować osobno, nie oznaczać jako poprawnej kopii.
## Odtwarzanie
Wybór pliku, hasło, walidacja, migracja starszego schematu w obszarze tymczasowym, porównanie databaseId/epoch/rewizji i liczby graczy/gier/transakcji, CASH/rezerw/puli, ostrzeżenie o utracie nowszych danych, zweryfikowana kopia aktualnej poprawnej bazy, akceptacja, atomowa zamiana, ponowna walidacja, kontrola gotówki i kasetki, wyjaśnienie zamiarów. Nie scalać ksiąg. Starsza kopia dopuszczalna świadomie; zachować ślad odtworzenia i nie używać ponownie kluczy/revizji umożliwiających stale writes. Przy uszkodzonej bazie zachować surowe dane diagnostyczne przed nadpisaniem, jawna procedura awaryjna. Nie inicjalizować automatycznie po usunięciu danych. Standardowy import tylko READY/COMPLETED bez oczekujących operacji; specjalne odzyskanie aktywnej gry na pustej instalacji lub w kontrolowanym trybie awaryjnym. Odtworzyć PREPARATION/IN_PROGRESS/COUNTING/CORRECTION wraz ze szkicem, bez ponownego fizycznego przekazania. RECOVERY_REQUIRED blokuje finanse. Inwentaryzacja aktywnej gry obejmuje także żetony w grze, bez zmiany jej wyniku. Nie wyjaśniać różnic fikcyjnymi zapisami. Fizyczne odzyskiwanie według 19; szczegółowa rekonstrukcja zależnych operacji nadal otwarta.
## Transfer planowany
READY/COMPLETED, brak oczekujących operacji, kontrola gotówki i kasetki. Trwała blokada starej instalacji TRANSFER_PENDING przed snapshotem, kopia transferowa VERIFIED, import i walidacja na nowym urządzeniu, kontrola fizyczna, aktywacja nowej generacji, stara instalacja RETIRED tylko odczyt (bez automatycznego czyszczenia). Zachować databaseId, nowy installationId, authorityEpoch+1, transferId, sourceInstallationId, authorityStatus, activatedAt, lastTransferAt. Blokada starej instalacji trwa także po restarcie; nie odblokowywać po timeout. Przerwanie przed blokadą: normalna praca; po blokadzie: wznowienie eksportu/importu; niepewność aktywacji: ręczne wyjaśnienie. Proponowane potwierdzenie aktywacji przenoszone lokalnie; szczegółowy protokół potwierdzenia, anulowania i wiązania pliku z docelową instalacją wymaga dopracowania. Bez serwera nie można globalnie zagwarantować jednej aktywnej kopii, wykryć wszystkich powtórzeń ani zdalnie zablokować utraconego urządzenia. Nie używać dwóch kopii równolegle. Odtworzenie starszej kopii nie może automatycznie odblokować RETIRED na tym samym urządzeniu.
## Transfer awaryjny
Ostatnia poprawna kopia, nowa instalacja, jawne awaryjne przejęcie, kontrola gotówki i kasetki, wyjaśnienie operacji po kopii, blokada finansowa przy niepewności. Nie deklarować globalnie aktualnej generacji, gdy źródło niedostępne. Utracone urządzenie może nadal posiadać dane. Brak hasła: inna dostępna kopia lub działające urządzenie.
## Migracje
Niezależne appVersion, schemaVersion, backupFormatVersion. Obsługa wszystkich produkcyjnych schematów 5.x; nowszy nieobsługiwany odrzucić; brak automatycznego downgrade. Wykryć wymagany schemat przed otwarciem bazy w trybie upgrade; READY/COMPLETED, brak oczekujących operacji, VERIFIED bieżąca kopia, wyłączność i zamknięcie innych połączeń, walidacja źródła, jawne kolejne kroki migracji, walidacja docelowa, commit schematu i historii, uruchomienie zgodnego kodu. Preferować pojedynczą transakcję upgrade IndexedDB; operacje wieloetapowe wymagają trwałego protokołu odzyskania. Nie migrować automatycznie przy starcie bez spełnienia warunków. MG01–12: zachować graczy/ID, historię, salda indywidualne, CASH, księgę, korekty, żetony, zamiary, brak duplikacji, brak nieudokumentowanej zmiany wyników, środowisko, historię migracji. Import starszych kopii migruje dane tymczasowe przed zastąpieniem. Szczegółowe indeksy, schematy i fixture każdej wersji przed wydaniem.
## PWA i pamięć
Pobranie podczas gry, aktywacja odroczona; spójny kompletny zestaw zasobów, zachować poprzednią działającą wersję. Niekompletne pobranie/instalacja: stara wersja. Błąd migracji przed commit: rollback. Po commit nowego schematu: zgodny tryb odzyskiwania; nie uruchamiać niezgodnego starego kodu. Rollback kodu i danych osobno, nie tracić nowszych transakcji. StorageManager.persist/persisted/estimate jeśli dostępne, obsługa quota, ograniczenie snapshotów, walidacja startowa. Brak gwarancji trwałości pamięci PWA.
## Cele RPO/RTO (DEC-098)
Zamknięcie: 0 zatwierdzonych transakcji / 10 s; restart: 0 / 30 s od uruchomienia PWA; przerwana operacja: brak utraty zatwierdzonych zapisów / zależnie od kontroli fizycznej; uszkodzenie bazy: ostatnia poprawna kopia / 5 min technicznego odtworzenia; utrata urządzenia: ostatnia kopia zewnętrzna / 15 min na przygotowanym urządzeniu; nieudana migracja: 0 przy poprawnej aktualnej kopii / 5 min technicznego odzyskania. Cele do pomiaru, nie gwarancje; czas wyjaśniania fizycznych różnic poza RTO.
## Model
19 tabel logicznych. backupHistory: id, backupType, databaseRevision, schemaVersion, createdAt, exportedAt, verifiedAt, checksum, status, fileSize, environment. deviceTransfers: id, databaseId, sourceInstallationId, targetInstallationId (jeśli znana), sourceEpoch, targetEpoch, backupId, transferType, status, createdAt, completedAt, reason. metadata rozszerzyć o tożsamość bazy/instalacji i generację/status. Zachować ślad audytowy, nie przechowywać hasła. Magazyn snapshotów techniczny poza 19 tabelami.
## Testy DR
- DR01: Pełny backup wszystkich tabel.
- DR02: Backup offline.
- DR03: Snapshot aktywnej gry.
- DR04: Szkic korekty i oryginał.
- DR05: Zachowanie oczekującego zamiaru.
- DR06: Poprawne hasło.
- DR07: Błędne hasło: brak importu.
- DR08: Zmodyfikowany szyfrogram: odrzucenie.
- DR09: Uszkodzony plik: odrzucenie.
- DR10: Brak tabeli: odrzucenie.
- DR11: Niespójna księga: odrzucenie.
- DR12: Błędne referencje: odrzucenie.
- DR13: TEST do PROD: blokada.
- DR14: PROD do TEST: blokada.
- DR15: Starsza kopia: ostrzeżenie i akceptacja.
- DR16: Nowszy schemat: blokada.
- DR17: Starszy schemat: migracja.
- DR18: Awaria importu: poprzednie dane.
- DR19: Brak miejsca: bezpieczne przerwanie.
- DR20: Aktywna gra: brak ponownego księgowania.
- DR21: Korekta: zachowanie rewizji.
- DR22: Oczekująca wypłata: bez ponownej wypłaty.
- DR23: Utrata urządzenia: kontrola fizyczna.
- DR24: iPad do iPhone.
- DR25: iPad do Android.
- DR26: Android do iPad.
- DR27: Stare urządzenie tylko odczyt.
- DR28: Przerwany transfer: wznowienie.
- DR29: Powtórzony transfer: lokalna kontrola duplikatu.
- DR30: Migracja bez backupu: blokada.
- DR31: Niezweryfikowany backup: blokada.
- DR32: Migracja podczas gry: odroczenie.
- DR33: Przerwana migracja: rollback lub odzyskanie.
- DR34: Nieuzasadniona zmiana salda: odrzucenie.
- DR35: Stary kod z nowym schematem: blokada.
- DR36: Niekompletna aktualizacja: zachowanie działającej wersji.
- DR37: Stara instancja: aktualny snapshot lub blokada.
- DR38: Usunięcie pamięci: brak pozornej automatycznej inicjalizacji.
- DR39: Złośliwy/duży plik: bezpieczne odrzucenie.
- DR40: Nieaktualna kopia przed migracją: wymóg nowej.
- DR41: Fizyczne testy eksportu/importu na trzech platformach.
- DR42: Pełne odtworzenie katastroficzne.
Minimum 95% pokrycia linii modułu backupu, walidacji i migracji. Testy niewykonane. Dodatkowo sprawdzić retencję 5/5, brak uploadu, ponowny odczyt obowiązkowej kopii, RPO/RTO i blokadę RETIRED po odtworzeniu. 

Backup zachowuje wszystkie sześć statusów i historię kroków zamiaru; odtworzenie nie omija blokad DEC-100–117.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

Backup zachowuje wszystkie wersje zestawów, historyczne nominały i dynamiczne kolekcje; walidacja referencji i limitów według wersji.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

## DEC-245–280
Typowany manifest i projekcja aktualności; dokładne wykluczenia do finalizacji. Szczegóły: [25](25-nested-data-contracts-and-validation.md).
