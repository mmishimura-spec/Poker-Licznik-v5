# UI-02C — dowody, mapa kryteriów i asercji

- Polecenie: UI-02C READY / APPROVED, Issue #20 (2026-12-09). Baza main `3eb9e2545c5d8e012c695c8a91ff4782a29a9422`, gałąź `claude/ui-02c`; SHA wyniku w PR.
- Normy: [kryteria UI-02C](../acceptance/UI-02.md) · [plan UI-01 UI2-06–07](UI-01-plan.md) · DEC-578–582 · [kontrakt V2](../../docs/as06-writer-v2.md) · [raport](../reports/claude/UI-02C.md) · [checklista iPad](UI-02C-ipad-checklist.md)

## 1. Zmiany

Bez zmian domeny, schematu, kontraktów, silnika, backupu, SW, cache i Vercel.

| Plik | Zakres |
|---|---|
| `app/ui/table.tsx` (nowy) | **UI2-06.** `StageGuide`: 6 etapów (przygotowanie → wpisowe → gra → podliczanie → rozliczenie → kontrola końcowa) z wyróżnionym etapem i jedną „Następną czynnością” wyliczoną z workspace. `ParticipantCards`: karty 6–8 uczestników (status, wkład z zaksięgowanego finansowania, rezerwa). `PlayerActions`: arkusz gracza (dokupienie z solverem, wymiana, zwrot częściowy/pełny, zakończenie udziału bez żetonów) z tymi samymi poleceniami i payloadami. Wyjście bez żetonów ma dwa osobne potwierdzenia (decyzja gracza, zero żetonów) przy tym samym payloadzie. Przy dwóch aktywnych widoczna informacja o standardowym rozliczeniu (routing DEC-581/582 pozostaje w silniku). |
| `app/ui/table.tsx` | **UI2-07.** `Counting`: karta per uczestnik z polami kolorów, legendą „brak: …”/„policzono X”, postępem k z n i sumą policzonych vs w grze. Puste pole = `null` (nie zero). Ten sam `DRAFT_SAVE_COUNTING`. Autosave nie blokuje pól podczas zapisu: zmiana w trakcie trwającego zapisu jest kolejkowana i zapisywana zaraz po nim, bez utraty wpisu i zamykania klawiatury. Rozliczenie dopiero przy komplecie i aktualnej inwentaryzacji, z podaną przyczyną blokady. |
| `app/ui/operations.tsx` | `GamePanel` używa powyższych komponentów. Solver, przydział ręczny, wydania wpisowego, start, podliczanie, inwentaryzacja, powrót do gry, kontrola końcowa i powrót do gotowości bez zmian logiki. Anulowanie w „Więcej akcji” z dotychczasowymi potwierdzeniami i blokadą DEC-580/582. |
| `app/ui/recovery.tsx`, `forms.tsx` | Świeża instrukcja przygotowana z karty przewija się do arkusza UI-02B. Bez zmiany warunków wyświetlania (świeże PREPARED w tym dokumencie). |
| `scripts/build-info.mjs`, `release.json`, `vite.config.ts`, `app/build-info.ts`, `app/ui/about.tsx`, `home.tsx` | **Metadane.** Przy kompilacji do bundla trafiają: etykieta publikacji (`release.json` = `5.0.0-test.4`), środowisko, rodzaj (build/dev), commit (z `POKER_BUILD_COMMIT`, `VERCEL_GIT_COMMIT_SHA` albo `git rev-parse HEAD`; tylko prawdziwy 40-znakowy SHA, inaczej „nieznany”), znacznik zmian lokalnych, data kompilacji (`SOURCE_DATE_EPOCH` albo bieżąca), wersja pakietu. Etykieta pod nazwą w panelu i w mobilnym nagłówku. W Ustawieniach szczegóły z silnikiem 5.0.0, kontraktem v2, schematem 2, pakietem 0.1.0 i ścieżką uruchomionej powłoki. Dane pochodzą z uruchomionego bundla (offline), nie z serwera. `package.json` bez zmian. |

## 2. Mapa kryteriów UI-02C

| Kryterium | Wynik | Dowód |
|---|---|---|
| Prowadzenie przez etapy, widoczny etap i następna czynność | PASS (Chromium) | `ui-02c` B1: asercje etapu i następnej czynności na każdym etapie, od kontroli przed grą do powrotu do gotowości. |
| Optymalizacja dla 6–8 uczestników | PASS (Chromium) | B1: 8 uczestników, karty 4×2 (poziom) i 2×4 (pion). |
| Operacje gracza z jego karty | PASS | B1: dokupienie (solver + arkusz), wymiana, zwrot częściowy, wyjście bez żetonów. |
| Dokupienie, wymiana, zwrot, zakończenie według reguł | PASS | B1 oraz B2: przy dwóch aktywnych wyjście i pełny zwrot dostają odmowę z kierunkiem do rozliczenia, bez zmiany danych. Anulowanie odmówione po zwrocie/wyjściu (B1). |
| Mniej dotknięć bez usuwania zabezpieczeń | PASS | Brak wyboru gracza z listy i przełączania kafelków. Potwierdzenia, checkboxy i bramy bez zmian. Wpisowe: arkusz UI-02B. |
| Postęp podliczania per uczestnik i brakujące dane | PASS | B1: „Policzono 3 z 7”, legenda „brak: Niebieski”. |
| Szkic po restarcie, null ≠ 0 | PASS | B1: reload → wartości wracają, puste pole puste, postęp 3 z 7. |
| Zakaz rozliczenia niekompletnej lub nieuzgodnionej gry | PASS | B1: przycisk wyłączony przy brakach i bez inwentaryzacji, z podaną przyczyną. Silnik nadal wymaga `freshInventory`. |
| Pełna syntetyczna gra 8 graczy z prawidłowym rozliczeniem | PASS | B1: niezależny oracle (wynik = żetony końcowe + zwroty − wpisowe − dokupienia, wyłącznie z wejść testu). Wyniki i wkłady w rewizji gry zgodne co do grosza, suma 0, każda transakcja Wn = Ma. Kontrola końcowa i Historia z 8 wierszami. |
| Podstawowa ścieżka rozgrywki offline | PASS (Chromium) | B1: podliczanie, inwentaryzacja, rozliczenie, kontrola końcowa i powrót do gotowości przy `setOffline(true)`. Restart offline w PWA: `offline.spec`, `update.spec` C3. Na dev serwerze reload offline niemożliwy (brak SW), dlatego reload w B1 online. |
| Ergonomia iPad pion/poziom | PASS (Chromium) / iPad NOT RUN | B1 i C2: 820×1180 i 1180×820 bez poziomego przewijania, zrzuty. 390×844 bez przewijania. Checklista na iPada. |
| Metadane | PASS (Chromium) | C1: etykieta w panelu i mobilnym nagłówku; w Ustawieniach commit równy `git rev-parse HEAD`, silnik, kontrakt, pakiet. `update.spec` C3: po aktualizacji main `3eb9e25` → UI-02C etykieta `5.0.0-test.4` i identyczne szczegóły online, offline i po restarcie. |
| Zabezpieczenia finansowe i recovery | PASS (Chromium) | Silnik bez zmian. Przy wpisowych i operacjach gracza użyto arkusza i potwierdzeń UI-02B; dowody A UI-02B (13 scenariuszy) aktualne. |

## 3. Mapa zmienionych asercji (DEC-589)

| Test | Zmiana | Zachowanie |
|---|---|---|
| `tests/pwa/offline.spec.ts` | przed „Przygotuj anulowanie” otwarcie „Więcej akcji” | Wszystkie asercje S29–S30 bez zmian. |
| `tests/pwa/update.spec.ts` C3 | dodane porównanie metadanych po aktualizacji, offline i po restarcie | Dotychczasowe asercje bez zmian. |
| `tests/browser/game-harness.ts` | opcjonalny wariant `setup(false, { players, reserveCents, stock })` | Domyślne `setup()` identyczne. |

Żadnej asercji nie usunięto. Nowe: `tests/browser/ui-02c.spec.ts` (B1, B2, C1, C2).

## 4. Polecenia

- typecheck, lint: PASS. Build TEST/PROD: PASS (metadane w bundlu TEST i PROD).
- Testy jednostkowe: 190/190 (Node 22, bez `--test-isolation`).
- Playwright przeglądarkowy: pełny zestaw 84 PASS. 8 testów `ui-02b` poprawiono po zmianie znaczników wiersza wydania i powtórzono razem z `ui-02c` i `home.spec`: 17/17.
- PWA: 3 PASS (w tym dwa buildy main `3eb9e25` → UI-02C z `UI02A_BASE_DIR`), 1 SKIP (wymaga zmiennej).
- NOT RUN: fizyczny iPad (checklista), C3 przy publikacji TEST, niezależny przegląd.

## 5. Obserwacje

- O1: build PROD też ma etykietę `5.0.0-test.4` z `release.json`; etykietę PROD ustala się przy autoryzacji PROD.
- O2: build z lokalnymi zmianami pokazuje commit z dopiskiem „+zmiany” (`dirty`). Build CLI bez git i bez `POKER_BUILD_COMMIT` pokazuje „nieznany”.
- O3: data kompilacji sprawia, że kolejne buildy tego samego commita różnią się bajtowo (nowy identyfikator powłoki). Dla powtarzalnych buildów wystarczy ustawić `SOURCE_DATE_EPOCH`.
- O4: link „Przejdź do treści” i niepełna wysokość panelu na zrzutach fullPage w poziomie to zachowanie sprzed etapu (UI-02D).
