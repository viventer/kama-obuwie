# F9. Stan wdrożenia

Prowadzi koordynator (implementation.md §10). Znika przy scaleniu do `main`.

Gałąź główna: `feature/F9-akcje-w-tle`. TEST_SLOT: koordynator 0, S1 1, U1 2, P1 3. Dev-stack z własną bazą `e2e-f9-akcje-w-tle`, https://f9-akcje-w-tle-dev.kama-obuwie.pl.

| Część | Gałąź | Stan | Ostatni commit |
|---|---|---|---|
| warunki startu | – | spełnione 2026-12-14 (build wymaga `.env.local` z `dev-stack.sh setup`) | – |
| A1 podstawy | `feature/F9-podstawy`, `fix/F9-podstawy-r1` | scalone po R1 | fb7be67 |
| S1, P1, U1 | `feature/F9-silnik`, `-wskaznik`, `-zakladka` | scalone | 5d74f0d, d785bf6, 5db85fd |
| poprawki po R1, R2 | `feature/F9-poprawki-serwer`, `-ekran` | scalone | 1c9643c, 56e1552 |
| V1 | – | raport `v1-raport.md`, B1–B7 | 41e8887 |
| poprawki po V1 | `feature/F9-v1-serwer`, `-ekran` | scalone, potwierdzone przez V1 (§7 raportu) | d8edb7b, 211f95a |
| check, E2E | – | zielone na 430cf6e | – |
| poprawki N1, N2 | – | koordynator, lint i typecheck | f1b1995 |
| odbiór | – | dane przygotowane 2026-12-15 (konto VERIFIED, token Allegro, 6 akcji testowych, wpis System), czeka na akceptację | – |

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
