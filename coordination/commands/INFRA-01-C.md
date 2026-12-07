# INFRA-01-C — uruchomienie i odbiór Vercel TEST
Autor: ChatGPT. Issue #13. Właściciel zatwierdził przygotowanie etapu C i merge PR #17 dnia 2026-12-07. Wykonanie i publikacja wymagają jawnej autoryzacji właściciela. Baza edbdc04de53c5f6b08241bf740307cd27c54fdcb; sprawdź aktualny HEAD, AGENTS.md, README.md, docs/36-home-consolidation.md, docs/VERCEL-TEST.md, coordination/AI-WORKFLOW.md, coordination/decisions/INFRA-01.md i raport B.
## C1 — właściciel: przygotowanie i publikacja
- Wybierz bezpłatny projekt Vercel i jeden stały adres HTTPS TEST; potwierdź dokładny origin oraz zasady dostępu. Wyłącznie dane syntetyczne. Nie przekazuj tokenów agentom ani nie zapisuj ich w repozytorium.
- Ustaw Node 24.x, npm ci, build npm run contracts:generate && npm run build:test, output dist/test, TEST_ORIGIN równy zatwierdzonemu adresowi bez końcowego ukośnika. Potwierdź VERCEL=1, wyłącz automatyczne wdrożenia Git, Preview i analitykę. Cel Vercel Production oznacza tu aplikację TEST, nie PROD.
- Po potwierdzeniu zielonego CI dokładnego zatwierdzonego SHA opublikuj ręcznie wyłącznie artefakt TEST z tego SHA. Jeśli brak CI, dostępu, zgodnej metody publikacji lub zatwierdzonej polityki dostępu, STOP i zgłoś blokadę. Zapisz publiczny adres TEST, SHA i identyfikator wdrożenia w Issue #13 bez sekretów.
## C2 — Codex: weryfikacja techniczna po C1
- Po otrzymaniu adresu i dowodu publikacji sprawdź zgodność SHA i artefaktu, manifest TEST, SW, dokładny origin, dostęp i brak nieautoryzowanych wdrożeń w granicach dostępnych dowodów. Zweryfikuj uruchomienie, syntetyczny zapis, offline, ponowne uruchomienie i trwałość danych w dostępnym środowisku. Odrzucenie obcego originu sprawdź bez publikowania dodatkowego publicznego Preview. Wykorzystaj dowody B i nie powtarzaj pełnej walidacji.
- Bez dostępu do panelu nie deklaruj weryfikacji jego ustawień; wymagaj dowodu właściciela. Bez fizycznego iPada nie deklaruj testu iPadOS. Nie zmieniaj kodu; wykryty problem zgłoś z dowodem.
## C3 — właściciel: odbiór iPadOS
- Safari: otwórz zatwierdzony adres, dodaj PWA do ekranu początkowego, uruchom z ikony. Zapisz syntetyczną konfigurację, zamknij, odłącz sieć, uruchom ponownie i sprawdź dane; przywróć sieć.
- Sprawdź aktualizację po osiągnięciu stabilności i zachowanie danych przy drugiej osobno zatwierdzonej kompilacji, zgodnie z docs/VERCEL-TEST.md. Bez drugiej publikacji oznacz test jako niewykonany. Nie usuwaj istniejących danych. Przy zmianie originu tylko zweryfikowany backup TEST i RESTORE.
## Odbiór
Codex zapisuje coordination/reports/codex/INFRA-01-C.md na osobnej gałęzi/PR (DEC-589), z SHA, URL, dowodami i PASS/FAIL/NOT RUN dla każdego wymagania oraz wynikami właściciela z Issue #13. ChatGPT ocenia; właściciel osobno zatwierdza odbiór i merge. Brak dowodu = brak PASS. GAP-012 pozostaje OPEN do rozstrzygnięcia PROD; G2 NOT EVALUATED.
## STOP
Bez PROD, rzeczywistych danych, transferu, zmian UI/logiki biznesowej, dodatkowych funkcji, automatycznego merge ani rozpoczęcia UI-01. Nie publikuj bez autoryzacji właściciela. Nie obchodź zabezpieczeń ani nie twórz dodatkowej publicznej domeny.
