# Architektura kodu

Obowiązuje dla każdej zmiany w `src/`. Gdy kod i ten plik się różnią, popraw to, co jest nieprawdziwe, w tym samym commicie.

## Układ

```
src/app/            # trasy: strony, layouty, route handlery. Bez logiki biznesowej
src/modules/<m>/    # catalog, offers, orders, checkout, shipping, returns, stats, storefront, promotions, quantity-discounts, bundles, drafts, background-actions, ai
src/integrations/   # klienci zewnętrznych API: allegro, p24, inpost, gmc, resend, ai, cutout. Nie znają modułów
src/server/         # wspólny kod serwera: sesja i uprawnienia, env, Firestore, Redis, createAction, błędy, silnik akcji w tle, silnik AI
src/components/     # ui (shadcn), admin/ui (przyciski i pola panelu, 32 px, listy i tooltipy w kolorze karty), części wspólne panelu i sklepu, providery
src/hooks, src/lib  # wspólne hooki i czyste funkcje, bez wiedzy o modułach
```

Przeglądarka rozmawia z serwerem trzema kanałami, szczegóły w sekcjach „Zapis” i „Odczyt”:

- **odczyt**: strona jest komponentem serwerowym, sprawdza dostęp i czyta przez `queries`, a formularz dostaje dane w propsach;
- **zapis**: server action z `createAction`, która woła serwis modułu;
- **route handler** w `src/app/api`: tylko gość w sklepie, webhook, OAuth i zadanie QStash. Też woła serwis.

Nie ma publicznego API REST. Każda akcja jest jednak publicznym endpointem POST, dlatego uprawnienia sprawdza serwis, a nie interfejs.

Moduł ma tylko te pliki, których potrzebuje:

| Plik | Rola |
|---|---|
| `schemas.ts` | schematy Zod i typy z nich |
| `actions.ts` | `"use server"`, same akcje przez `createAction` |
| `server/service.ts` | operacje modułu, wejście dla innych modułów |
| `server/queries.ts` | odczyty dla stron i innych modułów |
| `server/*` | reszta kodu serwera, prywatna dla modułu |
| `components/`, `hooks/` | interfejs |
| pozostałe `*.ts` | czyste funkcje, wspólne dla serwera i przeglądarki |

## Kto kogo importuje

`lib`, `server`, `integrations` → `catalog` → `offers` → `orders` → `checkout`, `shipping`, `returns`. Strzałka znaczy: następny może importować poprzednie. `storefront` czyta `catalog` i `offers`. `promotions` (wyróżnienia na Allegro) może czytać `catalog`, `offers` i `orders`, a importuje go tylko `background-actions`. Tak samo `quantity-discounts` (rabaty ilościowe na Allegro). `bundles` (zestawy obuwia na Allegro) czyta tylko `catalog` i `offers`, a importuje go tylko `background-actions`. Przypisanie ofert Allegro do naszych ofert i rozmiarów, wspólne dla `promotions` i `bundles`, to `linkAllegroOffers` w serwisie `offers`. `drafts` (nowe wystawianie) stoi nad `catalog` i `offers`, więc one nigdy nie importują `drafts`.

- Reguła dotyczy kodu serwera i schematów. Komponent może użyć akcji, schematów, hooków i komponentów innego modułu.
- Z cudzego `server/` wolno importować tylko `service` i `queries`. To samo dotyczy `src/app`.
- Wyjątek: `stats` czyta schematy i zapytania `orders` oraz `returns`, a moduły zamówień i zwrotów wołają serwis `stats`.
- Pilnuje tego Biome (`noRestrictedImports`, `noImportCycles`). Nie wyłączaj reguły, przenieś kod.

### Akcje w tle (F9)

Dwa miejsca, bo zależności idą w jedną stronę:

- `src/server/background-actions` to **silnik**: zapis w Redis (`store.ts`, jedyny kod, który dotyka kluczy `bg:*`), zlecanie, wykonanie elementu, pilnowanie, zgłaszanie awarii zadań automatycznych. Nie zna żadnej funkcji. Moduł zleca akcję przez `service.ts` i rzuca błędy z `errors.ts`, a typy bierze z `types.ts`. `store.ts`, `run-item.ts` i `watchdog.ts` są dostępne tylko dla modułu `background-actions`.
- `src/modules/background-actions` to **rejestr operacji** (`server/operations.ts` importuje operacje z `server/service.ts` funkcji), akcje panelu, odczyty, zakładka i wskaźnik. Jest na samej górze: importuje go tylko `src/app`, a jego komponenty także strony innych funkcji.

**Jak funkcja (F1, F1b, F6, F7) dodaje swoją operację:**

1. Eksportuje `BackgroundOperation` (`src/server/background-actions/types.ts`) ze swojego `server/service.ts` i dopisuje ją do listy `operations` w `src/modules/background-actions/server/operations.ts`. Bez wpisu wiadomości jej typu kończą elementy błędem „Ta operacja nie jest już dostępna.”.
2. Podaje `type`, `label` (filtr „Rodzaj”), `itemNoun` (formy dla 1, 2–4 i 5+, np. `["zamówienie", "zamówienia", "zamówień"]`, domyślnie „element”), `settings` (Zod, ustawienia z chwili zlecenia) i `parallelism` (limit równoległych elementów w jej usłudze).
3. `perform(item, context)` wykonuje jeden element i zwraca wynik (`text`, `href`, opcjonalnie `warning` z tekstem przycisku). Zamówienia i oferty czyta świeżo, nie z ustawień. Błędy rzuca: `DataError(reason, fix)` przy złych danych (od razu „Nieudany”, `fix` to link „Popraw” i klucz miejsca poprawki), `RetryableError(reason)`, gdy na pewno się nie wykonało (np. 429). Każdy inny wyjątek znaczy „nie wiadomo”.
4. **`context.signal` przerywa po 4 min i `perform` musi go przekazać do każdego wywołania HTTP.** Wywołanie, które trwa dalej po przerwaniu, może się wykonać już po tym, jak `verify` następnej próby odpowiedział „niewykonane”, i element wykona się dwa razy. Dłuższą pracę funkcja dzieli na elementy.
5. `verify(item, context)` odpowiada `done` z wynikiem, `not_done` albo `unknown`. Silnik woła go przed próbą, gdy wynik poprzedniej jest nieznany, i po każdym ręcznym ponowieniu.
6. `repeatRisk`, gdy powtórka grozi opłatą lub duplikatem: `text`, `serviceLabel`, `serviceHref(item)` oraz nazwa usługi w odmianach `serviceIn` („w InPost”, do „Sprawdź w InPost…”) i `serviceFrom` („z InPostu”, do „Przepisz numer z InPostu”). Wtedy „nie wiadomo” daje „Wymaga sprawdzenia” zamiast powtórki.
7. Opcjonalnie: `confirmManually` (pole numeru i `confirm`, które sprawdza numer w usłudze), `resolveWarning` (przycisk ostrzeżenia), `onFinished` (krok po udanym końcu całości, bezpieczny przy powtórzeniu). Silnik zajmuje element przed `confirm` i `resolveWarning`, więc drugie kliknięcie dostaje odmowę, a usługa jest wołana raz.
8. Zleca przez `startBackgroundAction(actor, operation, { id, title, items, settings })` z własnej akcji serwera; `id` nadaje przeglądarka. Opcjonalne `href` to strona, która sama pokazuje wynik akcji (np. karta modelu): komunikat na końcu akcji prowadzi wtedy tam, a nie do zakładki. Trwały ślad (np. numer przesyłki, kto wybrał „Nie wykonało się, ponów”, `context.decidedBy`) zapisuje u siebie w Firestore, bo Redis usuwa akcje po 7 dniach.
9. Strona funkcji pokazuje swoje akcje komponentem `ActionBlock` (`components/list/ActionBlock.tsx`) i odpytuje częściej przez `useActionsPageOpen` (`hooks/useBackgroundActions.ts`) z modułu `background-actions`. Elementy w toku sprawdza przez `getActiveItems(type)`.
10. Gdy elementy dochodzą po trochu (zdjęcia jednego importu), woła `addActionItems` z tymi samymi argumentami: zakłada akcję, dopisuje nowe elementy i uruchamia od nowa nieudane, którym nie trzeba decyzji. Tytuł zostaje z pierwszego wywołania. Pominiętych przez „Zatrzymaj” i „Wymaga sprawdzenia” nie rusza.

Wzór: `src/modules/background-actions/server/test-operation.ts`.

**Publikacja modelu (`offers.publish`, F1)** jest w `src/modules/offers/server/publication`. Zleca ją `startModelPublication` (`start.ts`), po przygotowaniu wszystkich kolorów w jednej transakcji (`prepare.ts`).

- Element to oferta Allegro jednego rozmiaru (`{offerId}:{rozmiar}`, tylko stan większy niż 0) albo wpis koloru w Merchant Center (`{offerId}:gmc`, czeka, aż model będzie w sklepie). Po pierwszej udanej ofercie model dostaje `done`. Gdy model nie ma żadnej oferty Allegro i żaden jego rozmiar nie jest już w toku, wpis Merchant Center kończy się od razu błędem danych zamiast ponawiania.
- **Ofertę rozmiaru tworzy tylko `createMissingSizeOffer`** (`server/allegro/sizeOffers.ts`), także przy zmianie stanu z 0. Blokada w Redis i szukanie po `external.id` przed utworzeniem chronią przed duplikatem, gdy próbę przerwano po wysłaniu. Nie twórz ofert inną drogą.
- `external.id` powstaje z **zapisanej** sygnatury i SKU oferty. Raz zapisane nie zmieniają się, także po poprawce kodu producenta, inaczej ponowienie nie znalazłoby istniejącej oferty.
- Po nagłym zatrzymaniu serwera przerwane elementy wznawia dopiero pilnowanie, zwykle po kilkunastu minutach.

### Nowe wystawianie (`drafts`, F1 K2)

Praca w toku nad modelem: import zdjęć (`photoImports`), wersja robocza (`productDrafts`) i jej zdjęcia (`draftPhotos`). Sklep, wyszukiwarka i synchronizacje tych kolekcji nie czytają. `products` i `offers` powstają dopiero przy „Wystaw”.

- **Reguły są czystymi funkcjami, wspólnymi dla karty i serwera:** `stages.ts` (braki etapu, „Gotowe”, limit tytułu), `transitions.ts` (jak zmienia się wersja robocza po zapisie, „Gotowe” i dołączeniu koloru), `importRules.ts` (braki w imporcie i w „Zmień”, czyli kolory; marka i kod są w regułach etapu Dane podstawowe), `publicationState.ts` (kiedy publikacja blokuje zmiany). Nie licz tego drugi raz w komponencie ani w usłudze.
- **Zapis etapu** to zawsze całe dane etapu i `SaveBasis` (`revision`, `saveId`, `lostSaveIds`, `windowId`). Usługa bierze `requireLock`, potem w transakcji pyta `saveVerdict`: odpowiedź mogła zginąć po zapisie, więc sama `revision` nie wystarcza. Zapis ustawia `lastSaveId`. Kto zmienia cudzą wersję roboczą przy okazji innej operacji, usuwa z niej `lastSaveId` albo wpisuje swoje. Kod `CONFLICT` znaczy dla karty „to okno nie może już zapisywać”, więc zwykłe odmowy mają `INVALID`.
- **W przeglądarce** zapisy idą przez `saveQueue.ts`: po kolei, z najnowszą `revision`, a nieudana zmiana zostaje do ponowienia. Każda inna operacja, która zmienia `revision`, idzie przez `run` tej samej kolejki.
- **Etap** to `components/stages/<Etap>Stage.tsx` z propsami `StageProps`. Pole ma `data-field` z identyfikatorem `StageField`, bo prowadzą do niego braki i „Popraw”.
- **Blokada** należy do osoby, ale pamięta okno, które ostatnio jej używało, i tylko ono ją zwalnia.
- **Pliki z przeglądarki** wysyła tylko `client/uploads.ts`, w imporcie i w karcie.
- **Wersję zdjęcia zapisuje tylko `addPhotoVersion`.** Każdy zapis `draftPhotos` ustawia `updatedAt`, bo otwarta karta pokazuje nowszy z dwóch stanów zdjęcia. Pliki leżą w `drafts/{photoId}/`, zawsze bez `makePublic`. Adresy daje `server/storage.ts`.
- **Usuwanie tła (F1b)** to akcja F9 `drafts.cutout` w `server/cutout.ts`: jedna na import albo model, jeden element na zdjęcie. Zleca ją `confirmUploads` przez `requestCutout`, zdjęcia AI ją omijają. Zdjęcie zmienione albo usunięte po błędzie przekaż do `settleCutout`, inaczej błąd zostanie w „Akcjach w tle”.
- **Zanim zdjęcie dostanie inny plik** poza zapisem etapu, zawołaj `preparePhotoChange` (`server/documents.ts`): po „Wystaw”, które nic nie utworzyło, usuwa stare dokumenty, a w trakcie publikacji odmawia.
- **Pole AI** dopisuje swoje klucze do `proposalKeys.ts`, a strona karty podaje etapom stan w propsie `ai`.
- **„Wystaw”** (`server/publish.ts`) najpierw zapisuje w `publication` identyfikatory i SKU, potem kopiuje zdjęcia, tworzy `products` i `offers`, a na końcu uruchamia akcję w tle. Każdy krok można powtórzyć, więc ponowny klik kończy przerwaną próbę. Nadane raz identyfikatory zostają, bo z SKU powstaje `external.id`. Po sukcesie `closeDraft` (`onFinished` akcji) usuwa wersję roboczą i pliki, dopiero gdy istnieją kopie. Po starcie karta przechodzi do następnego otwartego modelu (`nextOpenModel` w `components/card/openModels.ts`, ten sam co „Następny”), a akcja ma `href` do wyniku w karcie (`?stage=publish&action=…`).
- **Po „Wystaw” decyduje `publicationState`.** Gdy nic nie powstało, `products` i `offers` robi się od nowa z wersji roboczej: po „Popraw” od razu (`saveFix`), a zwykła zmiana w karcie usuwa je i unieważnia nieudaną akcję, żeby „Ponów” nie wystawiło starych danych. Od pierwszej oferty wersja robocza jest tylko zapisem: żywe oferty zmieniają wyłącznie usługi `offers`, których używa też panel.
- **„Popraw”** prowadzi na `?stage=…&fix=…`. `offers` nie zna wersji roboczych, więc podaje identyfikator oferty, a strona karty zamienia go na kolor (`fixScopeOf`).
- Stany z makiety na stałych danych: `/admin-panel/dev/drafts`, poza produkcją.

### Usługa `cutout` (F1b)

`services/cutout` to osobna usługa Cloud Run z modelem BEN3: własny `package.json`, obraz i wdrożenie, poza buildem sklepu. Sklep woła ją tylko przez `src/integrations/cutout/client.ts`, z tokenem tożsamości konta aplikacji. Usługa nie ma dostępu do Storage ani Firestore: dostaje dwa podpisane adresy na 15 minut, z jednego czyta zdjęcie, pod drugi zapisuje wynik. Nie zna wersji roboczych ani akcji. Konfiguracja, wdrożenie i cofnięcie: `services/cutout/README.md`. Pomiary: `tech-notes.md` F1b.

### AI (F0)

**Model woła tylko silnik F0.** Pakiet `ai` i `@ai-sdk/*` wolno importować tylko w `src/integrations/ai` i `src/server/ai`, pilnuje tego Biome. Wywołanie z innego miejsca omijałoby budżet i dziennik. Układ jak w akcjach w tle:

- `src/integrations/ai` to klient AI Gateway. Importuje go tylko silnik.
- `src/server/ai` to **silnik**: limity i rezerwacje w Redis, zlecenie, worker, zapis propozycji, dziennik. Nie zna żadnej funkcji. Moduł używa `service.ts` (`requestProposal`, `markProposalAccepted`, `dismissError`), `task.ts` (`defineAiTask`), `untrusted.ts`, `models.ts` oraz `types.ts` i `schemas.ts`. `store.ts`, `limits.ts`, `usage.ts` i `job.ts` są dostępne tylko dla modułu `ai`.
- `src/modules/ai` to **rejestr zadań** (`server/tasks.ts` importuje zadania z `server/service.ts` funkcji), odczyt stanu, pasek i hook. Jest na samej górze: importuje go tylko `src/app`, a jego komponenty i hook także komponenty innych funkcji.

Wynik AI to propozycja: silnik zapisuje go tylko w `aiProposals`. Do danych funkcji trafia wyłącznie przez jej akcję akceptacji, po kliknięciu człowieka.

**Jak funkcja (F2–F5, F10) podłącza swoje pole:**

1. Opisuje wywołanie przez `defineAiTask` w swoim module, eksportuje je ze swojego `server/service.ts` i dopisuje do `src/modules/ai/server/tasks.ts`. Bez wpisu zlecenie kończy się stanem „Błąd”. Model i ceny dopisuje do `AI_MODELS`, po zgodzie właściciela na koszt. Wynik nie może mieć tablicy bezpośrednio w tablicy, bo Firestore jej nie zapisze, a wywołanie będzie już opłacone.
2. Teksty z katalogu i od klientów wkłada do promptu przez `untrusted`. Stałe wejście sprawdza `expectPromptSnapshot` (`tests/support/aiPrompts.ts`), a każda zmiana treści wymaga podbicia `version`. Reguły stałe (`<NAZWA>_FIXED`, zmienia je decyzja właściciela i spec) są w kodzie. Zasady stylu i przykłady zadanie deklaruje w `rules`: obszar „Ustawienia › Zasady AI” i pola z etykietą, opisem i wartością początkową `<NAZWA>_DEFAULT_RULES`; wtedy `system` to funkcja, która dostaje treść pól i wstawia ją pod „Zasady sklepu:” (F12 §7.1). Pole wspólne dla kilku zadań obszaru ma jedną definicję w pliku zadań. Polecenie próbuje się na prawdziwym modelu przez `npm run ai-try -- <zadanie> [--rules <plik.json>]`, na wejściach z `tests/fixtures/ai/examples/<zadanie>.json`.
   Worker czyta `aiRules/{area}` (`loadRules`) tuż przed wywołaniem modelu, bez pamięci podręcznej: brak dokumentu to wartości początkowe i `rulesVersion: 0`, brak pola to jego wartość początkowa, a błąd odczytu kończy zlecenie „Błędem” bez wywołania modelu, nigdy powrotem do treści z kodu. `system` składa tylko `buildTaskMessage`. Szacunek kosztu liczy każde pole jako pełne 6000 znaków, więc nie czyta Firestore. `rulesVersion` trafia do wersji propozycji i dziennika `aiUsage`; treść zasad nie trafia do logów ani dziennika.
3. Akcja generowania czyta dane na serwerze i woła `requestProposal(actor, task, subjectKey, input, fix?)`. Odmowa z powodu limitu to wynik `LIMIT`, a nie błąd.
4. Akcja akceptacji czyta wersję przez `getProposalVersion`, zapisuje wynik u siebie i na końcu woła `markProposalAccepted` z `edited`. To jedyna droga wyniku AI do danych funkcji. Akcja kończy się `refresh()` z `next/cache`, inaczej po „Wstecz” pole pokaże treść sprzed akceptacji.
5. Strona czyta stan przez `getProposals` i przekazuje go do `useAiProposal`, a treść propozycji i przycisk akceptacji rysuje w `children` paska `AiProposalBar`. Gdy to samo miejsce zmienia pole (np. tytuł innego koloru), daj paskowi i treści `key={subjectKey}`. Po akceptacji wywołaj `refresh()` z hooka. Na czas zapisu przycisk akceptacji dostaje `aria-disabled`, a nie `disabled`, bo straciłby fokus.
6. „Anuluj” przy błędzie to akcja funkcji, która sprawdza, że klucz należy do niej, i woła `dismissError`. Pole wraca do swoich wersji, bez wersji do „Brak”. W innym stanie nic się nie zmienia.
7. `onResult` jest pomocą, a nie gwarancją: nie zostanie wywołane, gdy worker zginie.

Wzór: `src/modules/ai/tasks/test-task.ts`, `server/service.ts` i `components/DemoFields.tsx`.

## Zapis: jedna czynność użytkownika = jedna akcja

Wzór: `src/modules/orders/actions.ts`, `server/service.ts`, `hooks/useOrderActions.ts`.

1. Komponent woła akcję przez `useRunAction`, które pokazuje błąd. `useSaveAction` pokazuje też ostrzeżenia.
2. `createAction(nazwa, schemat, run)` sprawdza sesję, potem kształt wejścia, i zamienia `AppError` na wynik. Akcja tylko woła serwis i odświeża widok.
3. Funkcja serwisu ma `actor` jako pierwszy argument i `authorize(actor, "panel.access")` w pierwszej linii. Kilka funkcji świadomie tego nie robi, bo woła je gość albo import zamówień. Mówi o tym ich komentarz i nie wolno eksportować ich z pliku `"use server"`.
4. Serwis czyta bieżący stan z bazy. Cen, kwot i uprawnień nie bierze z przeglądarki.
5. Kolejność: walidacja → zapis → skutki uboczne (Allegro, GMC, e-mail). Skutek, który się nie uda po zapisie, wraca w `warnings` jako gotowe polskie zdanie, a nie jako błąd. Przy pieniądzach i płatnych przesyłkach odwrotnie: najpierw rezerwacja, potem usługa, wzór w `returns/server/service.ts`.
6. Oczekiwana odmowa to `AppError` z polskim komunikatem dla użytkownika. Resztę loguje `logError`. Nie loguj całego obiektu błędu.

Route handler powstaje tylko dla: gościa w sklepie, webhooka, OAuth i zadania QStash. Panel używa akcji. Jedyny wyjątek to odczyt w punkcie niżej.

Błąd w route handlerze zamienia `toErrorResponse` (`src/server/api-response.ts`): ciało `{ message }`, status z kodu `AppError`, reszta to log i 500. Trasy zadań QStash tego nie robią: odpowiadają zawsze 500, żeby QStash ponowił zadanie.

### Returns from the store (F8)

- **A guest without an account** proves an order with its number and e-mail, or with a link from an e-mail. `openSession` (`returns/server/session.ts`) then keeps the allowed order ids in Redis under a cookie. Queries and services of the form take orders only from `readSession`, and `server/customer-view.ts` picks every field that leaves the server.
- **Change a store return only with `changeReturn`** (`returns/server/return-document.ts`): one transaction, the allowed changes of status from `returns/status.ts`, and the history. It is also what stops a second click.
- **Money:** `changeReturn` with `status` and `refund`, then P24. The same transaction reserves the refund in the order through `saveStoreRefund` (`orders`): the refunds cannot exceed the payment or the ordered pairs, but a refund that P24 confirms later is always saved. The order keeps every store refund in `refund.storeRefunds`, and its `type` and `amount` count only the confirmed ones.
- **Stock of a return:** `changeAvailability` reports in `stock` whether our own stock was saved, apart from Google and Allegro. Only a known failure may be repeated.
- The form routes use `returnFormRoute` (404 without the InPost keys) and `limitFormUse`. A refused limit is `AppError("LIMIT")`, 429.

## Odczyt

- Strona panelu woła `requirePageUser()` przed odczytem danych, potem `queries`. Layout nie wystarcza: renderuje się równolegle ze stroną.
- Dane dla formularza przychodzą w propsach z komponentu serwerowego, nie przez `fetch` w `useEffect`.
- Stare dokumenty w Firestore nie pasują do dzisiejszych schematów. Przy odczycie używaj `readDocument` i typów z opcjonalnymi polami (wzór: `StoredOrder`), bez `parse`, które odrzuci dokument. Przy zapisie waliduj.
- Po zmianie oferty lub produktu odśwież sklep funkcjami z `src/server/storefront-cache.ts`.
- Strony sklepu są statyczne (ISR, 24 godziny).
- **Wyjątek: stan akcji w tle i propozycji AI** panel odpytuje przez `GET /api/background-actions` i `GET /api/ai/proposals` (z `guardRoute`), a nie akcją. Przeglądarka wysyła akcje serwera po kolei, więc odpytywanie, które się zawiesi, wstrzymałoby kliknięcia pracownika. Tylko odczyt: każda zmiana stanu to zwykła akcja przez `createAction` i `useRunAction`.

## Uprawnienia

Jedno uprawnienie `panel.access`, role VERIFIED i ADMIN mają takie same prawa. Tabela: `src/server/auth/permissions.ts`. Rola jest czytana z bazy przy każdym żądaniu. Nowy wpis dodawaj razem z kodem, który go sprawdza. `proxy.ts` tylko odsyła do logowania, nie jest zabezpieczeniem.

## Czego nie budujemy

Klas i repozytoriów nad Firestore, wspólnego klienta HTTP, kontekstu `ctx`, plików `index.ts` zbierających eksporty, zdarzeń między modułami, helperów i opcji „na zapas”. Plik dzielimy, gdy ma dwie odpowiedzialności, a nie dlatego, że jest długi.

## Konfiguracja

Zmienne serwera tylko przez `src/server/env.ts`, publiczne przez `src/lib/public-env.ts`. Brak wymaganej zmiennej zatrzymuje start na produkcji, więc nową dodaj też do `apphosting.yaml` i `.env.dev.example`.
