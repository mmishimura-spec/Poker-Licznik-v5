# DEC-595 — Otwarcie finansowe w pieniądzu

**APPROVED, 2026-12-06.** DEC-594 C1 pozostawia trwałą konfigurację graczy i definicji żetonów w osobnych widokach. Definicje przygotowuje się przed bilansem. W Kasetce ewidencjonuje się fizyczny zapas istniejącą operacją zmiany zapasu z potwierdzeniem planu i recovery.

| Wariant | Początkowa gotówka | Rezerwy | Historia |
| --- | --- | --- | --- |
| Start od zera | 0 zł | 0 zł dla wszystkich | Pusta |
| Jedna historyczna rozgrywka | Suma końcowych bilansów | Końcowy bilans każdego uczestnika, poza składem 0 zł | Gra nr 1 z podaną datą |

Operator wybiera 2–12 różnych uczestników z bazy i podaje łączne wpisowe oraz końcowy bilans każdego z nich. Wynik to końcowy bilans minus wpisowe. Potwierdza w obu wariantach rzeczywistą gotówkę. Różnica choćby grosza blokuje bilans. Obowiązują bieżące limity pieniężne, nieujemne dane wejściowe i całkowite grosze. Wprowadzone wartości historyczne zachowują rzeczywiste deklaracje operatora; nie są bilansowane fikcyjną pozycją.

Nowe żądania OPENING_BALANCE mają `openingMode` ZERO albo HISTORICAL. Walidator ponownie wyprowadza powiązanie rezerw, uczestników i gotówki przed rozpoczęciem przejścia. MAIN atomowo zapisuje wyłącznie bieżące otwarcie księgi, kontrolę gotówki, opcjonalną migawkę historyczną i receipt. Bez ruchu zapasu, pozorowanego liczenia żetonów, transakcji historycznej gry ani wiersza migracji. Audyt MAIN przechowuje wariant. FINAL dla otwarcia pieniężnego zapisuje `chipInventoryId: null`. Wznowienie wykorzystuje ten sam trwały plan albo receipt. Starsze przygotowane polecenie i istniejące kopie zachowują dotychczasowe znaczenie.

Historia i statystyki korzystają z zamrożonej migawki z dowodem ręcznym operatora. Widoczne są znane kwoty wejścia, końca i wyniku. Nieznany podział wpłat, dokupienia, godziny ani żetony pozostają nieznane. RESTORE weryfikuje powiązanie tej migawki, kontroli gotówki i otwarcia księgi wraz z pozostałymi bramami. Backup pozostaje 2+1+1.

## Odbiór TEST

W Ustawieniach zapisz kolor, a w Graczach dodaj trzy osoby. W Kasie wybierz wariant historyczny. Dla dwóch graczy wpisz 7,50 zł i 12,50 zł oraz po 10 zł końcowego bilansu. Wpisz faktyczną gotówkę 19,99 zł i sprawdź odmowę, następnie 20,00 zł i zatwierdź. Sprawdź rezerwy 10/10/0 zł, historię i ranking +2,50/−2,50 zł. Kasetka zaczyna z zerowym zapisem ewidencyjnym. Dodaj rzeczywiście policzone żetony w Kasetce.
