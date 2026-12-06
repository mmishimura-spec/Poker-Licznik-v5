# DEV-07 — interfejs i PWA

Baza `736ae05d` po zaakceptowanym merge PR #7. Interfejs dotykowy obsługuje m.in. bilans otwarcia, skład, przydział automatyczny i ręczny, przygotowanie i potwierdzanie operacji, rozliczenie, uzgodnienia, podstawowe recovery, kopie, RESTORE i raporty. Polecenia nadal przechodzą przez istniejące CAS, lease i transakcje. Eksport na iPadOS korzysta z pobrania i ponownego wyboru pliku do readback.

Powłoka PWA sprawdza hashe plików. Aktualizacja tej samej wersji schematu wymaga stabilnego ROOT pod Web Lockiem, a dane pozostają w IndexedDB. Chromium sprawdza obsługę dotykową, trwały szkic po restarcie i scenariusze S29/S30. Fizyczny iPadOS pozostaje w G2.

**PARTIAL.** Do pełnego odbioru UI pozostają pełne UI recovery z ponownym wyborem obserwacji i wariantami wymian, odtwarzanie przerwanego przejścia po utracie żądania z sesji i pełna obsługa zatwierdzonych wariantów wykresów. Próba aktualizacji obejmuje tę samą wersję schematu. Nie przypisano dowodu migracji ani publikacji. [CI PR](https://github.com/mmishimura-spec/Poker-Licznik-v5/pulls). G2 NOT EVALUATED.
