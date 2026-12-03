# ARCH-SIMPLIFY-04A — walidacja polityki backupu DEC-560

Punkt odniesienia to `13f95e58e76360a6988b232e4e4a0bed56066f41`, 652 wcześniejsze testy PASS. Przed zmianami lokalny HEAD i zdalna gałąź PR #1 wskazywały ten commit. Pobrany `main` wskazywał `f450589e38cded0d6207e018f398998b6d8537fc` i był przodkiem gałęzi PR, z różnicą 0 commitów tylko na main i 17 tylko na gałęzi. **R1.4E PAUSED · B06 OPEN · FINAL-05 OPEN · G1 BLOCKED.** [Polityka zatwierdzona](30-home-backup-and-restore.md) · [Konsolidacja](77-arch-simplify-03.md).

## Wynik

**12/12 zdarzeń i 7/7 punktów awarii zweryfikowano behawioralnie w formalnym modelu. Pełny przebieg dał 685 PASS, 0 FAIL, 0 SKIP.** Zachowano wszystkie 652 istniejące przypadki z niezmienionymi asercjami i wykonano 33 nowe. Nie zmieniono schematu ani katalogów tabel, poleceń i audytu. Macierz zawiera wykonany test, decyzję, kontrakt i wynik dla każdego wymagania. [Wyniki maszynowe](traceability/arch-simplify-04a-results.json) · [Testy](../tests/spec/test_arch_simplify_04a.py).

Model zapisuje rzeczywiste transakcje SQLite z syntetycznymi pozycjami księgi, ruchami, audytem i receipt. Odróżnia zaakceptowany commit od niedopuszczonego polecenia, abort i ponowny odczyt receipt. Klasyfikator przyjmuje zatwierdzony audyt i pozycje, z których wylicza między innymi rzeczywistą zmianę rezerwy i wypłatę przypisaną do REFUND. Kopie eksperymentalne powstają na dysku poza commitem finansowym. Dwie dodatkowe próby wykorzystują pełne 19-tabelowe obrazy zatwierdzonego dokupienia i wymiany oraz aktywną kopię sprawdzoną przez walidator V0–V6. Próby preflight migracji i transferu kończą się na dopuszczeniu lub odmowie guardu. Nie wykonują zmiany wersji ani importu. [Wzorce księgowań](15-financial-scenarios.md) · [Atomowość](62-final-03-atomic-write-and-recovery-contracts.md).

## Zdarzenia DEC-560

Dla każdego zdarzenia po commicie sprawdzono skutek w dzienniku, wymagalność lub brak kopii, odrzucenie bez zmian i odtworzenie receipt bez powielenia. Dla migracji i transferu sprawdzono odrębne dopuszczenie pod CAS za pomocą obu aktualnych kopii. Rozpoznanie przygotowania odpowiada utworzeniu sesji. Zmiana rezerwy będąca wyłącznie częścią zwykłego anulowania podlega jego szczególnemu wierszowi NONE. Przy anulowaniu ze zwrotem wymagany jest powiązany rzeczywisty wypływ dla REFUND, a korekta samych metadanych nie uruchamia wiersza korekty finansowej. [DEC-560 i aktualność](30-home-backup-and-restore.md#3-ostateczna-polityka-dec-560).

| Zdarzenie | Lokalny | Zewnętrzny | Wynik modelu |
|---|---|---|---|
| Przygotowanie gry | NONE | NONE | PASS |
| Rozpoczęcie gry | AUTO | RECOMMENDED | PASS |
| Rebuy | AUTO | NONE | PASS |
| Wypłata | AUTO | NONE | PASS |
| Zmiana rezerwy | AUTO | NONE | PASS |
| Wymiana żetonów | AUTO | NONE | PASS |
| Rozliczenie | AUTO | REQUIRED | PASS |
| Zwykłe anulowanie | NONE | NONE | PASS |
| Anulowanie ze zwrotem | AUTO | NONE | PASS |
| Korekta finansowa | AUTO | RECOMMENDED | PASS |
| Przed migracją | REQUIRED | REQUIRED | PASS |
| Przed transferem | REQUIRED | REQUIRED | PASS |

Odroczona kopia zostaje wykonana raz po osiągnięciu stabilności, również w aktywnej grze. Model odmawia przy nieterminalnym intencie, UNKNOWN, rozbieżności lub niedokończonym procesie. Rozpoznaje kilka skutków jednego commita, lecz wykonuje jedną lokalną kopię. Brak timerów, harmonogramów, ustawienia interwału i przypomnień sprawdzono w aktywnych kontraktach i modelu. Automatyczna kopia lokalna po rebuy nie wymaga dodatkowego potwierdzenia ani eksportu. Oddzielne awarie nadal zapisują rzeczywisty komunikat techniczny i nie zmieniają obowiązujących blokad. Weryfikacja rzeczywistego UI jako wyniku wdrożeniowego pozostaje PARTIAL w ramach tej walidacji modelowej. [Kontrakt kopii](30-home-backup-and-restore.md) · [Polecenia i błędy](40-p1-settings-errors-commands.md) · [Artefakt i readback](63-final-03-technical-process-contracts.md).

## Awaria i restart

| Punkt wstrzyknięcia | Sprawdzony wynik modelu |
|---|---|
| Przed zatwierdzeniem finansowym | **PASS.** Wycofano transakcję łącznie z audytem i receipt. Nie rozpoczęto kopii z odrzuconego skutku. |
| Po commicie przed backupem | **PASS.** Po restarcie journal wskazuje ten sam zatwierdzony skutek. Retry odczytuje receipt, a odrębna próba wykonania kopii domyka oczekującą pracę. |
| Podczas generowania | **PASS.** Księga i starszy plik zachowane. Oczekująca kopia nadal wymaga wykonania. |
| Podczas częściowego zapisu | **PASS.** Częściowy plik tymczasowy nie jest poprawną kopią. Starsze bajty zachowane, próba powtórzona. |
| Podczas readback | **PASS.** Brak VERIFIED, faktyczny błąd techniczny zapisany, księga bez drugiego skutku. |
| Po zapisie przed utrwaleniem wyniku | **PASS.** Zarówno przerwana próba, jak i twarde zakończenie podprocesu zachowują poprzedni plik. W drugim przypadku nie powstaje nawet techniczny receipt. Ponowny proces czyta i weryfikuje zachowany kandydat. |
| Po restarcie procesu | **PASS.** Jeden świeży proces przerwano w readback, drugi zweryfikował kopię. Zatwierdzone pozycje i wcześniejsze bajty były identyczne. |

Przy testach awarii sprawdzano zawartość zatwierdzonej księgi, obecność receipt, brak drugiego skutku po replay oraz niezmienione bajty wcześniejszej poprawnej kopii. Rotacja 5+5, granice rozmiaru, pełna integralność i diagnostyka wymagają osobnego zakresu 04B. [Macierz awarii](traceability/arch-simplify-04a-results.json).

## Obowiązek po rozliczeniu

Aktualizacja po 04A. DEC-565 B dopuszcza rozpoczęcie kolejnej gry przy zaległym obowiązku. A04A-NEXT-GAME zamknięto po dowodach 04B. Poniżej historyczny wynik 04A. [Raport 04B](79-arch-simplify-04b.md).


Po rozliczeniu obowiązek REQUIRED pozostaje po błędzie zapisu, po restarcie i po samym EXPORTED. Zamyka go modelowy VERIFIED po faktycznym readback aktualnej kopii. RECOMMENDED przy starcie i korekcie pozostaje zaleceniem. Zmiana rewizji między zapisem a utrwaleniem wyniku odrzuca próbę uznania starego punktu za bieżący. Brak odczytywalnego pliku mimo VERIFIED, sam EXPORTED albo nieaktualny punkt nie zaspokajają bram migracji i transferu. Wszystkie pola aktualności są porównywane pod bieżącym kontekstem. Zatwierdzone rozliczenie pozostaje w księdze nawet przy błędzie eksportu. [Aktualność i obowiązki](30-home-backup-and-restore.md#2-stabilność-i-aktualność) · [Techniczny readback](63-final-03-technical-process-contracts.md#1-backup--tożsamość-i-rzeczywiste-etapy).

**A04A-NEXT-GAME — BLOCKED do decyzji właściciela.** DEC-560 wymaga zewnętrznej kopii po rozliczeniu. Kontrakt nie określa, czy jej brak po przejściu obowiązujących kontroli fizycznych blokuje następną grę. Wyraźne bramy aktualnych kopii są określone przed migracją i transferem. Model zachowuje wymagalność kopii po rozliczeniu, lecz nie dopisuje nowej bramy do SESSION_START. Rozstrzygnięcie ma określić, czy po zwykłych kontrolach zaległa kopia ma być wyłącznie obowiązkiem operatora, czy ma stanowić dodatkowy warunek rozpoczęcia. Zakres obowiązujących blokad gotówki i kolorów pozostaje. [Kontrole fizyczne](19-operational-recovery-and-reconciliation.md) · [Macierz poleceń](62-final-03-atomic-write-and-recovery-contracts.md).

## Dalszy etap i odtworzenie

Rekomendacja dla **ARCH-SIMPLIFY-04B** to rozpoczęcie niezależnych prób pełnych plików NONE, limitów bajtów i rezerwy, trwałej rotacji 5+5 oraz odrzucenia diagnostyki przez restore. Do rozstrzygnięcia A04A-NEXT-GAME nie dopisywać do tych prób nowego warunku rozpoczęcia gry. Pełne ścieżki restore i transferu pozostają w 04C.

Z katalogu repozytorium lub czystego archiwum commita, przy Pythonie 3.12 i Node.js 24:

```sh
python -m pip install -r tools/spec-validation/requirements.txt
PYTHONPATH=tools/spec-validation:tests/spec python -m unittest -v test_arch_simplify_04a
python tools/spec-validation/validate.py --verify-artifacts
```

Oczekiwane wyniki to 33/33 oraz 685/685. Weryfikacja odtwarza i porównuje schemat oraz artefakty bajt po bajcie. Tryb zapisu artefaktów zwraca `2`, dopóki FINAL-05 jest OPEN.
