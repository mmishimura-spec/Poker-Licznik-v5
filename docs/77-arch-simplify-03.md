# ARCH-SIMPLIFY-03 — konsolidacja architektury

**Aktualizacja DEC-566–572.** Tabela kopii i liczności poniżej dokumentują wynik ARCH-SIMPLIFY-03. Bieżące 3+1+2, warunki eksportu i zachowany DEC-565 opisuje [kontrakt 30](30-home-backup-and-restore.md). [05B](81b-arch-simplify-05b-validation-simplification.md) określa aktywne bramy, scenariusze i pojemność.

Baza `d24057c178ef18773df720963e0d74482896e2ee` na PR #1. Decyzje DEC-559–564 B skonsolidowano z zakresu podanego przez właściciela w zleceniu ARCH-SIMPLIFY-03. Tekst ostatecznej DEC-560 pochodzi z tabeli tego zlecenia. Publiczny `main`, gałąź i dyskusja PR przed pracą nie zawierały osobnego zapisu tych sześciu decyzji. Rejestr opisuje zatwierdzony zakres, zachowując tekst wszystkich wcześniejszych decyzji. **R1.4E PAUSED · B06 OPEN · FINAL-05 OPEN · G1 BLOCKED.** [Rejestr](09-project-decisions.md) · [Macierz maszynowa](traceability/arch-simplify-03-results.json).

## Backup operacyjny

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

Automat wiąże się z rzeczywistym zatwierdzonym skutkiem, z wykonaniem po osiągnięciu stabilności. Rebuy i wymiana nie powodują dodatkowego dialogu. Brak timerów, alertów przypominających i wymuszonego eksportu w trakcie gry. Nieudana kopia jest odrębnym wynikiem technicznym. Zatwierdzony skutek finansowy pozostaje zapisany. Przy nieudanej kopii przed migracją albo transferem nie wolno rozpocząć chronionej operacji. Po rozliczeniu wymagany eksport pozostaje do wykonania, bez cofnięcia rozliczenia. Retencja 5+5, readback i rotacja po nowym poprawnym zapisie pozostają. [Kontrakt normatywny](30-home-backup-and-restore.md).

## Import

Wspólne wejście walidatora odczytuje dokładne bajty NONE, rozpoznaje zakres i środowisko, sprawdza checksum, źródłową stabilność i V0–V6. Następnie obowiązują ochrona poprzedniej gałęzi, Web Locks i ponowna walidacja CAS pod rzeczywistym bindingiem, atomowy MAIN ze wszystkimi tabelami, LOCAL i FINAL. Dwa istniejące receipt pozostają. MAIN nadaje nową generację, zachowuje tożsamość docelowej instalacji i wiąże rzeczywiste `authorityEpoch`. FINAL kończy import w RECOVERY_PENDING. Kontrole fizyczne i aktywacja zachowują odrębne warunki. Wyłącznie aktualny dozwolony writer może wykonywać zwykłe finanse. [Sekwencja ROOT/LOCAL](44-p1-staged-receipts-and-validation.md) · [Projekcja](61-final-02-root-history-and-backup-contracts.md).

| Wejście | Niezależne warunki i pochodzenie |
|---|---|
| STANDARD | Wcześniejsza stabilna kopia LOCAL/EXTERNAL, stan celu dopuszcza zwykłe odtworzenie i aktualne zabezpieczenie gałęzi. Bez transferId i bez możliwości zwykłej reaktywacji RETIRED. |
| TRANSFER | Artefakt TRANSFER, źródłowe PREPARING zakotwiczone w poprawnie zamrożonej kopii, zgodna tożsamość i transferId. Źródło przechodzi trwałe RETIRED i FINAL przed udostępnieniem. Wymaga rzeczywistego potwierdzenia wycofania, bez zakładania zdalnej synchronizacji. |
| EMERGENCY | Ostatnia poprawna dostępna kopia EXTERNAL. Jawne potwierdzenia niedostępności źródła i braku drugiego aktywnego celu, bez fikcyjnego RETIRED. Związać kopię, checksum, źródłową i nową generację oraz nowy transferId. Wymagane pełne uzgodnienie zobowiązań przed finansami. DEC-574 określa obowiązującą odmowę aktywacji przy obecnych kontraktach w [31 §5](31-home-device-transfer.md#5-awaryjne-przejęcie). |

Fizyczne działanie przed utratą może być niewidoczne w ostatniej kopii, nawet jeśli suma kontrolna i wszystkie rekordy w pliku są poprawne. Brak dowodu co do indywidualnych uczestników, gotówki, żetonów, zwrotów albo rezerwy utrzymuje blokadę. Nie otwierać nowej księgi w celu ukrycia niepewności. Nie wprowadzać części spornych jako nowych kont ani zerowania sald. Model importu sprawdza źródło, obraz MAIN i rozłączność trybów. Wyścigi, staging przy utracie miejsca, faktyczna ochrona poprzedniej gałęzi, RETIRED na dwóch urządzeniach oraz zgodność po FINAL wymagają testów przekrojowych, w tym fizycznych. [Przenoszenie](31-home-device-transfer.md) · [Macierz testów dalszych](traceability/arch-simplify-03-results.json).

## Recovery, finansowanie i dowody

Zwykły recovery korzysta z istniejącego lokalnego `OperationIntent` i jego niezmiennego planu. Kopia stabilna nadal zawiera terminalne intenty, ich dowody i wymagany audyt. Poprzednia autoryzacja importowanego nieterminalnego intentu jest wycofana. DEC-562 usuwa nową rekonstrukcję finansowania bez wcześniejszego trwałego intentu. `ORIGINAL` ma rzeczywisty intent i rzeczywisty zatwierdzony skutek. `CORRECTED` ma istniejącego poprzednika i pełną legalną ścieżkę korekty. Usunięcie historycznej decyzji z aktywnej ścieżki nie pozwala zastąpić incydentu korektą bez poprzednika.

DEC-551 nadal obejmuje legalne uzgodnienie istniejących zapisów, odwrócenie, potwierdzoną wcześniejszą wypłatę w obowiązującym zakresie i rzeczywisty zwrot obcej gotówki przez odpowiedni zamiar. Batch kasowy może rejestrować dowody dopuszczonej korekty lub zwrotu. Nie może być źródłem nowego BUY_IN, REBUY lub CARRY_IN. W zakresie pominiętej wypłaty obowiązuje brama DEC-573 opisana w [64 §1](64-final-03-approved-cash-and-process-contracts.md#1-dec-551-po-dec-562--dowód-kontroli-kasowej). Zachowano rozróżnienie RECORD_COMMITTED i FINAL_RECONCILED. Po zapisie wymaga się potwierdzonej przyczyny i nowego liczenia z różnicą zero. Usunięta gałąź DEC-557 nie nadaje autorytetu nowym UUID, kwotom, oświadczeniom ani sumom bilansu. Pozostają obowiązujące zasady rzeczywistych, wiarygodnych i jednoznacznych dowodów dla zachowanych procesów.

DEC-554 zachowuje REFUND/KEEP i rozdzielenie źródła zamknięcia od audytu projekcyjnego. DEC-556 zachowuje trwały, atomowy dowód. DEC-558 zachowuje granice nieplanowanych wymian wynikające z wcześniej zapisanych obserwacji, poprawność per grupa i blokadę przy niespójności. Dobranie par przez matematykę nadal nie potwierdza fizycznej wymiany. [Aktualne zasady kasowe](64-final-03-approved-cash-and-process-contracts.md) · [Poprzedni kontrprzykład B06](74-final-05-r14c-durable-evidence.md).

## Usunięcia i zmiany

- Usunięto aktywną kopertę PASSWORD, KDF, AES-GCM, Base64 i powiązane typy `Salt`, `IV`, `Ciphertext`, kod `BACKUP_AUTHENTICATION_FAILED`, kryptograficzne ścieżki preflight i zależność walidatora. Kompresja była wcześniej niedozwolona i nie wraca.
- Usunięto ustawienie `backup.reminders`, harmonogramy i stare wyzwalacze. Backup nadal ma istniejące księgowanie artefaktu, nie jest częścią księgowania transakcji finansowej.
- Usunięto `RECONSTRUCTED`, `FundingProof`, `FundingBinding`, `FundingFactSource`, pola batcha `fundingSessionId`, `fundingEvents`, `fundingProofs`, `fundingBindings`, `fundingFactSources` i powiązane pola wejścia. Usunięto wariant `RECONSTRUCT` szkicu korekty i gałąź BUY_IN_COMMITTED przypisującą nowe finansowanie do batcha kasowego. Dowód korekty istniejącego finansowania ma zakres `FUNDING_CORRECTION` i obowiązkowy poprzednik.
- Usunięto `RECOVERY_AUTHORIZE` i `INTENT_RECOVERY_AUTHORIZED`. Terminalne intenty nadal są przenoszone bez zmiany historii.
- Dodano odrębny ścisły dokument diagnostyczny, bez nowej tabeli, publicznego polecenia i akcji audytu. Import odrzuca ten format przed MAIN.
- Doprecyzowano istniejący EMERGENCY_TAKEOVER i audyt tego wejścia na wspólnym koordynatorze. Zachowano dwa receipt, odrębną aktywację i potwierdzenia wynikające z procedury awaryjnej.
- Zaktualizowano graf, rejestr decyzji, RTM i katalog aktywny. Wersja bazowa DEC-555 pozostaje bez fikcyjnych migracji. Historię wcześniejszych kontraktów i prób można odtworzyć z `d24057c`.

## Porównanie i odbiór

**652 testy PASS, 0 błędów, 0 pominiętych.** Z bazowych 676 prób 32 ma zastosowanie wyłącznie historyczne, a osiem nowych prób sprawdza konsolidację. Macierz decyzji wykazuje 528 KEEP, 27 MODIFY i 9 SUPERSEDE. Macierz katalogów wykazuje 597 KEEP, 17 REWRITE i 19 RETIRE, w tym wcześniejsze wycofania zachowane w historii.

Aktywny graf typów zagnieżdżonych i kopert maleje z 281 do 274, a cały graf nazwanych definicji z 375 do 369. Katalog aktywny obejmuje 589 ID i 25 wariantów. Wszystkie 621 historycznych ID pozostają w rejestrze. Macierz decyzji obejmuje 564 wpisy. Liczność grafu, wierszy zapisu, poleceń, akcji, decyzji, testów i trybów jest w macierzy maszynowej. Liczba tabel pozostaje 19. Polecenia i wiersze zapisu zmieniają się z 56 do 55, akcje z 86 do 85, typy audytu pozostają 24. Obudowy operacyjne zmniejszają się z 2 do 1. STANDARD/TRANSFER nadal są rozłącznymi postaciami RESTORE, a EMERGENCY jest trzecim wejściem wspólnego koordynatora. Siedem rodzajów przejść uprawnień, pięć etapów i dwa receipt pozostają. Wszystkie fizyczne skutki, atomowe granice i obowiązkowe dowody wymagają niezależnej akceptacji. Liczba wierszy nie jest dowodem liczby wszystkich warunkowych ścieżek GAP-002.

B03 nie jest już dodatnią ścieżką nowej rekonstrukcji. B04 wymaga tych samych jednoznacznych przypisań. B05 zachowuje rzeczywiste granice i wymaga nadal dowodów wszystkich legalnych ścieżek. B06 pozostaje OPEN do pozytywnych i negatywnych dowodów na zachowanym zakresie. Statusy GAP-001–014 w macierzy zachowują dotychczasowe wartości.

### ARCH-SIMPLIFY-04

1. Wykonać wszystkie 12 wierszy DEC-560 w tym brak backupu przy przygotowaniu i zwykłym anulowaniu, wyjątek rzeczywistego zwrotu oraz odrębne traktowanie zalecanego i obowiązkowego eksportu. Sprawdzić stan niestabilny w chwili zdarzenia, późniejszą stabilność, utratę odpowiedzi i brak dodatkowej interakcji. Awaria kopii po zatwierdzeniu nie może cofnąć skutku.
2. Wykonać realny readback i bezpieczną retencję 5+5, przerwanie rotacji i limity UTF-8/escaping, pełne obrazy lokalnego recovery, preflight quota oraz awarię przy maksymalnym pojedynczym rekordzie.
3. Wykonać standardowy i awaryjny import oraz pełny transfer na dwóch urządzeniach z przerwaniem przed i po MAIN/LOCAL/FINAL, aktywacją odrębną, ochroną poprzedniej gałęzi, próbą replay i zwykłym restore na RETIRED. Odrzucić diagnostykę, PASSWORD, skrzyżowane tryby, niewspierane wersje, zmieniony dowód i niestabilny obraz.
4. Przetestować dodatnią korektę istniejącego finansowania, zakaz każdej nowej rekonstrukcji bez intentu, lokalny recovery, REFUND/KEEP, B04 i granice DEC-558 w tym częściowe skutki. W przypadku utraty potwierdzić brak zmiany księgi, wypłaty i odblokowania przy niepełnych zobowiązaniach.
5. Odtworzyć RPO/RTO na iPadOS, iOS i Android i powiązać dowody z GAP-001–014 oraz odrębnym odbiorem B06. Test modelu specyfikacji nie zastępuje badań na urządzeniach.

## Odtworzenie

```sh
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
python -m json.tool docs/traceability/arch-simplify-03-results.json >/dev/null
```

Wymagane są Python 3.12 i Node.js 24. Tryb zapisu artefaktów zwraca `2`, dopóki FINAL-05 jest OPEN.


## DEV-04-FINAL — obowiązujące doprecyzowanie 2026-12-04

DEC-575: Wariant B. Przy obecnym kontrakcie dowodowym wyłączyć dodatnią ścieżkę CR08 FOREIGN_CASH_RETURN: brak trwałego jednoznacznego dowodu rzeczywistego właściciela, podstawy i nierozliczenia faktu. Odmowa przed PREPARED i instrukcją fizyczną; zachować MISMATCH, blokadę, historię, księgę i salda. Nie tworzyć fikcyjnego gracza, finansowania, faktu ani receipt sukcesu. Ponowienie, restart i restore nie obchodzą bramy. Zachować rozpoznanie przyczyny, ponowne liczenie i inne niezależnie legalne uzgodnienia; FINAL_RECONCILED tylko po udowodnionej przyczynie i aktualnym pełnym liczeniu z różnicą zero. Nie dodawać dowodu ani struktury. Doprecyzowuje DEC-551/556/562/573.

DEC-576: Wariant C. Zachować legalne korekty istniejącego finansowania: REPLACE wartości lub źródła, REMOVE udowodnionego błędnego wpisu, ewidencyjna zmiana CASH netto bez nowego fizycznego przepływu. Wymaga rzeczywistego poprzednika, dowodów FUNDING_CORRECTION, ostatniej zakończonej gry bez późniejszych zależności, zgodności właściciela, kwot, źródła, puli i każdego koloru, nieujemnych sald oraz aktualnych kontroli wg 19/62/64. KEEP zachowuje tożsamość; REPLACE nowe fundingId i lineage; REMOVE zachowuje historię. Odwrócenie i poprawne zapisy oraz ponowne rozliczenie atomowo, CAS, audyt, receipt; fizyczny skutek wyłącznie po trwałym intencie. Nie zmieniać uczestników ani nominałów, nie dopuszczać split/merge, nowego finansowania bez poprzednika, fikcyjnych faktów ani podwójnego odwrócenia. Domknąć brakujące mechanizmy reprezentatywnymi dodatnimi i negatywnymi testami rzeczywistego kodu, bez macierzy kombinatorycznej i nowych modeli. Zachowuje DEC-540/542/543/562/573.

Powyższe bramy mają pierwszeństwo przed wcześniejszymi opisami dodatnich ścieżek w tym dokumencie. Zachować historyczne kształty kontraktów; ich poprawność strukturalna nie upoważnia do wykonania. Nie zmieniać historycznych wyników testów.
