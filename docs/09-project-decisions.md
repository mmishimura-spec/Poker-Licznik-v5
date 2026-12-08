# Rejestr decyzji

**AS06-D03 C / D06 C / D07 B (APPROVED 2026-12-08).** W docelowym kontrakcie wszystkie zapisy i konfliktujące skutki plikowe/cache wymagają wspólnego rzeczywistego Web Lock; brak API = odmowa, bez fallbacku. Zastępuje fallback DEC-162/496/529 tylko w tym zakresie (obowiązkowa wyłączność ROOT/LOCAL pozostaje). Jednorazowy TEST V1→V2 przez zweryfikowany eksport, kontrolowane odcięcie V1, czystą instalację i restore; bez mostu i bez automatycznego kasowania. Warunki odbioru i ograniczenia: [GAP-CLOSE](../coordination/reports/chatgpt/ARCH-SIMPLIFY-06-GAP-CLOSE.md). Aktualny kod V1 i historyczne dowody bez zmian; R2 nieautoryzowany, fizyczny iPad NOT RUN.

**AS06-D01–05, zakres autoryzacji technicznej.** D01 zastępuje kierunek DEC-065; wycofanie zabezpieczeń z DEC-162 i DEC-496 pozostaje warunkowe zgodnie z D02. DEC-529 i powiązane receipt DEC-536 pozostają wymagane. W DEC-579/580/582 zmiana może dotyczyć wyłącznie technicznej autoryzacji writera. Zabezpieczenia wykonawcze obowiązują do odbioru następcy. [Macierz i otwarte GAP](../coordination/handover/ARCH-SIMPLIFY-06-R1-CLOSE.md)
- DEC-001: limit startowy konfigurowalny 10 zł.
- DEC-002: dokupienia oddzielne.
- DEC-003: brak dołączania w grze.
- DEC-004: wypłaty w dowolnych pełnych groszach.
- DEC-005: blokada wypłat w grze.
- DEC-006: rozbieżność kolorów ostrzeżenie (historyczne, zastąpione DEC-111).
- DEC-007: korekta przez ponowne otwarcie ostatniej zakończonej gry.
- DEC-008: nowy UI.
- DEC-009: wpisowe konfigurowalne 10 zł.
- DEC-010: szybkie kwoty konfigurowalne i własna.
- DEC-011: automatyczne lub ręczne rozdanie dokupienia.
- DEC-012: ewidencja ruchów kasetki.
- DEC-013: wybór uczestników od zera.
- DEC-014: oddzielny TEST zamiast demo PROD.
- DEC-015: jasny/ciemny.
- DEC-016: iPadOS/iOS/Android, komputery tylko TEST.
- DEC-017: backup po rozliczeniu/korekcie.
- DEC-018: minimum 2.
- DEC-019: automatyczne użycie kasy do limitu.
- DEC-020: nadwyżka przy braku żetonów do kasy.
- DEC-021: ewidencja wymiany.
- DEC-022: anulowanie: zwrot lub kasa.
- DEC-023: brak usuwania dokupienia do końca gry.
- DEC-024: blokada wypłat od przygotowania.
- DEC-025: zgodna wartość i rozbieżne kolory: potwierdzenie i przyczyna (historyczne, zastąpione DEC-111).
- DEC-026: Offline First React/TS/Dexie/PWA niezależne silniki bez serwera.
- DEC-027: TEST w chmurze.
- DEC-028: TEST automatycznie po CI.
- DEC-029: PROD po akceptacji.
- DEC-030: izolacja origin i baz.
- DEC-031: lokalna baza PROD.
- DEC-032: brak danych PROD w chmurze.
- DEC-033: jedno główne urządzenie.
- DEC-034: wspólny kod.
- DEC-035: PC/Mac tylko TEST.
- DEC-036: PROD tylko zainstalowana PWA.
- DEC-037: księga podwójnego zapisu.
- DEC-038: Poker Premium.
- DEC-039: ręczna inicjalizacja.
- DEC-040: gracze/data/otwarcie/zamknięcie.
- DEC-041: historyczna gra w historii.
- DEC-042: w statystykach.
- DEC-043: rzeczywista kasa oddzielnie.
- DEC-044: brak importera v4.
- DEC-045: pokrycie finansów min. 95%.
- DEC-046: fizyczne iPadOS/iOS/Android.
- DEC-047: niezależny audyt każdego PROD.
- DEC-048: zero błędów krytycznych i wysokich.
## Zatwierdzone 2026-12-01
- DEC-049: CASH, PLAYER_RESERVE, GAME_POOL, opcjonalne OPENING_EQUITY.
- DEC-050: Gotówka = salda graczy + aktywna pula.
- DEC-051: Najpierw środki z kasy, następnie proponowana dopłata do limitu.
- DEC-052: Dokupienia z kasy dozwolone podczas gry.
- DEC-053: Nowe wpłaty tylko w ramach wpisowego i dokupień (oraz jednorazowe otwarcie).
- DEC-054: Rozróżnienie korekt ewidencyjnych i rzeczywistych przepływów.
- DEC-055: Zakaz zmiany uczestników i nominałów podczas korekty.
- DEC-056: Historyczna gra oddzielona od księgi operacyjnej.
- DEC-057: Wyjaśnienie różnicy historycznej; niezweryfikowane wyniki poza rankingiem.
- DEC-058: Kontrola fizycznej gotówki; niewyjaśniona różnica blokuje nową grę.
Specyfikacja: [13](13-financial-ledger-specification.md), [15](15-financial-scenarios.md).
Otwarte: hosting, szczegółowa procedura odzyskiwania po fizycznym przepływie gotówki, usuwanie różnic kasowych, indeksy, prototyp UI i pozostałe ustalenia audytu. Propozycje techniczne nie są automatycznie decyzjami użytkownika.
## DEC-059–068 zatwierdzone
- DEC-059: Brak osobnego rekordu anulowanej gry; zachować księgę i ślad audytowy.
- DEC-060: Usunięcie uczestnika po wpisowym przed startem tylko po rozliczeniu środków i żetonów.
- DEC-061: Powrót z podliczania do gry przed zatwierdzeniem rozliczenia.
- DEC-062: Trwały zapis zamiaru i procedura odzyskiwania.
- DEC-063: Blokada operacji finansowych przy niepewności.
- DEC-064: Automatyczny zapis danych roboczych przy zmianie.
- DEC-065: Jedna instancja zapisująca, pozostałe tylko odczyt.
- DEC-066: Pobranie aktualizacji podczas gry dozwolone, aktywacja odroczona.
- DEC-067: Obowiązkowy backup przed migracją schematu.
- DEC-068: operationIntents i cashReconciliations, 16 tabel.
[Specyfikacja maszyny stanów](14-state-machine-specification.md).

## DEC-069–082 zatwierdzone
- DEC-069: Pięć różnych nominałów konfigurowalnych.
- DEC-070: Hybrydowy algorytm z globalną optymalizacją w Web Workerze.
- DEC-071: Zrównoważony zestaw małych i średnich nominałów na start.
- DEC-072: Dokupienia: preferowanie większych nominałów, ręczna zmiana.
- DEC-073: Sprawiedliwe częściowe rozdanie po akceptacji; każdy uczestnik otrzymuje dodatnią wartość.
- DEC-074: Bez rejestracji przekazań między graczami wynikających z gry.
- DEC-075: Kategorie: dostępne, w grze, wyłączone, brakujące.
- DEC-076: Rozbieżność kolorów: uzasadnienie i obowiązkowa inwentaryzacja przed kolejną grą (dopuszczenie rozliczenia zastąpione DEC-111).
- DEC-077: Niewyjaśniona różnica inwentaryzacyjna blokuje nową grę.
- DEC-078: Konfigurowalne ostrzeżenia per kolor.
- DEC-079: Częściowe przekazanie: odzyskanie według rzeczywistych ilości lub bezpieczne dokończenie.
- DEC-080: chipInventories; 17 tabel.
- DEC-081: 5 sekund na próbę, anulowanie i ponowienie.
- DEC-082: Minimum 95% pokrycia linii silnika żetonów.
Pięć kolorów w konfiguracji początkowej. Wymaganie rozszerzalności zgłoszone przez użytkownika: model i algorytm operują na kolekcji kolorów o trwałych ID, bez zakodowanego wymiaru pięć. DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych. Snapshoty historyczne pozostają niezmienne.
[17](17-chip-engine-specification.md).

## DEC-083–099 zatwierdzone
- DEC-083: Pełna wersjonowana kopia .pokerbackup zawierająca dane JSON.
- DEC-084: Obowiązkowe AES-256-GCM z hasłem operatora.
- DEC-085: Automatyczne, ostatnie 5 lokalnych punktów odzyskiwania.
- DEC-086: Przypomnienia po rozliczeniu, korekcie, wypłacie i anulowaniu gry.
- DEC-087: Ponowny odczyt i pełna walidacja zapisanego pliku obowiązkowej kopii.
- DEC-088: Wyłącznie lokalne nośniki, bez chmury.
- DEC-089: Ostatnie 5 kopii zewnętrznych bez dodatkowej retencji.
- DEC-090: Starsza kopia po ostrzeżeniu, zabezpieczeniu bieżących danych i akceptacji.
- DEC-091: Odtwarzanie aktywnej gry w specjalnym trybie odzyskiwania.
- DEC-092: Dedykowany transfer, stare urządzenie tylko do odczytu.
- DEC-093: Awaryjne odzyskanie z kopii i obowiązkowa kontrola gotówki oraz kasetki.
- DEC-094: Obsługa wszystkich produkcyjnych schematów 5.x.
- DEC-095: Wersjonowane migracje z walidacją i możliwością odzyskania.
- DEC-096: backupHistory i deviceTransfers – 19 tabel.
- DEC-097: Lokalna blokada, generacja urządzenia i kontrolowany transfer bez serwera.
- DEC-098: Cele RPO/RTO do weryfikacji w testach.
- DEC-099: Minimum 95% pokrycia linii modułu bezpieczeństwa danych.
[16 – Backup i odzyskiwanie](16-backup-and-recovery.md).

## DEC-100–117 zatwierdzone
- DEC-100: Rozszerzenie do sześciu statusów, w tym PHYSICAL_CONFIRMED i RESOLVED_PARTIAL.
- DEC-101: Dokończenie, zatwierdzenie rzeczywistej części lub fizyczne odwrócenie.
- DEC-102: Domyślnie rezerwa gracza, z możliwością zwrotu lub dokończenia rozdania.
- DEC-103: Maksymalnie jeden niezakończony zamiar operacji w danym momencie.
- DEC-104: Obowiązkowa kontrola gotówki przed każdą grą i po jej rozliczeniu.
- DEC-105: Wprowadzenie kwoty całkowitej lub przeliczenie według nominałów.
- DEC-106: Tolerancja różnic kasowych: zero groszy.
- DEC-107: Bez dodatkowych kont, różnice ewidencjonowane w cashReconciliations.
- DEC-108: Fizyczne uzupełnienie niedoboru z trwałym zapisem zamiaru i audytem, bez zwiększania sald graczy.
- DEC-109: Blokada operacji finansowych do rzeczywistego wyjaśnienia nieznanej różnicy kasowej.
- DEC-110: Tolerancja wartości puli żetonów: zero groszy.
- DEC-111: Blokada rozliczenia do pełnego uzgodnienia kolorów.
- DEC-112: Potwierdzona utrata żetonów: przeniesienie do kategorii brakujące, bez wpływu na finanse.
- DEC-113: Przerwana wymiana: dokończenie lub fizyczne odwrócenie z zachowaniem równej wartości.
- DEC-114: Brak funkcji administracyjnego pomijania blokad.
- DEC-115: Rozszerzenie istniejących tabel, nadal 19 tabel.
- DEC-116: Trwała historia wszystkich kroków, przyczyn i powiązanych transakcji.
- DEC-117: Minimum 95% pokrycia linii oraz wszystkie wymagane scenariusze AR.
DEC-111 zastępuje DEC-006, DEC-025 i DEC-076 w zakresie dopuszczenia rozliczenia: zgodność wartości nie wystarcza. Rozliczenie blokowane do pełnego uzgodnienia ilości każdego koloru; samo uzasadnienie nie odblokowuje. Zachować obowiązek inwentaryzacji po wykryciu różnicy. Nie stosować SETTLEMENT_CLOSE_UNVERIFIED.
[19 – Procedury awaryjne i uzgodnienia](19-operational-recovery-and-reconciliation.md).

## DEC-118–136 zatwierdzone
- DEC-118: Dodawanie nowych kolorów od pierwszego PROD.
- DEC-119: Maksymalnie 12 aktywnych kolorów.
- DEC-120: Nominały 5–10000 groszy.
- DEC-121: Unikalne aktywne nominały.
- DEC-122: Archiwizacja z zachowaniem historii.
- DEC-123: Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych.
- DEC-124: Niezmienne wersje i migawki przypisane do gier.
- DEC-125: Korekta na oryginalnej wersji, blokada przy nieuzgadnialnych ruchach.
- DEC-126: Optymalizacja leksykograficzna P0–P7.
- DEC-127: Maksymalizacja najniższego stopnia realizacji, następnie łącznej wartości.
- DEC-128: Minimalizacja różnic struktury między graczami.
- DEC-129: START: konfigurowalne proporcje wartości 20/50/30.
- DEC-130: REBUY: minimalizacja liczby żetonów przy zachowaniu pełnej wartości.
- DEC-131: Miękkie progi konfigurowalne, domyślnie 20%.
- DEC-132: Częściowy wynik bez dowodu optymalności po ostrzeżeniu i akceptacji.
- DEC-133: Deterministyczne remisy z rotacją kolejności graczy między grami.
- DEC-134: Rozszerzenie istniejących struktur, 19 tabel.
- DEC-135: Cele wydajnościowe do weryfikacji testami.
- DEC-136: Wszystkie 48 CX i minimum 95% pokrycia linii silnika.
DEC-118–136: pięć kolorów to konfiguracja początkowa, nie limit (rozszerzenie DEC-069). 1–12 aktywnych, unikalne nominały 5–10000 gr, dynamiczne kolekcje trwałych ID, niezmienne wersje i migawki, archiwizacja zamiast usuwania. Dodawanie od pierwszego PROD bez migracji schematu. Zmiany tylko poza grą i korektą, bez oczekujących operacji i różnic inwentaryzacyjnych.

[20 – Rozszerzalność i optymalizacja](20-chip-extensibility-and-optimization.md).

Korekta DEC-120 zatwierdzona przez użytkownika: minimum zmienione z 1 na 5 groszy; maksimum 10000 groszy bez zmian. Nie wymaga wielokrotności 5 gr; precyzja finansowa nadal 1 gr.

## DEC-137–160 zatwierdzone
- DEC-137: UUID v4, osobna numeracja biznesowa.
- DEC-138: Całkowite grosze, bezpieczna arytmetyka i BigInt pośrednio.
- DEC-139: Unikalne znormalizowane nazwy także archiwalnych.
- DEC-140: Archiwizacja blokowana przy dodatnim saldzie lub aktywnym uczestnictwie.
- DEC-141: Unikalny accountKey, saldo z księgi.
- DEC-142: Trwały sessionId, SESSION_CREATED i SESSION_CANCELLED.
- DEC-143: Ponowne wykorzystanie numeru anulowanej sesji.
- DEC-144: Walidacja wszystkich referencji w domenie.
- DEC-145: Osobne rewizje biznesowa, techniczna, szkicu i zamiaru.
- DEC-146: Nowy dataGenerationId po odtworzeniu lub zastąpieniu.
- DEC-147: CAS w transakcji z generacją i urządzeniem.
- DEC-148: Trwały klucz, hash planu, deterministyczne klucze podrzędne.
- DEC-149: Niezmienne księga i ruchy, odwrócenia i nowe rekordy.
- DEC-150: Unikalny activeSlot i metadata.
- DEC-151: Niezmienny audyt z łańcuchem SHA-256.
- DEC-152: Pełna walidacja przed finansami.
- DEC-153: DATA_INVALID bez automatycznego resetu.
- DEC-154: Limity rozdziału 14 specyfikacji.
- DEC-155: Cele pojemnościowe do testów.
- DEC-156: Projekcje w pamięci, bez tabel.
- DEC-157: Atomowe skutki, osobne etapy fizycznego zamiaru.
- DEC-158: Osobne origin, nazwy baz i walidacja środowiska.
- DEC-159: 19 tabel, indeksy i 30 DBI.
- DEC-160: 60 DI i minimum 95% pokrycia linii integralności.

[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## DEC-161–186 zatwierdzone
- DEC-161: Sześć statusów, w tym ACTIVATION_PENDING i RECOVERY_PENDING.
- DEC-162: Web Locks oraz transakcyjny mechanizm zastępczy z fencing token.
- DEC-163: Wieloetapowy transfer z potwierdzeniem gotowości i aktywacji.
- DEC-164: Obowiązkowe powiązanie transferu z konkretną instalacją.
- DEC-165: ECDSA P-256 i lokalne klucze nieeksportowalne.
- DEC-166: Trwałe RETIRED przed aktywacją celu.
- DEC-167: Anulowanie wyłącznie przed trwałym wycofaniem źródła i wydaniem pakietu aktywacyjnego.
- DEC-168: Trwałe etapy, bezpieczne wznowienie, bez automatycznego odblokowania.
- DEC-169: Nowa generacja, jawne przejęcie i obowiązkowe uzgodnienie fizyczne.
- DEC-170: Wersjonowany JSON, minimalny nagłówek i zaszyfrowany manifest.
- DEC-171: PBKDF2-SHA256, domyślnie 600000, maksymalnie 2000000 iteracji.
- DEC-172: Minimum 12 znaków dla nowych kopii, bez zapisywania i resetowania hasła.
- DEC-173: RFC 8785 z regułami domenowymi i SHA-256.
- DEC-174: Opcjonalna GZIP przed szyfrowaniem.
- DEC-175: Limity bezpieczeństwa z rozdziału 10, do weryfikacji na urządzeniach.
- DEC-176: Rewizja biznesowa i recoveryStateHash obejmujący szkice i zamiary.
- DEC-177: Szyfrowane osobnym lokalnym kluczem, nadal pięć snapshotów.
- DEC-178: Tymczasowa baza i atomowe zastąpienie wszystkich 19 tabel.
- DEC-179: Zachowanie rewizji snapshotu, nowa generacja i nowe zdarzenie audytowe.
- DEC-180: Zweryfikowana kopia poprzednich danych i referencja w audycie.
- DEC-181: Zachowanie ID i planu, jawna autoryzacja wznowienia w nowej generacji.
- DEC-182: Sekwencyjne migracje w transakcji versionchange, obowiązkowy backup i walidacja.
- DEC-183: Oddzielny rollback kodu i danych, bez automatycznego cofania księgi.
- DEC-184: Rozszerzenie istniejących tabel i magazyn techniczny, nadal 19 tabel.
- DEC-185: Cele wydajnościowe z rozdziału 18, do weryfikacji w testach fizycznych.
- DEC-186: Wszystkie 72 TR oraz minimum 95% pokrycia linii modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

## DEC-187–214 zatwierdzone
- DEC-187: Aktualna zatwierdzona migawka rozgrywki, weryfikowana z księgą.
- DEC-188: Faktyczna wartość finansowania przekazana do gry, bez nadwyżek w rezerwie.
- DEC-189: Wszystkie 28 KPI od pierwszego PROD.
- DEC-190: Łączny wynik podzielony przez łączny kwalifikujący się wkład (ten sam zbiór gier w liczniku i mianowniku).
- DEC-191: Gry dodatnie względem wszystkich, także neutralnych.
- DEC-192: Brak mianownika Profit Factor oznacza brak wartości liczbowej i opis tekstowy.
- DEC-193: Odchylenie standardowe populacyjne.
- DEC-194: Ostatnie 5 gier, konfigurowalne okno.
- DEC-195: Domyślny ranking: łączny wynik netto.
- DEC-196: 1 dla wyniku i aktywności, 5 dla rankingów efektywności, próg konfigurowalny.
- DEC-197: Równorzędne miejsca 1, 1, 3.
- DEC-198: Dokładne porównanie przed zaokrągleniem prezentacyjnym.
- DEC-199: Gracze archiwalni domyślnie wykluczeni, możliwość włączenia.
- DEC-200: Tylko aktualna zatwierdzona rewizja, bez podwójnego wyniku.
- DEC-201: Anulowane sesje poza statystykami gier, zachowane dane audytowe.
- DEC-202: Zweryfikowane wyniki historyczne w rankingach, niezweryfikowane tylko informacyjnie.
- DEC-203: Kwalifikacja osobno dla każdego wskaźnika, null zamiast zera.
- DEC-204: Biznesowa data gry, domyślna strefa Europe/Warsaw.
- DEC-205: Pełne filtry historii, ograniczone jawne filtry oficjalnych rankingów.
- DEC-206: Wszystkie 12 typów wykresów od pierwszego PROD.
- DEC-207: Maksymalnie 6 jednoczesnych serii.
- DEC-208: CSV, JSON i widok do druku od pierwszego PROD.
- DEC-209: UTF-8 BOM, średnik, przecinek dziesiętny, ochrona formuł.
- DEC-210: Raport pełny i z pseudonimami, ostrzeżenie o jawnych danych.
- DEC-211: Odbudowywalne projekcje w pamięci, nadal 19 tabel.
- DEC-212: Generacja, rewizja biznesowa, wersja definicji, hash ustawień i filtrów.
- DEC-213: Cele wydajnościowe z rozdziału 20, weryfikacja fizyczna.
- DEC-214: 72 ST, 20 SI i minimum 95% pokrycia linii modułów.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).


## DEC-215–244 zatwierdzone
- DEC-215: TypeScript Web Worker bez obowiązkowego MILP/WASM.
- DEC-216: Macierz całkowitoliczbowa i P0.
- DEC-217: Leksykograficzne P0–P7.
- DEC-218: Max-min, następnie suma, bez leximin.
- DEC-219: Znormalizowane miary strukturalne, minimum maksimum i sumy.
- DEC-220: Grupy równomierne, reszta małe potem średnie; 1 średni, 2 mały i duży.
- DEC-221: Normalizacja niepustych grup, równy podział przy zerowej sumie.
- DEC-222: Suma bezwzględnych odchyleń udziałów wartości.
- DEC-223: REBUY: wartość, minimum liczby, małe nominały, progi, remis.
- DEC-224: Sprawny zapas dostępny i w grze, ceil.
- DEC-225: Koszt dodatkowego niedoboru.
- DEC-226: H1–H5 deterministyczne, incumbent.
- DEC-227: Dense/sparse/bitset DP i ograniczone kombinacje.
- DEC-228: DFS Branch & Bound, ograniczony cache.
- DEC-229: Jawna utrata kompletności, poprawne dowody.
- DEC-230: 10 statusów i metadane dowodu.
- DEC-231: UUID, rotacja numerem gry, rosnące nominały, lexmax macierzy.
- DEC-232: 64 MiB, checkpoint 8 MiB.
- DEC-233: Dense 200000, sparse/cache 100000 i limit bajtów.
- DEC-234: 2 mln wersjonowanych jednostek pracy.
- DEC-235: Wersjonowane kontrakty, UUID, rewizje, SHA-256, 64 KiB.
- DEC-236: SOLVE/CANCEL/RESUME, postęp maks. 5/s.
- DEC-237: Porcje 25 ms, cel 200 ms, watchdog/terminate.
- DEC-238: Checkpoint w pamięci, alternatywna strategia.
- DEC-239: 3 ręczne próby na niezmienione wejście.
- DEC-240: 20 niezależnych kontroli AV.
- DEC-241: Niezależny oracle i 18 fixtures.
- DEC-242: 10 benchmarków, 30 powtórzeń, p95, fizyczne urządzenia.
- DEC-243: 19 tabel, nietrwałe wyniki i checkpointy.
- DEC-244: 84 SV, 20 SOL-I, 20 AV, 95% linii i krytyczne gałęzie.

[24 – Solver](24-chip-allocation-solver-specification.md)

## DEC-245–280 zatwierdzone
- DEC-245: Zod jako źródło typów z.infer.
- DEC-246: Branded types identyfikatorów, kwot, ilości i rewizji.
- DEC-247: Ścisłe schematy, zamknięte enum, bez coercion.
- DEC-248: Jawne null, pomijanie rzadkich indeksów.
- DEC-249: Wspólny contracts według domen.
- DEC-250: Wszystkie V0–V6.
- DEC-251: Ścisłe schematy 19 tabel i zagnieżdżeń.
- DEC-252: Zachowanie pozycji REMOVED, nowy gracz nowa pozycja.
- DEC-253: Liczby dziesiętne.
- DEC-254: Wersjonowany CommandEnvelope z CAS i idempotencją.
- DEC-255: Ścisłe unie finansowe, pozycje wyłącznie z silnika.
- DEC-256: GameSnapshotV1 z finansowaniem, wynikami, kompletnością i referencjami.
- DEC-257: Odrębne PREPARATION, COUNTING, CORRECTION.
- DEC-258: Pełne listy aktywnych kolorów, dodatnie ruchy.
- DEC-259: Niezmienny plan i osobne trwałe obserwacje.
- DEC-260: Wersjonowane kroki recovery z UUID i kolejnością.
- DEC-261: Typowane liczenia, obserwacje i pierwotne różnice.
- DEC-262: Ścisły schemat per klucz ustawień, klasyfikacja biznesowa/techniczna.
- DEC-263: Ścisłe unie audytu.
- DEC-264: Typowany manifest i dokładnie 19 tabel wg 22.
- DEC-265: Jawna projekcja recoveryStateHash z zamkniętymi wykluczeniami.
- DEC-266: Cztery podpisane pakiety związane z celem.
- DEC-267: JWK P-256, P1363 64 B, Base64, SHA-256.
- DEC-268: Typowany deskryptor migracji i szczegółowe porównanie integralności.
- DEC-269: Niezależne wersje kontraktów.
- DEC-270: Ścisłe wersjonowane unie solvera.
- DEC-271: Skrócony licznik i mianownik jako ciągi cyfr.
- DEC-272: Wersjonowany licznik elementarnych czynności.
- DEC-273: Agregaty groszy jako ciągi cyfr, dokładne ułamki, jawna niedostępność.
- DEC-274: HALF_AWAY_FROM_ZERO, ranking przed zaokrągleniem.
- DEC-275: Średnia od pierwszej dostępnej gry.
- DEC-276: Pseudonimizacja bez trwałych ID źródłowych i zbędnych metadanych.
- DEC-277: RFC8785, reguły domenowe i rozdzielenie domen hashy.
- DEC-278: Typowane błędy, bezpieczna diagnostyka i recovery.
- DEC-279: Proponowane limity i weryfikacja bezpiecznego zakończenia długiej gry.
- DEC-280: 96 NC, 24 NC-I, 95% linii i krytyczne gałęzie.

[25 – Kontrakty](25-nested-data-contracts-and-validation.md).

## DEC-281–308 zatwierdzone
- DEC-281: Klasy fixtures: GOLDEN, NEGATIVE, RECOVERY, GENERATED.
- DEC-282: Dane testowe: wyłącznie syntetyczne, odseparowane od PROD.
- DEC-283: Organizacja: tests/fixtures według domen i niezależny tests/oracles.
- DEC-284: Wersjonowany JSON z metadanymi, krokami i wynikami.
- DEC-285: FULL_SNAPSHOT i SCENARIO_SEED; pełne 19 tabel dla integralności.
- DEC-286: Pełne deterministyczne UUID v4; DEC-137 bez zmian.
- DEC-287: Kontrolowany czas funkcjonalny i monotoniczny zegar benchmarków.
- DEC-288: 6 graczy, 60 zł rezerw, 1000 żetonów w pięciu kolorach.
- DEC-289: RF-FIN-010 jako główny wzorzec finansowy.
- DEC-290: Kontrola każdej operacji i sald pośrednich.
- DEC-291: Ręczny przydział w testach finansowych i bilans kolorów.
- DEC-292: Niezależne korekty i anulowania z kontrolą historii.
- DEC-293: RF01–RF18 i niezależna pełna enumeracja małych przypadków.
- DEC-294: Trzy ścieżki częściowej operacji i trwałe obserwacje.
- DEC-295: Zerowa tolerancja gotówki, bez automatycznej korekty sald.
- DEC-296: 28 KPI, rankingi i dokładne wartości przed zaokrągleniem.
- DEC-297: Pełne migawki 19 tabel, pozytywne i negatywne restore.
- DEC-298: Dwa urządzenia, trwałe etapy, podpisy i blokady aktywacji.
- DEC-299: Syntetyczne migracje i porównanie integralności.
- DEC-300: Fixtures pozytywne i negatywne V0–V6.
- DEC-301: Niezależne wektory standardowe i domenowe.
- DEC-302: SMALL, TYPICAL, LARGE, MAXIMUM i oddzielne profile graniczne.
- DEC-303: Wersjonowany PCG32, jawny seed i stream.
- DEC-304: Osiem niezależnych oracle OR-FIN–OR-CRYPTO.
- DEC-305: FP01–FP12 i współbieżność.
- DEC-306: 12 przypadków PWA offline, cache, aktualizacji, zapisu i mobilnych.
- DEC-307: Mapowanie do 621 scenariuszy w dokumencie 18.
- DEC-308: 100% obowiązkowych fixtures, minimum 95% linii, zero Critical/High, kontrola zmian oczekiwań.

[26 – Fixtures](26-reference-test-fixtures.md)


## RTM — DEC-309–328
- DEC-309: Model RTM: dwukierunkowe powiązania decyzji, wymagań, modułów, testów, fixtures i dowodów.
- DEC-310: Identyfikatory: odrębne REQ, MOD, AC, EVD i GAP bez zmiany istniejących ID.
- DEC-311: 25 logicznych modułów odpowiedzialności.
- DEC-312: Relacje wiele-do-wielu.
- DEC-313: Obowiązkowe referencje do decyzji i dokumentacji.
- DEC-314: Zachowanie historii i jawny zakres zastąpienia decyzji.
- DEC-315: Wszystkie pola wymagania z rozdziału 5.
- DEC-316: Critical, High, Medium, Low.
- DEC-317: 11 metod weryfikacji z rozdziału 9.
- DEC-318: SPECIFIED–ACCEPTED oraz BLOCKED, FAILED, SUPERSEDED.
- DEC-319: Dowody związane z commitem i wersjami danych.
- DEC-320: Unieważnianie dowodów po zmianach wpływających na wymaganie.
- DEC-321: Markdown oraz katalogi JSON.
- DEC-322: Poza bazą produkcyjną, 19 tabel.
- DEC-323: 12 kontroli RTM-I01–RTM-I12.
- DEC-324: Dashboard postępu oparty na RTM.
- DEC-325: Sześć bram G0–G5.
- DEC-326: Jawny rejestr GAP i zakaz nieudokumentowanych założeń.
- DEC-327: 621 scenariuszy bez sztucznego zwiększania liczby.
- DEC-328: Zamknięcie wymaganych luk i audyt spójności przed implementacją.

Zatwierdzone 328 decyzji, 621 scenariuszy bazowych, 19 tabel, 25 modułów logicznych. Zasady RTM: [18](18-requirements-traceability-matrix.md). Szczegółowe mapowanie i luki pozostają otwarte; G1 niezaliczona. Nie rozpoczynać implementacji.

## DEC-329–376
- DEC-329: Jedno normatywne źródło każdej struktury, pełna definicja pól.
- DEC-330: Procenty maksymalnie cztery miejsca po przecinku, dokładna arytmetyka ułamkowa.
- DEC-331: Jawne null dla wartości nieznanych lub niedotyczących operacji.
- DEC-332: Rozdzielenie publicznych poleceń domenowych od wewnętrznych zapisów księgowych.
- DEC-333: Jednoznaczne zasady zer, null, unikalności i kompletności kolorów.
- DEC-334: Rozłączne warianty PERCENT i COUNT.
- DEC-335: Rozróżnienie nieznanego wykonania od potwierdzonego braku wykonania.
- DEC-336: Ścisły kontrakt per klucz oraz klasyfikacja biznesowa lub techniczna.
- DEC-337: Brak ustawień umożliwiających wyłączenie obowiązkowych blokad.
- DEC-338: Wszystkie kontrakty powiązane z istniejącymi wymaganiami i testami, bez zwiększania liczby 621.
- DEC-339: Rozdzielenie polecenia, planu, zamiaru, zapisów księgowych i wyniku.
- DEC-340: Typowany OPENING_BALANCE z rzeczywistą gotówką, rezerwami i inwentaryzacją.
- DEC-341: Silnik wylicza wykorzystanie rezerwy, wkład i nadwyżkę.
- DEC-342: Rozłączne źródła CASH i RESERVE; statystyki według rzeczywistego wkładu.
- DEC-343: CARRY_IN, RESERVE_TRANSFER i REVERSAL wyłącznie w zatwierdzonych procesach domenowych.
- DEC-344: Kwoty rzeczywiste z obserwacji fizycznych; zwrot powiązany ze źródłem finansowania.
- DEC-345: Typowane liczenie uczestników, wyliczenie wartości przez silnik, pełna zgodność kolorów.
- DEC-346: Decyzje o zwrocie lub zachowaniu gotówki powiązane ze zdarzeniami finansowania.
- DEC-347: METADATA_ONLY, RECORD_CORRECTION, PHYSICAL_CORRECTION.
- DEC-348: Plan korekty generowany przez silnik z różnic migawek, bez zbędnych księgowań.
- DEC-349: Pełny GameSnapshotV1.
- DEC-350: Jawne flagi kompletności wyliczane i sprawdzane przez walidator.
- DEC-351: Tylko skuteczne finansowanie aktualnej rewizji w migawce.
- DEC-352: GameTotals wyliczane i niezależnie weryfikowane.
- DEC-353: VERIFIED, UNVERIFIED, PENDING; zakończona gra operacyjna wyłącznie VERIFIED.
- DEC-354: Ścisła unia COMMITTED, ALREADY_COMMITTED, REJECTED, RECOVERY_REQUIRED.
- DEC-355: 14 logicznych kategorii zdarzeń.
- DEC-356: AuditEventV1 ze ścisłym payloadem i kontekstem generacji, rewizji i uprawnień.
- DEC-357: 92 typy zdarzeń, zachowanie zatwierdzonych nazw.
- DEC-358: Zapis audytu wyłącznie przez warstwę domenową.
- DEC-359: Typowane payloady finansowe z referencjami do transakcji, ruchów i zmian sald.
- DEC-360: Trwałe SESSION_CREATED i SESSION_CANCELLED.
- DEC-361: Audyt pełnej zgodności kolorów, zamknięcia puli i obowiązku kontroli gotówki.
- DEC-362: Powiązanie poprzedniej i nowej rewizji, odwróceń oraz rzeczywistych przepływów.
- DEC-363: Audyt wszystkich trwałych przejść statusu zamiaru.
- DEC-364: Niezmienna historia obserwacji i kroków odzyskiwania.
- DEC-365: Zachowanie pierwotnych różnic i potwierdzonych wyników końcowych.
- DEC-366: Hash źródłowej migawki sprzed BACKUP_GENERATED.
- DEC-367: Kontynuacja przywróconego łańcucha z referencją do poprzedniej gałęzi.
- DEC-368: Typowane zdarzenia powiązane z pakietami i zmianami uprawnień.
- DEC-369: SHA-256 z domeną PL5:AUDIT_EVENT:1, pełne zdarzenie bez eventHash.
- DEC-370: Kolejność technicalRevision i sequenceInCommit; sequenceInCommit od zera w transakcji, rewizja techniczna narastająca.
- DEC-371: Błąd zapisu wymaganego audytu wycofuje transakcję biznesową.
- DEC-372: Bez audytu każdego autosave, odczytu, kliknięcia i kroku solvera.
- DEC-373: Zakaz zapisu haseł, kluczy prywatnych i poufnych danych diagnostycznych.
- DEC-374: Pełna historia bez automatycznego usuwania; milion zdarzeń jako cel pojemnościowy.
- DEC-375: Dziennik audytowy tylko do odczytu, filtrowanie i stronicowanie.
- DEC-376: Rozszerzenie parametrów istniejących testów bez zwiększania liczby 621.
[27 – kontrakty szczegółowe](27-detailed-data-contracts.md). 376 decyzji; G1 otwarta.

## DEC-377–392
- DEC-377: LOCAL, EXTERNAL i TRANSFER; transfer jako specjalny wariant kopii zewnętrznej.
- DEC-378: Ścisły BackupManifestV1 z niezależnymi wersjami kanonizacji i hashy.
- DEC-379: Minimalny nagłówek zewnętrzny bez danych biznesowych.
- DEC-380: Uwierzytelnienie wszystkich pól nagłówka poza payload.
- DEC-381: Odrębne funkcje fileChecksum, tableHash, snapshotHash i recoveryStateHash.
- DEC-382: Zakres recoveryStateHash według rozdziału 7 etapu 27D.
- DEC-383: Uwzględnienie tożsamości, uprawnień, stanu i blokad bezpieczeństwa.
- DEC-384: Uwzględnienie ustawień biznesowych, wyłączenie prezentacyjnych.
- DEC-385: Rozdzielenie zastosowania biznesowego i prezentacyjnego strefy czasowej.
- DEC-386: Zamknięta lista siedmiu typów zdarzeń wyłączonych z projekcji aktualności.
- DEC-387: Wyłączenie hashy łańcucha i technicznych rewizji z projekcji audytu, zachowanie kolejności.
- DEC-388: Ocena na podstawie businessRevision i recoveryStateHash.
- DEC-389: Wieloetapowa walidacja zgodnie z rozdziałem 10 etapu 27D.
- DEC-390: Integralność kopii nie oznacza automatycznie aktualności ani uprawnień do restore.
- DEC-391: Zachowanie zatwierdzonych limitów bez usuwania historii.
- DEC-392: Weryfikacja przez istniejące TR, NC i DR bez zwiększania liczby 621.
392 decyzje zatwierdzone; G1 otwarta.

## DEC-393–412
- DEC-393: Cztery ścisłe warianty SignedTransferPackageV1.
- DEC-394: Pierwsze żądanie nie wymaga jeszcze identyfikatora bazy ani hashy migawki.
- DEC-395: Losowy transferNonce o długości 32 bajtów.
- DEC-396: Pełne powiązanie instalacji, kluczy, epok, żądania i migawki.
- DEC-397: Podpisane potwierdzenie zweryfikowanej migawki bez aktywacji.
- DEC-398: Powiązanie z trwałym zdarzeniem DEVICE_RETIRED.
- DEC-399: Powiązanie nowej generacji, zdarzenia aktywacji i kontroli fizycznych.
- DEC-400: Rozdzielenie hashy migawki, manifestu i późniejszych zdarzeń protokołu.
- DEC-401: Ścisły publiczny profil EC P-256 z polami kty, crv, x, y.
- DEC-402: RFC 7638, SHA-256, prezentacja szesnastkowa.
- DEC-403: ECDSA P-256 SHA-256, P1363 64 B, Base64, JCS bez signature.
- DEC-404: InstallationAuthorityRecordV1 poza importowanym backupem i 19 tabelami.
- DEC-405: Blokada zapisu przy konflikcie rekordów uprawnień lub braku lokalnej tożsamości.
- DEC-406: Niezależne wersje kodu, schematu i kontraktów.
- DEC-407: Ścisły MigrationDescriptorV1.
- DEC-408: Migracja bez zmiany wartości biznesowych; NONE lub REPRESENTATION_ONLY.
- DEC-409: Ścisły MigrationValidationResultV1.
- DEC-410: Porównanie indywidualnych sald, wyników, żetonów, zamiarów i audytu.
- DEC-411: Trwałe blokady, atomowość versionchange i brak automatycznego downgrade.
- DEC-412: Wykorzystanie istniejących TR, NC i MG bez zwiększania liczby 621.
412 decyzji zatwierdzonych; G1 otwarta.

## DEC-413–436
- DEC-413: Ścisły kontrakt wejścia SolverInputV1 z kontekstem danych, wersjami i budżetem.
- DEC-414: Zamknięte warianty komunikatów Controller–Worker.
- DEC-415: Odrębny attemptId dla każdej próby solvera.
- DEC-416: Ścisły SolverResultV1, zachowanie dziesięciu statusów.
- DEC-417: Kanoniczne skrócone ułamki, dodatni mianownik i zero 0/1.
- DEC-418: Odrębne struktury START i REBUY, bez zmiany priorytetów.
- DEC-419: Typowany SolverProofV1; timeout i heurystyka nie dowodzą optimum.
- DEC-420: AcceptedAllocationV1, niezależna walidacja i CAS.
- DEC-421: Brak zapisów finansowych i trwałych tabel wyników solvera.
- DEC-422: StatisticsProjectionContextV1, odrzucanie nieaktualnych projekcji.
- DEC-423: Ścisła unia sześciu wariantów MetricValueV1, w tym SQUARE_ROOT.
- DEC-424: MetricResultV1 z licznikami kwalifikacji danych.
- DEC-425: HALF_AWAY_FROM_ZERO wyłącznie na potrzeby prezentacji.
- DEC-426: RankingEntryV1, dokładne porównania i jawne przyczyny wykluczenia.
- DEC-427: Wersjonowany StatisticsExportV1.
- DEC-428: Odrębne ścisłe warianty FULL i PSEUDONYMIZED.
- DEC-429: Pseudonimy generowane osobno dla każdego eksportu, spójne wewnątrz raportu.
- DEC-430: Zatwierdzony format CSV oraz ochrona pól tekstowych przed formułami.
- DEC-431: Ścisły DomainErrorV1 z wersją i typowanymi szczegółami.
- DEC-432: Zachowanie wszystkich 23 istniejących kodów podstawowych.
- DEC-433: INFO, WARNING, ERROR, CRITICAL.
- DEC-434: Retryable nie zezwala na automatyczne powtarzanie działań fizycznych.
- DEC-435: Bez haseł, kluczy, surowych payloadów i stack trace w komunikatach użytkownika.
- DEC-436: Wykorzystanie istniejących SV, AV, NC i ST bez zwiększania liczby 621.
436 decyzji zatwierdzonych; G1 otwarta.

## DEC-437–448
- DEC-437: Rozdzielenie reguł domenowych, schematów tabel i szczegółowych kontraktów.
- DEC-438: AuditEventV1 zastępuje starszą definicję auditEvents.
- DEC-439: Aktualizacja indeksów AuditEventV1.
- DEC-440: Współdzielone ścisłe struktury pomocnicze i osobny kontrakt każdego z 92 zdarzeń.
- DEC-441: LocalBackupEnvelopeV1 z kluczem LOCAL_KEY.
- DEC-442: Pełne rekordy szkiców, zamiarów, migracji i transferów z zatwierdzonymi wykluczeniami.
- DEC-443: Weryfikacja kopii transferowej względem zamrożonej migawki i podpisanego protokołu.
- DEC-444: Trwały AuthorityTransitionIntentV1 w magazynie technicznym.
- DEC-445: Blokada finansów przy niedokończonym przejściu; zgodność obu magazynów przed aktywacją lub wydaniem pakietu.
- DEC-446: backupId jawne null przed utworzeniem zweryfikowanego backupu transferowego.
- DEC-447: CapacityPreflightV1 przed operacją fizyczną z uwzględnieniem rozliczenia i recovery.
- DEC-448: Siedem pakietów 27G bez rozszerzania funkcjonalności i katalogu testów.

## DEC-449 – Home Edition
- DEC-449: Wariant B – Domowy bezpieczny: minimalizacja złożoności technicznej przy zachowaniu integralności finansowej, bezpieczeństwa operacyjnego, odporności na awarie i funkcjonalności użytkowych.
Poprzedni niezatwierdzony pakiet propozycji 27G.3 wycofany. Szczegóły 28A: [30](30-home-backup-and-restore.md), do zatwierdzenia.

## DEC-450–461 – zatwierdzone 28A
- DEC-450: Pełna wersjonowana kopia JSON wszystkich tabel aktualnego schematu.
- DEC-451: Pojedynczy SHA-256 dokładnych bajtów UTF-8 payloadu, bez kanonizacji backupu.
- DEC-452: NONE domyślny, PASSWORD opcjonalny AES-256-GCM.
- DEC-453: Kopie lokalne bez szyfrowania i dodatkowego klucza.
- DEC-454: Rezygnacja z GZIP.
- DEC-455: Atomowe zwiększanie recoveryRevision przy każdej zmianie istotnej dla odzyskiwania.
- DEC-456: Aktualność według tożsamości bazy, generacji, schematu i rewizji.
- DEC-457: Pięć kopii lokalnych i pięć zewnętrznych, ponowny odczyt obowiązkowych kopii.
- DEC-458: Walidacja tymczasowa i atomowe zastąpienie bazy.
- DEC-459: Nowa generacja, obowiązkowe kontrole fizyczne, brak automatycznego ponawiania operacji.
- DEC-460: Kontrola rozmiaru, pojemności i poprawności bez obcinania historii.
- DEC-461: Zachowanie zastąpionych decyzji i testów oraz konsolidacja podczas 28F.

### Status zastąpienia
- DEC-084 SUPERSEDED → DEC-452
- DEC-170 SUPERSEDED → DEC-450, DEC-452
- DEC-174 SUPERSEDED → DEC-454
- DEC-176 SUPERSEDED → DEC-455, DEC-456
- DEC-177 SUPERSEDED → DEC-453, DEC-457
- DEC-378 SUPERSEDED → DEC-450, DEC-451
- DEC-381 SUPERSEDED → DEC-451, DEC-455
- DEC-382 SUPERSEDED → DEC-455
- DEC-386 SUPERSEDED → DEC-455
- DEC-387 SUPERSEDED → DEC-455
- DEC-388 SUPERSEDED → DEC-456
- DEC-441 SUPERSEDED → DEC-453
- DEC-442 SUPERSEDED → DEC-455
- DEC-171 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-452
- DEC-172 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-452
- DEC-173 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-451
- DEC-175 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-460
- DEC-277 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-451
- DEC-379 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-450, DEC-452
- DEC-380 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-452
- DEC-383 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-455, DEC-456
- DEC-384 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-455
- DEC-385 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-455
- DEC-391 PARTIALLY_SUPERSEDED (zakres backupu) → DEC-460
Pozostałe decyzje zachowane; transfer 28B do akceptacji.

## DEC-462–473 – zatwierdzone 28B
- DEC-462: Jeden plik HomeSnapshotV1 w formacie .pokerbackup.
- DEC-463: Rezygnacja z ECDSA, JWK, podpisów i dodatkowych pakietów.
- DEC-464: Pięć statusów; zastąpienie ACTIVATION_PENDING przez RECOVERY_PENDING.
- DEC-465: Trwały RETIRED przed pierwszym udostępnieniem pliku transferowego.
- DEC-466: Trwała zamrożona kopia, ponowny eksport i obowiązkowa weryfikacja.
- DEC-467: Ręczne potwierdzenie wycofania źródła bez dowodu kryptograficznego.
- DEC-468: Minimalny rekord uprawnień poza importowaną bazą; blokada przy niespójności.
- DEC-469: Anulowanie wyłącznie przed rozpoczęciem trwałego wycofania.
- DEC-470: Idempotentne etapy bez automatycznej reaktywacji.
- DEC-471: Nowa generacja, kontrola fizyczna i wyjaśnienie operacji po backupie.
- DEC-472: Minimalna historia transferu bez synchronizacji i potwierdzeń zwrotnych.
- DEC-473: Akceptacja braku globalnej gwarancji jednego aktywnego urządzenia.
- DEC-161 SUPERSEDED → DEC-464
- DEC-163 SUPERSEDED → DEC-462, DEC-465, DEC-466, DEC-467
- DEC-164 SUPERSEDED → DEC-467, DEC-473
- DEC-165 SUPERSEDED → DEC-463
- DEC-167 SUPERSEDED → DEC-469
- DEC-393 SUPERSEDED → DEC-462, DEC-463
- DEC-394 SUPERSEDED → DEC-462
- DEC-395 SUPERSEDED → DEC-463
- DEC-396 SUPERSEDED → DEC-462, DEC-467, DEC-468
- DEC-397 SUPERSEDED → DEC-466, DEC-467
- DEC-398 SUPERSEDED → DEC-465
- DEC-399 SUPERSEDED → DEC-471, DEC-472
- DEC-401 SUPERSEDED → DEC-463
- DEC-402 SUPERSEDED → DEC-463
- DEC-403 SUPERSEDED → DEC-463
- DEC-443 SUPERSEDED → DEC-466
- DEC-168 PARTIALLY_SUPERSEDED → DEC-470
- DEC-266 PARTIALLY_SUPERSEDED → DEC-462, DEC-463
- DEC-267 PARTIALLY_SUPERSEDED → DEC-463
- DEC-368 PARTIALLY_SUPERSEDED → DEC-472
- DEC-400 PARTIALLY_SUPERSEDED → DEC-466
- DEC-404 PARTIALLY_SUPERSEDED → DEC-468
- DEC-444 PARTIALLY_SUPERSEDED → DEC-468, DEC-470
- DEC-445 PARTIALLY_SUPERSEDED → DEC-465, DEC-468
28C do zatwierdzenia.

## DEC-474–483 – zatwierdzone 28C
- DEC-474: Redukcja z 92 do 24 typów zdarzeń zgodnie z dokumentem 32.
- DEC-475: Ścisłe warianty akcji wewnątrz skonsolidowanych typów.
- DEC-476: Odwołania do trwałych danych zamiast niepotrzebnego ich powielania.
- DEC-477: Zachowanie pełnej historii finansowej, żetonów i odzyskiwania.
- DEC-478: Rezygnacja z previousEventHash i eventHash.
- DEC-479: Niezmienność przez aplikację, atomowość i kolejność zdarzeń.
- DEC-480: Brak trwałego audytowania preferencji prezentacyjnych i eksportów statystyk.
- DEC-481: Czytelny dziennik operacji tylko do odczytu z filtrowaniem.
- DEC-482: Zachowanie informacji o źródle backupu i poprzedniej generacji po restore.
- DEC-483: Zachowanie mapowania wszystkich 92 zdarzeń i konsolidacja testów w 28F.
- DEC-355 SUPERSEDED → DEC-474
- DEC-357 SUPERSEDED → DEC-474
- DEC-366 SUPERSEDED → DEC-451, DEC-476
- DEC-367 SUPERSEDED → DEC-478, DEC-482
- DEC-369 SUPERSEDED → DEC-478
- DEC-440 SUPERSEDED → DEC-474, DEC-475
- DEC-151 PARTIALLY_SUPERSEDED → DEC-478, DEC-479
- DEC-277 PARTIALLY_SUPERSEDED → DEC-451, DEC-478
- DEC-356 PARTIALLY_SUPERSEDED → DEC-474, DEC-475, DEC-478
- DEC-359 PARTIALLY_SUPERSEDED → DEC-476, DEC-477
- DEC-368 PARTIALLY_SUPERSEDED → DEC-472, DEC-474, DEC-475
- DEC-438 PARTIALLY_SUPERSEDED → DEC-474, DEC-475, DEC-478
- DEC-439 PARTIALLY_SUPERSEDED → DEC-479
28D do zatwierdzenia.

## DEC-484–493 – zatwierdzone 28D
- DEC-484: 18 tabel logicznych przez konsolidację gameParticipants z games, pod warunkiem bezpiecznej pojemności.
- DEC-485: Zagnieżdżony GameParticipantEmbedded z zachowaniem UUID, statusu i pozycji.
- DEC-486: Unikalność uczestników, zachowanie pozycji i atomowość zmian składu.
- DEC-487: Zachowanie trwałych danych uczestników niezbędnych do odtworzenia historii anulowanych sesji.
- DEC-488: Osobne tabele księgi, ruchów żetonów i rewizji rozgrywek.
- DEC-489: Odrębne szkice, zamiary, kontrole gotówki i inwentaryzacje.
- DEC-490: Osobne tabele backupu, migracji i transferu.
- DEC-491: Usunięcie wyłącznie pól związanych z wycofanymi mechanizmami.
- DEC-492: Pełna kopia aktualnego schematu, bez fikcyjnej migracji przed pierwszym PROD.
- DEC-493: Zachowanie limitów bezpieczeństwa i obowiązkowych testów przed ostatecznym zatwierdzeniem fizycznego schematu.
- DEC-068 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-080 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-096 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-115 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-134 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-159 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-178 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-184 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-211 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-243 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-251 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-264 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-285 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-297 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-322 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
- DEC-404 PARTIALLY_SUPERSEDED (liczba tabel) → DEC-484, DEC-492
28E do zatwierdzenia.

## DEC-494–505 – zatwierdzone 28E
- DEC-494: Jedno źródło ścisłych kontraktów współdzielonych przez moduły.
- DEC-495: Wspólna warstwa walidacji z zachowaniem wszystkich kontroli V0–V6.
- DEC-496: Jedna ścieżka transakcyjna, CAS, idempotencja, authorityEpoch i fencing.
- DEC-497: Trwałe przejścia między magazynami z blokadą przy niezgodności.
- DEC-498: Atomowa aktualizacja recoveryRevision i zamknięta lista wyjątków technicznych.
- DEC-499: Zachowanie wyłącznie mechanizmów hashy i wersji wykorzystywanych przez Home Edition.
- DEC-500: Szczegółowe porównanie danych biznesowych bez nadmiarowych hashy całych baz.
- DEC-501: Ścisłe warianty zdarzeń zgodnie z mapowaniem 92 → 24.
- DEC-502: BACKUP_CHECKSUM_MISMATCH zamiast TRANSFER_SIGNATURE_INVALID.
- DEC-503: Rozdzielenie daty biznesowej i prezentacji statystyk, domyślnie Europe/Warsaw.
- DEC-504: CapacityPreflight i techniczna rezerwa miejsca, bez deklarowania nieosiągalnych gwarancji.
- DEC-505: Zachowanie solvera, statystyk i krytycznych celów bezpieczeństwa testów.
- DEC-265 SUPERSEDED → DEC-498
- DEC-432 SUPERSEDED → DEC-502
- DEC-204 PARTIALLY_SUPERSEDED → DEC-503
- DEC-268 PARTIALLY_SUPERSEDED → DEC-500
- DEC-269 PARTIALLY_SUPERSEDED → DEC-499
- DEC-277 PARTIALLY_SUPERSEDED → DEC-499
- DEC-279 PARTIALLY_SUPERSEDED → DEC-504
- DEC-407 PARTIALLY_SUPERSEDED → DEC-500
- DEC-409 PARTIALLY_SUPERSEDED → DEC-500
- DEC-444 PARTIALLY_SUPERSEDED → DEC-497
- DEC-447 PARTIALLY_SUPERSEDED → DEC-504
28F do zatwierdzenia.

## DEC-506–511 — zatwierdzone 28F
- DEC-506: Wycofanie dziewięciu scenariuszy dotyczących usuniętych mechanizmów technicznych.
- DEC-507: Połączenie 28 identyfikatorów jako obowiązkowych wariantów, bez utraty asercji i poziomów testowania.
- DEC-508: Dostosowanie opisów testów do Home Edition i zachowanie testów opcjonalnego szyfrowania.
- DEC-509: Wprowadzenie 12 pakietów HOM01–HOM12.
- DEC-510: Zachowanie krytycznych testów, regresji v4, niezależnych mechanizmów weryfikacji i progów jakości.
- DEC-511: Pełne mapowanie aktywnych wymagań i testów przed zaliczeniem bramy G1.
Statusy i zakres zastąpienia w traceability/decisions.json. Aktywny katalog 596 ID, 28 wariantów, 9 wycofanych, 12 HOM. G1 otwarta.

## DEC-512–518 — zatwierdzone
- DEC-512: Podział 14 luk na siedem blokerów startu, sześć zadań TEST i jedno zadanie hostingowe przed PROD.
- DEC-513: Zmiana kryteriów gotowości G1 zgodnie z raportem 37, bez obniżania bezpieczeństwa finansowego.
- DEC-514: Domknięcie projektu w czterech pakietach P1–P4, bez niepotrzebnego rozszerzania specyfikacji.
- DEC-515: Realizacja przez Codex etapami, z testami i kontrolą każdego pakietu.
- DEC-516: Krytyczne oczekiwania finansowe i recovery przed odpowiednim kodem, pozostałe fixtures i wektory etapowo w TEST.
- DEC-517: Zachowanie wszystkich zatwierdzonych kryteriów jakości, niezależnego audytu i testów fizycznych przed publikacją.
- DEC-518: Model startowy i docelowy Home: 19 tabel logicznych, zachowanie osobnej gameParticipants; bez konsolidacji uczestników w games.
DEC-484/485 zastąpione, 486/487 częściowo zastąpione wyłącznie w zakresie embedded. G1 BLOCKED.

## DEC-519–524 — zatwierdzone ustawienia P1-A
- DEC-519: Szybkie kwoty dokupienia domyślnie 500,1000,2000,5000 groszy; edycja i własna kwota.
- DEC-520: Motyw DARK domyślnie, LIGHT dostępny.
- DEC-521: Język polski (pl-PL) w pierwszym PROD.
- DEC-522: Obowiązkowe przypomnienia backupu bez trwałego wyłączenia.
- DEC-523: Usunięcie ogólnego klucza application.preferences.
- DEC-524: REBUY zachowuje zatwierdzony cel minimalizacji liczby żetonów, bez dodatkowych profili.

## DEC-525–530 — zatwierdzone 2026-12-02
- DEC-525: Potwierdzenie wykonania trwałej operacji w istniejącym obowiązkowym zdarzeniu audytowym, atomowo ze skutkiem; bez dodatkowej tabeli.
- DEC-526: Autosave i ustawienia techniczne: CAS i identyfikator ostatniego zapisu; starsze ponowienia odrzucane bez nadpisywania nowszych danych.
- DEC-527: Oddzielny hash treści polecenia i hash planu operacji.
- DEC-528: Wynik polecenia rozróżnia fazy PREPARED, PHYSICAL_CONFIRMED, FINAL i NON_PHYSICAL.
- DEC-529: Web Locks obowiązkowy dla operacji zmiany uprawnień między magazynami; fallback zachowany dla zwykłych zapisów.
- DEC-530: Kontrola przewidywanego rozmiaru danych przed każdym nowym zobowiązaniem, bez arbitralnego limitu dokupień.

## DEC-533 — zatwierdzone 2026-12-02
- DEC-533: Klasyfikacja skutków fizycznych w recovery w istniejących kontraktach PhysicalObservation i RecoveryStep: FULL (pełny), PARTIAL (częściowy, znany), NONE (potwierdzony brak skutku), UNKNOWN (nieznany, utrzymuje blokadę). Rozliczenie wyłącznie na podstawie ustalonych rzeczywistych skutków z zachowaniem reguł finansowych i integralności, w tym DEC-111. Null nie oznacza zera. Plan niezmienny, obserwacje trwałe, każdy dodatkowy krok fizyczny poprzedzony trwałym planem; zakaz automatycznego ponawiania. Bez nowych funkcjonalności, tabel, poleceń, typów audytu i stanów głównych.
DEC-531 i DEC-532 zatwierdzono odrębnie (poniżej).

## DEC-531 — zatwierdzone
- DEC-531: Kontrolowany wyjątek CAS-only rozszerzający DEC-526 wyłącznie na COUNTING_RETURN_TO_PLAY, COMPLETED_RETURN_READY i ALLOCATION_ACCEPT bez skutków finansowych lub fizycznych. CAS oczekiwanego stanu, generacji i właściwej rewizji, atomowy zapis commandId, commandHash i committedRevision ostatniego polecenia. Starsze ponowienia odrzucane bez nadpisywania nowszych danych; brak gwarancji historycznego wyniku po kolejnych zapisach. Zachować obowiązkowy audyt innych operacji, dotychczasowe klasy rewizji, integralność i bezpieczeństwo finansowe. Bez nowych tabel, poleceń, typów audytu i funkcjonalności.

## DEC-532 — zatwierdzone
- DEC-532: Wariant B: rejestrowanie rzeczywistych nieplanowanych ruchów gotówki i żetonów w istniejących kontraktach PhysicalObservation i RecoveryStep; rozróżnienie PLANNED (powiązanie z trwałym planem) i UNPLANNED (bez fikcyjnego powiązania, z uzasadnieniem). Plan niezmienny, obserwacje trwałe; obserwacja sama nie zmienia księgi ani ewidencji żetonów. Rozliczenie rzeczywistych skutków wyłącznie po pełnej walidacji domenowej, CAS, idempotencji i obowiązkowym audycie. Niewyjaśnione skutki utrzymują blokadę zgodnie z DEC-533; każdy dodatkowy krok fizyczny wymaga wcześniejszego trwałego planu. Bez dodatkowych tabel, poleceń, typów audytu i funkcjonalności.

## DEC-534 — zatwierdzone 2026-12-02
- DEC-534: Doprecyzowanie DEC-111: rozliczenie rozgrywki wymaga jednoczesnej pełnej zgodności wartości finansowej puli oraz ilości żetonów każdego koloru ze stanem ewidencyjnym wynikającym ze wszystkich zatwierdzonych ruchów. Dopuszcza się uwzględnianie rzeczywistych, udokumentowanych i zweryfikowanych ruchów nieplanowanych zgodnie z DEC-532 i DEC-533. Uzgodnienie nie może polegać na modyfikacji pierwotnej historii, fikcyjnych ruchach, automatycznym wyrównywaniu różnic ani zmianie wyników finansowych. Niewyjaśniona rozbieżność wartości lub ilości dowolnego koloru uniemożliwia rozliczenie. Zachowuje się zerową tolerancję, obowiązek inwentaryzacji po wykryciu różnicy oraz zakaz rozliczenia niezweryfikowanego.
DEC-111 pozostaje APPROVED; DEC-534 doprecyzowuje, nie zastępuje ani nie osłabia jej wymagań.

## DEC-535 — zatwierdzone 2026-12-02
- DEC-535: Wariant A, doprecyzowanie DEC-533: PARTIAL obejmuje wszystkie znane, niezerowe skutki fizyczne niezgodne z planem, w tym wykonanie częściowe, przekroczenie planowanej ilości i odmienne ruchy. Jeśli choć jeden wymagany skutek pozostaje nieznany, obowiązuje UNKNOWN. NONE wymaga potwierdzenia braku skutków fizycznych brutto, nie tylko zerowego bilansu netto. FULL oznacza znany skutek w pełni zgodny z planem. Klasyfikacja nie stanowi zgody na automatyczne rozliczenie; zachować DEC-111, DEC-532–534 i trwały plan przed każdym dodatkowym krokiem fizycznym. Bez dodatkowych klasyfikacji, stanów, tabel, poleceń, zdarzeń audytowych i funkcjonalności.
DEC-533 pozostaje APPROVED; DEC-535 doprecyzowuje klasyfikację, bez osłabienia blokad.

## DEC-536 — zatwierdzone 2026-12-02
- DEC-536: Wariant D, doprecyzowanie DEC-525/528: dla istniejących przejść ROOT/LOCAL dopuszcza się dwa powiązane, niezmienne potwierdzenia etapowe w auditEvents. Pierwsze atomowo z trwałym skutkiem głównej operacji, drugie atomowo z finalizacją protokołu po potwierdzeniu zgodności obu magazynów. Powiązanie przez TransitionBinding, transitionId, identyfikator i hash pierwotnego polecenia oraz kontekst generacji. MAIN_COMMITTED pozostaje etapem wewnętrznym, FINAL wyłącznie po wszystkich wymaganych etapach. Ponowienie nie może powtórzyć skutku main; wznowienie pod aktualnymi uprawnieniami, Web Locks, CAS, fencing i trwałymi blokadami. Niezmienność audytu i dotychczasowe zasady idempotencji pozostałych operacji zachowane. Bez nowych tabel, publicznych poleceń, typów audytu i funkcjonalności. Dopuszczalne doprecyzowanie istniejących akcji audytu o rzeczywisty etap, bez fikcyjnego zdarzenia i bez zmiany znaczenia historycznych danych.
DEC-525 i DEC-528 pozostają APPROVED; zakres wyjątku ograniczony do istniejących przejść między magazynami.

## DEC-537 — zatwierdzone 2026-12-02
- DEC-537: RESTORE: zatwierdzone dwa rozłączne warianty techniczne STANDARD i TRANSFER istniejącego polecenia. TRANSFER wymaga zgodnego transferId, zweryfikowanego pliku i jawnego potwierdzenia wycofania źródła; oba warianty tworzą nową generację RECOVERY_PENDING, bez automatycznej aktywacji. TRANSFER_ACTIVATE pozostaje osobne po obowiązkowych kontrolach. Bez nowego polecenia ani funkcjonalności.

## DEC-538 — zatwierdzone 2026-12-02
- DEC-538: Doprecyzowanie DEC-528/536: PREPARED obejmuje niezakończony trwały protokół ROOT/LOCAL również po MAIN_COMMITTED; szczegółowy wewnętrzny etap i konieczność kontynuacji są jawne w wyniku. Nie oznacza sukcesu całej operacji ani zezwolenia na ponowienie skutku. FINAL wyłącznie po końcowym potwierdzeniu; cztery publiczne fazy bez zmian.

## DEC-539 — zatwierdzone 2026-12-02
- DEC-539: Doprecyzowanie DEC-532: szczegółowa tablica ObservedCashMovement w istniejącym PhysicalObservation, z identyfikatorem, PLANNED/UNPLANNED, referencją do rzeczywistego planu lub null, kierunkiem CASH_IN/CASH_OUT, kwotą w groszach, playerId i fundingId jeśli dotyczą, uzasadnieniem ruchu nieplanowanego. Ustalenie rzeczywistych przepływów i właścicieli, nie tylko sum; brak fikcyjnego powiązania, brak księgowania przez samą obserwację. Zachować blokadę przy nieustalonych faktach, niezmienny plan, CAS, idempotencję i audyt. Bez nowych tabel, poleceń, typów audytu i funkcjonalności.

## DEC-540 — zatwierdzone 2026-12-02
- DEC-540: Wariant C: niezmienione zdarzenia finansowania zachowują fundingId; zmienione otrzymują nowe ID i referencje do zastępowanego finansowania. Aktualna migawka obejmuje wyłącznie skuteczne finansowanie, bez podwójnego zliczania; wcześniejsze rewizje pozostają niezmienne. Odtworzenie pominiętego finansowania wyłącznie na podstawie udokumentowanych rzeczywistych faktów. Korekta ewidencyjna nie tworzy fikcyjnego zamiaru fizycznego ani czasu przekazania gotówki; korekta fizyczna wymaga istniejącego OperationIntent. Zachować reguły korekt, księgi, CAS i audytu. Bez nowych tabel, poleceń, typów audytu i funkcjonalności.

## DEC-541 — zatwierdzone 2026-12-02
- DEC-541: Wariant B: jawna rezygnacja z bootstrapu wyłącznie przed pierwszym trwałym commitem main, pod wspólnym Web Lock, po potwierdzeniu pustki wszystkich 19 tabel, braku skutku fizycznego wymagającego recovery i CAS pełnego lokalnego kontekstu. Zachować installationId i UNASSIGNED, usunąć wyłącznie niedokończony binding, zwiększyć monotoniczną local.revision. Stare koperty z poprzednią rewizją odrzucać, bez automatycznego rebase; nowa jawna próba otrzymuje nowy commandId/key/transitionId. Wznowienie tylko identycznego istniejącego bindingu. Kontrolowany wyjątek CAS-only bez historycznego receipt anulowania przed utworzeniem main; nie dotyczy RETIRED ani istniejących danych. Po MAIN_COMMITTED wyłącznie kontrolowane wznowienie. Bez dodatkowych tabel, poleceń, typów audytu i funkcjonalności.

## DEC-542 — zatwierdzone 2026-12-02
- DEC-542: Wariant B: typowane potwierdzenia operatora dla historycznych wyników i udokumentowanej rekonstrukcji finansowania w istniejących strukturach, z rzeczywistą podstawą, zakresem, kwotami i czasem potwierdzenia. Rozróżnić dowód wewnętrzny i ręczny; nie fabrykować referencji, zamiarów ani dat fizycznych. Nie zastępować kontroli finansowych ani traktować oświadczenia jako niezależnego dowodu autentyczności. Bez nowych tabel, załączników i funkcjonalności.

## DEC-543 — zatwierdzone 2026-12-02
- DEC-543: Wariant B: istniejący CorrectionDraft zawiera ścisłą roboczą CorrectionProposal z niepełnymi wartościami i bez fikcyjnych referencji przyszłych skutków; finalną migawkę i plan generuje silnik. Zachować CAS, reguły korekty, DEC-540, trwały zamiar przed skutkiem fizycznym i atomowość. Bez nowego typu szkicu, polecenia lub funkcjonalności.

## DEC-544 — zatwierdzone 2026-12-02
- DEC-544: Wariant B: pełne indywidualne porównanie danych migracji bez próbkowania, trwały ograniczony wynik pokrycia i niezgodności zamiast powielania wszystkich par. Zachować DEC-410/500, obowiązkową zweryfikowaną kopię, adapter, blokady i walidację, bez dodatkowych hashy pełnych baz ani tabel. Nie gwarantować późniejszego odtworzenia par po utracie kopii lub kodu.

## DEC-545 — zatwierdzone 2026-12-02
- DEC-545: KPI-21 jako INTEGER ze znakiem: dodatnia seria zysków, ujemna strat, zero neutralna; nieznany wynik przerywa ciągłość, nie jest neutralny, aktualna seria UNAVAILABLE gdy ostatni wynik nieznany lub brak kwalifikacji. KPI-19/20 nie łączą serii przez nieznany odcinek. GKPI-15 obejmuje historyczne UNVERIFIED i PENDING informacyjnie, GKPI-14 VERIFIED; PENDING poza rankingiem finansowym. Bez nowych KPI, statusów lub funkcjonalności.

## DEC-546 — zatwierdzone 2026-12-02
- DEC-546: Wariant C: po częściowym wykonaniu START kontynuować wyłącznie niewykonane elementy niezmiennego zaakceptowanego pełnego planu przy aktualnym CAS i ponownej walidacji finansowania/zapasu. Nie uruchamiać re-solve pozostałych graczy ani pełnego START z już zaksięgowanym D. Przy niezgodności istniejące recovery lub bezpieczne rozliczenie/anulowanie przed nową akceptacją. Skuteczne FundingEvent utrwalać w istniejących terminalnych operationIntents przed końcową migawką; bez zmiany P0–P7, tabel i funkcjonalności.

## DEC-547 — zatwierdzone 2026-12-02
- DEC-547: Wariant B: zachować limity rekordów i backupu, cele benchmarków jako oddzielne obciążenia, nie gwarantowane jednoczesne maksima. Predykcyjny preflight przed nowym zobowiązaniem i dodatkowym krokiem, z rezerwą na obowiązkowe terminalne obrazy; przy nieprzewidywalnym przekroczeniu fail closed i ręczne zabezpieczenie faktów według 39. Bez obcinania historii, arbitralnego limitu dokupień, zwiększania limitów ani bezwarunkowej gwarancji quota lub dowolnie długiego recovery.

## DEC-548 — zatwierdzone 2026-12-02
- DEC-548: Trzy rozłączne warianty istniejącego TRANSFER_ACTIVATE/ACTIVATE: STANDARD po zwykłym RESTORE bez fikcyjnego transferId i potwierdzenia wycofania źródła, TRANSFER z dotychczasowymi wymaganiami planowanego transferu, EMERGENCY z rzeczywistymi potwierdzeniami awaryjnego przejęcia według 31. Wszystkie wymagają aktualnych kontroli gotówki i kolorów, braku niepewności, Web Lock, CAS i dwóch receipt DEC-536. Import FINAL nie oznacza aktywacji; bez nowego polecenia, nazwy akcji ani funkcjonalności.

## DEC-549 — zatwierdzone 2026-12-02
- DEC-549: Opcjonalna rzeczywista historia w pierwszym atomowym commicie jednorazowej inicjalizacji pustej PROD; historia i rzeczywiste salda otwarcia odrębne semantycznie, bez historycznych księgowań. Związać komplet wejścia z bootstrap hash/binding; zachować istniejące HISTORICAL_GAME_RECORD i audyt, dwa receipt otwarcia, blokadę powtórnej inicjalizacji i DEC-541/542. Bez importera v4, dopisywania późniejszej historii ani nowej funkcjonalności.

## DEC-550 — zatwierdzone 2026-12-02
- DEC-550: Konserwatywna macierz istniejących ruchów żetonów: usunięcie tylko fizycznie dostępnych lub wyłączonych poza grą, utrata z rzeczywiście ustalonego koszyka poza grą, odnalezienie do udokumentowanego dostępnego lub wyłączonego; korekta inwentaryzacyjna tylko rzeczywisty udokumentowany dozwolony kierunek, odwrócenie dokładnie odwrotne do oryginału. Bez fikcyjnego uzgodnienia kolorów, zmiany wyniku, MISSING->EXTERNAL bez odrębnej zatwierdzonej procedury, nowych typów ruchów i funkcjonalności. DEC-111/534 zachowane.

## DEC-551 — zatwierdzone 2026-12-02
- DEC-551: Wariant B: typowane potwierdzenie rzeczywistych pominiętych operacji kasowych w istniejącej cashReconciliations, bez fikcyjnego intentu, właściciela, czasu, wpłaty lub ponownego skutku fizycznego; wyłącznie legalne wzorce 13/19 i rzeczywiste dowody. Istniejąca CASH_MISMATCH_RESOLVED rozróżnia RECORD_COMMITTED (legalna rekonstrukcja ewidencyjna, blokada pozostaje) i FINAL_RECONCILED (ponowne pełne liczenie i rzeczywista różnica zero). Zachować DEC-542, zależności, CAS, receipt, audyt, zero tolerancji, bez nowego konta, tabeli, polecenia, nazwy akcji ani funkcjonalności.

## DEC-552 — zatwierdzone 2026-12-02
- DEC-552: Wariant B: dla istniejących wieloetapowych procesów technicznych migracji, aktualizacji i rollbacku jednej bazy trwały binding i jeden terminalny receipt rzeczywistego sukcesu lub niepowodzenia; StoredOutcome PROCESS_FAILED z typowanym błędem zwraca REJECTED jako nieudany wynik procesu z rzeczywistym zapisem technicznym, bez fikcyjnego sukcesu. MIGRATION_FAILED dla udokumentowanej awarii; SAFETY_LOCK_RESOLVED dla nieudanej aktualizacji/rollbacku wyłącznie po udowodnieniu bezpiecznego powrotu do zgodnego buildu i V6. Zachować odrębne trwałe rekordy rzeczywistych prób migracji w migrationHistory i unikalność skutecznego wykonania deskryptora; nie nadpisywać nieudanych prób, nie auto-retry/downgrade. DEC-536 nadal tylko ROOT/LOCAL; bez nowych tabel, komend, akcji, kodów i funkcjonalności.

## DEC-553 — zatwierdzone 2026-12-02
- DEC-553: Wariant B – rekonstrukcja na podstawie rzeczywistych dowodów. Dopuszcza się ewidencyjną rekonstrukcję rzeczywiście wykonanego, pominiętego finansowania aktywnej gry bez istniejącego OperationIntent, wyłącznie na podstawie kompletnych, spójnych i zweryfikowanych dowodów oraz zgodnie z istniejącymi regułami finansowymi. Kompletny skuteczny FundingEvent zostaje utrwalony w istniejącym CashControlEvidenceBatch z jednoznacznym provenance rekonstrukcji. Standardowe finansowania i finansowania zrekonstruowane tworzą wspólną projekcję skutecznego finansowania aktywnej sesji, z globalną kontrolą unikalności i zakazem podwójnego rozliczenia. Rekonstrukcja wymaga atomowego zapisu wszystkich skutków księgowych, ruchów żetonów, dowodów, rewizji, audytu i receipt, z zachowaniem CAS, generation, idempotencji i preflight pojemności. Nie tworzy się fikcyjnego OperationIntent, fikcyjnej wcześniejszej rewizji gry ani nie powtarza się fizycznej operacji. Blokada pozostaje aktywna do wykonania wymaganych ponownych kontroli fizycznych i potwierdzenia zgodności zgodnie z obowiązującymi regułami. Jeżeli istnieje wcześniejszy OperationIntent, stosuje się standardowe recovery. Jeżeli dowody są niekompletne, sprzeczne lub nie pozwalają odtworzyć legalnego finansowania, rekonstrukcja jest niedopuszczalna. Bez nowych tabel, poleceń, akcji audytowych i rozszerzania funkcjonalności biznesowej. Zachować DEC-540, DEC-542, DEC-547 i DEC-551 oraz jawnie ujednolicić kontrakt DEC-546 w zakresie źródeł finansowania aktywnej sesji.

## DEC-554 — Trwały dowód zamknięcia finansowania — zatwierdzone 2026-12-02
- DEC-554: Wariant A. Dopuszcza się utrwalanie zamknięć skutecznych źródeł finansowania w istniejących obowiązkowych zdarzeniach audytowych SESSION_PLAYER_REMOVED i SESSION_CANCELLED. Payloady obu akcji zawierają obowiązkową, ścisłą listę FundingClosure. Dla legalnych operacji niewymagających fizycznego OperationIntent zdarzenie audytowe stanowi normatywne trwałe źródło dowodu zamknięcia finansowania. Dla operacji fizycznych źródłem pozostaje terminalny OperationIntent, a zdarzenie audytowe zawiera jego zgodną projekcję, która nie stanowi odrębnego zamknięcia. Wszystkie źródła zamknięcia tworzą wspólną projekcję skutecznego finansowania z globalną kontrolą unikalności fundingId w zachowanej gałęzi historii. Zamknięcia, skutki księgowe, zmiany uczestników lub gry, wymagane rewizje, audyt i receipt są zapisywane atomowo, zgodnie z CAS, generacją, idempotencją i preflight pojemności. Nie dopuszcza się fikcyjnych intentów, fikcyjnych transakcji, ponownego rozliczenia, reaktywacji zamkniętego finansowania ani wnioskowania o zamknięciu wyłącznie z salda. Zachować dotychczasowe zasady REFUND i KEEP oraz wszystkie warunki kontroli fizycznych. Bez nowych tabel, poleceń, akcji audytowych i rozszerzania funkcjonalności biznesowej.

## DEC-555 — Bazowa wersja trwałych kontraktów v5 — zatwierdzone 2026-12-02
- DEC-555: Wariant B. Właściciel potwierdza, że wcześniejsze projektowane kształty trwałych rekordów Poker Licznik v5 nie były wykorzystywane do zapisu danych wymagających zachowania lub migracji. Pierwszy kompletny i zatwierdzony zestaw formalnych kontraktów v5 stanowi bazową wersję trwałego modelu danych. Wcześniejsze wersje dokumentacji są historią projektową, a nie automatycznie wspieranymi wersjami trwałych danych. Nie tworzy się adapterów, deskryptorów migracji ani fikcyjnych rekordów historii migracji dla niewdrożonych formatów. Zachować wszystkie obowiązujące bramy wersji, ścisłą walidację V0–V6, kontrolę zgodności backupów oraz mechanizmy przyszłych migracji, aktualizacji i rollbacku. Nieznane i niewspierane wersje danych podlegają odrzuceniu bez automatycznego resetu, niejawnej konwersji lub nadpisania. Zachować historię dokumentacji, decyzji, testów oraz zatwierdzone zasady historycznego bootstrapu i regresji v4. Jeżeli zostanie ujawniony rzeczywisty wcześniejszy format danych wymagający zachowania, jego obsługa wymaga odrębnego zatwierdzonego kontraktu migracyjnego. Bez rozszerzania funkcjonalności biznesowej.

## DEC-556 — Samowystarczalność trwałych dowodów — zatwierdzone 2026-12-03
- DEC-556: Wariant B. Każdy dowód wymagany do ponownej walidacji zatwierdzonej operacji musi stanowić część trwałego modelu danych, być zapisany atomowo z operacją i zachować niezmienność zgodną z historią. Restart, backup w jednym pliku, restore i transfer urządzenia muszą umożliwiać pełną ponowną walidację bez ulotnego kontekstu poprzedniego procesu. Niezależny orakl testowy nie stanowi źródła danych produkcyjnych. Brak wymaganego dowodu oznacza odmowę i zachowanie obowiązujących blokad. Uwzględnić DEC-547 i DEC-555. Bez nowych tabel, poleceń, akcji audytowych i rozszerzania funkcjonalności biznesowej.

## DEC-557 — Trwała identyfikacja faktów finansowych — zatwierdzone 2026-12-03
- DEC-557: Wariant B. Każdy fakt wykorzystany do rekonstrukcji finansowania zgodnie z DEC-553 musi posiadać trwałe, zweryfikowane powiązanie z dowodem rzeczywistego zdarzenia. Wymagane są identyfikacja źródła dowodu, zakres jego obowiązywania, powiązanie z finansowaniem oraz kontrola ponownego użycia w zachowanej gałęzi historii. Sam nowy UUID, zgodność kwoty, czas wprowadzenia rekordu, niezweryfikowana deklaracja operatora ani zgodność końcowego salda nie stanowią wystarczającego dowodu. Jeżeli nie istnieje wiarygodna podstawa dowodowa, rekonstrukcja jest niedopuszczalna. Zapis poświadczenia nie tworzy sam w sobie dowodu rzeczywistego zdarzenia. Zachować DEC-553, DEC-554 i DEC-556 oraz istniejące zasady recovery.

## DEC-558 — Trwałe granice wymian fizycznych — zatwierdzone 2026-12-03
- DEC-558: Wariant B. Każda nieplanowana wymiana żetonów dopuszczona podczas recovery musi posiadać trwałe powiązanie wszystkich obserwowanych faktów należących do tej konkretnej wymiany. Zachować zgodność wartości każdej wymiany, właściciela, wersji zestawu żetonów, sesji i obserwacji fizycznych. Grupowanie nie może być generowane retrospektywnie na podstawie matematycznego dopasowania kwot. Przy niewystarczającym dowodzie zachować recovery i wymagane blokady. Zachować DEC-111, DEC-113, DEC-534, DEC-550 i DEC-556.

## ARCH-SIMPLIFY-03 — zatwierdzenie podane w zleceniu właściciela

Poniższe wpisy są konsolidacyjną redakcją zatwierdzonych wariantów B przekazanych w zleceniu ARCH-SIMPLIFY-03, z ostateczną tabelą DEC-560 w [77](77-arch-simplify-03.md). Wcześniejsze brzmienia pozostają w historii.

### DEC-559 — Jedna kopia operacyjna
- DEC-559: Wariant B. Jedynym formatem odtwarzalnym jest ścisły JSON NONE z SHA-256 dokładnych bajtów UTF-8 payloadu HomeSnapshotV1. Bez aktywnego PASSWORD, AES-GCM, PBKDF2 i kompresji. Zachować ścisły walidator, limity, osobny TEST/PROD i DEC-555.

### DEC-560 — Stabilny backup zdarzeniowy
- DEC-560: Wariant B. Kopia operacyjna jest dopuszczalna wyłącznie w stabilnym stanie. Obowiązuje ostateczna tabela dwunastu zdarzeń w dokumencie 77, z retencją 5+5, readback przed rotacją, bez harmonogramów, przypomnień i dodatkowej interakcji podczas gry. Niepowodzenie kopii nie cofa zatwierdzonej operacji finansowej.

### DEC-561 — Wspólny koordynator importu
- DEC-561: Wariant B. STANDARD, TRANSFER i EMERGENCY współdzielą staging i koordynator importu. Zachować odrębne warunki autoryzacji, RETIRED, ROOT/LOCAL, generację, authorityEpoch, CAS, Web Locks, receipt, ochronę poprzedniej gałęzi i obowiązkowe kontrole fizyczne.

### DEC-562 — Finansowanie wyłącznie z wcześniejszym intentem
- DEC-562: Wariant B. Zastąpić DEC-553. Wyeliminować nowe rekonstruowane finansowanie bez wcześniejszego trwałego OperationIntent. Uzgodnić DEC-551 i DEC-557 z zakazem, zachowując legalne korekty istniejącego finansowania oraz DEC-554, DEC-556 i DEC-558. Nierozliczone operacje odzyskiwać z lokalnej bazy. Nie tworzyć fikcyjnych danych ani migracji niewdrożonych kształtów.

### DEC-563 — Katastroficzna utrata danych
- DEC-563: Wariant B. Zachować trwałą blokadę finansów po utracie danych do pełnego uzgodnienia rzeczywistych zobowiązań. Brak nowego rozliczania spornych roszczeń, fikcyjnych operacji i automatycznego zerowania sald.

### DEC-564 — Oddzielny eksport diagnostyczny
- DEC-564: Wariant B. Eksport diagnostyczny jest osobnym artefaktem. Nie stanowi kopii operacyjnej i nie jest dopuszczalnym wejściem restore.

## DEC-565 — Zaległy backup a rozpoczęcie następnej gry — zatwierdzone 2026-12-03
- DEC-565: Wariant B. Brak obowiązkowej zweryfikowanej kopii zewnętrznej po rozliczeniu gry nie blokuje rozpoczęcia następnej gry. Obowiązek wykonania kopii pozostaje trwały również po restarcie i jest widoczny poza rozgrywką, bez przypomnień czasowych ani dodatkowej interakcji podczas gry. Zachować wszystkie dotychczasowe kontrole finansowe i fizyczne oraz obowiązkowe bramy aktualnych kopii przed migracją i transferem. Niepowodzenie backupu nie wycofuje zatwierdzonego rozliczenia. Zachować DEC-560. Formalne zamknięcie A04A-NEXT-GAME wymaga aktualizacji kontraktów i dowodów testowych.

## ARCH-SIMPLIFY-05B — zatwierdzenie właściciela 2026-12-03

DEC-566–572 są APPROVED. Źródłem zatwierdzenia jest zlecenie właściciela ARCH-SIMPLIFY-05B. [Konsolidacja i katalog](81b-arch-simplify-05b-validation-simplification.md).

### DEC-566 — Walidacja proporcjonalna do ryzyka
- DEC-566: Przyjąć 30 nadrzędnych scenariuszy odbiorowych: finanse i rozliczenia 8, integralność i recovery 6, backup 4, restore 3, transfer 2, EMERGENCY 2, pojemność 3, PWA i aktualizacje 2. Scenariusze mogą zawierać wiele asercji i wariantów. Liczba 30 nie ogranicza testów jednostkowych, integracyjnych ani koniecznych prób bezpieczeństwa.

### DEC-567 — Bramy gotowości
- DEC-567: G1 oznacza IMPLEMENTATION READY i wymaga rozstrzygnięcia krytycznych reguł biznesowych, spójnych kontraktów, poprawnej matematyki finansowej, określonych mechanizmów atomowości, idempotencji i recovery oraz planu testów. G2 oznacza PRODUCTION READY. Dowody zależne od techniki wykonać podczas implementacji i przed G2. Osobna zgoda właściciela jest wymagana na rozpoczęcie implementacji i na publikację produkcyjną.

### DEC-568 — Pojemność
- DEC-568: Zachować CAP-01–06: kontrolę dostępnej przestrzeni, konserwatywną rezerwę bezpieczeństwa, obsługę błędów zapisu, ochronę bazy i kopii, wznowienie recovery i walidację na rzeczywistym urządzeniu. Zastąpić wymóg pełnego formalnego dowodu 59 etykiet trzema scenariuszami: 480 gier z reprezentatywnymi długimi grami i wieloma rebuy, brak miejsca przy operacji finansowej oraz brak miejsca podczas backupu lub restore ze wspólnym mechanizmem transferu. Zachować limity formatu, kontrolę przed fizycznym zobowiązaniem oraz bezpieczne zakończenie lub recovery już przyjętych operacji. Bez limitu liczby gier lub rebuy.

### DEC-569 — Rzeczywista technologia
- DEC-569: Wykonać próby rzeczywistej aplikacji, IndexedDB, Dexie, Web Locks, Service Worker i magazynu plików. Priorytet ma docelowe urządzenie użytkownika. Pozostałe platformy wymagają prób przed objęciem ich oficjalnym wsparciem. Bez deklarowania wsparcia dla niezweryfikowanych platform.

### DEC-570 — Zachowanie dowodów
- DEC-570: Zachować wszystkie dotychczasowe 735 testów modelowych, ich historię i wyniki. Zakończyć systematyczną rozbudowę formalnych modeli. Można współdzielić dowody dla powiązanych decyzji i wymagań z zachowaniem identyfikowalności indywidualnych decyzji. Nie wymagać pełnego przebiegu po każdej zmianie dokumentacji. Testy sprzeczne z nowymi zatwierdzonymi kontraktami aktualizować jawnie z uzasadnieniem i zachowaniem historii.

### DEC-571 — Zamrożenie zakresu i konsolidacja
- DEC-571: Zamrozić zakres funkcjonalny. Nowe decyzje dopuszczać wyłącznie w przypadku rzeczywistej sprzeczności, krytycznego ryzyka lub blokera implementacji. Pozostałe przygotowanie ograniczyć do ARCH-SIMPLIFY-05B i ARCH-SIMPLIFY-05C. Niezbędny zakres 05D i RBV-01–03 ująć w jednym zadaniu 05C.

### DEC-572 — Backup 3+1+2
- DEC-572: Zachować trzy rotowane lokalne kopie operacyjne, jedną niezależną lokalną kopię ostatniej rozliczonej gry poza rotacją operacyjną i dwie zewnętrzne. Każda zawiera pełny obraz bazy w JSON NONE z SHA-256. Poprawną kopię zastępować dopiero po trwałym zapisie i weryfikacji nowej. Rutynowy eksport zewnętrzny wyłącznie po rozliczeniu, z zachowanym zaleceniem po korekcie finansowej i obowiązkiem aktualnych kopii przed migracją lub transferem. Bez harmonogramów, przypomnień i konfiguracji retencji. Zachować DEC-565 i wszystkie blokady finansowe. Stosować tabelę DEC-560 po zmianie DEC-572 opisaną w dokumencie 30.

## G1-FINAL-CLOSE — zatwierdzenie właściciela 2026-12-03

DEC-573 i DEC-574 są APPROVED. Źródłem zatwierdzenia jest zlecenie właściciela G1-FINAL-CLOSE. [Wynik przeglądu kontraktów](83-g1-final-close.md).

### DEC-573 — Pominięta operacja kasowa
- DEC-573: Wariant B. Zachować legalną korektę istniejącego zapisu z jednoznacznym poprzednikiem i recovery wcześniejszego trwałego intentu. CR04 dopuszczalny tylko wtedy, gdy istniejący wiarygodny dowód jednoznacznie ustala rzeczywiste zdarzenie, właściciela, kwotę i kierunek oraz wyklucza wcześniejsze rozliczenie tego samego faktu. Sama deklaracja, kwota, data, opis lub nowy identyfikator nie wystarczają. Jeżeli istniejące kontrakty nie zapewniają takiego dowodu, wycofać dodatnią ścieżkę CR04 bez intentu. Przy braku dowodu zachować dane i blokadę finansową; nie ponawiać fizycznej wypłaty. Bez dodatkowego rejestru dowodów i nowej funkcjonalności. Doprecyzowuje DEC-551, DEC-556 i DEC-562.

### DEC-574 — Aktywacja po EMERGENCY
- DEC-574: Wariant B. Po zweryfikowaniu kopii EXTERNAL i spełnieniu dotychczasowych warunków awaryjnego przejęcia aktywację dopuścić wyłącznie na podstawie wiarygodnych dowodów braku późniejszych skutków finansowych albo pełnej zgodności aktualnych zobowiązań każdej osoby z odtworzoną księgą. Wymaga aktualnej kontroli gotówki i wszystkich kolorów żetonów oraz trwałego powiązania dowodów z aktywacją, docelową generacją i właściwym stanem bazy. Agregaty, checksum, data kopii i deklaracja operatora nie wystarczają. Jeżeli istniejące kontrakty nie zapewniają rozstrzygalnego dowodu kompletności zobowiązań, zachować RECOVERY_PENDING i blokadę finansową. Bez rekonstrukcji utraconej historii, nowych rejestrów i uznawania spornych roszczeń. Doprecyzowuje DEC-548, DEC-556 i DEC-563.

## DEV-04-FINAL — zatwierdzenie właściciela 2026-12-04

- DEC-575: Wariant B. Przy obecnym kontrakcie dowodowym wyłączyć dodatnią ścieżkę CR08 FOREIGN_CASH_RETURN: brak trwałego jednoznacznego dowodu rzeczywistego właściciela, podstawy i nierozliczenia faktu. Odmowa przed PREPARED i instrukcją fizyczną; zachować MISMATCH, blokadę, historię, księgę i salda. Nie tworzyć fikcyjnego gracza, finansowania, faktu ani receipt sukcesu. Ponowienie, restart i restore nie obchodzą bramy. Zachować rozpoznanie przyczyny, ponowne liczenie i inne niezależnie legalne uzgodnienia; FINAL_RECONCILED tylko po udowodnionej przyczynie i aktualnym pełnym liczeniu z różnicą zero. Nie dodawać dowodu ani struktury. Doprecyzowuje DEC-551/556/562/573.
- DEC-576: Wariant C. Zachować legalne korekty istniejącego finansowania: REPLACE wartości lub źródła, REMOVE udowodnionego błędnego wpisu, ewidencyjna zmiana CASH netto bez nowego fizycznego przepływu. Wymaga rzeczywistego poprzednika, dowodów FUNDING_CORRECTION, ostatniej zakończonej gry bez późniejszych zależności, zgodności właściciela, kwot, źródła, puli i każdego koloru, nieujemnych sald oraz aktualnych kontroli wg 19/62/64. KEEP zachowuje tożsamość; REPLACE nowe fundingId i lineage; REMOVE zachowuje historię. Odwrócenie i poprawne zapisy oraz ponowne rozliczenie atomowo, CAS, audyt, receipt; fizyczny skutek wyłącznie po trwałym intencie. Nie zmieniać uczestników ani nominałów, nie dopuszczać split/merge, nowego finansowania bez poprzednika, fikcyjnych faktów ani podwójnego odwrócenia. Domknąć brakujące mechanizmy reprezentatywnymi dodatnimi i negatywnymi testami rzeczywistego kodu, bez macierzy kombinatorycznej i nowych modeli. Zachowuje DEC-540/542/543/562/573.


## DEV-04-FINAL — DEC-577

DEC-577 — wariant B, APPROVED 2026-12-04. Dodatni REMOVE wyłącznie dla udowodnionego błędnego duplikatu istniejącego finansowania. Wymagany typowany FUNDING_REMOVAL w dyspozycji REMOVE, odrębny od dodatniego FUNDING_CORRECTION; trwały dowód w istniejącym CORRECTION_COMMITTED, atomowo z rewizją, odwróceniem i receipt. Dowód wiąże gameId, playerId, baseRevisionId, previousFundingId, odrębny retainedFundingId, basis, evidenceReferences istniejących trwałych faktów, confirmedAt, confirmedByOperator. Referencje muszą pozytywnie dowodzić jednego rzeczywistego faktu oraz jednoznacznych skutków błędnego wpisu; sama deklaracja, zgodna kwota, brak dowodu drugiej operacji lub zgodność sum nie wystarczają. Retained pozostaje KEEP; brak cykli, sprzecznych dyspozycji, podwójnego odwrócenia, późniejszych zależności, fikcyjnego finansowania i fizycznego ruchu. Historia niezmienna, pełne rozliczenie i kontrole DEC-576. Brak dowodu oznacza odmowę. Dowód musi być odtwarzalny po restarcie i restore. Minimalny wyjątek od zamrożenia schematów: REMOVE, typ dowodu i istniejący audyt; bez nowych tabel, poleceń, akcji, modeli formalnych. Dokładne ścisłe schematy, zakres dopuszczalnych referencji i walidacja semantyczna do wykonania w FINAL-C; jeżeli rzeczywisty legalny przypadek nie jest reprezentowalny, zgłosić bloker, nie fabrykować danych. DEC-575 B i DEC-576 C pozostają, dla REMOVE niniejsza decyzja zastępuje wymaganie dodatniego FUNDING_CORRECTION.


## DEC-578

DEC-578 — wariant B, APPROVED 2026-12-04. Operator odpowiada za poprawność zatwierdzanych danych; aplikacja za obliczenia, integralność, trwałość i odporność na awarie. Zatwierdzone fakty finansowe i wyniki są niezmienne. Wyłączyć RECORD_CORRECTION, PHYSICAL_CORRECTION, REPLACE, REMOVE, zmianę historycznej wartości/źródła i ponowne rozliczenie zakończonej gry. Zachować METADATA_ONLY, edycję szkiców, legalne anulowania, zwroty, wypłaty, wymiany, pełne recovery istniejących intentów, rzeczywiste kompensacje, kontrole i blokady. Recovery nie zmienia zakończonych faktów. CR05/06 bez dodatniej historycznej naprawy; CR03/04 tylko legalne recovery, CR08/09 i EMERGENCY zgodnie z DEC-574/575. Nieznana różnica blokuje, bez fikcji i automatycznego wyrównania. Zachować 19 tabel, 55 poleceń, 85 akcji, Wn/Ma, zero tolerancji, CAS, receipt, Web Locks, ROOT/LOCAL, pojemność, backup 3+1+2. Zastępuje DEC-576/577 oraz wyłącznie sprzeczne zakresy wcześniejszych decyzji. Zachować historię i 735 dowodów, bez nowych modeli formalnych. FINAL-A–D zastąpić SIMPLIFY-01–03; osobny odbiór etapów, bez merge i DEV-05.


## Potwierdzenie właściciela — DEC-555 / DEC-578

Potwierdzenie właściciela 2026-12-04 (DEC-555 / DEC-578 B): brak rzeczywistych danych użytkowych v5 wymagających zachowania; dane testowe można odtworzyć. Brama zgodności danych dla projektowania nowego schematu zostaje rozstrzygnięta na podstawie deklaracji właściciela, nie niezależnej inspekcji urządzeń. Nie wymaga się migracji starych wariantów korekt ani adapterów zgodności. Nie upoważnia to do automatycznego kasowania baz, resetowania danych, ignorowania nieznanych formatów ani zmiany kodu lub schematu w etapie 01. Zachować historyczne artefakty i odmowę nieobsługiwanych danych. Odtwarzanie fixtures wyłącznie w izolowanym TEST.


## DEC-579 B2 — wspólny zakres obowiązujący

DEC-579 — wariant B2, APPROVED 2026-12-04. Bezbłędny operator wykonuje instrukcje gotówki, żetonów, właścicieli i źródeł. Jawne potwierdzenie FULL konkretnego trwałego planu, intentu i zakresu (także legalnego kroku recovery) wystarcza bez ponownego wpisywania kwot i kolorów. Silnik wyprowadza szczegółową trwałą obserwację z planu; jest to deklaracja wykonania, nie niezależny pomiar. Zachować szczegółowe obserwacje recovery, FULL/PARTIAL/NONE/UNKNOWN, legalne UNPLANNED, wszystkie statusy i rozliczenia terminalne, kompensacje, zwroty, FundingClosure, rzeczywiste liczenia i zero tolerancji. Zachować PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, idempotencję, Web Locks, fencing, ROOT/LOCAL, pojemność i atomowość. Zakaz automatycznego potwierdzenia, ponowienia fizycznego po restarcie i utożsamiania null z zerem. DEC-578 pozostaje; nie przywracać korekt historycznych. Zmienić wejścia i UI, zachować trwały model obserwacji i dowodów. 19 tabel, 55 poleceń, 85 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4; bez nowych modeli formalnych. Doprecyzowuje DEC-532, DEC-533, DEC-535, DEC-539, DEC-542, DEC-556, DEC-558 wyłącznie w zakresie FULL. Wspólny SIMPLIFY-01–03, osobny odbiór etapów, bez merge i DEV-05.
Szczegóły: docs/87-dec-579-plan-confirmation.md. W razie konfliktu w zakresie potwierdzenia FULL obowiązuje DEC-579; pozostałe bramy zachowane.


## DEC-580 B1 — obowiązujące rozszerzenie DEC-578/579

DEC-580 — wariant B1, APPROVED 2026-12-04. Dobrowolny zwrot żetonów uczestnika IN_PROGRESS do własnej rezerwy, zgoda i identyfikacja przez operatora, dodatnia wartość wyprowadzona z rzeczywistych ilości i zamrożonych nominałów. Wn GAME_POOL, Ma PLAYER_RESERVE, CASH bez zmian; IN_GAME → AVAILABLE, dokładność każdego koloru, nieujemne salda, Wn=Ma. Bez śledzenia posiadania per gracz, bez przypisania do fundingId, bez limitu liczby zwrotów, dozwolone ponowne dokupienie z rezerwy. Wynik = końcowe żetony + zwroty − wpisowe − dokupienia; suma wyników zero. Zatwierdzony fakt niezmienny DEC-578. Po pierwszym dodatnim terminalnym zwrocie (także częściowym) odmowa GAME_CANCELLATION; standardowe wcześniejsze rozliczenie dozwolone. Nierozliczony intent blokuje; udowodnione zero netto nie blokuje późniejszego anulowania. DEC-579 B2 FULL, pełne recovery PARTIAL/NONE/UNKNOWN, legalne kompensacje, PREPARED przed instrukcją, PHYSICAL_CONFIRMED, FINAL, CAS, receipt, Web Locks, fencing, ROOT/LOCAL, pojemność, atomowość. Jedno nowe polecenie CHIP_REDEMPTION, wariant OperationPayload, ruch CHIP_REDEMPTION_RETURN, akcja CHIP_REDEMPTION_COMMITTED; 19 tabel, bez nowych kont. Trwały fakt wiąże gracza, sesję, intent, ilości, wartość, transakcje i ruchy; projekcje bez podwójnego księgowania. Backup operacyjny AUTO po dodatnim terminalnym zwrocie, chroniona kopia bez zmian, 3+1+2. Zachować 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, współdzielone R01–R06, bez nowych modeli formalnych. Ograniczony wyjątek od zamrożenia zakresu; wspólny SIMPLIFY-01-CLOSE przed implementacją, odbiór właściciela, bez merge i DEV-05.
Szczegóły: docs/88-dec-580-chip-redemption.md. W zakresie nowej operacji i blokady anulowania DEC-580 ma pierwszeństwo; pozostałe normy zachowane. Liczniki 55/85 dotyczą bieżącego schematu, docelowo 56/86 po 02; historyczne dowody bez zmian.


## DEC-581 — obowiązujące doprecyzowanie

DEC-581 — APPROVED 2026-12-04. Bez progu 70%. Częściowy zwrot CHIP_REDEMPTION pozostawia uczestnika aktywnego. Pełny zwrot wszystkich własnych żetonów oznacza trwałe zakończenie uczestnictwa, bez ponownego dołączenia ani dokupienia w tej sesji. Przy co najmniej trzech aktywnych uczestnikach indywidualne rozliczenie, przy dwóch aktywnych żądanie pełnego zwrotu kieruje do standardowego GAME_SETTLEMENT przed jakimkolwiek fizycznym zwrotem. Zwrot ostatnich żetonów puli również kieruje do GAME_SETTLEMENT niezależnie od liczby aktywnych. Naturalna utrata żetonów nie kończy uczestnictwa. Zachować historię i wyniki wszystkich uczestników; status zakończenia atomowo z pełnym rozliczeniem, częściowy terminalny skutek przerwanego pełnego zwrotu pozostawia gracza aktywnego. Zachować DEC-578–580, pełne recovery, 19 tabel, docelowo 56 poleceń i 86 akcji, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Poprzednie propozycje DEC-581 (próg 70% i osobna ścieżka zerowej puli) nie zostały zatwierdzone i nie obowiązują.
Szczegóły: docs/89-dec-581-participant-exit.md. W zakresie wyjścia i routingu DEC-581 ma pierwszeństwo; wcześniejsze propozycje zerowego settlement nie są aktywną normą. Wspólny CLOSE podzielony na R1–R4, kolejny etap wyłącznie po odbiorze właściciela. Obecnie tylko R1. 


## DEC-582 B — obowiązujące doprecyzowanie

DEC-582 — wariant B, APPROVED 2026-12-05. Dobrowolne zakończenie uczestnictwa bez żetonów po jawnej deklaracji operatora decyzji gracza i zerowego posiadania. Naturalna utrata żetonów nie kończy udziału. Przy minimum trzech aktywnych atomowy EXITED bez księgowania, ruchów i fizycznego intentu; przy dwóch routing do standardowego COUNTING_START/GAME_SETTLEMENT przed zmianą statusu. Trwały dowód, audyt, receipt, CAS, idempotencja, autoryzacja, Web Locks, fencing, ROOT/LOCAL. Zakaz ponownego dołączenia i dokupienia, zachowanie historii i wyniku. AUTO backup operacyjny po trwałym wyjściu, bez zmiany chronionej kopii; odmowa GAME_CANCELLATION po takim wyjściu. Wykorzystać planowane CHIP_REDEMPTION bez dodatkowych tabel, poleceń i akcji względem 19/56/86; bez fikcyjnego dodatniego zwrotu. Zachować DEC-578–581, pełne recovery, 735 historycznych dowodów, 30 scenariuszy, 17 regresji v4, bez nowych modeli formalnych. Kryteria R01–R06.
Szczegóły: docs/90-dec-582-exit-without-chips.md. DEC-582 ma pierwszeństwo dla wyjścia bez żetonów i blokady anulowania; dodatni zwrot nadal dotyczy fizycznej gałęzi. Raport R1 pozostaje historyczny. Obecnie tylko tasks/DEV-04-SIMPLIFY-01-CLOSE-R1-FINAL.md; dalsze etapy po odbiorze właściciela.


## DEC-583 B — granica obowiązków backupu

DEC-583 — APPROVED 2026-12-05. Wariant B. DEV-04 obejmuje R06A, czyli trwałe i idempotentne zlecenie AUTO po stabilnym commicie, z zachowaniem obowiązku po restarcie i awarii. DEV-05 obejmuje R06B, czyli zapis pliku, readback, potwierdzenie, awarie, rotację 3+1+2, ochronę kopii końcowej i rewalidację restore. [Szczegóły](91-dec-583-redemption-backup-responsibility.md)


## DEC-584 B — optymalizacja metodologii testowania

**APPROVED, 2026-12-05, wariant B.** Zakres obejmuje DEV-05–07 i G2.

- Testować wspólny mechanizm techniczny w jego zestawie referencyjnym. Stosować klasy równoważności, parametryzację, współdzielone asercje i niezależne oracle. Dla kolejnych operacji sprawdzać różnice biznesowe i wykonawcze oraz powiązanie ze wspólnym mechanizmem.
- Współdzielić mechanizmy wstrzykiwania awarii, restartu, retry, CAS, Web Locks, fencing, ROOT/LOCAL i preflight pojemności. Powtarzać próby, gdy zmienia się istotny kontrakt, granica atomowości, sposób odzyskiwania albo środowisko wykonania.
- Konsolidować przy okazji autoryzowanych prac i wyłącznie po zapisaniu mapowania wcześniejszych asercji na dowody zastępcze. Zachować niezależność oracle i zakres odmów, awarii i przypadków granicznych. Zachować 735 historycznych dowodów, 30 scenariuszy i 17 regresji v4. Nowych modeli formalnych nie tworzyć. Pełna regresja formalna wyłącznie według obowiązującej polityki CI.
- Zachować pełne recovery techniczne, integralność finansową, ochronę danych i dotychczasowe kryteria odbioru. Próg G2 to minimum 95% linii krytycznych domen i dowód dla wszystkich krytycznych gałęzi. Zamknięcie GAP nadal wymaga dowodu. [Grupy B01–B10](../tasks/DEV-05.md#grupy-dowodów-b01b10)

Doprecyzowanie obowiązującej metodologii zawiera [DEC-589](#dec-589--redukcja-testów-i-zużycia-tokenów).


## DEC-585 — Bezpieczny cleanup OPFS

**APPROVED, 2026-12-05.** Zachować OPFS oraz cykl SNAPSHOT, WRITE, VERIFY, CLEANUP. Cleanup jest powtarzalny i działa po readback nowej i sprawdzeniu zachowywanych kopii. Po awarii odczytać bieżące pliki. Brak pliku nie dowodzi udanej rotacji; nie wymagać atomowego RotationProof ani transakcyjnego magazynu artefaktów IndexedDB. Zachować historię i odróżniać historyczne VERIFIED od obecnej dostępności. [Aktywny kontrakt](30-home-backup-and-restore.md)


## DEC-586 — Retencja 2+1+1

**APPROVED, 2026-12-05.** Retencja 2+1+1: dwie kopie lokalne operacyjne, jedna chroniona ostatniej rozliczonej gry, jedna zewnętrzna. Dopuszczać tymczasowe przekroczenie przy wymianie. Nigdy nie usuwać jedynej użytecznej kopii. Zastępuje liczebności DEC-572, zachowuje rozdzielenie klas i istniejące bramy DEC-560/565. [Aktywny kontrakt](30-home-backup-and-restore.md)


## DEC-587 — Wspólne pokrycie AUTO

**APPROVED, 2026-12-05.** Jedna nowsza zweryfikowana kopia operacyjna może spełnić kilka oczekujących obowiązków AUTO wyłącznie wtedy, gdy rzeczywisty payload zawiera każde wymagane zdarzenie źródłowe i receipt, a powiązania gałęzi i rewizji są zgodne. Brak pliku lub brak dowodu pozostawia obowiązek. Współdzielenie nie zastępuje niezależnego pliku końcowego ani nie ponawia finansów. [Aktywny kontrakt](30-home-backup-and-restore.md)


## DEC-588 — proces implementacji i odbioru

**APPROVED, 2026-12-05.** Priorytet to funkcjonalna aplikacja i całościowy odbiór G2. Zamrozić architekturę, zachować DEC-584, pełne recovery, integralność finansową, ochronę danych i wszystkie wymagania G2. P0 naprawiać natychmiast, P1 przed zależną funkcjonalnością, P2 kierować do backlogu integracyjnego, P3 do utrzymaniowego. Dodatkowy CLOSE wymaga potwierdzonego P0/P1. Właściciel odbiera DEV-05B-CLOSE w zakresie wykonanych dowodów, przenosi B-CLOSE-01/02 do DEV-05E i wymaga ukierunkowanej próby B-CLOSE-03. Autoryzowany jest wspólny DEV-05C/D w PR #6, z C przed D; zatrzymanie między C i D tylko przy rzeczywistym P0/P1 lub decyzji biznesowej.

Doprecyzowanie obowiązującej metodologii zawiera [DEC-589](#dec-589--redukcja-testów-i-zużycia-tokenów).

## DEC-589 — redukcja testów i zużycia tokenów

**APPROVED, 2026-12-05.** Uzupełnia DEC-584 i DEC-588. Konsoliduj równoważne testy podczas bieżącej implementacji. Współdziel asercje i stosuj parametryzację. Usuń przypadek dopiero po wykazaniu duplikacji i udokumentowaniu, który dowód zachowuje jego wymagania, krytyczne gałęzie i istotne asercje. Zachowaj niezależne oracle. Redukcja o 30–35% to cel orientacyjny bez limitu i bez odrębnego etapu.

Podczas implementacji uruchamiaj testy zmienianych i zależnych modułów. Pełną regresję wykonuj na zakończenie głównego pakietu oraz zgodnie z wymaganym CI. Wykorzystuj poprawne wyniki ponownie, jeśli żadna zmiana na nie nie wpływa. Szczegółowe logi analizuj przy błędach. Zachowaj historyczne dowody formalne i uruchamiaj ponownie wyłącznie wymagane kontrole. Raport ogranicz do 200 słów. Opis rzeczywistego blokera może przekroczyć ten limit.

Zachowaj pełne recovery, integralność finansową, ochronę danych i wszystkie wymagania G2, w tym minimum 95% linii krytycznych domen i wszystkie krytyczne gałęzie. Kontynuuj autoryzowany pakiet bez zatrzymywania prac z powodu optymalizacji.


## DEC-590 — RESTORE na obecnym i nowym urządzeniu

**APPROVED, 2026-12-05.** Wycofać dedykowany TRANSFER i mechanizm wycofywania źródła. Standardowy RESTORE działa na obecnej i nowej instalacji. Jeden zaufany operator odpowiada za używanie tylko jednej aktywnej instalacji. Zachować recovery, walidację, kontrole fizyczne, integralność finansową, backup 2+1+1 i blokadę nieuzgodnionych zobowiązań również po utracie urządzenia. Zachować wspólne asercje i historyczne dowody. DEV-05E kończy się jednym raportem i CI według DEC-584, DEC-588 i DEC-589.


## DEC-591 — Uproszczenie solvera

**APPROVED, 2026-12-06.** Wycofać CheckpointV1, RESUME oraz dokładne księgowanie workUnitVersion=1 i pamięci. Przerwaną próbę uruchomić od początku. Zachować Web Worker, skuteczne limity czasu i zasobów, bezpieczne przerwanie, P0–P7, niezależny oracle F3, walidację, CAS i akceptację operatora. [Kontrakt](52-p1-solver-work-proof-validation.md).


## DEC-592 — Poziomy weryfikacji

**APPROVED, 2026-12-06.** Poziom A obejmuje finanse, żetony, trwałe dane, backup, restore i recovery z pełnym rygorem. Poziom B obejmuje solver, statystyki i raporty z kontrolą poprawności, wartości granicznych i reprezentatywnych scenariuszy. Poziom C obejmuje główne scenariusze UI, prezentacji i wykresów. Współdzielić dowody zgodnie z DEC-584, DEC-588 i DEC-589. [Kontrakt](84-implementation-start.md).


## DEC-593 — Zakres dowodów formalnych

**APPROVED, 2026-12-06.** Obowiązkowe dowody formalne ograniczyć do mechanizmów wpływających na integralność danych, bezpieczeństwo finansowe i recovery. Zachować dowody historyczne oraz wszystkie krytyczne wymagania G2. Wycofać nadmiarowe aktywne obowiązki kontraktów, kodu i katalogu. [Kontrakt](84-implementation-start.md).


## DEC-594 C1 — Konfiguracja przed bilansem otwarcia

**APPROVED, 2026-12-06, wariant C1.** Zapisywać graczy i definicje żetonów przed bilansem w osobnych widokach. Bilans atomowo aktywuje finanse na podstawie zapisanej konfiguracji i fizycznego liczenia. Dopuścić kopię i odtworzenie konfiguracji przed bilansem z zachowaniem pełnego RESTORE. [Kontrakt](92-dec-594-pre-opening-configuration.md).


## DEC-595 — Otwarcie finansowe w pieniądzu

**APPROVED, 2026-12-06.** Otwarcie wyłącznie w pieniądzu, od zera albo z jedną grą historyczną. Rezerwy uczestników odpowiadają bilansom końcowym; pozostałe są zerowe. Potwierdzona gotówka musi równać się sumie rezerw. Historia, statystyki i ranking stosują wynik równy końcowemu bilansowi minus łączne wpisowe. Jeden atomowy zapis, bez fikcyjnej historii księgowej i bez zależności od ilości żetonów. [Kontrakt](93-dec-595-monetary-opening.md).
