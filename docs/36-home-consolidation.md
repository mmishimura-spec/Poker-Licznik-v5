# 36 — Home Edition: nadrzędny indeks konsolidacji (28G)

**Aktualny stan: G1 READY, implementacja autoryzowana 2026-12-04.** [Plan](84-implementation-start.md).

**Stan G1-FINAL-CLOSE:** DEC-001–574, 19 tabel, 55 poleceń, 85 akcji w 24 typach i 30 nadrzędnych scenariuszy. 589 ID i 25 wariantów to dotychczasowy katalog źródłowy. Aktywne są [backup 2+1+1](30-home-backup-and-restore.md), [G1/G2](37-home-implementation-readiness.md) i [rekomendacja G1](83-g1-final-close.md). R1.4E PAUSED.
Historyczny stan: DEC-001–552 (552 wpisów w rejestrze, w tym historyczne statusy); 596 aktywnych ID, 28 obowiązkowych wariantów, 9 wycofanych, 621 historycznych. G1 BLOCKED. Bez implementacji.

## Hierarchia normatywna
Zatwierdzone decyzje i zakresy supersession w traceability/decisions.json są nadrzędne. Dokumenty 30–35 obowiązują względem sprzecznych fragmentów starszych specyfikacji. Nie interpretować nowszej daty dokumentu jako samodzielnej zgody na zmianę reguł. Przy nierozstrzygniętej sprzeczności zarejestrować GAP, nie implementować. 16/22/28/29 zachowane jako historyczne źródła w zakresie zastąpionym; 16/22 nadal źródło niezmienionych reguł recovery/migracji. 21/25/27 stosować po nałożeniu zmian 30–34. 18 obowiązuje jako proces RTM. 26 zachowuje fixtures, z wyjątkiem wycofanych mechanizmów.

## Aktualne reguły i źródła
- 01/02/13/14/15/19: reguły finansowe i stany, DEC111 bez wyjątków, doprecyzowana przez DEC-534; jedna nierozliczona operacja, zero tolerancji, podwójny zapis i całkowite grosze.
- 17/20/24: dynamiczne 1–12 kolorów, solver P0–P7, niezależna walidacja.
- 23: 28 KPI, 12 wykresów, dokładne porównania, aktualna rewizja, archiwalni domyślnie wyłączeni.
- 30: HomeSnapshotV1, SHA256 dokładnego payloadu, jeden profil operacyjny NONE z DEC-559 i zdarzeniowa polityka DEC-560, 3 lokalne rotowane + 1 lokalna końcowa + 2 zewnętrzne, recoveryRevision, atomowy restore. DEC-565 utrzymuje obowiązek po rozliczeniu poza rozgrywką i bez blokady następnego startu. [Dowody 04B](79-arch-simplify-04b.md).
- 31: jeden plik, pięć stanów, RETIRED przed udostępnieniem, bez podpisów, brak globalnej gwarancji offline.
- 32: 24 typy audytu, ścisłe warianty, brak łańcucha hashy, zachować historię.
- 33: 19 tabel, osobna gameParticipants (DEC-518).
- 34: Zod, V0–V6, jedna ścieżka zapisu, CAS/generation/epoch/fencing, fail closed, preflight pojemności, zachowane hashe domenowe.
- 35: zatwierdzony aktywny katalog, wszystkie warianty, 95% krytycznych domen, zero Critical/High przed PROD.

## RTM
decision-home-index.json przypisuje 552 decyzji do roboczego obszaru odpowiedzialności i kandydatów rodzin testów; nie jest potwierdzonym mapowaniem semantycznym. requirements.json: 22 wymagania/grupy, SPECIFIED, mappingVerified=false. Nie tworzyć fikcyjnych kryteriów ani dowodów. Testy aktywne w 35-home-active-tests.json, historyczne w traceability/test-catalog.json.

## Blokery G1
Obowiązuje [37](37-home-implementation-readiness.md) i [aktualna rekomendacja G1-FINAL-CLOSE](83-g1-final-close.md). Historyczne pakiety: P1: GAP001/002/011, P2: GAP007/008, P3: GAP009, P4: GAP010. Pozostałe GAP wg klasyfikacji A/B/C, krytyczne oczekiwania przed odpowiednim kodem. G1 READY; osobna zgoda na implementację udzielona 2026-12-04. Poniższe pakiety są historyczne.

## Pakiet P1 (projekty do domknięcia)
[38](38-p1-audit-variants.md), [39](39-p1-revisions-locks-capacity.md), [40](40-p1-settings-errors-commands.md). Szczegóły projektowe nie zastępują zatwierdzonych decyzji; GAP001/002/011 OPEN.

[41](41-p1-command-revision-matrix.md): katalog poleceń i macierz P1-B (projekt). DEC-519–524 obowiązują.

[42](42-p1-write-safety.md): propozycje domknięcia idempotencji, przejść uprawnień i pojemności. DEC-525–530 zatwierdzone; obowiązują rozstrzygnięcia w 42, z zastrzeżeniem otwartych szczegółów wskazanych w kontroli końcowej. G1 BLOCKED.

Drugi przebieg konsolidacyjny P1: [39](39-p1-revisions-locks-capacity.md), [41](41-p1-command-revision-matrix.md), [42 §7](42-p1-write-safety.md). Brak zgody na rozszerzenie wyjątków idempotencji; G1 BLOCKED.

Przebieg techniczny DEC-525–534: aktualna kontrola P1 w [42 §12](42-p1-write-safety.md), uzupełnienia 38–41. Trzy GAP pozostają OPEN; nie utożsamiać zatwierdzenia decyzji z kompletnym kontraktem. G1 BLOCKED.

DEC-535 zatwierdzone: wariant A doprecyzowuje PARTIAL w DEC-533; obowiązuje 42 §13. GAP-001/002/011 nadal OPEN.

Przebieg po DEC-535: [42 §14](42-p1-write-safety.md), doprecyzowanie 38–41. Trzy GAP nadal OPEN; G1 BLOCKED.

Aktualny przegląd czterech obszarów P1: [43](43-p1-transition-recovery-closure.md). Wszystkie trzy GAP nadal OPEN; G1 BLOCKED.

DEC-536 zatwierdzone: wariant D; aktualny kontrakt etapowy w [43 §6](43-p1-transition-recovery-closure.md). GAP-001/002/011 OPEN.

Kontrola techniczna DEC-536: [44](44-p1-staged-receipts-and-validation.md); 14 przypisań etapowych, indeksy, otwarte kontrakty. GAP-001/002/011 OPEN.

Aktualny przebieg P1: [45](45-p1-contract-completion-review.md), konkretne doprecyzowania i pozostałe warunki. GAP-001/002/011 OPEN.

DEC-537–539 zatwierdzone, [46](46-p1-approved-restore-and-cash-contracts.md); aktualny stan P1, trzy GAP OPEN.

P1-FIN: [47](47-p1-fin-evidence-and-corrections.md); dowody i wzorce uszczegółowione, finansowanie po korekcie nadal OPEN. GAP-001/002/011 OPEN.

P1-FIN po DEC-540: [48](48-p1-fin-final-contracts.md) — tożsamość finansowania, dowody przypisania grupowego i atomowa korekta; pozostałe warunki jawnie OPEN. Bez zmiany reguł finansowych.

P1-FIN: [49](49-p1-fin-funding-surplus-contract.md) — cashReturnedCents, skuteczna nadwyżka E, równanie D+R=A+E+F, zachowanie brutto i zakaz ponownego zwrotu. Zależności P1-DATA/P1-FINAL nadal OPEN; G1 BLOCKED.

P1-INIT: [50](50-p1-init-bootstrap-contract.md) — bootstrap authority, pierwszy commit, bezpieczne wznowienie i proponowana rezygnacja pre-main oparta na local CAS. Granica wyjątku idempotencji wymaga akceptacji, pozostałe zależności P1-DATA/P1-FINAL otwarte. G1 BLOCKED.

DEC-541 zatwierdzone: rezygnacja bootstrap pre-main przez local CAS, [50 §6](50-p1-init-bootstrap-contract.md). Kontrakty P1-INIT opracowane; zależności w P1-DATA/P1-FINAL. P1-SOLVER rozpoczęty: [51](51-p1-solver-contracts.md). G1 BLOCKED.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.

P1-FINAL (2026-12-02): [56](56-p1-final-audit.md) i [macierz przeglądu](traceability/p1-final-review.json). 19/56/86 zinwentaryzowane; FINAL-01–04 pozostają rzeczywistymi blokerami kontraktów. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

Uzupełniająca kontrola P1-FINAL: [57](57-p1-final-reconciliation.md) — aktualne delty, dodatkowe warunki FINAL-05–07 oraz wzmocniony rachunek dolnej granicy pojemności. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

DEC-546–550 APPROVED. Rozstrzygnięcia właściciela zapisane w rejestrze; konsolidacja techniczna i dowód pojemności nadal wymagane. GAP-001/002/011 OPEN, G1 BLOCKED.

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

FINAL-03-CLOSE: [62](62-final-03-atomic-write-and-recovery-contracts.md) oraz [63](63-final-03-technical-process-contracts.md) — aktualna macierz i procesy techniczne, jawne blokery semantyki dowodów i nieudanych procesów. GAP-001/002/011 OPEN, G1 BLOCKED; bez implementacji.

DEC-551–552 APPROVED. Dowody pominiętych operacji kasowych i terminalne niepowodzenia procesów; konsolidacja techniczna i FINAL-04-PROOF wymagane. GAP-001/002/011 OPEN, G1 BLOCKED.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.

DEC-556–558 B zatwierdzono w `f450589e`. [R1.4D](75-final-05-r14d-durable-contracts.md) określa trwałe granice wymian i wykazuje brak zatwierdzonej reguły wiarygodności fizycznych źródeł B03. B06, GAP-001/002/003/011 i FINAL-05 pozostają OPEN. G1 BLOCKED.


## Aktywna delta DEC-578–582

DEC-578–582 mają pierwszeństwo przed opisami P1-FIN dopuszczającymi dodatnią historyczną korektę. Zachować techniczne recovery i pozostałe obowiązujące normy Home. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
