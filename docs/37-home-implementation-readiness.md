# 37 — Gotowość Home Edition

Obowiązują DEC-566–574. **G1 READY — implementacja autoryzowana.** [Katalog 30 scenariuszy i zakres konsolidacji](81b-arch-simplify-05b-validation-simplification.md) · [Ocena 05C i plan implementacji](81c-arch-simplify-05c-consolidation.md)

[G1-FINAL-CLOSE](83-g1-final-close.md) zamyka warunki projektowe CR04 i EMERGENCY zgodnie z DEC-573/574. Rekomendacja to **READY**. Właściciel zaakceptował rekomendację i udzielił odrębnej zgody na implementację 2026-12-04. Zob. [84](84-implementation-start.md). [G1-REVIEW](82-g1-review.md) dokumentuje stan sprzed tych decyzji.

## G1 — IMPLEMENTATION READY

Wymaga rozstrzygniętych krytycznych reguł biznesowych, spójnych kontraktów i poprawnej matematyki finansowej. Określić atomowość, idempotencję, CAS i authority, źródła trwałych dowodów, warunki recovery i preflight, niedopuszczalne ścieżki oraz bezpieczne zakończenie przyjętego zobowiązania. Przygotować plan implementacji i 30 scenariuszy z niezależnymi oczekiwaniami krytycznymi. Przed kodem wymagana jest osobna zgoda właściciela, nawet po spełnieniu G1. Za rozstrzygnięcie nie wystarcza sam plan późniejszego testu.

## G2 — PRODUCTION READY

Wykonać 30 nadrzędnych scenariuszy z wariantami, asercjami i dodatkowymi testami odpowiednimi do ryzyka. Zachować niezależne oracle i audyt, regresje v4, minimum 95% linii krytycznych domen, wszystkie krytyczne gałęzie i zero Critical/High. Dowody rzeczywistej aplikacji obejmują IndexedDB, Dexie, Web Locks, Service Worker i magazyn plików. Priorytet ma docelowe urządzenie użytkownika. Pozostałe platformy można objąć deklaracją wsparcia po osobnych próbach. Przed publikacją potrzebna jest osobna zgoda właściciela.

## GAP i realizacja

Statusy 14 GAP pozostają w rejestrze. [Macierz G1-FINAL-CLOSE](traceability/g1-final-results.json) rozdziela ustalone warunki projektu od dowodów wykonywanych podczas implementacji i przed G2. Katalog wcześniejszych modeli, wyniki i etykiety pozostają w historii. [Rejestr GAP](traceability/gaps.json) · [Macierz 05C](traceability/arch-simplify-05c-results.json)

## Historyczne przeglądy gotowości

Poniższe wpisy dokumentują wcześniejsze pakiety i bramy. Aktualny podział G1/G2 opisano wyżej.

Kontrola P1 z 2026-12-02: DEC-525–530 zatwierdzone; GAP-001/002/011 pozostają OPEN z przyczyn kompletności kontraktów opisanych w [42](42-p1-write-safety.md), nie z powodu braku zgody na te decyzje.

Drugi przebieg P1: macierz receipt wszystkich poleceń w 41, metoda preflight i stany ROOT/local w 39, pozostałe blokery w 42 §7. Trzy GAP nadal OPEN.

DEC-533 zatwierdzone: klasyfikacja skutków fizycznych recovery, zob. 42 §8. Nie oznacza domknięcia schematów ani GAP-001/002/011; DEC-531 i DEC-532 zatwierdzono odrębnie.

DEC-531 zatwierdzone: wyjątek CAS-only dla trzech poleceń, zob. 41 i 42 §9. GAP-001/002/011 nadal OPEN do domknięcia kontraktów.

DEC-532 zatwierdzone: wariant B, obserwacje nieplanowanych ruchów; zob. 42 §10. DEC-525–533 zatwierdzone, lecz GAP-001/002/011 pozostają OPEN do technicznego domknięcia. DEC-111 pozostaje zatwierdzona; doprecyzowanie zatwierdzono jako DEC-534, 42 §11.

DEC-534 zatwierdzone: zgodność wartości puli i każdego koloru względem uzgodnionej ewidencji. Bez zmiany kryteriów bezpieczeństwa i bez zamknięcia GAP.

Końcowa kontrola techniczna P1 (2026-12-02): uzupełniono kontrakty i przeprowadzono statyczne sprawdzenie katalogów, ale warunki zamknięcia GAP-001/002/011 nie są spełnione; szczegółowe blokery w [42 §12.4](42-p1-write-safety.md). Nie wykonano testów. G1 BLOCKED.

DEC-535 zatwierdzone (wariant A): usunięto niejednoznaczność klasyfikacji znanego nadmiaru i odmiennego ruchu. Pozostałe warunki techniczne GAP-001/002/011 nadal otwarte, G1 BLOCKED. Zob. 42 §13.

Przebieg po DEC-535: doprecyzowano kopertę audytu, zakres obserwacji, kierunki i preflight; pozostają blokery domenowe kierunków, referencji faktów, bootstrap i atomowego potwierdzenia przejść. Zob. 42 §14. GAP-001/002/011 OPEN.

Przebieg czterech obszarów P1: [43](43-p1-transition-recovery-closure.md), macierz zależności wszystkich 19 tabel i projekty transition/evidence/bootstrap/preflight. GAP-001/002/011 OPEN; brak dowodu pełnej kompletności. G1 BLOCKED.

DEC-536 zatwierdzone: dwa niezmienne potwierdzenia etapowe, zob. 43 §6. Usunięto bloker wyboru wariantu; mapowanie rzeczywistych akcji, indeksów i bootstrapu do końcowej weryfikacji. GAP-001/002/011 OPEN; G1 BLOCKED.

Przebieg DEC-536: [44](44-p1-staged-receipts-and-validation.md). Rozwiązano projekt indeksów i rozdzielenie faktów etapowych; pozostaje ścieżka importu transferu, publiczny wynik nieterminalny, bootstrap i kompletność schematów. G1 BLOCKED.

Przebieg P1: [45](45-p1-contract-completion-review.md). Uzupełniono typy, wzorce księgowe, projekt importu i bootstrap; pełne warunki G1 nadal niespełnione. GAP-001/002/011 OPEN.

A/B/C zatwierdzone jako DEC-537–539; [46](46-p1-approved-restore-and-cash-contracts.md). Usunięto trzy blokery akceptacji; techniczne warunki nadal OPEN. G1 BLOCKED.

P1-FIN: [47](47-p1-fin-evidence-and-corrections.md), ścisła unia dowodów i kontrola wzorców. Pozostaje pochodzenie finansowania po korekcie i przypisania grupowe. G1 BLOCKED.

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

DEC-546–550 APPROVED. Aktualne kontrakty [58](58-p1-final-approved-contracts.md) i konsolidacja techniczna [59](59-p1-final-write-contracts.md). Zastępują sprzeczne projekty; pozostające warunki FINAL-02/03/04 jawnie OPEN. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.

FINAL-03-CLOSE: [62](62-final-03-atomic-write-and-recovery-contracts.md) oraz [63](63-final-03-technical-process-contracts.md) — aktualna macierz i procesy techniczne, jawne blokery semantyki dowodów i nieudanych procesów. GAP-001/002/011 OPEN, G1 BLOCKED; bez implementacji.

DEC-551–552 APPROVED; [64](64-final-03-approved-cash-and-process-contracts.md) oraz [65](65-final-04-capacity-proof.md) — aktualny kontrakt, dokładny rachunek pojemności i warunkowy dowód zachowania rezerwy. Wąski pozostały konflikt aktywnego pominiętego finansowania bez intentu/rewizji (§7 w 65), nie rozszerzać decyzji samodzielnie. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.


**DEC-553 APPROVED (2026-12-02):** [66](66-final-04-approved-funding-reconstruction.md) ma pierwszeństwo w zakresie rekonstrukcji aktywnego finansowania bez intentu. Konflikt decyzji rozstrzygnięty; ścisłe wejście i pełna walidacja nadal OPEN. GAP-001/002/011 OPEN, G1 BLOCKED.
