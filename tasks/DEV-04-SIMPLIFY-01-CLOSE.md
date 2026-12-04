# DEV-04-SIMPLIFY-01-CLOSE

Punkt wejścia 3bbe5951b45a229f7ee70715916b0930df0b228b. Wyłącznie PR #5 codex/dev-04. DEC-578 B obowiązuje. Potwierdzenie właściciela 2026-12-04 (DEC-555 / DEC-578 B): brak rzeczywistych danych użytkowych v5 wymagających zachowania; dane testowe można odtworzyć. Brama zgodności danych dla projektowania nowego schematu zostaje rozstrzygnięta na podstawie deklaracji właściciela, nie niezależnej inspekcji urządzeń. Nie wymaga się migracji starych wariantów korekt ani adapterów zgodności. Nie upoważnia to do automatycznego kasowania baz, resetowania danych, ignorowania nieznanych formatów ani zmiany kodu lub schematu w etapie 01. Zachować historyczne artefakty i odmowę nieobsługiwanych danych. Odtwarzanie fixtures wyłącznie w izolowanym TEST.

## CLOSE-01 — decyzje (66 BLOCKED)
Rozstrzygnij każdy wiersz na podstawie rzeczywistej treści i zależności. Grupuj wspólne reguły: metadane, niezmienność finansowa, legalne recovery, kontrole, anulowanie, historia. Zapisz indywidualne referencje i uzasadnienie, nie masowe KEEP na podstawie słów. Zachowaj 578 decyzji i historię.

## CLOSE-02 — schematy (20 BLOCKED)
Ustal dokładną projekcję 369 definicji, wejścia i trwałe rekordy, zależności generatora i Zod. Uwzględnij potwierdzenie właściciela: brak potrzeby adapterów starych korekt. Zachowaj 19 tabel, 55 poleceń, 85 akcji. Nie zmieniaj aktywnego JSON schema, generatora ani kodu aplikacji. Przygotuj precyzyjny plan dla 02. Zachowaj odmowę nieobsługiwanego formatu, bez resetu. Nie usuwać wspólnych struktur recovery.

## CLOSE-03 — testy (482) i fixtures (93 BLOCKED)
Grupuj według asercji i wspólnych dowodów, nie twórz osobnych zadań per ID. Dla każdego ID wskaż KEEP/RESTRICT/HISTORICAL/SUPERSEDED lub rzeczywisty BLOCKED, źródło, zachowane asercje i docelowy dowód U01–U05 lub istniejący scenariusz. Dodatnie historyczne korekty zastąpić odmową w aktywnym planie, zachować atomowość, CAS, receipt, finanse, kolory, recovery. Zachować 735 historycznych wykonań, 30 scenariuszy, 17 regresji v4 i wyniki 244 testów aplikacji. Nie modyfikuj testów biznesowych ani fixtures wykonawczych w 01; przygotuj mapę zmian. Nie dodawaj modeli formalnych.

## CLOSE-04 — dokumentacja i kod (180 BLOCKED)
Przejrzyj rzeczywiste referencje i wejścia; ujednolić aktywne normy z dokumentem 86, bez przepisywania historycznych raportów. Wskaż dokładne pliki/symbole do zmiany w 02, także dispatcher, intent/recovery, cash/chip control, audyt, backup/restore. Nie implementuj zmian. Nie wyłączaj legalnych kompensacji ani zwrotów.

## CLOSE-05 — odbiór
Sprawdź wszystkie pozycje macierzy, także wcześniejsze rozstrzygnięcia zależne od zmian. Raportuj liczniki per obszar przed/po, uzasadnienia i referencje, rzeczywiste blokery osobno. Kryteria: komplet identyfikatorów, zero nierozstrzygniętych pozycji dla PASS, brak sprzecznych aktywnych norm, dokładny plan schematu/kodu/testów dla 02, zachowane asercje bezpieczeństwa, potwierdzenie właściciela zapisane, lekka kontrola katalogu i istniejące CI SUCCESS. Nie oznaczaj PASS przy rzeczywistym blokerze; nie podnoś semanticVerified/GAP bez dowodu. Pełne formalne przebiegi tylko gdy wymaga istniejące CI; bez nowych modeli, bez zbędnych powtórzeń. Zapisz raport docs/dev/DEV-04-SIMPLIFY-01-CLOSE-results.md z SHA i wynikami. Zatrzymaj się do odbioru właściciela. Nie rozpoczynaj SIMPLIFY-02/03 ani DEV-05, nie merge.
