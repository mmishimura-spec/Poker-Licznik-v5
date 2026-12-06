# DEV-06 — solver, statystyki i raportowanie

PR #6 scalono z zaakceptowanego HEAD `6820026d` po trzech zielonych kontrolach. Baza DEV-06 to `cf849fe5d59332524368c1571cc4c1ee1f2d860c`.

Dodano solver START/REBUY z Workerem, oceną P0–P7, walidacją kandydatów i ręczną akceptacją przez istniejący CAS szkicu. Dowód F3 łączy niezależną enumerację fizycznych żetonów z próbą Chromium. Projekcje korzystają z aktualnej rewizji, odmawiają przy rozbieżności księgi i sprawdzają generację przed publikacją. Próba STANDARD Restore porównuje wynik +500/−500 gr i ranking w dwóch generacjach. Dodano KPI, serie wykresów oraz CSV, JSON i dane do druku z ochroną prywatności.

**PARTIAL.** Solver rozlicza pracę blokami i szacuje pamięć. Zgodność z dokładnym workUnitVersion=1 i rozliczeniem pamięci według 52 pozostaje do wykazania. Otwarte są również pełna tabela przypadków AV/SV, pokrycie wszystkich wariantów raportów i agregacji oraz benchmarki docelowego urządzenia. Lokalne próby F3 i RESTORE pokrywają reprezentatywne ścieżki. G2 pozostaje NOT EVALUATED, GAP bez zmian. Bez publikacji.
