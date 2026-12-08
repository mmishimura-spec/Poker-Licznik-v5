# ARCH-SIMPLIFY-06-R2 — gotowe do niezależnego odbioru

**PARTIAL · Codex · 2026-12-08 · Issue #20.** Baza `f7bc012`. AS06-D01–07 zastosowane w implementacji zapisu V2.

- Usunięto lease, renewal i fencing z aktywnego writera. Zapis, cleanup i przełączenie powłoki wymagają rzeczywistego wspólnego Web Lock. CAS, receipt, fazy fizyczne, recovery i retencja 2+1+1 zachowane.
- V2 odrzuca V1 writer, niezgodny layout i mieszaną parę baz. Jawne przejście TEST zachowuje konfigurację z pliku PRE_OPENING. STANDARD odczytuje pełny obraz V1 jako źródło i zapisuje ROOT V2 po istniejących kontrolach importu. Stare dowody zachowano.
- **PASS lokalnie:** 190 testów aplikacyjnych, ukierunkowany Chromium oraz PWA offline. Przypadki obejmują odmowę bez Web Locks, kolejkę zapisu podczas cleanup, retry receipt, abort, mieszane wersje po przerwaniu, odcięcie V1 oraz odczyt V1. S29/S30 odrzuca starą wiadomość Workera i potwierdza bezpieczną aktywację.
- **NOT RUN:** fizyczny iPad, rzeczywiste przejście właściciela, C3 między wdrożeniami. Wymagają odrębnej autoryzacji i pozostają warunkami odbioru. PR #25 HOLD. G2 NOT EVALUATED, GAP-012 OPEN.

[Kontrakt i procedura odbioru](../../../docs/as06-writer-v2.md)
