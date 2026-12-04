# CLOSE-R3 — Testy i fixtures

Obowiązują DEC-578–581 i docs/85–89, AGENTS.md. Wyłącznie analiza i kontrakty: bez zmian kodu biznesowego, aktywnych schematów, generatora Zod, testów wykonawczych i fixtures. Zachować pełne recovery, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, 244 dotychczasowe testy aplikacji. Bez nowych modeli formalnych; lekka kontrola katalogu, pełne przebiegi tylko wg istniejącego CI. Aktualizować jedną macierz dec-578-impact.json, uzasadnienia per ID, nie deklarować semanticVerified/GAP bez dowodu. Raport z SHA, licznikami przed/po i blokerami. Zatrzymać się do odbioru właściciela; bez następnego etapu, 02/03, DEV-05 i merge.

Po odbiorze R2: 482 katalogowe i 93 fixtures wcześniej BLOCKED. Grupować asercje, per ID KEEP/RESTRICT/HISTORICAL/SUPERSEDED/BLOCKED z referencją do wspólnego dowodu U/P/R; nie tworzyć nowych modeli ani zmieniać prób. Raport docs/dev/DEV-04-CLOSE-R3-results.md.
