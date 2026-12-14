# F9. Stan wdrożenia

Prowadzi koordynator (implementation.md §10). Znika przy scaleniu do `main`.

Gałąź główna: `feature/F9-akcje-w-tle`. TEST_SLOT: koordynator 0, A1 i S1 1, U1 2, P1 3.

| Część | Gałąź | Stan | Ostatni commit |
|---|---|---|---|
| warunki startu | – | spełnione 2026-12-14 (check: build wymaga `.env.local` z `dev-stack.sh setup`) | – |
| A1 podstawy | `feature/F9-podstawy` | gotowe, w przeglądzie R1 | 5b1c736 |
| S1 silnik | `feature/F9-silnik` | czeka na A1 | – |
| U1 zakładka | `feature/F9-zakladka` | czeka na A1 | – |
| P1 wskaźnik | `feature/F9-wskaznik` | czeka na A1 | – |
| R1, R2, V1 | – | czeka | – |

## Otwarte pytania do użytkownika

- Q1 (od A1): czy element w stanie „Wymaga sprawdzenia” ma trzymać blokadę? Dziś blokada znika, więc nowa akcja może powtórzyć niepewną płatną operację. Czeka na opinię R1, potem pytanie do użytkownika.
