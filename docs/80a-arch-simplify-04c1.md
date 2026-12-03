# ARCH-SIMPLIFY-04C.1 — wspólny koordynator importu

Punktem wyjścia był `58aa589cba732f482ecdf21b56fa500822c3cb2e`, zgodny z HEAD istniejącego PR #1. Pobrany `main` wskazywał `f450589e38cded0d6207e018f398998b6d8537fc` i był przodkiem gałęzi, z różnicą 0 commitów tylko na `main` i 20 tylko na gałęzi. **718 PASS, 0 FAIL, 0 SKIP.** Zachowano wszystkie 705 wcześniejszych testów i asercji. Dodano 13 przypadków formalnych. [Macierz wyników](traceability/arch-simplify-04c1-results.json) · [Testy](../tests/spec/test_arch_simplify_04c1.py).

## Wspólne wejście i odmowy

Koordynator odczytuje rzeczywisty plik przez wspólne `read_import_source` z 04B. Dla każdej ścieżki stosuje ten sam parser, weryfikację SHA-256, walidację pełnego obrazu 19 tabel i kontrolę stabilności. STANDARD przyjmuje LOCAL albo EXTERNAL z dopuszczonym celem. TRANSFER przyjmuje wyłącznie zamrożony TRANSFER z dopasowanym transferId i jawnym potwierdzeniem wycofania źródła. EMERGENCY przyjmuje EXTERNAL i oba jawne potwierdzenia, o niedostępności źródła i braku drugiego aktywnego celu. Rzeczywiste wycofanie na dwóch urządzeniach oraz dowód utraty źródła pozostają w zakresach 04C.3–04C.4. [DEC-561 i trzy wejścia](77-arch-simplify-03.md#import).

Sprawdzono odmowę poprawnego pliku TRANSFER w STANDARD, nieznanej wersji, pliku diagnostycznego, duplikatu klucza, niestabilnego obrazu i nierozliczonego intentu. Mutacje zachowujące prawidłowy checksum wykazały odmowę przy sprzecznościach nagłówka i ROOT, błędnej referencji, niezbilansowanej księdze i wymaganej kontroli. V5 sprawdzono na kontekstach docelowych ROOT/LOCAL, generacji, epoch, fencing, CAS i dostępie do etapów. Odrzucone wejścia pozostawiły oba pliki magazynów bez zmian. **V0–V6 PARTIAL** w zakresie kompletności wszystkich inwariantów. Wynik obejmuje powyższe wykonane ścieżki wspólnego walidatora oraz wybrane próby autoryzacji każdego trybu. [Format pliku i stabilność](30-home-backup-and-restore.md) · [Reguły walidacji](34-home-contracts-and-safety.md).

## Macierz przejść

Poniższe nazwy to etykiety dowodowe. Trwałe pola pozostają istniejącymi `RootTransition.phase`, bindingiem LOCAL, identyfikatorem zakończenia i dwoma receipt. W istniejącej bazie ROOT PREPARED poprzedza zapis LOCAL. Przy faktycznie pustych 19 tabelach i zweryfikowanym UNASSIGNED można zacząć od LOCAL PREPARED. Dawny test abstrakcyjny korzysta z syntetycznej kolejności i pozostaje historycznym testem zgodności narzędzia. Tu kolejność jest sprawdzana na trwałych rekordach obu magazynów według 39 i 44. [Sekwencja i CAS](39-p1-revisions-locks-capacity.md#kontrola-stanów-przejścia-rootlocal) · [Receipt etapowe](44-p1-staged-receipts-and-validation.md).

| Etap | Warunek i zapis | Rewizje i receipt | Wznowienie i blokada |
|---|---|---|---|
| ROOT_PREPARED | Aktualny kontekst obu magazynów, czytelna ochrona gałęzi i aktualny preflight. MAIN zapisuje ROOT PREPARED i istniejące RESTORE_STARTED tam, gdzie dotyczy. | Stare B bez zmian, R/T +1, fencing +1. LOCAL bez zmian, bez receipt importu. | Tylko ten sam binding do LOCAL. Blokada zwykłych zapisów. |
| LOCAL_PREPARED | Identyczny ROOT PREPARED albo zweryfikowana pusta instalacja. Zapis pending wyłącznie w LOCAL. | MAIN bez zmian, LOCAL +1, bez receipt importu. | Tylko ten sam binding do MAIN. W bootstrapie wciąż brak ROOT. |
| MAIN_COMMITTED | Identyczny binding, powtórny odczyt staging i ochrony, aktualny CAS i preflight. Jedna transakcja zastępuje wszystkie 19 tabel zgodnym obrazem. | B źródła, R/T źródła +1, nowa generacja, fence 0, MAIN_COMMITTED. LOCAL bez zmian. | Odczyt tego samego receipt lub następny etap. Nowy ROOT RECOVERY_PENDING z blokadą przejścia i kontrolami fizycznymi. |
| LOCAL_COMMITTED | Rzeczywisty receipt MAIN, LOCAL pending tego przejścia. Zapis kontekstu docelowego i `lastCompletedTransitionId`. | MAIN bez zmian, LOCAL +1, zachowany receipt MAIN_COMMITTED. | FINAL po powtórnym sprawdzeniu obu magazynów. Utrzymane blokady. |
| FINAL | Zgodny kontekst docelowy LOCAL i istniejący MAIN receipt. Atomowe usunięcie tylko transition i dopisanie FINAL. | B bez zmian, R/T +1, LOCAL bez zmian. FINAL wskazuje niezmienny MAIN_COMMITTED. | Ponowienie odczytuje FINAL. Nadal RECOVERY_PENDING i wymagane kontrole fizyczne. |

W każdym kroku obowiązują wspólna wyłączność, CAS adekwatnego magazynu i tożsamość bindingu. Sprawdzono odmowy przy omijaniu etapów, przestarzałych B/R/T i LOCAL revision, starszej generacji, złym authorityEpoch, błędnym fencing, sprzecznym bindingu, zmienionym hashu, braku locka oraz równoległej próbie przejęcia locka. Model SHA-256 wiąże kanoniczne żądanie z bindingiem. Konwencja projekcji wejścia służy powtarzalności testu. Scenariusz zwykłego writera sprawdza jego wygraną przed ROOT PREPARED i odmowę przy zapisie na starym obrazie po ROOT PREPARED. Próba ACTIVATE przed FINAL jest odrzucona, a po FINAL nadal wymagane są kontrole fizyczne. Testowy gateway i CAS SQLite nie dowodzą rzeczywistej realizacji Web Locks w przeglądarce. [Kontrakt autoryzacji](39-p1-revisions-locks-capacity.md) · [Dalsza aktywacja](58-p1-final-approved-contracts.md).

## Ochrona gałęzi

Model używa pełnych obrazów 19 tabel w osobnych trwałych transakcjach MAIN i LOCAL, rzeczywistego pliku staging oraz odczytywalnej kopii poprzedniej gałęzi ze zgodną historią VERIFIED. Przed MAIN zachowuje wszystkie wcześniejsze dane domenowe i wcześniejsze zdarzenia. W tym okresie mogą przybyć wyłącznie techniczne znaczniki własnego przygotowania. Po braku pliku ochronnego, zmianie staging albo podmienieniu poprawnego strukturalnie rekordu MAIN koordynator odmawia zapisu. Po MAIN kontynuuje na podstawie trwałego bindingu i receipt, bez drugiej wymiany danych. Próby nie resetują poprzedniej bazy, nie wznawiają starej generacji i nie otwierają finansów po FINAL. Model nie ustala ścieżek zastępowania uszkodzonych danych ani szczegółowych decyzji użytkownika. [Ochrona gałęzi i import](30-home-backup-and-restore.md#5-wspólny-koordynator-importu) · [Projekcja ROOT](61-final-02-root-history-and-backup-contracts.md).

## Pojemność i pozostające prace

Pokrycie kompletnymi przykładami wzrosło z **13/59 do 17/59** w **13 rodzinach**. Wszystkie **5/5 etykiet transition** ma pełny zmierzony przykład, w tym ponowny pomiar wcześniej pokrytego MAIN_COMMITTED. Dziedziczone **59/59 bezpiecznych odmów** pozostaje w macierzy. Próba 04C.1 osobno wykazała odmowę brakującego obrazu, nieznanej przestrzeni, przestrzeni mniejszej o jeden bajt i niespójnego preflight. Minimalna wystarczająca przestrzeń przeszła w modelu. Po MAIN odmowa z braku miejsca zachowała blokadę.

Artefakt zawiera maksymalne i sumaryczne bajty rekordów per tabela, payload i obudowę NONE, ROOT i LOCAL, poprzedni i nowy MAIN, staging, odczytany plik ochronny, rezerwę i dodatkowy scenariusz 5+1. Obraz w trakcie przejścia służy wyłącznie pomiarowi rozmiaru. Preflight bierze maksimum współistniejącej przestrzeni dla każdego etapu i nie sumuje rozłącznych etapów. **GAP-011 OPEN.** Brakuje dowodów zakresu wszystkich legalnych ścieżek, pozostałych etykiet, pełnych granic bootstrapu i pomiarów urządzeń. [Macierz z pomiarami](traceability/arch-simplify-04c1-results.json) · [Dowód pojemności](65-final-04-capacity-proof.md).

W **04C.2** zastosować ten sam koordynator do szczegółowych przypadków STANDARD, w szczególności aktualności ochrony poprzedniej gałęzi, dopuszczalnych stanów celu i zachowania śladów po odtworzeniu. Szczegóły transferu, przejęcia awaryjnego oraz pełne awarie i odbiór pozostają w 04C.3–04C.6.

## Odtworzenie

Z czystego archiwum commita PR przy Pythonie 3.12 i Node.js 24:

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_arch_simplify_04c1
python tools/spec-validation/validate.py --verify-artifacts
```

Oczekiwane 13/13 i 718/718. Pełny przebieg porównuje schemat i dowody bajt po bajcie, zachowując wyniki z 03, 04A i 04B.

**A04A-NEXT-GAME CLOSED · R1.4E PAUSED · B06 OPEN · GAP-011 OPEN · FINAL-05 OPEN · G1 BLOCKED**
