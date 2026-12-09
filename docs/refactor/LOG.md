# Dziennik refaktoryzacji

| Data | Krok | Kto | Wynik | Uwagi |
|---|---|---|---|---|
| 2026-12-08 | 0.1 hotfix auth | Sonnet impl., Opus review, Sonnet verifier | zielone, runtime na dev OK | zmergowane do `main` (ff), niewdrożone na produkcję |
| 2026-12-09 | 0.4 baseline | supervisor | tsc 0, lint 4 ostrz., build OK | `inventory/baseline.md` |
| 2026-12-09 | AL2 inwentaryzacja | Sonnet (Explore) | 75 plików | `al2-removal.md` |
| 2026-12-09 | AL2 fala A (A1 sync 687e5cb, A2 orders 027bb14, A3 reads ca4a824, A4 offers 72764a3) | 4× Sonnet, review Opus | scalone bez konfliktów; tsc 0, lint 4 ostrz., build OK | review: 0 blokerów, 3 do poprawy (zamykanie joba przez wiadomość AL2, 404 dla zamówień AL2 przy etykiecie, pobieranie zwrotów AL2) → fala B |
| 2026-12-09 | AL2 fala B (d2fc541 poprawki review, 256f21d auth/tokeny/typy/config) | Sonnet, review Opus | tsc 0, lint 4 ostrz., build OK; audyt `AL2`: tylko KEEP-READ i guardy wejściowe | review: 0 blokerów; znaleziska sprzed zmiany → backlog B15–B17. Brak testu runtime (czeka na zgodę na dev-stack) |
| 2026-12-09 | AL2 test runtime (dev-stack `refactor-stage-0`, sandbox AL1) | Sonnet verifier | PASS: status, 8 route'ów odczytu (tylko AL1), wystawienie oferty tylko na AL1 (potem usunięta), zmiana ceny/dostępności i cofnięcie, dane AL2 w Firestore nietknięte, guardy AL2 → 400, strony etykiety/podjazdu dla zamówienia AL2 z komunikatem, synchronizacja ofert kończy się po AL1 bez partii AL2, smoke stron panelu | PUT `sizing-tables?account=AL2` ignoruje konto i działa na AL1 (zgodne z jednym kontem; 500 przy złym ID to zastana obsługa błędów). Sandbox ma 1 ofertę, więc synchronizacja nie sprawdziła masowego przebiegu. Nowe: B18, B19 |
| 2026-12-09 | 1.1 projekt infrastruktury testów | Opus (architekt) | `stage-1-test-infra.md`, decyzje T1–T13 | CI tylko lokalnie |
| 2026-12-09 | 1.1a fundament Vitest (9a275a2) | Sonnet | typecheck 0, lint 0 błędów, unit 3/3 | guard Node 22 |
| 2026-12-09 | 1.1b infrastruktura (f78619d) ‖ 1.2 unit (bbf49ea, c1065d8) ‖ S2 (cb867ec) | 3× Sonnet równolegle | scalone; typecheck 0, lint 0 błędów, unit 146/146, test:check OK | emulatory+Redis+SRH ok. 590 MiB; izolacja slot×worker potwierdzona; nowe B23–B25 |
| 2026-12-09 | 1.1c wsparcie int (5b5b915) + S3 (5f094bf) | Sonnet, review Opus | 0 blokerów; poprawki review w f2a4339 (allowlista env, QStash lokalnie, blokada slotu na maszynę, test odświeżania sesji, revokeSession) | jedyny mock poza czasem: fetch do securetoken w teście odświeżania sesji (prawdziwe wywołanie niemożliwe przy projektach per worker). Nowe B26 |
| 2026-12-09 | 1.1d fixtures + knownBug (156b233) | Sonnet | int 13→18 testów, B2 potwierdzony mechanizmem knownBug | knownBug bez `it.fails` (inny błąd niż asercja = czerwony) |
