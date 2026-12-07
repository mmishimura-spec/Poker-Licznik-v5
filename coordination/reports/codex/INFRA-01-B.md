# INFRA-01-B — Vercel TEST

**DONE · Codex · 2026-12-07 · [Issue #13](https://github.com/mmishimura-spec/Poker-Licznik-v5/issues/13).** Baza `43947ba`, gałąź `codex/infra-01-b`. SHA i kontrole znajdują się w powiązanym PR.

Build Vercel używa wyłącznie TEST i wymaga jawnego kanonicznego `TEST_ORIGIN` HTTPS. Localhost pozostaje domyślny lokalnie. Błędny origin, kolizja z PROD, Preview i próba budowania PROD na Vercel kończą się odmową. Konfiguracja wskazuje `dist/test` i wyłącza automatyczne wdrożenia Git. Bazy, manifest, aktualizacja, recovery i profil PROD zachowują dotychczasowe reguły.

**Dowody.** Typecheck, lint, testy profili, kompilacje TEST lokalna i symulowana Vercel, lokalna PROD oraz walidacja `vercel.json` według schematu Vercel przeszły. Symulowana kompilacja odrzuciła brak originu, wildcard, Preview i PROD. Chromium na lokalnym HTTPS potwierdził izolację IndexedDB i SW, manifest TEST oraz działanie offline. Istniejący test PWA potwierdził aktualizację po osiągnięciu stabilności i zachowanie danych.

**Odbiór.** [Instrukcja właściciela](../../../docs/VERCEL-TEST.md) obejmuje wybór adresu, ustawienia dostępu, publikację zatwierdzonego SHA i RESTORE przy zmianie originu. Vercel i fizyczny iPad pozostają nieweryfikowane. GAP-012 OPEN, G2 NOT EVALUATED. Etap C wymaga osobnej zgody.
