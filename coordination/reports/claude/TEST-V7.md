# TEST V7 — raport (Claude Code)
Issue #20, 2026-12-12. Gałąź `claude/test-v7` z `main` `b5529ab`. [Opis](../../../docs/simplify-ux.md#test-v7--poprawki-po-test-v6-issue-20-2026-12-12).

**Przyczyna UX-35 (odtworzona przez UI, konfiguracja z TEST V6):** świeżość planu była tylko w pamięci widoku i znikała przy wygaszeniu ekranu, przełączeniu aplikacji lub restarcie. Rozdanie trwa minuty, więc po wybudzeniu iPada arkusz zmieniał się w recovery, a intencja zostawała PREPARED. Silnik, CAS, receipt i rewizje bez błędu.

**Poprawka:** nietknięty `START_DEAL` zawsze ma jedno potwierdzenie prowadzące do aktywnej gry; po utracie świeżości tylko ostrzeżenie „Nie powtarzaj rozdania”. Bez automatycznego potwierdzenia, kontrakt i schemat 4 bez zmian.

**UX-34:** pełne, częściowe (wybrani gracze), brak, nieznany — każde jednym działaniem; podsumowanie i szczegóły per gracz. **UX-30–33** wykonane. `5.0.0-test.7`.

**Wyniki:** normalne rozdanie, wygaszenie i restart, przerwanie przed księgą bez duplikacji, częściowe i brak — PASS (kasa 800, pula 80, rezerwy 720, czerwone 20). Playwright 108/108, PWA 2 PASS/2 SKIP, unit 191/191, typecheck, lint, build.

**NOT RUN:** iPad (BLOCKED do odbioru), C3. G2 NOT EVALUATED. Bez merge i publikacji.
