# DEV-04-SIMPLIFY-03 — integracja i odbiór DEV-04

Właściciel odebrał 02C-CLOSE dla `ba0777d10f862f9b4cd4790f74c6828decc524f6`. R01–R05 i R06A zostały zaakceptowane w zakresie DEV-04. R06B pozostaje OPEN. Autoryzowany jest wyłącznie SIMPLIFY-03 na `codex/dev-04` w PR #5.

## Zakres odbioru

- Zweryfikować G01–G12, U01–U05, P01–P08, R01–R05 i R06A na istniejących scenariuszach i współdzielonych asercjach. G09 obejmuje METADATA_ONLY i odmowy wycofanych ścieżek. P08 w DEV-04 obejmuje trwałość i ponowny odczyt dowodów z IndexedDB. Rzeczywisty restore i R06B pozostają w DEV-05.
- Potwierdzić współdziałanie METADATA_ONLY, PLAN_CONFIRMED, CHIP_REDEMPTION, EXITED, EXIT_WITHOUT_CHIPS, standardowego rozliczenia i zleceń AUTO. Sprawdzić niezmienność finansów i zamkniętych faktów, recovery PARTIAL/NONE/UNKNOWN, legalną kompensację i odmowy, wszystkie kolory, restart, retry, abort, CAS, Web Locks, fencing, ROOT/LOCAL oraz znaną i nieznaną pojemność.
- Uruchomić typecheck, lint, testy aplikacyjne i Chromium/IndexedDB, build TEST/PROD, kontrolę katalogu i istniejące CI. Raportować pomiar linii i gałęzi krytycznych domen oraz granice pomiaru. Próg G2 pozostaje osobnym wymaganiem. W zakresie DEV-04 wymagane są zero nierozwiązanych Critical/High oraz SUCCESS wymaganych kontroli CI.
- Zachować DEC-578–583, 19 tabel, 56 poleceń, 86 akcji, 583 decyzje, 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Formalna regresja wyłącznie według dotychczasowej polityki CI. Zakres zmian ograniczyć do integracji i weryfikacji.
- Przekazać właścicielowi raport DEV-04 ze SHA, wynikami scenariuszy, pokryciem, otwartymi GAP, ograniczeniami i rekomendacją. Zachować G1 READY i G2 NOT EVALUATED. Otwarte wymagania DEV-05 obejmują rzeczywisty zapis pliku, readback, awarie, 3+1+2, ochronę kopii końcowej, restore i transfer.

[Macierz wpływu](../docs/traceability/dec-578-impact.json) · [Kontrakt DEC-583](../docs/91-dec-583-redemption-backup-responsibility.md) · [Kryteria DEV-05](DEV-05.md)

Zatrzymać się do odbioru właściciela. Bez rozszerzania funkcjonalności, nowych modeli formalnych, merge, rozpoczęcia DEV-05 i publikacji PROD.
