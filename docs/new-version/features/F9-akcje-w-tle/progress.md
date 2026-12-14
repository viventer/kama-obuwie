# F9. Stan wdrożenia

Prowadzi koordynator (implementation.md §10). Znika przy scaleniu do `main`.

Gałąź główna: `feature/F9-akcje-w-tle`. TEST_SLOT: koordynator 0, S1 1, U1 2, P1 3. Dev-stack z własną bazą `e2e-f9-akcje-w-tle`, https://f9-akcje-w-tle-dev.kama-obuwie.pl.

| Część | Gałąź | Stan | Ostatni commit |
|---|---|---|---|
| warunki startu | – | spełnione 2026-12-14 (build wymaga `.env.local` z `dev-stack.sh setup`) | – |
| A1 podstawy | `feature/F9-podstawy`, `fix/F9-podstawy-r1` | scalone po R1 | fb7be67 |
| S1 silnik | `feature/F9-silnik` | scalone | 5d74f0d |
| P1 wskaźnik | `feature/F9-wskaznik` | scalone | d785bf6 |
| U1 zakładka | `feature/F9-zakladka` | scalone, E2E pomocnik poprawiony (a42df87) | 5db85fd |
| R1 serwer | – | nie scalać: STOP/RETRY bez verify (krytyczne), resolveWarning 2×, blokada po purge | – |
| R2 ekran | – | nie scalać: zakładka bez `useActionsPageOpen`, znikające elementy, pending, fokus | – |
| poprawki serwera | `feature/F9-poprawki-serwer` | w toku (S1, Opus) | – |
| poprawki ekranu | `feature/F9-poprawki-ekran` | w toku (Sonnet) | – |
| E2E | – | 5/6, test F9 czeka na poprawki ekranu | – |
| V1 | – | czeka | – |

## Decyzje użytkownika (2026-12-14)

- Q1: element „Wymaga sprawdzenia” trzyma blokadę (spec §5.2, §10).
- Q2: kontrakt dostaje `itemNoun`, `nouns` w odpowiedzi GET, `ItemCheck.serviceIn` i `serviceFrom`.
- Q3: połykanie błędów w `getAllAllegroOffers` zostaje dla wątku synchronizacji; notatka w `docs/NOTES.md`.

## Drobne decyzje koordynatora

- link do akcji `?action=<id>`; tytuł akcji podaje funkcja (bez przedrostka według rodzaju),
- odstępstwa S1 przyjęte po R1 (własny klient QStash, GET dosyła kontrolę po 20 min, verify w następnej próbie, niepewny bez `repeatRisk` = błąd przejściowy, kolekcja `backgroundActionsTest` tylko poza produkcją),
- mock w teście int P1 usunąć (docs/testing.md §3), zamiast tego tryb awarii w `fakeServices`,
- po własnym ponowieniu wiersz trzyma „w toku” do następnego odczytu, limit 15 s zostaje.

## Otwarte pytania

Brak.
