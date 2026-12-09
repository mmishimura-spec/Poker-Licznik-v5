# UI-02C-REVIEW — PR #34
- Autor / data: Claude Code (zastępczo za Codex, zgoda właściciela) / 2026-12-09 / Issue #20
- Baza przeglądu: `b8df2f2`; wynik: **O1 FIXED, O2 FIXED, O3 FIXED**.

## Błędy i poprawki (tylko UI i skrypt metadanych)
- **O1 (P1):** rozliczenie zapisanego szkicu było możliwe, gdy widoczne pola różniły się od szkicu (odrzucony zapis, błędna wartość, pole nieopuszczone na iPadOS). Teraz odmowa z komunikatem.
- **O2 (P1):** `inventoryReady` uznawał nieaktualną inwentaryzację (po późniejszym ruchu żetonów) → „Wszystko policzone”, silnik odmawiał. Teraz wersja zestawu i stan każdego koloru.
- **O2 (P1):** po restarcie z PREPARED rozliczeniem przewodnik nakazywał „Wykonaj plan rozliczenia”. Teraz te same predykaty co arkusz: bez świeżego przygotowania „ustal rzeczywisty skutek; nie powtarzaj”, PHYSICAL_CONFIRMED „dokończ zapis”.
- **O3 (P2):** data z zegara zmieniała identyfikator powłoki przy każdej kompilacji. Teraz `SOURCE_DATE_EPOCH` lub data commitu, inaczej „nieznana”.

## Wyniki
- Nowa regresja 1/1 PASS; bez każdej z trzech poprawek UI odpowiednio FAIL.
- `ui-02c.spec` 5/5, PWA 3/3 (dwa buildy `3eb9e25` → HEAD), typecheck i lint PASS.
- Dwie kompilacje: identyczny cache (wcześniej różny).
- Bez zmian: domena, schemat, kontrakty, Web Locks, CAS, receipt, backup 2+1+1, SW, Vercel.
- Fizyczny iPad i C3 TEST V4: NOT RUN.

## Rekomendacja
Odbiór PR #34 jako **PARTIAL** (Chromium kompletne), bez merge. Przed publikacją TEST: checklista iPad i C3. G2 NOT EVALUATED, GAP-012 OPEN.
