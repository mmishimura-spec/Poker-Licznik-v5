# 26 — Referencyjne zestawy danych testowych

Status: zatwierdzone DEC-281–308. Specyfikacja, nie wykonane testy. DEC-001–280, 19 tabel i DEC-137 pozostają bez zmian. 621 istniejących scenariuszy; fixtures nie zwiększają tej liczby.

## Format i organizacja
tests/fixtures/manifest.json, katalogi initialization, finance, game-lifecycle, chips, solver, corrections, cancellation, recovery, statistics, backup, transfer, migrations, contracts, cryptography, benchmarks, traceability; niezależny tests/oracles. Wyłącznie TEST, bez danych rzeczywistych i bez fixtures w paczce PROD.
JSON: fixtureFormatVersion, fixtureId, fixtureRevision, title, category, classification, schemaVersion, contractVersions, decisionRefs, testRefs, environment, deterministicContext, initialState, steps, expectedFinalState, invariants, oracle. Każdy krok ma sequence, operation, input, expected, w tym efekty uboczne, rewizje, błędy i stan fizyczny. FULL_SNAPSHOT zawiera dokładnie 19 tabel; SCENARIO_SEED rozwijany niezależnie od silnika. GOLDEN, NEGATIVE, RECOVERY, GENERATED. UUID v4 pełne 36 znaków, deterministyczne i bez kolizji; np. 00000000-0000-4000-8000-000000001001 dla A. Zegar 2026-01-15T18:00:00.000Z, Europe/Warsaw; jawne przesunięcia; benchmark monotoniczny.
## Konfiguracja
A/B/C/D/E/F: rezerwy 3000/2000/1000/0/0/0 gr; F archiwalny. CASH 6000, POOL 0, READY, ACTIVE, nextGameNumber 1. Nominały 5/10/20/50/100 gr, po 200 szt., wartość 37000 gr. Limit i wpisowe 1000 gr, profil 20/50/30%, próg 20%.
## RF-FIN-010
Wn dodatnie, Ma ujemne. Kwoty poniżej w zł dla czytelności; JSON w groszach.
| Etap | Wn | Ma | CASH | A | B | C | D | POOL |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Init | CASH 60 | A30 B20 C10 |60|30|20|10|0|0|
| Wpisowe | A10 B10 C10 CASH10 | POOL40 |70|20|10|0|0|40|
| Rebuy A | CASH20 | POOL20 |90|20|10|0|0|60|
| Rebuy B | B10 | POOL10 |90|20|0|0|0|70|
| Rebuy C | CASH15 | POOL10 C5 |105|20|0|5|0|80|
| Settlement | POOL80 | A45 B10 C5 D20 |105|65|10|10|20|0|
| Wypłata | A25 | CASH25 |80|40|10|10|20|0|
Wpisowe: osobne CARRY_IN A/B/C i BUY_IN D. Rebuy C częściowy jawnie zaakceptowany. Wkłady 30/20/20/10, wyniki +15/-10/-15/+10. Ręczny przydział każdego: [10,5,10,6,4] (10 zł); rebuys 20/10/10 szt. 1 zł. W grze [40,20,40,24,56], dostępne [160,180,160,176,144]. Końcowe liczenie A [20,10,20,12,33], B [10,5,10,3,5], C [0,0,0,0,5], D [10,5,10,9,13]. Po zwrocie po 200 każdego koloru. Brak śledzenia transferów między graczami.
## Katalog przypadków
RF-FIN-001–018: rezerwa7+gotówka3→pula10; wpłata25 limit10→rezerwa15; rezerwa30→20; wpłata20 przydział15→rezerwa5 (rebuy); rebuy z rezerwy30→20; wypłata12,37 z20→7,63; nadmierna wypłata; wypłata w przygotowaniu; samodzielna wpłata zabroniona; pełny cykl 010; idempotencja; konflikt payloadu; stara rewizja; stara generacja; abort IDB; 1gr; limit; niezbilansowana księga.
RF-LIFE-001–012: 1/2/12/13 graczy; usunięcie z rozliczeniem; dołączenie w grze zabronione; COUNTING; powrót IN_PROGRESS; rozliczenie zgodne; różnica kolorów blokuje; nowy skład; korekta przy kolejnej aktywnej grze zabroniona.
RF-COR-001: przed wypłatą w FIN-010, pięć żetonów 1 zł z A przypisane B. REVERSAL Wn A45 B10 C5 D20 Ma POOL80; CORRECTION Wn POOL80 Ma A40 B15 C5 D20. CASH105, rezerwy60/15/10/20, wyniki +10/-5/-15/+10. Bez fizycznego ponownego wydania. 002–008: data, anulowanie szkicu, abort, zależna wypłata blokuje, skład/nominały zabronione, błędna wpłata, rzeczywisty zwrot z intent.
RF-CAN-001/002: początkowo CASH10 A10 B0. A carry10 i rebuy gotówką25 (10 do puli,15 rezerwa), B buy-in10. Przed anulowaniem CASH45 A15 POOL30. Zwrot: Wn POOL30 A15 Ma A10 CASH35; końcowo CASH10 A10 B0. Zachowanie: Wn POOL30 Ma A20 B10; CASH45 A35 B10. 003–006: bez finansowania, podczas gry, ponowne użycie numeru z nowymi UUID, wykluczenie statystyk. Zachować księgę/audyt, bez rekordu anulowanej gry.
RF-SOL-001–018: dokładne dane RF01–RF18 z dokumentu 24 są nadrzędne. Oracle pełna enumeracja 2–3 graczy START, 1 REBUY, 1–4 kolory, zapas 0–3, nominały 5–30 gr, cele 1–100 gr; dodatkowo wszystkie RF z 24. Bez współdzielenia heurystyk, odcięć, cache, funkcji celu i walidatora. RF02 d30/40/50 s1/2/1 T80/50: [0,2,0],[0,0,1], P1=1 P2=1 P3=130 P4 max/sum=1 P5=12/5 P6=2, P7 macierz. RF03 12×100gr cele1000/500→800/400. Nie utożsamiać wykonalności z dowodem optimum.
RF-CHIP-001: oczekiwane [20,30,40,20,28], faktyczne [20,30,45,18,28], oba 5000 gr, blokada DEC-111. 002–008: wymiana równa/nierówna, utrata, odnalezienie, wyłączenie w grze, nowa wersja, brak retroaktywnej zmiany.
RF-REC-001: CASH100 rezerwy60 POOL40; pobrano20, wydano12×1 zł. Recovery: dokończenie CASH120/rezerwy60/POOL60; częściowe CASH120/rezerwy68/POOL52; odwrócenie CASH100/rezerwy60/POOL40. 002–012: awaria przed fizycznym, po gotówce, po żetonach, po commit, częściowa wypłata, wymiana, drugi intent, nieznane wykonanie, restore intent, brak bypass, ponowna awaria.
RF-CASH-001: CASH105 fizycznie100, uzupełnienie5 bez zmiany księgi, zachować pierwotną różnicę. 002–008: nadwyżka, 1gr, nominały, suma, brak kontroli, nieznana przyczyna, przerwane uzupełnienie.
RF-STAT-001: I=[10,20,10,30,10,20,10,20], F=[25,10,30,10,15,35,10,30], P=[15,-10,20,-20,5,15,0,10]. 8 gier, 5/2/1, I130 F165 P35, ROI7/26, win5/8, średnia4,375, best20 worst-20, średni wkład16,25, mediana7,5, gross65/30, PF13/6, MDD20, wariancja populacji 165,234375 zł², odchylenie sqrt(wariancji), rolling5=2, serie2/1/1. Wpisowe80, rebuy50, 4 rebuys, średnia12,5, udział50%. Pełne gry wieloosobowe wymagają bilansujących wyników innych graczy. RF-STAT-002 ranking 35/35/10/-80 →1/1/3/4. 003–018: brak gier (licznik zero, niedostępne miary wg 23), brak strat, nieznany wkład, niezweryfikowana historia, korekta, anulowanie, archiwalny, minimum gier, ranking przed rounding, krótkie okno, data, generacja, pseudonimy, CSV injection, BigInt, spójność eksportu.
RF-BK-001: pełne 19 tabel FIN-010 po wypłacie, 6 graczy, 1 gra, CASH8000, rezerwy4000/1000/1000/2000, pula0, 1000 żetonów, brak intent, COMPLETED; restore nowa generacja. 002–020: aktywna gra, intent, hasło, ciphertext, AAD, brak/dodatkowa tabela, FK, księga, starsza kopia, TEST→PROD, wersja, dekompresja, abort, pięć migawek, szkic, motyw, audyt, stara karta.
RF-TR-001: A ACTIVE→TRANSFER_PENDING→RETIRED, B UNASSIGNED→ACTIVATION_PENDING→ACTIVE; epoch7→8, nowa generacja, stały databaseId, CASH8000, fizyczna kontrola. 002–016: podpis, cel, transferId, replay, przed RETIRED, anulowanie przed/po RETIRED, awaria, utrata źródła, gotówka, kolory, restore RETIRED, aktywna gra, receipt, timeout. Brak globalnej gwarancji offline.
RF-MIG-001–012: pole, zagnieżdżenie, indeks, sekwencja, abort etapu, brak backupu, zmiana salda/wyniku, aktywna gra, stary kod, powtórzenie, uszkodzona baza. Porównanie indywidualnych sald, księgi, wyników, wersji żetonów, stanów, intent, FK i audytu. Migracje syntetyczne, nie nowe wersje PROD.
RF-CON-001–020: UUID, string kwoty, ułamek grosza, obce/brakujące pole, null wymagane, null sparse, nominały7/4/10000/10001, typ, wersja, duplikat koloru, brak koloru, ujemny ruch, hash, fencing, requestId, fałszywy dowód. V0–V6.
RF-CRYPTO-001: JCS {"z":3,"a":1,"b":[2,1]}→{"a":1,"b":[2,1],"z":3}. 002 SHA256 abc=ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad. 003 AES256GCM klucz32 i IV12 zerowe, pusty plaintext/AAD, tag530f8afbc74536b9a963b4f1c4cb738b (wyłącznie test). 004–016: PBKDF2, ECDSA, P1363, zmieniony payload, kolejność kluczy/tablic, duplikat JSON, Unicode, domeny, snapshot, intent, UI, audyt. Pełne wektory domenowe do finalizacji po kontraktach.
RF-PWA-001–012: offline, aktualizacja w grze, niepełny cache, mieszane wersje, szkic, druga karta, quota, DATA_INVALID, motyw, mobilny backup, suspend, PROD komputer.
## Benchmarki i generowanie
Profile SMALL/TYPICAL/LARGE/MAXIMUM: gracze 6/30/250/1000, gry10/500/5000/10000, tx100/10000/125000/250000, entries300/30000/500000/1000000, moves500/30000/500000/1000000, audit1000/50000/500000/1000000. Oddzielne profile graniczne jeśli jednoczesne wartości niemożliwe. PCG32 seed1001/2001/3001/4001, solver5001 recovery6001, stream1. Dokładny wariant i mapowanie UUID do finalizacji. 5 rozgrzewek, 30 pomiarów, p50/p95/max, wersje, sprzęt, rozmiar, poprawność. Fizyczne iPadOS/iOS/Android. Obowiązują cele z 22–24; typowy START500ms REBUY200ms, próba5s, cancel200ms, statystyki500ms/5s, backup10s walidacja15s restore30s migracja30s.
## Oracle i awarie
OR-FIN ręczna księga, OR-CHIP bilans kolorów, OR-SOL enumeracja, OR-STAT dokładne agregacje, OR-STATE tablica przejść, OR-REC fizyczne kroki, OR-DB niezależna integralność, OR-CRYPTO niezależne wektory. FP01–12: przed/po intent, częściowe/pełne fizyczne wykonanie, przed/w trakcie tx, po commit, przed UI, backup, restore, migracja, transfer. Dwie karty, stare rewizje/generacje, utrata uprawnień, realny abort i restart.
## Śledzenie i odbiór
Mapowanie wiele-do-wielu w przyszłym dokumencie 18; rodziny FIN/LIFE/COR/CAN, SOL→SV/SOL-I/AV/CX, CHIP→CX, REC/CASH→AR, STAT→ST/SI, BK/TR/MIG→TR/DI, CON/CRYPTO→NC/NC-I/DI/TR, PWA→regresja. Dokładne mapowanie 621 jeszcze nie wykonane. Nowa rewizja przy zmianie danych, niezależna weryfikacja oczekiwań, decyzja DEC przy zmianie reguły, wersja generatora/formatu; bez automatycznego przepisywania oczekiwań. 100% obowiązkowych fixtures, 95% linii i wszystkie krytyczne gałęzie, zero Critical/High, fizyczne testy. Brak implementacji. Pełne JSON, wektory, generator i RTM pozostają do wykonania; wszystkie wartości wymagają niezależnej weryfikacji przed GOLDEN.
## Decyzje
- DEC-281: Klasy fixtures: GOLDEN, NEGATIVE, RECOVERY, GENERATED.
- DEC-282: Dane testowe: wyłącznie syntetyczne, odseparowane od PROD.
- DEC-283: Organizacja: tests/fixtures według domen i niezależny tests/oracles.
- DEC-284: Wersjonowany JSON z metadanymi, krokami i wynikami.
- DEC-285: FULL_SNAPSHOT i SCENARIO_SEED; pełne 19 tabel dla integralności.
- DEC-286: Pełne deterministyczne UUID v4; DEC-137 bez zmian.
- DEC-287: Kontrolowany czas funkcjonalny i monotoniczny zegar benchmarków.
- DEC-288: 6 graczy, 60 zł rezerw, 1000 żetonów w pięciu kolorach.
- DEC-289: RF-FIN-010 jako główny wzorzec finansowy.
- DEC-290: Kontrola każdej operacji i sald pośrednich.
- DEC-291: Ręczny przydział w testach finansowych i bilans kolorów.
- DEC-292: Niezależne korekty i anulowania z kontrolą historii.
- DEC-293: RF01–RF18 i niezależna pełna enumeracja małych przypadków.
- DEC-294: Trzy ścieżki częściowej operacji i trwałe obserwacje.
- DEC-295: Zerowa tolerancja gotówki, bez automatycznej korekty sald.
- DEC-296: 28 KPI, rankingi i dokładne wartości przed zaokrągleniem.
- DEC-297: Pełne migawki 19 tabel, pozytywne i negatywne restore.
- DEC-298: Dwa urządzenia, trwałe etapy, podpisy i blokady aktywacji.
- DEC-299: Syntetyczne migracje i porównanie integralności.
- DEC-300: Fixtures pozytywne i negatywne V0–V6.
- DEC-301: Niezależne wektory standardowe i domenowe.
- DEC-302: SMALL, TYPICAL, LARGE, MAXIMUM i oddzielne profile graniczne.
- DEC-303: Wersjonowany PCG32, jawny seed i stream.
- DEC-304: Osiem niezależnych oracle OR-FIN–OR-CRYPTO.
- DEC-305: FP01–FP12 i współbieżność.
- DEC-306: 12 przypadków PWA offline, cache, aktualizacji, zapisu i mobilnych.
- DEC-307: Mapowanie do 621 scenariuszy w dokumencie 18.
- DEC-308: 100% obowiązkowych fixtures, minimum 95% linii, zero Critical/High, kontrola zmian oczekiwań.


## RTM — DEC-309–328
Zatwierdzone 328 decyzji, 621 scenariuszy bazowych, 19 tabel, 25 modułów logicznych. Zasady RTM: [18](18-requirements-traceability-matrix.md). Szczegółowe mapowanie i luki pozostają otwarte; G1 niezaliczona. Nie rozpoczynać implementacji.
