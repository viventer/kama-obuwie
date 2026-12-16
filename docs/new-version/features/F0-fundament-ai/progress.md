# F0: postęp wdrożenia

Prowadzi koordynator na `feature/F0-fundament-ai`. Plik znika przy scaleniu do `main`.

| Część | Stan | Gałąź | Commit |
|---|---|---|---|
| warunki startu | 1–3 spełnione (`npm run check` zielone na 70bf8863), 4 klucz jest (darmowe kredyty, D15) | – | – |
| A1 kontrakty | scalone po review R1 | `feature/F0-a1` | 670b3ef7 |
| S1 silnik | scalone z poprawkami po R1 | `feature/F0-s1` | 90053f01 |
| U1 pasek | scalone z 12 poprawkami po R2 | `feature/F0-u1` | c92bb252 |
| R1, R2 | zakończone, uwagi poprawione | – | – |
| V1 | zakończone, 4 usterki interfejsu poprawione i sprawdzone ponownie | – | dfef0c25 |

Wydany koszt AI: 0,00021 USD z 1 USD (A1: jeden tekst, V1: 16 udanych wywołań; 4 celowe błędy policzone jako pełna rezerwacja, bez opłaty). Dwie próby obrazu odrzucone bez opłaty: 400 i 403.

Otwarte pytania: brak (D18–D20 rozstrzygnięte). Odpowiedź obrazowa Gateway niepotwierdzona (darmowe kredyty).

Stan: gotowe do odbioru przez użytkownika. Stack: `https://f0-fundament-ai-dev.kama-obuwie.pl/admin-panel/dev/ai`, baza `e2e-f0-fundament-ai`. Konto użytkownika w tej bazie potrzebuje `role: "VERIFIED"` po pierwszym logowaniu. Przy scaleniu do `main`: usunąć ten plik i ustawić w spec status „wdrożona”.

Do decyzji przy F10: `next dev` wypisuje argumenty akcji serwera w logach dev (`logging.serverFunctions: false` to wyłącza); na produkcji tego nie ma.
