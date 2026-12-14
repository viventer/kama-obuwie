# F9. Stan wdrożenia

Prowadzi koordynator (implementation.md §10). Znika przy scaleniu do `main`.

Gałąź główna: `feature/F9-akcje-w-tle`. TEST_SLOT: koordynator 0, A1 i S1 1, U1 2, P1 3.

| Część | Gałąź | Stan | Ostatni commit |
|---|---|---|---|
| warunki startu | – | spełnione 2026-12-14 (check: build wymaga `.env.local` z `dev-stack.sh setup`) | – |
| A1 podstawy | `feature/F9-podstawy`, poprawki `fix/F9-podstawy-r1` | scalone po R1 | fb7be67 |
| S1 silnik | `feature/F9-silnik` | czeka na A1 | – |
| U1 zakładka | `feature/F9-zakladka` | czeka na A1 | – |
| P1 wskaźnik | `feature/F9-wskaznik` | czeka na A1 | – |
| R1, R2, V1 | – | czeka | – |

## Otwarte pytania do użytkownika

- brak otwartych. Q1 (blokada przy „Wymaga sprawdzenia”): użytkownik wybrał blokadę, spec §5.2 i §10.
