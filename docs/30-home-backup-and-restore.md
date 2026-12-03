# 30 — Home Edition: kopia operacyjna i import

Obowiązują DEC-559–565 B w zakresie opisanym w [ARCH-SIMPLIFY-03](77-arch-simplify-03.md). Poprzedni tekst z DEC-449–461 pozostaje pod `d24057c`. **FINAL-05 OPEN, G1 BLOCKED.**

## 1. Format i bezpieczeństwo

`HomeBackupV1` to ścisły JSON UTF-8 bez BOM z polami `format="POKER_LICZNIK_HOME_BACKUP"`, `backupVersion=1`, `protection="NONE"`, `checksum` i `payload`. Checksum to 64 małe znaki szesnastkowe SHA-256 dokładnych bajtów UTF-8 stringa payloadu. Weryfikacja przed parsowaniem payloadu. Zewnętrzny whitespace nie zmienia sumy, wewnętrzny jest częścią payloadu. Ścisłe parsowanie obu poziomów odrzuca m.in. duplikaty kluczy, błędny Unicode, nieznane wersje i nadmiarowe pola. Dane w pliku są jawne. Checksum nie zapewnia poufności ani autentyczności po celowym przeliczeniu. Oddzielić TEST i PROD, nie przekazywać surowej kopii do diagnostyki ani nie publikować rzeczywistych danych.

`HomeSnapshotV1` zawiera zamknięty nagłówek `backupId, backupType, appVersion, schemaVersion, environment, createdAt, databaseId, sourceInstallationId, dataGenerationId, businessRevision, recoveryRevision` oraz dokładnie 19 tabel `data`. `backupType` to LOCAL, EXTERNAL lub TRANSFER. Backup zachowuje terminalne intenty, księgę, audyt, skład, migawki, trwałe dowody i właściwe ROOT. Lease, fence wykonawczy, LOCAL, kod, cache oraz magazyn plików nie należą do payloadu. Obowiązuje [projekcja ROOT](61-final-02-root-history-and-backup-contracts.md). Nie dopuszczać starszej projektowanej obudowy, szyfrowania ani kompresji przez niejawny fallback. DEC-555 wyklucza fikcyjny adapter.

## 2. Stabilność i aktualność

Kopię operacyjną wykonuje się po spójnym odczycie wszystkich tabel i walidacji V0–V6, także w stabilnej aktywnej grze. Wymagana jest zgodna authority, brak nierozliczonego intentu lub kroku, niedokończonego przejścia lub procesu wersji, otwartej różnicy, nieznanego skutku albo wymaganej nieukończonej kontroli. Trwały szkic bez nierozliczonego skutku nie jest samodzielną przyczyną odmowy. Zamrożony TRANSFER jest stabilnym punktem po ukończeniu TRANSFER_LOCK z ROOT TRANSFER_PENDING i rekordem PREPARING, według [31](31-home-device-transfer.md). Wcześniejsza zwykła obowiązkowa kopia przed transferem nie jest tym zamrożonym artefaktem.

Serializacja i hash poza transakcją. Readback sprawdza zamrożony plik. Przy użyciu obowiązkowej kopii ponownie sprawdzić pod właściwym Web Lock/CAS stabilność, databaseId, environment, installationId, generation, schemaVersion, B/R i faktyczne istnienie VERIFIED. T nadal chroni zapisy i preflight. Jeśli B/R lub kontekst zmieniły się podczas eksportu, prawidłowy plik może pozostać starszym stabilnym punktem, lecz nie zaspokaja aktualnego wymagania. Weryfikacja, eksport i rotacja jako bookkeeping nie zwiększają recoveryRevision.

## 3. Ostateczna polityka DEC-560

| Zdarzenie | Lokalny | Zewnętrzny |
|---|---|---|
| Przygotowanie gry | Nie | Nie |
| Rozpoczęcie gry | Automatyczny | Zalecany |
| Rebuy | Automatyczny | Nie |
| Wypłata | Automatyczny | Nie |
| Zmiana rezerwy | Automatyczny | Nie |
| Wymiana żetonów | Automatyczny | Nie |
| Rozliczenie gry | Automatyczny | Obowiązkowy |
| Anulowanie | Nie | Nie |
| Anulowanie ze zwrotem środków | Automatyczny | Nie |
| Korekta finansowa | Automatyczny | Zalecany |
| Przed migracją | Obowiązkowy | Obowiązkowy |
| Przed transferem | Obowiązkowy | Obowiązkowy |

Automat uruchamia się po rzeczywistym zatwierdzeniu odpowiedniego skutku i osiągnięciu stabilności. Zdarzenie rozpoznaje się po istniejącym zatwierdzonym skutku, nie po samym kliknięciu, receipt retry ani po nazwie typu pojedynczej pozycji. Zmiana rezerwy nie ustanawia nowego polecenia. Współwystępujące skutki tego samego commita mogą korzystać z jednego stabilnego obrazu. Zalecenie zewnętrzne jest informacją dostępną poza przebiegiem gry, bez timera, przypomnień i dodatkowego okna podczas gry. Obowiązek zewnętrzny po rozliczeniu trwa, dopóki rzeczywista kopia nie przejdzie readback. **Niepowodzenie kopii nie wycofuje zatwierdzonego skutku finansowego.** Przed migracją lub transferem brak jednej z dwóch bieżących kopii blokuje rozpoczęcie odpowiedniej operacji. Ręczna kopia stabilnego punktu i wymagania ochrony bieżącej gałęzi przed importem pozostają według [44](44-p1-staged-receipts-and-validation.md) i [61](61-final-02-root-history-and-backup-contracts.md).

Klasyfikacja po commicie korzysta z rzeczywistych skutków. Zmiana rezerwy oznacza zmianę netto przypisaną do konta. Przeniesienie środków do rezerwy wyłącznie w ramach zwykłego anulowania zachowuje wiersz NONE. Anulowanie ze zwrotem oznacza rzeczywisty wypływ CASH powiązany z udokumentowanym REFUND. Zmiana metadanych bez księgowań nie jest korektą finansową. Jeden commit z kilkoma przesłankami wystarcza do jednego stabilnego obrazu lokalnego. Ponowny odczyt receipt nie jest przesłanką do nowej kopii. [Dowody 04A](78-arch-simplify-04a.md).

### Obowiązek po rozliczeniu (DEC-565 B)

Brak zweryfikowanej kopii zewnętrznej po rozliczeniu nie blokuje `SESSION_CREATE` ani `SESSION_START` po spełnieniu ich dotychczasowych oddzielnych warunków. Kontrole finansowe i fizyczne, DEC-546, authority i CAS nadal obowiązują. Obowiązek jest widoczny poza rozgrywką. Restart, rozpoczęcie następnej gry i zmiana rewizji nie usuwają nierozliczonego obowiązku. Bez przypomnień i nowych stanów operacji.

Wyprowadzić listę rozliczeń z zatwierdzonych `SESSION_SETTLED` z ich niezmiennym ID, gałęzią i referencją do rewizji. Pokrycie jest wykazane przez rzeczywisty ponowny odczyt zgodnego pliku EXTERNAL, połączenie z `backupHistory` VERIFIED i `BACKUP_VERIFIED` oraz zachowanie tego samego zdarzenia rozliczenia w zweryfikowanym payloadzie. Jeden plik może pokryć kilka zachowanych rozliczeń. Brak pliku, brak udokumentowanego readback, błędna tożsamość lub plik sprzed danego rozliczenia nie dowodzą pokrycia. Oblicza się projekcję z istniejącej historii i dostępnych plików, bez osobnego outboxa. Brak dostępnego pliku po wcześniejszym prawidłowym A4 nie usuwa zdarzenia historycznego ani nie dowodzi, że eksport wcześniej się nie odbył.

Kopia, która pokrywa rozliczenie, może być starsza od bieżącego obrazu. Przed migracją i transferem pod właściwym CAS nadal wymagane są dwie istniejące zweryfikowane kopie związane z bieżącym punktem z §2. `EXPORTED` i brak dostępnych bajtów nie zaspokajają tych bram. [Dowody 04B](79-arch-simplify-04b.md).

## 4. Retencja i pojemność

Pięć poprawnych lokalnych kopii i pięć poprawnych zewnętrznych. Operator utrzymuje pliki zewnętrzne. Nie usuwać starszej lokalnej kopii przed trwałym zapisem i ponownym odczytem nowej. EXPORTED nie ustanawia VERIFIED. Awaria zapisu, ponownego odczytu lub rotacji zachowuje wcześniejszy poprawny punkt odzysku i jego historię. Limity to 256 MiB pliku i payloadu, 2 MiB rekordu, 5 mln rekordów i głębokość 32 dla każdego parsowanego JSON. Preflight mierzy faktyczny UTF-8 i escaping, pełne obrazy lokalnego recovery, terminalną rezerwę, staging i chwilowe pięć plus jeden plik przed rotacją. Brak miejsca lub nieznany obraz blokują nowe zobowiązanie zgodnie z DEC-547, bez obcinania dowodów. [Cykl artefaktu](63-final-03-technical-process-contracts.md).

## 5. Wspólny koordynator importu

STANDARD, TRANSFER i EMERGENCY używają tego samego odczytu, staging V0–V6 i koordynatora ROOT/LOCAL. Oddzielne warunki wejścia w [77 § Import](77-arch-simplify-03.md#import). Przy istniejącej poprawnej bazie przed jej zastąpieniem zachować rzeczywiste zabezpieczenie gałęzi oraz dowód ochrony, z ponownym sprawdzeniem aktualności pod CAS. Przed MAIN stara baza pozostaje w całości. MAIN atomowo instaluje wszystkie 19 tabel i nową generację pod lokalną tożsamością. Po MAIN nowa baza jest zablokowana do LOCAL, FINAL i właściwych kontroli fizycznych. Dokładne receipt i fencing zachowane. Nie przenosić lokalnych uprawnień, nie wznawiać importowanego nieterminalnego zamiaru ani nie aktywować automatycznie. Przy zniszczeniu źródła stosować EMERGENCY. Brak wystarczających dowodów zawsze pozostawia finanse zablokowane.

Wykonane próby wspólnej ścieżki wejścia, ROOT/LOCAL, receipt i preflight są w [04C.1](80a-arch-simplify-04c1.md). Status RECOVERY_PENDING i wymagane kontrole pozostają po FINAL.

## 6. Diagnostyka

`DiagnosticExportV1` ma odrębną sygnaturę, minimalne agregaty obszaru i kodu błędu z dodatnią liczebnością każdej pary, środowisko oraz czas. Bez tabel, payloadu operacyjnego, nieprzetworzonej treści, sekretów i danych uczestników. Nie wpisywać do `backupHistory`, nie rotować jako kopii, nie oznaczać VERIFIED. Wszystkie trzy wejścia importu odrzucają diagnostykę na granicy obudowy. Gdy potrzebne jest zachowanie jedynych rzeczywistych dowodów, zabezpiecza się je osobno z zachowaniem autoryzacji i prywatności. Nie nadpisywać jedynej dostępnej gałęzi przy braku możliwości jej bezpiecznego zabezpieczenia.
