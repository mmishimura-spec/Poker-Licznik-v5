# DEV-01 — Fundament aplikacji i kontrakty

G1 READY, zgoda właściciela 2026-12-04. Rozpocznij po przeglądzie i merge PR #1 przez właściciela, na osobnej gałęzi codex/dev-01 od aktualnego main. Przeczytaj AGENTS.md, 36, 37, 83, 84, aktywne decyzje i katalog 35.

1. Zainwentaryzuj repozytorium i istniejące narzędzia. Utwórz minimalny szkielet React/TypeScript (proponowany Vite), przypnij wersje i lockfile. Oddziel kod aplikacji od tools/spec-validation. Bez implementacji finansów i zapisu produkcyjnego.
2. Zbuduj ścisłe kontrakty Zod zgodne z aktywnymi decyzjami i schematami: 19 tabel, 55 poleceń, 85 akcji w 24 typach. Nie traktuj historycznego dokumentu 68 jako samodzielnego SSOT. Wykaz źródeł i precedencji, brak samodzielnych zmian biznesowych. Strukturalna walidacja nie zastępuje semantycznych V0–V6 ani autoryzacji; nie deklaruj ich jako wykonanych.
3. Przygotuj konfiguracje TEST/PROD z odrębnymi nazwami baz i wymaganiem odrębnych originów/scope; testy wyłącznie syntetyczne. Bez publikacji, bez aktywnego Service Worker i bez prawdziwych danych. Nie deklaruj izolacji wdrożeniowej przed rzeczywistą próbą.
4. CI: instalacja z lockfile, typecheck, lint, build i testy kontraktów. Zachowaj istniejący CI walidacji specyfikacji i 735 dowodów. Testuj poprawne i błędne wejścia, nieznane pola, granice typów oraz katalogi. Nie generuj nowych modeli formalnych. Przy nierozstrzygniętej krytycznej sprzeczności zgłoś GAP i zatrzymaj dotkniętą część.
5. Przygotuj raport docs/dev/DEV-01-results.md: zakres, polecenia, faktyczne wyniki, mapowanie kontraktów, braki i wejście DEV-02. Otwórz osobny PR, bez merge. Nie rozpoczynaj DEV-02 automatycznie.

Odbiór: działający minimalny szkielet, powtarzalny build, ścisłe kontrakty strukturalne, jawne braki semantyczne, testy i CI, zachowana historia. Żadnych nowych reguł biznesowych, tabel, poleceń, akcji audytowych ani publikacji PROD.
