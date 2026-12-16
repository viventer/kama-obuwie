# F1b: stan prac

Dla koordynatora i wątku, który przejmie pracę. Znika przy scaleniu.

| Część | Gałąź | TEST_SLOT | Stan |
|---|---|---|---|
| Warunki 1–4 | – | 0 | 1, 2 i 4 spełnione 2026-12-16 (projekt dev `kama-obuwie-ap`, płatności włączone). 3: `check` zielone u K2 na `b047fc0a`, potem tylko dokumenty |
| A1 | `feature/F1b-a1` | 0 | w toku |
| U1 | `feature/F1b-u1` | 1 | czeka na A1 |
| P1 | `feature/F1b-p1` | 2 | czeka na A1, ekran i testy całości na falę 1 K2 |
| R1, V1 | – | – | czekają |

Wdrożone w projekcie dev: nic.

## Ustalenia

- K2 (wątek `mcp:launch:5b50a728ed68e2a5979ba9e10ef0b0bcae92b5d07dcb32a5b5fa11e6711632c1`) scala do `feature/F1-wystawianie`. Pliki F1b w `drafts`: `server/cutout.ts`, `components/stages/photos/PhotoProcessing.tsx`.
- Zdjęcia z polem `ai` nigdy nie idą do obróbki.
- Region: sklep dev jest w `europe-west4`, zasobnik dev w `europe-central2`. Usługa dev staje w `europe-west4`, jak sklep (cennik ze spec §8). Przesył między regionami: ok. 5 MB na zdjęcie, grosze.

## Otwarte pytania

Brak.
