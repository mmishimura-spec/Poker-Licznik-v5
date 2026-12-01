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
