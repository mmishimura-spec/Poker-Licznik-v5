# SIMPLIFY-UX — prostsza obsługa (Issue #20, APPROVED 2026-12-11)

Wzorzec: LEGACY 4.7.13 (selektywnie). Bez nowych funkcji; zmiany kontraktu tylko dla rozdania zbiorczego i kontroli gotówki.

## UX-24–29: start gry jedną tabelą i jednym potwierdzeniem
- Jedna tabela „Start gry i wpłaty”: wybór graczy (domyślnie uczestnicy ostatniej gry), rezerwa, wpłata (wspólna kwota z korektą indywidualną), „Do gry”, „Zostaje”, stała kolejność. Rezerwy nieobecnych bez zmian.
- „Rozdziel żetony” zapisuje skład, wpłaty, przydział i **trwały plan** `START_DEAL` przed czynnością fizyczną.
- Podgląd: gracz, wpłata, kolory, do gry, rezerwa po; suma i stan kasetki po rozdaniu.
- Jedno świadome potwierdzenie „Zatwierdź rozdanie” → `INTENT_CONFIRM` (FULL) + `INTENT_COMMIT` + `SESSION_START`. Bez automatycznego potwierdzenia i powtórzenia.
- Wynik niepełny lub inny: istniejące recovery (`RECOVERY_OBSERVE`/`RECOVERY_RESOLVE`, `COMMIT_PARTIAL` per gracz). Brakujący gracz dostaje później `BUY_IN` z tego samego planu („Dokończ rozdanie”).

### Kontrakt `START_DEAL`
`spec/schemas/simplify-ux-start-deal.schema.json`, rozszerzenie generatora `scripts/start-deal-contracts.mjs`. Polecenie `{type, sessionId, allocation}` (ta sama `AcceptedAllocationV1` co `ALLOCATION_ACCEPT`), operacja `{kind: START_DEAL, planData, sessionId, startExecutionPlan}`. Jedna intencja, jeden CAS, atomowe księgowanie: per gracz OPENING funding (`terminalFundingEvents`, provenance ORIGINAL), transakcje BUY_IN/CARRY_IN, ruchy INITIAL_DEAL, wpłaty CASH_IN. Idempotencja i odmowa drugiej aktywnej intencji bez zmian.

### Zgodność wersji (poprawka APPROVED, GAP-AS07-01 D)
`START_DEAL` jest nieczytelny dla klienta schematu 3, więc kontrakt jest jawnie wersjonowany: schemat danych 4 (`MetadataV4`, IndexedDB MAIN/LOCAL 40, kopie `schemaVersion` 4, `SCHEMA` 4 w Service Workerze). Obie strony odmawiają innej wersji przed mutacją: klient 3 nie otworzy bazy 40, klient 4 pokazuje „Niezgodna wersja danych” dla bazy 30 i odrzuca kopie 1–3. Przejście TEST: kontrolowana czysta instalacja po jawnej zgodzie, bez automatycznego kasowania i bez migracji. Restore i recovery bieżącej wersji bez zmian.

Bilans 8 × 100 zł przy limicie 10 zł: kasa +800, pula 80, rezerwy 720 (test `SIMPLIFY-UX: 8 × 100 zł…`).

## UX-23 R2: bez rutynowego liczenia gotówki
- `SESSION_CREATE` i `CASH_WITHDRAWAL` nie wymagają świeżej kontroli; blokuje wyłącznie otwarta kontrola.
- `GAME_SETTLEMENT` nie ustawia `cashCheckRequired`; po rozliczeniu widok wraca do gotowości.
- Pełne liczenie obowiązkowe: inicjalizacja, przed aktywacją STANDARD restore, rozbieżność lub nieznany skutek gotówkowy (bramy bez zmian). Anulowanie gry nadal wymaga kontroli.
- Dobrowolna kontrola zawsze dostępna w Kasie (trigger MANUAL).

## UX-17/19
Gracze → Kasa → Kasetka (definicje, ilości, jedno potwierdzenie zapasu) → Rozgrywka. Zapas początkowy: jedno działanie (plan, potwierdzenie istniejącej zawartości, zapis). Po przerwaniu „Zapisz ustalone pełne wykonanie” potwierdza i księguje jednym działaniem, bez ręcznego COMMIT.

## Pozostałe
Dokupienie bez osobnej akceptacji przydziału (pełny przydział); nazwy etapów: Przygotowanie, Rozdanie, Gra, Podliczanie, Rozliczenie, Zakończenie; opis miejsca zapisu kopii (wybiera przeglądarka/system). Etykieta TEST `5.0.0-test.6`.

## TEST V7 — poprawki po TEST V6 (Issue #20, 2026-12-12)
- **UX-35 (przyczyna):** stan „świeżego przygotowania” planu był wyłącznie w pamięci widoku i był świadomie zapominany przy `pagehide`/`visibilitychange` (wygaszenie ekranu iPada, przełączenie aplikacji) oraz przy restarcie. Fizyczne rozdanie 8 graczom trwa minuty, więc ekran gasł; po wybudzeniu arkusz rozdania zamieniał się w ogólne recovery („przygotowana wcześniej”), a intencja pozostawała PREPARED (pula 0, Uzgodnienia 1). Odtworzone testem przez UI. Silnik, CAS, receipt i rewizje działały poprawnie.
- **UX-35 (poprawka):** nietknięta intencja `START_DEAL` (PREPARED, bez obserwacji) zawsze pokazuje arkusz rozdania z jednym potwierdzeniem „Zatwierdź rozdanie” (INTENT_CONFIRM → INTENT_COMMIT → SESSION_START). Po utracie świeżości zmienia się tylko tytuł i ostrzeżenie „Nie powtarzaj rozdania”; brak automatycznego potwierdzenia lub ponowienia. Trwałe etapy, CAS, receipt i Web Locks bez zmian; kontrakt i schemat 4 bez zmian.
- **UX-34:** wyniki rozdania jednym działaniem: pełne; częściowe (zaznaczeni gracze, COMMIT_PARTIAL, pozostali przez BUY_IN); nic nie wydano (NONE + CANCEL_NO_NET_EFFECT); skutek nieznany. Podsumowanie w jednej linii, szczegóły per gracz na żądanie, polskie nazwy wyników, wszystkie obserwacje zachowane.
- **UX-30–33:** kosz w wąskiej kolumnie (nazwa dostępna, cel 48 px); zapas początkowy tylko w Kasetce z przekierowaniami; kolejność graczy wg listy graczy we wszystkich widokach; suma rezerw po rozdaniu. Etykieta `5.0.0-test.7`.
