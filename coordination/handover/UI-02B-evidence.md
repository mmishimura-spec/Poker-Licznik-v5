# UI-02B — dowody, mapa kryteriów i mapa asercji

- Polecenie: UI-02B READY / APPROVED, Issue #20 (2026-12-09). Baza main `3723f3bcf51709bde4e30b8c356fce73677adde6`, gałąź `claude/ui-02b`; SHA wyniku w PR.
- Normy: [kryteria UI-02B](../acceptance/UI-02.md) · [plan UI-01 §3, UI2-04–05](UI-01-plan.md) · [GAP-UI-02 B](../decisions/UI-02-GAP.md) · [DEC-579](../../docs/87-dec-579-plan-confirmation.md) · [kontrakt V2](../../docs/as06-writer-v2.md) · [raport](../reports/claude/UI-02B.md)

## 1. Zmiany (wyłącznie UI; bez domeny, schematu, kontraktów, silnika zapisu, backupu i SW)

| Plik | Zakres |
|---|---|
| `app/ui/recovery.tsx` | **UI2-04.** Wspólny arkusz `PlanSteps` dla wszystkich operacji z intentem (wpisowe, dokupienie, wypłata, wymiana, zwrot, zapas, rozliczenie, anulowanie, uzupełnienie niedoboru). Pokazuje kierunek, kwotę, właściciela, kolor, nominał, liczbę, skąd i dokąd oraz sumy gotówki i żetonów. Polskie nazwy operacji i stanów. Normalny PREPARED to neutralny arkusz „Wykonaj czynność fizyczną”, nie alarm. PHYSICAL_CONFIRMED bez kroków to „Dokończ zapis w księdze”, bez ponownej instrukcji wykonania. Pozostałe stany zachowują dotychczasowy widok recovery. |
| `app/ui/recovery.tsx` | **GAP-UI-02 B.** „Potwierdź wykonanie i zapisz” (z obowiązkowym checkboxem) wysyła `INTENT_CONFIRM` z `PLAN_CONFIRMED` i aktualnym `planHash`. Potem odczytuje trwały stan. Dopiero gdy ten sam intent jest PHYSICAL_CONFIRMED bez kroków recovery, wysyła osobne `INTENT_COMMIT`. Dwie koperty, dwa commity, dwie rewizje. Błąd, utracona odpowiedź albo inny stan zatrzymują akcję bez ponowienia. NONE/UNKNOWN/PARTIAL/szczegółowe FULL, wymiany poza planem, kroki recovery i RECOVERY_RESOLVE bez zmian i bez skrótu. |
| `app/ui/reconciliation.tsx` (nowy) | **UI2-05.** `reconciliationItems` zbiera z workspace przyczynę, stan i wymagane działanie: przerwaną instalację, restore (R), intent, kontrole gotówki i żetonów oraz ich wymagania, blokady `safetyGates.locks`, niedokończony proces lub migrację i rozpoczętą korektę. `Reconciliation` renderuje listę oraz istniejące `Activate`, `Recovery`, `CashControl` i `ChipControl`. |
| `app/ui/home.tsx` | Sekcja „Uzgodnienia” z licznikiem (opis dostępności „Wymagane działania: N”). Przy przerwanej instalacji jest to jedyna dostępna pozycja nawigacji. Dotychczasowe miejsca (Rozgrywka, Kasa, Kasetka, Historia) bez zmian. Komunikat `PLAN_CONFIRMED_STATE_CHANGED`. |
| `app/style.css` | Style arkusza, listy uzgodnień, licznika; dolny pasek 8 pozycji przy ≤640 px. |

Bez lease i fencing. Brama V2 przed akcją (świeży odczyt, `VIEW_STALE`), Web Locks bez fallbacku, CAS, receipt i idempotencja działają jak w R3.

## 2. Mapa kryteriów UI-02B

| Kryterium | Wynik | Dowód (`tests/browser/ui-02b.spec.ts`, chyba że wskazano inaczej) |
|---|---|---|
| Spójny formularz wszystkich fizycznych operacji | PASS (Chromium) | Jeden komponent dla każdego intentu, niezależnie od sekcji. Wpisowe (T1, T9), zapas (ui-02a A5, `pre-opening-ui`), restore i kontrole (T7). |
| Jednoznaczne kwoty, nominały, czynności | PASS | T1: „Przyjmij do kasy 2,00 zł · od Alicja”; kolor · szt. × nominał · skąd → dokąd · gracz; sumy. Zrzuty C. |
| Standardowe potwierdzenie nie wygląda jak awaria | PASS | T1: nagłówek „Wykonaj czynność fizyczną”, kafelek bez klasy `danger`. |
| Jawny FULL/PARTIAL/NONE/UNKNOWN zgodnie z domeną | PASS | T1 (FULL), T6 (PARTIAL → NONE → UNKNOWN, RECOVERY_REQUIRED), `home.spec` (UNKNOWN → NONE → CANCEL_NO_NET_EFFECT). |
| Brak automatycznego potwierdzania | PASS | T1: bez checkboxa nic nie zapisano. T2/T3: po błędzie lub utracie odpowiedzi COMMIT nie jest wysyłany, restart nie powtarza. |
| GAP-UI-02 B: dwa trwałe kroki w jednej akcji, bez łączenia transakcji | PASS | T1: 2 korelacje i 2 rewizje biznesowe; audyt INTENT_PHYSICAL_CONFIRMED + BUY_IN/CARRY_IN/INTENT_COMMITTED. |
| Przerwanie CONFIRM → COMMIT, restart | PASS | T2: wstrzyknięta awaria COMMIT → PHYSICAL_CONFIRMED, księga bez zmian. Restart → „Dokończ zapis”, jeden commit, oracle. |
| Utrata odpowiedzi | PASS | T3: potwierdzenie zapisane, odpowiedź utracona → COMMIT nie wysłany. Po restarcie jeden INTENT_COMMITTED. |
| Stary kontekst / kontrakt, duplikat, receipt | PASS | T4: widok nieaktualny po obserwacji z innego dokumentu → `VIEW_STALE`, baza bez zmian, brak skrótu. T5: podwójne dotknięcie → jedna para poleceń; koperta ze starego kontekstu odrzucona, bez zmian. |
| Niezależny oracle finansowy | PASS | T1/T2/T5: z planu i surowych wierszy IndexedDB. Każda transakcja Wn = Ma, delta konta CASH = plan, ruchy żetonów = ilości planu. |
| Centrum udostępnia wszystkie ścieżki recovery (§3) | PASS (Chromium) | T6: intent (rozliczenie, obserwacje, NONE/UNKNOWN). T7: kontrola gotówki (start, rozbieżność, ponowne liczenie, zakończenie), korekta → Historia. T8: restore R (aktywacja, gotówka, żetony, aktywacja z centrum). T9: przerwana instalacja. Kompensacje, kroki recovery i UNPLANNED: te same komponenty, istniejące dowody silnika w `game.spec` bez zmian. |
| Informacja o blokadzie, przyczynie i działaniu | PASS | Lista: przyczyna, „Stan: …”, działanie. Licznik z opisem dostępności. Blokady `safetyGates.locks` mapowane na polskie przyczyny. |
| Przerwanie bez utraty danych i podwójnego księgowania | PASS | T2, T3, T5; ui-02a A5 (uśpienie i restart przy PREPARED). |
| Zabezpieczenia finansowe i odtworzenie | PASS (Chromium) | Brak zmian silnika. Pełny zestaw 87/87, `backup*.spec`, `import.spec`, PWA. |
| Widok iPad | PASS (Chromium) / iPad NOT RUN | C: 820×1180 i 390×844 bez poziomego przewijania, przycisk ≥44 px, zrzuty. Fizyczny iPad do osobnego odbioru. |

## 3. Mapa zachowanych asercji (DEC-589; zmienione testy, bez usuwania asercji)

| Test | Przed | Po | Zachowanie |
|---|---|---|---|
| `tests/pre-opening-ui.ts` (zapas) | checkbox → „Potwierdź wykonanie planu” → „Zatwierdź zapis w księdze” | checkbox → „Potwierdź wykonanie i zapisz” | Stan końcowy „Niebieski 600” nadal sprawdzany. Rozdzielność CONFIRM/COMMIT: ui-02b T1. |
| `home.spec` L94 | nagłówek recovery zaraz po przygotowaniu | nagłówek arkusza; po „Skutek nieznany” nagłówek recovery | Wszystkie dalsze asercje (UNKNOWN wyłączone, CANCEL_NO_NET_EFFECT, 0,00 zł, restart) bez zmian. |
| `ui-02a` A5 | dwa kliknięcia | jedno kliknięcie | Dokładnie jeden ruch 7 szt., jeden COMMITTED, „Czerwony 307”, finanse bez zmian po restarcie. |

## 4. Polecenia

- typecheck, lint: PASS. Build TEST/PROD: PASS.
- `node --import tsx --test tests/app/*.test.ts`: 190/190 (lokalnie Node 22, bez `--test-isolation`).
- `playwright test` (pełny zestaw przeglądarkowy): 87/87, w tym 10 nowych `ui-02b`.
- `playwright test -c playwright.pwa.config.ts`: 2 PASS, 2 SKIP (wymagają zmiennych). Test dwóch buildów main `3723f3b` → UI-02B z `UI02A_BASE_DIR`: PASS.
- NOT RUN: fizyczny iPad, C3 na publikacji TEST (obowiązkowy przy kolejnej zatwierdzonej publikacji), niezależny przegląd.

## 5. Obserwacje

- O1: arkusz jest pokazywany tam, gdzie operację rozpoczęto, oraz w centrum. To ten sam komponent i ten sam stan, bez podwójnych przycisków na jednym ekranie.
- O2: po rozliczeniu gry silnik wymaga kontroli gotówki (`cashCheckRequired`). Centrum pokazuje to jako „Wymagana kontrola gotówki”.
- O3: dolny pasek przy ≤640 px ma teraz 8 pozycji. Docelowa nawigacja (5 pozycji, „Więcej”) to UI2-09 w UI-02D.
