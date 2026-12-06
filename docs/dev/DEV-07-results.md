# DEV-07 — końcowy odbiór interfejsu i PWA

Kontynuacja `975efa23` w PR #8. Recovery pokazuje historię każdego zakresu i wymaga jawnego wyboru aktualnej potwierdzonej obserwacji. Obsługuje NONE, UNKNOWN, częściowe i pełne wykonanie, kroki, kompensację, potwierdzony zwrot gotówki z dokupienia oraz obserwacje odrębnych wymian. Serwis domenowy nadal weryfikuje fakty, CAS i atomowość.

Przed MAIN polecenie jest dostępne w prywatnym OPFS po utracie sesji karty. Po MAIN związek ROOT, LOCAL i receipt umożliwia dokończenie bez pliku ani koperty. Przy brakującym lub niezgodnym dowodzie obowiązuje bezpieczna odmowa. Próby Chromium wymuszają awarię przed MAIN, restart po MAIN oraz odmowę wyboru UNKNOWN.

CH-01–12 korzystają z odczytu statystyk. Widoki uwzględniają okresy gry, miesiąca, kwartału i roku, luki, redukcję do 1000 punktów, wspólną oś, legendę i tabelę danych. Próba RESTORE współdzieli dowody księgi i projekcji.

[Końcowa regresja i CI](https://github.com/mmishimura-spec/Poker-Licznik-v5/pull/8/checks). Przebieg PWA obejmuje offline oraz aktualizację tej samej wersji schematu. Fizyczny iPadOS i końcowe dowody migracji pozostają w G2. Bez merge i publikacji PROD.
