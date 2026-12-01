# Regresje v4.7.13
Źródło: wcześniejszy audyt commit 742f0159d0a0aed719b4e03ff9c12b099a42ee1f. Testy do implementacji, nie wykonane.
W2: stara karta odzyskiwania nie nadpisuje nowszej rewizji.
D1: brak klucza rewizji przy istniejących danych nie inicjalizuje pustej bazy.
P2: mieszane wersje SW/HTML nie zastępują działającego offline.
F1: ręczny start blokuje zmianę składu/wpisowego i nieuprawniony transfer rezerwy.
K1: kolizja znormalizowanych nazw nie scala różnych ID.
K2: stan gotowości nie gubi oddzielnej rezerwy.
D2: ponów rzeczywiście powtarza nieudaną operację.
D3: błędny typ salda powoduje jawny błąd, nie pominięcie.
Z1: zamknięcie podczas edycji: zachowanie zatwierdzonych danych i widoczny stan niezapisany.
K3: odtworzenie nie dziedziczy obcego etapu z localStorage.
K4: niespójne powiązanie wypłaty z graczem/kwotą odrzucone.
W1: eksport starej karty nie tworzy nieaktualnej kopii bez ostrzeżenia/blokady.
F2: zgodna wartość przy rozbieżności kolorów nie wystarcza; blokada do pełnego uzgodnienia (DEC-111).
F3: wykonalny trudny przypadek dystrybucji nie jest błędnie uznany za niewykonalny; UI nie blokuje się.
F4: przepełnienie sum odrzucone.
P1: timeout obejmuje ciało odpowiedzi nawigacji.
P3: zawieszony version.json nie blokuje przyszłych kontroli.
Dodatkowo fizyczny iPad: edycja podczas aktualizacji, wymuszone zamknięcie standalone wokół commit. Wszystkie przypadki syntetyczne; szczegółowe fixture odtworzyć z audytu przed implementacją.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

F3: globalny przypadek 50/40/30 gr według 20, timeout nie jest niewykonalnością. F2: wszystkie dynamiczne kolory zgodne przed rozliczeniem.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
NC01–96 i NC-I01–24; wszystkie niewykonane. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

DEC-281–308: referencyjne dane i punkty awarii w [26](26-reference-test-fixtures.md); nie zastępują istniejących scenariuszy.
