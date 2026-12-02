# Migracja
Brak importera v4.7.13. Jednorazowa ręczna inicjalizacja pustej PROD: nazwy graczy, obowiązkowa data historycznej rozgrywki (nie przyszła), bilans otwarcia i końcowy per gracz, wynik = końcowy minus otwarcie. Zachowaj oryginalną datę i oddzielny czas migracji. Historyczna gra w historii i statystykach z oznaczeniem weryfikacji; niezweryfikowane wyniki poza rankingiem. Historyczna gra nie tworzy żadnych wpisów księgi operacyjnej. Rzeczywiste początkowe salda kasy wprowadzane oddzielnie, nie kopiowane z zamknięcia. Nie fabrykuj historycznych wpłat, dokupień, nominałów ani wypłat. Jeśli sumy bilansów różne, wymagaj wyjaśnienia; niezweryfikowane wyniki wyklucz z rankingu (DEC-057). Walidacja, podgląd, potwierdzenie, atomowy zapis, blokada powtórnej inicjalizacji, oznaczenie pochodzenia, pierwszy backup. Brak prawdziwych danych w repozytorium.
Suma rzeczywistych sald musi odpowiadać przeliczonej gotówce; OPENING_BALANCE Wn CASH / Ma PLAYER_RESERVE. Szczegóły [13](13-financial-ledger-specification.md).

## Aktualizacja DEC-137–160
DEC-137–160: szczegółowy kontrakt w 21. DEC-143: numer anulowanej sesji ponownie używany; gameId/sessionId nigdy nie są ponownie używane. DEC-111 nadal wymaga pełnej zgodności kolorów. 19 tabel.


[21 – Szczegółowy model danych i integralność](21-database-integrity-and-data-model.md).

## Aktualizacja DEC-161–186
DEC-161–186: sześć statusów uprawnień; Web Locks/fencing CAS; podpisany transfer związany z celem, RETIRED przed aktywacją, bez timeout odblokowania; awaryjne przejęcie z uzgodnieniem; backup JSON AES-GCM/PBKDF2/JCS, recoveryStateHash; restore atomowy 19 tabel z nową generacją; sekwencyjne versionchange i oddzielny rollback kodu. Szczegóły w 22 mają pierwszeństwo nad wcześniejszymi propozycjami. Wszystkie 72 TR i minimum 95% pokrycia modułów.

[22 – Protokół transferu, migracji i odtwarzania](22-device-transfer-migration-and-restore-protocol.md).

DEC-202–203: zweryfikowane wyniki historyczne w rankingach; kwalifikacja per KPI, brak pełnego wkładu wyklucza parę z ROI, null zamiast zera.

[23 – Statystyki, rankingi i raporty](23-statistics-rankings-and-reporting.md).

DEC-549: wspólny pierwszy commit historii i otwarcia zgodnie z 58; historyczna ścisła gałąź GameSnapshotV1 oraz surowe historicalBalances w [61 §3](61-final-02-root-history-and-backup-contracts.md). Nie wnioskować o wpłatach z bilansu. Bez późniejszego dopisywania historii.
