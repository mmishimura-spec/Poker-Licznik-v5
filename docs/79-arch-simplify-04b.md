# ARCH-SIMPLIFY-04B — walidacja plików, retencji, pojemności i diagnostyki

**705 PASS, 0 FAIL, 0 SKIP.** Zachowano wszystkie 685 przypadków i ich asercje. Dodano 20 przypadków. Na początku HEAD PR #1 wskazywał `bb34ff88fe963666202aab03bed12aa7663cffbe` z DEC-565 B i był o 19 commitów przed `main` `f450589e38cded0d6207e018f398998b6d8537fc`, bez commitów dostępnych tylko na `main`. Granice i wyniki dotyczą wykonanych prób modelowych. [Macierz wyników](traceability/arch-simplify-04b-results.json) · [Testy](../tests/spec/test_arch_simplify_04b.py).

| Zakres | Wynik |
|---|---|
| DEC-565 B i A04A-NEXT-GAME | **CLOSED**. Odtworzenie zobowiązania z istniejących rekordów, realny odczyt pliku, start drugiej gry po wymaganych kontrolach, powtórzenie receipt i zachowane bramy migracji/transferu. |
| Obudowa NONE i dane | **PASS** dla wykonanych prób formatu, stabilności i semantyki rekordów. Pełna akceptacja V0–V6 **PARTIAL**. Komplet relacji ROOT/LOCAL zależy również od docelowego importu. |
| Retencja 5+5 | **PASS** dla modelu dyskowego, prób awarii i osobnych plików operatora. Zachowanie magazynu przeglądarki i urządzeń **PARTIAL**. |
| Limity, obrazy i rezerwa | **PASS** dla wykonanych granic i warunkowego preflight. Dowód pojemności **PARTIAL**. |
| Diagnostyka | **PASS** dla ścisłej projekcji i odmowy na wejściu wszystkich trzech trybów przed MAIN. |

## DEC-565 B

Model stworzył rozliczenie z rzeczywistymi pozycjami księgi i zwrotu żetonów, terminalnym intentem, utrwaloną rewizją oraz dopasowanymi odczytami gotówki i kolorów. Przygotował drugą grę z dwoma uczestnikami, dwoma dodatnimi wkładami, zgodnym bilansem puli i śladami audytu. Bez kopii przeszedł `SESSION_START`, ponowienie zwróciło istniejący receipt, a starsze żądanie z innym kluczem oblało CAS. Wymagana kontrola gotówki lub kolorów nadal odmawia startu. Bez dwóch bieżących kopii nadal działają odmowy przed migracją i transferem.

Świeży proces odtworzył obowiązek z `SESSION_SETTLED`, `backupHistory` i `BACKUP_VERIFIED` bez zapisywania listy obowiązków. Eksport bez readback, brak pliku, zmieniona długość pliku i wcześniejszy plik bez tego rozliczenia nie wykazują pokrycia. Rzeczywisty odczyt prawidłowego pliku zawierającego to samo zdarzenie dowodzi pokrycia rozliczenia nawet po zmianie rewizji. Taka spełniona powinność historyczna jest odróżniona od bieżącej bramy dwóch kopii. Po drugiej grze nowy plik VERIFIED dowiódł pokrycia nadal otwartego rozliczenia. [Kontrakt decyzji](30-home-backup-and-restore.md#obowiązek-po-rozliczeniu-dec-565-b) · [Zapis SESSION_START](62-final-03-atomic-write-and-recovery-contracts.md).

## Integralność NONE i diagnostyka

Pełne obrazy zawierały dokładnie 19 tabel. Sumę liczono przed odczytem JSON payloadu i porównano z niezależnym wektorem Node oraz znanym SHA-256 dla `abc`. Sprawdzono rzeczywisty UTF-8 i whitespace obudowy, zmianę payloadu, BOM na obu poziomach, błędny Unicode, duplikaty z ucieczkami, nieznane wersje, PASSWORD, kompresję i nadmiarowe pola. Ponownie przeliczony checksum nie omija weryfikacji spójności ROOT, referencji, bilansu, środowiska, wersji ani stabilności. Przejście wewnętrznego modelu walidacji nie stanowi dowodu kompletności wszystkich inwariantów FINAL-05.

`DiagnosticExportV1` zawiera wyłącznie sygnaturę, wersję, środowisko, czas i agregaty obszaru, zatwierdzonego kodu i liczebności. Próby wprowadziły surowe dane, hasło i nazwę uczestnika do wejściowego kontekstu. W pliku pozostały tylko agregaty. STANDARD, TRANSFER i EMERGENCY odrzuciły plik przed MAIN. Sprawdzono brak zmian bazy, brak zapisu w `backupHistory` i brak nowych plików do rotacji. Tryby przyjęły na wejściu odpowiednie typy prawidłowych kopii. [Format i prywatność](30-home-backup-and-restore.md).

## 5+5 i odporność

Lokalny kandydat jest szóstą kopią w okresie 5+1. Sam plik lub status GENERATED nie uprawnia do usunięcia starszej kopii. Po sprawdzeniu zamrożonych bajtów i VERIFIED model rotuje najstarszy poprawny artefakt i zachowuje jego historię. Techniczny marker i usunięcie były atomowe w testowym magazynie. Przerwania przed i po zapisie, symulowane ENOSPC, brak lub uszkodzenie pliku na readback, wyścig B/R/T i generacji oraz utrata odpowiedzi po rotacji były objęte próbami. Twarde zakończenie podprocesu tuż po zapisie dowiodło trwałości markera i zachowania pięciu poprawnych kopii. Marker skasowano dopiero po odczytaniu właściwej akcji i receipt z utrwalonej historii MAIN. Operator osobno utrzymał pięć zewnętrznych plików, z weryfikacją po utracie odpowiedzi eksportu i bez dostępu koordynatora do chmury. Trwałość `os.replace` i `fsync` w tym modelu nie dowodzi analogicznych własności magazynu aplikacji. [A1–AF i marker](63-final-03-technical-process-contracts.md).

## Pojemność i otwarte warunki

| Granica | Wykonany dowód |
|---|---|
| 268 435 456 B pliku i payloadu | Rzeczywiste limit−1, limit i limit+1 na obu poziomach. Payload o rozmiarze pełnego limitu nie mieści się jako część obudowy z narzutem. |
| 2 097 152 B rekordu | Pełny plik z odebranym tokenem, wewnętrznymi odstępami, UTF-8 i escaping. |
| 5 000 000 rekordów i głębokość 32 | Rzeczywiste ciągi tokenów o trzech rozmiarach na granicy licznika i głębokości. Graniczne tokeny służą V0, odrębnie od dopuszczenia ich struktury i referencji. |
| Staging, 5+1 i rezerwa recovery | Pomiar współistniejących plików, osobne alternatywy, limit−1/limit/limit+1 w modelu quota, nieznana quota, nieaktualny CAS i brak obrazu. Rzeczywisty zapis syntetycznej rezerwy i użycie jej przestrzeni w modelowym odzyskaniu. |

Z 13 rodzin i 59 etykiet wykonano odmowę dla brakującego lub nieznanego obrazu dla **59/59**, a do pomiaru dostarczono pełne 19-tabelowe próbki dla **13/59**. Próbki nie udowadniają pełnego zbioru możliwych obrazów dla tych etykiet. Pozostałe 46 wierszy nie mają pełnej mierzonej próbki w 04B. Macierz wskazuje wszystkie wiersze osobno. Przyczyną dla schematu migracji jest również brak zatwierdzonego adaptera po DEC-555. Nie tworzono fikcyjnej migracji, nie skracano historii ani nie wprowadzano limitu rebuy.

**A04B-TERMINAL-IMAGES PARTIAL.** Kontrakt DEC-547 wymaga kompletnego `I(S')` dla wszystkich legalnych ścieżek z konkretnego stanu. Brak kompletnego generatora ścieżek m.in. dla importu, korekt mieszanych i następnych legalnych kroków recovery. Pomiar pojedynczego legalnego obrazu nie daje granicy dla pozostałych. **A04B-DEVICE-STORAGE PARTIAL.** Przestrzeń pliku modelowego nie dowodzi quota, retencji po ewikcji ani wykonania na iPadOS/iOS/Android. **GAP-011 OPEN.** [Warunki rachunku rezerwy](65-final-04-capacity-proof.md) · [Macierz 59 etykiet](traceability/arch-simplify-04b-results.json).

## Odtworzenie i 04C

Z czystego archiwum commita PR przy Pythonie 3.12 i Node.js 24:

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_arch_simplify_04b
python tools/spec-validation/validate.py --verify-artifacts
```

Oczekiwane odpowiednio 20/20 oraz 705/705. Walidator odtwarza artefakty i sprawdza ich zgodność bajt po bajcie, zachowując wyniki 03 i 04A. Bieg 04C może wykorzystać sprawdzony wspólny odczyt plików. Pozostaje wykonać pełne przejścia STANDARD/TRANSFER/EMERGENCY, ochronę poprzedniej gałęzi, utratę odpowiedzi MAIN/LOCAL i próby dwóch urządzeń. Recovery i finanse pozostają w 04D.

**R1.4E PAUSED · B06 OPEN · FINAL-05 OPEN · G1 BLOCKED**
