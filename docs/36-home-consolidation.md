# 36 — Home Edition: nadrzędny indeks konsolidacji (28G)
Stan: DEC-001–511; 596 aktywnych ID, 28 obowiązkowych wariantów, 9 wycofanych, 621 historycznych. G1 BLOCKED. Bez implementacji.

## Hierarchia normatywna
Zatwierdzone decyzje i zakresy supersession w traceability/decisions.json są nadrzędne. Dokumenty 30–35 obowiązują względem sprzecznych fragmentów starszych specyfikacji. Nie interpretować nowszej daty dokumentu jako samodzielnej zgody na zmianę reguł. Przy nierozstrzygniętej sprzeczności zarejestrować GAP, nie implementować. 16/22/28/29 zachowane jako historyczne źródła w zakresie zastąpionym; 16/22 nadal źródło niezmienionych reguł recovery/migracji. 21/25/27 stosować po nałożeniu zmian 30–34. 18 obowiązuje jako proces RTM. 26 zachowuje fixtures, z wyjątkiem wycofanych mechanizmów.

## Aktualne reguły i źródła
- 01/02/13/14/15/19: reguły finansowe i stany, DEC111 bez wyjątków; jedna nierozliczona operacja, zero tolerancji, podwójny zapis i całkowite grosze.
- 17/20/24: dynamiczne 1–12 kolorów, solver P0–P7, niezależna walidacja.
- 23: 28 KPI, 12 wykresów, dokładne porównania, aktualna rewizja, archiwalni domyślnie wyłączeni.
- 30: HomeSnapshotV1, SHA256 dokładnego payloadu, NONE domyślny, PASSWORD opcjonalny, bez GZIP, 5 lokalnych/5 zewnętrznych, recoveryRevision, atomowy restore.
- 31: jeden plik, pięć stanów, RETIRED przed udostępnieniem, bez podpisów, brak globalnej gwarancji offline.
- 32: 24 typy audytu, ścisłe warianty, brak łańcucha hashy, zachować historię.
- 33: 18 tabel warunkowo; 19 fallback po ocenie pojemności.
- 34: Zod, V0–V6, jedna ścieżka zapisu, CAS/generation/epoch/fencing, fail closed, preflight pojemności, zachowane hashe domenowe.
- 35: zatwierdzony aktywny katalog, wszystkie warianty, 95% krytycznych domen, zero Critical/High przed PROD.

## RTM
decision-home-index.json przypisuje 511 decyzji do roboczego obszaru odpowiedzialności i kandydatów rodzin testów; nie jest potwierdzonym mapowaniem semantycznym. requirements.json: 22 wymagania/grupy, SPECIFIED, mappingVerified=false. Nie tworzyć fikcyjnych kryteriów ani dowodów. Testy aktywne w 35-home-active-tests.json, historyczne w traceability/test-catalog.json.

## Blokery G1
GAP001 pełne ścisłe schematy i warianty audytu; GAP002 ścieżki recoveryRevision; GAP003 wektory kryptograficzne; GAP004–006 generator, fixtures i niezależne oczekiwania; GAP007/008/013 semantyczne RTM; GAP009 szczegółowe sprzeczności; GAP011 pojemność i bezpieczne zakończenie, w tym protokół dwóch magazynów; GAP012 hosting; GAP014 pełne regresje; GAP010 plan Codex. Nie zamykać na podstawie indeksu. Etap29 niezależny audyt dokumentacji, etap30 plan zadań, osobna zgoda na implementację.
