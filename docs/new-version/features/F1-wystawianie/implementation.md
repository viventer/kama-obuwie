# F1. Instrukcja wdrożenia dla grup agentów

Dla koordynatora, czyli agenta w nowym wątku. F1 wdrażają **dwa osobne wątki w różnym czasie**:

| Część | Co | Pozycja w [wdrozenie.md](../../wdrozenie.md) | Gałąź |
|---|---|---|---|
| **K1** | publikacja modelu na serwerze jako akcja w tle F9. Obecny formularz korzysta z niej od razu | 2C | `feature/F1-publikacja` |
| **K2** | nowe wystawianie: import, wersje robocze, karta, wynik, nowy kolor, usunięcie starych ekranów | 3A | `feature/F1-wystawianie` |

Każda sekcja ma podsekcje „K1” i „K2”. Czytasz części wspólne i swoją. Prompty startowe są w §11.

Stan na 2026-12-15: spec i makieta D zaakceptowane, kodu brak. Ścieżki sprawdzono na `main` z F9.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. wygląd i układ: [makieta D](mockup/wystawianie-d.html) i [plan-d.md](plan-d.md). Wygląd bloku akcji: gotowy `ActionBlock` z F9,
3. struktura kodu: `docs/architecture.md`, `docs/testing.md`, potem kod w `main`,
4. podział pracy: ten plik.

Warianty A, B i C są odrzucone. [przeglad-logiki.md](przeglad-logiki.md) opisuje stary kod z numerami linii. Decyzje z niego są już w spec.

**Skróty kryteriów:** „kryt. K1–K36” to kryteria ze spec §12. Samo „K1” i „K2” to części wdrożenia.

## 1. Warunki startu

Niespełniony warunek = stop i informacja dla użytkownika, chyba że tabela mówi inaczej.

### K1

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | F9 i ten plik są w lokalnym `main` | istnieje `src/server/background-actions/`, spec ma status „gotowa do implementacji” |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | Nikt inny nie zmienia plików z §5 K1 | `git worktree list`, gałęzie etapu 2. F7 i F0 dopisują się tylko do plików wspólnych z §5 |

### K2

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | K1 jest w lokalnym `main` i przyjęte przez użytkownika | operacja `offers.publish` w `src/modules/background-actions/server/operations.ts` |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | F0 jest w `main`. Bez tego K2 może ruszyć, ale F2–F5 nie | jest `AiProposalBar`. Gdy go brak, powiedz o tym i pracuj dalej |
| 4 | Nikt inny nie zmienia plików z §5 K2 | `git worktree list`. F1b i F2–F5 wychodzą z tej gałęzi, więc to nie konflikt |

**Panel nie otworzy się bez połączenia z Allegro.** Na stacku z własną bazą daje je `scripts/dev-stack.sh allegro-token`, kopia tokenu na kilka godzin. Odnów ją przed V1 i odbiorem.

## 2. Pytania na start

Brak, dla obu części. Decyzje są w spec §5. Nowe pytania tylko w przypadkach z §9.

Rzeczy techniczne do sprawdzenia w fali 0 nie są pytaniami do użytkownika. Wynik trafia do `tech-notes.md` w tym katalogu.

## 3. Warianty zrównoleglenia

Bez godzin, bo nie mamy pomiaru. Porównanie względne.

### K1

| | A. Jeden agent po kolei | B. Podstawy, potem dwóch (rekomendowany) | C. Czterech agentów |
|---|---|---|---|
| Podział | – | tworzenie oferty i operacja; osobno edycja po wystawieniu z formularzem | osobno przygotowanie, operacja, edycja, formularz |
| Konflikty | brak | małe: styk to `createMissingSizeOffer` z fali 0 | duże: przygotowanie, operacja i blokady to jedna reguła „nie twórz drugi raz” |
| Czas | najdłuższy | **średni** | jak B, bo ciężkie testy i tak idą po kolei |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** sedno (kiedy wolno utworzyć ofertę) powstaje w fali 0 u jednego agenta. Reszta tylko z niego korzysta.

### K2

| | A. Dwóch agentów | B. Podstawy, potem czterech (rekomendowany) | C. Osobny agent na każdy etap karty |
|---|---|---|---|
| Podział | serwer, interfejs | serwer wersji roboczych; import; lista, karta i dwa etapy; trzy etapy tekstowe | 8 agentów |
| Konflikty | małe | małe: każdy etap to osobny komponent z fali 0 | duże: wspólne pola, braki i autozapis zmieniają wszyscy naraz |
| Czas | najdłuższy, F2–F5 czekają na całą kartę | **najkrótszy do startu F1b i F2–F5** | nie krótszy, dochodzi scalanie |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** F1b czeka tylko na schemat zdjęć (fala 0), a F2 i F3 na etapy karty (fala 1). Każda godzina zysku w tych falach skraca cały etap 3.

## 4. Przebieg

### Wspólne zasady

**Modele** według [wdrozenie.md](../../wdrozenie.md) §2: kod pisze Sonnet 5.5, resztę Opus 5.5. Wyjątki są uzasadnione w tabelach ról.

**Gałęzie.** Agenci pracują na `<gałąź części>-<symbol>`, każdy w osobnym worktree, z gałęzi części **po scaleniu poprzedniej fali**. Bez push i PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny>`. Sloty przydziela orkiestrator, domyślnie 10–13. W nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady.
- Agent uruchamia `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` i E2E tylko koordynator.
- **Jeden** dev-stack na część, z własną bazą (`scripts/dev-stack.sh up --own-db`). Wszystkich stacków naraz najwyżej dwa. Przed `up` sprawdź, co działa, i nie zatrzymuj cudzych bez pytania.
- E2E czyści bazę `e2e-*` i Redis stacka, więc uruchamiaj je przed przygotowaniem danych do odbioru.

**Testy.** Mało, tylko z `docs/testing.md`: pieniądze, stan, dostęp, duplikaty. Bez testów komponentów i bez GitHub Actions.

### K1

```
Fala 0   A1 podstawy i sandbox     1 agent, potem review kontraktu (R1)
Fala 1   P1 publikacja          ┐  2 agentów równolegle
         E1 edycja i formularz  ┘
Fala 2   scalenie                  koordynator
         R1 serwer                 1 recenzent, poprawki: autor
         V1 sprawdzenie            1 agent, sandbox
Fala 3   odbiór                    użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, V1 | Opus 5.5 | – |
| A1, P1 | Opus 5.5 | wyjątek: błąd znaczy podwójne oferty albo utracone identyfikatory na żywym koncie |
| E1 | Sonnet 5.5 | korzysta z gotowej operacji |

### K2

```
Fala 0   A1 podstawy                        1 agent, potem review kontraktu (R1)
         ── stąd może wyjść F1b ──
Fala 1   S1 wersje robocze  I1 import    ┐  4 agentów równolegle
         C1 lista, karta, etapy 1–2      │
         C2 etapy 3–5 bez AI             ┘
         scalenie                           koordynator
         ── stąd F2 i F3, potem F4 i F5 ──
Fala 2   W1 wystawienie i wynik  P1 reszta  2 agentów równolegle
Fala 3   scalenie, także F1b i F2–F5        koordynator
         R1 serwer, R2 interfejs            2 recenzentów równolegle
         V1 sprawdzenie                     1 agent
Fala 4   odbiór całego wystawiania          użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, R2, V1 | Opus 5.5 | – |
| A1, S1 | Opus 5.5 | wyjątek: kontrakt, od którego zależy pięć innych wątków, oraz blokada, `revision` i publikacja. Błąd gubi czyjąś pracę |
| W1 | Opus 5.5 | wyjątek: poprawki po części udanych ofert zmieniają żywe oferty |
| I1, C1, C2, P1 | Sonnet 5.5 | – |

**Odbiór jest jeden, dla K2, F1b i F2–F5 razem** (decyzja użytkownika z 2026-12-14). Koordynator K2 jest właścicielem całej gałęzi i jako jedyny do niej scala. Scalenie do `main` też jest jedno.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym, zgłasza ją koordynatorowi.

### K1

K1 jest właścicielem całego `src/modules/offers` i istniejących plików w `src/integrations/allegro`. Pliki wspólne z innymi wątkami, tylko dopisanie własnej linii: `src/modules/background-actions/server/operations.ts`, `docs/architecture.md`, `docs/NOTES.md`.

**A1, podstawy**

1. **`signal` w kliencie Allegro.** `AllegroRequest` w `src/integrations/allegro/client.ts` dostaje opcjonalny `signal`, łączony z limitem czasu (`AbortSignal.any`). Przerwanie daje ten sam `AllegroError` ze statusem 0 co brak odpowiedzi. Pobranie tokenu przed żądaniem nie może wysłać żądania po przerwaniu: sprawdź `signal` po nim. Przekazują go dalej `createAllegroOffer`, `getAllegroOffer`, `patchAllegroOffer`, odczyty używane w budowaniu oferty i wysyłka do Merchant Center. Bez `signal` nic się nie zmienia. F7 obchodzi ten brak u siebie. Jego kodu nie ruszaj, dopisz notatkę w `docs/NOTES.md`, że obejście można usunąć.
2. **Test porównawczy przed zmianami** (kryt. K24): zapisany wzorzec żądania do Allegro i dokumentów `products` i `offers` z obecnego `postOffer` dla modelu z dwoma kolorami. Dozwolone różnice są tylko z §7 spec.
3. Odczyt `findAllegroOfferByExternalId` (`GET /sale/offers?external.id=…`) w `server/allegro/offers.ts`.
4. Czysta funkcja `findPublicationProblems` (§6), używana przez formularz i serwer. Test tabelą przypadków.
5. `createMissingSizeOffer` (§6) w `server/allegro/sizeOffers.ts` z testami int: dwa równoległe wywołania, przerwanie po utworzeniu, a przed zapisem identyfikatora, stan zmieniony w trakcie.
6. Otypowane, puste `prepareModelOffers`, `startModelPublication`, `modelPublication`.
7. **Sprawdzenia na sandboxie**, wynik w `tech-notes.md`:
   - czy równoległe tworzenie rozmiarów jednego koloru tworzy kilka produktów w katalogu. Jeśli tak: najpierw pierwszy rozmiar koloru, reszta zgłasza `RetryableError` do jego powstania. Bez zmiany silnika,
   - po jakim czasie `external.id` znajduje świeżą ofertę. Jeśli z opóźnieniem, `verify` odpowiada „nie wiadomo”, a nie „nie wykonano”, przez ten czas od próby,
   - ścieżki pola w odmowach Allegro (`errors[].path`) dla mapy „Popraw”.

**P1, publikacja:** `server/post-offer.ts` zastąpiony przez `server/publication/*` (przygotowanie, zlecenie, operacja, mapa błędów), rejestr operacji, dopisek w silniku F9 (§6, `resolveReplacedAction`), testy int operacji.

**E1, edycja i formularz:**
- `updateSizeOffers`, `setAvailability` i `editOffer`: brakującą ofertę tworzy wspólna operacja. Rozmiar ze stanem 0 nie dostaje oferty ani ostrzeżenia. Gdy rozmiar właśnie powstaje w publikacji: ostrzeżenie „Oferta tego rozmiaru właśnie powstaje”, stan i tak się zapisuje.
- `changePrices` zapisuje cenę rozmiaru bez oferty, bez ostrzeżenia (N8). Osobna cena rozmiaru nie może się nadpisać przy tworzeniu oferty.
- `PostOfferForm`: przyjmuje 0, sprawdza `findPublicationProblems`, po „Wystaw” wraca na listę z komunikatem i linkiem do „Akcji w tle”. Identyfikator akcji nadaje przeglądarka, raz na otwarcie formularza.
- Zwroty (`changeItemStock`) bez zmian (Q4).
- Istniejące testy z `tests/{int,unit,sandbox}` i sterowniki `tests/drivers/{offers,allegro,fakeServices}.ts`: zmiana oczekiwań tylko tam, gdzie spec zmienia zachowanie, z powodem w opisie commita.

### K2

| Skrót | Katalog | Co zawiera |
|---|---|---|
| `drafts/` | `src/modules/drafts/` | importy, wersje robocze, zdjęcia, karta. Stoi **nad** `offers` i `catalog`: importuje ich `server/service` i `server/queries`, nigdy odwrotnie |
| strony | `src/app/admin-panel/drafts/` | lista, `import/[id]`, `[id]`. Bez logiki |

**A1, podstawy**

1. `drafts/schemas.ts` według szkicu ze spec §9. Pole `merchantTitle` istnieje tylko po ręcznej zmianie, jego brak znaczy „taki jak tytuł oferty”.
2. `drafts/stages.ts`: braki i „Gotowe” każdego etapu, czyste funkcje wspólne dla interfejsu i serwera, z testem tabelą. Grupowanie po czasie, rozpoznanie modelu (`modelKey`) i nazwa wariantu też jako czyste funkcje.
3. Otypowane sygnatury usług i akcji (§6), puste.
4. **Miejsca na etapy:** `drafts/components/stages/{Photos,Basics,Parameters,Titles,Description,Publish}Stage.tsx` ze wspólnymi propsami, hook autozapisu, pasek „Gotowe” z brakami i pusta szyna karty. W Parametrach, Tytule, Opisie i Zdjęciach nazwane miejsce na AI. Bez F2–F5 nie rysuje nic.
5. Strony, wpis „Wystawianie” w `AppSidebar.tsx`, reguły importów w `biome.json`, opis modułu w `docs/architecture.md`, dane przykładowe dla wszystkich stanów makiety (poza produkcją).
6. Kolekcje, ścieżki Storage i blokada. **Wysyłka z przeglądarki:** podpisany adres zapisu i CORS sprawdzone naprawdę, na zasobniku dev. Obecną konfigurację CORS zapisz przed zmianą.

Koniec fali: R1 przyjął kontrakt. Koordynator daje znać orkiestratorowi, że F1b może ruszyć.

**Fala 1**

| Agent | Zakres | Pliki |
|---|---|---|
| **S1** wersje robocze | autozapis, `revision`, blokada, zatwierdzanie importu w transakcji po `modelKey`, istniejący model (spec §3), odkładanie koloru, usuwanie ze zdjęciami | `drafts/server/*` bez `uploads.ts` (I1) oraz `publish.ts` i `fix.ts` (W1), testy int |
| **I1** import | wgrywanie, miniatury i czas z EXIF w przeglądarce (własny krótki odczyt, bez zależności), układanie, scalanie, cofanie, okno zatwierdzenia | `drafts/components/import/*`, `drafts/client/*`, `drafts/server/uploads.ts` |
| **C1** lista i karta | lista, kolumna otwartych modeli (`localStorage`), szyna karty, etapy Zdjęcia i Dane podstawowe, okno tabeli rozmiarów | `drafts/components/{list,card}/*`, `stages/{Photos,Basics}Stage.tsx`. W `catalog` tylko tworzenie tabeli jako jedna operacja z Allegro |
| **C2** etapy tekstowe | Parametry (z producentem, cechami i inną informacją), Tytuł, Opis z układami i importem z innego modelu. Bez AI | `stages/{Parameters,Titles,Description}Stage.tsx` i ich podkatalogi |

- Pola parametrów, edytor opisu i zmiana kolejności zdjęć istnieją w `catalog/components`. Użyj ich albo wydziel z nich wspólną część. Nie kopiuj.
- Etap Tytuł odwzorowuje zachowanie `TitlesField` i `MerchantCenterField` (spec §2).

**Gdy w tle pracują F1b i F2–F5:**

| Wątek | Start | Jego pliki | Czego nie zmienia |
|---|---|---|---|
| F1b | po fali 0, ekran po fali 1. Przedtem koordynator K2 potwierdza ustalenia z [F1b](../F1b-usuwanie-tla/implementation.md) §6 „Od F1 K2” | `services/cutout`, `src/integrations/cutout` i pliki `cutout` w module `drafts`, operacja F9, zapis wersji w `draftPhotos` przez usługę z §6 | schemat, import, etap Zdjęcia poza miejscem na stan obróbki |
| F2, F3 | po fali 1, F0 w `main` | `stages/ParametersStage.tsx` i `stages/TitlesStage.tsx` z podkatalogami, zadania AI, prompty | szyna karty, schemat, braki etapów |
| F4, F5 | po scaleniu F2 albo F3 | `stages/DescriptionStage.tsx` i miejsce na AI w `PhotosStage.tsx` | jak wyżej |

Po fali 1 właścicielem pliku etapu jest wątek, który go rozwija. Błąd w nim zgłoszony w fali 2 poprawia ten wątek, a nie W1 ani P1. Zmianę schematu albo braków robi koordynator K2 i od razu scala, bo czekają na nią inni.

**Fala 2**

| Agent | Zakres | Pliki |
|---|---|---|
| **W1** wystawienie i wynik | `publishDraft`, `saveFix` i `closeDraft`, wystawienie nowego i odłożonego koloru, etap Wystawienie, ekran wyniku z `ActionBlock`, tryb poprawki jednego pola, „Wznów publikację”, `onFinished` | `stages/PublishStage.tsx`, `drafts/components/result/*`, `drafts/server/{publish,fix}.ts` |
| **P1** reszta | „Brak oferty Allegro” z „Ponów” na liście ofert, domyślny kolor w sklepie, pobieranie surowych zdjęć, licznik „Wersje robocze”, usunięcie starych ekranów | niżej |

Pliki P1: `OffersDataTable`, strona produktu w sklepie, `products/images/[id]`, `PhotosDownloadButton`, `src/modules/stats` z `src/app/admin-panel/page.tsx`, stare ekrany.

**Usuwane stare ekrany:** `create-products/*` **oprócz** `product-data/[id]` (szczegóły produktu, linkują do nich listy), `offers/create/[id]`, `ProductStageTable`, `ProductCreateForm`, `PostOfferForm` i jego pola używane tylko tam, `createOfferDraft` oraz akcje zmiany etapu i usuwania używane tylko przez nie. Zanim coś usuniesz, sprawdź każde użycie. Formularze, z których korzysta też edycja wystawionego produktu (`CreateProductsPhotosForm`, `EditProductParametersForm`, `EditProductDescriptionForm`), zostają, bez gałęzi dla tworzenia.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, właściwe sekcje `docs/NOTES.md`, `spec.md`, ten plik, `tech-notes.md`, a dla interfejsu makietę D z CSS i JS oraz `plan-d.md`), kryteria z §6, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy może doprecyzować A1, znaczenia nie zmienia.

### K1

| Kontrakt | Zawartość |
|---|---|
| `findPublicationProblems(data)` | lista `{ field, message }`: dwa kolory o tej samej nazwie, brak zdjęć koloru, numer zdjęcia w opisie spoza zakresu, żaden rozmiar ze stanem większym niż 0, rozmiar bez liczby, tabela pusta albo bez `allegroId`, tytuł za długi z najdłuższym rozmiarem albo krótszy niż 3 słowa, brak warunków sprzedaży |
| `prepareModelOffers(actor, input)` | zapisuje po jednym dokumencie `offers` na kolor, z dostępnością **tego koloru**. Identyfikatory i SKU można podać. Inaczej nadaje je raz i używa tych już zapisanych. Powtórzenie daje to samo (kryt. K35) |
| `startModelPublication(actor, { actionId, productId, draftId? })` | sprawdza problemy, tworzy akcję `offers.publish`, zwraca `warnings` (np. zamiana producenta). Gdy poprzednia akcja tego modelu jest nieudana, oznacza ją jako załatwioną dopiero po udanym utworzeniu nowej |
| `modelPublication` | `type: "offers.publish"`, `label: "Wystawianie"`, `itemNoun` oferta, `parallelism` 4, `settings { productId, draftId? }`. Tytuł „Wystawianie: Marka Kod”, grupy = kolory |
| Elementy | `{offerId}:{size}` dla stanu większego niż 0 i `{offerId}:gmc` na kolor, gdy Merchant Center jest włączony. Elementy zawsze tylko brakujące |
| `createMissingSizeOffer(offerId, size, { signal, lockOwner })` | jedyne miejsce, które tworzy ofertę rozmiaru, kolejność niżej |
| `resolveReplacedAction(actionId, by)` | w `src/server/background-actions/service.ts`, nad istniejącym `markActionResolved`. Jedyna zmiana w silniku F9 |

**Kolejność w `createMissingSizeOffer`:**

1. blokada Redis `offer-create:{offerId}:{size}` (NX, 5 min) z nazwą właściciela: akcja i element albo losowa przy edycji. Zajęta przez kogoś innego = `RetryableError`. Ten sam element może wejść ponownie, bo silnik wcześniej wywołał `verify`,
2. świeży odczyt oferty. Jest identyfikator: wyrównanie stanu i ceny, gotowe. Przy stanie 0 oferta nie powstaje, ale szukanie z kroku 3 i tak się odbywa, bo przerwana próba mogła zostawić aktywną ofertę,
3. **zawsze** szukanie po `external.id`, bo o przerwanej próbie z innej akcji albo edycji nic nie wiemy. Znaleziona i niezakończona = podłączenie razem z wysłaniem aktualnego stanu i ceny rozmiaru. Zakończone oferty się pomija. Nieudany odczyt = `RetryableError`, niczego nie tworzymy,
4. utworzenie z ceną tego rozmiaru, VAT i fakturą (`SALE_TERMS`), tak samo w publikacji i po zmianie stanu,
5. zapis samego pola `allegroOffersIds.AL1.<rozmiar>` przez `FieldPath`, bo rozmiar może zawierać myślnik,
6. ponowny odczyt stanu. Zmienił się w trakcie: poprawka na Allegro,
7. zwolnienie blokady, tylko własnej. Po nieznanym wyniku blokada zostaje do końca TTL.

Gdy zapis identyfikatora się nie uda, wynik jest **nieznany**, a nie nieudany: oferta już istnieje.

Po pierwszej udanej ofercie jeden zapis ustawia w produkcie `offersIds` i `SKU` **wszystkich** kolorów i `creationStage: "done"`. Powtórzenie nic nie zmienia. Element Merchant Center przed tym zapisem zgłasza `RetryableError` z powodem „Modelu nie ma jeszcze w sklepie”.

**Mapa błędów:** tabela w spec §10. Dodatkowo:
- `AllegroError` o statusie 0, 5xx i przerwanie przez `signal` rzuć dalej bez zmiany, silnik uzna je za nieznane,
- przy 4xx w `reason` idzie tekst dla użytkownika z Allegro, a `fix` wynika ze ścieżki pola,
- `confirmManually`: numer oferty, 10–11 cyfr. Serwer czyta ofertę i porównuje `external.id`.

**Miejsca „Popraw” w K1** to obecne ekrany: `/admin-panel/products/{images,parameters,description}/[id]`, `/admin-panel/offers/[offerId]`, `/admin-panel/sizing-tables/[id]`. Adres powstaje w jednej funkcji z `fix.key`, bo K2 podmieni go na kartę, gdy akcja ma `draftId`.

| Agent | Kryteria ze spec §12 |
|---|---|
| A1 | K24, K33 |
| P1 | K17 (serwer), K21, K22, K23, K25, K26 bez wersji roboczej, K35 |
| E1 | K28 (tworzenie oferty i zachowany stan) |

### K2

| Kontrakt | Zawartość |
|---|---|
| `saveDraftStage(actor, { draftId, revision, stage, data })` | zapisuje pola jednego etapu, zwraca nową `revision`. Odmowy: model edytuje ktoś inny, starsza `revision`, trwa publikacja |
| `setStageDone`, `lockDraft`, `unlockDraft` | „Gotowe” sprawdza serwer tą samą funkcją braków co ekran |
| `approveImport(actor, { importId, revision, cards })` | transakcja po `modelKey`. Gdy w międzyczasie powstał taki model, odmowa z propozycją dołączenia (kryt. K6) |
| `postponeColor`, `deleteDraft`, `deleteImport` | według spec §2 i §3 |
| `addPhotoVersion(photoId, version)` i stan obróbki | **jedyny** zapis wersji zdjęcia. Używają go F1b, F5 i „Podmień plikiem” |
| `requestCutout(photoIds)` | miejsce wpięcia F1b, wołane po każdym wgraniu. Do scalenia F1b oznacza zdjęcia jako gotowe z wersją surową |
| Propsy etapu | wersja robocza, `save(data)` zwracające obietnicę, na której koniec da się poczekać (F2, F3), `disabled`, `only` (pole odblokowane w trybie poprawki), braki z identyfikatorem pola |
| Miejsce na AI | komponent z F2–F5 dostaje wersję roboczą i `save`. Do zapisu trafia tylko zaakceptowany wynik (kryt. K20). Strona karty czyta `getProposals` (`src/modules/ai/server/queries.ts`) dla kluczy pól i podaje etapom stan propozycji w propsach, inaczej pasek AI po odświeżeniu nie zna stanu (F2–F5) |
| `publishDraft(actor, { draftId, actionId })` | braki → identyfikatory i SKU w `publication` → kopia zdjęć → `products` i `offers` przez usługi `catalog` i `offers` → `startModelPublication`. Każdy krok powtarzalny |
| `saveFix(actor, { draftId, field, data })` | przed pierwszą udaną ofertą zmienia wersję roboczą i dokumenty. Po niej tylko błędne pole: wspólne dane przez `saveProductPhotos`, `saveProductDescription`, `saveProductParameters` i zapis tabeli, dane koloru przez `editOffer`. Nie powstaje drugi sposób zmiany żywych ofert |
| `closeDraft` | `onFinished` publikacji, podpięte w rejestrze operacji, bo `offers` nie może importować `drafts`. Usuwa wersję roboczą i jej pliki **po** sprawdzeniu, że kopie istnieją. Powtarzalne |

| Agent | Kryteria ze spec §12 |
|---|---|
| A1, S1 | K5, K6, K8, K9, K10, K27 (dane i odmowy serwera) |
| I1 | K1, K2, K3, K4, K33 (błąd w imporcie) |
| C1 | K7, K11, K12, K13 |
| C2 | K14, K15, K16, K17 (ekran), K18, K19, K31, K32 |
| W1 | K26 (znika po sukcesie), K27 (wystawienie), K34, K20 razem z F2–F5 |
| P1 | K28 (lista ofert), K29, K30, K36 |

## 7. Scalenie, review, odbiór

Po każdej scalonej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check` i E2E. Nie może zostać żadne „not implemented”.

### K1

**Scalanie:** P1, potem E1.

**R1 sprawdza:** przerwanie w każdym kroku `createMissingSizeOffer` i przygotowania, dwa kliknięcia, dwie osoby, zmianę stanu w trakcie publikacji, spóźnioną odpowiedź po przerwaniu przez `signal`, sprzedaż pierwszego rozmiaru, gdy reszta się tworzy, zgodność z testem porównawczym, brak surowych odpowiedzi Allegro w logach.

**V1 na sandboxie Allegro:**
- model z dwoma kolorami i jednym rozmiarem 0, wystawiony z obecnego formularza. Tytuły z przedrostkiem `[TEST F1]`, po teście oferty zakończyć,
- wymuszony błąd danych, „Popraw” i „Ponów”. Zamknięcie karty w trakcie. Restart kontenera aplikacji w trakcie: liczba ofert na koncie równa liczbie rozmiarów ze stanem,
- zmiana stanu z 0 na 3: jedna nowa oferta z VAT i fakturą,
- ceny, dostępność i edycja oferty wystawionej wcześniej działają jak przedtem.

Ograniczenia sandboxa: oferty zostają nieaktywne. Synchronizacji ofert **nie uruchamiaj**, potrafi wyzerować stany (`docs/NOTES.md`).

**Odbiór:** użytkownik wystawia model ze starego formularza i patrzy na „Akcje w tle”.

**W commicie scalenia** (po akceptacji) w `docs/NOTES.md`: usuń notatki „Nowe oferty rozmiarów nie mają faktury VAT” i „Wystawianie wielu wariantów to jedno długie żądanie”, skróć „Edycja oferty nadpisuje osobne ceny rozmiarów” o część dotyczącą tworzenia oferty. Zostają „Panel nie wie o nieudanej aktywacji oferty” i „Awaria Redis może dać modelowi SKU innego modelu”. Opis operacji w `docs/architecture.md`.

### K2

**Scalanie:** fala 1 w kolejności S1, C1, C2, I1. Fala 2: W1, P1. F1b i F2–F5 w kolejności gotowości, każda po własnym review.

**R1 (serwer):** dwie osoby i dwa okna, zapis wysłany wprost na serwer, zatwierdzenie tego samego modelu naraz, przerwanie w każdym kroku `publishDraft` i `closeDraft`, usunięcie w trakcie publikacji, dostęp do plików wersji roboczych, niezaakceptowana propozycja AI w ofercie, poprawka po części udanych ofert.

**R2 (interfejs):** zgodność z makietą D i tekstami, klawiatura i fokus, błąd zapisu bez utraty wpisanych danych, 50 zdjęć naraz, 30 wersji roboczych na liście.

**V1:** każdy stan z przełącznika „Stan” makiety, 1280 i 1440 px, oba motywy. Pełna ścieżka od zdjęć do ofert na sandboxie, nowy kolor wystawionego modelu, odłożony kolor, akcesorium w edycji po usunięciu starych ekranów (kryt. K30).

**Odbiór:** użytkownik przechodzi prawdziwą sesję zdjęć. Progi podziału (3 minuty przerwy, 0,18 różnicy wyglądu) ustalone 2026-12-18 na trzech sesjach właściciela, spec §2 krok 3.

### Przekazanie do odbioru (K1 i K2)

Użytkownik loguje się przez Google. We własnej bazie konto powstaje bez uprawnień, więc koordynator prosi o zalogowanie się, a potem ustawia `role: "VERIFIED"` w bazie `e2e-*`.

Jedna wiadomość: adres dev-stacka, przygotowane dane i lista do przeklikania, tabela kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, drobne decyzje, ryzyka, lista z §8. Do `main` scala się dopiero po akceptacji, przez orkiestratora.

## 8. Uruchomienie (robi użytkownik, osobna decyzja)

**K1:** nic poza zwykłym wdrożeniem. Publikacja rozpoczęta starym kodem w chwili wdrożenia może się przerwać, więc wdrażaj, gdy nikt nie wystawia.

**K2:**
1. CORS na produkcyjnym zasobniku Storage według `tech-notes.md`. Bez tego nie wgra się żadne zdjęcie.
2. Sprawdzić, że w starym panelu nie ma modeli w trakcie wystawiania. Migracji nie ma, a ich ekrany znikają (P12).
3. Powiedzieć zespołowi, że nowych akcesoriów nie da się na razie wystawić w panelu.
4. Usuwanie tła: jednorazowa konfiguracja z [F1b](../F1b-usuwanie-tla/implementation.md) §8 **przed** pushem, inaczej nowa wersja sklepu nie wystartuje. Wymagania kluczy AI opisują ich własne plany.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne i projekt `kama-obuwie-prod`, push, PR i wdrożenie, scalenie do `main` bez akceptacji, zapis do wspólnej bazy dev, operacje masowe na sandboxie i cudze oferty na nim, synchronizacja ofert, nowe zależności, zmiana kształtu `products` i `offers`, wyłączanie testów przez `skip`, `any`, rozszerzanie zakresu. Repozytorium jest publiczne: znalezioną lukę w bezpieczeństwie produkcji zgłoś użytkownikowi, nie opisuj jej w plikach.

**Nie należą do F1:** kolizja SKU przy awarii Redis (Q7), śledzenie aktywacji ofert (Q2), zwroty (Q4), błędy synchronizacji, wystawianie akcesoriów, filtr „mój etap”.

**Koordynator pyta użytkownika, gdy:** spec i makieta są sprzeczne, Allegro działa inaczej, niż zakłada spec, i widać to w przepływie, trzeba zmienić dane istniejących produktów albo ofert, kryterium nie da się spełnić. Pytania zbiera i zadaje razem. Decyzje trafiają do spec §5.

## 10. Po przerwaniu pracy

Koordynator prowadzi w tym katalogu `progress-k1.md` albo `progress-k2.md` na gałęzi swojej części: stan każdego agenta, gałąź, ostatni commit, otwarte pytania, a w K2 także stan F1b i F2–F5. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`, `tech-notes.md` zostaje.

## 11. Prompty

### K1

```text
Wdróż pierwszą część funkcji F1 (K1): publikację modelu na serwerze jako akcję w tle F9.

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md oraz
docs/new-version/features/F1-wystawianie/implementation.md (części wspólne i „K1”) i spec.md
(§4, §5, §7, §10, §12). Opis akcji w tle jest w docs/architecture.md.

Najpierw sprawdź warunki z §1 K1. Jeśli któryś nie jest spełniony, zatrzymaj się i napisz,
czego brakuje.

Potem pracuj dokładnie według implementation.md, wariant B: A1, potem równolegle P1 i E1,
recenzent i sprawdzenie na sandboxie. Nowego interfejsu nie budujesz, to część K2.

Zgadzam się na:
- subagentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F1-publikacja*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro
  (scripts/dev-stack.sh allegro-token),
- tworzenie i kończenie pojedynczych ofert testowych „[TEST F1]” na sandboxie Allegro.

Nie zgadzam się na push, wdrożenie, scalenie do main bez mojej akceptacji, synchronizację
ofert ani operacje masowe na wspólnej bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie do odbioru” w §7.
```

### K2

```text
Wdróż drugą część funkcji F1 (K2): nowe wystawianie od importu zdjęć do wyniku publikacji.

Jesteś koordynatorem i właścicielem gałęzi feature/F1-wystawianie. Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §5 (etap 3) oraz
docs/new-version/features/F1-wystawianie/implementation.md (części wspólne i „K2”), spec.md,
plan-d.md i tech-notes.md. Zaakceptowana makieta: mockup/wystawianie-d.html w tym katalogu.

Najpierw sprawdź warunki z §1 K2. Jeśli któryś nie jest spełniony, zatrzymaj się i napisz,
czego brakuje.

Potem pracuj dokładnie według implementation.md, wariant B. Po fali 0 daj znać orkiestratorowi,
że może ruszyć F1b, a po fali 1, że mogą ruszyć F2 i F3. Ich gałęzie scalasz Ty.

Zgadzam się na:
- subagentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F1-wystawianie*, także gałęzi F1b i F2–F5,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro
  (scripts/dev-stack.sh allegro-token),
- ustawienie CORS na zasobniku Storage projektu dev, po zapisaniu obecnej konfiguracji,
- tworzenie i kończenie pojedynczych ofert testowych „[TEST F1]” na sandboxie Allegro.

Nie zgadzam się na push, wdrożenie, scalenie do main bez mojej akceptacji, synchronizację
ofert, zmiany w projekcie produkcyjnym ani operacje masowe na wspólnej bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie do odbioru” w §7, dla całego wystawiania razem z F1b i F2–F5.
```
