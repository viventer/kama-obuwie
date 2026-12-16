# F11. Postęp wdrożenia

Plik koordynatora, znika przy scaleniu do `main`. Gałąź główna: `feature/F11-rabaty-ilosciowe`.

| Część | Gałąź | Stan |
|---|---|---|
| Warunki startu | – | 1–3 spełnione (`npm run check` zielone na kodzie `main` e2c75d6e, 2026-12-16) |
| A1 podstawy | `feature/F11-A1` | scalone, R1 kontraktu zrobiony, poprawki koordynatora w gałęzi głównej |
| S1 przebieg | `feature/F11-S1` | scalone |
| U1 strona | `feature/F11-U1` | scalone |
| R1, R2 | – | zrobione, poprawki w gałęzi głównej |
| V1 | – | zrobione 2026-12-16, poprawki naniesione. Na żywo niesprawdzone K6 i K14 |
| Odbiór | – | czeka na użytkownika. Konto Google po pierwszym logowaniu trzeba ustawić na `role: "VERIFIED"` |

**Zasoby:** `TEST_SLOT` 6 (A1, S1, koordynator po kolei), 7 (U1). `DEV_SLOT` tego worktree to 7: gdy działa dev-stack, testów w slocie 7 nie uruchamiać.

**Oferty na sandboxie (do odbioru):** 11 ofert `[TEST F11]` aktywnych, rabat zarządzany −15% na 5 sandałach, ręczny −20% na 4 półbutach. Po odbiorze usunąć rabaty i zakończyć oferty.

**Zmiany w plikach K1:** brak.

**Otwarte pytania:** brak.
