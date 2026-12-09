# UI-02C — checklista syntetycznej gry i recovery na fizycznym iPadzie (TEST)

Wyłącznie TEST (`poker-licznik-v5-test.vercel.app`), zainstalowana PWA, dane syntetyczne, **bez rzeczywistych pieniędzy**. Kwoty to umowne żetony i umowna gotówka do przeliczenia na stole. Przed startem pobierz kopię zewnętrzną do Plików. Wynik każdego punktu zapisz jako PASS/FAIL/NOT RUN ze zrzutem ekranu.

Uruchomienie wymaga osobnej zgody na publikację TEST tego buildu. Bilansu otwarcia nie inicjuj wyłącznie w tym celu, jeśli instalacja ma go jeszcze nie mieć (GAP-UI-01 B).

## A. Wersja
1. Pod nazwą aplikacji widać `5.0.0-test.4`. W Ustawieniach → „Wersja aplikacji” są środowisko TEST, commit zgodny z publikacją, data kompilacji, silnik, kontrakt v2 i schemat 2.
2. W trybie samolotowym, po zamknięciu i ponownym uruchomieniu aplikacji, wartości są identyczne.

## B. Gra (pion i poziom)
3. Kontrola gotówki przed grą, potem „Przygotuj grę” z 6–8 uczestnikami. Pasek etapów pokazuje „Przygotowanie” i właściwą następną czynność.
4. Dopłaty → „Zapisz dopłaty i oblicz” → „Akceptuj przydział”. Etap „Wpisowe”, licznik „Wydaj wpisowe: k z n”.
5. Każde wpisowe: „Przygotuj wydanie” → arkusz „Wykonaj czynność fizyczną” → fizyczne wykonanie → checkbox → „Potwierdź wykonanie i zapisz”. Na koniec „Rozpocznij grę”.
6. Z karty uczestnika:
   - dokupienie (gotówka) jednej osoby;
   - wymiana z obiema stronami;
   - częściowy zwrot do rezerwy;
   - zakończenie udziału bez żetonów przy co najmniej 3 aktywnych.
   Karta wycofanego pokazuje „Zakończył udział” bez akcji. „Więcej akcji” → anulowanie jest odmówione.
7. Obróć iPad: pion i poziom bez poziomego przewijania; przyciski kart i arkusza łatwe do trafienia.

## C. Podliczanie i rozliczenie
8. „Rozpocznij podliczanie”. Wpisz kilku uczestników, jedno pole zostaw puste.
9. Zamknij aplikację w przełączniku aplikacji i uruchom ponownie (także w trybie samolotowym). Zapisane liczby wracają, puste pole jest „brak”, nie 0. Postęp jest zgodny, rozliczenie zablokowane.
10. Uzupełnij wszystkich uczestników. Bez inwentaryzacji rozliczenie nadal zablokowane. Wykonaj „Rozpocznij liczenie kolorów” i zapisz zgodne ilości.
11. „Przygotuj rozliczenie zapisanego szkicu” → wykonaj plan → potwierdź.
12. Ręcznie przelicz wynik każdego gracza: żetony końcowe + zwroty − wpisowe − dokupienia. Porównaj z Historią; suma wyników = 0.
13. Kontrola gotówki po grze zgodna z księgą → „Wróć do gotowości”.

## D. Recovery (bez rzeczywistych finansów)
14. Przygotuj dokupienie i zamknij aplikację, zanim potwierdzisz. Po ponownym uruchomieniu arkusz nie pokazuje instrukcji wykonania. W „Uzgodnieniach” zapisz rzeczywisty skutek (np. „Nie wykonano żadnego ruchu”) i rozlicz bez skutku netto.
15. Przygotuj wymianę, wybierz „Skutek nieznany”. Licznik „Uzgodnienia” i blokada są widoczne. Zapisz rzeczywisty skutek i rozlicz.
16. Restore: odtwórz kopię z kroku startowego (STANDARD) na tej samej instalacji. W „Uzgodnieniach” wykonaj kontrole gotówki i kolorów, potem „Aktywuj po kontrolach”. Dane zgodne z kopią.
17. Po każdym kroku 14–16 sprawdź, że w Historii nie ma podwójnego księgowania, a stan Kasetki jest zgodny.

Zgłoś każdy FAIL z numerem kroku, zrzutem i raportem diagnostycznym Web Locks, jeśli dotyczy zapisu.
