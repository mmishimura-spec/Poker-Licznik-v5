# Architektura
Zatwierdzony Offline First: React, TypeScript, Dexie/IndexedDB, PWA, niezależne silniki biznesowe, bez centralnego serwera. Proponowane Vite, Tailwind/shadcn, Zod, Workbox, Web Worker dla dystrybucji, Recharts. UI → przypadki użycia → domena finansów/gry/żetonów → walidacja i transakcje → IndexedDB. Jawna maszyna stanów. Domena niezależna od React i bazy. Proponowane katalogi src/app, components, domain/{finance,game,chips,players,statistics}, application, infrastructure/{database,backup,migration}, features, workers, pwa; tests/{unit,integration,regression,e2e}. Atomowe transakcje, CAS rewizji, idempotencja, walidacja startowa, brak automatycznej inicjalizacji przy częściowej bazie. SW spójny wersyjnie, poprzedni działający cache, timeout całej odpowiedzi, aktualizacja poza aktywną grą. Brak synchronizacji i telemetrii PROD. Odrębne origin TEST/PROD. Jedno główne urządzenie, ręczny transfer backupem. Wykrywanie mobilności/standalone nie jest twardą granicą bezpieczeństwa.
DEC-062–068: trwałe operationIntents, cashReconciliations, blokada finansów przy niepewności, jedna instancja zapisująca z CAS i komunikacją zmian, autosave przy zmianie. Pobieranie aktualizacji w grze dozwolone, aktywacja odroczona; obowiązkowy backup przed migracją schematu. [14](14-state-machine-specification.md).

DEC-070/081: globalny hybrydowy solver w Web Workerze, 5 s na próbę, anulowanie i ponowienie; timeout nie jest dowodem niewykonalności. Walidacja wyniku w domenie i CAS. Pięć kolorów w konfiguracji początkowej. Wymaganie rozszerzalności zgłoszone przez użytkownika: model i algorytm operują na kolekcji kolorów o trwałych ID, bez zakodowanego wymiaru pięć. DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. Snapshoty historyczne pozostają niezmienne.
[17](17-chip-engine-specification.md).

DEC-083–099: pełny spójny snapshot 19 tabel, szyfrowany backup PROD, lokalny techniczny magazyn 5 snapshotów, walidacja i staging importu, wersjonowane migracje, kontrola generacji instalacji. Brak globalnej blokady urządzeń bez serwera.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

DEC-100–117: trwały pojedynczy aktywny zamiar, sześć statusów, kroki odzyskiwania w ramach zamiaru, blokady domenowe, uzgodnienie gotówki i każdego koloru.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

Solver Worker, globalna optymalizacja, statusy dowodu i timeout według 20, CAS i niezależna walidacja.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

Silnik statystyk niezależny, spójny odczyt, obliczenia w pamięci/Worker, kontrola generacji i rewizji przed publikacją; bez dodatkowych tabel.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
Wspólny contracts, Zod/z.infer, V0–V6, wersjonowane koperty i komunikaty. Szczegóły: [25](25-nested-data-contracts-and-validation.md).
