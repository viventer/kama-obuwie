# F6. Postęp wdrożenia

Plik koordynatora na gałęzi `feature/F6-zestawy-obuwia`. Znika przy scaleniu do `main`.

## Stan

| Część | Gałąź | Stan |
|---|---|---|
| A1 podstawy | `feature/F6-A1` | w toku |
| S1 sprawdzanie i reguły | `feature/F6-S1` | po A1 |
| S2 publikacja | `feature/F6-S2` | po A1 |
| U1 ekrany | `feature/F6-U1` | po A1 |

Do sprzątnięcia na sandboxie: nic.

Otwarte pytania: adres listy zestawów w panelu Allegro do „Otwórz w Allegro” (orkiestrator poda, nie wstrzymuje pracy; do tego czasu przycisk otwiera stronę oferty).

## Zasady dla każdego agenta F6

1. **Najpierw przeczytaj:** główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `docs/NOTES.md` (sekcje o Allegro i środowisku), a w tym katalogu `spec.md`, `api-notes.md` i `implementation.md`. Kolejność ważności dokumentów: początek `implementation.md`.
2. **Gałąź:** pracujesz we własnym worktree. Na początku `git switch -c feature/F6-<część>`. Commity lokalne, bez push i PR. Nie scalasz do innych gałęzi.
3. **Środowisko:** `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<Twój slot>`. Gdy nie ma `node_modules`: `npm ci --prefer-offline`. Nie uruchamiasz dev-stacku.
4. **Ciężkie polecenia** (`typecheck`, `build`, `check`, testy int) tylko przez `flock /tmp/kama-heavy.lock <polecenie>`. Blokada jest wspólna dla wielu wątków, więc czekanie jest normalne.
5. **Pliki:** jeden plik ma jednego właściciela (`implementation.md` §5). Potrzebujesz zmiany w cudzym pliku albo kontrakcie: zgłoś w odpowiedzi, nie zmieniaj.
6. **Zakazy:** `implementation.md` §9. Nie wywołujesz prawdziwego Allegro. Silnika F9 (`src/server/background-actions`) nie zmieniasz, inny wątek właśnie go zmienia. Repozytorium jest publiczne: w commitach bez kluczy, danych kont i klientów.
7. Kod, komentarze, logi i tytuły testów po angielsku; teksty dla użytkownika po polsku, z makiety. Mało testów: tylko kryteria Twojej części z `implementation.md` §6, przypadki jednej reguły w jednej tabeli. Każdy test sprawdź celowym zepsuciem kodu.
8. Sprzeczność między dokumentami, brak albo inne zachowanie niż w `api-notes.md`: zgłoś, nie zgaduj. Nie uruchamiasz własnych subagentów.
9. **Odpowiedź po polsku, do 25 linii:** gałąź i SHA, co zrobione, wyniki poleceń, odstępstwa, drobne decyzje, pytania.
