# Raport INITIAL-ANALYSIS

- Autor / data / Issue: Claude (Claude Code) / 2026-12-07 / #11 (INFRA-02)
- Status: DONE. Analiza była tylko do odczytu.
- Repo / branch / PR / HEAD SHA: mmishimura-spec/Poker-Licznik-v5, gałąź `claude/poker-licznik-status-review-xa0g21`. Analizę wykonano na main `666e574759393eea61fc4eb188f1c471114f09b2`. Obecny main `c74d3d6` dodaje wyłącznie `coordination/`, więc ustalenia pozostają aktualne. Numer PR i HEAD SHA podano w PR i w Issue #11.
- Wykonane zmiany: brak zmian w kodzie, specyfikacji i decyzjach. Ten plik jest jedyną zmianą.
- Dowody i testy:
  - wykonano lokalnie `npm ci`, `contracts:generate` i `vite build --mode test`: PASS;
  - build TEST serwowany pod innym originem niż `localhost:5173` pokazał ekran odmowy (sprawdzone w Chromium);
  - nie uruchamiano pełnej regresji, Playwright ani testów na iPadOS.
- GAP / blokery / odstępstwa:
  - stały origin TEST `localhost:5173` oraz otwarty GAP-012 blokują Vercel TEST;
  - raport przekracza limit 200 słów ze względu na rzeczywiste blokery i pełną treść analizy.
- Rekomendacja odbioru i następny krok (bez autoryzacji): odbiór PR #9, następnie decyzja właściciela w sprawie GAP-012 dla Vercel TEST.

---

# Poker Licznik v5 — raport stanu (przegląd 2026-12-07)

## Kontekst
- Repozytorium: github.com/mmishimura-spec/Poker-Licznik-v5 (jedyne właściwe; starsze „Poker-licznik” nie jest używane).
- Projekt domowy: offline-first PWA, React 19 + TypeScript + Dexie 4 (IndexedDB) + Zod 4, Vite 8, Node 24.x. Jeden operator, jedna aktywna instalacja, podstawowe urządzenie: iPad (iPadOS).
- Środowiska: TEST i PROD rozdzielone (osobny origin, baza IndexedDB, manifest). TEST wyłącznie dane syntetyczne. PROD lokalnie, tylko zainstalowana mobilna PWA.
- Vercel ma służyć WYŁĄCZNIE jako hosting TEST. Produkcja pozostaje niezależna od Vercel.
- Ograniczenia: zachować architekturę, logikę biznesową i zatwierdzone decyzje (DEC-xxx). Nie zaczynać od nowa. Niejasności biznesowe rejestrować jako GAP, nie rozstrzygać samodzielnie. Prace pakietami, PR bez automatycznego merge, odbiór przez właściciela.
- Przegląd był tylko do odczytu: bez zmian w kodzie i dokumentacji, bez commitów i PR.

## 1. Stan implementacji
- Na main scalono DEV-01…DEV-07 (PR #2–#8). Ostatni: PR #8 DEV-07 „interfejs Home Edition i PWA” (scalony 2026-12-06, commit 666e574).
  - DEV-01 fundament i kontrakty Zod; DEV-02 warstwa danych (19 tabel, CAS, Web Locks, fencing, receipt); DEV-03 księga i żetony; DEV-04 cykl gry i recovery; DEV-05 backup/RESTORE/EMERGENCY; DEV-06 solver, statystyki, raporty; DEV-07 UI i PWA.
- Kod w app/ to około 9,6 tys. linii: finance, game, storage, backup, analysis (solver i statystyki w Web Workerach), ui.
- Otwarty PR #9 „DEC-594 C1 i DEC-595 — konfiguracja i bilans otwarcia” (gałąź codex/dec-594, 30 plików, +860/−115, CI zielone, stan clean):
  - gracze i definicje żetonów zapisywane przed bilansem otwarcia;
  - start od zera albo z jedną historyczną rozgrywką;
  - kopia konfiguracji PreOpeningSnapshotV1.
  - Czeka na odbiór właściciela.
- Bramy: G1 READY, G2 NOT EVALUATED, publikacja PROD nieautoryzowana. GAP-001…GAP-014 OPEN, R1.4E PAUSED.
- CI (GitHub Actions):
  - dev-01: typecheck, lint, testy jednostkowe, pokrycie finansów, build;
  - dev-02: Playwright Chromium dla storage/game oraz testy PWA offline;
  - final-05: walidacja specyfikacji.

## 2. Interfejs i nawigacja
- Jeden ekran (app/ui/home.tsx) bez routera i bez URL per widok. 7 sekcji: Rozgrywka, Kasa, Kasetka, Historia, Statystyki, Gracze, Ustawienia.
- Szerokie ekrany: panel nawigacji z boku. Ekrany poniżej 640 px: dolny pasek z 7 przyciskami, z uwzględnieniem safe-area. Jest motyw jasny/ciemny.
- Stany specjalne, które zastępują zwykły widok:
  - pierwsza konfiguracja (Install);
  - dokończenie przerwanej instalacji (ContinueInstallation);
  - przy RECOVERY_PENDING: aktywacja oraz kontrola gotówki i żetonów.
- Elementy globalne:
  - baner trybu odczytu z przyciskiem „Włącz zapis” (lease karty);
  - baner aktualizacji Service Workera, aktywowanej tylko w stabilnym stanie;
  - banery blokad bezpieczeństwa;
  - status Online/Offline.
- Pliki: operations.tsx (gra, kasa, kasetka), recovery.tsx, installation.tsx (instalacja, backup, restore), views.tsx (gracze, historia, statystyki, ustawienia), chart.tsx.
- Słabe strony:
  - Rozgrywka to długa lista kafelków na jednym ekranie, bez prowadzenia krok po kroku przez etapy gry.
  - Recovery pojawia się w trzech sekcjach.
  - 7 przycisków w dolnym pasku jest ciasne na telefonie.
  - Główny plik JS ma 845 KB (jeden blok kodu).
  - Testy UI działają tylko w widoku 820×1180 (iPad).

## 3. Gotowość do publikacji TEST na Vercel
- Build `vite build --mode test` przechodzi lokalnie, wynik w dist/test. Aplikacja jest statyczna, bez backendu.
- BLOKER techniczny:
  - app/environment.ts ustawia origin TEST na stałe na http://localhost:5173.
  - app/main.tsx porównuje window.location.origin z tą wartością dokładnie. Pod innym adresem pokazuje tylko komunikat „Ten adres nie jest skonfigurowany dla środowiska tej kompilacji.”
  - Sprawdzone: build TEST serwowany pod innym adresem pokazuje ten komunikat.
- BLOKER formalny: GAP-012 „Wybór hostingu TEST/PROD” ma status OPEN („TEST hosting przed testami zdalnymi”). docs/10-deployment.md wymienia hosting statyczny HTTPS tylko przykładowo (np. Cloudflare Pages).
- Brak vercel.json i instrukcji wdrożenia.
- Konfiguracja Vercel po decyzji:
  - polecenie kompilacji tylko `npm run contracts:generate && npm run build:test`; nie `npm run build`, bo ten buduje także PROD;
  - katalog wyjściowy dist/test, Node 24.x.
- Ryzyka:
  - wdrożenia podglądowe Vercel mają zmienne adresy, więc przy ścisłej kontroli origin potrzebna jest jedna stała domena TEST;
  - wdrożenie, które Vercel nazywa „production”, musi pozostać środowiskiem TEST aplikacji;
  - nie włączać analityki Vercel; tylko dane syntetyczne.
- Testy Playwright zakładają localhost:5173, więc zmiana konfiguracji origin musi je zachować.

## 4. Proponowana kolejność prac nad interfejsem
1. Odbiór i scalenie PR #9, bo zmienia instalację i nawigację przed bilansem.
2. Decyzja właściciela zamykająca GAP-012 dla TEST (Vercel) i dodanie stałego originu TEST, z zachowaniem localhost dla testów.
3. Prowadzony przepływ Rozgrywki według etapów: Przygotowanie → Gra w toku → Podliczanie → Rozliczona.
4. Jedno miejsce dla recovery ze wskaźnikiem w nawigacji.
5. Mobilny dolny pasek, np. grupa „Więcej” dla Gracze i Ustawienia.
6. Podział kodu (lazy load solvera i statystyk) oraz testy w widoku telefonu.
7. Próby na fizycznym iPadzie, które są częścią G2.

## 5. Blokery i uwagi
- Blokujące Vercel TEST: stały origin localhost:5173 oraz otwarty GAP-012. Oba wymagają decyzji właściciela.
- Niezwiązane z Vercel: G2 NOT EVALUATED, PROD nieautoryzowany, GAP-001…014 OPEN.
- Dokumentacja: README i AGENTS.md mają nieaktualne fragmenty („DEV-06 w PR #7”, liczniki 18/53/83 zamiast 19/56/86). Nie blokuje pracy.

## Pytania do dalszej analizy
1. Jak najbezpieczniej dodać zdalny origin TEST (Vercel) bez osłabienia izolacji TEST/PROD i bez psucia testów na localhost? Przykładowo: lista dozwolonych originów TEST albo origin wstrzykiwany w czasie builda.
2. Czy podglądowe wdrożenia Vercel wyłączyć, czy akceptować na nich ekran odmowy?
3. Jaki układ nawigacji mobilnej i jaki przepływ Rozgrywki zaproponować w ramach istniejących komponentów, bez zmiany logiki domenowej?
