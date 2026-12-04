# SIMPLIFY-01 — kontrakty i pełna macierz

Pracuj wyłącznie w PR #5 codex/dev-04. DEC-578 B obowiązuje. Przeczytaj AGENTS, decyzję, macierz docs/traceability/dec-578-impact.json i plan docs/85-dec-578-simplification.md. Bez merge, DEV-05, nowych funkcji/tabel/poleceń/akcji/modeli formalnych. Zachowaj historię 735 dowodów, 30 scenariuszy i 17 regresji v4. Raportuj SHA, wyniki, ograniczenia i blokery; zatrzymaj się do odbioru właściciela.

1. Zweryfikuj każdy wiersz macierzy, rozstrzygnij KEEP/RESTRICT/SUPERSEDED/HISTORICAL/BLOCKED z uzasadnieniem i referencją. Dodaj pełną enumerację dokumentów, kodu, fixtures, 735 historycznych wykonań i 244 testów aplikacji według aktualnego stanu. Nie zakładaj zgodności na podstawie regex.
2. Ujednolić aktywne kontrakty i RTM, oznaczyć częściowe zastąpienia bez utraty historii. Rozdzielić aktywny zapis i historyczny odczyt. Zweryfikować rzeczywiste dane v5 przed zmianą schematu; brak potwierdzenia oznacza bloker. Ustalić ścisłe schematy metadanych i odmów, zachować liczniki 19/55/85.
3. Zaktualizować katalog i narzędzia evidence dla 578 decyzji, bez usuwania dowodów. Nie zmieniać kodu biznesowego ani generowanych walidatorów w tym etapie; przygotować dokładny plan zmian schematu i generatora do 02. Jawnie raportować przejściową rozbieżność kontraktu i kodu.
4. Kryteria: 100% wierszy rozstrzygniętych albo jawnie BLOCKED; brak sprzecznych aktywnych norm; mapa każdego testu zmienionego/wyłączonego z zachowanymi asercjami bezpieczeństwa; katalog sprawdzony; raport i odbiór. Nie deklarować PASS przy nierozstrzygniętych zależnościach.
