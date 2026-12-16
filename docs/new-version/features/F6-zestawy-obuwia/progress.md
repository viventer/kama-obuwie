# F6. Postęp wdrożenia

Plik koordynatora na gałęzi `feature/F6-zestawy-obuwia`. Znika przy scaleniu do `main`.

## Stan

| Część | Gałąź | Stan |
|---|---|---|
| A1 podstawy | `feature/F6-A1` | scalone, review kontraktu R1 w toku |
| S1 sprawdzanie i reguły | `feature/F6-S1` | po A1 |
| S2 publikacja | `feature/F6-S2` | po A1 |
| U1 ekrany | `feature/F6-U1` | po A1 |

Do sprzątnięcia na sandboxie: nic.

Otwarte pytania: adres listy zestawów w panelu Allegro do „Otwórz w Allegro” (orkiestrator poda, nie wstrzymuje pracy; do tego czasu przycisk otwiera stronę oferty).

## Doprecyzowania koordynatora (drobne, do wymienienia w odbiorze)

1. **Oferty po wielu `offer.id`** (stan, status, kategoria) i produkt z katalogu: nowy plik `src/integrations/allegro/bundle-offers.ts`, właściciel S2.
2. **Sezon według daty (Warszawa):** III–V wiosna, VI–VIII lato, IX–XI jesień, XII–II zima.
3. **„Wyświetl we wszystkich”**, gdy propozycji już nie ma w Redis (24 h albo nowe sprawdzenie): odmowa z polskim zdaniem, żeby przygotować propozycje. Rozmiary, w których zestaw się nie wyświetla, dostaną wtedy własną propozycję (spec §3.1), więc nic nie ginie.
4. **Data wystawienia modelu** to data jego pierwszego koloru.
5. **`bundles:proposals`** ma dwa rodzaje pól: `<klucz modelu>` (treść) i `<klucz modelu>-<nr>` (wysłane oferty i czy opublikowana). Poprawka i publikacja nie mogą się nadpisać. Opublikowana propozycja zostaje w Redis do końca TTL i znika tylko z widoku, bo `verify` po awarii workera potrzebuje wysłanych ofert.
6. **Publikacja odmawia startu, gdy trwa sprawdzanie** (i odwrotnie, spec §10 pkt 9).
7. **Druga aktywna oferta tego samego rozmiaru** (`duplicates`): gdy wyświetla się w niej nasz zestaw, rozmiar liczy się jako pokryty; do slotu nigdy nie trafia. Gdy wyświetla się w niej tylko automatyczny, nie jest on do usunięcia.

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
