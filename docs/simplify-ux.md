# SIMPLIFY-UX — prostsza obsługa (Issue #20, APPROVED 2026-12-11)

Wzorzec: LEGACY 4.7.13 (selektywnie). Bez nowych funkcji; zmiany kontraktu tylko dla rozdania zbiorczego i kontroli gotówki.

## UX-24–29: start gry jedną tabelą i jednym potwierdzeniem
- Jedna tabela „Start gry i wpłaty”: wybór graczy (domyślnie uczestnicy ostatniej gry), rezerwa, wpłata (wspólna kwota z korektą indywidualną), „Do gry”, „Zostaje”, stała kolejność. Rezerwy nieobecnych bez zmian.
- „Rozdziel żetony” zapisuje skład, wpłaty, przydział i **trwały plan** `START_DEAL` przed czynnością fizyczną.
- Podgląd: gracz, wpłata, kolory, do gry, rezerwa po; suma i stan kasetki po rozdaniu.
- Jedno świadome potwierdzenie „Zatwierdź rozdanie” → `INTENT_CONFIRM` (FULL) + `INTENT_COMMIT` + `SESSION_START`. Bez automatycznego potwierdzenia i powtórzenia.
- Wynik niepełny lub inny: istniejące recovery (`RECOVERY_OBSERVE`/`RECOVERY_RESOLVE`, `COMMIT_PARTIAL` per gracz). Brakujący gracz dostaje później `BUY_IN` z tego samego planu („Dokończ rozdanie”).

### Kontrakt `START_DEAL`
`spec/schemas/simplify-ux-start-deal.schema.json`, rozszerzenie generatora `scripts/start-deal-contracts.mjs`. Polecenie `{type, sessionId, allocation}` (ta sama `AcceptedAllocationV1` co `ALLOCATION_ACCEPT`), operacja `{kind: START_DEAL, planData, sessionId, startExecutionPlan}`. Jedna intencja, jeden CAS, atomowe księgowanie: per gracz OPENING funding (`terminalFundingEvents`, provenance ORIGINAL), transakcje BUY_IN/CARRY_IN, ruchy INITIAL_DEAL, wpłaty CASH_IN. Idempotencja i odmowa drugiej aktywnej intencji bez zmian. Zmiana addytywna względem schematu danych 3; starszy klient nie odczyta rekordów `START_DEAL` (ryzyko przy rollbacku po użyciu).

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
