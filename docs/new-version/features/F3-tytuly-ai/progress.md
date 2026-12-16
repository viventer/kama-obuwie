# F3: stan prac

Dla koordynatora i wątku, który przejmie pracę. Znika przy scaleniu.

| Część | Gałąź | Stan |
|---|---|---|
| Warunki §1 | – | 1–4 spełnione na `83c18ce2` (pełne `check` uruchomił K2 na tym commicie). 5 niespełniony: 403 na Lunie i Sol |
| Fala 0 | `feature/F3-tytuly-ai` | `ai-try`, polecenie, reguły, kontrakt gotowe. Próba na Lunie i Sol czeka na kredyty |
| Fala 1: P1 | `feature/F3-tytuly-ai-p1` | w toku, TEST_SLOT 7 |
| Fala 2: R1, V1 | – | po P1 |

Koszt AI: 0,0002 USD z 1 USD.

## Otwarte pytania do użytkownika

- **Q1**: 5 butów do porównania (zadane 2026-12-16). Rekomendacja: zestaw F2, z osobną zgodą.
- **Q2**: zakup kredytów AI Gateway, ok. 10 USD (zadane 2026-12-16).

## Odstępstwa

- Reguły (`usableTitles`) napisał koordynator w fali 0, a nie P1, bo bez nich próba nie pokaże, ile tytułów przechodzi. Testy pisze P1.
- `ai-try` ma dodatkowo `--examples <plik>`: dane prawdziwych butów do porównania nie mogą trafić do publicznego repozytorium.
