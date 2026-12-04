# ARCH-SIMPLIFY-04C.2 — STANDARD Restore

Na początku PR #1 wskazywał `944e3833846c19b9369a0b919803b8a714284f2e`. Zdalny `main` wskazywał `f450589e38cded0d6207e018f398998b6d8537fc` i był przodkiem gałęzi (0 commitów tylko na `main`, 21 tylko na PR). DEC-559–565 pozostają APPROVED. Czyste archiwum punktu odniesienia odtworzyło **718 PASS, 0 FAIL, 0 SKIP**. Zakres 04C.2 jest modelem specyfikacji na dwóch trwałych magazynach SQLite i plikach NONE. [Wyniki maszynowe](traceability/arch-simplify-04c2-results.json) · [Testy](../tests/spec/test_arch_simplify_04c2.py).

## Macierz STANDARD

| Ścieżka | Zapis i odczyt modelowy | Wybrane odmowy |
|---|---|---|
| Pusta instalacja UNASSIGNED | I0–I4, różne ID instalacji źródłowej i docelowej, brak poprzedniej gałęzi i pliku ochronnego | Osierocone rekordy bez ROOT, omijanie etapów, stary LOCAL CAS po jawnym porzuceniu przed MAIN |
| Zastąpienie poprawnej bazy ACTIVE | ROOT PREPARED, LOCAL PREPARED, atomowe MAIN, LOCAL COMMITTED, FINAL i ponowny odczyt. Wznowienie LOCAL w nowym procesie | Zmiana danych lub rewizji po preflight, brak/uszkodzenie ochrony, stara kopia VERIFIED, stary kontekst |
| Aktualna kopia LOCAL | Rzeczywisty plik NONE i zgodny historyczny odczyt; pomiar osobnego przekroju retencji | Zmieniony rozmiar staging, niezgodny znaleziony plik |
| Aktualna kopia EXTERNAL | Ten sam koordynator i ścisłe związanie checksum, trybu i backupId | Niezgodne środowisko, nieznana obudowa i wersja schematu |
| Starsza stabilna kopia | Odtworzono wcześniejsze B/R po udokumentowanym późniejszym zapisie | Ten sam starszy plik VERIFIED odrzucony jako aktualna ochrona |
| Aktywna gra | Własne finansowanie 5 i 10 gr, rezerwy 995 i 990 gr, pula 15 gr. Odrębny pełny przykład dwóch wymian DEC-558 | Zamiana przypisania właścicieli przy tej samej sumie, brak części kolorów, nieterminalny intent |
| Gra zakończona i korekta finansowa | Dwie wersje migawki, odwrócenie i zastępcze księgowanie, trwała historia kontroli. Osobny przypadek anulowania zawiera dwa zachowane FundingClosure | Uszkodzona ochrona lub niestabilna kopia; kontrola zmian 19 tabel przy MAIN i FINAL |

Spójną instalację ACTIVE model sprawdza pod wspólną bramą wyłączności i ze zgodnym CAS B/R/T, generacją, epoch, fencingiem i LOCAL. Próby odmowy obejmują RETIRED, TRANSFER_PENDING, RECOVERY_PENDING oraz niezgodny lub pozornie pusty cel. Pokrycie wszystkich wersji buildów, środowisk wykonawczych oraz V0–V6 pozostaje **PARTIAL**. [Autoryzacja](39-p1-revisions-locks-capacity.md) · [Zasady importu](30-home-backup-and-restore.md) · [DEC-537](46-p1-approved-restore-and-cash-contracts.md).

## Ochrona i ciągłość historii

Ochrona istniejącej gałęzi wymaga rzeczywistego odczytu NONE, zgodnego rekordu VERIFIED, receipt BACKUP_VERIFIED oraz wiązania bazy, wersji, środowiska, instalacji, generacji i B/R. Przy MAIN koordynator sprawdza ponownie plik i pełny stan poprzedniej bazy. Uwzględnia wyłącznie przyrost rewizji własnego ROOT PREPARED oraz udokumentowane techniczne zapisy kopii. Po MAIN odczyt zachowanego pliku potwierdza dostępność pełnego archiwalnego obrazu; w FINAL widoczna pozostaje referencja do backupId. Stary kontekst i receipt nie są uprawnieniem do zapisu. Brak pliku, zmiana rozmiaru staging, uszkodzenie pliku i podmiana danych przed MAIN pozostawiają magazyny bez zmian. [Kontrakt ochrony i projekcji](61-final-02-root-history-and-backup-contracts.md).

Porównano całe obrazy 19 tabel w MAIN i FINAL. Dopuszczone zmiany techniczne obejmują projekcję ROOT z lokalnym installationId i nową generacją, wyczyszczenie stanu writera oraz dwa wpisy RESTORE_COMPLETED z niezmiennym receipt MAIN i wskazaniem z FINAL. Pozostałe tabele porównano per rekord; artefakt zawiera liczności i hashe per tabela. Terminalne OperationIntent, zdarzenia FundingEvent, FundingClosure, księga, ruchy i wersje żetonów, migawki, powiązania oraz dowody DEC-558 przechodzą bez powtórnego zapisu efektu. Powtórny odczyt FINAL zachowuje oba magazyny bajt w bajt. [Projekcja i trwałe ślady](61-final-02-root-history-and-backup-contracts.md) · [Receipt etapowe](44-p1-staged-receipts-and-validation.md).

FINAL restore zachowuje RECOVERY_PENDING. Osobny, jawny STANDARD ACTIVATE korzysta ze wspólnych etapów ROOT/LOCAL. Model porównuje gotówkę z księgą oraz każdy kolor i koszyk z ewidencją w bieżącej generacji. Odmówiono przy jednym groszu, przesunięciu jednego żetonu przy stałej sumie sztuk, braku koloru, brakującej kontroli i nieudokumentowanym późniejszym commicie. Decyzja o aktywacji wiąże oba rzeczywiste ID kontroli, dowód FINAL importu i bieżący kontekst, a stan ACTIVE dopuszcza zwykłe zapisy po FINAL aktywacji. Pełny katalog prawidłowych uzgodnień i skutków wpływających na ich aktualność pozostaje **PARTIAL**. [DEC-548](58-p1-final-approved-contracts.md) · [Aktualność kontroli](62-final-03-atomic-write-and-recovery-contracts.md).

## Kopie po zmianie generacji

Plik źródłowy zachowuje tożsamość źródła. Historyczne VERIFIED zachowuje rekord i receipt. Stary EXTERNAL może wykazać pokrycie konkretnego rozliczenia tylko po odczycie prawidłowego pliku zawierającego to samo zdarzenie. Po jego utracie projekcja ponownie wskazuje obowiązek, a historia zostaje. Przed migracją i transferem potrzeba aktualnych plików LOCAL i EXTERNAL; test porównuje brak obu, brak EXTERNAL i oba odczytane pliki z aktualną generacją. Po udokumentowanej aktywacji zaległy backup rozliczenia nie dodaje blokady do istniejącej bramy rozpoczęcia gry. [DEC-560 i DEC-565](30-home-backup-and-restore.md#3-ostateczna-polityka-dec-560).

## Pojemność i pozostałe dowody

Zachowano **13 rodzin, 59 etykiet i 59/59 bezpiecznych odmów**. Zmierzono pełne przykłady dla istniejących etykiet I0–I4 i pre-main abandon. Liczba etykiet z kompletnym przykładem wzrosła z **17/59 do 23/59**. Nadal **5/5 etykiet transition** ma pełne przykłady. Zmierzono też kompletne ścieżki z kontrolami, w tym ponowny pomiar `controls/counted` i pełne etapy STANDARD ACTIVATE. Pomiary pokazują logiczne bajty rekordów, payloadu, obudowy NONE, ROOT, LOCAL, staging, ochrony i współistniejącej starej/nowej bazy. Rozmiary plików SQLite zapisano osobno. I0, I1 i porzucenie mają wszystkie 19 pustych tabel oraz faktyczny LOCAL; payload i obudowa są tam niewystępujące.

Rozmiary w chwili MAIN_COMMITTED, w bajtach. Obudowa i payload opisują projekcję pomiarową nowego obrazu, a staging zawiera plik wejściowy.

| Przykład | Rekordy | Payload | NONE | Staging | Stary MAIN | Nowy MAIN | Plik ochronny | Rezerwa | Wymagana przestrzeń na etapie |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Pusta instalacja | 8 | 6 645 | 7 456 | 3 916 | 0 | 6 285 | 0 | 7 445 | 19 263 |
| Aktualna kopia LOCAL | 10 | 9 099 | 10 120 | 5 955 | 9 296 | 8 742 | 5 955 | 9 559 | 41 633 |
| Aktualna kopia EXTERNAL | 10 | 9 102 | 10 123 | 5 958 | 9 299 | 8 742 | 5 958 | 9 559 | 41 642 |
| Starsza kopia | 10 | 9 102 | 10 123 | 5 958 | 12 439 | 8 742 | 9 398 | 9 559 | 48 222 |
| Aktywna gra | 36 | 30 193 | 33 202 | 29 037 | 7 406 | 29 836 | 3 889 | 30 653 | 102 947 |
| Zakończona gra z korektą | 61 | 57 699 | 63 254 | 59 089 | 7 406 | 57 339 | 3 889 | 58 159 | 188 008 |

Preflight wybiera maksimum równocześnie zajętej przestrzeni na etapie. Sprawdzono minimum minus 1 B i dokładne minimum przed rozpoczęciem oraz przed MAIN, przestrzeń nieznaną, brak pełnego obrazu, zmianę rewizji i rozmiaru staging. Brak pojemności po MAIN pozostawia blokadę, a wznowienie kończy przejście. Model rezerwy wykorzystuje rzeczywistą długość największego zmierzonego terminalnego obrazu po MAIN wraz z LOCAL. Osobny przekrój 5+1 liczy chroniony LOCAL jako jeden z pięciu, obok czterech pozostałych i kandydata. Granice 256 MiB pliku i payloadu, 2 MiB rekordu, 5 mln tokenów rekordów i głębokości 32 ponownie wykonał wspólny zestaw 04B. To dowód na warstwie parsera; kompletna baza z 5 mln legalnych rekordów pozostaje poza zmierzonym zakresem. [Macierz pojemności](traceability/arch-simplify-04c2-results.json) · [Rachunek](65-final-04-capacity-proof.md).

**A04B-TERMINAL-IMAGES i A04C1-QUOTA pozostają PARTIAL. GAP-011 OPEN.** Brakuje pełnych granic alternatywnych ścieżek, fizycznej quota, Web Locks i trwałości na rzeczywistych urządzeniach. 04C.3 może wykorzystać wspólny koordynator i zmierzone przykłady. Dowody wycofania źródła oraz wszelkie niezaliczone warianty transferu rozpatrzyć w 04C.3. EMERGENCY, pełna analiza awarii oraz odbiór pozostają w zaplanowanych etapach 04C.4–04C.6.

## Odtworzenie

Odtworzenie z czystego archiwum commita PR wymaga Pythona 3.12 i Node.js 24.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -B -m unittest -v test_arch_simplify_04c2
python tools/spec-validation/validate.py --verify-artifacts
```

Oczekiwane **735 PASS, 0 FAIL, 0 SKIP**. Zestaw uwzględnia 718 uprzednich testów wraz z ich asercjami i 17 nowych prób. Walidator porównuje wygenerowane wyniki i schemat z plikami w archiwum bajt w bajt.

**R1.4E PAUSED · B06 OPEN · GAP-011 OPEN · FINAL-05 OPEN · G1 BLOCKED**
