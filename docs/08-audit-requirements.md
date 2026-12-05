# Audyt
Przed każdym wydaniem PROD niezależny przegląd konkretnego SHA przez recenzenta nieimplementującego zmian. Zakres: reguły finansowe, księga, integralność, CAS, idempotencja, maszyna stanów, backup, migracja, SW/offline, izolacja, prywatność, zależności i testy. Raport: SHA, środowisko, zakres, metoda, dowody, kroki reprodukcji, wpływ, priorytet, zalecenie, status retestu. Krytyczne/wysokie blokują wydanie; pozostałe udokumentowane i zaakceptowane. Wymagane testy 100%, pokrycie finansów >=95%, fizyczne urządzenia i akceptacja użytkownika. Nie deklarować niezależności lub wykonania testów bez dowodu.
Audyt DEC-100–117: pojedynczy zamiar, awarie każdego kroku, brak podwójnego fizycznego przekazania, zero tolerancji, pełne uzgodnienie kolorów, brak obejścia, 95% pokrycia procedur awaryjnych i wszystkie AR.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

Audyt wersji i niezmienności historii, globalnej optymalizacji względem oracle, sprawiedliwości, timeout, 48 CX i 95% pokrycia.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

Audyt statystyk: 20 SI, wszystkie 72 ST, minimum 95% pokrycia linii modułów, zgodność eksportu i UI, korekty bez duplikacji, DEC-199, fizyczne benchmarki.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
Audyt ścisłych schematów, payloadów, V0–V6, domen hashy i bezpiecznego zakończenia długiej gry. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

DEC-281–308: niezależna weryfikacja fixtures i oracle, 100% obowiązkowych przypadków, zakaz automatycznej zmiany oczekiwań. [26](26-reference-test-fixtures.md).


## RTM — DEC-309–328
Zatwierdzone 328 decyzji, 621 scenariuszy bazowych, 19 tabel, 25 modułów logicznych. Zasady RTM: [18](18-requirements-traceability-matrix.md). Szczegółowe mapowanie i luki pozostają otwarte; G1 niezaliczona. Nie rozpoczynać implementacji.


## Aktywna delta DEC-578–582

Docelowe 86 akcji obejmuje jedną CHIP_REDEMPTION_COMMITTED z rozłącznymi dowodami. Zerowe wyjście ma główny NON_PHYSICAL receipt, dodatni ruch zachowuje receipt terminalnego intentu. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
