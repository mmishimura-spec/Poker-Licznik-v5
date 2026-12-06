# 24 — Szczegółowa specyfikacja solvera

**DEC-591–593:** [aktywny kontrakt 52](52-p1-solver-work-proof-validation.md) zastępuje fragmenty o checkpointach solvera, RESUME, księgowaniu pracy/pamięci i odpowiadających im dowodach. Te fragmenty poniżej są historyczne. Recovery danych pozostaje aktywne.
Status: zatwierdzona DEC-215–244. Implementacja i testy niewykonane.

## Model i cele
START 2–12 graczy, REBUY jeden; 1–12 aktywnych kolorów, unikalne nominały całkowite 5–10000 gr, maks. 100000 szt./kolor. Kwota użytkowa maks. 100000 zł, pula maks. 1000000 zł. Nie zmieniać 19 tabel ani zasad 13/14/19/21/22. DEC-111 obowiązuje.
Dla gracza i, koloru c: d[c] nominał, s[c] dostępny zapas, T[i]>0 cel, x[i,c] nieujemna liczba całkowita. A[i]=sum(d[c]*x[i,c]), U[i]=T[i]-A[i], q[c]=s[c]-sum_i x[i,c].
P0: sum_i x[i,c]<=s[c], 0<A[i]<=T[i], tylko aktywne dostępne kolory, bezpieczna arytmetyka i limity domeny. Brak dodatniego REBUY nie stanowi wydania. START T=min(limit,B+D), carry=min(B,A), cashToPool=A-carry, reserveAfter=B+D-A; solver nie księguje.
P1 maksymalizuj E=1 gdy wszystkie A=T, inaczej 0.
P2 maksymalizuj min_i A[i]/T[i]; dokładne ułamki BigInt, bez pełnego leximin.
P3 maksymalizuj sum A.
P4 minimalizuj kolejno max i sumę odległości par. Gdy A[i]=A[j], D=sum_c abs(x[i,c]-x[j,c])/(2*floor(max(T[i],T[j])/dmin)); gdy różne, D=sum_c abs(d[c]*x[i,c]/A[i]-d[c]*x[j,c]/A[j])/2. dmin najmniejszy aktywny nominał; stały dla wejścia. Maks. 66 par. Porównania dokładne.
P5 minimalizuj H=sum_i sum_g abs(V[i,g]/A[i]-w[g]), gdzie V to wartość grupy. Sortuj nominały rosnąco; trzy grupy o możliwie równych liczbach, reszta najpierw małe potem średnie. Jeden kolor: średni; dwa: mały i duży. Zero zapasu nie zmienia grupy. Domyślnie 20/50/30 wartości; normalizuj udziały niepustych grup, przy sumie zero równo.
P6 minimalizuj Q=sum_c max(0,max(0,L[c]-q[c])-max(0,L[c]-s[c]))/max(1,L[c]). L=ceil(procent*(available+inGame)), domyślnie 20%, lub skonfigurowany próg ilościowy. Wyłączone/brakujące poza podstawą; miękki próg nie blokuje.
P7 sortuj UUID graczy, rotuj o (gameNumber-1) mod n, kolory rosnąco po nominale i UUID; lexmax spłaszczonej macierzy. DEC-143 pozwala ponownie użyć numeru anulowanej sesji, nie ID.
Wektor lexmin(-E,-minRatio,-sumA,maxD,sumD,H,Q,-K), gdzie -K oznacza odwrotny porządek leksykograficzny macierzy. REBUY: maksymalna wartość (pełna jeśli możliwa), minimum liczby sztuk, lexmin zużycia od najmniejszego nominału, Q, P7. Ręczna zmiana podlega P0 i finansom.

## Algorytm
Controller tworzy spójną migawkę; Worker waliduje, redukuje, szuka, ocenia i raportuje. Niezależny walidator poza solverem. Bez obowiązkowego MILP/WASM. H1 fair round robin, H2 profile guided, H3 largest first, H4 scarcity aware, H5 local repair. Zachowuj najlepszy poprawny incumbent. Ogranicz x do min(s,floor(T/d)), efektywny zapas do min(s,sum floor(T/d)); rzeczywisty zapas pozostaje dla P6. NWD dostępnych użytecznych nominałów wyklucza dokładny cel gdy reszta niezerowa; nie dowodzi osiągalności. Pusty zapas obsłużyć oddzielnie. DP ograniczone zapasem, dense/sparse/bitset, rozkład binarny ilości, REBUY minimum sztuk. START nie wolno utożsamiać różnych kombinacji tej samej wartości. DFS Branch & Bound z jawnym stosem, stanem pozostałego zapasu, przydziałów, wartości, następnej decyzji i granic. Kolejność ograniczonych graczy może przyspieszać. Globalna górna granica P2=min(1,sum(s*d)/sum(T)); granice węzła uwzględniają przydział i resztę. Odcinanie wyłącznie poprawnymi granicami lub sprzecznością P0. Cache musi uwzględniać P4–P7, konserwatywne symetrie. Truncation oznacza utratę kompletności, chyba że niezależny dowód wystarcza. Heurystyka nie dowodzi optimum.
## Dowody i statusy
EXACT_OPTIMAL, EXACT_FEASIBLE, PARTIAL_OPTIMAL, PARTIAL_FEASIBLE, INFEASIBLE_PROVEN (brak jakiegokolwiek P0), TIMEOUT_UNKNOWN (brak kandydata i dowodu), CANCELLED, INVALID_INPUT, STALE_RESULT, ERROR. OPTIMAL wymaga dowodu pełnego wektora; pełny kandydat nie dowodzi P4–P7. Częściowy bez dowodu wymaga ostrzeżenia i jawnej akceptacji; nie twierdzić, że dokładny jest niemożliwy. proofType NONE/EXHAUSTIVE/BOUND/CONTRADICTION, searchComplete, exactFeasibility FEASIBLE/INFEASIBLE_PROVEN/UNKNOWN, provenObjectives, nodesVisited, nodesPruned, truncated, terminationReason. Metadane nie są niezależnym certyfikatem. Timeout, awaria, limit pamięci/pracy nie dowodzą niewykonalności. Przy limicie zachowaj zwalidowany incumbent; bez niego nie deklaruj dowodu.
## Budżety i Worker
Jedno zadanie, 5000 ms na próbę, 64 MiB kontrolowanych struktur łącznie z checkpointem do 8 MiB, dense DP 200000 jednostek po NWD, sparse 100000 stanów, cache 100000 wpisów i limit bajtów; 2 mln wersjonowanych jednostek pracy (węzły, DP, kombinacje, ocena, porównania). Bez obiektu na żeton, TypedArray, ograniczone bufory, zwalnialny cache. Nie jest to gwarancja całej sterty JS. Porcje docelowo <=25 ms, oddawanie kolejki zdarzeń, kontrola czasu, niezależny watchdog, terminate; cel anulowania <=200 ms na pierwszym planie, brak gwarancji podczas zawieszenia OS. Bez obowiązkowego SharedArrayBuffer.
SOLVE/CANCEL/RESUME; STARTED/PROGRESS/INCUMBENT/RESULT/CANCELLED/ERROR, requestId i wersja protokołu, postęp maks. 5/s, bez fikcyjnego procentu. Ignoruj stare komunikaty. Checkpoint tylko RAM: hash wejścia, wersja, incumbent, stos, granice, kompletność, strategia i budżet. Kontynuuj lub alternatywna deterministyczna strategia; maks. 3 ręczne próby na niezmienione wejście, każda 5 s; brak automatycznej pętli. Po anulowaniu nie zatwierdzaj wyniku anulowanego zadania. Pełne przeszukanie deterministyczne; budżet czasowy może różnić wyniki między urządzeniami.
## Kontrakty
Wejście: requestId UUID, contractVersion integer, solverVersion string, mode START/REBUY, databaseId/dataGenerationId/installationId UUID, authorityEpoch/businessRevision integer, draftRevision integer|null, sessionId UUID, gameNumber integer, chipSetVersionId UUID, players[{playerId,targetCents}], colors[{colorId,denominationCents,availableCount,workingStockCount,reserveThresholdCount}], profile{smallPercent,mediumPercent,largePercent}, budget{maxTimeMs,maxMemoryBytes,maxWorkUnits}, inputHash SHA256. JCS RFC8785 zgodnie z 22; hash biznesowego wejścia oddzielony od requestId, strategii i budżetu; hash zaakceptowanego planu obejmuje faktyczny przydział. Bez nazw i danych księgi. Maks. 64 KiB wejście i wynik.
Wyjście: requestId,inputHash,solverVersion,status,allocation[{playerId,chips[{colorId,count}],allocatedCents,unallocatedCents}]|null,allocatedValues| null,unallocatedValues|null,remainingStock|null,objectiveVector|null,proof,warnings,metrics,elapsedMs,workUnits,terminationReason,resumeToken|null. Ułamki jako pary ciągów cyfr, bez NaN/Infinity. Dokładne zagnieżdżone schematy i jednostki pracy pozostają do dopracowania.
## Niezależna walidacja AV
- AV-01: requestId.
- AV-02: inputHash.
- AV-03: generacja danych.
- AV-04: rewizja biznesowa i szkicu.
- AV-05: wersja zestawu.
- AV-06: ID graczy.
- AV-07: ID kolorów.
- AV-08: brak duplikatów.
- AV-09: całkowite nieujemne ilości.
- AV-10: zapas.
- AV-11: przeliczenie wartości.
- AV-12: finansowanie.
- AV-13: dodatni START.
- AV-14: reszta.
- AV-15: pozostały zapas.
- AV-16: bezpieczna arytmetyka.
- AV-17: status a przydział.
- AV-18: funkcja celu.
- AV-19: spójność metadanych dowodu.
- AV-20: uprawnienia i blokady.
Walidator nie dowodzi globalnego optimum przez sprawdzenie kandydata. Błąd wyniku blokuje akceptację, bez zmian danych; ręczny fallback tylko przy poprawnych danych, inaczej DATA_INVALID. Podgląd, jawna akceptacja, CAS z fencing zgodnie z 21/22, PREPARED przed fizycznym przekazaniem, potwierdzenie, atomowy commit księgi/ruchów/zamiaru. Zmiana składu, celu, zapasu, profilu, rewizji, generacji lub uprawnień unieważnia wynik; motyw UI nie. Po fizycznym działaniu obowiązuje recovery 19. Brak tabel solverJobs/results/checkpoints; plan w istniejących strukturach. UI pokazuje cel, wydane, różnicę, minimum realizacji, status i ostrzeżenie, ręczne rozdanie/ponowienie.
## Fixtures (grosze)
|ID|Nominały|Zapas|Cele|Oczekiwanie|
|---|---|---|---|---|
|RF01|5,10,20,50,100|100 każdy|1000,1000|dokładne|
|RF02|30,40,50|1,2,1|80,50|40+40 i 50|
|RF03|100|12|1000,500|800,400|
|RF04|50|60|1000 x4|750 x4|
|RF05|5,10|100,100|1003,1003|750,750; brak dokładnego|
|RF06|50|1|50,50|niewykonalne|
|RF07|50|2|25,75|niewykonalne|
|RF08|5,7|20,20|12,12|dokładne|
|RF09|100,200,500|100 każdy|REBUY 2000|4 x500|
|RF10|50,100|10,0|REBUY 300|6 x50|
|RF11|5,10,20,50,100|0 każdy|1000,1000|niewykonalne|
|RF12|10000|12|10000 x12|po jednym|
|RF13|5,6,7|1,1,1|8,8|częściowe|
|RF14|5|100000|1000 x12|dokładne|
|RF15|5,10,20|1,1,1|REBUY 17|15, reszta 2|
|RF16|5,5|10,10|100,100|INVALID_INPUT|
|RF17|5,7,10,20,25,50,100,200,500,1000,2000,10000|100 każdy|1000 x12|dokładny kandydat, nie gwarantowane optimum|
|RF18|jak RF17|100000 każdy|1000 x12|redukcja i pamięć|
Oracle niezależne pełne przeszukanie 1–3 graczy (1 tylko REBUY), 1–4 kolorów, 0–3 szt., cele 1–100, nominały 5–30; porównuj cały wektor, bez współdzielenia odcięć.
## Benchmarki
BM01 typowy START 4–8/5/10 zł p95<=500ms; BM02 REBUY 10–50 zł p95<=200ms; BM03 8/8 p95<=3s; BM04 12/12 <=5s; BM05 100000/kolor <=5s; BM06 nieregularne nominały <=5s; BM07 brak dokładnego <=5s; BM08 anulowanie <=200ms; BM09 wznowienie <=5s; BM10 presja pamięci kontrolowane zakończenie. 5 rozgrzewek, 30 pomiarów/fixture/urządzenie, p50/p95/max, zimne osobno, offline na pierwszym planie, oba motywy, interakcje UI. Starsze i nowsze iPad/iPhone, Android średni 4–6 GB i nowszy, TEST Chromium/WebKit. Konkretne modele do ustalenia. Mierz exact/optimal/feasible/timeout/invalid rate, pamięć, fairness gap, anulowanie. Zero zaakceptowanych niepoprawnych wyników. Cele nie są wynikami pomiarów.
## Niezmienniki SOL-I
- SOL-I01: nieujemne ilości.
- SOL-I02: całkowite ilości.
- SOL-I03: zapas.
- SOL-I04: cel.
- SOL-I05: dodatni START.
- SOL-I06: tylko dostępne kolory.
- SOL-I07: hierarchia P0–P7.
- SOL-I08: dokładne porównania.
- SOL-I09: brak zaokrąglania finansów.
- SOL-I10: timeout nie dowodzi niewykonalności.
- SOL-I11: heurystyka nie dowodzi optimum.
- SOL-I12: jawna utrata kompletności.
- SOL-I13: brak zmian księgi.
- SOL-I14: brak zmian kasetki.
- SOL-I15: brak zatwierdzenia starego wyniku.
- SOL-I16: niezależna walidacja.
- SOL-I17: anulowanie bez zmian biznesowych.
- SOL-I18: ograniczone ponawianie.
- SOL-I19: 19 tabel.
- SOL-I20: blokady finansowe i DEC-111.
## Testy SV
- SV01: minimum 2 START.
- SV02: maksimum 12.
- SV03: 13 odrzucone.
- SV04: 1 kolor.
- SV05: 12 kolorów.
- SV06: 13 kolorów odrzucone.
- SV07: 5 gr.
- SV08: 7 gr.
- SV09: 10000 gr.
- SV10: nominał poza zakresem.
- SV11: duplikat nominału.
- SV12: UUID.
- SV13: ujemny zapas.
- SV14: limit finansowy.
- SV15: dokładne 2.
- SV16: dokładne 12.
- SV17: greedy kontrprzykład.
- SV18: równe częściowe.
- SV19: różne cele.
- SV20: dokładne proporcje.
- SV21: P2 przed P3.
- SV22: P3 przy równym P2.
- SV23: brak dodatniego przydziału.
- SV24: zero zapasu.
- SV25: NWD wyklucza dokładny.
- SV26: NWD nie gwarantuje.
- SV27: ograniczony zapas.
- SV28: reszta.
- SV29: odległość ilościowa.
- SV30: odległość wartościowa.
- SV31: normalizacja.
- SV32: minimum maksimum.
- SV33: minimum sumy.
- SV34: 20/50/30.
- SV35: 5 kolorów.
- SV36: 12 kolorów.
- SV37: 1 kolor.
- SV38: 2 kolory.
- SV39: zerowe udziały.
- SV40: miękki próg.
- SV41: wcześniejszy niedobór.
- SV42: rotacja.
- SV43: min sztuk REBUY.
- SV44: małe nominały REBUY.
- SV45: heurystyka.
- SV46: bounded DP.
- SV47: rozkład binarny.
- SV48: dense.
- SV49: sparse.
- SV50: NWD redukcja.
- SV51: granice B&B.
- SV52: pełne przeszukanie.
- SV53: odcięcia.
- SV54: truncation.
- SV55: EXACT_OPTIMAL.
- SV56: EXACT_FEASIBLE.
- SV57: PARTIAL_OPTIMAL.
- SV58: PARTIAL_FEASIBLE.
- SV59: INFEASIBLE_PROVEN.
- SV60: TIMEOUT_UNKNOWN.
- SV61: 5 sekund.
- SV62: anulowanie 200ms.
- SV63: watchdog.
- SV64: pamięć.
- SV65: jednostki pracy.
- SV66: checkpoint.
- SV67: alternatywna strategia.
- SV68: 3 próby.
- SV69: awaria Workera.
- SV70: zamknięcie aplikacji.
- SV71: stary requestId.
- SV72: rewizja szkicu.
- SV73: restore generacja.
- SV74: utrata uprawnień.
- SV75: przekroczenie zapasu.
- SV76: błędny status.
- SV77: błędna wartość.
- SV78: błędny hash.
- SV79: oracle.
- SV80: property tests.
- SV81: deterministyczność.
- SV82: typowy benchmark.
- SV83: maksymalny benchmark.
- SV84: fizyczne offline.
Właściwości: zwiększenie zapasu nie pogarsza optimum finansowego P1–P3 (leksykograficznie); permutacja wejścia po kanonizacji i nazwy bez wpływu; zero zapasu nowego koloru nie pogarsza optimum finansowego; skalowanie nominałów i celów zachowuje wykonalność w limitach; ponowne przeliczenie celu; oracle; przerwanie bez fałszywych dowodów. Minimum 95% linii i wszystkie krytyczne gałęzie dowodów, odcięć i walidacji. Testy niewykonane.
## Decyzje
- DEC-215: TypeScript Web Worker bez obowiązkowego MILP/WASM.
- DEC-216: Macierz całkowitoliczbowa i P0.
- DEC-217: Leksykograficzne P0–P7.
- DEC-218: Max-min, następnie suma, bez leximin.
- DEC-219: Znormalizowane miary strukturalne, minimum maksimum i sumy.
- DEC-220: Grupy równomierne, reszta małe potem średnie; 1 średni, 2 mały i duży.
- DEC-221: Normalizacja niepustych grup, równy podział przy zerowej sumie.
- DEC-222: Suma bezwzględnych odchyleń udziałów wartości.
- DEC-223: REBUY: wartość, minimum liczby, małe nominały, progi, remis.
- DEC-224: Sprawny zapas dostępny i w grze, ceil.
- DEC-225: Koszt dodatkowego niedoboru.
- DEC-226: H1–H5 deterministyczne, incumbent.
- DEC-227: Dense/sparse/bitset DP i ograniczone kombinacje.
- DEC-228: DFS Branch & Bound, ograniczony cache.
- DEC-229: Jawna utrata kompletności, poprawne dowody.
- DEC-230: 10 statusów i metadane dowodu.
- DEC-231: UUID, rotacja numerem gry, rosnące nominały, lexmax macierzy.
- DEC-232: 64 MiB, checkpoint 8 MiB.
- DEC-233: Dense 200000, sparse/cache 100000 i limit bajtów.
- DEC-234: 2 mln wersjonowanych jednostek pracy.
- DEC-235: Wersjonowane kontrakty, UUID, rewizje, SHA-256, 64 KiB.
- DEC-236: SOLVE/CANCEL/RESUME, postęp maks. 5/s.
- DEC-237: Porcje 25 ms, cel 200 ms, watchdog/terminate.
- DEC-238: Checkpoint w pamięci, alternatywna strategia.
- DEC-239: 3 ręczne próby na niezmienione wejście.
- DEC-240: 20 niezależnych kontroli AV.
- DEC-241: Niezależny oracle i 18 fixtures.
- DEC-242: 10 benchmarków, 30 powtórzeń, p95, fizyczne urządzenia.
- DEC-243: 19 tabel, nietrwałe wyniki i checkpointy.
- DEC-244: 84 SV, 20 SOL-I, 20 AV, 95% linii i krytyczne gałęzie.
## Otwarte przed implementacją
Dokładne zagnieżdżone schematy, jednostki pracy, formalna poprawność granic, urządzenia i pomiary. Nie rozpoczynać implementacji bez polecenia.

## DEC-245–280
DEC-253: procenty dziesiętne 0–100, dokładne ułamki bez float w ceil i porównaniach. Wersjonowane komunikaty i workUnitVersion=1; P0–P7 bez zmian. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

P1-SOLVER: szczegółowe kontrakty wejścia/wyniku, dowodów i komunikatów w [51](51-p1-solver-contracts.md). Projekt workUnitVersion=1 nadal wymaga pełnego rozliczenia kosztów; P0–P7 bez zmian.

P1-SOLVER: [52](52-p1-solver-work-proof-validation.md) — aktualny kontrakt jednostek pracy, dowodów, checkpointu, hash i AV-01–20. Główne kontrakty opracowane; zależności P1-DATA/P1-FINAL i testy nadal otwarte. G1 BLOCKED.

P1-FINAL (2026-12-02): [56](56-p1-final-audit.md) i [macierz przeglądu](traceability/p1-final-review.json). 19/56/86 zinwentaryzowane; FINAL-01–04 pozostają rzeczywistymi blokerami kontraktów. GAP-001/002/011 OPEN, G1 BLOCKED. Bez implementacji.
