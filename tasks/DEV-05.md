# DEV-05 — plan i kryteria odbioru

**DEV-05E obowiązuje w PR #6 zgodnie z DEC-590.** Dedykowany protokół TRANSFER jest historyczny. Bieżące oczekiwania obejmują STANDARD na obecnej i nowej instalacji, blokadę EMERGENCY, ochronę gałęzi, backup 2+1+1 i jednoznaczne instrukcje dla operatora. G1 READY. G2 NOT EVALUATED.

## Kolejność i wspólne mechanizmy

A dostarcza jedną ścieżkę plikową i dowód readback. B używa jej do AUTO, rotacji i potwierdzania obowiązków. C używa tego samego czytnika i walidacji wejścia oraz wdraża koordynator importu. EMERGENCY stosuje koordynator z C z odrębną bramą. E składa dowody z etapów A–D oraz wykonuje wspólną regresję i potrzebne próby end-to-end. Wyniki etapów mogą pokrywać kilka scenariuszy. Weryfikować rzeczywiste dane syntetyczne przez API aplikacji, IndexedDB/Dexie, Web Locks i rzeczywisty zapis oraz odczyt plików. Zachować istniejące dowody 04A–04C.1 jako materiał do doboru wariantów. [30](../docs/30-home-backup-and-restore.md) · [79](../docs/79-arch-simplify-04b.md) · [80a](../docs/80a-arch-simplify-04c1.md)

## Grupy dowodów B01–B10

[DEC-584 B](../docs/09-project-decisions.md#dec-584-b--optymalizacja-metodologii-testowania) przypisuje wspólnym mechanizmom jeden zestaw referencyjny. W raporcie etapu powiąż wymaganie, grupę, wariant i asercję z identyfikatorem testu, wynikiem i SHA. Wskazuj, czy dowód został wykonany, współdzielony czy pozostaje otwarty. Przed konsolidacją zapisz mapę stary test/asercja → test/asercja zastępcza i wskaż zachowane odmowy, granice i skutki. Samo odwołanie do grupy nie potwierdza wykonania ani kompletności.

| Grupa | Etap referencyjny | Wspólny dowód i odrębne przypadki |
|---|---|---|
| B01 Format | A | Wspólny czytnik NONE, niezależne SHA-256, klasy poprawnego i uszkodzonego wejścia, limity, wersje, środowisko i typ. C i D współdzielą próby parsera oraz sprawdzają własne reguły dopuszczenia. |
| B02 Autoryzacja | A, rozszerzenie w C | Wspólne asercje lease, CAS B/R/T, generacji, authorityEpoch, Web Locks, fencing, ROOT/LOCAL i braku mutacji po odmowie. Parametryzować przy wspólnym mechanizmie. D sprawdza dodatkowe wymagania źródła i celu. |
| B03 Zapis i readback | A | Jeden zestaw prób zapisu pliku, integralności, historii, receipt i rozróżnienia EXPORTED/VERIFIED. Późniejsze etapy sprawdzają odmienne momenty i warunki potwierdzenia. |
| B04 AUTO | B | Trwałość obowiązku, stabilność, niepowtarzalność, awarie, retry, restart i R06B w części zapisu. Różne triggery sprawdzać przez ich skutki i odmiany zobowiązania. |
| B05 Rotacja | B | 2+1+1, ochrona poprzednich kopii i niezależnego punktu końcowego, odmowa przy braku miejsca oraz podmiana dopiero po udanym odczycie. |
| B06 Wspólny import | C | Staging V0–V6, ochrona gałęzi, przejścia ROOT/LOCAL, receipt, abort i recovery. D korzysta z tych samych asercji i sprawdza różnice ścieżek. |
| B07 STANDARD | C | Bramy STANDARD, starszy punkt i zobowiązania, kontrole fizyczne oraz rzeczywisty restore dowodów P08 i R06B. |
| B08 RESTORE na nowej instalacji | E | Osobne ROOT/LOCAL oraz nowa generacja i wspólne asercje B06/B07. |
| B09 EMERGENCY | D | Zweryfikowany EXTERNAL, odrębne potwierdzenia, RECOVERY_PENDING i odmowa aktywacji zgodnie z DEC-574. |
| B10 Integracja | E | Przebiegi między etapami, S26–S28 i CAP-01–06 oraz wspólna regresja. Rozdzielić dowody przeglądarkowe, docelowego urządzenia i odbioru G2. |

Grupy nie zastępują kryteriów etapów. Wspólne narzędzia awarii, restartu i pojemności stosuj z parametrami właściwymi dla każdej granicy zapisu. W DEV-06–07 oraz G2 stosuj tę samą zasadę współdzielenia z zachowaniem niezależnych oracle i wymagań rzeczywistej technologii. Zachowaj wszystkie 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Próby na ścieżkach krytycznych i minimum 95% linii krytycznych domen pozostają wymagane dla G2.

### DEV-05A — zapis, integralność, readback i historia

- Jeden zapis i czytnik HomeBackupV1 w ścisłym JSON NONE UTF-8. Obliczyć SHA-256 z dokładnych bajtów payloadu i sprawdzić przed parsowaniem payloadu. Współdzielić parser, limity, sprawdzanie typu i wersji oraz walidację pełnego obrazu. Przechwycić spójny stabilny obraz wszystkich aktywnych tabel (18 po DEC-590) wraz z wymaganymi terminalnymi intentami, dowodami i projekcją ROOT. Pominąć wykonawcze lease, fence i LOCAL. Zachować TEST/PROD i rozdzielenie diagnostyki od importu.
- Przeprowadzić A1–A4 według kontraktu. Po prawdziwym ponownym odczycie powiązać ID, sumę kontrolną, typ, gałąź i rewizje. `EXPORTED` nie spełnia `VERIFIED`. Utrwalić zgodne `backupHistory` i audyt na istniejących ścieżkach `BACKUP_RECORD`. Status błędu opisuje rzeczywisty krok bez fabrykowania sumy ani unieważniania wcześniejszego dowodu.
- **Odbiór A (dowody dla S17–S20):** stabilny obraz zapisany i odczytany ze zgodną sumą, zawartością i historią. Zmiana bajtów payloadu, ucięcie, duplikaty kluczy, błędna wersja, typ, środowisko, przekroczenie limitów oraz plik diagnostyczny odrzucone. Sam wynik eksportu bez readback nie potwierdza kopii. Dopuszczalny stabilny obraz aktywnej gry. [30](../docs/30-home-backup-and-restore.md#1-format-i-bezpieczeństwo) · [61](../docs/61-final-02-root-history-and-backup-contracts.md) · [63 §1](../docs/63-final-03-technical-process-contracts.md#1-backup--tożsamość-i-rzeczywiste-etapy)

### DEV-05B — AUTO, R06B, idempotencja, awarie i rotacja

- Wyprowadzić AUTO oraz obowiązki eksportu z zatwierdzonych skutków według DEC-560/565/572 i DEC-578–583. Korzystać z `pendingRedemptionBackups`, źródłowego zdarzenia i jego receipt. Na atomowej granicy potwierdzenia ponownie sprawdzić stabilność, rewizje, generację, ROOT/LOCAL, lease, fencing, CAS i Web Locks. Wykorzystać ten sam zamrożony obraz przy zbiegu skutków z jednego commita, z zachowaniem niezależnych miejsc retencji. Lokalny brak stabilności odracza wykonanie. Brak timerów, dodatkowych potwierdzeń i nowych bram rozpoczęcia gry. METADATA_ONLY nie kwalifikuje się jako korekta finansowa.
- Dwie operacyjne, jedna chroniona końcowa i jedna zewnętrzna zgodnie z DEC-586. Po nieudanej podmianie zachować dotychczasowe poprawne punkty. Kopię końcową zastępuje wyłącznie poprawna kopia następnego rozliczenia. Rozliczenie zachowuje obowiązek eksportu po restarcie i podczas kolejnej gry. Przed migracją odrębna brama dwóch aktualnych zweryfikowanych kopii z dostępnymi bajtami.
- **Odbiór B (S15–S18 oraz zapisowa część R06B):** wykonać kryteria R06B 1–3 poniżej. Udowodnić odroczenie przy niestabilności, nadrobienie po restarcie, brak duplikacji przez retry receipt lub drugi wykonawca oraz trwałość obowiązku zewnętrznego po rozliczeniu. Przy nieznanej przestrzeni lub nieaktualnym preflight odmówić niebezpiecznego zapisu. [30 §2–4](../docs/30-home-backup-and-restore.md#2-stabilność-i-aktualność) · [DEC-583](../docs/91-dec-583-redemption-backup-responsibility.md)

**Obserwacje DEV-05A.** OBS-05A-01 — wykazać zachowanie podłogi recovery 16 MiB poza równoczesnymi kosztami pliku, zapisu tymczasowego i księgowania technicznego. OBS-05A-02 — sprawdzić zmianę rewizji pomiędzy WRITE i historią, odmowę przy starym CAS i ponowną kwalifikację po odczycie. OBS-05A-03 — sprzątać rozpoznane osierocone artefakty po sprawdzeniu pokrycia nowszą, zachowywaną kopią. Nieznanych plików nie usuwać. [DEC-585–587](../docs/30-home-backup-and-restore.md#4-retencja-i-pojemność)

### DEV-05C — STANDARD Restore

- Wspólny koordynator korzysta z czytnika A, odrębnych bram trybu, stagingu V0–V6 oraz istniejącego kodu przejść i zapisów ROOT/LOCAL. Chronić obecną poprawną gałąź i sprawdzić dostępność ochrony oraz pojemność pod CAS przed MAIN. MAIN instaluje 18 tabel atomowo i nadaje nową generację. LOCAL i FINAL domykają przejście. Operacje finansowe wymagają zgodnego authority i wymaganych kontroli fizycznych. Trwałe receipt etapów obsługują restart i retry bez powtórzenia podmiany, resetu ani reaktywacji starej generacji.
- **Odbiór C (S19–S21, rzeczywisty P08 i dowód restore R06B):** poprawny STANDARD, odrzucenie uszkodzonej lub nieterminalnej kopii bez mutacji, kontrola zobowiązań dla starszego punktu i dowód zgodności po restore. Wykonać kryterium R06B 4. Dla potwierdzenia planu i kroku recovery sprawdzić trwałą obserwację, jej związanie z intencją, terminalny receipt i pochodzenie po odtworzeniu. Nie przenosić lokalnych uprawnień ani ponawiać skutku fizycznego. [30 §5](../docs/30-home-backup-and-restore.md#5-wspólny-koordynator-importu) · [44](../docs/44-p1-staged-receipts-and-validation.md) · [46](../docs/46-p1-approved-restore-and-cash-contracts.md) · [DEC-579](../docs/87-dec-579-plan-confirmation.md)

### DEV-05D — zachowany zakres EMERGENCY

Dedykowany TRANSFER i jego dowody są archiwalne. EMERGENCY zachowuje zweryfikowany EXTERNAL, jawne potwierdzenia, wspólny import do RECOVERY_PENDING oraz odmowę finansowej aktywacji zgodnie z DEC-574.

### DEV-05E — integracja, recovery i odbiór

- B-CLOSE-01 i B-CLOSE-02 przeniesione do DEV-05E. B-CLOSE-03 ma ukierunkowaną próbę przed restore. Naprawa przed zależną funkcjonalnością jest wymagana po potwierdzeniu P0/P1. Przy klasyfikacji porównać wprost wynik z wcześniej wykonanymi dowodami, zachować zakres OPEN dla niewykonanych dowodów.

- Połączyć dowody z A–D w jedną macierz scenariusz → kontrakt → test → wynik i SHA. Wspólne próby końcowe: zatwierdzenie → AUTO → restart → plik → restore, restore nowej instalacji z odrębnymi ROOT/LOCAL oraz odmowa EMERGENCY. Współdzielić przypadki błędów pliku i koordynatora. W kolejnym trybie dodać tylko różnice w autoryzacji, stanie i skutku. Udokumentować rzeczywistą konfigurację uruchomienia i odrębnie dowody z urządzenia docelowego.
- Sprawdzić pojemność zgodnie z CAP-01–06 oraz S26–S28: reprezentatywna baza 480 gier, brak miejsca przy finansach i przy plikach i imporcie RESTORE. Użyć właściwego preflight dla stagingu i współistniejących danych, zachować rezerwę recovery i wykonać próbę zmiany rewizji opartej na CAS. Liczba 480 to rozmiar scenariusza, bez ograniczenia gier lub rebuy. Gdy próba na rzeczywistym urządzeniu pozostaje do G2, odnotować to wprost.
- **Odbiór E:** pełny istniejący zestaw aplikacji i Chromium/IndexedDB, typecheck, lint, build TEST/PROD, kontrola katalogu i CI, z wynikami i bez nierozwiązanych Critical/High w zakresie odbioru. Regresja formalna według polityki CI. R06B i rzeczywisty P08 mogą uzyskać PASS dopiero po komplecie przypisanych dowodów. Zachować osobny status wymagań niezależnego audytu, pokrycia minimum 95% linii krytycznych domen i wszystkich krytycznych gałęzi, oraz walidacji docelowego urządzenia. Zachować 18 tabel, 53 polecenia, 83 akcje, 590 decyzji, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Bramy i GAP zmieniać wyłącznie z odpowiednim dowodem i zgodą właściciela. [Katalog scenariuszy](../docs/35-home-active-tests.json) · [Bramy](../docs/37-home-implementation-readiness.md)

## R06B — kryteria odbioru

1. Dla zatwierdzonego zwrotu i zerowego wyjścia wykazać pokrycie dostępną kopią operacyjną NONE z SHA-256. DEC-587 dopuszcza jedną nowszą kopię pokrywającą kilka źródeł i receipt. Po odczycie zweryfikować pełny obraz, typ, gałąź, tożsamość zlecenia, zdarzenie źródłowe i rewizje. Podmiana generacji, lease, fencing lub CAS podczas przygotowania albo potwierdzenia wymaga odmowy i ponownej kwalifikacji.
2. Przerwać przed zapisem, w trakcie zapisu, po zapisie przed readback i po readback przed potwierdzeniem. W każdym przypadku zweryfikować zachowanie zatwierdzonego skutku finansowego i brak fizycznego replay. Zlecenie pozostaje oczekujące albo jest uznane tylko przy trwałym, zgodnym dowodzie zakończenia. Próba ponowienia oraz równoległych wykonawców daje jeden ukończony efekt dla danego ID. Po poprawnym readback utrwalić zgodne VERIFIED i BACKUP_VERIFIED atomowo.
3. Na co najmniej trzech zweryfikowanych kopiach operacyjnych wykazać cleanup do dwóch poprawnych plików. Wstrzyknięta awaria nowej kopii przed potwierdzeniem zachowuje wcześniejszy poprawny zestaw. Zdarzenie zwrotu lub zerowego wyjścia pozostawia nienaruszoną odrębną kopię końcową i miejsce zewnętrzne. Kopię końcową zastępuje kolejny zweryfikowany settlement zgodnie z polityką 2+1+1.
4. Odzyskać pełny obraz w rzeczywistym środowisku docelowym i ponownie zweryfikować tożsamość, terminalny intent i receipt obu stylów wyjścia, saldo i kolory, blokadę anulowania oraz historyczną generację dowodów. Przetestować kopię starszą, błędny checksum, dowód nieobejmujący źródła i rozbieżności ROOT/LOCAL. Żaden przypadek nie powtarza zapisu finansowego ani ruchu fizycznego.
