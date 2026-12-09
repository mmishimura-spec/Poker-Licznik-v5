# ARCH-SIMPLIFY-06-R3 / UI-02A — dowody i mapa kryteriów

- Od / do / Issue: Claude Code → ChatGPT (ocena), Codex (niezależny przegląd), właściciel (odbiór) / Issue #20, zależność #13
- Baza: main `e4f4954a31f57a0638c384730dfc2116b5f10ef9` (po merge PR #31). Gałąź `claude/as06-r3-ui-02a`; SHA wyniku w PR.
- Normy: [polecenie R3 w Issue #20](https://github.com/mmishimura-spec/Poker-Licznik-v5/issues/20) · [kryteria](../acceptance/UI-02.md) · [kontrakt V2](../../docs/as06-writer-v2.md) · [AS06-D01–07](../decisions/ARCH-SIMPLIFY-06.md) · [GAP-UI](../decisions/UI-02-GAP.md) · [raport](../reports/claude/ARCH-SIMPLIFY-06-R3.md)

## 1. Zmiany

| Plik | Zakres |
|---|---|
| `app/ui/views.tsx` | Z #25: „Porzuć korektę” przez istniejące `CORRECTION_CANCEL`, wymagane uzasadnienie; draft zwalnia domena. |
| `app/ui/home.tsx` | Nota o aktywnej korekcie. Kafelek „Sprawdź aktualizację” w P, R (także po restore) i G, komunikat „Sprawdzono dostępność aktualizacji.” Świeży odczyt stanu przed każdą czynnością i odmowa `VIEW_STALE` bez wysyłki. Odświeżenie po `visibilitychange`/`pageshow`. Czytelna odmowa przy braku/odmowie Web Locks. Brama aktywacji wymaga Web Locks. Diagnostyka tylko w buildzie TEST. |
| `app/ui/context.ts` (nowy) | Porównanie widoku z trwałym stanem (instalacja, baza, generacja, epoka, status, rewizje biznesowa/recovery, draft, intent); rozpoznanie odmowy locka. |
| `app/ui/lock-diagnostic.ts`, `app/ui/diagnostics.tsx` (nowe) | Diagnostyka TEST Web Locks (sekcja 3). |
| `tests/browser/ui-02a.spec.ts`, `tests/pwa/update.spec.ts` (nowe) | Dowody A/B/C. |

Nie przeniesiono z #25: lease, `expiresAt`, odnowień, timerów, „Włącz zapis”, fencing ani `LEASE_EXPIRED`. Bez zmian silnika, domeny, schematu, kontraktów, backupu 2+1+1, Service Workera, zależności, konfiguracji Vercel i originu.

## 2. Mapa kryteriów UI-02A (V2)

| Kryterium | Wynik | Dowód |
|---|---|---|
| Wielogodzinna gra bez nieplanowanej utraty zapisu | PASS (Chromium) / iPad NOT RUN | ui-02a A1: 3 h kontrolowanego zegara z uśpieniem/wybudzeniem; brak zapisów w tle (rewizja techniczna bez zmian), zapis po 3 h bez ponownego włączania, epoka bez zmian. |
| Brak lease, timerów i przejmowania; świeży kontekst po uśpieniu/restarcie, bez ponawiania czynności fizycznej | PASS (Chromium) | A1 (ROOT bez `lease`/`writerFencingToken`, brak przycisku „Włącz zapis”); A2 (wybudzenie odczytuje nowy stan); A5 (uśpienie 2 h + restart przy PREPARED: plan zachowany, finanse bez zmian, potwierdzenie i księgowanie dokładnie raz). |
| Jedna instancja; serializacja, aktualny ROOT/LOCAL, CAS, receipt, brak podwójnego wykonania; Web Lock bez fallbacku, brak API = odmowa | PASS (Chromium, UI) + istniejące dowody R2 | A2: widok nieaktualny po zapisie innego dokumentu → `VIEW_STALE`, baza bez zmian, brak automatycznego ponowienia. A3: brak `navigator.locks` → jedna czytelna odmowa, baza bez zmian. A4: odmowa locka writer w trakcie czynności → odmowa, baza bez zmian. Silnik (CAS, receipt, cleanup pod lockiem, stale command/worker, mieszana para): `storage.spec`, `game.spec`, `backup*.spec`, `import.spec` bez zmian — 76/76 PASS. |
| Bezpieczne porzucenie korekty | PASS | B1: wymagane uzasadnienie (focus), audyt `CORRECTION_CANCELLED` z powodem, `activeDraftId = null`, nota znika. |
| Usunięcie blokad korekty bez zmian finansowych | PASS | B1: księga, ruchy żetonów, rewizje, kontrole i intenty identyczne; powrót do gotowości i nowa gra. B2 (domena): SESSION_CREATE odrzucony w trakcie korekty, COMMITTED po CORRECTION_CANCEL. |
| Ręczne sprawdzanie aktualizacji także przed bilansem | PASS (Chromium) / iPad NOT RUN | update.spec UI2-03: P (rzeczywisty waiting SW `installed`), R po STANDARD restore. |
| Zakaz aktywacji w niedozwolonym stanie | PASS (Chromium) | UI2-03: przerwane otwarcie → przycisk wyłączony, SW odrzuca nieuprawnione `ACTIVATE_UPDATE` protokołu 2, shell bez zmian; R (recovery) → wyłączony. Aktywna gra: `offline.spec` S29–S30. |
| Zachowanie graczy, definicji i danych po aktualizacji | PASS (Chromium, dwa buildy) / iPad NOT RUN | update.spec C3-analogue: build main `e4f4954` → build R3; 3 graczy, 5 nominałów 1/5/10/25/100; checksum payloadu kopii konfiguracji przed = po (`f18653bb…8805`). Jednorazowe przejście V1→V2: NOT RUN (osobna procedura). |
| Uruchomienie offline po aktualizacji | PASS (Chromium) / iPad NOT RUN | Ten sam test: restart offline, dane zachowane, diagnostyka offline PASS. |
| Odroczony test INFRA-01-C3 | NOT RUN | Wymaga zielonego CI, osobnej zgody na publikację TEST i fizycznego iPada. |

Wspólne: 1 bez zmian reguł, finansów, schematu i kontraktów; 2 recovery bez zmian, intent nie jest powtarzany; 3 offline, izolacja TEST/PROD (diagnostyka nieobecna w `dist/prod`); 4 testy wg ryzyka; 5 jawne NOT RUN; 7 przegląd Codex oczekuje.

## 3. Diagnostyka Web Locks dla fizycznego iPada bez Maca (TEST)

Ustawienia → „Diagnostyka Web Locks (TEST)”. Osobna blokada `poker-licznik-v5-test:diagnostic`, nigdy `:writer`. Narzędzie nie dotyka IndexedDB, OPFS, cache ani finansów. Zapisuje wyłącznie własny rekord w `localStorage`. Kod jest usuwany z buildu PROD (`import.meta.env.MODE === 'test'`).

- „Uruchom test blokad”: dostępność API; dwa żądania exclusive (B czeka, `query()` held=1/pending=1, kolejność A+ → A- → B+); zwolnienie po wyjątku; zwolnienie po przerwaniu (`AbortSignal`), brak wpisu w kolejce. Każdy wynik z siecią (online/offline) i trybem PWA.
- „Przygotuj test restartu”: dokument trzyma blokadę. Po zamknięciu i ponownym uruchomieniu aplikacji nowy dokument musi uzyskać wolną blokadę oraz wykonać i odczytać zapis diagnostyczny.
- „Pobierz raport diagnostyczny”: JSON do Files z SHA-256 na ekranie, do niezależnej weryfikacji.

Procedura na iPadzie po osobnej zgodzie na publikację TEST: test online, test w trybie samolotowym, restart online i restart offline, pobranie raportu. Wynik bez raportu z zainstalowanej PWA pozostaje NOT RUN. Diagnostyka nie zastępuje cutover V1→V2 ani C3.

## 4. Polecenia lokalne

Node 22.23.5 lokalnie (repozytorium 24.x, CI 24). `--test-isolation=none` nieobsługiwane w Node 22, testy jednostkowe uruchomiono bez tej flagi. Chromium: Chrome for Testing 158.

- `npm run typecheck`, `npm run lint` — PASS.
- `node --import tsx --test tests/app/*.test.ts` — 190/190 PASS.
- `playwright test` (pełny zestaw przeglądarkowy) — 76/76 PASS, w tym 8 nowych ui-02a.
- `playwright test -c playwright.pwa.config.ts` z `UI02A_BASE_DIR` = build TEST main `e4f4954` — 3/3 PASS, trzykrotnie. W CI test dwóch buildów jest pomijany bez tej zmiennej.
- `npm run build` — PASS; `dist/prod` bez kodu diagnostyki.

## 5. Obserwacje (bez zmian w tym etapie)

- O1: odmowa `VIEW_STALE` wymaga ręcznego powtórzenia na odświeżonym widoku; to zamierzone (brak ślepego retry).
- O2: przy aktywnej korekcie „Wróć do gotowości” pokazuje ogólny komunikat AUTHORITY_DENIED; nota wskazuje przyczynę. Doprecyzowanie komunikatów w UI-02B/D.
- O3: `CORRECTION_START` ustawia grę jako aktywną; po porzuceniu operator ponownie wybiera „Wróć do gotowości” (zachowanie domeny).
- O4: druga karta tej samej instalacji nie jest blokowana przez UI; serializację zapewnia writer lock, a nieaktualny widok jest odrzucany (A2). Model jednej instancji pozostaje obowiązkiem operatora (DEC-590).

## 6. Niezależny przegląd R3

Rzeczywisty SW V1 (`f7bc012`) nadal serwuje powłokę V1 po pobraniu oczekującego SW V2. W Chromium zamknięcie wszystkich klientów i ponowne wejście online w tym samym profilu uruchamia powłokę V2. Aktywacja SW nie wybiera wtedy cache V2, ponieważ obie bazy pozostają w fizycznej wersji 10. Ustawienia udostępniają diagnostykę przed finansowo pustym cutover. Nie używano komunikatu aktywacji V1 ani nie usuwano danych. W tym stanie dostęp do nowej powłoki zależy od sieci. Próba offline w docelowej powłoce, fizyczny cutover i zachowanie tej samej instalacji iPadOS wymagają osobnego odbioru.

Do powtórzenia testów PWA z lokalnymi buildami TEST: wygeneruj kontrakty i zbuduj TEST na `f7bc012`, `e4f4954` oraz na HEAD PR. Uruchom `UI02A_V1_BASE_DIR=<dist/test V1> UI02A_BASE_DIR=<dist/test V2> npx playwright test -c playwright.pwa.config.ts` z checkoutu HEAD, podając bezwzględne ścieżki do obu oddzielnych buildów bazowych.

[Raport niezależny](../reports/codex/ARCH-SIMPLIFY-06-R3-REVIEW.md).
