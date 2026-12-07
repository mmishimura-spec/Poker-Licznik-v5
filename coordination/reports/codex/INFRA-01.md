# INFRA-01 A — Vercel TEST

**DONE · Codex · 2026-12-07 · Issue #13.** Baza `105f19d7`, gałąź `codex/infra-01-a`. Polecenie jest dostępne. Wcześniejszy raport BLOCKED pozostaje w historii. [Raport `f1d41e5`](https://github.com/mmishimura-spec/Poker-Licznik-v5/blob/f1d41e5/coordination/reports/codex/INFRA-01.md)

**Dowody.** Build TEST i testy profili przeszły. Chromium otworzył aplikację i zainstalował SW na `localhost:5173`. Port 5174 odmówił przed otwarciem IndexedDB i rejestracją SW. Ustalenie Claude potwierdzone. Vercel i iPadOS nieweryfikowane.

**Plan.** W `vite.config.ts` walidować i wstrzykiwać `TEST_ORIGIN` w czasie builda. `app/environment.ts` zachowuje dokładne porównanie i lokalne `http://localhost:5173`. W Vercel wymagać jawnego pojedynczego originu HTTPS bez ścieżki, wildcardu i wyprowadzania z nagłówków. Zachować osobne bazy TEST/PROD, manifest i zakres SW `/` oraz weryfikację zasobów. `vercel.json` zaplanować w etapie B.

**Właściciel.** Wybrać stałą domenę projektu Vercel lub własną domenę. Ustawić Node 24, `npm ci`, build `npm run contracts:generate && npm run build:test`, wynik `dist/test`. Publikować zatwierdzony SHA po CI. Wyłączyć wdrożenia podglądowe i analitykę. Zatwierdzić dostęp do TEST i osobny hosting PROD. Tylko dane syntetyczne. Zmiana originu wymaga eksportu i RESTORE danych TEST.

**Odbiór B.** Dokładny host działa, obcy i PROD odmawiają, zły parametr przerywa build. Sprawdzić instalację, offline, aktualizację po bezpiecznej aktywacji i trwałość danych na iPadOS. GAP-012 OPEN, G2 NOT EVALUATED. Etap B wymaga odrębnej zgody.
