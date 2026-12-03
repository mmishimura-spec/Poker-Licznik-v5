# AGENTS.md — obowiązujące instrukcje Codex
Najpierw README i docs/36-home-consolidation.md, następnie decyzje i dokumenty domeny. G1 BLOCKED: nie implementuj aplikacji bez osobnej zgody właściciela i zamknięcia wymaganych luk. Nie rozwiązuj niejasności reguł biznesowych samodzielnie. Rejestruj GAP. Nie używaj historycznych specyfikacji sprzecznych z Home (30–35). Zachowaj historię decyzji i testów.

## Niezmienne zasady
- Całkowite grosze, bezpieczna arytmetyka, podwójny zapis, niezmienna księga i korekty przez odwrócenie. DEC111/534: pełna zgodność wartości puli i każdego koloru względem zatwierdzonej ewidencji netto sesji, w tym zweryfikowanych ruchów recovery; zero tolerancji, brak bypass.
- Jeden nierozliczony zamiar, trwały plan przed fizycznym działaniem, brak automatycznego ponowienia. Atomowość, CAS, idempotencja, generacja, authorityEpoch i fencing. Fail closed przy konflikcie magazynów.
- Zod strict, jedno źródło kontraktów, V0–V6. DATA_INVALID bez resetu. 19 tabel logicznych, osobna gameParticipants (DEC-518).
- Backup HomeSnapshotV1, SHA256 payloadu, wyłącznie JSON NONE, bez kompresji i wyłącznie w stabilnym stanie, recoveryRevision, 3+1+2 wg DEC-572 i docs/30, obowiązkowy ponowny odczyt. Restore atomowy i nowa generacja z kontrolami fizycznymi.
- Transfer jednym plikiem, pięć stanów, RETIRED przed udostępnieniem; bez ECDSA/JWK/pakietów. Brak automatycznej reaktywacji. 24 typy audytu bez łańcucha hashy; ścisłe akcje i trwała historia.
- Solver i statystyki bez redukcji funkcjonalności. Offline-first, spójne wersje PWA, TEST osobny origin/baza, PROD lokalnie i tylko zainstalowana mobilna PWA. Nie publikuj prawdziwych danych.
- 30 nadrzędnych scenariuszy wg DEC-566, z zachowaniem historii katalogu i 735 dowodów modelowych. Zachować niezależne oracle, fixtures, fault injection, regresje v4, testy rzeczywiste na docelowym urządzeniu, minimum 95% linii krytycznych domen wg decyzji, wszystkie krytyczne gałęzie, zero Critical/High i niezależny audyt przed PROD. Nie deklaruj niewykonanych testów jako zaliczone. Nie zmieniaj GOLDEN bez zatwierdzenia.

## Kolejność
Pozostałe przygotowanie określa tasks/ARCH-SIMPLIFY-05C.md. Przed G1 rozstrzygnąć krytyczne reguły, spójne kontrakty, matematykę, atomowość, idempotencję i recovery oraz przygotować plan. Wymagana osobna zgoda na implementację. PROD wymaga G2, rzeczywistych dowodów i osobnej zgody właściciela. Inne platformy obejmować wsparciem po ich weryfikacji.

## Zatwierdzony wyjątek FINAL-05 (2026-12-02)
Właściciel zezwolił wyłącznie na implementację narzędzi walidacyjnych specyfikacji, niezależnych modeli testowych, formalnych schematów, testów i CI. Historyczny zakres określa [zadanie FINAL-05](tasks/FINAL-05-FORMAL-VALIDATION.md). Bieżące przygotowanie wykonuj zgodnie z [ARCH-SIMPLIFY-05C](tasks/ARCH-SIMPLIFY-05C.md) i DEC-566–572. Kod walidacyjny oddziel od aplikacji; nie implementuj produkcyjnego UI, silnika, solvera ani warstwy danych. G1 BLOCKED pozostaje bez zmian. Pracuj na osobnej gałęzi i przygotuj PR bez automatycznego merge. Nie zamykaj GAP bez dowodów.

ARCH-SIMPLIFY-03: obowiązują [30](docs/30-home-backup-and-restore.md) i [77](docs/77-arch-simplify-03.md). Nierozliczone intenty odzyskuj lokalnie. Zakaz nowego finansowania bez wcześniejszego trwałego intentu. R1.4E PAUSED.
