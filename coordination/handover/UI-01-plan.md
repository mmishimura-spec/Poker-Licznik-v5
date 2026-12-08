# Przekazanie UI-01 — mapa ekranów, ustalenia i plan UI-02

- Od / do / Issue: Claude Code → ChatGPT (weryfikacja), właściciel (odbiór) / Issue #20, zależność #13
- Ref i HEAD SHA bazy: main `9c3576048257d55428a9ebbd2a06f1f35639af17`. Polecenie wskazuje bazę `e0a3ef6`; późniejszy main dodaje wyłącznie dokumenty `coordination/`, kod `app/` bez zmian.
- Polecenie i raport: [UI-01](../commands/UI-01.md) · [raport](../reports/claude/UI-01.md)
- Autoryzacja właściciela: oczekuje. UI-02 nieautoryzowany.

## 1. Metoda i ograniczenia

Statyczny przegląd kodu `app/ui/*` (home, installation, operations, recovery, views, chart, forms, commands, style.css). Przejrzano też powiązane interfejsy domenowe: `app/game/index.ts`, reguły poleceń w `app/game/*.ts` i obsługę lease w `app/storage/internal/writer.ts`. Normy przeczytano zgodnie z poleceniem: AGENTS.md, README, docs/36, docs/92, docs/93, raporty C2/C3 i INITIAL-ANALYSIS.

Ograniczenia:
- **Bez fizycznego iPada.** Ergonomię oceniono na podstawie CSS, struktury DOM i liczby kroków.
- **Bez dostępu do publicznego TEST.** Nie dotykano instalacji właściciela ani żadnych danych.
- **Bez uruchamiania testów.** Audyt dokumentacyjny, bez pełnej regresji (DEC-589). Ustalenia oznaczone „kod” wynikają z odczytu kodu i wymagają potwierdzenia testem w UI-02.

Wykorzystane wcześniejsze dowody: CI PR #8/#9 (home.spec, offline.spec), raporty C2/C3 oraz lokalny build TEST z INITIAL-ANALYSIS.

Klasyfikacja funkcji: **E** – istnieje w UI; **S** – celowo niedostępna w danym stanie (blokada normatywna); **U** – domena istnieje, brak UI; **I** – brak implementacji.

## 2. Stany aplikacji wpływające na UI

`app/ui/home.tsx` rozgałęzia widok według stanu bazy.

| Stan | Warunek | Co pokazuje UI |
|---|---|---|
| P – przed bilansem | LOCAL `UNASSIGNED`/`ABSENT`, brak ROOT | Gracze i definicje żetonów, bilans w Kasie, kopia konfiguracji, restore |
| T – przerwane przejście | stage ROOT/LOCAL_PREPARED, MAIN/LOCAL_COMMITTED | Tylko `ContinueInstallation`, nawigacja wyłączona |
| R – RECOVERY_PENDING | po STANDARD/EMERGENCY restore | Aktywacja, kontrola gotówki, inwentaryzacja; Gracze i Ustawienia tylko z komunikatem |
| G – gotowość / gra | FINAL/CONSISTENT | Pełne 7 sekcji; zawartość zależy od `game.status` i aktywnego intentu |
| O – tryb odczytu | brak lease tej karty | Baner „Włącz zapis”, formularze wyłączone |
| I – aktywny intent | `work.intent` | Kafelek „Operacja oczekuje na rozliczenie” (Rozgrywka, Kasa, Kasetka), pozostałe akcje zablokowane |

## 3. Mapa ekranów → funkcje

### Rozgrywka
| Funkcja | Polecenie | Stan | Klasa |
|---|---|---|---|
| Blokada przed bilansem | — | P | E (S) |
| Nowa gra (data) | SESSION_CREATE | G bez gry | E |
| Kontrola gotówki przed grą | CASH_CONTROL_START/COUNT_RECORD/RESOLVE, CASH_SHORTAGE_REPLENISH | G | E |
| Skład: dodaj/usuń uczestnika | SESSION_PLAYER_ADD/REMOVE | PREPARATION | E |
| Dopłaty, solver, akceptacja przydziału | DRAFT_SAVE_PREPARATION, ALLOCATION_ACCEPT | PREPARATION | E |
| Przydział ręczny | ALLOCATION_ACCEPT (MANUAL) | PREPARATION | E |
| Wydanie wpisowego per gracz | BUY_IN → INTENT_CONFIRM → INTENT_COMMIT | PREPARATION | E |
| Start gry | SESSION_START | PREPARATION | E |
| Dokupienie (gotówka/rezerwa, solver) | REBUY + intent | IN_PROGRESS | E |
| Zwrot żetonów: częściowy, pełny, wyjście bez żetonów | CHIP_REDEMPTION (DEC-580–582) | IN_PROGRESS | E |
| Wymiana żetonów | CHIP_EXCHANGE + intent | IN_PROGRESS | E |
| Podliczanie, szkic, powrót do gry | COUNTING_START, DRAFT_SAVE_COUNTING, COUNTING_RETURN_TO_PLAY | IN_PROGRESS/COUNTING | E |
| Inwentaryzacja w podliczaniu | CHIP_CONTROL_* | COUNTING | E |
| Rozliczenie | GAME_SETTLEMENT + intent | COUNTING | E |
| Kontrola po grze, powrót do gotowości | CASH_CONTROL_*, COMPLETED_RETURN_READY | COMPLETED | E |
| Anulowanie gry | GAME_CANCELLATION | aktywna gra; po zwrocie lub wyjściu S (DEC-580/582) | E/S |
| Aktywacja po restore | RESTORE_ACTIVATE | R | E |

### Kasa
| Funkcja | Stan | Klasa |
|---|---|---|
| Bilans otwarcia ZERO/HISTORICAL (DEC-595) | P | E |
| Kontrola gotówki | G, R | E |
| Wypłata z rezerwy (CASH_WITHDRAWAL + intent) | G | E |
| Recovery intentu | I | E |
| Przegląd rezerw wszystkich graczy | — | U: dane w `work.reserves`, widoczne tylko pojedynczo w Graczach i w składzie gry |

### Kasetka
| Funkcja | Stan | Klasa |
|---|---|---|
| Tabela stanu (dostępne, w grze, wyłączone, brak) | G | E |
| Inwentaryzacja | G, R | E |
| Zmiana zapasu, 9 wariantów (CHIP_STOCK_CHANGE + intent) | G bez aktywnej gry | E; w grze S |
| Komunikat przed bilansem | P | E |

### Historia
| Funkcja | Klasa |
|---|---|
| Lista zakończonych gier, wkład i wynik; historyczna gra DEC-595 | E |
| Korekta daty METADATA_ONLY (CORRECTION_START → DRAFT_SAVE_CORRECTION → CORRECTION) | E |
| Rezygnacja z rozpoczętej korekty (CORRECTION_CANCEL) | **U** |
| Weryfikacja dawnej historycznej gry (HISTORICAL_GAME_VERIFY) | U: dotyczy tylko starszej ścieżki niepieniężnej; DEC-595 zapisuje VERIFIED |
| Szczegóły gry (dokupienia, zwroty, ruchy) | U: tylko wkład i wynik |

### Statystyki
Przegląd KPI grupy, ranking 7 metryk, wskaźniki graczy (28 KPI), trendy CH-01–12 dla maksymalnie 6 graczy, eksport REP-01–10 (CSV/JSON/druk, pseudonimy) — wszystko **E**. Etykiety KPI grupy pokazują surowe klucze (`GKPI-07` itp.).

### Gracze
| Funkcja | Stan | Klasa |
|---|---|---|
| Lista i dodawanie | P (SetupPlayers) | E |
| Dodanie, zmiana nazwy, archiwizacja, przywrócenie | G | E |
| Rezerwa gracza | G | E |
| Zapis w trakcie restore | R | S |

### Ustawienia
| Funkcja | Stan | Klasa |
|---|---|---|
| Definicje żetonów (do 12) | P | E |
| Nowa wersja zestawu kolorów (CHIP_SET_VERSION_CREATE) | G bez aktywnej gry | E; w grze S |
| Kopia konfiguracji PRE_OPENING | P | E |
| Kopie lokalna/zewnętrzna, weryfikacja pliku z Plików | G ACTIVE | E |
| Restore STANDARD/EMERGENCY, restore konfiguracji | P, G | E; z intentem lub w R: S |
| Limit startowy (SETTING_CHANGE), motyw, instrukcja iPadOS | G | E |
| Ręczne „Sprawdź aktualizację” | G | E; **brak w P** |

Nie stwierdzono funkcji z zatwierdzonego zakresu Home, która byłaby **I** (brak implementacji w domenie). Brak śledzenia żetonów per gracz jest normą DEC-580, nie luką.

## 4. Ocena ścieżek

1. **Konfiguracja → bilans (DEC-594/595).**
   - Kolejność jest dowolna (Gracze, Ustawienia, Kasa), zgodnie z DEC-594.
   - Brakuje listy kontrolnej postępu („gracze ✓, definicje ✓, bilans —, zapas —”); operator sam musi wiedzieć, że po bilansie trzeba wejść do Kasetki i dodać zapas.
   - Tekst w `SetupColors` („Policzone ilości wpiszesz przy bilansie otwarcia”) jest sprzeczny z DEC-595: ilości wpisuje się w Kasetce przez zmianę zapasu.
   - Brak edycji nazwy i usuwania gracza przed bilansem. DEC-594 tego nie definiuje → GAP-UI-03.
2. **Start gry, 6–8 graczy.**
   - Wydanie wpisowego dla 8 graczy wymaga per gracz: „Przygotuj wydanie” → zaznaczenie pola → „Potwierdź wykonanie planu” → „Zatwierdź zapis w księdze”. To około 32 dotknięć, a każdy krok pokazuje czerwony kafelek „Operacja oczekuje na rozliczenie”.
   - Zwykłe potwierdzenie FULL (DEC-579) wygląda jak awaria.
   - Formularz dopłat, solver, przydział ręczny i lista wydań są na jednym ekranie, bez wskazania kroku.
3. **Dokupienie, wymiana, zwrot.**
   - Trzy osobne kafelki z wyborem gracza z listy rozwijanej. Brak wejścia „od gracza” (dotknij gracza → akcje).
   - W zwrocie typu „Zakończenie bez żetonów” nadal widać pola ilości. Jeden checkbox łączy zgodę gracza z potwierdzeniem zerowego stanu.
4. **Podliczanie.** Jeden formularz z 40 polami (8 graczy × 5 kolorów), autozapis na blur, bez widocznego postępu per gracz. Inwentaryzacja jest w tym samym widoku. Przycisk rozliczenia jest aktywny dopiero po komplecie, ale operator nie widzi, kogo brakuje.
5. **Historia i statystyki.** Funkcjonalnie kompletne. Rozpoczętej korekty nie da się anulować w UI. Draft CORRECTION ustawia `activeDraftId`, który blokuje `COMPLETED_RETURN_READY` i aktywację aktualizacji (`activationSafe`/`update`); wpływ na SESSION_CREATE do potwierdzenia testem.
6. **Backup i restore.** Ścieżki są kompletne, ale rozproszone. Restore jest dostępny w Ustawieniach obok preferencji, bez opisu różnicy między kopią lokalną a zewnętrzną. Kopię konfiguracji widać tylko w stanie P.
7. **Recovery.** Ta sama `Recovery` renderuje się w Rozgrywce, Kasie i Kasetce. RECOVERY_PENDING (restore) to inny mechanizm w tych samych sekcjach. Nawigacja nie oznacza, gdzie jest wymagane działanie.

## 5. Ustalenia przekrojowe

| ID | Ustalenie | Źródło | Waga |
|---|---|---|---|
| F-01 | Lease zapisu trwa 10 min (`home.tsx:186`) i nie jest odnawiany. `hasLease` porównuje tylko `ownerId`, bez `expiresAt`, więc po wygaśnięciu baner „Włącz zapis” się nie pojawia, a polecenia kończą się AUTHORITY_DENIED. Obejście: przeładowanie strony. Blokuje normalną grę trwającą godziny. Fail-closed, bez ryzyka danych. | kod | P0 |
| F-02 | Brak UI dla CORRECTION_CANCEL; rozpoczęta korekta trwale zajmuje `activeDraftId` | kod | P1 |
| F-03 | Zwykłe potwierdzenie planu prezentowane jako recovery („danger”) w trzech sekcjach | kod | P1 |
| F-04 | Brak „Sprawdź aktualizację” w stanie P; potrzebne do odroczonego testu C3 | kod | P1 |
| F-05 | Komunikat błędu tylko na górze strony; po wysłaniu długiego formularza na iPadzie może być niewidoczny | kod | P2 |
| F-06 | Nieprzetłumaczone komunikaty: `failureText` zwraca surowe `error.message` z domeny (angielskie) dla kodów spoza mapy | kod | P2 |
| F-07 | Sprzeczny tekst w `SetupColors` względem DEC-595 | kod/docs | P2 |
| F-08 | Surowe klucze KPI grupy w Statystykach | kod | P2 |
| F-09 | Filtr statystyk używa `run`, więc pokazuje „Zapisano.” i rozgłasza zmianę | kod | P3 |
| F-10 | Hero „Pula rozgrywki 0,00 zł” bez aktywnej gry; motyw dwukrotnie (rail i Ustawienia); na wąskim ekranie motyw niedostępny przed bilansem | kod | P3 |
| F-11 | Pakiet JS 845 KB w jednym bloku (INITIAL-ANALYSIS) | build | P3 |

## 6. Proponowana struktura UI

Zasady: jedna aktywna czynność na ekranie, aktywna gra na pierwszym planie, fizyczne potwierdzenia zawsze jawne, bez zmian domeny.

- **Nawigacja.**
  - iPad poziomo: rail.
  - iPad pionowo: rail zwinięty do ikon.
  - Telefon: dolny pasek z 5 pozycjami — **Stół**, **Kasa**, **Kasetka**, **Historia i statystyki**, **Więcej** (Gracze, Ustawienia, Kopie).
  - Znacznik „wymaga działania” przy sekcji z intentem, kontrolą lub blokadą.
- **Stół (dawna Rozgrywka)** — kreator etapów z paskiem kroków: Przygotowanie → Wpisowe → Gra → Podliczanie → Rozliczenie → Kontrola po grze.
  - W trakcie gry siatka kart uczestników (6–8, dwie kolumny pionowo, cztery poziomo). Dotknięcie karty otwiera arkusz akcji: dokupienie, wymiana, zwrot, wyjście.
  - Anulowanie i rzadkie akcje w menu „Więcej akcji” z potwierdzeniem.
- **Wykonanie fizyczne** — jeden wspólny arkusz dla każdego intentu w stanie PREPARED.
  - Zawiera plan (kwoty, kolory) oraz przyciski „Wykonano w całości” (DEC-579 FULL), „Nie wykonano” i „Skutek nieznany / częściowo”.
  - Ostatnia ścieżka przechodzi do pełnego widoku recovery.
  - Kolor ostrzegawczy tylko dla RECOVERY_REQUIRED i UNKNOWN.
- **Centrum uzgodnień** — jedno miejsce (pozycja w nawigacji widoczna tylko przy potrzebie) dla:
  - intentu w RECOVERY_REQUIRED,
  - kontroli gotówki i żetonów z MISMATCH,
  - RECOVERY_PENDING po restore,
  - przerwanego przejścia instalacji.
  - Zachowuje wszystkie obecne gałęzie: zakresy, kroki FINISH/REVERSE_PHYSICAL, wymiany, zwrot z dokupienia i wybór obserwacji.
- **Start / konfiguracja (stan P)** — lista kontrolna DEC-594/595: gracze, definicje, kopia konfiguracji, bilans, potem przejście do Kasetki „Dodaj policzony zapas”.
- **Kopie i odtwarzanie** — osobny ekran w „Więcej”, z opisami STANDARD/EMERGENCY oraz lokalna/zewnętrzna i ze statusem ostatniej zweryfikowanej kopii.
- **Komunikaty** — baner błędu przy formularzu (z `role=alert`) i stały pasek stanu: lease, Offline, wersja oczekująca, blokady. Pełne mapowanie kodów domenowych na polski.

## 7. Backlog UI-02 (DEC-588; klasy testów DEC-591–593)

| ID | P | Ekran | Pliki | Zależność | Kryterium odbioru | Test | Ryzyko |
|---|---|---|---|---|---|---|---|
| UI2-01 | P0 | globalny | home.tsx | — | `hasLease` uwzględnia `expiresAt`; baner „Włącz zapis” po wygaśnięciu; odnowienie przed akcją bez zmiany fencing (`takeLease` dla żywego właściciela). Nie dotyczy GAP-UI-02 (wygaśnięcie między przygotowaniem a potwierdzeniem fizycznym). | A: Playwright z zegarem: wygaśnięcie → odmowa → odnowienie → zapis; brak podwójnego wykonania | Średnie: autoryzacja zapisu |
| UI2-02 | P1 | Historia | views.tsx | — | Przycisk „Porzuć korektę” (CORRECTION_CANCEL z uzasadnieniem); po anulowaniu `activeDraftId` pusty, aktualizacja i powrót do gotowości dostępne | B: także sprawdzenie, czy draft blokował nową grę | Niskie |
| UI2-03 | P1 | Ustawienia (P) | home.tsx | — | „Sprawdź aktualizację” w stanie P i R z tą samą bramą `activationSafe` | C + test C3 (§8) | Niskie |
| UI2-04 | P1 | wspólny arkusz | recovery.tsx, operations.tsx | UI2-01 | Intent PREPARED: arkusz planu i jawne FULL/NONE/UNKNOWN; RECOVERY_REQUIRED bez zmian funkcji; żadnego automatycznego potwierdzenia | A: reuse recovery.spec/game.spec, FULL/PARTIAL/NONE/UNKNOWN, restart po MAIN | Wysokie: ścieżka fizyczna |
| UI2-05 | P1 | Centrum uzgodnień | home.tsx, recovery.tsx, installation.tsx | UI2-04 | Jedno miejsce i znacznik w nawigacji; gałęzie z §3 nadal dostępne (mapa asercji przed konsolidacją testów, DEC-589) | A: istniejące testy recovery i restore uruchomione bez utraty asercji | Wysokie |
| UI2-06 | P1 | Stół | operations.tsx (podział na pliki etapów) | UI2-04 | Kreator etapów; karty uczestników z arkuszem akcji; anulowanie w „Więcej akcji”; te same polecenia i payloady | B: scenariusz 8 graczy, start → dokupienie → zwrot → rozliczenie; C: zrzuty iPad pion/poziom | Średnie |
| UI2-07 | P1 | Podliczanie | operations.tsx | UI2-06 | Karta per gracz z postępem, lista brakujących, autozapis zachowany; rozliczenie dopiero po komplecie | B: szkic po restarcie zachowany | Średnie |
| UI2-08 | P2 | Start (P) | installation.tsx, home.tsx | — | Lista kontrolna, poprawiony tekst F-07, przejście do Kasetki po bilansie | B: DEC-595 odbiór TEST (19,99/20,00) | Niskie |
| UI2-09 | P2 | nawigacja | home.tsx, style.css | UI2-05, UI2-06 | 5 pozycji, rail iPad, „Więcej”; cele ≥48 px; obsługa safe-area | C: zrzuty 820×1180, 1180×820, 390×844 | Niskie |
| UI2-10 | P2 | globalny | home.tsx, forms.tsx | — | Błąd przy formularzu; pełne mapowanie kodów na PL (F-05/F-06) | B | Niskie |
| UI2-11 | P2 | Kasa | operations.tsx | — | Tabela rezerw wszystkich graczy (odczyt `work.reserves`) | C | Niskie |
| UI2-12 | P2 | Kopie | installation.tsx | UI2-09 | Osobny ekran kopii i odtwarzania z opisami trybów; status ostatniej kopii | A: reuse backup/import spec | Średnie |
| UI2-13 | P2 | Statystyki | views.tsx | — | Polskie etykiety GKPI; filtr bez „Zapisano.” (F-08/F-09) | C | Niskie |
| UI2-14 | P3 | globalny | vite.config.ts?, home.tsx | — | Lazy load Statystyk i solvera; F-10. Zmiana konfiguracji builda wymaga osobnej zgody. | C + offline.spec (kompletność manifestu SW) | Średnie: integralność cache SW |
| UI2-15 | P3 | Historia | views.tsx | — | Szczegóły gry z istniejącej migawki (bez nowych danych) | C | Niskie |

Proponowana kolejność: UI2-01 → 02 → 03 (wraz z testem C3) → 04 → 05 → 06 → 07 → P2 → P3. Każdy etap ma osobny odbiór; UI2-01 można wdrożyć jako pierwszą zatwierdzoną publikację UI.

## 8. Odroczony test aktualizacji C3 (warunek pierwszego wdrożenia UI)

Wykonuje właściciel na iPadOS, na instalacji TEST z danymi syntetycznymi, po zielonym CI i osobnej zgodzie na publikację.

1. Stan przed publikacją: 3 gracze i 5 definicji (1/5/10/25/100) w stanie P. Pobrać „Kopię konfiguracji” do Plików i zapisać jej SHA-256.
2. Publikacja zatwierdzonej kompilacji UI (np. UI2-01 + UI2-03).
3. **Odroczenie w niestabilnym stanie:** baner „Aktualizacja poczeka na stabilny stan”, przycisk wyłączony.
   - W stanie P jedyny bezpieczny sposób to aktywna operacja (`busy`) lub przerwane przejście, a tych nie należy wywoływać na instalacji właściciela.
   - Wariant z aktywną grą wymaga bilansu i operacji finansowych → GAP-UI-01.
4. **Aktywacja w stabilnym stanie:** „Aktywuj aktualizację” → przeładowanie → nowa wersja; 3 graczy i 5 definicji bez zmian; ponowna kopia konfiguracji ma tę samą zawartość (porównanie pól graczy i definicji).
5. Restart offline po aktualizacji i ponowne sprawdzenie danych.

## 9. GAP i pytania do właściciela (bez rozstrzygania)

- **GAP-UI-01:** czy odroczenie aktualizacji w „niestabilnym stanie” może być sprawdzone w osobnym profilu TEST (np. Chromium lub druga instalacja syntetyczna) zamiast na instalacji właściciela, czy wymaga bilansu ZERO i otwartej gry na iPadzie?
- **GAP-UI-02:** czy UI może po jawnym potwierdzeniu FULL od razu wykonać INTENT_COMMIT w tej samej czynności operatora (dwa trwałe kroki, bez automatycznego potwierdzenia), aby skrócić wydanie wpisowego? Do tego czasu UI2-04 zachowuje osobny przycisk.
- **GAP-UI-03:** edycja nazwy i usuwanie gracza oraz definicji przed bilansem — DEC-594 tego nie określa.
- **GAP-UI-04:** docelowa długość lease i automatyczne odnawianie w trakcie aktywnej pracy — wymaga potwierdzenia zgodności z DEC-065, Web Locks i fencing.

## 10. Dowody i ograniczenia

- Przegląd kodu na `9c35760`.
- Mapowanie poleceń: 41 z 43 poleceń reguł gry (`app/game/*.ts`) ma UI; bez UI pozostają CORRECTION_CANCEL i HISTORICAL_GAME_VERIFY. Polecenia przejść (OPENING_BALANCE, RESTORE, EMERGENCY_TAKEOVER, RESTORE_ACTIVATE) mają UI.
- Nie wykonano: testów Playwright, uruchomienia na iPadzie ani w TEST, pomiarów czasu. F-01 i F-02 wymagają testu potwierdzającego w UI-02.
- G2 NOT EVALUATED, GAP-012 OPEN, PROD nieautoryzowany. Nie zmieniano kodu, reguł, schematu, kontraktów ani konfiguracji Vercel.
