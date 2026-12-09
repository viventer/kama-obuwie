# Dziennik refaktoryzacji

| Data | Krok | Kto | Wynik | Uwagi |
|---|---|---|---|---|
| 2026-12-08 | 0.1 hotfix auth | Sonnet impl., Opus review, Sonnet verifier | zielone, runtime na dev OK | zmergowane do `main` (ff), niewdrożone na produkcję |
| 2026-12-09 | 0.4 baseline | supervisor | tsc 0, lint 4 ostrz., build OK | `inventory/baseline.md` |
| 2026-12-09 | AL2 inwentaryzacja | Sonnet (Explore) | 75 plików | `al2-removal.md` |
| 2026-12-09 | AL2 fala A (A1 sync 687e5cb, A2 orders 027bb14, A3 reads ca4a824, A4 offers 72764a3) | 4× Sonnet, review Opus | scalone bez konfliktów; tsc 0, lint 4 ostrz., build OK | review: 0 blokerów, 3 do poprawy (zamykanie joba przez wiadomość AL2, 404 dla zamówień AL2 przy etykiecie, pobieranie zwrotów AL2) → fala B |
| 2026-12-09 | AL2 fala B (d2fc541 poprawki review, 256f21d auth/tokeny/typy/config) | Sonnet, review Opus | tsc 0, lint 4 ostrz., build OK; audyt `AL2`: tylko KEEP-READ i guardy wejściowe | review: 0 blokerów; znaleziska sprzed zmiany → backlog B15–B17. Brak testu runtime (czeka na zgodę na dev-stack) |
