# SIMPLIFY-UX — raport (Claude Code)
Issue #20, 2026-12-11. Gałąź `claude/simplify-ux` z `main` `8d5851d`, kod `4597401`. [Opis](../../../docs/simplify-ux.md).

- **UX-24–28:** jedna tabela startu (gracze jak ostatnio, wspólna wpłata z korektą, do gry, zostaje, stała kolejność), podgląd rozdania per kolor, rezerwy i kasetka.
- **UX-29:** nowe polecenie `START_DEAL`: trwały plan, jedno potwierdzenie, atomowe księgowanie, CAS/receipt/Web Locks bez zmian. Wynik częściowy przez recovery per gracz, potem `BUY_IN`, bez powtórzenia.
- **UX-23 R2:** bez rutynowego liczenia; bramy restore, rozbieżności i nieznanego skutku zachowane.
- **UX-17/19:** zapas początkowy jednym działaniem; po przerwaniu potwierdzenie i zapis bez ręcznego COMMIT.
- Dokupienie bez akceptacji przydziału, czytelne etapy, miejsce zapisu kopii, `5.0.0-test.6`.

**Wyniki:** bilans 8×100 zł/limit 10 zł: kasa 800, pula 80, rezerwy 720 PASS. Playwright 102/102, PWA 2/2, unit 191/191, typecheck, lint, build TEST/PROD.

**Poprawka zgodności (APPROVED):** schemat danych 4 (`MetadataV4`, IndexedDB 40, kopie i Service Worker 4) wg GAP-AS07-01 D. Starszy klient nie otworzy bazy 40. Nowy klient odmawia przed zmianą bazy 30 („Niezgodna wersja danych”) oraz kopii 1–3. Przejście TEST tylko przez kontrolowaną czystą instalację, bez migracji. Testy: odmowa baz 30/50 i 20/30 w UI, kopii 1–3, restore bieżącej wersji PASS; Playwright 103/103, PWA 2 PASS/2 SKIP, unit 191/191. Ustabilizowano 3 testy ui-02c (czekanie na zapis).

**NOT RUN:** iPad, C3. Przerwanej operacji na iPadzie nie wznawiano. G2 NOT EVALUATED, GAP-012 OPEN, UI-02E wstrzymane. Bez merge i publikacji.
