# Wzorce księgowań i scenariusze finansowe
Kwoty przykładowe w PLN; w bazie całkowite grosze. C=CASH, R=PLAYER_RESERVE konkretnego gracza, P=GAME_POOL konkretnej gry. Każdy wiersz to zbilansowany wzorzec.
| Operacja | Wn | Ma |
|---|---|---|
| OPENING_BALANCE 50 | C 50 | R 50 |
| BUY_IN 10 | C 10 | P 10 |
| BUY_IN 25, limit 10 | C 25 | P 10, R 15 |
| CARRY_IN 10 | R 10 | P 10 |
| BUY_IN łączone | R 7, C 3 | P 10 |
| REBUY gotówka 20 | C 20 | P 20 |
| REBUY 20, wydanie 15 | C 20 | P 15, R 5 |
| REBUY z rezerwy 10 | R 10 | P 10 |
| RESERVE_TRANSFER niewykorzystane środki 5 | P 5 | R 5 |
| GAME_SETTLEMENT 100 | P 100 | R-A 55, R-B 15, R-C 10, R-D 20 |
| CASH_WITHDRAWAL 30 | R 30 | C 30 |
| REFUND z rezerwy 5 | R 5 | C 5 |
| GAME_CANCELLATION carry 10, nowa wpłata 20 zwrócona | P 30 | R 10, C 20 |
| GAME_CANCELLATION carry 10, nowa wpłata 20 pozostaje | P 30 | R 30 |
| REVERSAL rozliczenia 100 | R-A 60, R-B 40 | P 100 |
| CORRECTION nowe rozliczenie | P 100 | R-A 50, R-B 50 |
Wymiana nominałów o równej wartości: tylko ruchy żetonów, bez księgowania. CASH_DEPOSIT samodzielny zakazany. RESERVE_TRANSFER nie może zastępować wypłaty ani dowolnego wycofania wkładu w trakcie gry.
Anulowanie z nadwyżką: carry 10, wpłata 25, do puli 20 łącznie, do rezerwy 15. Przy zwrocie całej nowej wpłaty Wn P 20 i R 15, Ma R 10 i C 25; przy pozostawieniu Wn P 20, Ma R 20. Rozliczać po źródłach, nie naruszać wcześniejszej rezerwy.
Korekta błędnej wpłaty 30 zamiast 20: po odwróceniu rozliczenia Wn P 30 / Ma C 30, następnie Wn C 20 / Ma P 20, ponowne rozliczenie poprawnej puli. Brak fizycznego zwrotu. Pominięta wpłata: zapis właściwego wkładu bez ponownego pobrania. Faktyczny zwrot 10 z wkładu: po odwróceniu rozliczenia Wn P 10 / Ma C 10, ponowne rozliczenie; potwierdzić fizyczny zwrot. Wszystkie zapisy korekty atomowo, z uzasadnieniem i powiązaniem rewizji. Korekta daty lub ilości bez zmiany wartości nie wymaga zapisów pieniężnych.
Wynik gracza = końcowa wartość żetonów minus faktyczny wkład do puli; suma wyników zero. Przykład wkłady 30/20/40/10, końcowe 55/15/10/20, wyniki +25/-5/-30/+10. Wypłaty nie wpływają na wynik.
Historyczna gra 120 zł i rzeczywista kasa 45 zł: wyłącznie 45 zł księgowane przy otwarciu, historia nie tworzy puli ani gotówki.
Kontrola kasy: księga 350, przeliczone 340, różnica -10; zdarzenie kontrolne i blokada operacji finansowych, bez automatycznej zmiany księgi.

Wzorce częściowej wpłaty/wypłaty, uzupełnienia niedoboru, pominiętych i podwójnych zapisów: 
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).
