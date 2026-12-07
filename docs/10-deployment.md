# Wdrożenie

**Aktualny zakres INFRA-D01–D05.** Vercel służy wyłącznie TEST na jednej stałej bezpłatnej domenie z wyłączonymi Preview. Wybór hostingu PROD jest odłożony. Szczegóły etapu B i weryfikacji środowiska zawiera [instrukcja Vercel TEST](VERCEL-TEST.md). Dalszy opis częściowo dokumentuje wcześniejsze warianty.
Jedno repozytorium, proponowane main stabilne i develop TEST. Odrębne origin, manifesty, ikony, bazy i identyfikatory środowiska; TEST tylko dane syntetyczne, blokada importu TEST do PROD. TEST automatycznie po CI; PROD ręcznie po akceptacji dokładnego artefaktu/SHA, audycie i testach. Hosting statyczny HTTPS do wyboru (np. Cloudflare Pages); brak backendu danych. PROD tylko mobilna zainstalowana PWA; kontrola platformy jest ograniczeniem UX, nie zabezpieczeniem kryptograficznym. Aktualizacja atomowego zestawu zasobów, zachowanie poprzedniej działającej wersji, odroczenie podczas gry, obowiązkowy backup przed zmianą schematu, rollback bez utraty danych. Jedno urządzenie autorytatywne, dedykowany transfer szyfrowanym .pokerbackup; nie używać dwóch niezależnych kopii równolegle. Nie publikować teraz.
Pobieranie aktualizacji podczas gry dozwolone, aktywacja wyłącznie w bezpiecznym stanie bez oczekujących operacji. [14](14-state-machine-specification.md).

DEC-083–099: obowiązkowa kopia VERIFIED bieżącego stanu przed migracją, zgodność kodu ze schematem, osobny rollback kodu i danych, brak automatycznego downgrade. Planowany transfer blokuje starą instalację; awaryjny wymaga kontroli fizycznej. Retencja 5 kopii zewnętrznych bez dodatkowych okresów, bez chmury.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

FINAL-03-CLOSE: [62](62-final-03-atomic-write-and-recovery-contracts.md) oraz [63](63-final-03-technical-process-contracts.md) — aktualna macierz i procesy techniczne, jawne blokery semantyki dowodów i nieudanych procesów. GAP-001/002/011 OPEN, G1 BLOCKED; bez implementacji.
