# ARCH-SIMPLIFY-06-R3-REVIEW

**PARTIAL · PR #32 · Issue #20 · 2026-12-09.** Wejście `0698790c571c2e0be3de0c5d239120dc1b9ab59d`. Wynik na gałęzi `claude/as06-r3-ui-02a`.

- UI odrzuca spóźnione odświeżenia i nieaktualną konfigurację przed bilansem. Sprawdzono odmowy i porzucenie korekty bez zmian finansowych, restart przy PREPARED oraz pojedyncze księgowanie. Bramy i retencja 2+1+1 zachowane.
- Aktualizacja śledzi aktualnego workera i kończy oczekiwanie przy błędzie lub przekroczeniu czasu. Testy P/R/G potwierdzają bramy V2. Dwa buildy V2 zachowały checksum konfiguracji i start offline.
- Diagnostyka ogranicza czas oczekiwania, sprząta kolejkę po odmowie lub timeout, zwalnia lock przy błędzie zapisu znacznika i chroni rozpoczętą próbę przed wyczyszczeniem. Chromium potwierdził restart, rozdzielenie locków, niezmienność IndexedDB i SHA-256 pobranego raportu. PROD bez diagnostyki.
- **V1 → powłoka V2:** Chromium po zamknięciu klientów V1 i ponownym wejściu online otworzył diagnostykę przy obu bazach nadal w V1. Selector V2 pozostawał pusty. Nie wykonano cutover.

**Lokalnie PASS:** 9 celowanych prób Chromium, 4 PWA, typecheck, lint, build TEST/PROD.

**Rekomendacja:** warunkowy odbiór PR #32 jako PARTIAL po CI. Brak wykrytego blokera kodu. Fizyczny iPad, rzeczywisty cutover i INFRA-01-C3 pozostają NOT RUN. G2 NOT EVALUATED. Bez merge i publikacji.
