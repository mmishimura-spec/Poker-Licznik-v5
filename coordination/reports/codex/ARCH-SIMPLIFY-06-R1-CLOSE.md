# ARCH-SIMPLIFY-06-R1-CLOSE

**BLOCKED · Codex · 2026-12-08 · Issue #20.** Analiza main `fe9a0fe199479a079d0d1ecf367482e4b9a2c505` po PR #28. AS06-D01–05 B/C/B/B/B.

- **R1-B01 — PASS statyczny.** Mapa i indeks skanu śledzonych źródeł, kontraktów, generatorów, fixtures i dowodów. Domenowe ownerId zachowane.
- **R1-B02 — BLOCKED, GAP-AS06-01.** Zapis fallback w MAIN może zatwierdzić się między kontrolą kontekstu a nieatomowym usunięciem OPFS. Sam CAS pod Web Lock nie wystarcza. Do rozstrzygnięcia trwała brama respektowana przez fallback albo wstrzymanie cleanup bez wykazanej serializacji.
- **R1-B03 — BLOCKED, GAP-AS06-02.** Stary shell nie potrafi jawnie potwierdzić aktualizacji z pełnym kontekstem LOCAL. Samo podniesienie wersji dwóch baz i selektora cache nie rozstrzyga odcięcia, awarii ani wznowienia. Potrzebny zaakceptowany most i procedura zweryfikowanego odtworzenia V1. Plan zachowuje 3 graczy/5 nominałów, PRE_OPENING V1 oraz niezmienione hashe/receipt.

[Mapa, kontrprzykłady i propozycje](../../handover/ARCH-SIMPLIFY-06-R1-CLOSE.md). Regresja wykonawcza **NOT RUN** zgodnie z zakresem. Recovery, integralność finansowa i backup 2+1+1 pozostają wymagane. PR #25 HOLD, R2 nieautoryzowany, G2 NOT EVALUATED.
