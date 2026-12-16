# F11. Postęp wdrożenia

Plik koordynatora, znika przy scaleniu do `main`. Gałąź główna: `feature/F11-rabaty-ilosciowe`.

| Część | Gałąź | Stan |
|---|---|---|
| Warunki startu | – | 1–3 spełnione (`npm run check` zielone na kodzie `main` e2c75d6e, 2026-12-16) |
| A1 podstawy | `feature/F11-A1` | scalone, R1 kontraktu zrobiony, poprawki koordynatora w gałęzi głównej |
| S1 przebieg | `feature/F11-S1` | scalone |
| U1 strona | `feature/F11-U1` | scalone |
| R1, R2 | – | w toku, razem z pełnym `npm run check` |
| V1 | – | po poprawkach, na dev-stacku |

**Zasoby:** `TEST_SLOT` 6 (A1, S1, koordynator po kolei), 7 (U1). `DEV_SLOT` tego worktree to 7: gdy działa dev-stack, testów w slocie 7 nie uruchamiać.

**Oferty na sandboxie:** nic nie wznowione.

**Zmiany w plikach K1:** brak.

**Otwarte pytania:** tekst okna „Przejmij”, gdy ręczny rabat już się zgadza (makieta mówi o zastąpieniu, spec §3.3: zostaje).
