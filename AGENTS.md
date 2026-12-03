# AGENTS.md — obowiązujące instrukcje Codex
Najpierw README i docs/36-home-consolidation.md, następnie decyzje i dokumenty domeny. G1 BLOCKED: nie implementuj aplikacji bez osobnej zgody właściciela i zamknięcia wymaganych luk. Nie rozwiązuj niejasności reguł biznesowych samodzielnie. Rejestruj GAP. Nie używaj historycznych specyfikacji sprzecznych z Home (30–35). Zachowaj historię decyzji i testów.

## Niezmienne zasady
- Całkowite grosze, bezpieczna arytmetyka, podwójny zapis, niezmienna księga i korekty przez odwrócenie. DEC111/534: pełna zgodność wartości puli i każdego koloru względem zatwierdzonej ewidencji netto sesji, w tym zweryfikowanych ruchów recovery; zero tolerancji, brak bypass.
- Jeden nierozliczony zamiar, trwały plan przed fizycznym działaniem, brak automatycznego ponowienia. Atomowość, CAS, idempotencja, generacja, authorityEpoch i fencing. Fail closed przy konflikcie magazynów.
- Zod strict, jedno źródło kontraktów, V0–V6. DATA_INVALID bez resetu. 19 tabel logicznych, osobna gameParticipants (DEC-518).
- Backup HomeSnapshotV1, SHA256 payloadu, wyłącznie JSON NONE, bez kompresji i wyłącznie w stabilnym stanie, recoveryRevision, pięć lokalnych/pięć zewnętrznych, obowiązkowy ponowny odczyt. Restore atomowy i nowa generacja z kontrolami fizycznymi.
- Transfer jednym plikiem, pięć stanów, RETIRED przed udostępnieniem; bez ECDSA/JWK/pakietów. Brak automatycznej reaktywacji. 24 typy audytu bez łańcucha hashy; ścisłe akcje i trwała historia.
- Solver i statystyki bez redukcji funkcjonalności. Offline-first, spójne wersje PWA, TEST osobny origin/baza, PROD lokalnie i tylko zainstalowana mobilna PWA. Nie publikuj prawdziwych danych.
- Aktywny katalog 589 ID + 25 wariantów, 12 HOM wliczone. Zachować niezależne oracle, fixtures, fault injection, regresje v4, testy fizyczne iPadOS/iOS/Android, minimum 95% linii krytycznych domen wg decyzji, wszystkie krytyczne gałęzie, zero Critical/High i niezależny audyt przed PROD. Nie deklaruj niewykonanych testów jako zaliczone. Nie zmieniaj GOLDEN bez zatwierdzenia.

## Kolejność
Pakiety P1–P4 i kryteria G1 wg docs/37-home-implementation-readiness.md; pełne mapowanie RTM przed G1, krytyczne oczekiwania przed odpowiednim kodem, pozostałe zadania TEST wg GAP. Osobna zgoda na implementację. Po rozpoczęciu implementacji małe PR, testy i przegląd. PROD wyłącznie po G2–G5 i zgodzie właściciela.

## Zatwierdzony wyjątek FINAL-05 (2026-12-02)
Właściciel zezwolił wyłącznie na implementację narzędzi walidacyjnych specyfikacji, niezależnych modeli testowych, formalnych schematów, testów i CI. Obowiązuje [zadanie FINAL-05](tasks/FINAL-05-FORMAL-VALIDATION.md). Kod walidacyjny oddziel od aplikacji; nie implementuj produkcyjnego UI, silnika, solvera ani warstwy danych. G1 BLOCKED pozostaje bez zmian. Pracuj na osobnej gałęzi i przygotuj PR bez automatycznego merge. Nie zamykaj GAP bez dowodów.

ARCH-SIMPLIFY-03: obowiązują [30](docs/30-home-backup-and-restore.md) i [77](docs/77-arch-simplify-03.md). Nierozliczone intenty odzyskuj lokalnie. Zakaz nowego finansowania bez wcześniejszego trwałego intentu. R1.4E PAUSED.
