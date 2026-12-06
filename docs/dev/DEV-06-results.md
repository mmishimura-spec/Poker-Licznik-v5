# DEV-06 — solver, statystyki i raportowanie

PR #7 kontynuuje `ef4c53c1`. Niezależny oracle F3 i próba Chromium sprawdzają przydział oraz akceptację przez CAS. Współdzielony test STANDARD Restore porównuje księgę, wyniki +500/−500 gr, ranking oraz projekcję eksportu i wykresu między generacjami.

Licznik solvera obciąża wyszukiwanie na granicach kroków, operacje wielosłowowe i przygotowanie hasha. Przekroczony budżet zachowuje jawne ramki i sprawdzany pozostały zapas. Próby AV/SV obejmują granice pracy i pamięci, tożsamość próby, błędną macierz, status, dowód i checkpoint. Raporty sprawdzono w Chromium we wszystkich dziesięciu typach JSON oraz na reprezentatywnym CSV i wydruku. Średnia grupowa dokupień używa tego samego zbioru gier dla obu części ilorazu.

**PARTIAL.** Do zgodności z dokumentem 52 nadal brakuje pełnej ścisłej koperty CheckpointV1, dowodu rozliczenia wszystkich operacji przygotowania/oceny i pomiaru kontrolowanej pamięci. Pozostałe warianty AV/SV oraz pełna zgodność kolumn, metadanych i agregacji raportów/wykresów pozostają otwarte. Benchmarki docelowe należą do G2. [CI PR #7](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/7/checks). Bez merge i publikacji.
