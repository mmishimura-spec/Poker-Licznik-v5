# SUPERSEDED — DEC-578 B

Nie wykonywać. Zastąpione przez tasks/DEV-04-SIMPLIFY-01–03.md. Poniżej zachowana treść historyczna.

# DEV-04-FINAL-A — DF-02

Pracuj wyłącznie w istniejącym PR #5, codex/dev-04. Baza planu e8b1528e6f86e883afa0b66eca48a9e0dcb4291b; przed pracą sprawdź aktualny HEAD. Przeczytaj AGENTS, tasks/DEV-04.md, tasks/DEV-04-FINAL.md, raport DEV-04, aktywny schemat i kontrakty 13/19/48/49/55/60/62/64/77. DEC-575 B, DEC-576 C, DEC-577 B obowiązują. Nie merge, nie DEV-05, nie nowe funkcje. Zachowaj 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, regresję 186 Node +57 Chromium. Zero nowych modeli formalnych. Testy rzeczywistego kodu według ryzyka, wspólne dowody, niezależne oczekiwania, jawnie oznacz symulacje fizyczne. Typecheck/lint/test zmienionego kodu, lekka kontrola katalogu, pełna regresja według CI; nie wyłączaj CI. Dostosuj liczniki decyzji 576->577 minimalnie, bez usuwania historii. Raportuj SHA, polecenia, wyniki, ograniczenia i DF/G status w docs/dev/DEV-04-results.md. Nie zamykaj GAP ani semanticVerified bez dowodu. Osobny commit, zatrzymaj się do odbioru właściciela.

## Zakres
A01 sprawdź baseRevision/hash, CAS, authority, ostatnią grę i brak zależności. A02 wyprowadź różnice z trwałych faktów, nie ufaj UI. A03 zweryfikuj FUNDING_CORRECTION per gracz, źródło, kwota, kolor. A04 wspólny mechanizm odwrócenia bieżącego rozliczenia i błędnych zapisów/ruchów, bez podwójnego odwrócenia, B04/B05. A05 REPLACE nowy fundingId i lineage, KEEP bez zmian, wszystkie poprzedniki dokładnie raz. A06 ponowne rozliczenie, pełny snapshot/hash, D+R=A+E+F, F<=D, A>0, Wn/Ma, CASH=reserve+pool, nieujemne salda, pula zero, każdy kolor dokładnie. A07 atomowy commit z audytem/receipt, brak fikcyjnego fizycznego ruchu. A08 test i raport.

## Odbiór
T-A pełny spójny przykład 10+30+20 -> 10+20+20, drugi gracz, niezależne oczekiwania sald i kolorów; odmowa bez dowodu/stary CAS. Wybierz legalny przypadek bez zmiany CASH netto (np. udokumentowana korekta alokacji i rezerwy), jeśli możliwy; przypadek wymagający zmiany CASH pozostaje zależny od B, nie obchodź blokady. Zachowaj istniejące METADATA_ONLY/RECORD/PHYSICAL. AC-A01–09: wartość, KEEP, lineage, historia, Wn/Ma, pula zero, kolory, brak fikcji, odmowa. Nie implementuj B/C/D ani zmiany schematu DEC-577. Jeżeli nie ma legalnego przypadku dodatniego bez B, raportuj zależność i PARTIAL, nie fałszuj PASS. Zatrzymaj się po A.
