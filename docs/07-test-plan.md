# Plan testów
Vitest, fake-indexeddb, Playwright Chromium/WebKit, fast-check, ESLint, TypeScript strict, GitHub Actions (proponowane). Minimum 95% pokrycia linii każdego z silników finansowego i żetonów oraz modułu backupu, walidacji i migracji, 100% wymaganych testów zaliczonych, zero otwartych krytycznych/wysokich. Testy fizyczne iPadOS, iOS, Android obowiązkowe. Testy automatyczne nie zastępują urządzeń.
T01 finanse: bilans, sumy, overflow, losowe sekwencje; T02 przygotowanie: 1 blokada, 2 i 12 poprawne; T03 rozdanie: dokładność, zapas, niewykonalność; T04 dokupienia: oddzielne, brak usuwania, nadwyżka; T05 wymiana: równa wartość; T06 rozliczenie: niezgodna pula blokada, różnica kolorów blokada do pełnego uzgodnienia, podwójne kliknięcie jeden zapis; T07 korekta: brak podwójnego księgowania, zależność blokuje, anulowanie; T08 anulowanie: zwrot lub kasa; T09 kasa: limity, blokada od przygotowania; T10 historia/statystyki: aktualna rewizja, wypłata bez wpływu; T11 inicjalizacja: data, oddzielna kasa, brak powtórzenia; T12 backup: walidacja, import, transfer; T13 baza: częściowe dane, quota, CAS, rollback; T14 offline: tryb samolotowy, restart; T15 PWA: przerwana aktualizacja, mieszane wersje; T16 awaria: zamknięcie podczas edycji i transakcji; T17 izolacja TEST/PROD; T18 urządzenia; T19 UI i orientacja; T20 wydajność dystrybucji; T21 wszystkie 17 regresji. Każdy test ma dane syntetyczne, oczekiwany wynik, dowód i status. Niezależny audyt przed każdym PROD. Nie uznawać testów niewykonanych za zaliczone.
## Testy finansowe FT (DEC-049–058)
FT01 otwarcie; FT02 wpisowe poniżej limitu; FT03 nadwyżka; FT04 carry bez zmiany CASH; FT05 wpisowe łączone; FT06 wielokrotne dokupienia; FT07 brak żetonów bez utraty środków; FT08 dokupienie z rezerwy; FT09 wymiana bez księgowania; FT10 rozliczenie zeruje pulę; FT11 niezgodna pula blokuje; FT12 wypłata ponad saldo blokuje; FT13 wypłata podczas gry blokuje; FT14 anulowanie ze zwrotem (także nadwyżki); FT15 anulowanie bez zwrotu; FT16 korekta wyniku bez zmiany CASH; FT17 błąd wpłaty bez fizycznego przepływu; FT18 rzeczywisty zwrot z potwierdzeniem; FT19 anulowanie szkicu; FT20 idempotencja; FT21 atomowość; FT22 overflow; FT23 CAS; FT24 historia bez księgowań i niezweryfikowany wynik poza rankingiem; FT25 różnica kasowa blokuje nową grę; FT26 wielokrotna korekta; FT27 losowe sekwencje i niezmienniki; FT28 przerwany fizyczny zwrot bez automatycznego ponowienia; FT29 zależna wypłata blokuje korektę; FT30 niezmienność zapisów; FT31 zakaz samodzielnej wpłaty; FT32 zakaz zmiany składu/nominałów w korekcie. Wzorce oczekiwanych księgowań: [15](15-financial-scenarios.md). Testy niewykonane; procedura FT28 według 19.

## Testy SM (DEC-059–068)
SM01 jeden gracz blokada; SM02 dodanie w grze blokada; SM03 wypłata w przygotowaniu blokada; SM04 powrót z podliczania unieważnia liczniki, zachowuje księgę; SM05 podwójne rozliczenie jeden zapis; SM06 restart gry; SM07 restart podliczania; SM08 restart korekty; SM09 awaria przed przekazaniem: weryfikacja i anulowanie zamiaru; SM10 po przekazaniu: odzyskanie bez ponownego przekazania; SM11 po commit: brak duplikatu; SM12 niepewność blokuje finanse; SM13 idempotencja; SM14 druga instancja tylko odczyt; SM15 pobranie aktualizacji bez aktywacji; SM16 import w grze blokada; SM17 anulowanie bez rekordu gry, księga zachowana; SM18 różnica kasowa blokuje nową grę; SM19 niedozwolone przejście blokada; SM20 awaria odzyskiwania: wznowienie; SM21 usunięcie uczestnika przed startem po rozliczeniu; SM22 brak backupu blokuje migrację. Testy niewykonane. [14](14-state-machine-specification.md).

## Testy CE (DEC-069–082)
- CE01: 2 graczy.
- CE02: 12 graczy.
- CE03: różne kwoty.
- CE04: dokładne rozwiązanie referencyjne.
- CE05: udowodniona niewykonalność i alternatywa.
- CE06: timeout nie oznacza niewykonalności.
- CE07: brak koloru.
- CE08: pusty zapas blokuje start.
- CE09: ręczne przekroczenie zapasu blokuje.
- CE10: przekroczenie kwoty blokuje.
- CE11: częściowe wydanie zachowuje rezerwę.
- CE12: wielokrotne dokupienia.
- CE13: wymiana równej wartości.
- CE14: nierówna wymiana blokuje.
- CE15: stary podgląd unieważniony.
- CE16: zmiana nominałów w grze blokuje.
- CE17: zmiana poza grą nie zmienia historii.
- CE18: różne kolory: blokada rozliczenia do pełnego uzgodnienia, obowiązkowa inwentaryzacja.
- CE19: niezgodna wartość blokuje.
- CE20: zwrot bez duplikatu.
- CE21: anulowanie rozlicza zapas.
- CE22: usunięcie uczestnika rozlicza żetony.
- CE23: korekta bez ponownego fizycznego zwrotu.
- CE24: brakujące niedostępne.
- CE25: odnalezione dostępne.
- CE26: uszkodzone wyłączone.
- CE27: inwentaryzacja i ślad różnic.
- CE28: awaria wydania.
- CE29: awaria wymiany.
- CE30: losowe sekwencje i niezmienniki.
- CE31: overflow blokuje.
- CE32: deterministyczne rozstrzyganie remisów.
- CE33: F3 znane wykonalne rozdanie.
- CE34: F2 rozbieżność kolorów.
- CE35: częściowe przekazanie i restart.
- CE36: wydajność na trzech platformach.
Testy niewykonane. Dodatkowy test projektowy szóstego koloru i niezmienności historii. [17](17-chip-engine-specification.md).

## Testy DR (DEC-083–099)
- DR01: Pełny backup wszystkich tabel.
- DR02: Backup offline.
- DR03: Snapshot aktywnej gry.
- DR04: Szkic korekty i oryginał.
- DR05: Zachowanie oczekującego zamiaru.
- DR06: Poprawne hasło.
- DR07: Błędne hasło: brak importu.
- DR08: Zmodyfikowany szyfrogram: odrzucenie.
- DR09: Uszkodzony plik: odrzucenie.
- DR10: Brak tabeli: odrzucenie.
- DR11: Niespójna księga: odrzucenie.
- DR12: Błędne referencje: odrzucenie.
- DR13: TEST do PROD: blokada.
- DR14: PROD do TEST: blokada.
- DR15: Starsza kopia: ostrzeżenie i akceptacja.
- DR16: Nowszy schemat: blokada.
- DR17: Starszy schemat: migracja.
- DR18: Awaria importu: poprzednie dane.
- DR19: Brak miejsca: bezpieczne przerwanie.
- DR20: Aktywna gra: brak ponownego księgowania.
- DR21: Korekta: zachowanie rewizji.
- DR22: Oczekująca wypłata: bez ponownej wypłaty.
- DR23: Utrata urządzenia: kontrola fizyczna.
- DR24: iPad do iPhone.
- DR25: iPad do Android.
- DR26: Android do iPad.
- DR27: Stare urządzenie tylko odczyt.
- DR28: Przerwany transfer: wznowienie.
- DR29: Powtórzony transfer: lokalna kontrola duplikatu.
- DR30: Migracja bez backupu: blokada.
- DR31: Niezweryfikowany backup: blokada.
- DR32: Migracja podczas gry: odroczenie.
- DR33: Przerwana migracja: rollback lub odzyskanie.
- DR34: Nieuzasadniona zmiana salda: odrzucenie.
- DR35: Stary kod z nowym schematem: blokada.
- DR36: Niekompletna aktualizacja: zachowanie działającej wersji.
- DR37: Stara instancja: aktualny snapshot lub blokada.
- DR38: Usunięcie pamięci: brak pozornej automatycznej inicjalizacji.
- DR39: Złośliwy/duży plik: bezpieczne odrzucenie.
- DR40: Nieaktualna kopia przed migracją: wymóg nowej.
- DR41: Fizyczne testy eksportu/importu na trzech platformach.
- DR42: Pełne odtworzenie katastroficzne.
Testy niewykonane. Cele RPO/RTO, retencja 5/5 i dodatkowe kontrole według 16.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

## AR — DEC-100–117
- AR01: Awaria przed zapisem zamiaru: brak skutków.
- AR02: Awaria po zapisie: odzyskiwanie.
- AR03: Po pobraniu gotówki: bez ponownego pobrania.
- AR04: Po wydaniu żetonów: weryfikacja finansowania.
- AR05: Po potwierdzeniu: dokończenie księgowania.
- AR06: Po commit: brak duplikatu.
- AR07: Częściowa wpłata: rzeczywista kwota.
- AR08: Częściowa wypłata: rzeczywista kwota.
- AR09: Częściowe wydanie: nadwyżka do rezerwy.
- AR10: Wydanie bez finansowania: blokada.
- AR11: Dokończenie operacji: poprawny commit.
- AR12: Fizyczne odwrócenie: brak fikcyjnych zapisów.
- AR13: Ponowna awaria odzyskiwania: wznowienie.
- AR14: Podwójne zatwierdzenie: jedno księgowanie.
- AR15: Nieznana kwota: null i blokada.
- AR16: Zgodna gotówka: brak różnicy.
- AR17: Błąd liczenia: ponowne przeliczenie.
- AR18: Niedobór 1 gr: blokada.
- AR19: Nadwyżka 1 gr: blokada.
- AR20: Pominięta wpłata: poprawna korekta.
- AR21: Pominięta wypłata: poprawna korekta.
- AR22: Podwójna transakcja: odwrócenie.
- AR23: Nieznany niedobór: brak fikcyjnych zapisów.
- AR24: Uzupełnienie niedoboru: salda bez zmian.
- AR25: Nieznana nadwyżka: blokada.
- AR26: Próba pominięcia blokady: odrzucenie.
- AR27: Niezgodna wartość żetonów: blokada.
- AR28: Niezgodne kolory mimo zgodnej wartości: blokada do uzgodnienia.
- AR29: Samo uzasadnienie różnicy kolorów nie odblokowuje.
- AR30: Brak wymaganej inwentaryzacji: blokada nowej gry; rozbieżność kolorów blokuje rozliczenie.
- AR31: Potwierdzona utrata: STOCK_MISSING.
- AR32: Odnalezienie: STOCK_FOUND.
- AR33: Uszkodzenie: STOCK_DISABLE.
- AR34: Nieznana różnica ilościowa: blokada.
- AR35: Przerwana wymiana: bezpieczne dokończenie.
- AR36: Nierówna wymiana: brak zatwierdzenia.
- AR37: Backup oczekującej operacji: zachowanie zamiaru.
- AR38: Starsza kopia: wyjaśnienie rzeczywistych różnic.
- AR39: Losowe awarie: niezmienniki.
- AR40: Odzyskiwanie offline na iPadOS/iOS/Android.
Minimum 95% pokrycia linii procedur awaryjnych, wszystkie AR wymagane. Testy niewykonane. DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

## CX — DEC-118–136
- CX01: Inicjalizacja 5 kolorów.
- CX02: Dodanie szóstego bez migracji.
- CX03: Rozbudowa do 12.
- CX04: Blokada trzynastego aktywnego.
- CX05: Granice nominału 5–10000 gr: 0–4 i 10001 odrzucane, 5, 6 i 10000 akceptowane przy spełnieniu pozostałych reguł.
- CX06: Duplikat nominału blokowany.
- CX07: Duplikat nazwy blokowany.
- CX08: Trwałe ID.
- CX09: Zmiana nominału tworzy wersję.
- CX10: Historia niezmienna.
- CX11: Archiwizacja.
- CX12: Ponowna aktywacja.
- CX13: Blokada zmian w grze.
- CX14: Blokada zmian w korekcie.
- CX15: Blokada przy oczekującej operacji.
- CX16: Backup/restore 12 kolorów.
- CX17: Korekta starszej wersji.
- CX18: Inwentaryzacja rozszerzonego zestawu.
- CX19: Dokładne rozdanie 2 graczy.
- CX20: Dokładne rozdanie 12 graczy.
- CX21: Globalne rozwiązanie mimo porażki greedy.
- CX22: Sprawiedliwe częściowe rozdanie.
- CX23: Różne cele.
- CX24: Maksymalizacja minimum proporcji.
- CX25: Minimalizacja różnic struktury.
- CX26: Zero dla gracza blokuje start.
- CX27: Profil START.
- CX28: Profil REBUY.
- CX29: Poprawna ręczna zmiana.
- CX30: Niepoprawna ręczna zmiana odrzucona.
- CX31: Zapas poniżej progu.
- CX32: Brak małych nominałów.
- CX33: Nieosiągalna kwota.
- CX34: Jeden aktywny nominał.
- CX35: 12 nominałów.
- CX36: Porównanie z niezależnym pełnym przeszukiwaniem małych przypadków.
- CX37: Limit 5 s.
- CX38: Anulowanie.
- CX39: Ponowienie.
- CX40: Nieaktualna rewizja.
- CX41: Awaria Workera.
- CX42: Zamknięcie podczas obliczeń.
- CX43: Deterministyczność zakończonych obliczeń.
- CX44: Losowe konfiguracje.
- CX45: Overflow.
- CX46: Wydajność maksymalnej konfiguracji.
- CX47: Offline iPadOS/iOS/Android.
- CX48: Rozliczenie wszystkich kolorów zgodnie z DEC-111.
Wszystkie CX obowiązkowe, minimum 95% pokrycia linii silnika; testy niewykonane.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

## DI — DEC-137–160
- DI01: 19 tabel.
- DI02: Klucze główne.
- DI03: Unikalność ID.
- DI04: Duplikat nazwy.
- DI05: Duplikat CASH.
- DI06: Duplikat rezerwy.
- DI07: Duplikat puli.
- DI08: Duplikat numeru istniejącej gry.
- DI09: Duplikat uczestnika.
- DI10: Duplikat pozycji.
- DI11: Brak FK.
- DI12: Błędny typ.
- DI13: Błędny UUID.
- DI14: Błędna data.
- DI15: Nieznany enum.
- DI16: Nominał poza zakresem.
- DI17: Limit kwoty.
- DI18: Overflow.
- DI19: Brak ROOT przy danych.
- DI20: Jawna inicjalizacja pustej bazy.
- DI21: Niezbilansowana transakcja.
- DI22: Jedna pozycja.
- DI23: Pozycja bez nagłówka.
- DI24: Ujemne saldo.
- DI25: Niezgodność CASH.
- DI26: Edycja księgi.
- DI27: Podwójne odwrócenie transakcji.
- DI28: Podwójne odwrócenie ruchu.
- DI29: Ujemna ilość.
- DI30: Niezgodny historyczny nominał.
- DI31: Zmiana migawki.
- DI32: Niezgodna pula.
- DI33: Różne kolory mimo zgodnej wartości: blokada.
- DI34: Anulowanie bez osierocenia.
- DI35: Anulowana gra poza statystykami.
- DI36: Ponowne użycie numeru anulowanej sesji z nowymi UUID, bez scalenia historii.
- DI37: Błąd w połowie zapisu.
- DI38: Awaria po nagłówku.
- DI39: Awaria przed ruchami.
- DI40: Awaria po commit przed komunikatem.
- DI41: Stara rewizja biznesowa.
- DI42: Stara rewizja szkicu.
- DI43: Stara rewizja zamiaru.
- DI44: Zmiana tylko techniczna.
- DI45: Podwójne kliknięcie.
- DI46: Ten sam klucz inny plan.
- DI47: Dwie świadome identyczne operacje.
- DI48: Drugi aktywny zamiar.
- DI49: Druga aktywna gra.
- DI50: Równoczesny zapis.
- DI51: Uszkodzona FK w kopii.
- DI52: Odtworzenie starszej generacji.
- DI53: Zapis starej generacji.
- DI54: Wycofane urządzenie.
- DI55: TEST do PROD.
- DI56: Awaria migracji.
- DI57: Uszkodzenie łańcucha audytu.
- DI58: Brak miejsca.
- DI59: Losowe operacje i DBI.
- DI60: Pojemność i wydajność fizycznych urządzeń.
Wszystkie DI obowiązkowe, minimum 95% pokrycia linii integralności. Historyczny etap katalogu; aktualna baza: 621 scenariuszy, niewykonanych.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## TR — DEC-161–186
- TR01: Restart zachowuje identyfikatory instalacji.
- TR02: Restore tworzy nową generację.
- TR03: Migracja w miejscu zachowuje generację.
- TR04: Stara karta z identyczną rewizją odrzucona.
- TR05: Nieaktualny fencing token odrzucony.
- TR06: Dwie instancje próbują zapisywać.
- TR07: Brak BroadcastChannel nie narusza integralności.
- TR08: Brak Web Locks – bezpieczny fallback.
- TR09: RETIRED bez zapisu.
- TR10: Stara kopia nie aktywuje RETIRED.
- TR11: Transfer iPad → iPhone.
- TR12: Transfer iPad → Android.
- TR13: Transfer Android → iPad.
- TR14: Transfer podczas gry odrzucony.
- TR15: Transfer przy oczekującym zamiarze odrzucony.
- TR16: Transfer przy różnicy kasowej odrzucony.
- TR17: Transfer przy różnicy kolorów odrzucony.
- TR18: Nieprawidłowy podpis żądania.
- TR19: Niezgodny odcisk klucza.
- TR20: Kopia przypisana do innego celu.
- TR21: Powtórzenie zakończonego transferu.
- TR22: Awaria przed blokadą źródła.
- TR23: Awaria po blokadzie źródła.
- TR24: Awaria podczas eksportu.
- TR25: Awaria podczas importu celu.
- TR26: Awaria po wycofaniu źródła.
- TR27: Awaria po aktywacji celu.
- TR28: Anulowanie przed wycofaniem.
- TR29: Anulowanie po wycofaniu odrzucone.
- TR30: Ponowne udostępnienie pakietu aktywacyjnego.
- TR31: Backup 19 tabel.
- TR32: Poprawne hasło.
- TR33: Błędne hasło.
- TR34: Zmiana nagłówka AAD.
- TR35: Zmiana szyfrogramu.
- TR36: Zmiana znacznika GCM.
- TR37: Nieprawidłowy salt lub IV.
- TR38: Niedozwolona liczba iteracji.
- TR39: Identyczne dane dają identyczny hash.
- TR40: Kolejność rekordów nie zmienia hashy tabel.
- TR41: Zmiana wartości zmienia hash.
- TR42: Duplikaty kluczy JSON odrzucone.
- TR43: Przekroczenie limitu pliku.
- TR44: Przekroczenie limitu dekompresji.
- TR45: Zmiana szkicu unieważnia aktualność kopii.
- TR46: VERIFIED nie unieważnia kopii.
- TR47: Retencja pięciu lokalnych snapshotów.
- TR48: Brak klucza lokalnego snapshotu – bezpieczny błąd.
- TR49: Restore na pustej instalacji.
- TR50: Starsza kopia z ostrzeżeniem.
- TR51: Restore aktywnej gry.
- TR52: Restore szkicu korekty.
- TR53: Restore PREPARED.
- TR54: Restore PHYSICAL_CONFIRMED.
- TR55: Restore COMMITTED bez ponownego księgowania.
- TR56: Awaria atomowego zastępowania.
- TR57: Brak miejsca podczas importu.
- TR58: Uszkodzona baza bez resetu.
- TR59: Awaryjne przejęcie utraconego urządzenia.
- TR60: Różnica gotówki blokuje finanse.
- TR61: Migracja pojedynczego schematu.
- TR62: Migracja kilku schematów.
- TR63: Migracja starszego backupu tymczasowo.
- TR64: Nowszy nieobsługiwany schemat odrzucony.
- TR65: Migracja bez aktualnego backupu zablokowana.
- TR66: Inna karta blokuje versionchange.
- TR67: Awaria przed commit migracji.
- TR68: Awaria po commit migracji.
- TR69: Niezgodność salda pojedynczego gracza.
- TR70: Niekompletne zasoby PWA.
- TR71: Stary kod nie otwiera nowego schematu do zapisu.
- TR72: RPO/RTO na iPadOS, iOS i Android.
Wszystkie obowiązkowe, minimum 95% pokrycia linii modułów; Historyczny etap katalogu; aktualna baza: 621 scenariuszy, niewykonanych.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

## ST — DEC-187–214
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
Wszystkie obowiązkowe, 20 SI i minimum 95% pokrycia linii modułów; Historyczny etap katalogu; aktualna baza: 621 scenariuszy, niewykonanych.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## DEC-215–244 — solver
Szczegółowy zatwierdzony kontrakt: [24](24-chip-allocation-solver-specification.md). P0–P7, TypeScript Worker, niezależny walidator, 5 s/próba, 64 MiB, maks. 3 próby, 84 SV, 18 RF, 10 BM, 20 AV i 20 SOL-I; 95% linii i krytyczne gałęzie. 19 tabel, bez trwałych checkpointów. Testy niewykonane. Bez implementacji.

## DEC-245–280
96 NC, 24 NC-I, 95% linii kontraktów i krytyczne gałęzie; 621 scenariuszy projektowych, niewykonanych. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

DEC-281–308: [26 – Fixtures](26-reference-test-fixtures.md). 621 scenariuszy bez zmiany liczby, mapowanie RTM do wykonania, testy niewykonane.


## RTM — DEC-309–328
Zatwierdzone 328 decyzji, 621 scenariuszy bazowych, 19 tabel, 25 modułów logicznych. Zasady RTM: [18](18-requirements-traceability-matrix.md). Szczegółowe mapowanie i luki pozostają otwarte; G1 niezaliczona. Nie rozpoczynać implementacji.

## Katalog bazowy
[621 unikalnych scenariuszy](traceability/test-catalog.json). T, DBI, SI, AV, SOL-I, NC-I, RF, BM, RTM-I, BK i FP są odrębnymi grupami kontroli lub danych, nie dodatkowymi pozycjami bazowymi. Mapowanie semantyczne nadal otwarte.
