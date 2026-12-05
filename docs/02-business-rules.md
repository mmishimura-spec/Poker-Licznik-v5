# Reguły biznesowe
BR01: suma środków początkowych + wpłaty - wypłaty - zwroty = salda kasy + aktywna pula. Transfery wewnętrzne nie zmieniają sumy. Żetony nie są dodatkową gotówką.
BR02: stabilne ID gracza; archiwizacja zamiast kasowania historii/sald.
BR03: limit dotyczy tylko otwarcia. Automatycznie użyj środków gracza do limitu; nowe wpłaty i środki przeniesione rozdziel na faktycznie wydane żetony i kasę. Nie zaokrąglaj ani nie gub reszty. Najpierw rezerwa, następnie proponowana dopłata do limitu (DEC-051).
BR04: dokupienie dodatnie, tylko uczestnik, osobna transakcja z czasem i ruchami żetonów, atomowa; brak usuwania do zakończenia gry. Dokupienia z rezerwy dozwolone; samodzielna wpłata do kasy zakazana (DEC-052/053).
BR05: zamrożony zestaw nominałów, brak ujemnego stanu kasetki, wymiana o równej wartości, dokładna dystrybucja. Przy braku żetonów nadwyżka do kasy. Rozbieżność kolorów blokuje rozliczenie nawet przy zgodnej wartości.
BR06: środki nieobecnych pozostają w kasie; przeniesienie nie jest nową wpłatą.
BR07: wypłata dowolna dodatnia liczba groszy do salda; tylko poza przygotowaniem, grą, podliczaniem i korektą; bez wpływu na statystyki.
BR08: suma końcowych wartości żetonów = aktywna pula; wynik gracza = końcowe żetony minus faktyczny wkład do puli. Atomowe rozliczenie.
BR09: anulowanie zwraca przeniesione środki, nowe wpłaty zwracane fizycznie po potwierdzeniu albo pozostawione w kasie; zwrot żetonów, bez osobnego rekordu anulowanej gry i bez statystyk; zachować księgę i ślad audytowy.
BR10: ponowne otwarcie tylko ostatniej zakończonej gry, jeśli brak późniejszych zależnych operacji (wypłata, przeniesienie, rozpoczęcie następnej gry). Zachowaj oryginalną rewizję; korekta robocza, atomowe zastąpienie skutków po walidacji, anulowanie korekty przywraca oryginał. Nie wydawaj fizycznie żetonów ponownie. Zmiana składu i nominałów zakazana. Rozróżniaj korekty ewidencyjne i fizyczne przepływy; procedura odzyskiwania według dokumentów 14 i 19, w tym częściowe przekazanie zgodnie z DEC-100–117.
BR11: blokuj niespójność pieniężną, ujemne saldo/zapas, przepełnienie, duplikaty, stare rewizje, uszkodzoną bazę.
BR12: ostrzeżenia nie zastępują walidacji; przypomnienie backupu.
BR13: restart od ostatniej zatwierdzonej transakcji, rzeczywiste ponowienie operacji, aktualizacje odroczone podczas gry, brak automatycznego resetu.
BR14: historyczna gra i rzeczywista kasa inicjalizowane oddzielnie.
Stany: GOTOWOŚĆ → PRZYGOTOWANIE → GRA W TOKU → PODLICZANIE → ZAKOŃCZONA → GOTOWOŚĆ. KOREKTA z ostatniej zakończonej gry. Anulowanie przygotowania/gry/podliczania; blokada anulowania zakończonej gry. Backup we wszystkich stanach. Przejścia i uprawnienia egzekwowane w domenie, nie tylko UI.
BR15: kontrola rzeczywistej gotówki; niewyjaśniona różnica blokuje operacje finansowe. Nie zmieniaj automatycznie sald.
BR16: historyczna gra bez księgowań; niezweryfikowane wyniki poza rankingiem.
Normatywne szczegóły: [księga](13-financial-ledger-specification.md), [wzorce](15-financial-scenarios.md).

BR17: usunięcie uczestnika po wpisowym przed startem tylko po rozliczeniu środków i żetonów. Powrót z podliczania przed rozliczeniem unieważnia podliczenie, nie księgę. BR18: trwały zamiar przed fizycznym przepływem; niepewność blokuje finanse. Szczegóły [14](14-state-machine-specification.md).

BR19: dodatnie wydanie każdemu przy starcie, częściowe rozdanie po akceptacji; brak rejestracji przekazań w grze. BR20: cztery kategorie zapasu, niezmienne ruchy; różnica kolorów blokuje rozliczenie do pełnego uzgodnienia i wymaga inwentaryzacji przed kolejną grą. Niewyjaśniona różnica blokuje nową grę. BR21: częściowe fizyczne wydanie odzyskać według rzeczywistych ilości lub bezpiecznie dokończyć; niepewność blokuje ruchy i finanse. [17](17-chip-engine-specification.md).

BR22–24: DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED. Kontrola gotówki przed/po grze; zero tolerancji. Jeden aktywny zamiar, trwałe kroki odzyskiwania, brak obejścia.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. START P0–P7, max-min przed sumą; REBUY minimalna liczba przy pełnej wartości; progi miękkie 20%.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

Wynik = końcowa wartość minus faktyczny wkład do puli; ROI z tych samych kwalifikujących się par. Rezerwa, wypłaty i anulowane sesje poza wynikiem. Aktualna rewizja, niezweryfikowane historyczne tylko informacyjnie.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## Aktywna delta DEC-578–582

BR08 należy czytać z DEC-580: wynik uwzględnia wcześniejsze zwroty, a finalne żetony pokrywają pozostałą pulę. BR09 nie dopuszcza anulowania po dodatnim zwrocie lub trwałym wyjściu bez żetonów. Reguły historycznej korekty zastępuje METADATA_ONLY. [Plan R2](dev/DEV-04-CLOSE-R2-results.md)
