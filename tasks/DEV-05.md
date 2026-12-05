# DEV-05 — plan i kryteria odbioru

Uruchomienie wymaga odrębnej autoryzacji właściciela. Zakres obejmuje backup 3+1+2, restore, transfer i EMERGENCY według [planu implementacji](../docs/84-implementation-start.md). Obowiązuje DEC-583 B. R06A należy do DEV-04. **R06B OPEN.**

## R06B — kryteria odbioru

1. Dla zatwierdzonego zwrotu i zerowego wyjścia zapisać pod ID z R06A dokładnie jedną kopię operacyjną w formacie NONE z SHA-256. Po odczycie zweryfikować pełny obraz, typ, gałąź, tożsamość zlecenia, zdarzenie źródłowe i rewizje. Podmiana generacji, lease, fencing lub CAS podczas przygotowania albo potwierdzenia wymaga odmowy i ponownej kwalifikacji.
2. Przerwać przed zapisem, w trakcie zapisu, po zapisie przed readback i po readback przed potwierdzeniem. W każdym przypadku zweryfikować zachowanie zatwierdzonego skutku finansowego i brak fizycznego replay. Zlecenie pozostaje oczekujące albo jest uznane tylko przy trwałym, zgodnym dowodzie zakończenia. Próba ponowienia oraz równoległych wykonawców daje jeden ukończony efekt dla danego ID. Po poprawnym readback utrwalić zgodne VERIFIED i BACKUP_VERIFIED atomowo.
3. Na co najmniej czterech zweryfikowanych kopiach operacyjnych wykazać rotację do trzech poprawnych plików. Wstrzyknięta awaria nowej kopii przed potwierdzeniem zachowuje wcześniejszy poprawny zestaw. Zdarzenie zwrotu lub zerowego wyjścia pozostawia nienaruszoną odrębną kopię końcową i dwa sloty zewnętrzne. Kopię końcową zastępuje kolejny zweryfikowany settlement zgodnie z polityką 3+1+2.
4. Odzyskać pełny obraz w rzeczywistym środowisku docelowym i ponownie zweryfikować tożsamość, terminalny intent i receipt obu stylów wyjścia, saldo i kolory, blokadę anulowania oraz historyczną generację dowodów. Przetestować kopię starszą, błędny checksum, dowód nieobejmujący źródła i rozbieżności ROOT/LOCAL. Żaden przypadek nie powtarza zapisu finansowego ani ruchu fizycznego. Transfer pozostaje pod dotychczasowymi bramami.
