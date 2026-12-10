# UI-02D — raport (Claude Code)
PR #35, 2026-12-10. Baza `e4753cb`, kod `30f05bb`, HEAD w PR. Bez zmian silnika, schematu i kontraktów (schemat 3, GAP-AS07-01 D).

- **UI2-08:** lista czynności. Kasetka: definicje, nominał i ilość z jawnym zerem, suma, potwierdzenie. Szkic lokalny, poza PRE_OPENING. Po ZERO/HISTORICAL jeden potwierdzony STOCK_ADD lub liczenie zer, bez wyboru typu i duplikacji.
- **UI2-09:** Gracze przed bilansem: zmiana nazwy i usuwanie (GAP-UI-03 B). Konkretny komunikat duplikatu.
- **UI2-10/11:** Kasa: rezerwy osobno od gotówki. Ustawienia: 2+1+1, STANDARD/EMERGENCY, kopia lokalna/zewnętrzna.
- **UI2-12/13:** polskie KPI i błędy z aktywnymi wymaganiami. „Wszystko w porządku” tylko bez działań. 48 px, brak przewijania (telefon, iPad pion/poziom).
- **UX-01–10:** UX-01/03/04/10 i Kasetka zrealizowane; UX-06–09 z AS07-R2, recovery zachowane.

**Wyniki:** ui-02d PASS, ui-02c 6/6, Playwright 96 PASS + 2 poprawione testy, PWA 2 PASS/2 SKIP, unit 190/190, typecheck, lint, build TEST/PROD. CI `30f05bb` SUCCESS.

**Poprawki APPROVED (kod `2416fc3`):** podsumowanie na żywo dla nowych i edytowanych wierszy; puste pole ≠ 0. Odmowa zapisu szkicu jest zgłaszana bez komunikatu sukcesu. Szkic jest związany z wersją definicji, więc wznowienie nie pokazuje nieaktualnych ilości. Testy ui-02d 2/2, home i ui-02b 13/13, PWA 2 PASS/2 SKIP, build. CI 3/3 SUCCESS.

**NOT RUN:** iPad, czysta instalacja, odroczone PWA, C3 ([checklista](../handover/UI-02D-ipad-checklist.md)).

Rekomendacja: odbiór PARTIAL do testu iPad. Bez merge i publikacji. G2 NOT EVALUATED.
