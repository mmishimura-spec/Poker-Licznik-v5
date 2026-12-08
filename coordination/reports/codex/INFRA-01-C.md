# INFRA-01-C2 — weryfikacja Vercel TEST

**PARTIAL · Codex · 2026-12-08 · Issue #13.** Baza `8ca24cbd8715047234767dfe22c888b4a4364e98`, CI tego SHA zielone. [Adres TEST](https://poker-licznik-v5-test.vercel.app)

| Wymaganie | Wynik i dowód |
| --- | --- |
| Artefakt | PASS. HTML, osiem zasobów manifestu integralności oraz SW identyczne bajtowo z buildem TEST z powyższej bazy. SHA-256 SW `600d24bb3a703c3b29665ba0d2c690d863d88f5cb55bb082d43f3b340006b8b4`. |
| SHA źródłowy wdrożenia | NOT RUN. C1 wskazuje main i merge #18. Zgodność bajtów potwierdza artefakt, a metadane SHA w panelu wymagają dowodu właściciela. |
| Dostęp i origin | PASS. Kanoniczny HTTPS zwraca 200 bez logowania. Alias C1 przekierowuje do Vercel (302). Te same bajty na obcym originie lokalnym odmówiły przed IndexedDB i SW. |
| Manifest, SW, trwałość | PASS. Manifest TEST, scope `/`, tylko bazy TEST. Zapis gracza i koloru, zamknięcie Chromium i uruchomienie tego samego profilu offline zachowały wartości. |
| Ustawienia i lista wdrożeń | NOT RUN. C1 raportuje Ready, Node 24, Standard Protection, Analytics nieaktywne. Skuteczność blokady automatycznych wdrożeń/Preview wymaga historii i ustawień z panelu. |
| Aktualizacja i iPadOS | NOT RUN. Bez drugiej publikacji i fizycznego urządzenia. Dowód aktualizacji B pozostaje lokalny. |

GAP-012 OPEN. G2 NOT EVALUATED. [Wyniki C1](https://github.com/mmishimura-spec/Poker-Licznik-v5/issues/13)
