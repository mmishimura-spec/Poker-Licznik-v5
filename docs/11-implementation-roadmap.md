# Plan implementacji
Nie rozpoczynać bez osobnego polecenia. Etapy: 1 fundament i CI; 2 silnik finansowy i testy bilansowe; 3 maszyna stanów i rozgrywka; 4 żetony i kasetka; 5 kasa; 6 historia/statystyki/korekta; 7 inicjalizacja i backup; 8 UI; 9 PWA i aktualizacje; 10 integracja TEST. Każdy etap: uzgodnienie zakresu, implementacja Codex, testy, raport i przegląd, akceptacja przed kolejnym. ChatGPT projektuje i audytuje; Codex implementuje i naprawia; użytkownik zatwierdza i testuje fizyczne urządzenia. Po TEST niezależny audyt i ręczna zgoda PROD. Nie wprowadzać kodu w commicie dokumentacji.

## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

DEC-281–308: przed implementacją zamknąć kontrakty, pełne fixtures, RTM i audyt. [26](26-reference-test-fixtures.md).
