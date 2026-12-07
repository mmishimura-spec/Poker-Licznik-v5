# Obieg pracy
1. ChatGPT przygotowuje polecenie z ID i odnośnikiem do tasks/ oraz Issue.
2. Właściciel autoryzuje wykonawcę i zakres. Jeden wykonawca na dany moduł.
3. Claude lub Codex sprawdza aktualny HEAD, AGENTS.md, README i docs/36-home-consolidation.md, następnie wykonuje wyłącznie autoryzowany zakres na właściwej gałęzi.
4. Raport zapisuje w reports/<narzędzie>/<ID>.md lub komentarzu Issue z linkiem do pliku. Raport do 200 słów poza rzeczywistymi blokerami (DEC-589).
5. ChatGPT analizuje dowody; niezależna weryfikacja według ryzyka i obowiązujących decyzji. Właściciel odbiera etap i osobno autoryzuje merge.
6. Aktualizuj Issue i PROJECT-STATUS po odbiorze. Nie uruchamiaj następnego pakietu bez zgody; respektuj zatwierdzone podetapy.

Nie zmieniaj reguł biznesowych, nie obchodź G2, nie deklaruj niewykonanych testów. Konflikt zgłoś jako GAP. Vercel wyłącznie TEST, dane syntetyczne; PROD offline/wewnętrznie zgodnie z normami projektu. Nie zapisuj sekretów. Brak zapisu przez integrację: zgłoś blokadę i przekaż raport właścicielowi. Brak automatycznego uruchamiania agentów.
