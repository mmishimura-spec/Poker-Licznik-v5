# G1-FINAL-CLOSE — rekomendacja gotowości do implementacji

**Rekomendacja: READY. Zapisany status: G1 BLOCKED do akceptacji właściciela.** DEC-573 i DEC-574, oba APPROVED w wariancie B, rozstrzygają warunki projektowe wskazane w G1-REVIEW. Obie zależne od brakującego dowodu ścieżki kończą się bezpieczną odmową. Ustalony zakres jest wystarczająco jednoznaczny do implementacji po odrębnej zgodzie właściciela. [Rejestr decyzji](09-project-decisions.md#g1-final-close--zatwierdzenie-właściciela-2026-12-03) · [G1-REVIEW przed decyzjami](82-g1-review.md) · [Macierz końcowa](traceability/g1-final-results.json)

Na wejściu lokalny i zdalny HEAD PR #1 wskazywały `59849e3a759d9fdf12614d6406eb1b434833f514`. `main` wskazywał przodka `f450589e38cded0d6207e018f398998b6d8537fc` (0 commitów tylko na `main`, 27 tylko na PR). [PR #1](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/1)

## Rozstrzygnięte bramy

| Przypadek | Dopuszczone źródło i warunek | Skutek, odmowa i restart |
|---|---|---|
| Korekta istniejącego zapisu | Niezmienna referencja do rzeczywistej transakcji i właściwej rewizji lub finansowania. Sprawdzić właściciela, kwotę, kierunek, zależności i niewykorzystanie odwrócenia. | Legalne odwrócenie i poprawny zapis zachowują poprzednika. Zatwierdzony skutek i receipt pozostają w historii. Korekta nie ustanawia dowodu innej wypłaty. |
| Recovery wcześniejszej wypłaty | Trwały `OPERATION_INTENT` i przypisana `PHYSICAL_OBSERVATION`. Plan, obserwacja, właściciel, kwota i kierunek muszą odnosić się do tego samego skutku w tej samej generacji. Sprawdzić wcześniejsze rozliczenie i terminalny receipt. | CR02 dopuszcza rozliczenie potwierdzonej części dokładnie raz. Zgodne ponowienie odczytuje receipt. UNKNOWN i brak dowodu pozostawiają recovery. Nie ponawiać fizycznej wypłaty. |
| CR04 bez intentu | Dostępne `CashControlFact`, opis i generyczne referencje nie ustanawiają tożsamości rzeczywistej pominiętej wypłaty i nie rozstrzygają jej wcześniejszego rozliczenia. Sama kwota, data, opis, deklaracja i nowe ID również nie wystarczają. | Dodatni CR04 jest wyłączony w bieżącym kontrakcie. Odmowa przed `RECORD_COMMITTED`, bez zmiany księgi, historii i B/R/T. `FINAL_RECONCILED`, ponowne liczenie i restart nie obchodzą odmowy. Zachować rozbieżność i blokadę. |
| EMERGENCY_TAKEOVER | Odczyt i weryfikacja poprawnej EXTERNAL, dotychczasowe jawne potwierdzenia, wspólny koordynator, ochrona poprzedniej gałęzi, Web Locks i CAS. Zachować pochodzenie artefaktu, docelową generację, ROOT/LOCAL i niezmienne receipt. | MAIN i FINAL kończą przejęcie w RECOVERY_PENDING. Zgodne ponowienie nie wymienia księgi drugi raz. Dopuszczone kontrole i odczyty działają według dotychczasowych kontraktów. |
| TRANSFER_ACTIVATE/EMERGENCY | Hash i kopia potwierdzają punkt kopii, a kontrole gotówki i kolorów stan fizyczny. Jest wymagany osobny dowód pokrycia indywidualnych zobowiązań od punktu kopii albo braku późniejszych skutków, trwale powiązany z aktywacją, generacją i stanem księgi. Obecne kontrakty nie mają takiego rozstrzygalnego źródła i wiązania. | Odmowa przed PREPARE nawet przy zgodnych kontrolach i potwierdzeniach. Zachować RECOVERY_PENDING, dane i blokadę po restarcie i ponowieniu. Bez `DEVICE_ACTIVATED`, zatwierdzonego receipt, zmiany authority, B/R/T i zapisów finansowych. |

DEC-573 stosuje zatwierdzoną odmowę do CR04 bez intentu, zachowując istniejące legalne korekty i recovery CR02. Dwa nowe ID tej samej wypłaty nie zmieniają odmowy. DEC-574 zachowuje przejęcie awaryjne i dostępną historię. Te same gotówka i kolory mogą współwystępować z różnymi wierzycielami. Aktywacja STANDARD i planowanego TRANSFER zachowuje dotychczasowe warunki. [19](19-operational-recovery-and-reconciliation.md) · [64 — korekta](64-final-03-approved-cash-and-process-contracts.md#dec-573--dopuszczenie-korekty-i-recovery) · [31 — awaryjne przejęcie](31-home-device-transfer.md#5-awaryjne-przejęcie) · [58 — ACTIVATE](58-p1-final-approved-contracts.md#2-final-05--dec-548--trzy-warianty-activate) · [62 — atomiczność](62-final-03-atomic-write-and-recovery-contracts.md)

## Plan i kryteria gotowości

| Wymóg G1 | Ocena projektu |
|---|---|
| Dopuszczenie i odmowa | Rozstrzygnięte DEC-573/574. Brakująca klasa dowodu w obu przypadkach uruchamia odmowę. Kontrakty zachowują źródła legalnych operacji i obowiązujące blokady. |
| Matematyka i historia | Zachowane całkowite grosze, podwójny zapis, niezmienna historia i odwrócenia, przypisania per źródło i właściciel oraz zgodność każdego koloru bez tolerancji. |
| Atomowość i idempotencja | Zachowane trwały plan przed fizycznym skutkiem, atomowy commit księgi, CAS B/R/T, generation/epoch, fencing, receipt i Web Locks między magazynami. Odmowy CR04 i ACTIVATE nie wchodzą w etap zapisu. |
| Recovery, backup i pojemność | Zachowane recovery z uprzedniego intentu i trwałe granice obserwacji. Obowiązuje stabilny JSON NONE/SHA-256, 3+1+2, chroniony slot końcowy, rzeczywisty readback i DEC-565. CAP-01–05 określają konserwatywną rezerwę, odmowę nowego zobowiązania przed skutkiem i ochronę przyjętej operacji. |
| Plan implementacji i odbioru | Obowiązuje kolejność z 05C. Zachowano 30 scenariuszy i 17 regresji v4. Aktywny katalog ustala oczekiwania S08, S10, S11, S14, S24 i S25. S24 zachowuje import do RECOVERY_PENDING, a dodatnia aktywacja jest ograniczona zgodnie z DEC-574. S25 sprawdza blokadę mimo zgodnych agregatów i po restarcie. |

Na poziomie projektu wszystkie 14 pozycji GAP oceniono indywidualnie. Macierz podaje warunki projektu oraz dowody do wykonania podczas implementacji i przed G2. Otwarte pozostają m.in. kompletność walidacji schematów i relacji, rzeczywiste granice transakcji, niezależne wektory i fixture, śledzenie wykonań, audyt, pojemność urządzenia oraz regresja v4. Nie zamknięto żadnego GAP. [Macierz 14 GAP](traceability/g1-final-results.json) · [Plan 05C](81c-arch-simplify-05c-consolidation.md#kolejność-implementacji-po-zgodzie) · [Aktywny katalog](35-home-active-tests.json)

**G2 NOT EVALUATED.** Po uruchomieniu implementacji sprawdzić w rzeczywistej aplikacji trwałość B06, IndexedDB/Dexie, Web Locks, odczyt plików, awarie i planowany TRANSFER, quota i CAP-06, PWA oraz izolację TEST/PROD. Wykonać S01–S30 i 17 regresji v4 z audytem niezależnym, wszystkimi krytycznymi gałęziami, co najmniej 95% linii krytycznych domen i zerem Critical/High. Urządzenie docelowe ma priorytet. Włączenie wsparcia platformy wymaga jej odbioru, a publikacja odrębnej zgody. **B06 OPEN · FINAL-05 OPEN · R1.4E PAUSED.** [Warunki bram](37-home-implementation-readiness.md)

## Zmiany i walidacja

- Rejestr i indeks zachowują 572 wcześniejsze decyzje oraz dopisują DEC-573/574 z odniesieniami do zakresów i scenariuszy. Dokumenty 19, 30, 31, 58, 60–62, 64 i 77 wiążą dotychczasowe ścieżki z bramami odmowy.
- Katalog zachowuje bazowe wpisy 05B i wskazuje obowiązujące doprecyzowania sześciu scenariuszy. Schematy zachowują dotychczasowe kształty danych, 19 tabel, 55 poleceń i 85 akcji audytowych. Poprawna struktura wejścia nie uprawnia do zatwierdzenia. Istniejąca próba CR04 sprawdza księgowanie podstawionego faktu, a próba EMERGENCY dowodzi przejęcia do RECOVERY_PENDING. Wyniki tych prób mają dotychczasowy zakres i nie są dowodem wykonania nowych bram na aplikacji.
- `validate.py --check-catalog` sprawdza rejestr i indeks, komplet 14 GAP, bazę 05B, aktualizacje scenariuszy i nienaruszone dowody 05C. Kod modeli, przypadki testowe i ścisły graf schematów zachowano. Regresja jest wymagana przez CI ze względu na zmianę sprawdzania katalogu i dokumentów wejściowych. [Wyniki 05C](traceability/arch-simplify-05c-results.json)

**Wynik z czystego archiwum commita `29cd20e068a53b4452a39dfd6103524299ef5653`: 735 PASS, 0 FAIL, 0 SKIP (254,546 s).** Wszystkie 735 identyfikatorów i wynik regresji zgadzają się z zapisanym przebiegiem 05C. Lekka kontrola katalogu, rejestrów i odsyłaczy oraz porównanie wygenerowanego grafu schematów zakończyły się powodzeniem. Próby aplikacji opisane przez S08–S25 pozostają do wykonania w G2.

Odtworzenie z czystego archiwum gałęzi PR #1, z Pythonem 3.12 i Node 24.

```bash
git fetch origin codex/final-05-formal-validation
repro=$(mktemp -d)
git archive FETCH_HEAD | tar -xf - -C "$repro"
cd "$repro"
python tools/spec-validation/validate.py --check-catalog
python -m pip install -r tools/spec-validation/requirements.txt
python tools/spec-validation/validate.py --verify-artifacts
```
