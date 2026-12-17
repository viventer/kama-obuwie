# F6. Postęp wdrożenia

Plik koordynatora na gałęzi `feature/F6-zestawy-obuwia`. Znika przy scaleniu do `main`.

## Stan

| Część | Gałąź | Stan |
|---|---|---|
| A1 podstawy | `feature/F6-A1` | scalone, review kontraktu R1 zrobione, uwagi poprawione |
| S1 sprawdzanie i reguły | `feature/F6-S1` | scalone |
| S2 publikacja | `feature/F6-S2` | scalone |
| U1 ekrany | `feature/F6-U1` | scalone |

Sandbox posprzątany 2026-12-17.

Otwarte pytania: adres listy zestawów w panelu Allegro do „Otwórz w Allegro” (orkiestrator poda, nie wstrzymuje pracy; do tego czasu przycisk otwiera stronę oferty).

## Doprecyzowania koordynatora (drobne, do wymienienia w odbiorze)

1. **Oferty po wielu `offer.id`** (stan, status, kategoria) i produkt z katalogu: nowy plik `src/integrations/allegro/bundle-offers.ts`, właściciel S2.
2. **Sezon według daty (Warszawa):** III–V wiosna, VI–VIII lato, IX–XI jesień, XII–II zima.
3. **„Wyświetl we wszystkich”**, gdy propozycji już nie ma w Redis (24 h albo nowe sprawdzenie): odmowa z polskim zdaniem, żeby przygotować propozycje. Rozmiary, w których zestaw się nie wyświetla, dostaną wtedy własną propozycję (spec §3.1), więc nic nie ginie.
4. **Data wystawienia modelu** to data jego pierwszego koloru.
5. **`bundles:proposals`** ma dwa rodzaje pól: `<klucz modelu>` (treść) i `<klucz modelu>-<nr>` (wysłane oferty i czy opublikowana). Poprawka i publikacja nie mogą się nadpisać. Opublikowana propozycja zostaje w Redis do końca TTL i znika tylko z widoku, bo `verify` po awarii workera potrzebuje wysłanych ofert.
6. **Publikacja odmawia startu, gdy trwa sprawdzanie** (i odwrotnie, spec §10 pkt 9).
7. **Druga aktywna oferta tego samego rozmiaru** (`duplicates`): gdy wyświetla się w niej nasz zestaw, rozmiar liczy się jako pokryty; do slotu nigdy nie trafia. Gdy wyświetla się w niej tylko automatyczny, nie jest on do usunięcia.

8. **Usunięte automatyczne zestawy** (`AutomaticBundle.deleted`): po udanym `DELETE`, także gdy świeży odczyt nie znajduje już potwierdzonego zestawu, S2 woła `markAutomaticBundleDeleted`. Usuwa tylko zestawy z `deleted: false`. Zestaw z `deleted: true`, który się mimo to wyświetla, to „automatyczny, którego nie było w potwierdzeniu”: odmowa. Ekran nie zapowiada usunięcia zestawów `deleted`. Odstępstwo od makiety: samo to, że publikacja się nie udała, zapowiedzi nie ukrywa.
9. **Ostatnia próba publikacji** (`context.attempt === 3`): po zwykłym wyjątku silnik wpisałby własny powód i zdanie „model nie ma teraz żadnego zestawu” by przepadło. Dlatego w ostatniej próbie S2 sam sprawdza wynik i, gdy zestaw nie powstał, rzuca `RetryableError` z pełnym zdaniem. W próbach 1–2 zostaje zwykły wyjątek.
10. **Zdanie po usunięciu** mówi o ofertach tej części (`AutomaticBundle.offerIds`). W modelu dzielonym nie wolno napisać, że model nie ma żadnego zestawu, gdy inna część już powstała.
11. **„Ponów” starego sprawdzenia:** `previousCheckId` w ustawieniach akcji, `replaceBundles` zwraca `false`, gdy na stronie jest nowsze. Sprawdzanie odmawia też w trakcie publikacji, a poprawka propozycji w trakcie sprawdzania.
12. **Nowy model z ofertami w różnych kategoriach Allegro:** S1 niczego nie pomija. Publikacja odmawia według spec §3.4 pkt 2 i mówi, które oferty trzeba poprawić w Allegro.
13. **Nazwy ofert spoza panelu** (akcesoria, oferty zakończone): `fetchOffersById` z `src/integrations/allegro/bundle-offers.ts`. Gdy Allegro oferty nie zna: „oferta <id>”.
14. **Powód ostatniej publikacji w wierszu:** tylko z akcji z `startedAt` późniejszym niż `check.finishedAt`. Klucz elementu jest ten sam po każdym sprawdzeniu.
15. **Atrapa zestawów** jest gotowa: `tests/drivers/fakeBundles.ts` (`addBundle`, reguły 1–5 i opóźnienie po usunięciu). Właścicielem atrapy jest S2. Kategorie i stan ofert: `fake.promotions.offers` (`tests/drivers/promotions.ts`), produkt z katalogu dla `GET /sale/product-offers/{id}`: `fake.allegroOffers`, dla odmowy `POST`: `fake.bundles.products`.
16. **Dobór (S1):** próg 5 rozmiarów dla drugiego modelu dotyczy tylko automatu, ręcznie można go dodać zawsze (tak pokazuje makieta). Gdy pasuje więcej niż 4 kategorie, wygrywają te z najlepszym modelem. Podział ponad 30 ofert wypełnia zestawy po kolei (np. 5 kolorów i 1). Kolor z ponad 30 ofertami wypada.
17. **Okno wyboru (U1)** filtruje kandydatów po kategorii głównej i `allegroCategoryId`, bo `candidates` zawiera wszystkie modele, także nowy.
18. **Po review fali 2:** `StartCheckSchema.discardedEdits` (poprawki, na których utratę zgodził się użytkownik), `PublishSettings.versions` (wersje z potwierdzenia, sprawdzane tylko w pierwszej próbie bez ręcznego ponowienia), `ProposalPart.sentVersion` (wysłana wersja propozycji). Wiersz propozycji ma stałe ostrzeżenie, gdy potwierdzony automatyczny zestaw jest usunięty, a część nieopublikowana.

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

## Uwagi do sprawdzenia na sandboxie (od K2, 2026-12-16)

- Kategoria 5542 (półbuty damskie) odrzuca kolor dodatkowy „brak”: wybierz wartość ze słownika, np. „szary”.
- Tworzenie tabeli rozmiarów potrafi raz zwrócić `ServiceTimeoutException`; ponowienie działa.
- Miejsce na dev-stack zwolnił K2; stack F6 uruchomiony z własną bazą `e2e-f6-zestawy-obuwia`.

## Po poprawkach z recenzji (2026-12-16)

- Scalone S1, S2, U1 i `main` (`4d361005`). Pełne `npm run check`: 117 unit, 184 int, build. E2E: 8 z 8, po poprawce danych testowych (model w „Nowe” nie miał daty wystawienia).
- V1 zrobione, bez błędów blokujących. Poprawione: tekst po odrzuconym logowaniu, zbędne ostrzeżenie przy „Ponów”, etykieta przycisku. Do wspólnego komponentu F9 (`ActionBlock`): drugi i kolejny pas nie ma górnej krawędzi, także w „Akcjach w tle” i wyróżnieniach.
- Pełne `npm run check` po poprawkach: 117 unit, 184 int, build. E2E po tych poprawkach nie powtórzone, bo czyści dane odbioru; powtórzyć przed scaleniem.

## Odbiór (2026-12-17)

- Użytkownik zaakceptował wszystko 2026-12-17.
- Poprawki F9 na tej gałęzi, za zgodą orkiestratora (`89553383`): pasy oddzielone odstępem mają górną krawędź; wskaźnik akcji przesuwa się z otwartym menu i nie zasłania „Akcje w tle” (komputer sprawdzony, na telefonie menu zakrywa wskaźnik jak wcześniej).
- Sandbox posprzątany: na 11 ofertach [TEST F6] nie było żadnego zestawu (zestaw `e0f13500-…` zniknął w nocy, patrz api-notes.md „Niesprawdzone”), wszystkie oferty zakończone (`ENDED`).
- Po scaleniu `main` (`b9a8abb3`): pełne `npm run check` (117 unit, 184 int, build) i E2E 8 z 8 przechodzą. Stack zatrzymany.
