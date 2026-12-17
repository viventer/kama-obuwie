# F5: stan prac

Prowadzi koordynator F5 (implementation.md §10). Znika przy scaleniu.

## Odpowiedź na Q1 i zmiany planu (2026-12-17)

Kredytów nie ma i nie będzie na dev. Cała praca, testy i V1 na udawanym Gateway. Płatnej próby nie ma, prawdziwego modelu obrazów nie wołamy ani razu. Scalenie do `feature/F1-wystawianie` bez próby. Pierwsza prawdziwa próba na produkcji po wdrożeniu, robi ją użytkownik. Jakości zdjęć na dev nie oceniamy. Wpisane do spec §10.

**Wydany koszt AI:** 0 USD.

## Fale

| Fala | Gałąź | Stan |
|---|---|---|
| warunki §1 | `feature/F5-zdjecia-ai` od `0184ad5e` | 1–4 spełnione w kodzie. 5: pełne `npm run check` na `0343904b` (z falą 0): 291 unit, 251 int, build, kod 0. 6 niespełniony celowo |
| 0: silnik | `feature/F5-zdjecia-ai` | zrobione: rozmiar, jakość, `record`, rozszerzenie pliku, próg 35 USD, teksty paska. Testy int AI 26/26 |
| 0: kontrakt | `feature/F5-zdjecia-ai` | `photoProposal.ts`, `photoTasks.ts`, `photoAi.ts` (puste), `aiImageMetadata.ts` (puste), akcje, rejestr zadań, klucze w `proposalKeys.ts` |
| 1: S1, U1 | `feature/F5-zdjecia-ai-s1`, `-u1` | uruchomione 2026-12-17 (Sonnet 5.5, osobne worktree) |
| 2: R1, V1 | – | – |

TEST_SLOT: 11 (koordynator, S1), 12 (U1).

## Otwarte pytania

Brak.
