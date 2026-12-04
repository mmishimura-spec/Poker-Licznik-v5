# ARCH-SIMPLIFY-05C — konsolidacja i ocena gotowości G1

**G1 BLOCKED · G2 NOT EVALUATED · FINAL-05 OPEN · R1.4E PAUSED · B06 OPEN.** Wszystkie 14 GAP zachowują status OPEN. Zweryfikowany HEAD PR #1 na wejściu to `5774d4a74d1a0f1e1a696672c130f88822acd925`. Ówczesny `main`, `f450589e38cded0d6207e018f398998b6d8537fc`, był jego przodkiem (0 commitów tylko na `main`, 24 tylko na gałęzi). Obowiązują DEC-566–572. [PR #1](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/1) · [Zadanie](../tasks/ARCH-SIMPLIFY-05C.md) · [Macierz wyników](traceability/arch-simplify-05c-results.json)

## Kontrakty, katalog i precedencja

- [Backup](30-home-backup-and-restore.md) i [cykl artefaktu](63-final-03-technical-process-contracts.md) wiążą 12 zdarzeń DEC-560 z 3+1+2. Rozliczenie po stabilizacji powoduje automatyczną kopię operacyjną i oddzielną końcową, z trwałym obowiązkiem zewnętrznym. Po starcie tylko lokalna operacyjna. Korekta finansowa zachowuje zalecenie eksportu, a migracja i transfer wymagają aktualnych LOCAL i EXTERNAL. DEC-565 zachowuje obowiązek po restarcie i dotychczasowe warunki kolejnej gry.
- Przynależność do klasy retencji jest technicznym atrybutem istniejącego ArtifactRecord. Kandydat końcowy jest powiązany z rzeczywistym `SESSION_SETTLED` z danej generacji. Slot końcowy pozostaje poza zbiorem ofiar rotacji. Czytać kandydatów z trwałych bajtów i zatwierdzać zastąpienie pod wymaganym lockiem i CAS. Obie kopie po rozliczeniu mogą pochodzić z tej samej spójnej migawki. Zamrożony plik transferu i zabezpieczenie dotychczasowej gałęzi przed importem mają własne warunki retencji.
- [CAP](39-p1-revisions-locks-capacity.md) wiąże pomiary z B/R/T i rzeczywistym zbiorem jednocześnie przechowywanych danych. Uwzględnić stary i nowy obraz, staging, kopie i region recovery, w tym 3+1 lokalne pliki oraz faktycznie współistniejących kandydatów. Odmowa przy nieznanym lub niewystarczającym zapasie przed fizycznym zobowiązaniem. Po fizycznym skutku utrzymać trwały intent i blokadę aż do bezpiecznego zamknięcia albo recovery. CAP-06 i pomiary S26–S28 wymagają rzeczywistej technologii. 480 gier jest rozmiarem próby, a limity formatu DEC-559 obowiązują.
- [Katalog aktywny](35-home-active-tests.json) zawiera dokładnie S01–S30 i przypisania 17 regresji v4. Wcześniejsze ID, warianty, dane GOLDEN i wyniki pozostają identyfikowalne. Dowody wspólne zachowują istotne różnice asercji. Rejestr pozostawia odrębne identyfikatory 572 decyzji. Macierz zawiera 45 powiązań jawnych, 389 kandydatów do potwierdzenia, 87 decyzji bez indywidualnego dowodu wykonania oraz 51 wpisów historycznych. Kandydatury wynikają z kontraktów scenariuszy lub grup tematycznych i wymagają przeglądu merytorycznego. [RTM](18-requirements-traceability-matrix.md) · [Rejestr decyzji](09-project-decisions.md)
- [Wspólny import](31-home-device-transfer.md) i [atomowość](62-final-03-atomic-write-and-recovery-contracts.md) zachowują autoryzację per tryb, etapy ROOT/PREPARE, LOCAL/PREPARE, atomowy MAIN, LOCAL/COMMIT i ROOT/FINAL według istniejących receipt. Zweryfikowany pusty cel rozpoczyna od LOCAL/PREPARE w zgodnym bootstrapie. Nowa gałąź pozostaje w RECOVERY_PENDING po FINAL do potwierdzenia kontroli i osobnej aktywacji. CAS B/R/T, generation i AuthorityEpoch odcinają stare żądania, a retry zwraca wcześniej zatwierdzony skutek. Web Locks obowiązują dla granic między magazynami bez fallbacku. Odmowa przez staging lub przed MAIN zachowuje starą bazę. DEC-555 zachowuje ścisłą bazę wersji i pusty katalog adapterów fikcyjnych migracji.
- Zachowano 19 tabel, 55 aktywnych poleceń, 85 wariantów akcji audytu i format NONE. Poprzednie opisy 5+5, rekomendacji po starcie i pełnego dowodu wszystkich 59 etykiet pozostają dowodami historycznymi. Pomiary 04C.2 obejmują 23 przykładowe obrazy i 59 modelowych odmów. [Konsolidacja Home](36-home-consolidation.md) · [Historia STANDARD](80b-arch-simplify-04c2.md)

## Krytyczne przypadki i pozostałe blokery

| Obszar | Dowód i obowiązująca reguła | Pozostały brak |
|---|---|---|
| B03 | DEC-562 wyklucza nowe finansowanie bez intentu. Legalna korekta istniejącego zapisu używa niezmiennej referencji do transakcji/rewizji i dokładnych właścicieli, kwot oraz przypisań. | Bez źródła odróżniającego pominięty rzeczywisty fakt od faktu już ujętego obowiązuje odmowa. Warunki dopuszczenia szerszej dodatniej klasy wymagałyby wskazania uznanego źródła. |
| B04 | Próby `test_b04_each_explicit_funding_can_remain_in_its_own_transaction`, `test_b04_accepts_a_shared_transaction_with_a_unique_residual` i `test_b04_refuses_ambiguous_mixed_partition_after_exact_cash_split` sprawdzają rozdzielone transakcje, jednoznaczną resztę i odmowę. Cold lifecycle odczytuje przypisania utrwalone w bajtach. | Dowód dotyczy ćwiczonych klas. Mieszana partia z dwoma legalnymi podziałami wymaga odmowy i zachowania dotychczasowych zapisów oraz blokad. |
| B05 | DEC-558 wiąże granice ruchów z obserwacją sprzed rozstrzygnięcia. `test_dec558_retained_boundaries_admit_two_exchanges_through_cold_restore`, `test_dec558_rejects_retroactive_groups_even_if_postings_balance` i próba dwóch granic STANDARD wykazują akceptację, odmowę i zachowanie śladu. | Wymiana bez udowodnionej granicy pozostaje w recovery. Zgodność salda łącznie nie ustanawia dowodu wymiany. |
| B06 i integralność | Pozytywne obrazy STANDARD odtwarzają terminalne intenty, zamknięcia finansowania, historię i granice wymian ze sprawdzonego pliku. Istniejąca próba `test_dec556_transfer_checks_frozen_source_and_installs_only_pending_authority` dowodzi tylko wybranego etapu transferu. Zmienione lub usunięte dowody są wykrywane w istniejących próbach. | Wykazać trwałość wszystkich krytycznych rozstrzygnięć kasowych i dowodów sterujących końcem TRANSFER/EMERGENCY bez wcześniejszego kontekstu. Sprawdzić obowiązkowe bramy odmowy i rzeczywistą niepowtarzalność. |

Źródła B03–B06 obejmują [analizę kontrprzykładów](72-final-05-r14a-blockers.md), [trwałe kontrakty](75-final-05-r14d-durable-contracts.md), kod istniejących prób i ich wykonanie powiązane w [macierzy](traceability/arch-simplify-05c-results.json).

**Korekta kasowa**. Dwa identyczne opisy wypłaty Ani na 50,00 zł, z odrębnymi losowymi ID, mogą oznaczać dwa fakty albo powtórzenie jednego faktu. Legalny dodatni przypadek to korekta konkretnego istniejącego wpisu ze sprawdzalnym przypisaniem i historią odwróceń, lub istniejący udokumentowany intent z właściwą obserwacją. Istniejąca próba `test_cash_control_reconstructs_real_withdrawal_without_physical_cash_out` sprawdza mechanikę zaksięgowania zadeklarowanego faktu, właściciela, kierunek i pełne przypisanie kwoty. Kwota, dopisek i identyfikator nadany po fakcie nie rozstrzygają, czy skutek już zaksięgowano. Przy braku uznanego źródła odmowa chroni przed podwójną wypłatą i zachowuje stan do uzgodnienia. Jeżeli właściciel wymaga obsługi wypłaty bez takiego śladu, musi wskazać dopuszczalne źródło, warunki wiarygodności i zakaz ponownego użycia. [Kontrakt korekty](64-final-03-approved-cash-and-process-contracts.md)

**Aktywacja po EMERGENCY**. Taka sama kasetka i skład kolorów przy dwóch obrazach różniących się należnością 50,00 zł dla Ani albo Bartka dowodzą jedynie zgodności agregatów. Dodatni przypadek wymaga zweryfikowanej kopii EXTERNAL, ustalenia aktualnych zobowiązań per właściciel na podstawie zachowanych faktów, wymaganych deklaracji utraty urządzenia i przejęcia ryzyka oraz osobnych kontroli fizycznych i aktywacji. Dotychczasowa próba `test_dec563_emergency_requires_real_confirmation_and_keeps_finances_locked` potwierdza przejęcie do RECOVERY_PENDING, ochronę księgi i odmowę przy braku deklaracji. Przy nieznanych zobowiązaniach pozostają blokada finansowa i dostępna historia bez zapisu fikcyjnego, wypłaty ani resetu. Dopuszczenie spornego roszczenia wymagałoby zatwierdzonej odrębnej reguły i oceny skutków dla wierzycieli. Zastosowanie odmowy w ramach istniejącego kontraktu nie wymaga nowej decyzji. [Kontrakt EMERGENCY](31-home-device-transfer.md)

## Ocena G1 i warunki G2

| Warunek G1 | Ocena |
|---|---|
| Matematyka finansowa, żetony i historia | Modelowe dowody podwójnego zapisu, dokładnych groszy, sald, puli, kolorów i storno. Brak rozstrzygającego dowodu pełnej dodatniej ścieżki korekty kasowej i aktywacji EMERGENCY w dopuszczonych klasach źródeł. |
| Spójność kontraktów krytycznych | Retencja, role artefaktu, zakaz rekonstrukcji, bezpieczeństwo niewystarczającego dowodu i zakres DEC-555 uzgodnione. Uzupełnienia wymagają powiązania krytycznych przypadków i trwałe ślady rozstrzygnięć B06. |
| Atomowość i idempotencja | Udokumentowane granice MAIN/LOCAL/FINAL, receipt, Web Locks, CAS, generacja i epoch. Model STANDARD potwierdza wybrane przejścia, przerwania i replay. Ochrona w TRANSFER/EMERGENCY wymaga uzupełnienia dowodu dla końcowych stanów i odmów. |
| Pojemność | Projekt CAP-01–05 określa odmowę, ochronę i rezerwę. CAP-06 i rzeczywiste pomiary zależą od docelowego urządzenia. |
| Plan testów i implementacji | Dostępne S01–S30, przypisania 17 regresji v4 i poniższa kolejność. Powiązania oznaczone jako kandydaci lub braki nie są dowodem wykonania. |

Przed decyzją o G1 przedstawić rozstrzygające krytyczne świadectwa i powiązania dla dodatnich ścieżek, odmów, trwałości B06 i granic skutku. G1 pozostaje BLOCKED. Właściciel osobno zatwierdza rozpoczęcie implementacji. G2 wymaga wykonania S01–S30 z wariantami, 17 regresji v4, testów na docelowym urządzeniu, wszystkich krytycznych gałęzi i co najmniej 95% linii krytycznych domen, niezależnego audytu i zera usterek Critical/High. Zakres wsparcia platform wynika z ich sprawdzenia. Publikacja wymaga osobnej zgody. [Kontrakt bram](37-home-implementation-readiness.md)

## Kolejność implementacji po zgodzie

| Pakiet | Wejście i potwierdzenie przed przejściem dalej |
|---|---|
| Kontrakty i CI | Przegląd G1 i zgoda właściciela. Zamrozić ścisłe wersje, środowiska, scenariusze i niezależne oczekiwania. Sprawdzić walidację, dowody historyczne oraz oddzielenie TEST/PROD. |
| Repozytorium i współbieżność | Po kontraktach i projektach transakcji. Sprawdzić Dexie/IndexedDB, Web Locks, CAS B/R/T, fencing, receipt po utracie odpowiedzi i konkurujące karty (S09, S11–S14). |
| Księga i żetony | Po sprawdzeniu atomowych zapisów. Grosze, podwójny zapis, salda naturalne, per kolor i per właściciel, nieruchoma historia i dokładne przypadki graniczne z niezależnym oraklem, w tym przeniesienie rezerwy (S01–S05). |
| Recovery i domknięcie | Po księdze i mechanizmach fizycznych. Osobno przerwać przed efektem, po nim i po commicie. Wykazać FULL/PARTIAL/NONE/UNKNOWN, brak powtórzenia, rozliczenie, anulowanie, korekty i trwałe granice (S05–S12, S14, S27). |
| Backup i wspólny import | Po stabilnych obrazach i recovery. Readback, fault injection, 3+1+2, ochrona poprzedniej gałęzi, warianty STANDARD, wycofanie źródła TRANSFER i indywidualne zobowiązania EMERGENCY (S15–S28). |
| Solver i raportowanie | Przed odbiorem rozgrywki skonfrontować wynik z niezależnymi oczekiwaniami F3 i kontraktem ograniczeń czasu/pamięci. Raporty uzgadniać z zatwierdzoną księgą i rzeczywistym składem. [Kontrakt F3](24-chip-allocation-solver-specification.md) |
| PWA, integracja i G2 | Zweryfikować osobne originy i scope, offline, restart, aktualizację kodu, trwałość danych, faktyczną quota i obsługę plików. Powtórzyć S01–S30 oraz 17 regresji v4 w aktualnym zakresie i poddać dowody niezależnemu odbiorowi. |

## Ocena 14 GAP

| GAP | Wynik w 05C i dowód pozostający do uzyskania |
|---|---|
| 001 | Krytyczne inwarianty mają istniejące próby finansowe i historyczne. Brak pełnego dowodu aktywnych referencji i dodatnich przypadków korekty i EMERGENCY oraz trwałości B06. |
| 002 | Model STANDARD potwierdza wybrane granice i replay. Potrzebne krytyczne przejścia i odmowy TRANSFER/EMERGENCY oraz integracja Dexie i Web Locks. |
| 003 | Obowiązuje ścisły NONE/SHA-256 sprawdzony na bajtach w 04B. Pozostaje niezależna weryfikacja parsera i projekcji rzeczywistej aplikacji. |
| 004 | Nie zmieniono kontraktu generatora. Niezależne wektory PCG32 poprzedzają zastosowanie generatora do prób generatywnych. |
| 005 | Katalog wskazuje użyteczne istniejące obrazy. Dla wdrożenia uzupełnić brakujące krytyczne fixture i oczekiwania. |
| 006 | Orakle finansowe i istniejące oczekiwania pozostają zamrożone. Wymagany niezależny odbiór krytycznych GOLDEN. |
| 007 | Ślad 572 decyzji pozostaje. Kandydatów i brakujące powiązania oceniać przed użyciem ich jako dowodu, najpierw dla reguł krytycznych. |
| 008 | Aktywny katalog zawiera 30 scenariuszy i zachowuje warianty. Wykonanie scenariuszy na aplikacji pozostaje otwarte. |
| 009 | Określono precedencję kontraktów, skorygowano przykładowe sprzeczności. Pozostałe krytyczne ścieżki wymagają przeglądu spójności i niezależnego audytu. |
| 010 | Określono kolejność zależności i warunki odbioru. Osobna zgoda właściciela i realizacja planu pozostają wymagane. |
| 011 | CAP-01–05 mają projekt, a pełny dowód 59 etykiet zastąpiono S26–S28. CAP-06 i pomiary urządzenia pozostają przed G2. |
| 012 | Wymagany rozdział TEST/PROD, origin, magazyn i Service Worker. Dowód wdrożenia jest zadaniem G2. |
| 013 | RTM rozróżnia odmowę importu na zajętym celu od dopuszczalnej stabilnej aktywnej gry w egzemplarzu backupu. Pozostaje przegląd niespójnych zaszłości i dowodów. |
| 014 | Zachowano i przypisano wszystkie 17 regresji v4, w tym krytyczne oczekiwania. Wykonać na aktualnej aplikacji przed G2. |

## Regresja i niezależne odtworzenie

Wcześniejszy stan to 735 prób z `63613095845821b978dc29fd15e61b13c6dd53d4`. Konsolidacja zachowuje dotychczasowe ID. Redakcje asercji DEC-572 obejmują skutek START bez zalecenia eksportu, liczność lokalnej rotacji, niezależny slot końcowy i próby współistnienia plików. Próba slotu dowodzi ochrony wobec niezweryfikowanego kandydata i zastąpienia po readback. Chronologię kolejnych rozliczeń, trwałość rzeczywistego mechanizmu i fizyczną rotację zewnętrzną obejmuje odbiór S15–S18. [Historia i powiązania zmienionych prób](traceability/arch-simplify-05c-results.json)

**735 PASS, 0 FAIL, 0 SKIP** z czystego archiwum commita `1e326bd14bbc3f7ed94e8ddb050e67af09471796`. Zgodne wszystkie 735 identyfikatorów, bez brakujących ani nowych. Przebieg trwał 274,874 s (Python 3.12.14, Node 24.22.3 i jsonschema 4.26.0). Wynik modelowy nie zmienia statusów bram.

W archiwum końcowego commita na PR #1, z Pythonem 3.12 i Node 24:

```bash
git fetch origin codex/final-05-formal-validation
repro=$(mktemp -d)
git archive FETCH_HEAD | tar -xf - -C "$repro"
cd "$repro"
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
```

Szybkie sprawdzenie katalogu i integralności archiwum uruchamia `python tools/spec-validation/validate.py --check-catalog`. CI stosuje pełne wykonanie po zmianie wejść walidatora oraz przy ręcznym uruchomieniu. Wyniki modeli stanowią dowody wyłącznie określonych asercji modelowych. Żaden scenariusz G2 nie został wykonany na aplikacji.
