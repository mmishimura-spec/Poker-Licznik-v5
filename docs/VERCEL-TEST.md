# Poker Licznik v5 — Vercel TEST

[INFRA-D01–D05](../coordination/decisions/INFRA-01.md) obejmują wyłącznie statyczny TEST. **GAP-012 OPEN, G2 NOT EVALUATED.** Etap B dostarcza konfigurację, a wdrożenie i weryfikacja rzeczywistego iPada należą do osobno autoryzowanego etapu C.

## Ustawienia projektu dla właściciela

1. Na bezpłatnym projekcie wybierz i zatwierdź jedną stałą domenę projektu `*.vercel.app`. W konfiguracji użyj dokładnego przypisanego adresu HTTPS, bez końcowego ukośnika. Nazwa „Production” w panelu Vercel wskazuje cel publikacji stałej domeny TEST.
2. Ustaw katalog repozytorium i Node.js 24.x. Sprawdź wartości z [vercel.json](../vercel.json): instalacja `npm ci`, build `npm run contracts:generate && npm run build:test`, katalog `dist/test`.
3. Dla celu stałej domeny ustaw zmienną `TEST_ORIGIN` na zatwierdzony origin. Upewnij się, że Vercel udostępnia systemową zmienną `VERCEL=1` podczas builda. Brak lub błąd originu w buildzie Vercel zatrzyma kompilację. Lokalny `npm run dev` oraz domyślny lokalny build TEST używają `http://localhost:5173`.
4. Pozostaw automatyczne wdrożenia Git wyłączone, w tym Preview. Sprawdź, czy ustawienia projektu i integracje nie tworzą wdrożeń z gałęzi ani PR, oraz czy analityka jest wyłączona. Publikuj ręcznie wyłącznie zatwierdzony SHA z zielonym CI. Przed promocją potwierdź SHA i zawartość artefaktu TEST. Skuteczność ustawień panelu wymaga potwierdzenia w etapie C.
5. Udostępniaj adres wyłącznie uzgodnionym testerom. Sprawdzenie originu ogranicza uruchomienie aplikacji, a dostęp do hostingu zależy od polityki projektu Vercel. Zweryfikuj wybrany dostęp na Safari i z ikony. Używaj wyłącznie danych syntetycznych. Wybór hostingu PROD jest odłożony i niezależny od Vercel.

## Odbiór środowiska TEST

Sprawdź instalację z kanonicznego adresu, manifest TEST i aktywny Service Worker. Uruchom PWA z ikony, zapisz syntetyczną konfigurację, uruchom ją ponownie offline i sprawdź zachowanie danych. W drugiej kompilacji potwierdź odroczenie aktualizacji w niestabilnym stanie i aktywację w stabilnym. Na obcym originie oczekuj odmowy przed IndexedDB i rejestracją Workera.

Zmiana originu tworzy osobny lokalny magazyn. Przed zmianą wyeksportuj i zweryfikuj kopię TEST, następnie użyj RESTORE na docelowym adresie. Zachowaj źródłową instalację do potwierdzenia poprawnego odtworzenia. Unikaj równoległego używania obu instalacji.
