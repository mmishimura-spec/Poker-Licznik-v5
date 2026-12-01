# Instrukcje Codex
Czytaj README i wszystkie docs przed zmianami. Decyzje zatwierdzone mają pierwszeństwo; sprzeczności i niejasności zgłaszaj użytkownikowi. Nie rozpoczynaj implementacji bez osobnego polecenia. Pracuj etapami, małe PR, testy i przegląd. Nie zmieniaj reguł finansowych samodzielnie. Pieniądze wyłącznie całkowite grosze, kontrola przepełnienia także sum; podwójny zapis, atomowość, idempotencja, CAS. Nie kasuj uszkodzonych danych, nie ukrywaj błędów, nie wyłączaj testów. Oddziel domenę od UI. Zachowaj offline, lokalne dane PROD, izolację TEST, kompatybilność backupów i bezpieczne aktualizacje. Nigdy nie publikuj prawdziwych danych graczy. Minimum 95% pokrycia linii każdego z silników finansowego i żetonów; test regresyjny każdego błędu. Nie oznaczaj niewykonanych testów jako zaliczonych. Dokumentuj migracje schematu. PROD tylko po akceptacji, niezależnym audycie i bez błędów krytycznych/wysokich.
Nie koduj na stałe liczby kolorów; dodawanie kolorów od pierwszego PROD zatwierdzone w DEC-118–136. Czytaj 17.

Czytaj 16. Minimum 95% pokrycia linii także modułu backupu, walidacji i migracji. PROD backup szyfrowany AES-256-GCM, bez chmury; obowiązkowy backup ponownie odczytany i zwalidowany. Nie uruchamiaj migracji bez spełnienia warunków, nie scalaj ksiąg, nie odblokowuj automatycznie wycofanej instalacji.

Czytaj 19. DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED. Jeden aktywny zamiar, zero tolerancji kasowej i wartościowej, brak obejścia blokad, kontrola przed/po grze, minimum 95% pokrycia procedur awaryjnych i wszystkie AR.

Obowiązkowo czytaj docs/20-chip-extensibility-and-optimization.md. DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. P0–P7, wszystkie CX, 95% pokrycia; bez obejścia DEC-111.

Czytaj docs/21-database-integrity-and-data-model.md. DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.
CAS w transakcji, odrębne rewizje, nowa generacja po restore, idempotencja, pełna walidacja przed finansami, wszystkie DI i 95% pokrycia integralności. Bez implementacji bez osobnego polecenia.

Czytaj docs/22-device-transfer-migration-and-restore-protocol.md. DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

Czytaj docs/23-statistics-rankings-and-reporting.md. DEC-187–214: aktualna zatwierdzona rewizja, weryfikacja księgi, ROI z tych samych kwalifikujących się par, archiwalni domyślnie poza rankingiem (DEC-199), anulowane poza statystykami, null zamiast zera, 19 tabel, projekcje w pamięci, aktualność generacji i rewizji, wszystkie ST i SI, minimum 95% linii modułów. Bez implementacji.


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](docs/24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

DEC-245–280: czytaj docs/25-nested-data-contracts-and-validation.md. Zod strict/z.infer, V0–V6, 19 tabel, procenty dziesiętne, dokładne ułamki, 96 NC/24 NC-I, 95% linii i krytyczne gałęzie. Zamknąć otwarte kontrakty przed implementacją.

DEC-281–308: czytaj docs/26-reference-test-fixtures.md. Niezależne oracle, syntetyczne dane TEST, pełne UUID v4, zakaz automatycznej zmiany oczekiwań, 100% obowiązkowych fixtures. Bez implementacji.


## RTM — DEC-309–328
Zatwierdzone 328 decyzji, 621 scenariuszy bazowych, 19 tabel, 25 modułów logicznych. Zasady RTM: [18](docs/18-requirements-traceability-matrix.md). Szczegółowe mapowanie i luki pozostają otwarte; G1 niezaliczona. Nie rozpoczynać implementacji.
