# FINAL-05-R1.4C — samowystarczalność trwałych dowodów

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.

**B06 OPEN.** Obowiązujące kontrakty wystarczają do ponownej walidacji rozdzielnych księgowań w sprawdzonym przypadku B04 oraz planowanej wymiany z zachowanym planem w sprawdzonym przypadku B05. Wykonane kontrprzykłady wykazują brak trwałego dowodu tożsamości faktu B03 oraz granicy nieplanowanej wymiany B05. **659 testów PASS, 0 FAIL, 0 pominiętych**, w tym 653 zachowane przypadki z `51be5c8979437d9e8671b7701cd9f9906328dbd1`. **GAP-001 OPEN, FINAL-05 OPEN, G1 BLOCKED.** [Wyniki maszynowe](traceability/final-05-results.json) · [Macierz B06](traceability/final-05-r1-invariant-coverage.json).

## Granica zaufania i przebieg

`VerifiedEvidence` pozostaje argumentem wyłącznie warunkowego orakla `review_oracle_candidate` i jego wewnętrznych reguł. Wynik orakla obowiązuje przy podanych przez test świadectwach. Trwałe ścieżki dopuszczenia, uruchomienia, odczytu snapshotu, backupu i restore korzystają z zapisanych rekordów, bieżącego LOCAL/ROOT i obowiązujących reguł. Ich interfejsy odrzucają przekazanie argumentu `verified`. Dokument 34 §2 wymaga kontroli przy starcie i restore. Format kopii zawiera trwały obraz i kontrolę integralności bajtów. Suma kontrolna kopii wiąże jej treść z nagłówkiem. Nie potwierdza fizycznego zdarzenia. [V0–V6](34-home-contracts-and-safety.md#2-walidacja) · [Backup](30-home-backup-and-restore.md) · [ROOT i kopia](61-final-02-root-history-and-backup-contracts.md).

Testy zapisują syntetyczny obraz 19 tabel w SQLite jako trwale zatwierdzony plik modelu, a później uruchamiają świeży interpreter z plikiem bazy, kopią NONE oraz proponowanym obrazem MAIN. Kopia powstaje również dla prób ujemnych jako wejście testowe z poprawną sumą kontrolną. Walidator odrębnie sprawdza, czy obraz może przejść backup i restore. Dopuszczone obrazy przechodzą MAIN i FINAL ze zmianą generacji i obowiązkową kontrolą fizyczną. Drugi świeży interpreter otwiera ponownie zapisany obraz FINAL. Dla odmowy plik zawiera wyłącznie wcześniejszy zapis, a proponowany cel jest sprawdzany osobno bez instalacji. SQLite służy wyłącznie jako nośnik modelu testowego. [Testy pełnego cyklu](../tests/spec/test_r14c_lifecycle.py).

| Próba | Dopuszczenie operacji | Świeży start i walidacja kopii | Restore i walidacja po restarcie |
|---|---|---|---|
| B03 — rekonstrukcja rzeczywistej dopłaty | Orakl przyjmuje z tożsamością faktów. Trwała ścieżka odmawia i zwraca poprzedni obraz z blokadą. | Świeży start i walidacja spakowanej kopii zwracają B03. | Źródło odrzucone. Proponowany cel także zwraca B03. Brak zapisu MAIN i FINAL. |
| B04 — odrębne transakcje RESERVE | Trwała ścieżka przyjmuje dwa finansowania z osobnymi pozycjami i referencjami. | Świeży start i kopia przechodzą bez świadectwa. | MAIN, FINAL i drugi restart przechodzą. Księga, intenty i ruchy zachowują referencje oraz treść. |
| B04 — wspólna partia | Zachowany podział CASH i carry daje jedno rozwiązanie lub kilka rozwiązań. | Osobny świeży proces odczytuje projekcję reguły z JSON i odtwarza odpowiednio przyjęcie lub `AMBIGUOUS`. | Próba wspólnej partii ogranicza się do projekcji przypisania. Pełny cykl wykazuje przypadek odrębnych transakcji. |
| B05 — planowana wymiana | Zapisany plan, wybrane fakty i przypisania wystarczają w sprawdzonym przypadku. | Świeży start i kopia przechodzą. | MAIN, FINAL i drugi restart przechodzą z identycznym trwałym intentem. |
| B05 — nieplanowana wymiana | Orakl przyjmuje wyłącznie przy udokumentowanych granicach. Trwała ścieżka zwraca poprzedni obraz i `RECOVERY_REQUIRED`. | Świeży start i walidacja spakowanej kopii zwracają B05. | Źródło odrzucone. Proponowany cel także zwraca B05. Brak zapisu MAIN i FINAL. |

## Minimalne kontrprzykłady

**B03.** Kompletna powiązana partia DEC-553 ma rzeczywiste przyjęcie 2000, zwrot 500 i przypisanie 1500 do puli. Typowane fakty mają wewnętrzne ID, przypisania pozycji i odwołanie do inwentaryzacji. Te same zapisane wartości mogą opisywać ponownie zgłoszony wcześniejszy fakt fizyczny albo osobny fakt o tej samej kwocie i tym samym właścicielu. Samo odwołanie do inwentaryzacji oraz dopuszczalny brak `occurredAt` nie identyfikują fizycznej płatności. Test zachowuje identyczny obraz i usuwa wyłącznie oraklowe powiązanie faktu z fizycznym źródłem. Wynik zmienia się z akceptacji na `funding_fact_reuse_or_identity_unknown`. DEC-542 i DEC-551 rozdzielają referencję wewnętrzną od potwierdzenia operatora. DEC-553 i DEC-554 wymagają potwierdzonych faktów i ich jednokrotnego użycia w zachowanej historii. [Dowód kasowy](64-final-03-approved-cash-and-process-contracts.md) · [Rekonstrukcja](66-final-04-approved-funding-reconstruction.md) · [Zamknięcia finansowania](58-p1-final-approved-contracts.md).

**B04.** Wspólny zapis może zachować dokładny podział pozycji CASH, a nadal dopuścić permutację części bezgotówkowej między dwoma `fundingId`. Świeży proces rozróżnia przypadek o jednym rozwiązaniu od takiej permutacji. Dotychczasowy kontrakt wystarcza do odmowy i do obsługi sprawdzonych przypadków, w których zapis identyfikuje pozycje jednoznacznie. Szerszą akceptację partii z nierozstrzygalnym carry można rozważyć wyłącznie po doprecyzowaniu trwałej alokacji. [Przypisanie gotówki w transakcjach grupowych](48-p1-fin-final-contracts.md#2-przypisanie-gotówki-w-transakcjach-grupowych).

**B05.** Dwie strony wymian mają łącznie po 30. Cztery fakty zapisane jako ruchy `INVENTORY_ADJUSTMENT` dopuszczają pary 10↔10 i 20↔20 lub skrzyżowane 10↔20 i 20↔10. Przy identycznym obrazie orakl przyjmuje pierwsze granice i odrzuca drugie jako `exchange_boundary_unbalanced`. `ChipAssignment` wiąże fakt z ruchem. `ChipCompensation` paruje przeciwne ruchy określonego koloru, nominału i wersji. Obecny kontrakt nie nadaje `operationId` dla nieplanowanych ruchów znaczenia jednej potwierdzonej fizycznej wymiany. DEC-111/113/532/533/534/535/550 wymagają zgodnego fizycznego rozliczenia i utrzymania recovery przy braku dowodów. [Kontrakty recovery](19-operational-recovery-and-reconciliation.md) · [Przypisania i kompensacje](47-p1-fin-evidence-and-corrections.md) · [Macierz ruchów](58-p1-final-approved-contracts.md).

## Warianty i decyzja właściciela

| Wariant | Konsekwencje | Zatwierdzenie |
|---|---|---|
| A — utrzymać odmowę przy niedostatecznych dowodach | Sprawdzone ścieżki z samowystarczalnym zapisem przechodzą. Nierozstrzygalne rekonstrukcje i wymiany pozostają zablokowane. B06 pozostaje otwarty dla pełnego cyklu. | Stosowanie obecnej odmowy nie wymaga nowej decyzji. Formalne ograniczenie obowiązującego zakresu wymaga decyzji właściciela. |
| B — zatwierdzić trwałą proweniencję fizycznych faktów oraz wymian | Trwały zapis musiałby określać wiarygodne źródło i zakres unikalności fizycznego faktu oraz potwierdzoną grupę identyfikatorów obserwacji jednej wymiany. Powiązania i jednokrotne użycie trzeba móc sprawdzić w historii i kopii. Wymaga oceny limitów kopii i zgodności z bazą wersji DEC-555. | Wymagana decyzja właściciela o źródle, wiązaniu, retencji, wersjonowaniu i sposobie weryfikacji. |
| C — zatwierdzić osobny trwały rejestr poświadczeń powiązany z kopią | Nowy kontrakt musiałby dowodzić tożsamości, dostępności offline po restore oraz integralności i kompletności wiązania z obrazem. Zależność od rejestru poza samą kopią wpływa na odtwarzanie z jednego pliku. | Wymagana decyzja właściciela dotycząca modelu zaufania i przenośności. |

Rekomendowany wariant B dla pełnego cyklu B03 i nieplanowanego B05. Przed zmianą schematu właściciel powinien ustalić, czy któryś istniejący typ dowodu może zgodnie z kontraktem zachować te wiązania, czy potrzebne jest jawne rozszerzenie. Sam nowy identyfikator bez potwierdzonego związku z faktem nie rozwiązuje problemu. Do zatwierdzenia obowiązuje wariant A. **V2, V3, V4, DBI-12 i DBI-24 pozostają PARTIAL.** [Kontrakt DEC-554](58-p1-final-approved-contracts.md) · [Kontrakt bazowy DEC-555](61-final-02-root-history-and-backup-contracts.md) · [Macierz pokrycia](traceability/final-05-r1-invariant-coverage.json).

## Niezależne odtworzenie

Wymagane są Python 3.12 i Node.js 24. Polecenia wykonaj z katalogu repozytorium na gałęzi PR #1.

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_r14c_lifecycle
python tools/spec-validation/validate.py --verify-artifacts
```

Oczekiwany kod obu poleceń walidacyjnych to `0`. Pierwszy przebieg wykonuje sześć prób R1.4C. Drugi wykonuje 659 testów i porównuje wygenerowane artefakty bajt po bajcie. Tryb `--write-artifacts` regeneruje wyniki i zwraca `2` przy nadal otwartym FINAL-05.
