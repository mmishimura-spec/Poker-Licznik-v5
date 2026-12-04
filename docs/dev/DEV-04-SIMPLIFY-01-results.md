# DEV-04-SIMPLIFY-01 — wynik przeglądu

Punkt wejścia PR #5 to `84fbd60ac7ab41cbfdda3bbc6b72671336e66a76`. Kontrola katalogu przed poprawką zwracała `Decision assessment is incomplete`. Przyczyną był jawny zbiór przyrostów po G1 zakończony na DEC-577. Dodano DEC-578 i kontrolę zgodności identyfikatorów macierzy z rejestrami, schematem, katalogiem i wynikami historycznymi. [Kontrakt](../86-dec-578-active-contract.md) · [Macierz](../traceability/dec-578-impact.json)

| Obszar | Inwentarz | Jawnie BLOCKED |
|---|---:|---:|
| Decyzje | 578 | 66 |
| Wymagania RTM | 22 | 0 |
| Testy katalogowe | 621 | 582 |
| Definicje schematu | 369 | 20 |
| Zapisane wykonania formalne | 735 | 0, wszystkie oznaczone jako historyczne |
| Przypadki aplikacyjne | 244 | 0 w dyspozycji zmiany, wykonanie docelowych odmów należy do 02 |
| Fixtures katalogowe | 197 | 197 |
| Pliki dokumentacji, kodu, kontraktów i prób | 262 | 180 |
| Nadrzędne scenariusze i regresje v4 | 30 i 17 | 0 w dyspozycji zmiany |

Zachowano identyfikatory 19 tabel, 55 poleceń, 85 akcji oraz zamrożone treści i wyniki wcześniejszych przebiegów. Macierz odróżnia status przyszłej asercji od historycznego wyniku. Nie podnosi statusów GAP ani semanticVerified. Nakładka katalogu obejmuje S08/14/21/24/25 i współdzielone U01–U05.

SIMPLIFY-01 pozostaje **PARTIAL**. Komplet identyfikatorów potwierdza inwentaryzację, a wiersze BLOCKED wskazują nierozstrzygnięte miejsca. W szczególności pełny indywidualny przegląd semantyczny testów katalogowych i fixtures pozostaje otwarty. Brak potwierdzenia, czy rzeczywiste instalacje v5 zawierają stare szkice, nieterminalne intenty lub historyczne rewizje korekty. To blokuje zawężenie trwałego odczytu. Plan zachowuje METADATA_ONLY, odporność na awarie, kontrolę kasową, rzeczywiste kompensacje i nienaruszalność zatwierdzonych faktów. Starsze dodatnie ścieżki nadal istnieją w aktualnym kodzie i grafie, a kontrakt docelowego aktywnego zapisu je wyłącza.

Wykonano lekką kontrolę katalogu oraz odczyt listy 58 zarejestrowanych przypadków Chromium. Istniejące testy Node przeszły w liczbie 186. Lokalna kontrola formalna ogranicza się do katalogu. Zmiana checkera jest wejściem pełnej kontroli w GitHub Actions według dotychczasowych reguł.

```bash
python tools/spec-validation/validate.py --check-catalog
npm test
npx playwright test --list
```
