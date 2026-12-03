# ARCH-SIMPLIFY-04B — integralność, retencja, pojemność i diagnostyka

Kontynuuj istniejący PR #1. Baza walidacji 48cbfaac79bf94a553df81a3446bb64aa10ca758, 685 PASS. Uwzględnij zatwierdzoną DEC-565 B. Sprawdź HEAD i main przed pracą.

1. Domknij A04A-NEXT-GAME: ujednolić DEC-560/565, SESSION_START i zależne kontrakty. Brak kopii po rozliczeniu nie blokuje następnej gry; obowiązek trwa po restarcie, kolejnej grze i zmianie rewizji. Zachowaj wszystkie kontrole fizyczne i finansowe oraz bramy migracji/transferu. Udowodnij na istniejących trwałych rekordach, bez eksperymentalnego outboxa receipt ani nowych tabel, jak odtworzyć oczekujące obowiązki i ich pokrycie przez rzeczywisty VERIFIED. Nie uznawaj EXPORTED, brakującego pliku lub nieaktualnej kopii za bieżącą. Zgłoś niejednoznaczność zamiast wymyślać regułę.
2. Pełne pliki NONE: ścisły JSON UTF-8, SHA-256 dokładnego payloadu, 19 tabel, V0–V6, odrzucenie duplikatów, błędnego Unicode, BOM, nadmiarowych pól, nieznanych wersji, PASSWORD, kompresji i niestabilnych obrazów. Testy pozytywne i negatywne, niezależne wektory hash.
3. Retencja 5+5: realny zapis i readback, bezpieczna rotacja po VERIFIED, chwilowe 5+1 lokalnie, przerwanie na każdym etapie, restart, brak miejsca, utrata odpowiedzi, CAS i zmiana rewizji. Operator utrzymuje zewnętrzne pliki; nie zakładaj automatycznego dostępu ani synchronizacji chmury. Zachowaj ostatnią poprawną kopię.
4. Pojemność: 256 MiB pliku i payloadu, 2 MiB rekordu, 5 mln rekordów, głębokość 32; granice limit-1/limit/limit+1, UTF-8 i escaping, pełne obrazy terminalne zachowanych 13 rodzin/59 etykiet, preflight quota, staging, rezerwa recovery i 5+1. Nie obcinaj historii, nie narzucaj limitu rebuy. Nie utożsamiaj modelu quota z pomiarem urządzenia. Nie zamykaj GAP-011 bez pełnego dowodu.
5. Diagnostyka: ścisły DiagnosticExportV1, minimalne agregaty bez danych uczestników, sekretów i surowych tabel; brak backupHistory, VERIFIED i rotacji. Odrzucenie przez STANDARD/TRANSFER/EMERGENCY przed MAIN.
6. Regresja: zachowaj 685 testów i asercje; wykonaj pełny zestaw, 0 FAIL/SKIP, czyste archiwum, powtarzalne artefakty. Każde wymaganie powiąż z decyzją, kontraktem, testem i wynikiem. PARTIAL/BLOCKED gdy dowód niepełny. Sprawdź trwałe dowody bez kontekstu eksperymentalnego.

Artefakty: docs/79-arch-simplify-04b.md, docs/traceability/arch-simplify-04b-results.json, tests/spec/test_arch_simplify_04b.py; zaktualizuj raporty, macierz i PR. Podaj SHA, wyniki, blokery, rekomendację 04C. A04A-NEXT-GAME zamknij tylko po dowodzie zgodności DEC-565.

Bez implementacji aplikacji/UI, nowych tabel, poleceń, akcji audytu, niezatwierdzonych reguł i merge. Pełne restore/transfer w 04C, recovery/finanse w 04D, niezależny odbiór w 04E. R1.4E PAUSED, B06 OPEN, FINAL-05 OPEN, G1 BLOCKED.
