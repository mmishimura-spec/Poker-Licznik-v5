# 30 — Home Edition: kopia operacyjna i import

**AS06-D03 C / D06 C / D07 B (APPROVED 2026-12-08).** W docelowym kontrakcie wszystkie zapisy i konfliktujące skutki plikowe/cache wymagają wspólnego rzeczywistego Web Lock; brak API = odmowa, bez fallbacku. Zastępuje fallback DEC-162/496/529 tylko w tym zakresie (obowiązkowa wyłączność ROOT/LOCAL pozostaje). Jednorazowy TEST V1→V2 przez zweryfikowany eksport, kontrolowane odcięcie V1, czystą instalację i restore; bez mostu i bez automatycznego kasowania. Warunki odbioru i ograniczenia: [GAP-CLOSE](../coordination/reports/chatgpt/ARCH-SIMPLIFY-06-GAP-CLOSE.md). Aktualny kod V1 i historyczne dowody bez zmian; R2 nieautoryzowany, fizyczny iPad NOT RUN.

**AS06-D01–05.** Retencja 2+1+1 i walidacja źródeł V1 pozostają wymagane. Wycofanie dotychczasowej autoryzacji backupu, cleanup lub restore zależy od odbioru następcy i ścieżki wersjonowania. [Macierz R1-CLOSE](../coordination/handover/ARCH-SIMPLIFY-06-R1-CLOSE.md)

[DEC-595](93-dec-595-monetary-opening.md) określa pieniężny bilans otwarcia od zera albo z jedną historyczną grą. Ewidencja fizyczna żetonów jest odrębna.

[DEC-594 C1](92-dec-594-pre-opening-configuration.md) dodaje ścisły payload PRE_OPENING do istniejącej obudowy HomeBackupV1. Odtworzenie konfiguracji działa wyłącznie przed bilansem i nie zastępuje odtworzenia księgi ani kontroli fizycznych.

DEC-583 B rozdziela odbiór AUTO na R06A (trwałe zlecenie w DEV-04) i R06B (wykonanie plikowe oraz restore w DEV-05). [Podział odpowiedzialności](91-dec-583-redemption-backup-responsibility.md)


Obowiązują DEC-559–565 w zakresie utrzymanym przez DEC-572 i doprecyzowanym przez DEC-585–587. Niniejsza tabela zawiera obowiązującą zmianę retencji i eksportu względem [ARCH-SIMPLIFY-03](77-arch-simplify-03.md). Poprzedni tekst z DEC-449–461 pozostaje pod `d24057c`. **FINAL-05 OPEN. G1 READY. G2 NOT EVALUATED.**

## 1. Format i bezpieczeństwo

`HomeBackupV1` to ścisły JSON UTF-8 bez BOM z polami `format="POKER_LICZNIK_HOME_BACKUP"`, `backupVersion=1`, `protection="NONE"`, `checksum` i `payload`. Checksum to 64 małe znaki szesnastkowe SHA-256 dokładnych bajtów UTF-8 stringa payloadu. Weryfikacja przed parsowaniem payloadu. Zewnętrzny whitespace nie zmienia sumy, wewnętrzny jest częścią payloadu. Ścisłe parsowanie obu poziomów odrzuca m.in. duplikaty kluczy, błędny Unicode, nieznane wersje i nadmiarowe pola. Dane w pliku są jawne. Checksum nie zapewnia poufności ani autentyczności po celowym przeliczeniu. Oddzielić TEST i PROD, nie przekazywać surowej kopii do diagnostyki ani nie publikować rzeczywistych danych.

`HomeSnapshotV1` zawiera zamknięty nagłówek `backupId, backupType, appVersion, schemaVersion, environment, createdAt, databaseId, sourceInstallationId, dataGenerationId, businessRevision, recoveryRevision` oraz dokładnie 18 tabel `data`. `backupType` to LOCAL albo EXTERNAL. Backup zachowuje terminalne intenty, księgę, audyt, skład, migawki, trwałe dowody i właściwe ROOT. Lease, fence wykonawczy, LOCAL, kod, cache oraz magazyn plików nie należą do payloadu. Obowiązuje [projekcja ROOT](61-final-02-root-history-and-backup-contracts.md). Nie dopuszczać starszej projektowanej obudowy, szyfrowania ani kompresji przez niejawny fallback. DEC-555 wyklucza fikcyjny adapter.

## 2. Stabilność i aktualność

Kopię operacyjną wykonuje się po spójnym odczycie wszystkich tabel i walidacji V0–V6, także w stabilnej aktywnej grze. Wymagana jest zgodna authority, brak nierozliczonego intentu lub kroku, niedokończonego przejścia lub procesu wersji, otwartej różnicy, nieznanego skutku albo wymaganej nieukończonej kontroli. Trwały szkic bez nierozliczonego skutku nie jest samodzielną przyczyną odmowy.

Serializacja i hash poza transakcją. Readback sprawdza zamrożony plik. Przy użyciu obowiązkowej kopii ponownie sprawdzić pod właściwym Web Lock/CAS stabilność, databaseId, environment, installationId, generation, schemaVersion, B/R i faktyczne istnienie VERIFIED. T nadal chroni zapisy i preflight. Jeśli B/R lub kontekst zmieniły się podczas eksportu, prawidłowy plik może pozostać starszym stabilnym punktem, lecz nie zaspokaja aktualnego wymagania. Weryfikacja, eksport i rotacja jako bookkeeping nie zwiększają recoveryRevision.

## 3. Ostateczna polityka DEC-560

Tabela uwzględnia DEC-572. `AUTO` oznacza wykonanie po zatwierdzonym skutku i osiągnięciu stabilności. `REQUIRED` przed migracją oznacza warunek wejścia. Obowiązek zewnętrzny przy rozliczeniu powstaje po commicie i podlega DEC-565. `RECOMMENDED` oznacza zalecenie poza przebiegiem gry, a `NONE` brak wyzwolenia z tego zdarzenia.

| Zdarzenie | Lokalna operacyjna | Lokalna końcowa | Zewnętrzna |
|---|---|---|---|
| Przygotowanie gry | NONE | NONE | NONE |
| Rozpoczęcie gry | AUTO | NONE | NONE |
| Rebuy | AUTO | NONE | NONE |
| Wypłata | AUTO | NONE | NONE |
| Zmiana rezerwy | AUTO | NONE | NONE |
| Wymiana żetonów | AUTO | NONE | NONE |
| Rozliczenie gry | AUTO | AUTO | REQUIRED |
| Anulowanie | NONE | NONE | NONE |
| Anulowanie ze zwrotem środków | AUTO | NONE | NONE |
| Korekta finansowa | AUTO | NONE | RECOMMENDED |
| Przed migracją | REQUIRED | NONE | REQUIRED |

Automat uruchamia się po rzeczywistym zatwierdzeniu odpowiedniego skutku i osiągnięciu stabilności. Zdarzenie rozpoznaje się po istniejącym zatwierdzonym skutku, nie po samym kliknięciu, receipt retry ani po nazwie typu pojedynczej pozycji. Zmiana rezerwy nie ustanawia nowego polecenia. Współwystępujące skutki tego samego commita mogą korzystać z jednego stabilnego obrazu. Po rozliczeniu rotowana kopia i niezależna końcowa zachowują odrębne miejsca retencji. Rutynowy eksport zewnętrzny następuje wyłącznie po rozliczeniu. Zalecenie po korekcie finansowej i aktualna kopia przed migracją wynikają z odrębnych wierszy. Zalecenie zewnętrzne jest informacją dostępną poza przebiegiem gry, bez timera, przypomnień i dodatkowego okna podczas gry. Obowiązek zewnętrzny po rozliczeniu trwa, dopóki rzeczywista kopia nie przejdzie readback. **Niepowodzenie kopii nie wycofuje zatwierdzonego skutku finansowego.** Przed migracją brak jednej z dwóch bieżących kopii blokuje rozpoczęcie odpowiedniej operacji. Ręczna lokalna kopia stabilnego punktu oraz odrębne wymagania ochrony bieżącej gałęzi przed importem pozostają według [44](44-p1-staged-receipts-and-validation.md) i [61](61-final-02-root-history-and-backup-contracts.md).

Klasyfikacja po commicie korzysta z rzeczywistych skutków. Zmiana rezerwy oznacza zmianę netto przypisaną do konta. Przeniesienie środków do rezerwy wyłącznie w ramach zwykłego anulowania zachowuje wiersz NONE. Anulowanie ze zwrotem oznacza rzeczywisty wypływ CASH powiązany z udokumentowanym REFUND. Zmiana metadanych bez księgowań nie jest korektą finansową. Jeden commit z kilkoma przesłankami wystarcza do przygotowania jednego stabilnego obrazu bez mnożenia kopii w obrębie tego samego miejsca retencji. Ponowny odczyt receipt nie jest przesłanką do nowej kopii. [Dowody 04A](78-arch-simplify-04a.md).

### Aktywna delta DEC-578–582

Dodatni terminalny CHIP_REDEMPTION w trybie pełnym lub częściowym oraz trwałe EXITED bez żetonów uruchamiają AUTO wyłącznie dla lokalnej kopii operacyjnej, po stabilizacji. Bez wymiany kopii chronionej i bez dodatkowego eksportu. Powtórzenie receipt nie uruchamia AUTO ponownie. Routing do settlement nie tworzy oddzielnego triggera zwrotu. Standardowy settlement zachowuje obowiązki kopii. Wiersz finansowej korekty powyżej zachowuje znaczenie historyczne. METADATA_ONLY nie spełnia jego warunku, a ścieżka finansowej korekty jest wyłączona. Awaria kopii nie wycofuje zatwierdzonego EXITED ani zwrotu. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)

### Obowiązek po rozliczeniu (DEC-565 B)

Brak zweryfikowanej kopii zewnętrznej po rozliczeniu nie blokuje `SESSION_CREATE` ani `SESSION_START` po spełnieniu ich dotychczasowych oddzielnych warunków. Kontrole finansowe i fizyczne, DEC-546, authority i CAS nadal obowiązują. Obowiązek jest widoczny poza rozgrywką. Restart, rozpoczęcie następnej gry i zmiana rewizji nie usuwają nierozliczonego obowiązku. Bez przypomnień i nowych stanów operacji.

Wyprowadzić listę rozliczeń z zatwierdzonych `SESSION_SETTLED` z ich niezmiennym ID, gałęzią i referencją do rewizji. Pokrycie jest wykazane przez rzeczywisty ponowny odczyt zgodnego pliku EXTERNAL, połączenie z `backupHistory` VERIFIED i `BACKUP_VERIFIED` oraz zachowanie tego samego zdarzenia rozliczenia w zweryfikowanym payloadzie. Jeden plik może pokryć kilka zachowanych rozliczeń. Brak pliku, brak udokumentowanego readback, błędna tożsamość lub plik sprzed danego rozliczenia nie dowodzą pokrycia. Oblicza się projekcję z istniejącej historii i dostępnych plików, bez osobnego outboxa. Brak dostępnego pliku po wcześniejszym prawidłowym A4 nie usuwa zdarzenia historycznego ani nie dowodzi, że eksport wcześniej się nie odbył.

Kopia, która pokrywa rozliczenie, może być starsza od bieżącego obrazu. Przed migracją pod właściwym CAS nadal wymagane są dwie istniejące zweryfikowane kopie związane z bieżącym punktem z §2. `EXPORTED` i brak dostępnych bajtów nie zaspokajają tych bram. [Dowody 04B](79-arch-simplify-04b.md).

## 4. Retencja i pojemność

Zachować do dwóch zweryfikowanych lokalnych kopii operacyjnych, jedną niezależną lokalną kopię ostatniej rozliczonej gry oraz jedną zweryfikowaną kopię zewnętrzną (DEC-586). Wszystkie są pełnymi obrazami JSON NONE + SHA-256. Kopia końcowa pozostaje poza rotacją operacyjną. Zastępuje ją pełna poprawna kopia następnego rozliczenia po osiągnięciu stabilności, trwałym zapisie i skutecznym ponownym odczycie. Jeżeli weryfikacja nowej kopii zawiedzie, zachować dotychczasowy poprawny punkt tej klasy. `EXPORTED` nie ustanawia `VERIFIED`. Operator utrzymuje odrębne pliki zewnętrzne. Bez harmonogramów, przypomnień i konfiguracji retencji.

Limity to 256 MiB pliku i payloadu, 2 MiB rekordu, 5 mln rekordów i głębokość 32 dla każdego parsowanego JSON. Preflight mierzy faktyczny UTF-8 i escaping, przestrzeń zajętą przez jednocześnie zachowane kopie i kandydatów, staging oraz konserwatywną rezerwę na zakończenie lub recovery. Przed przyjęciem nowego fizycznego zobowiązania sprawdzić dostępność. Przy braku miejsca albo nieznanej granicy odmówić nowego zobowiązania, zachować poprzednią bazę i kopie oraz możliwość bezpiecznego zakończenia lub recovery już przyjętej operacji. DEC-568 przenosi odbiór pojemności na trzy scenariusze i CAP-01–06. [Scenariusze pojemności](81b-arch-simplify-05b-validation-simplification.md#pojemność-cap-0106) · [Cykl artefaktu](63-final-03-technical-process-contracts.md).

Cykl DEC-585 to SNAPSHOT, WRITE, VERIFY, CLEANUP. Fakty GENERATED, EXPORTED i VERIFIED zachowują swoje znaczenie. Do czasu weryfikacji nowego pliku i ponownego odczytu zachowywanych kopii wolno chwilowo przekroczyć retencję. Cleanup ponownie ustala stan OPFS i przy usuwaniu kopii zewnętrznej korzysta z jawnie wskazanych plików operatora. Brak pliku nie dowodzi udanej rotacji. Historia pozostaje, a historyczne VERIFIED bez dostępnych, zgodnych bajtów nie zaspokaja bieżącego wymagania. DEC-585 wycofuje atomowy RotationProof oraz propozycję transakcyjnego magazynu artefaktów IndexedDB.

DEC-587 dopuszcza pokrycie kilku zleceń AUTO jedną nowszą kopią wyłącznie dla źródeł i receipt faktycznie zawartych w jej zweryfikowanym payloadzie, przy zgodnych rewizjach i gałęzi. Niezależny plik końcowy zachowuje osobną rolę. Wznowienie korzysta z rzeczywistych plików i historii; nie ponawia skutków finansowych. [Rejestr DEC-585–587](09-project-decisions.md#dec-585--bezpieczny-cleanup-opfs)

## 5. Wspólny koordynator importu

DEC-590 wycofuje dedykowany protokół transferu, stany źródła i plik TRANSFER. STANDARD importuje LOCAL lub EXTERNAL na istniejącej albo zarezerwowanej pustej instalacji. Jeden zaufany operator odpowiada za używanie jednej aktywnej instalacji. Aplikacja nie synchronizuje i nie wycofuje źródła. STANDARD oznacza świadome odtworzenie ze znanego kompletnego punktu. Utratę źródła z nierozstrzygniętymi zobowiązaniami obsługuje EMERGENCY z EXTERNAL i zatwierdzoną blokadą DEC-574.

Wspólne przetwarzanie wymaga staging V0–V6, Web Locks i CAS ROOT/LOCAL. Kompletność wykonawcza V0–V6 pozostaje otwartym dowodem. Chronić obecną poprawną gałąź przed MAIN. MAIN atomowo instaluje 18 tabel i nową generację pod lokalną tożsamością. FINAL importu zachowuje RECOVERY_PENDING. RESTORE_ACTIVATE wymaga prawidłowej proweniencji STANDARD i świeżych kontroli fizycznych. Różnica zobowiązań znana z poprzedniej gałęzi blokuje finanse. EMERGENCY pozostaje bez aktywacji przy obecnych źródłach dowodów. Po MAIN jawne wznowienie nie ponawia instalacji ani księgowań. Starszy nieobsługiwany format i stary układ magazynu podlegają odmowie bez resetu i kasowania danych.

## 6. Diagnostyka

`DiagnosticExportV1` ma odrębną sygnaturę, minimalne agregaty obszaru i kodu błędu z dodatnią liczebnością każdej pary, środowisko oraz czas. Bez tabel, payloadu operacyjnego, nieprzetworzonej treści, sekretów i danych uczestników. Nie wpisywać do `backupHistory`, nie rotować jako kopii, nie oznaczać VERIFIED. Oba wejścia importu odrzucają diagnostykę na granicy obudowy. Gdy potrzebne jest zachowanie jedynych rzeczywistych dowodów, zabezpiecza się je osobno z zachowaniem autoryzacji i prywatności. Nie nadpisywać jedynej dostępnej gałęzi przy braku możliwości jej bezpiecznego zabezpieczenia.
