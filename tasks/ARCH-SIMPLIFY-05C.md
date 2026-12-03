# ARCH-SIMPLIFY-05C — końcowa konsolidacja przed decyzją o G1

Jedyny pozostały etap przygotowawczy po ARCH-SIMPLIFY-05B. Kontynuuj PR #1 na `codex/final-05-formal-validation`, po potwierdzeniu HEAD i relacji do bieżącego `main`. Wykorzystaj [decyzje DEC-566–572](../docs/09-project-decisions.md#arch-simplify-05b--zatwierdzenie-właściciela-2026-12-03), [macierz 05B](../docs/traceability/arch-simplify-05b-results.json), [ocenę 05A](../docs/81a-arch-simplify-05a-risk-assessment.md) i zapis 735 prób z `63613095845821b978dc29fd15e61b13c6dd53d4`. Niezbędny zakres wcześniej nazywany 05D i RBV-01–03 realizuj w tym samym zadaniu.

## 1. Rozstrzygnij rzeczywiste przeszkody G1

- Domknij aktywne krytyczne reguły finansowe i recovery. Utrzymaj dokładne całkowite grosze, podwójny zapis, niezmienność i storno, indywidualne zobowiązania, pulę, kasetkę per kolor i brak podwójnego skutku. Uzyskaj rozstrzygające dowody dla B04 i B05. Zapisz pozostały zakres B06, w tym trwały dowód bez kontekstu uruchomienia. Dla B03 zachowaj zakaz nowego finansowania bez intentu.
- Określ rozstrzygalne dodatnie przypadki istniejącej korekty skutku kasowego i dopuszczenia finansów po EMERGENCY z użyciem uznanych źródeł. Gdy zatwierdzone kontrakty wystarczają do odmowy, utrzymaj ją. Każdy konieczny przypadek wymagający nowej decyzji przedstaw z kontrprzykładem, konsekwencją i wariantami. Bez samodzielnych nowych decyzji.
- Uodpornij krytyczne kontrakty na przerwanie, konflikt writera, zmianę B/R/T i generation/epoch, replay i utratę odpowiedzi. Określ atomowy MAIN, granice LOCAL i FINAL, tożsamość działania, dowód niepowtarzania skutku, obowiązkowe kontrole fizyczne i zamknięcie lub recovery. Zadbaj o wersję bazową DEC-555 oraz brak fikcyjnych migracji.
- Określ CAP-01–05 na poziomie projektu, wraz z kontrolą przed fizycznym zobowiązaniem, konserwatywną rezerwą, odmową nowego działania i zachowaniem sposobu zakończenia lub recovery. CAP-06 i rzeczywiste pomiary S26–28 zaplanuj przed G2.

## 2. Skonsoliduj kontrakty i dowody

Zacznij od wykazu `contractsToConsolidate` w macierzy 05B. Ujednolić aktywne kontrakty, RTM, rejestry decyzji, źródła schematów i zadania. Usuń niejednoznaczność między warstwą normatywną a zapisami historycznymi. Zachowaj bezpieczeństwo, ochronę poprzedniej gałęzi i faktyczne rozliczenia. Dla każdej indywidualnej aktywnej decyzji wskaż bieżący kontrakt, scenariusz i dowód albo brak. Współdziel dowód wtedy, gdy obejmuje rzeczywiste odrębne asercje.

Zaktualizuj aktywny katalog testów w oparciu o S01–S30. Rozdziel wymagane warianty, przypisania do 17 regresji v4, sprawdziany krytyczne, niezależne oczekiwania oraz zaplanowane dowody urządzeń. Zachowaj historyczne ID, źródła, historie GOLDEN, wyniki 735 modeli i jawny ślad tego, który test wymaga redakcji na podstawie której decyzji. Jedno wykonanie może obsługiwać kilka wymagań. Żaden wynik modelu nie zalicza scenariusza na niewdrożonej aplikacji.

Dla 3+1+2 uzgodnij istniejące rekordy techniczne i statusy, współistnienie plików i ochronę per klasa. Trzy operacyjne rotowane, niezależna końcowa po rozliczeniu, dwie zewnętrzne. Nie przenoś slotu końcowego do rotacji operacyjnej. Zastąpienie tylko po trwałym zapisie i rzeczywistym VERIFIED. Przejrzyj całą tabelę DEC-560 po zmianie DEC-572, aktualne kopie LOCAL+EXTERNAL przed migracją i transferem, osobny zamrożony artefakt transferu oraz trwały obowiązek DEC-565 bez blokowania kolejnej gry. Zachowaj dotychczasowe limity, brak timerów, harmonogramów, regulowania retencji i monitu podczas gry. Każdy potrzebny detal zależny od technologii zaplanuj bez dodawania funkcji, tabel, poleceń ani akcji audytu.

## 3. Zapisz plan implementacji i odbioru

Przygotuj pakiety w kolejności zależności, wejścia i kryteria odbioru. Zacznij od kontraktów/CI oraz IndexedDB/Dexie/Web Locks i CAS, następnie finanse, recovery, backup/import, solver i raportowanie w ramach zachowanego projektu, a potem PWA, integracja i niezależny odbiór. Umieść indywidualne asercje finansowe, ochronę danych i odmowy przed odpowiednim kodem. Zachowaj bezpieczeństwo TEST/PROD i lokalność danych.

- **G1 IMPLEMENTATION READY.** Spójne reguły i kontrakty, potwierdzona matematyka, atomowość, idempotencja, recovery i projekt preflight oraz plan testów. Wskaż jawnie warunki spełnione i pozostające. Osobna zgoda właściciela jest konieczna przed rozpoczęciem implementacji.
- **G2 PRODUCTION READY.** Wykonane S01–S30 z niezbędnymi wariantami, rzeczywiste awarie na docelowym urządzeniu i jego magazynach, wszystkie krytyczne gałęzie i co najmniej 95% linii krytycznych domen, zero Critical/High, zachowane 17 regresji v4 i niezależny audyt. Oddziel przywrócenie techniczne od fizycznego uzgodnienia, zmierz quota i trwałość oraz sprawdź offline i aktualizacje. Deklaruj wsparcie platformy po jej wykonanym odbiorze. Publikacja po osobnej zgodzie właściciela.

## 4. Jednorazowa regresja i raport

Po zakończeniu konsolidacji uruchom jeden pełny przebieg istniejących aktywnych modeli z czystego archiwum, porównaj z katalogiem 735 przypadków i zapisz rzeczywiste PASS/FAIL/SKIP. Dopuszczone poprawki testów wynikają wyłącznie z zatwierdzonych zmian, z podaniem dawnych identyfikatorów, poprzedniego dowodu i nowego oczekiwania. Po rzeczywistym niepowodzeniu popraw przyczynę i powtórz walidację, aby uzyskać prawdziwy końcowy wynik. Zachowaj wcześniej zapisane artefakty w historii, nowe wyniki przypisz do commita. Przy zmianach narracyjnych stosuj stosowne kontrole dokumentacji zamiast obowiązkowego przebiegu wszystkich modeli. Zaktualizuj reguły CI, aby odróżniały taką redakcję od zmian wejść walidatora i ręcznego uruchomienia regresji.

Dostarcz jeden raport 05C i jedną uproszczoną macierz, wykaz aktualizacji kontraktów, aktywny katalog, plan implementacji i rezultaty audytu G1/G2. Dla wszystkich GAP-001–014 i B03–B06 przedstaw wynik z uzasadnieniem i brakującym dowodem. Sama zmiana metodologii nie zamyka luki. Przedstaw zmianę statusu G1 do decyzji właściciela, bez automatycznego odblokowania. Zapisz i zaktualizuj PR #1, bez merge.

**Granice:** bez implementacji aplikacji, zwiększenia zakresu funkcjonalnego i dalszych rozbudowanych modeli. R1.4E PAUSED. Osobne 05D i RBV-01–03 nie powstają.
