# FINAL-05-R1.2 — walidacja semantyczna integralności danych

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

**R1.2 OPEN. GAP-001 OPEN. FINAL-05 OPEN. G1 BLOCKED.** Zakres obejmuje modele i narzędzia walidacyjne w istniejącym PR #1. Baza pomiaru to `1f5eb960adef930ef0904307b44b8e3bc0ad4608`. Wykonano **596 testów, 596 PASS, 0 FAIL, 0 pominiętych**. Zachowano wszystkie 570 przypadków z R1.1, w tym 241 wcześniejszych. 26 nowych przypadków ma indywidualne wyniki w raporcie maszynowym. [Wyniki wszystkich testów](traceability/final-05-results.json) · [Macierz R1.2](traceability/final-05-r1-invariant-coverage.json).

| Poziom | Akceptacja | Wykonany dowód |
|---|---|---|
| V0 | PASS | Ścisłe wejście UTF-8/JSON, duplikaty w zagnieżdżeniu, niepoprawne Unicode, NaN/Infinity/undefined, dokładny rozmiar tokenu i głębokość na granicy. |
| V1 | PASS | Ścisłe typy, pieniądze bez coercion, dokładnie 19 tabel, znane wersje. Pełny przebieg strukturalny jest w raporcie R1.1. |
| V2 | PARTIAL | Cross-field nominałów, obrazów gry, sum historycznych, null, planu i obserwacji. Brakuje pełnych zależności historycznych kontroli i korekty. |
| V3 | PARTIAL | Indeksy logiczne, typowane cele i odczyt faktycznej rewizji przypisanej do zdarzenia. Dodatkowo sprawdzono dowody historycznych kwot i niezmienność surowych bilansów. Pozostały kontekst i obowiązkowość wszystkich referencji historycznych. |
| V4 | PARTIAL | Bilans i limity na zatwierdzonych commitach, stan żetonów, odwrócenia oraz porównanie kolorów i wartości puli przed rozliczeniem. Pozostały dopuszczalne kombinacje korekt i dowodów recovery. |
| V5 | PARTIAL | Model ponownego odczytu authority, generacji, epoch i fencing przed receipt. Sprawdzono przeterminowane CAS, kolizję hash, ostatni autosave oraz izolację jego zapisu od księgi. Próby wiążą również ROOT z LOCAL i MAIN_COMMITTED oraz odtwarzają utrwalony błąd RECOVERY_REQUIRED. Brakuje kompletu warunków systemowych CAS i dowodów wszystkich przejść. |
| V6 | PARTIAL | Startup i pełny import, kardynalności, spójność ROOT i partii audytu, utrwalone zamknięcia źródeł i rekonstrukcja wybranego rozliczenia. Brakuje kompletu złożeń historycznych i dowodów przejść. |

Każdy z 54 wpisów DBI/NC-I i 14 rozszerzeń FC ma własny wiersz z odwołaniem do kontraktu i decyzji. Macierz podstawowa ma **46 PASS, 4 PARTIAL, 1 SUPERSEDED, 3 OUTSIDE_DATA_MODEL**. Dla 50 obowiązujących w tym zakresie wykonano zarejestrowane próby. Status PARTIAL wskazuje zakres pozostały po pomyślnych próbach. NC-I16 wycofano w Home. NC-I20–22 dotyczą izolacji Workera, pełnego niezależnego orakla solvera i rankingu statystycznego przed zaokrągleniem. Ich dowody funkcjonalne pozostają wymagane we właściwych obszarach. FC-14 ma osobne próby transakcyjne i dowody rozmiaru. Komplet legalnych obrazów i rezerwa pozostają w GAP-011.

## Granice dowodu

- **DBI-12 i DBI-24.** Odtworzenie początkowego rozliczenia z dzienników dopuszcza udokumentowane zmiany przed faktycznym zwrotem żetonów. Test wykrywa zamianę kolorów przy tej samej wartości i brak zatwierdzonego ruchu. Pokrycie wszystkich form korekty oraz powiązanie każdego ruchu recovery z wybraną obserwacją nadal wymagają osobnych modeli.
- **DBI-29.** Sprawdzane są sekwencje wewnątrz commita, powiązania sesji i granice rewizji. Zachowana obserwacja wykrywa brak wymaganego audytu liczenia. Oczekiwanie gotówki porównuje się z księgą na rewizji obserwacji. Pojedynczy obraz końcowy może wyglądać tak samo po braku całego zdarzenia i po legalnym commicie technicznym, który w ogóle nie wymagał audytu. Wykrycie tej klasy luk wymaga dowodu z zachowanego skutku albo z pary zatwierdzonych obrazów dla każdej audytowanej ścieżki. Zabronienie wszystkich przerw T odrzucałoby prawidłowe dane.
- **NC-I14.** Plan operacji używa dokładnej projekcji dokumentu 60. Dla migawki gry uporządkowano zbiory ID transakcji i ruchów, zachowując kolejność tablic biznesowych. Testy obejmują prefiks domeny, klucze w kolejności UTF-16 i checksum odebranego payloadu. Wektory pozostałych zachowanych projekcji są otwarte.
- **V5 i V6.** Wynik `CAS_MATCHED` potwierdza zgodność z przekazanym obrazem, a rzeczywisty rollback i widoczność sprawdzają modele SQLite. DEC-555 pozwala sprawdzić bazę bez fikcyjnego adaptera. Pełne ścieżki przejść i all-or-nothing wymagają swoich dowodów zgodnie z kontraktami.

## Kontynuacja FINAL-05-R1.3 — księga, gotówka i żetony

Baza R1.3 to `d2d8b790f0b790fe341b9a0f30bd0fe95b51c11e`. Wykonano **619 testów, 619 PASS, 0 FAIL, 0 pominiętych**. Zachowano wszystkie 596 identyfikatorów wcześniejszych przypadków. W jednym modelu granicy commita doprecyzowano klasyfikację dwóch syntetycznych zapisów zgodnie z kontraktem księgi.

| Zakres | Wykonywalny dowód R1.3 | Status |
|---|---|---|
| Księga i salda | Wn/Ma, saldo naturalne i zobowiązania na granicy commita. Przypadki bilansu z błędem o grosz, granica rezerwy i granica całego CASH. Wzorce kont i kierunków fizycznych dla otwarcia, wpisowego, dokupienia, carry, transferu, wypłaty, zwrotu, rozliczenia i anulowania. | PASS dla wykonanych reguł |
| Finansowa część DBI-12 | Konto odpowiada właścicielowi lub puli sesji. Ruch i transakcja mają właściwy commit i intent. Migawka odrzuca poprawne ID obcej sesji i referencje do późniejszej rewizji. Przypisanie gotówki odrzuca obcy fakt, konto przeciwstawne CASH i obcą rezerwę. | PARTIAL |
| Skutki fizyczne | Rozłączne zbiory wybranych faktów, pełne pokrycie ilości i wartości, chronologiczna kompensacja, właściwe źródło brutto i porównanie pełnego commita z planem. Wymiana niebędąca księgowaniem ma dokładnie równą wartość obu kierunków. Limit koloru obejmuje wszystkie wersje razem. | PARTIAL |
| DBI-24 | Po odtworzeniu puli i zwrotu sprawdzane są kwoty wypłaty per gracz oraz ilość każdego koloru, łącznie z zerami. Korekta żetonowa odwraca poprzedni zwrot, uwzględnia rzeczywistą zmienioną ewidencję i kontroluje kolejny zwrot. Przypadek tej samej wartości przy innym składzie kolorów zostaje odrzucony. | PARTIAL |
| Korekty i kontrola kasy | Zachowanie oryginału, odwrócenie i ponowne rozliczenie, pochodzenie zmienionego finansowania, brak księgowań w METADATA_ONLY, blokada po późniejszej operacji zależnej i ewidencyjna pominięta wypłata z zachowaniem przypisania do rezerwy. | PARTIAL |

Macierz dopisuje indywidualne reguły finansowe wraz ze źródłami, decyzjami, wykonanymi przypadkami i pozostałymi warunkami. Statusy V4, DBI-12 i DBI-24 pozostają **PARTIAL**. Wciąż potrzeba pełnego rozdziału części bezgotówkowej wspólnych pozycji, potwierdzenia warunków stanowych i przyczyn wszystkich dopuszczonych nieplanowanych ruchów oraz scenariuszy mieszanych z korektą i recovery. Dokument 48 §1 pozostawia split/merge finansowania poza zatwierdzonym kontraktem. R1.3 nie wprowadza takiej operacji. **GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** [Wykonane próby finansowe](../tests/spec/test_r13_finance.py) · [Macierz z dowodami](traceability/final-05-r1-invariant-coverage.json).

## Kontynuacja FINAL-05-R1.4 — historia finansowania, restore i recovery

Baza R1.4 to `c6882864d490fc47005fc24f88525745b945765b`. Pełny przebieg obejmuje **635 testów, 635 PASS, 0 FAIL, 0 pominiętych**. Zachowano wszystkie 619 identyfikatorów wcześniejszych przypadków. W istniejącej próbie REFUND dopisano obowiązujące oznaczenie rzeczywistego przepływu `CASH_OUT`, które nowy walidator sprawdza wraz z przeciwstawną pozycją.

| Zakres | Wykonany dowód R1.4 |
|---|---|
| ORIGINAL, RECONSTRUCTED i FundingProof | Źródło odpowiada dokładnie jednemu zdarzeniu audytu i właściwemu terminalnemu receipt lub commitowi kontroli gotówki. Dowód jest powiązany z właściwym uczestnikiem, kierunkiem i pozycją. Referencja do istniejącej obserwacji tego samego finansowania prowadzi do recovery. Za nowe źródło nie można uznać samego innego UUID. |
| CORRECTED i niezmienność rewizji | Porównano skuteczną projekcję stanów przed korektą i po niej, nowe ID, poprzednika i dokładną treść dowodu. Usunięcie źródła z aktywnego składu nie pozwala wprowadzić go z kopii ani ponownie użyć w innej gałęzi korekty. |
| REFUND i KEEP | Test łączy oba źródła w jednym fizycznym commicie i sprawdza granicę D−F. Błędne oznaczenie ewidencyjnego wpisu, podwójna referencja skutku albo receipt z innego kontekstu są odrzucane. |
| Restore i recovery | Walidator odczytuje dokładne bajty kopii, sprawdza checksum i oba obrazy MAIN, a następnie porównuje archiwalne rewizje, księgę, ruchy, intenty, kontrole oraz audyt. Próby wykrywają podmianę zamknięcia i rewizji, utratę terminalnego audytu oraz brak nowej autoryzacji lub równoważnej obserwacji po zmianie generacji. |
| DBI-12, DBI-24 i partie mieszane | Powiązano wpisy fizyczne i ewidencyjne z tym samym commitem korekty, sprawdzono pozostałą część carry oraz równość wartości nieplanowanej zamiany per właściciel i wersja. Próby odrzucają obcy commit, obcego właściciela, niedozwolony kierunek i sztuczne bilansowanie kolorów. |

**V2, V3, V4, DBI-12 i DBI-24 pozostają PARTIAL.** Powody pozostałych braków zapisano per reguła w macierzy.

- DEC-553 rozróżnia weryfikowalny zapis i rzeczywiste zdarzenie. Struktura oświadczenia nie rozstrzyga, czy dwie deklaracje bez niezależnej referencji opisują ten sam przepływ. Zgodność faktów o zachowanym zakresie oraz odmowa przy jawnej kolizji z istniejącym intentem są wykonywalne.
- Mieszana partia z udokumentowanym carry ma dokładne rozliczenie reszty. W partii grupowej, której reszta bezgotówkowa nie jest rozdzielona per fundingId w trwałych danych, kontrola wartości i właścicieli nie rozstrzyga wszystkich podziałów.
- Wariant `INVENTORY_ADJUSTMENT` niesie kierunek, ilość i uzasadnienie. Brakuje trwałej tożsamości konkretnej pary zamiany. Walidator sprawdza równość wartości per właściciel i wersja oraz odrzuca przykładowe niedozwolone ruchy. Zbiorcza zgodność pozostawia otwartą legalność poszczególnych operacji. Po restore testy wykazują równoważną ponowną obserwację. Inne formy weryfikacji z dokumentu 62 §3 wymagają swoich udokumentowanych powiązań.

**GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** [Próby R1.4](../tests/spec/test_r14_history.py) · [Macierz z dowodami](traceability/final-05-r1-invariant-coverage.json).

Dalsza ocena granic dowodu zawiera wykonywalne kontrprzykłady i warianty rozstrzygnięcia. [R1.4A — B03–B05](72-final-05-r14a-blockers.md).

## Niezależne odtworzenie

Wymagane są Python 3.12 i Node.js 24. Uruchom w katalogu głównym istniejącej gałęzi PR #1.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_r14_history
python tools/spec-validation/validate.py --verify-artifacts
```

Pierwszy przebieg testowy uruchamia 16 przypadków R1.4. Drugi uruchamia wszystkie 635 przypadków i sprawdza deterministyczne artefakty. Oczekiwany kod obu przebiegów to `0`. Opcja `--write-artifacts` odtwarza artefakty i zwraca `2`, dopóki brama FINAL-05 pozostaje otwarta. Kod `1` oznacza niepowodzenie testu lub rozbieżność artefaktów.
