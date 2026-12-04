# 87 — DEC-579 B2 / wspólny plan DEC-578 i DEC-579

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.

## Kontrakt docelowy
INTENT_CONFIRM oraz RECOVERY_STEP_CONFIRM: ścisła rozłączna alternatywa PLAN_CONFIRMED (observationId, planHash, confirmedByOperator literal true) i istniejące szczegółowe wejście wymagane dla recovery. Zakres ORIGINAL albo konkretny stepId z koperty/polecenia; dla kroku hash wiąże jego niezmienny plannedEffect, intent i tożsamość kroku, nie sam hash planu nadrzędnego. Dokładna domena hasha i kanonizacja do rozstrzygnięcia w 01, bez zmiany istniejącego OPERATION_PLAN. Nie ufać kwotom UI. Odczyt trwałego planu pod aktualną autoryzacją, sprawdzenie hash, CAS, stanu, zakresu i generacji; receipt lookup przed CAS zgodnie z 44. Wygenerować jednoznaczne identyfikatory obserwowanych ruchów, zachować retry i rzeczywisty czas potwierdzenia (nie fabrykować czasu fizycznego). Atomowo utrwalić istniejący pełny PhysicalObservation, audit i receipt; żadnego księgowania przez samą obserwację. Nie scalać P/confirmation/F w jedną transakcję fizyczną. Po restarcie nie wyświetlać instrukcji jako nowego wykonania. Nie przyjmować FULL dla nieznanego lub częściowego skutku; jawne ustalenie rzeczywistych faktów, nie zastępowanie poprzednich obserwacji. RECOVERY_OBSERVE pozostaje szczegółowe. Zachować istniejące ścieżki szczegółowe, jeżeli potrzebne do legalnego recovery; nie tworzyć obejścia przez normalne potwierdzenie. Nie zmieniać trwałych struktur obserwacji, ResolutionEvidence, RecoveryStep ani planu. 

## Macierz zakresu
| Operacja | Potwierdzenie | Zachowane wymagania |
|---|---|---|
| BUY_IN | FULL per uczestnik | plan startowy, rezerwa, gotówka, kolory |
| REBUY CASH/RESERVE | FULL | źródło, właściciel, saldo, brak limitu liczby |
| CASH_WITHDRAWAL | FULL | rezerwa, legalna wypłata |
| GAME_SETTLEMENT | FULL zwrotu | rzeczywiste liczenie graczy, pula i kolory |
| GAME_CANCELLATION / SESSION_PLAYER_REMOVE | FULL gdy fizyczne | REFUND/KEEP, FundingClosure raz |
| CHIP_EXCHANGE | FULL obu kierunków | równa wartość, recovery częściowe |
| CHIP_STOCK_CHANGE | FULL planowanego ruchu | rzeczywista utrata/odnalezienie i legalne koszyki |
| CASH_SHORTAGE_REPLENISH | FULL | brak wzrostu zobowiązań, ponowne liczenie |
| CHIP_CONTROL_RESOLVE | FULL wyłącznie legalnego planu | rzeczywista obserwacja i aktualne liczenie |
| CORRECTION | odmowa fizycznej | DEC-578 METADATA_ONLY |
| CASH_CONTROL_RESOLVE CR08 fizyczne | odmowa | DEC-575 |

## Wspólny CLOSE
CLOSE-01: 579 decyzji, zachować wcześniejsze klasyfikacje tylko po sprawdzeniu zależności; dodać DEC-579 i powiązania do istniejącej macierzy, bez zastępowania DEC-578. CLOSE-02: dokładny diff wejść, zależnych schematów i Zod; trwały model obserwacji bez zmian, zawężenia DEC-578 osobno. CLOSE-03: wspólne dowody U01–05 oraz P01–08, mapować indywidualnie istniejące ID i fixtures; nie mnożyć modeli. CLOSE-04: przejrzeć 13/15/19/25/27/28/38/41/42/44/46–49/58–62/64/77/84–86, dispatcher, physical/recovery/terminal/closures/capacity/revisions, storage/finance, generator i DEV-05/07 zależności. CLOSE-05: pełna macierz, zero nierozstrzygniętych dla PASS, rzeczywiste blokery jawnie, lekki katalog i CI. 841 to poprzedni stan DEC-578, nie docelowy licznik po rozszerzeniu. Nie zmieniać kodu biznesowego, aktywnego schematu, generatora ani testów wykonawczych w 01.

## Kryteria P01–08
P01 dokładna projekcja planu dla legalnych operacji; P02 odmowa obcego intentu/kroku, hasha, starej rewizji/generacji i nieuprawnionego potwierdzenia; P03 brak automatycznego FULL bez deklaracji; P04 przerwanie gotówki/żetonów, częściowe i UNKNOWN zachowują recovery; P05 restart po potwierdzeniu bez powtórzenia fizycznego; P06 retry/lost response/konkurencja bez duplikacji obserwacji, ledger i receipt; P07 niezależny oracle Wn/Ma, właściciele, pula, każdy kolor i kontrole; P08 odtwarzalność trwałych dowodów, rzeczywisty restore w DEV-05, bez przedwczesnego PASS. Współdzielić istniejące S01–30, 17 regresji v4 i U01–05. Zachować 735 historycznych wyników, nie przepisywać historii. Testy formalne tylko według istniejącej metodologii i CI, bez nowych modeli. 

## Kolejność
01-CLOSE wspólny kontrakt i macierz; 02 po odbiorze implementacja obu decyzji; 03 po odbiorze wspólna regresja G01–12. DEV-05 i merge wstrzymane. G2 NOT EVALUATED. Potwierdzenie braku rzeczywistych danych v5 pozostaje, bez automatycznego resetu.
