# DEV-06 — odbiór według DEC-591–593

PR #7 kontynuuje `e4e3dcf6`. Solver START/REBUY zachowuje Worker, P0–P7, walidację, limity, anulowanie, ręczną akceptację i CAS. Każda próba buduje stan od początku. Z aktywnych kontraktów i kodu wycofano checkpoint, RESUME oraz dokładne księgowanie pracy i pamięci. F3 zachowuje niezależny oracle enumerujący rzeczywiste żetony. Próba Chromium łączy anulowanie, nową próbę, akceptację i brak zapisów finansowych przed planem fizycznym.

Wspólna próba STANDARD RESTORE sprawdza księgę, wyniki +500/−500 gr, ranking, dziesięć typów raportów JSON, reprezentatywny CSV i wydruk oraz wykres. Próby graniczne obejmują kwalifikację średniej dokupień, niepełne dane i ochronę eksportu. Dowody historyczne e4e3dcf6, katalog i wymagania krytyczne G2 zachowano. SV65–67 są historyczne.

**Odbiór DEV-06 według poziomów A–C.** Końcową regresję wykonuje [CI PR #7](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/7/checks). Benchmarki urządzenia docelowego pozostają w G2. G1 READY. G2 NOT EVALUATED. Bez merge i publikacji PROD.
