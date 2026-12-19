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
| A1 kontrakty | Opus 5.5 | `feature/F12-kontrakty` | `481ab92b` | scalone, R1 bez uwag blokujących |
| S1 silnik i zapis | Opus 5.5 | `feature/F12-silnik` | `5e22d313` | scalone, R1 bez uwag blokujących, poprawki R1 i V1 scalone |
| U1 strona | Grok 4.7 (cursor) | `feature/F12-strona` → `-2` → `-3` → `-4` | `1acf975d` | scalone. 1. próba padła na błędzie dostawcy; poprawki po R2 i V1 scalone |
| Escape w oknie przywracania | koordynator | `feature/F12-zasady-ai` | `0a322e1a` | mała poprawka po V1 (dwie kopie Radix dismissable-layer) |
| R1, R2 | Opus 5.5 | – | – | zrobione, bez uwag blokujących |
| V1 | Opus 5.5 | – | – | zrobione na dev-stacku z bazą `e2e-f12-zasady-ai`, zamiennik Gateway, bez prawdziwego modelu |

Pełne `npm run check` zielone na `f2e5961a` (324 unit, 292 int, build). 17:13 Docker Desktop ubity przez OOM (szczyt 17,4 GB przy `check` + stack + przeglądarka); ponownie uruchomiony za zgodą użytkownika.

2026-12-19: the user clicked through the page and accepted it after two fixes (`8a63800b` border of the save bar, `96a8e169` scrollbars). `main` (`83308723`) merged in `df3a3943`, full `npm run check` green, independent review without blocking findings.

## Ryzyka do odbioru

- Rezerwacja zdjęć F5 to stałe `perImage` 0,20 USD, nie liczy zasad. Pole „Zdjęcie w użyciu” z 6000 znakami to ok. +0,0085 USD na obraz: mieści się, ale F5 nie było mierzone (R1).

## Otwarte pytania

- `F5.scenes` gets the lines about showing the shoes from the field „Zdjęcie w użyciu”, against the F5 decision of 2026-12-18 (scenes say nothing about the visibility of the shoes).
- `TITLES_FIXED` refers to the examples („jak przykłady”), which now can be removed in the panel.
