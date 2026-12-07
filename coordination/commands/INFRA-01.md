# INFRA-01 — Vercel TEST — etap A
Autor: ChatGPT. Wykonawca: Codex. Issue #13.
Status: PROPOSED; uruchomienie przez właściciela autoryzuje wyłącznie analizę.
Bazowy main: 0e763f277bf0e98c40ac575fffc2e62273a8b09d; przed pracą sprawdź aktualny HEAD.
Przeczytaj AGENTS.md, README.md, docs/36-home-consolidation.md, docs/10-deployment.md, GAP-012, coordination/AI-WORKFLOW.md oraz coordination/reports/claude/INITIAL-ANALYSIS.md.
## Zakres
- Zweryfikuj aktualny kod i ustalenia Claude dotyczące originu i build TEST.
- Zaproponuj konfigurowalny podczas builda, dokładnie dopasowany origin TEST, z zachowaniem localhost dla lokalnych testów. Preferowany jeden stały adres Vercel TEST; adres i wariant wymagają potwierdzenia.
- Zaplanuj konfigurację Vercel budującą wyłącznie TEST, instrukcję dla właściciela, zachowanie izolacji TEST/PROD, osobnych IndexedDB, manifestu, SW i offline-first. Bez wildcard vercel.app. Wyłącznie dane syntetyczne. PROD niezależny od Vercel.
- Wskaż decyzje wymagane do zamknięcia GAP-012 oraz minimalną walidację opartą na ryzyku.
## Odbiór
Plan z konkretnymi plikami, konfiguracją, ryzykami, kryteriami odbioru i otwartymi decyzjami. Zapisz raport w coordination/reports/codex/INFRA-01.md na osobnej gałęzi i PR, powiąż Issue; uwzględnij wcześniejszy BLOCKED raport (f1d41e5). Podaj PR i HEAD SHA. Raport zgodnie z DEC-589.
## STOP
Bez implementacji, zmian kodu, konfiguracji wdrożenia, kontraktów i decyzji biznesowych. Nie zamykaj GAP-012 ani G2. Bez merge i kolejnego zadania. Etap B wymaga odrębnej zgody właściciela.
