# FINAL-05 — raport walidacji specyfikacji

Bieżącą rekomendację G1 i bramy DEC-573/574 zawiera [G1-FINAL-CLOSE](83-g1-final-close.md). Poniższe wyniki zachowują zakres historyczny i nie zaliczają prób rzeczywistej aplikacji.

**ARCH-SIMPLIFY-05C.** [Raport](81c-arch-simplify-05c-consolidation.md) i [macierz](traceability/arch-simplify-05c-results.json) obejmują precedencję DEC-566–572, ocenę bram i bieżącą regresję z czystego archiwum (735 PASS, 0 FAIL, 0 SKIP). Poniższe wyniki zachowują historyczne zakresy i oczekiwania.

**ARCH-SIMPLIFY-04C.2:** [raport](80b-arch-simplify-04c2.md) i [macierz](traceability/arch-simplify-04c2-results.json). Wyniki R1.4D i wcześniejsze opisane niżej są historyczne w zakresie wycofanych formatów, autoryzacji i rekonstrukcji. R1.4E PAUSED. B06 OPEN.

Baza `90842ae763d052ce08a8460b63e2f5b37ac60f9a` (`main`). Wersja końcowa to head istniejącego [PR #1](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/1). Wcześniejszy zweryfikowany przebieg z 215 testami pozostaje w historii w `63f39261fb8c6053fec840ea30d6569da2b0e716`. **FINAL-05 OPEN**, **GAP-001/002/011 OPEN**, **G1 BLOCKED**. Zakres zmian obejmuje narzędzia walidacji, modele testowe, testy, artefakty i dokumentację.

## ARCH-SIMPLIFY-04C.2 — STANDARD Restore

**735 PASS, 0 FAIL, 0 SKIP**, w tym 718 zachowanych przypadków. Model potwierdza pełne przykłady siedmiu ścieżek STANDARD, ochronę poprzedniej gałęzi, integralność 19 tabel, RECOVERY_PENDING po FINAL i osobną aktywację. Macierz obejmuje 23/59 etykiet z kompletnymi przykładami oraz 59/59 bezpiecznych odmów. Pełna pojemność i V0–V6 pozostają PARTIAL. [Raport](80b-arch-simplify-04c2.md) · [Macierz](traceability/arch-simplify-04c2-results.json).

## ARCH-SIMPLIFY-04C.1 — wspólny import

**718 PASS, 0 FAIL, 0 SKIP** z 705 zachowanymi przypadkami. Model sprawdził wspólne wejście, pięć etapów ROOT/LOCAL, dwa niezmienne receipt i ochronę wcześniejszych danych. Pokrycie kompletnymi przykładami wzrosło z 13/59 do 17/59. V0–V6 i pojemność pozostają PARTIAL w pełnym zakresie, GAP-011 OPEN. [Raport](80a-arch-simplify-04c1.md) · [Macierz](traceability/arch-simplify-04c1-results.json).

## ARCH-SIMPLIFY-04B — integralność kopii

A04A-NEXT-GAME **CLOSED** w zakresie DEC-565 B. Pełny przebieg obejmuje **705 PASS, 0 FAIL, 0 SKIP**, w tym 685 testów zachowanych z 04A i 20 nowych. Wykonano granice formatu NONE, próby retencji z awariami i restartem, rezerwę testową oraz odrzucenie diagnostyki przed MAIN. **GAP-011 OPEN** z powodu niekompletnego pokrycia legalnych obrazów i fizycznej quota. Pełny import pozostaje w 04C. [Raport](79-arch-simplify-04b.md).

## ARCH-SIMPLIFY-04A — polityka DEC-560

Model potwierdził 12 zdarzeń, 7 punktów awarii i zachowanie wszystkich 652 przypadków bazowych. Wynik pełnego zestawu to 685 PASS. A04A-NEXT-GAME był otwarty na końcu 04A i został zamknięty w 04B na podstawie DEC-565 B. R1.4E PAUSED, B06 OPEN, FINAL-05 OPEN, G1 BLOCKED. [Raport](78-arch-simplify-04a.md) · [Macierz](traceability/arch-simplify-04a-results.json).

## Kontynuacja FINAL-05-R1.4D

Sformalizowano DEC-556–558 z `f450589e`. Pełna regresja dała 676 PASS, w tym 659 zachowanych przypadków. Dwie utrwalone nieplanowane wymiany przechodzą standardowy cykl ponownej walidacji, a import transferowy modelu sprawdza zamrożone źródło i powiązania celu. B03 pozostaje zablokowany bez zatwierdzonej polityki wiarygodności rzeczywistego źródła. **B06 OPEN, V2–V6 i DBI-12/24 PARTIAL.** [Raport](75-final-05-r14d-durable-contracts.md) · [Macierz](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.4C

Wykonano sześć prób cyklu trwałych dowodów. Pełny przebieg obejmuje 659 PASS i zachowuje 653 wcześniejsze przypadki. B06 pozostaje OPEN dla tożsamości faktu B03 oraz granicy nieplanowanej wymiany B05. Odrębne księgowania B04 i sprawdzona planowana wymiana B05 przeszły walidację po restarcie i pełnym restore bez orakla. V2–V4, DBI-12 i DBI-24 pozostają PARTIAL. [Raport](74-final-05-r14c-durable-evidence.md) · [Macierz](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.4B

Wykonano 12 prób akceptacji i odmowy B03–B05. Pełny przebieg obejmuje 653 PASS. Reguły odrzucają niejednoznaczne źródło i przypisanie oraz utrzymują recovery bez udokumentowanej granicy wymiany. V2–V4, DBI-12 i DBI-24 pozostają PARTIAL. [Raport](73-final-05-r14b-guards.md) · [Macierz](traceability/final-05-r1-invariant-coverage.json).

## Analiza FINAL-05-R1.4A

Wykonano sześć prób B03–B05. Każdy kontrprzykład określa, jakiej informacji brakuje, a osobny test pokazuje rozstrzygalny przypadek w obecnym modelu. Pełny przebieg obejmuje 641 PASS. V2–V4, DBI-12 i DBI-24 pozostają PARTIAL. [Raport](72-final-05-r14a-blockers.md) · [Macierz](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.4

Pełny przebieg obejmuje 635 PASS, w tym 619 zachowanych przypadków. R1.4 wiąże historyczne źródła i dowody finansowania z audytem, rozliczeniem i kontrolą obrazu po restore. V2, V3, V4, DBI-12 i DBI-24 pozostają PARTIAL. [Raport](71-final-05-r12-validation-report.md) · [Macierz](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.3

Pełny przebieg dał 619 PASS, w tym 596 zachowanych przypadków. R1.3 dokłada kontrole właścicieli księgowań, przypisania faktów fizycznych, finansowania brutto i korekt rozliczenia. V4, DBI-12 i DBI-24 pozostają PARTIAL. [Wyniki R1.3 i odtworzenie](71-final-05-r12-validation-report.md#kontynuacja-final-05-r13--księga-gotówka-i-żetony) · [Macierz](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.2

Sprawdzono wykonywalne ścieżki V0–V6 oraz utworzono indywidualną macierz DBI, NC-I i FC. 596 testów PASS. Pełna akceptacja V2–V6 pozostaje otwarta. Raport wskazuje granice rekonstrukcji audytu, CAS i zatwierdzonych skutków korekty oraz recovery. [Raport R1.2](71-final-05-r12-validation-report.md) · [Macierz R1.2](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.1

Aktualny przebieg strukturalny sprawdza 19 rekordów i osiągalne definicje zagnieżdżone, klucze, indeksy i wybrane rozstrzygnięte zależności lokalne. Liczby i wyniki tego przebiegu są w [raporcie R1.1](70-final-05-r1-validation-report.md) oraz [danych odtwarzalnych](traceability/final-05-r1-results.json). GAP-001 pozostaje OPEN do pełnej walidacji semantycznej.

## Wynik przed R1.1

Wykonano **241 testów, 241 PASS, 0 FAIL, 0 pominiętych**. Zachowano wszystkie 215 wcześniejszych przypadków. Elastyczne fixtures zmieniono tylko tam, gdzie rozstrzygnięty kontrakt wymaga dodatkowego obowiązkowego pola. Uruchomiono m.in. porównanie serializacji z Node.js, test kryptograficzny AES-256-GCM i fault injection z dwoma połączeniami SQLite. [Indywidualne wyniki](traceability/final-05-results.json).

| Przedmiot | Wykonane kontrole | Pełna akceptacja |
|---|---|---|
| 19 rekordów i zagnieżdżenia | 19/19 prób strukturalnych Draft 2020-12, ścisłe obiekty i rozwiązywalne odwołania. Rozszerzono integralność, historię, audyt, liczenia i bramy wersji. | Pełny V0–V6 oraz wszystkie zależności DBI/NC-I pozostają otwarte. |
| 56 poleceń | Kształty wejścia, bazowa macierz i formalne gałęzie DEC-554. Niezarejestrowany adapter MIGRATION jest odrzucany. | Symulacje pełnych warunków odczytu i zapisu, lokalnego CAS i skutków dla wszystkich gałęzi pozostają otwarte. |
| 86 akcji, 24 typy audytu | 86/86 prób strukturalnych, nowe pola dwóch akcji, sprawdzenie własności receipt i wybranych rzeczywistych referencji, warunków i kolejności. | Pełna semantyka wystąpienia i wszystkich referencji pozostałych akcji pozostaje otwarta. |
| 555 decyzji | 555 indywidualnych wpisów z treścią, statusem i supersession. **5 PASS, 19 PARTIAL, 531 NOT_EVALUATED.** | Semantyczne dowody pozostałych decyzji oraz pełne mapowanie RTM pozostają otwarte. |
| Katalog testów | Zachowano 596 aktywnych ID, 28 wariantów i 621 historycznych ID. | Wyniki modeli nie są zaliczeniem całego katalogu, aplikacji ani urządzeń. |

## Kontynuacja B01 i B02

- **B01 rozstrzygnięty przez DEC-554 A.** Obie istniejące akcje zamknięcia przyjmują obowiązkową, ścisłą listę `fundingClosures`. Audyt jest źródłowy dla zapisu bez intentu. Przy fizycznym skutku lista musi odpowiadać terminalnemu intentowi, a receipt należy do terminalnej akcji intentu. W testach sprawdzono kompletność, zakres uczestnika i sesji, wiele KEEP, REFUND powiązany z rzeczywistą pozycją CASH i `fundingId`, unikalność i niezmienność dowodu, anulowanie bez rekordu gry, retry, fencing po zmianie generacji i atomowy rollback. Ścieżki bez intentu nie utrwalają fikcyjnego intentu. [Kontrakt i FC-01–14](58-p1-final-approved-contracts.md), [macierz zapisów](62-final-03-atomic-write-and-recovery-contracts.md), [testy](../tests/spec/test_continuation.py).
- **B02 rozstrzygnięty przez DEC-555 B.** Potwierdzenie właściciela w `90842ae` dokumentuje brak wcześniejszych trwałych danych v5 wymagających migracji. Katalog 24 bram odróżnia literalne wersje kopert, wspólny rejestr wersji ROOT i backupu oraz katalog definicji statystyk. Walidator przyjmuje techniczny numer kandydata bazy `1`. Zatwierdzenie zestawu produkcyjnego nadal wymaga pełnej akceptacji. Testy odrzucają nieznaną wersję i pola bez modyfikacji danych, a poprawna bazowa kopia przechodzi bez rekordu fikcyjnej migracji. Kształt wpisu historycznej inicjalizacji i przyszły proces migracji pozostają w kontraktach. [Rejestr bram](61-final-02-root-history-and-backup-contracts.md), [decyzja i potwierdzenie](09-project-decisions.md).

## Dalszy zakres FINAL-05

1. **Dane, recovery i audyt.** Formalne obserwacje kasowe i żetonowe wcześniej pomijały wymaganą generację oraz własne B/T. Dodano pola i kontrolę kolejności. `RECOVERY_OBSERVE` przyjmuje zakres z rzeczywistym `stepId` dla STEP, zgodny z intencją i zagnieżdżoną obserwacją. Rozszerzono sprawdzanie historycznych referencji audytu i niezmienność planów. Dodano odrębną rekonstrukcję stanów żetonów z rzeczywistych ruchów oraz dokładną kontrolę ich odwrócenia. [Kontrakty 41, 60 i 62](62-final-03-atomic-write-and-recovery-contracts.md), [próby semantyczne](../tests/spec/test_retained.py).
2. **Pojemność.** Sprawdzono alternatywy DEC-554 z pełnym kształtem migawki 19 tabel, osobną kopią źródłową i audytową dla fizycznego F oraz warunkiem kompletności przekazanych obrazów. Sprawdzono rzeczywisty UTF-8 odebranego rekordu z wewnętrznymi odstępami, niezależnie od kompaktowej serializacji. Granice to 2 097 152 B per rekord, 268 435 456 B plik i payload, 5 000 000 rekordów oraz głębokość 32. Największy pełny NONE mieszczący się w PASSWORD ma 201 326 414 B. Zwiększenie o jeden bajt daje 268 435 460 B zaszyfrowanej koperty. Nadal potrzebny jest generator wszystkich dopuszczonych legalnych obrazów, szczególnie interakcji korekta–recovery–backup i zmian pośrednich. Test rozmiaru nie deklaruje dostępnej quota ani zgodności fizycznych urządzeń. [Modele i rodziny](65-final-04-capacity-proof.md).
3. **Pozostałe kryteria.** Wykonywalne modele obejmują wybrane scenariusze inicjalizacji, wpisowego/dokupienia, kontroli, transferu i rollbacku. Pełna walidacja wszystkich warunków komend, wszystkich akcji, ścisłych relacji historycznych, dowodów decyzji i mapowania testów nie została zakończona. Odrębny audyt i zatwierdzone kryteria G1 pozostają wymagane. [RTM i zakres wyników](18-requirements-traceability-matrix.md).

## Stan wszystkich GAP

| GAP | Status | Pozostały warunek |
|---|---|---|
| 001 | OPEN | Pełne DBI/NC-I, wszystkie zależności V0–V6 i dowód historycznych projekcji dla wszystkich przypadków. |
| 002 | OPEN | Kompletny read/write set, B/R/T i lokalne CAS oraz fault injection per warunkowa ścieżka. |
| 003 | OPEN | Komplet zachowanych wektorów hashy, checksum i szyfrowania. |
| 004 | OPEN | PCG32 i wektory referencyjne. |
| 005 | OPEN | Pełne fixtures dla katalogu. |
| 006 | OPEN | Niezależny audyt GOLDEN. |
| 007 | OPEN | Ocena semantyczna wszystkich decyzji i mapowania. |
| 008 | OPEN | Pełne mapowanie 596 ID i 28 wariantów. |
| 009 | OPEN | Niezależny audyt spójności dokumentów. |
| 010 | OPEN | Pełne zadania i bramy pakietów przed G1. |
| 011 | OPEN | Komplet legalnych obrazów dla całej macierzy i dowód zachowania rezerwy. |
| 012 | OPEN | Wybór i walidacja hostingu TEST/PROD. |
| 013 | OPEN | Semantyka powielonych opisów i RTM. |
| 014 | OPEN | Dane i niezależne oczekiwania 17 regresji v4. |

## Odtworzenie

Wymagane Python 3.12 i Node.js 24. Uruchom w katalogu głównym commita wynikowego PR #1.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
python tools/spec-validation/validate.py --output /tmp/final-05-results.json
```

Pierwszy przebieg ma kod `0` i sprawdza deterministyczne artefakty. Drugi ma kod `2` przy otwartej akceptacji. Kod `1` oznacza rzeczywisty błąd testu lub odtworzenia. Opcja `--write-artifacts` odtwarza artefakty w repozytorium i zachowuje kod bramy akceptacyjnej. CI powtarza tryb `--verify-artifacts`.

Pliki zmienione obejmują zależne dokumenty 38, 41, 58, 60–62, 65–69, RTM, rejestry ocen, `tools/spec-validation`, `tests/spec` i generowany `spec/schemas/final-05.schema.json`. SQLite służy wyłącznie jako model widoczności i rollback transakcji. Przyjęto jawną, ścisłą identyfikację zakresu STEP istniejącego polecenia, a zakres katalogu statystyk pochodzi z zewnętrznego rejestru wersji testowanego modułu. Żadna aplikacja, tabela biznesowa, komenda ani akcja audytu nie została dodana. Progi akceptacji i GOLDEN pozostają zachowane.
