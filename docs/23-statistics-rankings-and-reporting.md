# 23 – Statystyki, rankingi i raporty
Status: DEC-187–214 zatwierdzone. Dokumentacja, nie implementacja.

## 1. Zakres i architektura
Offline, niezależny silnik domenowy bez zapisu księgi. StatisticsRepository, StatisticsValidator, StatisticsEngine, RankingEngine, TrendEngine, StatisticsProjection, StatisticsWorker, ReportEngine, ExportEngine, StatisticsUI. Odczyt players, games, gameParticipants, gameRevisions, ledgerTransactions, ledgerEntries, metadata, auditEvents, settings. Aktualna zatwierdzona migawka currentRevisionId jest źródłem wyników, księga weryfikuje operacyjne wkłady i rozliczenia z uwzględnieniem odwróceń. Nie sumować starych rewizji. Niezgodność operacyjna jest błędem integralności, nie cichym pominięciem. 19 tabel.

## 2. Definicje
B = faktyczny początkowy wkład do puli, R = faktyczne dokupienia do puli, I=B+R, F=końcowa wartość żetonów, P=F-I, ROI=100*P/I dla I>0. Gotówka i rezerwa równoważne jako źródło wkładu. Nadwyżka poza pulą, wypłaty i saldo rezerwy nie są wynikiem. Wpłata 20 zł, wydanie 15 zł, rezerwa 5 zł, koniec 25 zł: P=10 zł, ROI=66,67%. Dla kompletnej gry operacyjnej suma P=0. Przykład wkłady 30/20/10/20 zł, końcowe 55/10/0/15 zł, wyniki +25/-10/-10/-5 zł.

## 3. KPI indywidualne
- KPI-01: Liczba kwalifikujących się gier n.
- KPI-02: Gry zyskowne P>0.
- KPI-03: Gry stratne P<0.
- KPI-04: Gry neutralne P=0.
- KPI-05: Suma B.
- KPI-06: Suma R.
- KPI-07: Suma I.
- KPI-08: Suma F.
- KPI-09: Suma P.
- KPI-10: ROI=100*sum(P)/sum(I) dla tych samych kwalifikujących się gier.
- KPI-11: Średnia P=sum(P)/n.
- KPI-12: WinRate=100*n(P>0)/n, neutralne w mianowniku.
- KPI-13: Max P.
- KPI-14: Min P.
- KPI-15: Średni I.
- KPI-16: Liczba skutecznych dokupień.
- KPI-17: Średnia wartość dokupienia=sum(R)/liczba dokupień.
- KPI-18: Mediana P, dla parzystej liczby średnia dwóch środkowych.
- KPI-19: Najdłuższa seria dodatnia.
- KPI-20: Najdłuższa seria ujemna.
- KPI-21: Aktualna seria tego samego rodzaju.
- KPI-22: Zysk brutto=sum(max(P,0)).
- KPI-23: Strata brutto=sum(max(-P,0)).
- KPI-24: Profit Factor=zysk brutto/strata brutto.
- KPI-25: MDD=max_t(max_{0<=j<=t} S_j-S_t), S_0=0, S_t=sum_{i<=t} P_i.
- KPI-26: Odchylenie populacyjne sqrt(sum((P-średnia)^2)/n).
- KPI-27: Średnia krocząca ostatnich 5 gier, okno konfigurowalne.
- KPI-28: Udział gier z dokupieniem w grach ze znaną informacją o dokupieniu.
Neutralna gra przerywa serię dodatnią i ujemną. Brak mianownika = null; PF bez strat i z zyskiem: opis Brak strat, bez pozycji liczbowej; same zera: niedostępny; same straty: 0. Brak gier: licznik 0, średnie/ekstrema/ROI niedostępne. Jedna gra: odchylenie 0 z informacją o małej próbie. Wskaźniki z niepełnymi danymi mają jawny licznik pokrycia. Nie uśredniać ROI gier. Wszystkie 28 od pierwszego PROD.

## 4. Przykład referencyjny
Wkłady PLN [10,20,10,30,10,20,10,20], końcowe [25,10,30,10,15,35,10,30], P=[15,-10,20,-20,5,15,0,10]. Suma I=130, F=165, P=35, ROI=26,92%, średnia=4,375, mediana=7,5, 5/2/1 gier, win rate=62,5%, zysk brutto=65, strata=30, PF=65/30, MDD=20, średnia ostatnich 5=2, odchylenie=sqrt(165,234375) ≈ 12,85 zł. Skumulowane [0,15,5,25,5,10,25,25,35].

## 5. Rankingi
Finansowy (domyślny), ROI, skuteczność, średni wynik, aktywność, najlepszy wynik, PF skończony. Malejąco. Minimum 1 gra dla wyniku, aktywności i najlepszego wyniku; 5 dla efektywności, konfigurowalne; próg dotyczy gier kwalifikujących się do danego KPI. Remisy 1,1,3; kolejność prezentacji znormalizowana nazwa, UUID. Porównanie dokładnych ilorazów przez BigInt i iloczyny krzyżowe przed zaokrągleniem. Brak syntetycznej oceny umiejętności. DEC-199: archiwalni domyślnie wykluczeni z rankingu, jawny filtr włączenia; historia i profile zachowane, tożsamość UUID. Agregaty całej grupy obejmują pełny skład gier, niezależnie od filtra rankingu.

## 6. KPI grupowe
- GKPI-01: Liczba zakończonych kwalifikujących się gier.
- GKPI-02: Unikalni uczestnicy.
- GKPI-03: Średnia liczba uczestników.
- GKPI-04: Suma B.
- GKPI-05: Suma R.
- GKPI-06: Suma I.
- GKPI-07: Średnia pula.
- GKPI-08: Największa pula.
- GKPI-09: Największy indywidualny zysk.
- GKPI-10: Największa indywidualna strata.
- GKPI-11: Liczba dokupień.
- GKPI-12: Średnia liczba dokupień na grę.
- GKPI-13: Gry miesięcznie.
- GKPI-14: Liczba zweryfikowanych historycznych.
- GKPI-15: Liczba niezweryfikowanych historycznych (informacyjnie).
Pula i finansowanie nie są obrotem gotówkowym. Kontrola sumy P dotyczy pełnego składu gry, nie filtrowanej podgrupy. Nieznane dane nie są zerem.

## 7. Historia, korekty, anulowania
Aktywna projekcja korzysta z jednej bieżącej zatwierdzonej migawki gry COMPLETED. METADATA_ONLY może zmienić przypisanie do okresu według daty, zachowując wyniki i finansowy obraz. Dla gier operacyjnych wynik to finalValue plus suma udowodnionych dodatnich zwrotów minus wkład brutto. Uczestnika EXITED zachować w wyniku z finalValue=0. Wyjście bez żetonów nie tworzy dodatkowego zwrotu. Wkład brutto zachowuje dotychczasowe znaczenie, a wkład netto jest osobną podpisaną wartością. Dane historyczne bez dowodu nie otrzymują imputowanych zwrotów. Anulowane sesje pozostają poza statystykami rozgrywek. [DEC-578–582](dev/DEV-04-CLOSE-R2-results.md)

Poprzedni opis finansowej korekty, wyłącznie historyczny:

> Tylko COMPLETED i aktualna zatwierdzona rewizja; szkic korekty, anulowanie szkicu i nieudany commit bez wpływu. Po atomowym zatwierdzeniu zastąpić wynik i przeliczyć datę, wkład, dokupienia, końcowe wartości; nie doliczać drugiej gry. Przykład 8 gier, 130 zł wkładu, +35 zmienione na +30: ROI 23,08%, nadal 8 gier. Anulowana sesja nie ma trwałego games, wykluczona z gier i dokupień statystycznych, pozostaje w audycie i raportach operacyjnych kasy. Numer ponownie używany, UUID nie.

## 8. Dane historyczne
Jednorazowa ręczna inicjalizacja zgodnie z 06, bez księgowań historycznych. Wynik zweryfikowany zgodnie z zatwierdzoną definicją otwarcia/zamknięcia; nie fabrykować wkładu, dokupień, nominałów ani przepływów. COMPLETE / RESULT_ONLY / UNVERIFIED to wyliczane klasy kompletności; kwalifikacja per KPI. Zweryfikowany wynik w rankingu finansowym, liczbie gier, średniej i win rate; niezweryfikowany wyłącznie informacyjnie. ROI tylko gdy potwierdzony całkowity wkład, wykluczyć parę P/I razem. Przykład historyczne +30 bez wkładu, operacyjne +10/-5 przy 20/30 zł: suma +35, ROI 10% z 2/3 gier. Null zamiast zera. Kontrakt potwierdzania znaczenia historycznego otwarcia pozostaje otwarty.

## 9. Wykresy
- CH-01: Skumulowany wynik – liniowy.
- CH-02: Wynik pojedynczych gier – słupkowy.
- CH-03: Wynik miesięczny – słupkowy.
- CH-04: Skumulowany ROI – liniowy.
- CH-05: Średnia krocząca – liniowy.
- CH-06: Porównanie graczy – poziomy słupkowy.
- CH-07: Zyskowne/stratne/neutralne – pierścieniowy.
- CH-08: Wpisowe i dokupienia – skumulowany słupkowy.
- CH-09: Pula kolejnych gier – liniowy.
- CH-10: Aktywność miesięczna – słupkowy.
- CH-11: Obsunięcie – liniowy.
- CH-12: Porównanie trendów – wieloseryjny.
Agregacja gra/miesiąc/kwartał/rok; max 6 porównywanych graczy, max 1000 punktów prezentacyjnych na serię (redukcja nie zmienia raportu). Okres bez gier: brak wyniku okresowego, kumulacja bez zmian; neutralna gra to zero. Kolejność gameDate, gameNumber, UUID. Bez prognoz wygranych.

## 10. Filtry i daty
Cała historia, miesiąc, ostatnie 30/90/365 dni, rok, własny zakres włącznie; gracze, status, pochodzenie, weryfikacja, wynik, dokupienia, wkład, liczba uczestników 2–12, korekty. Oficjalny ranking tylko jawne filtry okresu, graczy/statusu, pochodzenia i minimum gier; brak selekcji wyłącznie wygranych. gameDate jest datą biznesową, techniczne timestampy do audytu. Europe/Warsaw domyślnie, konfigurowalne; nie przesuwać zapisanej daty gry.

## 11. UI
Przegląd, Rankingi, Gracze, Trendy, Raporty, szczegóły w Historii. Poker Premium, jasny/ciemny, tablet dwukolumnowy, telefon jednokolumnowy; znaki plus/minus i tekst niezależnie od koloru. Profil: wynik, ROI, wkład, win rate, historia, najlepszy/najgorszy wynik, rozszerzone KPI w sekcji szczegółowej. Saldo rezerwy osobno w Kasie. Domyślny filtr rankingu aktywni (DEC-199), archiwalni dostępni na żądanie.

## 12. Raporty
- REP-01: Podsumowanie grupy.
- REP-02: Ranking finansowy.
- REP-03: Raport indywidualny.
- REP-04: Historia gier.
- REP-05: Miesięczny.
- REP-06: Roczny.
- REP-07: Porównanie graczy.
- REP-08: Dokupienia.
- REP-09: Korekty.
- REP-10: Kompletność danych.
CSV, JSON i widok do druku od pierwszego PROD; XLSX później. CSV UTF-8 BOM, średnik, przecinek dziesiętny, YYYY-MM-DD, PLN, CRLF, polskie nagłówki, null jako puste pole, prawidłowe cytowanie separatorów/cudzysłowów/nowych linii, neutralizacja formuł w polach tekstowych (nie zmieniać liczb ujemnych). JSON format POKER_LICZNIK_STATISTICS, formatVersion, statisticsDefinitionVersion, reportType, currency, businessRevision, dataGenerationId, filters, players: playerId, displayName, gamesPlayed, totalInvestmentCents, netProfitCents, roiEligibleGames, roiNumeratorCents, roiDenominatorCents. Brak NaN/Infinity. Raport nie jest backupem i nie podlega importowi jako backup. Jawne pliki, ostrzeżenie o danych finansowych, pełny lub pseudonimy z usunięciem trwałych ID i zbędnych metadanych; nie gwarantować anonimowości. Raport kasy odrębny.

## 13. Projekcje
GameResultProjection, PlayerGameProjection, PlayerStatisticsProjection, GroupStatisticsProjection, RankingProjection, TimeSeriesProjection, ReportProjection, DataCompletenessProjection. W pamięci, bez tabel i trwałego cache. PlayerGameProjection: gameId/sessionId/revisionId/playerId UUID, gameDate, origin, verificationStatus, initialInvestmentCents/rebuyInvestmentCents/totalInvestmentCents/rebuyCount integer lub null, finalValueCents/netProfitCents integer dla zweryfikowanych wyników, roiEligible/isCorrected boolean. Niezweryfikowane tylko informacyjnie, brak fabrykowania wartości. Kontrakt zagnieżdżonej migawki do dopracowania.

## 14. Aktualność i współbieżność
Klucz dataGenerationId, businessRevision, statisticsDefinitionVersion, statisticsSettingsHash, filterHash. Spójny odczyt w jednej transakcji, obliczenia poza nią, sprawdzenie klucza przed publikacją/eksportem; odrzucić stary wynik. Restore/migracja/transfer pełna odbudowa; commit gry/korekty, zmiana nazwy/statusu/filtra aktualizuje projekcję. Szkic, wypłata, motyw, weryfikacja backupu nie zmieniają wyniku. Dopuszczalne pełne przeliczenie po każdej rewizji biznesowej.

## 15. Arytmetyka
Całkowite grosze, bezpieczne sumy, BigInt pośrednio, dokładne ilorazy do rankingu, zaokrąglenie dopiero przy prezentacji (2 miejsca kwot i procentów). Null przy braku mianownika. Ujemny wkład i ROI poniżej -100% dla kompletnej standardowej gry to błąd. Dokładna reprezentacja lub kontrolowany błąd przy przekroczeniu zakresu; kontrakt serializacji dużych agregatów do dopracowania.

## 16. Niezmienniki
- SI-01: Jedna gra liczona raz.
- SI-02: Tylko aktualna zatwierdzona rewizja.
- SI-03: Szkic bez wpływu.
- SI-04: Anulowana sesja bez wpływu.
- SI-05: Suma wyników gry operacyjnej zero.
- SI-06: Wynik = wartość końcowa minus wkład.
- SI-07: Wypłata nie zmienia wyniku.
- SI-08: Rezerwa nie jest zyskiem.
- SI-09: Niezweryfikowane poza rankingiem.
- SI-10: Null nie jest zerem.
- SI-11: Tożsamość UUID.
- SI-12: Projekcja nie modyfikuje księgi.
- SI-13: Stara generacja nie publikuje.
- SI-14: Eksport zgodny z projekcją UI.
- SI-15: Projekcje odbudowywalne.
- SI-16: Brak zaokrąglania przed agregacją.
- SI-17: ROI tylko kwalifikujące się pary.
- SI-18: Brak dodatkowych tabel.
- SI-19: Filtry nie zmieniają źródeł.
- SI-20: Brak prognoz wygranych.

## 17. Testy
- ST01: Wynik dodatni.
- ST02: Wynik ujemny.
- ST03: Wynik neutralny.
- ST04: Wpisowe bez dokupień.
- ST05: Wpisowe z wieloma dokupieniami.
- ST06: Finansowanie z rezerwy.
- ST07: Finansowanie mieszane.
- ST08: Częściowe wydanie żetonów.
- ST09: Nadwyżka w rezerwie poza wkładem.
- ST10: Wypłata bez wpływu na wynik.
- ST11: Łączny ROI ważony.
- ST12: Porównanie ROI przed zaokrągleniem.
- ST13: Suma wyników gry równa zero.
- ST14: Wykrycie niezgodnego bilansu.
- ST15: Bezpieczne sumy i BigInt.
- ST16: Dokładność pojedynczego grosza.
- ST17: Średni wynik.
- ST18: Mediana nieparzystej liczby gier.
- ST19: Mediana parzystej liczby gier.
- ST20: Odsetek gier zyskownych z neutralnymi.
- ST21: Zysk i strata brutto.
- ST22: Profit Factor.
- ST23: Profit Factor bez strat.
- ST24: Profit Factor bez zysków.
- ST25: Seria zyskowna.
- ST26: Seria stratna.
- ST27: Neutralna przerywa serię.
- ST28: Maksymalne obsunięcie.
- ST29: Odchylenie standardowe.
- ST30: Średnia krocząca.
- ST31: Ranking finansowy.
- ST32: Ranking ROI.
- ST33: Ranking skuteczności.
- ST34: Ranking średniego wyniku.
- ST35: Ranking aktywności.
- ST36: Równorzędne miejsca.
- ST37: Deterministyczna kolejność remisu.
- ST38: Minimalna liczba gier.
- ST39: Brak kwalifikujących się gier.
- ST40: Zakres dat włącznie.
- ST41: Agregacja miesięczna i roczna.
- ST42: Filtrowanie graczy.
- ST43: Zmiana nazwy bez podziału historii.
- ST44: Archiwizacja: domyślne wykluczenie, jawne włączenie i reaktywacja.
- ST45: Szkic korekty bez wpływu.
- ST46: Anulowanie szkicu.
- ST47: Korekta bez podwójnego wyniku.
- ST48: Nieudana transakcja korekty.
- ST49: Korekta daty.
- ST50: Anulowana sesja wykluczona.
- ST51: Ponowne użycie numeru.
- ST52: Zweryfikowana gra historyczna.
- ST53: Niezweryfikowana gra historyczna.
- ST54: Brak pełnego wkładu historycznego.
- ST55: ROI częściowo kompletnych danych.
- ST56: Nieznana liczba dokupień nie jest zerem.
- ST57: Odbudowa po restarcie.
- ST58: Restore starszej generacji.
- ST59: Odrzucenie starego wyniku Workera.
- ST60: Spójny odczyt podczas korekty.
- ST61: CSV zgodny z UI.
- ST62: JSON zgodny z UI.
- ST63: Polskie znaki i separator.
- ST64: Ochrona CSV Formula Injection.
- ST65: Pseudonimy.
- ST66: Brak Infinity i NaN.
- ST67: Wykres bez danych.
- ST68: Agregacja wykresu bez utraty sum.
- ST69: Wydajność 500 gier.
- ST70: Wydajność 10000 gier.
- ST71: Offline iPadOS/iOS/Android.
- ST72: 19 tabel i brak zapisu do księgi.
Przykłady: ST01 10→25 =+15; ST02 20→5=-15; ST03 10→10=0; ST08 wpłata20, wydanie15, koniec25: +10, 66,67%; ST10 wynik+30, wypłata20: nadal+30; ST11 wkłady10/100, wyniki+10/-10: ROI0%; ST16 10,01→10,02: +0,01; ST19 [-10,0,10,20]: mediana5; ST20 5/2/1:62,5%; ST22 65/30; ST23 50/0: brak strat; ST28 [0,25,5,35]: MDD20; ST30 [-20,5,15,0,10]:2; ST36 [100,100,80]:1,1,3; ST47 +20→+15: jedna gra; ST55 przykład z rozdziału 8; ST59 R285 vs R286: odrzucić. Testy jednostkowe, właściwości, integracyjne, regresyjne, UI, eksport, fizyczne. Minimum 95% linii modułów. Wszystkie niewykonane.

## 18. Decyzje
- DEC-187: Aktualna zatwierdzona migawka rozgrywki, weryfikowana z księgą.
- DEC-188: Faktyczna wartość finansowania przekazana do gry, bez nadwyżek w rezerwie.
- DEC-189: Wszystkie 28 KPI od pierwszego PROD.
- DEC-190: Łączny wynik podzielony przez łączny kwalifikujący się wkład (ten sam zbiór gier w liczniku i mianowniku).
- DEC-191: Gry dodatnie względem wszystkich, także neutralnych.
- DEC-192: Brak mianownika Profit Factor oznacza brak wartości liczbowej i opis tekstowy.
- DEC-193: Odchylenie standardowe populacyjne.
- DEC-194: Ostatnie 5 gier, konfigurowalne okno.
- DEC-195: Domyślny ranking: łączny wynik netto.
- DEC-196: 1 dla wyniku i aktywności, 5 dla rankingów efektywności, próg konfigurowalny.
- DEC-197: Równorzędne miejsca 1, 1, 3.
- DEC-198: Dokładne porównanie przed zaokrągleniem prezentacyjnym.
- DEC-199: Gracze archiwalni domyślnie wykluczeni, możliwość włączenia.
- DEC-200: Tylko aktualna zatwierdzona rewizja, bez podwójnego wyniku.
- DEC-201: Anulowane sesje poza statystykami gier, zachowane dane audytowe.
- DEC-202: Zweryfikowane wyniki historyczne w rankingach, niezweryfikowane tylko informacyjnie.
- DEC-203: Kwalifikacja osobno dla każdego wskaźnika, null zamiast zera.
- DEC-204: Biznesowa data gry, domyślna strefa Europe/Warsaw.
- DEC-205: Pełne filtry historii, ograniczone jawne filtry oficjalnych rankingów.
- DEC-206: Wszystkie 12 typów wykresów od pierwszego PROD.
- DEC-207: Maksymalnie 6 jednoczesnych serii.
- DEC-208: CSV, JSON i widok do druku od pierwszego PROD.
- DEC-209: UTF-8 BOM, średnik, przecinek dziesiętny, ochrona formuł.
- DEC-210: Raport pełny i z pseudonimami, ostrzeżenie o jawnych danych.
- DEC-211: Odbudowywalne projekcje w pamięci, nadal 19 tabel.
- DEC-212: Generacja, rewizja biznesowa, wersja definicji, hash ustawień i filtrów.
- DEC-213: Cele wydajnościowe z rozdziału 20, weryfikacja fizyczna.
- DEC-214: 72 ST, 20 SI i minimum 95% pokrycia linii modułów.

## 19. Otwarte kontrakty
Dokładny schemat gameRevisions.snapshot, dowód kompletności historycznej, reguła zaokrąglania połówek, okno kroczące przed uzyskaniem pełnej liczby obserwacji, dokładny format dużych agregatów i metadanych eksportu, testy referencyjne i benchmarki. Nie rozpoczynać implementacji bez osobnej zgody.

## 20. Wydajność
Cele pojemności: 1000 graczy, 10000 gier, 12 uczestników, 120000 wyników, 250000 transakcji, po 1000000 pozycji, ruchów i zdarzeń audytu.
| Operacja | do 500 gier | do 10000 gier |
|---|---:|---:|
| Odbudowa | 500 ms | 5 s |
| Filtr | 100 ms | 500 ms |
| Ranking | 100 ms | 500 ms |
| Profil | 200 ms | 1 s |
| Wykres | 300 ms | 1 s |
| CSV | 1 s | 10 s |
| JSON | 1 s | 10 s |
Web Worker dla dużych zbiorów, mapy ID, bez wielokrotnego skanowania księgi per gracz, wirtualizacja tabel, anulowanie starych obliczeń. Urządzenia referencyjne i metodyka pomiaru do ustalenia; cele niezweryfikowane.

## DEC-245–280
Agregaty jako ciągi groszy, dokładne ułamki, jawne null z przyczyną, HALF_AWAY_FROM_ZERO tylko prezentacja, średnia od pierwszej gry, pseudonimizacja bez trwałych ID. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

P1-DATA: [53](53-p1-data-contracts.md) — aktualne doprecyzowania statystyk, migracji, szkiców, dowodów, błędów i referencji; wcześniejsze propozycje sprzeczne z tym dokumentem wymagają ujednolicenia. Otwarte warunki jawnie w §7; GAP-001/002/011 OPEN, G1 BLOCKED.

DATA-01–04: [54](54-p1-data-resolution-review.md) — projekty DEC-542–545, warunkowe kontrakty dowodów, korekty i migracji oraz projekcje raportów/wykresów. Nie traktować propozycji jako zatwierdzonych. Pozostałe warunki jawnie OPEN; G1 BLOCKED.

DEC-542–545 APPROVED. Aktualne kontrakty P1-DATA i doprecyzowania techniczne w [55](55-p1-data-approved-consolidation.md); wybrane warianty 54 zastępują wcześniejsze propozycje. Pozostałe warunki OPEN, G1 BLOCKED.
