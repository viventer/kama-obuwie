# F0: postęp wdrożenia

Prowadzi koordynator na `feature/F0-fundament-ai`. Plik znika przy scaleniu do `main`.

| Część | Stan | Gałąź | Commit |
|---|---|---|---|
| warunki startu | 1–3 spełnione (`npm run check` zielone na 70bf8863), 4 klucz jest (darmowe kredyty, D15) | – | – |
| A1 kontrakty | scalone po review R1 | `feature/F0-a1` | 670b3ef7 |
| S1 silnik | scalone, review R1 trwa | `feature/F0-s1` | e36bb33c |
| U1 pasek | scalone z 12 poprawkami po R2 | `feature/F0-u1` | c92bb252 |
| R1, R2, V1 | czeka | – | – |

Wydany koszt AI: 0,0000023 USD z 1 USD (jeden tekst; dwie próby obrazu odrzucone bez opłaty: 400 i 403).

Otwarte pytania (zadać razem po review): skąd `findSimilarProducts` bierze tytuł (teraz z kolekcji `offers`); odbiornik QStash w testach int (`tests/drivers/ai.ts`) jako nowy wyjątek w `docs/testing.md` §3. Odpowiedź obrazowa Gateway niepotwierdzona (darmowe kredyty).
