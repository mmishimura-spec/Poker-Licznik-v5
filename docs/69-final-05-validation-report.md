# FINAL-05 — raport walidacji specyfikacji

Baza `7841a09b7c6ea67d2fd0422ebff88105c369ddce` (`main`). Wersja końcowa jest wskazana przez commit gałęzi `codex/final-05-formal-validation` w PR. **FINAL-05 OPEN**, **GAP-001/002/011 OPEN**, **G1 BLOCKED**. Zakres zmian obejmuje narzędzia walidacji, modele testowe, testy, CI i dokumentację.

## Wynik

Wykonano 215 testów w Pythonie, w tym niezależne porównanie serializacji z Node.js, test kryptograficzny AES-256-GCM i testy transakcji z dwoma połączeniami SQLite. Przebieg dał **215 PASS, 0 FAIL, 0 pominiętych** wśród uruchomionych testów, po poprawieniu usterek pierwszego przebiegu. Akceptacja FINAL-05 wymaga osobnego dowodu pełnego pokrycia. [Wyniki indywidualne](traceability/final-05-results.json).

| Przedmiot | Wynik wykonanych kontroli | Stan pełnej akceptacji |
|---|---|---|
| 19 rekordów | 19/19 kontraktów Draft 2020-12 i prób strukturalnych. Odrzucono nieznane pola. Wszystkie referencje do schematów rozwiązane. | `NOT_EVALUATED` dla kompletności V0–V6, historii i relacji. |
| 56 poleceń | 56 wierszy wejścia i macierzy zapisu. Sprawdzono kształty wejścia, rozłączne warianty i odrzucenie niezarejestrowanego adaptera MIGRATION. | `NOT_EVALUATED` dla pełnych read set, inkrementów lokalnych i wszystkich kombinacji awarii. |
| 86 akcji, 24 typy audytu | 86/86 nazw akcji z formalnymi payloadami i testami rozłączności envelope/payload. Sprawdzono wybrane warianty receipt i skutki. | `NOT_EVALUATED` dla pełnych warunków wystąpienia, referencji i kolejności każdej akcji. |
| 553 decyzje | Indywidualne rekordy z treścią, statusem i supersession. 5 `PASS`, 15 `PARTIAL`, 533 `NOT_EVALUATED`. | Pełna ocena merytoryczna i powiązania RTM otwarte. |
| Katalog testów | Zachowano 596 aktywnych ID, 28 wariantów i 621 historycznych ID. | Mapowanie pełnych wymagań pozostaje `NOT_EVALUATED`. Dowodów modelowych nie przeliczono na zaliczone testy katalogowe. |

## Ocena zakresu zadania

| Rozdziały | Wynik i pozostałe warunki |
|---|---|
| 1–3 | Zweryfikowana baza i hierarchia decyzji. Model i narzędzia są odrębne od przyszłej aplikacji. |
| 4–5 | Ścisłe obiekty i rozłączne unie dla 19 tabel, w tym ROOT/LOCAL, migawki, zamiary, dowody kasowe, szkice, backup, procesy i migracje. Wygenerowany schemat jest sprawdzany pod kątem nierozwiązanych lokalnych odwołań. Ograniczenia V2–V6 sprawdzają odrębne testy. Nie zweryfikowano pełnej semantyki wszystkich zależności, szczególnie historycznych danych i rozdzielenia kształtów według wersji. |
| 6–7 | Testy duplikatów, referencji, ROOT/LOCAL, księgi, identyfikacji dowodu, rozbieżności kolorów, brutto i zamknięć. DEC-553 sprawdza duplikaty w zachowanej gałęzi, dopuszcza wierną kopię źródła w migawce i ma przykład księgi modelowej z D=2000, F=500, A=1500, R=E=0 oraz negatywne warianty. Pozostaje brak kompletnej trwałej semantyki zamknięcia bez intentu. Tożsamość rzeczywistego faktu jest dostarczona jako niezależne założenie fixture, a brak jednoznacznego kontekstu blokuje sprawdzenie. |
| 8–9 | SQLite potwierdził rollback w środku commita, brak zapisu przy przestarzałym CAS, zachowanie fizycznego faktu i odczyt receipt po utracie odpowiedzi. Oracle ROOT/LOCAL i procesów sprawdzają przerwane etapy, brak dowodu i `PROCESS_FAILED`. Pełna symulacja dla wszystkich warunkowych ścieżek 56 poleceń i odpowiadających im akcji pozostaje otwarta. |
| 10 | Wykonano pomiary granic, escaping i obie obudowy, sprawdzono wymóg rezerwy dla każdej rodziny przekazanej do preflight. Generacja dokładnych legalnych obrazów i kompletność zbioru pozostają do dowiedzenia. |
| 11–12 | Wynik decyzji oparty na wykonanym teście ma uzasadnienie i identyfikator testu. Zachowano wszystkie historyczne ID. Pełne scenariusze inicjalizacja–gra–rozliczenie, złożony częściowy START, wyjście uczestnika, korekty, restore–aktywacja, transfer i regresje v4 pozostają do odtworzenia ze ścisłymi danymi. |
| 13–14 | Kod w `tools/spec-validation`, testy w `tests/spec`, schema i raport generowane deterministycznie. CI porównuje wynik wykonania z repozytorium. Domyślne polecenie zwraca kod 2 przy otwartej akceptacji lub 1 przy błędzie testu. |
| 15–19 | Wszystkie 14 GAP oceniono. Kryteria GAP-001/002/011 i FINAL-05 nie są spełnione. G1 BLOCKED. Wdrożenie i PROD wymagają odrębnych warunków i zgody. |
| 20–21 | Kod, wyniki, ograniczenia i procedura odtworzenia są w PR do `main`. Zakres akceptacji pozostaje otwarty. |

## Wykryte rozbieżności

- Lista pól `FundingProvenance.CORRECTED` w dokumencie 48 pomijała typowane `evidence` przyjęte w DEC-542. Uzupełniono deklarację i schemat na podstawie 54/55. [Kontrakt 48](48-p1-fin-final-contracts.md), [decyzje danych 55](55-p1-data-approved-consolidation.md).
- W opisie audytu wprost rozróżniono `RECORD_COMMITTED` i `FINAL_RECONCILED` zgodnie z DEC-551. Pierwszy wymaga własnego receipt i zachowania blokady. Drugi wymaga nowej zgodnej kontroli i umieszcza receipt w `CASH_RECONCILIATION_COMPLETED`. [Katalog 38](38-p1-audit-variants.md), [kontrakty 64](64-final-03-approved-cash-and-process-contracts.md).
- W pierwszym przebiegu opcjonalny `format: date-time` bez zainstalowanego sprawdzania formatu przepuszczał niepoprawne daty UTC. Walidator wymaga teraz wykonalnej kontroli uproszczonego UTC, odrzuca utratę precyzji liczby z przyjęciem fałszywej wartości całkowitej, a testy używają poprawnie rozróżnionych UUID i niekanonicznego Base64 w przypadku negatywnym. [Testy struktury](../tests/spec/test_structure.py), [testy obudów i rozmiarów](../tests/spec/test_capacity.py).

## Blokery wymagające rozstrzygnięcia

1. **Trwały dowód przy ewidencyjnym usunięciu uczestnika lub anulowaniu bez intentu.** Dokument 58 wymaga zamknięcia każdego rzeczywiście rozliczonego `fundingId` i zachowania historii. Dokument 62 dopuszcza zapis bez fizycznego intentu. Dokument 60 umieszcza typowane `fundingClosures` w rekordzie `operationIntents`, a istniejące payloady `SESSION_PLAYER_REMOVED` i `SESSION_CANCELLED` mają referencje do skutków, bez trwałego przypisania decyzji do każdego finansowania. Przykład to `KEEP` dla dwóch skutecznych źródeł tego samego uczestnika, gdy część środków była już w rezerwie i nie występuje osobny przepływ pieniężny dla każdego zamknięcia. Same kwoty i UUID transakcji nie gwarantują rozróżnienia zamknięć po ponownym wyborze gracza albo restore. Można jawnie uzupełnić ścisły payload istniejącej akcji o relację `FundingClosure` albo dowieść, że każde legalne zamknięcie ma już jednoznaczną trwałą relację do istniejących rekordów, również gdy nie tworzy własnej pozycji. Pierwsze rozwiązanie zmienia kształt historycznego kontraktu. Drugie wymaga kompletnej reguły i dowodu dla wszystkich gałęzi. Nie przyjęto żadnego wariantu bez podstawy. Do czasu rozstrzygnięcia ścieżka bez jednoznacznego dowodu jest blokowana w ocenie akceptacyjnej. [Dokument 58 §1](58-p1-final-approved-contracts.md), [dokument 60 §3](60-final-02-operation-and-control-contracts.md), [dokument 62 §1](62-final-03-atomic-write-and-recovery-contracts.md).
2. **Obsługiwane trwałe kształty sprzed DEC-553.** Dokument 67 zabrania dopisywania pól do zahashowanych rekordów historycznych i wskazuje brak zatwierdzonego deskryptora. Katalog rzeczywistych adapterów na tej bazie jest pusty. Walidator sprawdza aktualny kształt oraz jawną listę wersji obsługiwanych przez test importu. Potrzebne jest potwierdzenie, które historyczne wersje były rzeczywiście zapisywane i są wspierane. Jeśli istnieją, trzeba zaprojektować zatwierdzone deskryptory i wykonać pełne porównanie wersji. Jeśli ich nie było, potrzebny jest jawny dowód tej granicy, bez tworzenia fikcyjnej migracji. [Dokument 61 §2](61-final-02-root-history-and-backup-contracts.md), [dokument 67 §1](67-final-05-semantic-close.md).

## Pojemność

| Granica | Zmierzona albo wyliczona wartość |
|---|---:|
| Rekord JSON | 2 097 152 B, przypadki 2 097 151 / 2 097 152 / 2 097 153 B sprawdzone przez serializację |
| Plik lub payload | 268 435 456 B, test granicy arytmetycznej |
| Liczba rekordów i głębokość | 5 000 000 i 32, sprawdzenie progu licznika oraz parsera struktury |
| Stały narzut NONE i PASSWORD | 167 B i 216 B |
| Największy pełny NONE mieszczący się w PASSWORD | 201 326 414 B |
| PASSWORD dla NONE o bajt większego | 268 435 460 B, odrzucony |

Granica PASSWORD obejmuje cały wewnętrzny NONE i 16 bajtów tagu. Rozmiar payloadu i koszt escaping policzono osobno. Preflight bierze maksimum po alternatywnych światach i wymaga aktualnych B/R/T i generacji. Brak obrazu lub nieznany stan rezerwy powodują odmowę. Rachunek nie ustanawia limitu dokupień ani reguły usuwania historii. Nie wykonano testów quota przeglądarki, benchmarków skrajnej bazy ani testów fizycznych. [Model pojemności](../tools/spec-validation/capacity.py), [źródłowe rodziny obrazów](65-final-04-capacity-proof.md).

## Stan GAP

| GAP | Status | Pozostały warunek |
|---|---|---|
| 001 | OPEN | Pełne DBI/NC-I, zależności historyczne, wspierane wersje i dowód zamknięcia finansowania. |
| 002 | OPEN | Komplet warunkowych read/write set, B/R/T i lokalne CAS, recovery i wykonanie awarii per ścieżka. |
| 003 | OPEN | Komplet zachowanych wektorów hashy, checksum i szyfrowania. |
| 004 | OPEN | PCG32 i wektory referencyjne. |
| 005 | OPEN | Pełne dane fixtures dla katalogu. |
| 006 | OPEN | Niezależny audyt GOLDEN. |
| 007 | OPEN | Semantyczna ocena wszystkich decyzji i mapowania. |
| 008 | OPEN | Pełne mapowanie 596 ID i 28 wariantów. |
| 009 | OPEN | Niezależny audyt spójności dokumentów. |
| 010 | OPEN | Pełne zadania i bramy pakietów przed G1. |
| 011 | OPEN | Komplet rzeczywistych obrazów także dla zamknięcia bez intentu i dowód zachowania rezerwy dla całej macierzy. |
| 012 | OPEN | Wybór i walidacja hostingu TEST/PROD. |
| 013 | OPEN | Semantyka powielonych opisów i RTM. |
| 014 | OPEN | Dane i niezależne oczekiwania 17 regresji v4. |

## Odtworzenie

Wymagane Python 3.12 i Node.js 24. Uruchom w katalogu głównym gałęzi PR albo jej commita.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
python tools/spec-validation/validate.py --output /tmp/final-05-results.json
```

Pierwszy przebieg walidacji powinien zwrócić 0 i porównać raport oraz schema bajt w bajt z repozytorium. Drugi wykonuje tę samą suitę i zwraca **2**, ponieważ FINAL-05 pozostaje OPEN. Kod 1 oznacza rzeczywisty błąd testu lub odtworzenia artefaktów. Opcja `--write-artifacts` odtwarza oba pliki w repozytorium i zachowuje kod bramy akceptacyjnej. CI powtarza tryb `--verify-artifacts`.

Pliki zmienione obejmują `tools/spec-validation`, `tests/spec`, `spec/schemas/final-05.schema.json`, `docs/traceability/final-05-results.json`, `docs/traceability/gaps.json`, ten raport, dokumenty 38, 48, 68, README i konfigurację CI. Założenia techniczne obejmują SQLite jako niezależny model widoczności transakcji, wbudowany parser UTC z walidacją kalendarza i klucz `INITIALIZATION` dla historycznego rekordu bootstrapu modelu. Dowody migracji i urządzeń nie wynikają z modelu. Katalogi źródłowe i GOLDEN pozostają zachowane.
