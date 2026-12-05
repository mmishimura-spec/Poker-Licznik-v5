# DEC-583 B — odpowiedzialność za backup po zwrocie lub wyjściu

**APPROVED, 2026-12-05.** Właściciel zaakceptował R01–R05 dla commita `2e1e0f85aa4702cb4271d7946ea810861f8eceb4`. Podział R06 doprecyzowuje obowiązki AUTO z DEC-580 i DEC-582. Routing i trwały status z DEC-581 zachowują moc.

| Kryterium | Zakres |
|---|---|
| R06A · DEV-04 | Stabilne, trwałe zlecenie AUTO klasy OPERATING. Jedno ID z zatwierdzonego zdarzenia, dowód źródłowego commita i aktualny kontekst przechwycenia. Odczyt wymaga aktualnego ROOT/LOCAL, lease, generacji, fencing, CAS oraz Web Locks. Ponowienie, restart lub chwilowa niestabilność nie zmieniają tożsamości obowiązku. Awaria próby backupu nie cofa finansów i nie ponawia fizycznej operacji. |
| R06B · DEV-05 · OPEN | Zapis i readback rzeczywistego pliku, atomowe potwierdzenie, awarie i bezpieczne ponowienie, rotacja 2+1+1, ochrona kopii końcowej, rewalidacja przy restore. [Kryteria DEV-05](../tasks/DEV-05.md) |

## Przekazanie do wykonawcy

Źródło stanowią trwały `CHIP_REDEMPTION_COMMITTED` i receipt właściwego commita. Przy dodatnim zwrocie to receipt FINAL i terminalny intent. Przy zerowym wyjściu to receipt NON_PHYSICAL i status EXITED powiązany z audytem. `backupId` jest ID tej akcji audytu, a pola `source` i `capture` rozróżniają zamrożony dowód zdarzenia od bieżącego obrazu, który można zapisać. Zmiana rewizji przechwycenia nie zmienia `backupId`.

Wykonawca używa `backupId` jako klucza operacyjnego, ponownie sprawdza aktualny kontekst i potwierdza, że utrwalony obraz obejmuje źródło. Tylko spójna para `backupHistory` VERIFIED i `BACKUP_VERIFIED` z właściwym ID, sumą kontrolną, bazą, środowiskiem, instalacją, generacją i rewizjami obejmującymi źródło może wygasić obowiązek w tej generacji. DEV-05 odpowiada za prawdziwy readback przed utworzeniem tej pary i za interpretację historycznych zobowiązań przy restore lub transferze. W DEV-04 weryfikowane są kryteria odczytu metadanych i odtworzenie obowiązku po przerwanym zapisie, bez deklaracji wyniku R06B.

DEC-587 umożliwia wspólne wykonanie pod ID nowszej kopii. Historyczna para VERIFIED i BACKUP_VERIFIED jest konieczna, a zakończenie pokrycia jest projekcją z rzeczywiście dostępnych bajtów. Wspólna kopia musi zawierać każde źródło i każdy receipt. [DEC-585–587](30-home-backup-and-restore.md#4-retencja-i-pojemność)
