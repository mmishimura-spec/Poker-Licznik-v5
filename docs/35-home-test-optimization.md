# 35 – Home Edition: optymalizacja testów (28F)

Obowiązuje [katalog S01–S30 i przypisania 17 regresji v4](35-home-active-tests.json) oraz [ocena 05C](81c-arch-simplify-05c-consolidation.md). Poniższe zestawienie 28F stanowi historię połączeń, zastąpień i wariantów. DEC-559 usuwa aktywne ścieżki szyfrowania; DEC-569 uzależnia wsparcie platform od rzeczywistego odbioru.

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
Status: katalog zatwierdzony DEC506–511; mapowanie semantyczne nadal niekompletne. Nie wykonano testów ani implementacji.
## Wynik
{"KEEP":555,"MERGED":28,"REWRITTEN":29,"RETIRED":9}; 12 nowe pakiety luk Home; 596 aktywnych ID w zatwierdzonym katalogu. Złączone ID pozostają wariantami, nie usuniętymi asercjami. Nie utożsamiać liczby ID z liczbą wykonań.
## Reguły
Wycofać tylko cele dotyczące usuniętych mechanizmów. Scenariusze finansowe FT, recovery AR i 17 regresji zachowane. Scenariusze o podobnym celu ale innym poziomie (unit, integracja, E2E, fizyczny) zachować jako odrębne warianty; nie zastępować integracji jednostkowym testem. Opcjonalne szyfrowanie nadal testować w całości. Zachować 95% linii krytycznych domen wg wcześniejszych decyzji i wszystkie krytyczne gałęzie; nie obniżać progu dla liczby ID. Testy PWA, offline, trzy platformy, fault injection, niezależne oracle i property tests pozostają.
## Wycofane
- TR18: Nieprawidłowy podpis żądania. — Brak podpisanego żądania DEC463
- TR19: Niezgodny odcisk klucza. — Brak odcisku klucza DEC463
- TR20: Kopia przypisana do innego celu. — Brak kryptograficznego związania z celem DEC467/473; lokalny konflikt nadal TR09/10/21
- TR44: Przekroczenie limitu dekompresji. — Brak dekompresji DEC454
- TR48: Brak klucza lokalnego snapshotu – bezpieczny błąd. — Brak klucza lokalnego DEC453
- NC56: Hash tabeli. — Brak hashy tabel DEC451
- NC63: Limit dekompresji. — Brak dekompresji DEC454
- NC65: Podpis. — Brak podpisu DEC463
- NC67: Zły cel. — Brak kryptograficznego związania z celem DEC467/473; lokalne uprawnienia nadal NC68/TR10
## Konsolidacja (warianty obowiązkowe)
- DR24 → TR11: iPad do iPhone.
- DR25 → TR12: iPad do Android.
- DR26 → TR13: Android do iPad.
- DR27 → TR09: Stare urządzenie tylko odczyt.
- DR29 → TR21: Powtórzony transfer: lokalna kontrola duplikatu.
- DR06 → TR32: Poprawne hasło.
- DR07 → TR33: Błędne hasło: brak importu.
- DR08 → TR35: Zmodyfikowany szyfrogram: odrzucenie.
- NC05 → CX05: Nominał 4.
- NC06 → CX05: Nominał 5.
- NC08 → CX05: Nominał 10001.
- CE01 → SV01: 2 graczy.
- CE02 → SV02: 12 graczy.
- CX19 → SV15: Dokładne rozdanie 2 graczy.
- CX20 → SV16: Dokładne rozdanie 12 graczy.
- CX21 → SV17: Globalne rozwiązanie mimo porażki greedy.
- CX24 → SV21: Maksymalizacja minimum proporcji.
- CX34 → SV04: Jeden aktywny nominał.
- CX35 → SV05: 12 nominałów.
- CX37 → SV61: Limit 5 s.
- CX41 → SV69: Awaria Workera.
- CX42 → SV70: Zamknięcie podczas obliczeń.
- CX43 → SV81: Deterministyczność zakończonych obliczeń.
- NC78 → SV66: Checkpoint.
- NC79 → SV68: Limit prób.
- NC77 → SV71: Stary requestId.
- NC59 → TR45: Szkic unieważnia.
- NC61 → TR46: VERIFIED nie unieważnia.
## Zmiany opisów
- DI01: Dokładny zestaw tabel zatwierdzonego schematu Home (18 warunkowo, 19 fallback).
- NC13: Ścisłe schematy wszystkich tabel Home, w tym embedded roster jeśli 18.
- TR31: Pełna kopia dokładnego aktualnego schematu Home.
- DR01: Pełna kopia aktualnego schematu; brakujące i nadmiarowe tabele odrzucone.
- ST72: Statystyki bez trwałych agregatów i bez zapisu do księgi; dokładny aktualny schemat.
- DI57: Spójność referencji, kolejność i kompletność wymaganego audytu; brak obietnicy wykrywania każdej ręcznej mutacji.
- NC50: Kolejność i kompletność audytu Home; 24 typy i ścisłe akcje.
- NC51: Mutacja audytu przez API odrzucona; nie testować usuniętego łańcucha.
- NC96: CAS rewizji, fencing i atomowość operacji z audytem.
- TR30: Ponowny eksport identycznego zamrożonego pliku transferowego po RETIRED.
- TR34: Mutacja pól obudowy PASSWORD odrzucona przez ścisły parser lub GCM.
- TR38: Profil PASSWORD odrzuca iteracje inne niż 600000.
- TR39: Identyczny dokładny UTF8 payload daje identyczny SHA256.
- TR40: Zmiana kolejności rekordów w payloadzie zmienia checksum; poprawny ponownie wygenerowany plik walidowany niezależnie od kolejności.
- TR41: Zmiana payloadu bez aktualizacji checksum odrzucona.
- TR45: Zapis szkicu atomowo zwiększa recoveryRevision i unieważnia aktualność.
- TR46: Weryfikacja kopii nie zwiększa recoveryRevision.
- NC53: Ścisły HomeSnapshotV1 i obudowy NONE/PASSWORD.
- NC57: Pojedynczy checksum dokładnych bajtów payloadu.
- NC58: Aktualność według tożsamości, schematu i rewizji; inna generacja nieaktualna.
- NC59: Szkic zwiększa recoveryRevision.
- NC60: Motyw nie zwiększa recoveryRevision.
- NC61: VERIFIED nie zwiększa recoveryRevision.
- NC66: Mutacja payloadu NONE bez przeliczenia checksum; PASSWORD mutacja ciphertext odrzucona.
- NC68: Brak zgodnego RETIRED/aktywacji: blokada; ręczne potwierdzenie nie jest podpisem.
- DR40: Nieaktualne recoveryRevision/generacja blokują migrację.
- TR21: Powtórny import tego samego transferId nie nadpisuje danych.
- TR26: Awaria między zapisami wycofania lub przed eksportem: fail closed; identyczny plik.
- TR27: Awaria przy aktywacji: blokada do zgodności obu magazynów.
- DI54: RETIRED i konflikt magazynów blokują zapis również po restore.
- DR29: Powtórzony transfer nie aktywuje i nie nadpisuje danych.
- NC95: Separacja wyłącznie zachowanych domen hashy; checksum backupu bez domeny.
## Nowe pakiety
- HOM01: Atomowość recoveryRevision: każda ścieżka zapisu i zamknięta lista wyjątków, transakcja mieszana, abort, retry. (DEC-455 DEC-498)
- HOM02: Wyścig po VERIFIED przed operacją obowiązkową: CAS odrzuca nieaktualną kopię. (DEC-456 DEC-457)
- HOM03: Awaria rotacji lokalnej: zachowanie pięciu dotychczasowych poprawnych kopii do weryfikacji nowej, brak quota. (DEC-457)
- HOM04: Obudowa NONE: ostrzeżenie prywatności, checksum exact payload, whitespace zewnętrzny, duplikaty kluczy obu poziomów. (DEC-450 DEC-451 DEC-452)
- HOM05: Przerwanie każdego przejścia uprawnień między magazynami, równoległy writer z Web Locks i fallback, brak lub konflikt lokalnego rekordu. (DEC-468 DEC-497)
- HOM06: CapacityPreflight: wzrost rekordów, koszt JSON escaping/Base64, zapas na settlement/cancellation/recovery, zwolnienie rezerwy i awaria quota. (DEC-447 DEC-493 DEC-504)
- HOM07: Embedded roster: wszystkie wybrane i REMOVED, unikalność globalna, zachowanie pozycji, anulowanie, brak osierocenia, restore; warunek 18 tabel. (DEC-484 DEC-485 DEC-486 DEC-487)
- HOM08: Audyt: wszystkie 24 typy i dopuszczalne akcje, nieznane pola odrzucone, brak utraty obserwacji i danych usuwanej sesji. (DEC-474 DEC-475 DEC-477 DEC-501)
- HOM09: Data biznesowa Europe/Warsaw niezależna od prezentacji, granice doby i DST, aktualność kopii. (DEC-503)
- HOM10: Import RETIRED, zwykła kopia kontra transfer, jawne przejęcie, brak automatycznej reaktywacji; powtórzenie importu. (DEC-465 DEC-470 DEC-471)
- HOM11: Brak fikcyjnej migracji pierwszego PROD; migracje wspieranych schematów zachowują indywidualne salda, obserwacje i historię. (DEC-492 DEC-500)
- HOM12: BACKUP_CHECKSUM_MISMATCH kontra BACKUP_AUTHENTICATION_FAILED; błędy bez sekretów; retry nie powtarza fizycznego skutku. (DEC-502 DEC-434)
## Kontrola pokrycia
Oryginalny katalog 621 zachowany bez zmian, mapowanie wszystkich ID w 35-home-test-impact.json, proponowany aktywny katalog w 35-home-active-tests.json. Każdy zachowany/złączony ID musi mieć obowiązkową asercję; stare źródło zachowane. RTM ma jedynie 15 rekordów wymagań; nie można potwierdzić pełnego pokrycia wszystkich decyzji. Mapowanie semantyczne wymaga 28G/29, brak testów wykonawczych. Szczegółowe RF i FP oraz AV nie są dodawane do licznika 621 bez sprawdzenia, pozostają obowiązkowymi wariantami. Nie zamykać GAP007/008/009/013 ani G1. Proponowane decyzje: DEC506 wycofanie 9 celów nieaktualnych; DEC507 konsolidacja 28 ID jako obowiązkowe warianty; DEC508 aktualizacja opisów i opcjonalne PASSWORD; DEC509 12 pakietów Home; DEC510 zachowanie krytycznych testów, regresji, oracle i progów; DEC511 finalne mapowanie RTM przed G1. Zatwierdzone DEC506–511.
