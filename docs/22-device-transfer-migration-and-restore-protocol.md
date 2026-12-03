# 22 – Protokół transferu, migracji i odtwarzania

**ARCH-SIMPLIFY-03:** w zakresie kopii, importu, diagnostyki i nowego finansowania pierwszeństwo mają [30](30-home-backup-and-restore.md) i [77](77-arch-simplify-03.md). Wcześniejsze warianty i dowody zachowano historycznie pod d24057c.
DEC-161–186 zatwierdzone 2026-12-01. Dokumentacja, nie implementacja.
## 1. Zakres
Offline First, lokalna PROD, jeden uprawniony zapisujący, 19 tabel, izolacja TEST/PROD, bez scalania ksiąg, bez automatycznego resetu. Brak globalnej blokady niezależnych urządzeń offline.
## 2. Tożsamość
databaseId trwały; installationId lokalny UUID; dataGenerationId nowy po zastąpieniu danych; authorityEpoch rośnie przy transferze, awaryjnie najwyższy znany +1 (nie gwarantuje globalnej unikalności). Restart i migracja w miejscu zachowują generację. Restore na tym samym urządzeniu zachowuje lokalną tożsamość i uprawnienia, nie przywraca uprawnień z pliku. Rewizje biznesowa, techniczna, szkicu, zamiaru odrębne. Przykład: DB-A, IPAD-A, GEN-01, epoch4, R285 → DB-A, IPHONE-B, GEN-02, epoch5, R285 plus zdarzenia aktywacji.
## 3. Statusy
UNASSIGNED, ACTIVE, TRANSFER_PENDING, ACTIVATION_PENDING, RECOVERY_PENDING, RETIRED. Tylko ACTIVE dopuszcza zwykłe finanse przy spełnieniu pozostałych blokad. Pozostałe: odczyt/eksport i wyłącznie właściwe operacje protokołu; RECOVERY_PENDING dopuszcza kontrolowane odzyskiwanie. RETIRED nie zapisuje finansów, może potwierdzić transfer. Status niezależny od stanu gry. Nie odblokowywać na podstawie timeout.
## 4. Blokady
Web Locks, fallback transakcyjna dzierżawa z rosnącym fencing token; BroadcastChannel tylko powiadomienia; versionchange zamyka połączenia. CAS wewnątrz transakcji: databaseId, installationId, dataGenerationId, authorityEpoch, authorityStatus, writerFencingToken, odpowiednia rewizja biznesowa/techniczna/szkicu/zamiaru. Przejęcie blokady nie oznacza rozstrzygnięcia zamiaru fizycznego. Stara karta GEN-01/R285 nie zapisze GEN-02/R285.
## 5. Transfer planowany
READY/COMPLETED, brak gry, korekty, zamiarów i różnic gotówki/kolorów, pełna walidacja, oba urządzenia i hasło.
1. Cel generuje .pokerrequest: installationId, nonce, klucz publiczny.
2. Źródło trwale TRANSFER_PENDING przed snapshotem.
3. Eksport .pokerbackup i ponowna weryfikacja VERIFIED.
4. Cel waliduje i przygotowuje dane tymczasowo, ACTIVATION_PENDING.
5. Cel podpisuje .pokerreceipt gotowości dla konkretnego snapshotu.
6. Źródło trwale RETIRED.
7. Dopiero po commit RETIRED udostępnia .pokeractivation.
8. Cel weryfikuje pakiet, uzgadnia fizycznie, atomowo aktywuje nową generację i epoch+1.
9. Cel podpisuje potwierdzenie aktywacji; źródło zapisuje zakończenie, pozostaje RETIRED.
ECDSA P-256, lokalny nieeksportowalny klucz prywatny poza backupem. Podpisy wiążą typ/wersję pakietu, transferId, transferNonce, databaseId, identyfikatory i klucze obu instalacji, hash snapshotu, rewizję/generację, oba epoch. Operator porównuje odciski kluczy na obu urządzeniach; brak centralnego zaufania. Pakiet nie aktywuje innego celu; retry tego samego transferu idempotentny.
## 6. Awarie transferu
Przed blokadą normalna praca; po blokadzie ponowny eksport; przerwany import ponowić bez aktywacji; po gotowości wznowić receipt; po RETIRED ponownie udostępnić pakiet; po ACTIVE ponowić receipt zakończenia. Anulowanie tylko przed RETIRED i wydaniem ważnego pakietu aktywacji, audyt i unieważnienie transferId; następna próba nowy ID/nonce. Po RETIRED tylko dokończenie lub awaryjne odzyskanie. Brak automatycznego odblokowania.
## 7. Awaryjne przejęcie
Ostatnia poprawna kopia, jawne potwierdzenie niedostępności źródła, nowa instalacja/generacja, RECOVERY_PENDING, kontrola gotówki i wszystkich kolorów, wyjaśnienie zdarzeń po kopii, aktywacja dopiero po uzgodnieniu. Przykład: CASH/rezerwy 850 zł, fizycznie 830 zł; potwierdzona brakująca wypłata 20 zł konkretnego gracza może zostać odtworzona Wn RESERVE / Ma CASH bez ponownej wypłaty, jeśli zależności pozwalają. Nieznana przyczyna blokuje. Odnalezione stare urządzenie nie powinno być używane do finansów; brak zdalnej blokady, zakaz automatycznego scalania.
## 8. Format
PokerLicznik_PROD_YYYYMMDD_HHMMSS_R0285.pokerbackup. JSON v1. Jawny nagłówek: format=POKER_LICZNIK_BACKUP, backupFormatVersion=1, cipher=AES-256-GCM, kdf=PBKDF2-SHA256, iterations, salt base64, iv base64, tagLength=128, compression=NONE/GZIP, payload base64 (szyfrogram+tag). Nagłówek bez payload uwierzytelniony jako AAD. Wewnętrzny manifest: backupId, backupType, environment, databaseId, sourceInstallationId, dataGenerationId, authorityEpoch, businessRevision, technicalRevision, schemaVersion, appVersion, createdAt, gameState, pendingIntentId, tableCounts, tableHashes, snapshotHash, recoveryStateHash, auditHeadHash, transferContext. Wszystkie 19 tabel; wykluczyć klucze prywatne, hasła, blokady, cache, wcześniejsze pliki i magazyn snapshotów.
## 9. Kryptografia
Web Crypto AES-256-GCM, PBKDF2-HMAC-SHA256 600000–2000000 iteracji, domyślnie 600000; losowy salt 16 B, IV 12 B (nie powtarzać dla klucza), tag 128 bitów, crypto.getRandomValues, SHA-256. Hasło nowych kopii 12–256 znaków, bez trim/zmiany wielkości liter, nie zapisywać, nie resetować. RFC 8785 JCS UTF-8, rekordy sortowane po PK, tablice biznesowe zachowują kolejność, bezpieczne całkowite liczby, UTC, null/brak pola wg schematu, odrzucić duplikaty kluczy, NaN, Infinity, undefined. Hash tabel, snapshotu i audytu oraz pełna walidacja DBI; poprawny GCM nie dowodzi poprawności biznesowej.
## 10. Limity
Plik 256 MiB; po dekompresji 512 MiB; głębokość 32; 19 tabel bieżącego schematu; 5 mln rekordów łącznie; rekord 2 MiB; hasło 256 znaków; KDF max 2 mln. Starsze schematy według wersji. Opcjonalny GZIP przed szyfrowaniem; dekompresja po uwierzytelnieniu z limitem. Nie usuwać historii dla limitu. RAM i pojemność do testów; ewentualny format blokowy wymaga osobnej decyzji.
## 11. Eksport
Spójny snapshot w transakcji odczytu 19 tabel, walidacja, kanonizacja, hashe, kompresja, szyfrowanie poza transakcją, eksport, ponowny odczyt zapisanego pliku i pełna walidacja. GENERATED/EXPORTED/VERIFIED/FAILED. EXPORTED nie dowodzi trwałości. Aktualność: businessRevision i recoveryStateHash obejmujący księgę, grę, szkice, zamiary, kasetkę, blokady. Wykluczyć wyłącznie nieistotne techniczne dane (np. motyw i bookkeeping backupu); zmiana uprawnień, szkicu, zamiaru, konfiguracji unieważnia aktualność. Dokładna projekcja hash do dopracowania.
## 12. Retencja
5 lokalnych snapshotów, 5 zewnętrznych kopii zarządzanych przez operatora, bez dodatkowej retencji. Lokalny AES-256-GCM z osobnym nieeksportowalnym kluczem, bez każdorazowego hasła. Usunąć najstarszy dopiero po zweryfikowaniu nowego. Utrata klucza może uniemożliwić odtworzenie; nie zastępuje zewnętrznej kopii z hasłem.
## 13. Restore
Wybór, hasło, walidacja, migracja w tymczasowej IndexedDB, porównanie rewizji/pochodzenia/liczby graczy/gier/transakcji/sald/stanu, VERIFIED bieżąca poprawna kopia, akceptacja, atomowa wymiana 19 tabel w jednej transakcji, nowa generacja, ponowna walidacja, kontrola fizyczna. Nie usuwać bazy przed importem. Uszkodzoną zabezpieczyć diagnostycznie. Rewizje snapshotu zachować, dopisać zdarzenie i blokadę z kolejnymi rewizjami. Przykład GEN-A R285 → snapshot R270 → GEN-B R271. RESTORE_COMPLETED wiąże poprzednią generację, rewizję, hash końca audytu i ID zabezpieczającej kopii; nie scalać gałęzi. RETIRED nie odzyskuje uprawnień z backupu.
## 14. Aktywna gra
READY/COMPLETED z kontrolą fizyczną; PREPARATION/IN_PROGRESS/COUNTING/CORRECTION zachowane z RECOVERY_REQUIRED. PREPARED: ustalić skutki; PHYSICAL_CONFIRMED: zweryfikować i ewentualnie commit; RECOVERY_REQUIRED: kontynuować; COMMITTED/CANCELLED/RESOLVED_PARTIAL: nie powtarzać. Zachować ID, klucz idempotencji i plan; INTENT_RECOVERY_AUTHORIZED wiąże nową generację bez zmiany planu. Brakujące dokupienie 20 zł po kopii wymaga potwierdzenia gracza, kwoty i nominałów, nie fikcyjnego wpisu. DEC-111 pełna zgodność kolorów.
## 15. Migracja
Niezależne appVersion, schemaVersion, backupFormatVersion, snapshotSchemaVersion, wersja hashy. Rejestr migrationKey, from/toSchemaVersion, minimumAppVersion, requiresBackup, financialImpact, validationProfile, migrationHash. Sekwencja 1→2→3→4, bez pomijania niezatwierdzonych ścieżek. W miejscu tylko READY/COMPLETED, brak zamiarów/korekty, uzgodniona gotówka/żetony, VERIFIED aktualna kopia, wyłączność, poprawne źródło, miejsce i komplet zasobów. Odczyt wersji bez upgrade, sprawdzenie warunków, backup, trwała blokada/zamiar migracji, zamknięcie połączeń, transakcja versionchange Dexie, transformacje i indeksy, walidacja, commit schematu i historii, ponowna walidacja i odblokowanie zgodnego kodu. Nie oczekiwać na UI/sieć/zewnętrzną kryptografię w transakcji; przygotować poza nią i CAS. Zachować ID, salda każdego gracza, CASH, pulę, transakcje, wyniki, zestawy, ruchy i referencje; MG01–12 i DBI. Starsze kopie migrować tymczasowo. Brak downgrade.
## 16. PWA
Manifest zasobów, build ID, wersja, zakres schematów, hashe plików. Pobieranie podczas gry, aktywacja odroczona; niekompletne zasoby zachowują działającą wersję. Przed commit upgrade rollback transakcji; po commit tylko zgodny kod/tryb naprawczy. Rollback kodu niezależny od danych, nigdy automatyczne cofanie księgi.
## 17. Model i audyt
metadata: writerFencingToken, installationKeyFingerprint, pendingMigrationId, lastRestoreId, rozszerzony authorityStatus.
backupHistory: recoveryStateHash, snapshotHash, tableHashes, sourceGenerationId, encryptionParameters, verificationResult.
deviceTransfers: requestHash, targetKeyFingerprint, sourceKeyFingerprint, readyReceiptHash, activationPackageHash, activationReceiptHash, protocolVersion.
migrationHistory: migrationHash, sourceSnapshotHash, targetSnapshotHash, validationProfile, failureStage.
auditEvents: previousGenerationId, sourceBackupId, sourceAuditHeadHash w odpowiednich payloadach.
operationIntents: autoryzacja wznowienia w nowej generacji.
Magazyn techniczny: snapshoty, klucze, staging, dane wznowienia; nie alternatywna księga. 19 tabel.
Zdarzenia: BACKUP_GENERATED, BACKUP_VERIFIED, RESTORE_STARTED, RESTORE_COMPLETED, RESTORE_FAILED, TRANSFER_REQUESTED, TRANSFER_LOCKED, TRANSFER_TARGET_READY, DEVICE_RETIRED, DEVICE_ACTIVATED, TRANSFER_COMPLETED, TRANSFER_CANCELLED, EMERGENCY_TAKEOVER, MIGRATION_STARTED, MIGRATION_COMPLETED, MIGRATION_FAILED, INTENT_RECOVERY_AUTHORIZED. Zakończenie atomowo ze skutkami.
## 18. Cele
DEC-098: zamknięcie RPO 0/RTO 10s; restart 0/30s; przerwana operacja 0/uzgodnienie; uszkodzenie ostatnia poprawna kopia/5min; utrata ostatnia zewnętrzna/15min; nieudana migracja 0 przy aktualnej kopii/5min. Dla typowej bazy do 10 MiB: KDF 3s, eksport 10s, walidacja 15s, restore 30s, pojedyncza migracja 30s; bez długotrwałego blokowania UI. Bez czasu ręcznej kontroli i wyboru pliku. Cele, nie gwarancje.
## 19. Testy TR
- TR01: Restart zachowuje identyfikatory instalacji.
- TR02: Restore tworzy nową generację.
- TR03: Migracja w miejscu zachowuje generację.
- TR04: Stara karta z identyczną rewizją odrzucona.
- TR05: Nieaktualny fencing token odrzucony.
- TR06: Dwie instancje próbują zapisywać.
- TR07: Brak BroadcastChannel nie narusza integralności.
- TR08: Brak Web Locks – bezpieczny fallback.
- TR09: RETIRED bez zapisu.
- TR10: Stara kopia nie aktywuje RETIRED.
- TR11: Transfer iPad → iPhone.
- TR12: Transfer iPad → Android.
- TR13: Transfer Android → iPad.
- TR14: Transfer podczas gry odrzucony.
- TR15: Transfer przy oczekującym zamiarze odrzucony.
- TR16: Transfer przy różnicy kasowej odrzucony.
- TR17: Transfer przy różnicy kolorów odrzucony.
- TR18: Nieprawidłowy podpis żądania.
- TR19: Niezgodny odcisk klucza.
- TR20: Kopia przypisana do innego celu.
- TR21: Powtórzenie zakończonego transferu.
- TR22: Awaria przed blokadą źródła.
- TR23: Awaria po blokadzie źródła.
- TR24: Awaria podczas eksportu.
- TR25: Awaria podczas importu celu.
- TR26: Awaria po wycofaniu źródła.
- TR27: Awaria po aktywacji celu.
- TR28: Anulowanie przed wycofaniem.
- TR29: Anulowanie po wycofaniu odrzucone.
- TR30: Ponowne udostępnienie pakietu aktywacyjnego.
- TR31: Backup 19 tabel.
- TR32: Poprawne hasło.
- TR33: Błędne hasło.
- TR34: Zmiana nagłówka AAD.
- TR35: Zmiana szyfrogramu.
- TR36: Zmiana znacznika GCM.
- TR37: Nieprawidłowy salt lub IV.
- TR38: Niedozwolona liczba iteracji.
- TR39: Identyczne dane dają identyczny hash.
- TR40: Kolejność rekordów nie zmienia hashy tabel.
- TR41: Zmiana wartości zmienia hash.
- TR42: Duplikaty kluczy JSON odrzucone.
- TR43: Przekroczenie limitu pliku.
- TR44: Przekroczenie limitu dekompresji.
- TR45: Zmiana szkicu unieważnia aktualność kopii.
- TR46: VERIFIED nie unieważnia kopii.
- TR47: Retencja pięciu lokalnych snapshotów.
- TR48: Brak klucza lokalnego snapshotu – bezpieczny błąd.
- TR49: Restore na pustej instalacji.
- TR50: Starsza kopia z ostrzeżeniem.
- TR51: Restore aktywnej gry.
- TR52: Restore szkicu korekty.
- TR53: Restore PREPARED.
- TR54: Restore PHYSICAL_CONFIRMED.
- TR55: Restore COMMITTED bez ponownego księgowania.
- TR56: Awaria atomowego zastępowania.
- TR57: Brak miejsca podczas importu.
- TR58: Uszkodzona baza bez resetu.
- TR59: Awaryjne przejęcie utraconego urządzenia.
- TR60: Różnica gotówki blokuje finanse.
- TR61: Migracja pojedynczego schematu.
- TR62: Migracja kilku schematów.
- TR63: Migracja starszego backupu tymczasowo.
- TR64: Nowszy nieobsługiwany schemat odrzucony.
- TR65: Migracja bez aktualnego backupu zablokowana.
- TR66: Inna karta blokuje versionchange.
- TR67: Awaria przed commit migracji.
- TR68: Awaria po commit migracji.
- TR69: Niezgodność salda pojedynczego gracza.
- TR70: Niekompletne zasoby PWA.
- TR71: Stary kod nie otwiera nowego schematu do zapisu.
- TR72: RPO/RTO na iPadOS, iOS i Android.
Wszystkie TR, DR i DI obowiązkowe. Minimum 95% pokrycia linii modułów. Vitest, fake-indexeddb, rzeczywista IndexedDB/Dexie, Playwright Chromium/WebKit, wektory Web Crypto, fast-check, fault injection, fizyczne iPadOS/iOS/Android. Testy niewykonane.
## 20. Decyzje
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
## 21. Otwarte kontrakty
Dokładne schematy podpisywanych pakietów, format podpisu i odcisku, wektory kryptograficzne, zakres recoveryStateHash i wyłączenia samoreferencji, trwałość RETIRED niezależnie od restore, atomowość granicy magazynów technicznych, bezpieczny fallback dzierżawy, typy zagnieżdżone, referencje do zewnętrznych kopii i autoryzacja wznowienia wymagają doprecyzowania przed kodem. Nie obiecywać globalnej wyłączności offline ani trwałości pamięci PWA. Limity RAM/pojemności i RPO/RTO niezweryfikowane.

## DEC-245–280
Typowany manifest, cztery pakiety, P1363 64B Base64, JWK P-256; dokładne warianty i wykluczenia recoveryStateHash do finalizacji. Szczegóły: [25](25-nested-data-contracts-and-validation.md).

FINAL-03-CLOSE: [62](62-final-03-atomic-write-and-recovery-contracts.md) oraz [63](63-final-03-technical-process-contracts.md) — aktualna macierz i procesy techniczne, jawne blokery semantyki dowodów i nieudanych procesów. GAP-001/002/011 OPEN, G1 BLOCKED; bez implementacji.
