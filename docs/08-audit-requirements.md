# Audyt
Przed każdym wydaniem PROD niezależny przegląd konkretnego SHA przez recenzenta nieimplementującego zmian. Zakres: reguły finansowe, księga, integralność, CAS, idempotencja, maszyna stanów, backup, migracja, SW/offline, izolacja, prywatność, zależności i testy. Raport: SHA, środowisko, zakres, metoda, dowody, kroki reprodukcji, wpływ, priorytet, zalecenie, status retestu. Krytyczne/wysokie blokują wydanie; pozostałe udokumentowane i zaakceptowane. Wymagane testy 100%, pokrycie finansów >=95%, fizyczne urządzenia i akceptacja użytkownika. Nie deklarować niezależności lub wykonania testów bez dowodu.
Audyt DEC-100–117: pojedynczy zamiar, awarie każdego kroku, brak podwójnego fizycznego przekazania, zero tolerancji, pełne uzgodnienie kolorów, brak obejścia, 95% pokrycia procedur awaryjnych i wszystkie AR.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

Audyt wersji i niezmienności historii, globalnej optymalizacji względem oracle, sprawiedliwości, timeout, 48 CX i 95% pokrycia.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).
