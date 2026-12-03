# FINAL-05-R1.2 — walidacja semantyczna integralności danych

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

## Niezależne odtworzenie

Wymagane są Python 3.12 i Node.js 24. Uruchom w katalogu głównym istniejącej gałęzi PR #1.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_r12_integrity
python tools/spec-validation/validate.py --verify-artifacts
```

Pierwszy przebieg testowy uruchamia 26 nowych przypadków. Drugi uruchamia wszystkie 596 przypadków i sprawdza deterministyczne artefakty. Oczekiwany kod obu przebiegów to `0`. Opcja `--write-artifacts` odtwarza artefakty i zwraca `2`, dopóki brama FINAL-05 pozostaje otwarta. Kod `1` oznacza niepowodzenie testu lub rozbieżność artefaktów.
