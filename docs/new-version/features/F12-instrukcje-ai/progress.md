# F12: postęp wdrożenia

Gałąź główna `feature/F12-zasady-ai` (od `main` `83387cde`). TEST_SLOT 8 (A1, S1, koordynator), 9 (U1). Wariant B.

## Warunki startu (2026-12-17)

1. Wystawianie z F5 w `main`: tak (`titlesTask.ts`, `descriptionTasks.ts`, `parametersAi.ts`, zadania `F5.*` w rejestrze).
2. `npm run check` na `main`: zielone (build po `dev-stack.sh setup`, wcześniej brak `.env` w worktree).
3. Nikt nie zmienia plików AI, F10 nie zaczęte: tak.
4. Wystawianie idzie na produkcję 2026-12-17 bez F12: tak.

## Decyzje na starcie (spec §12)

- `F4.questions` dostaje pole „Pytania do sprzedawcy” (`questions`) w Opisach.
- Zdjęcia: dwa pola, podział `PHOTOS_RULES` i `SCENES_RULES` jak w implementation §2. Wiadomości F5 się zmieniają.

## Części

| Część | Agent | Gałąź | Ostatni commit | Stan |
|---|---|---|---|---|
| A1 kontrakty | Opus 5.5 | `feature/F12-kontrakty` | `481ab92b` | scalone (`d2305267`), R1 bez uwag blokujących, poprawki R1 wniesione |
| S1 silnik i zapis | Opus 5.5 | `feature/F12-silnik` | – | trwa |
| U1 strona | Grok 4.7 (cursor) | `feature/F12-strona` | – | trwa |
| R1, R2, V1 | Opus 5.5 | – | – | fala 2 |

## Otwarte pytania

Brak.
