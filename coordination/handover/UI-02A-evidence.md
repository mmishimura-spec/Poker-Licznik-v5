# UI-02A — dowody, parametry i obserwacje

- Od / do / Issue: Claude Code → ChatGPT (ocena), Codex (niezależny przegląd), właściciel (odbiór) / Issue #20, zależność #13
- Ref: baza main `36603df` (polecenie UI-02A); SHA wyniku podany w PR i Issue #20.
- Polecenie i raport: [UI-02A](../commands/UI-02A.md) · [raport](../reports/claude/UI-02A.md) · [kryteria](../acceptance/UI-02.md) · [GAP](../decisions/UI-02-GAP.md)
- Autoryzacja właściciela: odbiór i merge oczekują. UI-02B–E nieautoryzowane.

## 1. Reprodukcja przed zmianą (main `36603df`, Chromium, profil izolowany)

| Usterka | Wynik |
|---|---|
| F-01 | Po 11 min kontrolowanego zegara: „Dodaj gracza” → `Brak uprawnienia do zapisu…` (AUTHORITY_DENIED), przycisk „Włącz zapis” niewidoczny (0). Potwierdzona. |
| F-02 | Po „Koryguj datę”: brak przycisku porzucenia (0); „Wróć do gotowości” → AUTHORITY_DENIED. Potwierdzona. |

Skrypt reprodukcji usunięto po naprawie; te same kroki są asercjami regresji w `tests/browser/ui-02a.spec.ts`.

## 2. Zmiany

| Plik | Zakres |
|---|---|
| `app/ui/lease.ts` (nowy) | Czyste funkcje: żywy lease z `expiresAt`, okno odnowienia, porównanie widoku z ROOT, `UiRefusal`. |
| `app/ui/home.tsx` | `hasLease` z `expiresAt`; sprawdzenie co 15 s oraz po `visibilitychange`/`pageshow`/`focus`; odnowienie tylko żywego lease tej karty w widocznym UI; serializacja z poleceniami; świeży ROOT/CAS przed kopertą; brama aktualizacji z `expiresAt`; komunikat wygaśnięcia; nota o aktywnej korekcie; kafelek „Sprawdź aktualizację” w stanach P, R i G. |
| `app/ui/views.tsx` | „Porzuć korektę” przez istniejące `CORRECTION_CANCEL` z wymaganym uzasadnieniem. |
| `tests/app/lease.test.ts`, `tests/browser/ui-02a.spec.ts`, `tests/pwa/update.spec.ts` | Dowody A/B/C. |

Bez zmian domeny, schematu, kontraktów, backupu, zależności, Service Workera, konfiguracji Vercel i originu.

### Parametry lease (GAP-UI-04 B)
- 10 min bez zmian.
- Odnowienie przy ≤2 min pozostałych i >15 s marginesu, sprawdzanie co 15 s, tylko gdy dokument jest widoczny, karta nie wykonuje polecenia i nie ma przejścia.
- Uzasadnienie: około 7 prób przed wygaśnięciem przy aktywnym UI; margines chroni przed odnowieniem już wygasłego lease (które w domenie oznaczałoby nowy fence).
- Wygasłego lub cudzego lease UI nie odnawia; wymagany jest jawny „Włącz zapis”.
- Przed każdą czynnością: oczekiwanie na trwające odnowienie, świeży odczyt, porównanie generacji, epoki, statusu oraz rewizji biznesowej i recovery z widokiem operatora (różnica → REVISION_CONFLICT bez wysyłki), a następnie kontrola `expiresAt` przed budową koperty (LEASE_EXPIRED bez wysyłki).

## 3. Mapa kryteriów UI-02A

| Kryterium | Wynik | Dowód |
|---|---|---|
| Wielogodzinna gra bez nieplanowanej utraty zapisu | PARTIAL | Chromium PASS: 3 h kontrolowanego zegara, fence bez zmian, rewizja biznesowa bez zmian, ≥18 odnowień, zapis po 3 h ([A1](../../tests/browser/ui-02a.spec.ts)). iPadOS (uśpienie, rzeczywiste timery): NOT RUN. |
| Wygaśnięcie bez przeładowania | PASS (Chromium) | A2 ukryta karta: brak odnowienia, baner „wygasł”, jawny „Włącz zapis” → fence +1; A3 wygaśnięcie między renderem a dotknięciem: baza bez zmian. |
| Wyłączność zapisu, brak podwójnego wykonania | PASS (Chromium) | A4: druga karta odrzucona przy żywym lease; pierwsza karta nie przejmuje utraconego lease. A5: wygaśnięcie przy intencie PREPARED → baza bez zmian, potwierdzenie i księgowanie dokładnie raz. Domenowe fencing/CAS/receipt: istniejące `storage.spec.ts` i `game.spec.ts` (DEC-584/589, bez zmian). |
| Bezpieczne porzucenie korekty | PASS | B1: wymagane uzasadnienie (focus walidacji), audyt `CORRECTION_CANCELLED` z powodem, `activeDraftId` = null. |
| Usunięcie blokad bez zmian finansowych | PASS | B1: księga, ruchy żetonów, rewizje gier, kontrole i intenty identyczne; powrót do gotowości i nowa gra po porzuceniu. B2 (domena): SESSION_CREATE AUTHORITY_DENIED w trakcie korekty, COMMITTED po CORRECTION_CANCEL. |
| Ręczne sprawdzanie aktualizacji przed bilansem | PASS (Chromium) | [P1](../../tests/pwa/update.spec.ts): kafelek w P, rzeczywisty waiting SW (`installed`); także w stanie R po STANDARD restore. iPadOS: NOT RUN. |
| Zakaz aktywacji w niedozwolonym stanie | PASS (Chromium) | P1: przerwane otwarcie → „poczeka”, przycisk wyłączony; wygasły lease → wyłączony; SW odrzuca nieuprawnione `ACTIVATE_UPDATE` (`ok:false`), shell bez zmian. Aktywna gra: istniejący `offline.spec.ts`. |
| Zachowanie graczy, definicji i danych po aktualizacji | PARTIAL | Chromium PASS, dwa prawdziwe buildy (źródło 8ca24cb → gałąź UI-02A): 3 graczy, 5 nominałów 1/5/10/25/100, kopia konfiguracji identyczna (SHA-256 przed = po). iPadOS: NOT RUN. |
| Uruchomienie offline po aktualizacji | PARTIAL | Chromium PASS (ten sam test). iPadOS: NOT RUN. |
| Odroczony test INFRA-01-C3 | NOT RUN | Wymaga zielonego CI zatwierdzonego SHA, osobnej zgody na publikację TEST i fizycznego iPada. |

Wspólne: bez zmian reguł, finansów, schematu i kontraktów (1); recovery bez zmian, intent nie jest powtarzany (2); offline i izolacja TEST/PROD bez zmian (3); testy wg ryzyka (4); NOT RUN jawne (5). Kryterium 7 (niezależny przegląd Codex) oczekuje.

## 4. Wykonane polecenia lokalne

Lokalnie Node 22 (repozytorium wymaga 24.x; CI używa 24). `--test-isolation=none` nieobsługiwane w 22, więc testy jednostkowe uruchomiono `node --test` bez tej flagi.
- `npm run typecheck`, `npm run lint` — PASS.
- Testy jednostkowe `tests/app/*.test.ts` — 193/193 PASS (w tym 3 nowe lease).
- Playwright zależne: `home.spec`, `import.spec`, `ui-02a.spec` — 12/12 PASS. Pełny zestaw przeglądarkowy `playwright test`: 75/75 PASS (3,6 min).
- PWA: `offline.spec` + `update.spec` z `UI02A_BASE_DIR` — 3/3 PASS, trzykrotnie.
- CI pomija test dwóch buildów bez `UI02A_BASE_DIR` (test.skip z uzasadnieniem); pozostałe testy PWA biegną w CI.

## 5. Obserwacje i ryzyka (bez zmian w tym etapie)

- **O1 (ryzyko resztkowe):** jeśli urządzenie zostanie uśpione dokładnie w 15-sekundowym marginesie między odczytem a transakcją odnowienia, domena wyda nowy fence. UI wykrywa zmianę fence i wyświetla ostrzeżenie; stare koperty są odrzucane przez fencing/CAS.
- **O2:** widoczna, bezczynna karta utrzymuje lease bez limitu; druga karta czeka do ukrycia lub zamknięcia pierwszej (zgodne z DEC-065).
- **O3 (P3):** przy pierwszej, niekontrolowanej wizycie nowy Worker aktywuje się bez etapu waiting (wybrany shell pozostaje stary); aktywacja z banera w trakcie przejścia może zakończyć się bez zmiany — fail closed. Zachowanie sprzed UI-02A.
- **O4 (P3, wzmocnienie do decyzji):** brama SW przy braku ROOT (przerwany bootstrap przed MAIN) nie sprawdza przejścia LOCAL; UI blokuje aktywację przez `activationSafe`. Zmiana SW poza zakresem.
- **O5:** `CORRECTION_START` ustawia grę jako aktywną; po porzuceniu operator ponownie wybiera „Wróć do gotowości” (zachowanie domeny).
- **O6 (UI-02D):** sprawdzenie aktualizacji pokazuje ogólny komunikat „Zapisano.”.
