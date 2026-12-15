# F0. Ustalenia techniczne (A1, 2026-12-15)

Obowiązują S1, U1 i koordynatora. Każdy fakt ma źródło:

- **[kod]**: zainstalowany pakiet albo próba z podstawionym `fetch`, bez sieci,
- **[dok]**: dokumentacja Vercel albo publiczna lista modeli, 2026-12-15,
- **[sprawdzone]**: wykonane na emulatorze albo na Firestore projektu dev (sam odczyt),
- **[nagrane]**: prawdziwa odpowiedź Gateway na klucz dev, 2026-12-15: jedno udane wywołanie tekstu i dwie odmowy dla modeli obrazów (400 i 403),
- **[niepotwierdzone]**: nie było takiej odpowiedzi. **Udanej odpowiedzi obrazowej, 402, 429 i 500 nie nagrano.**

## 1. Pakiety i adres

- `ai` 7.1.5. Dostawca Gateway (`@ai-sdk/gateway` 4.0.167) jest jego zależnością, a `createGateway` eksportuje samo `ai`, więc osobnego pakietu nie dodano. [kod]
- `createGateway({ apiKey, baseURL })`. Domyślny adres to `https://ai-gateway.vercel.sh/v4/ai`, a `baseURL` zastępuje go **w całości, ze ścieżką**. Bez klucza dostawca próbuje OIDC Vercela, dlatego klucz podajemy zawsze jawnie z `getAiEnv()`. [kod]
- Tekst: `gateway("dostawca/model")`, obraz: `gateway.imageModel("dostawca/model")`. [kod]

## 2. Protokół (dla udawanego Gateway)

Żądania i odpowiedź tekstowa: [kod] i [nagrane], zgodne ze sobą. Udana odpowiedź obrazowa: tylko [kod], czyli kształt, którego wymaga schemat w SDK.

| | Tekst | Obraz |
|---|---|---|
| Żądanie | `POST {baseURL}/language-model` | `POST {baseURL}/image-model` |
| Model | nagłówek `ai-language-model-id` (nie ma go w treści) | nagłówek `ai-model-id` |
| Treść | `prompt` (tablica wiadomości `system`, `user`), `responseFormat: { type: "json", schema }`, `maxOutputTokens`, `providerOptions.gateway` | `prompt` (tekst), `n`, `size`, `files`, `providerOptions.gateway` |
| Odpowiedź | `content: [{ type: "text", text: "<JSON>" }]`, `finishReason: { unified, raw }`, `usage: { inputTokens: { total }, outputTokens: { total } }`, `providerMetadata` | `images: ["<base64>"]`, `usage`, `providerMetadata` |

- Autoryzacja: `authorization: Bearer …`. Zapis żądań w `fakeServices` nie może obejmować nagłówków.
- **Koszt: `providerMetadata.gateway.cost` to tekst dziesiętny** (nagrane `"0.000002297"`), nie liczba; obok `generationId` (`gen_…`) i `routing`. [nagrane] dla tekstu, dla obrazu [niepotwierdzone]. Są też `gatewayCost`, `marketCost`, `surchargeCost`, `inferenceCost`, także jako tekst. Jedno wywołanie może kosztować kilka mikrodolarów, więc zaokrąglaj w górę.
- `response.modelId` w SDK to zawsze model, o który prosiliśmy. [kod] Model, który odpowiedział, trzeba wziąć z `routing` (wpis `modelAttempts` z `success: true`, pole `canonicalSlug`). [nagrane] Przy jednym modelu to samo jest w `routing.canonicalSlug`; co tam stoi po przejściu na model zapasowy: [niepotwierdzone], dlatego bierz z `modelAttempts`.

### Niezgodny wynik a koszt (K9)

`generateText` sam sprawdza wynik schematem i przy niezgodności, niepoprawnym JSON-ie albo urwanej odpowiedzi (`finishReason: "length"`) rzuca `NoObjectGeneratedError`. **Ten błąd nie ma `providerMetadata`, więc koszt przepada.** Callback `onStepEnd` dostaje koszt także wtedy (sprawdzone dla wszystkich trzech przypadków). [kod] Klient ma brać koszt i zużycie z `onStepEnd`, a `NoObjectGeneratedError` zamieniać na `status: "invalid"`.

Dwa przypadki obok, też `invalid` z kosztem: [kod]
- **Pusta odpowiedź** (np. `finishReason: "content-filter"`): `generateText` kończy się bez błędu, a `NoOutputGeneratedError` rzuca dopiero odczyt `result.output`. Odczyt musi być w tym samym `try`.
- **Odpowiedź bez obrazu:** `generateImage` uznaje ją za błąd do ponowienia i przy `maxRetries: 1` **płaci drugi raz**. Dlatego obrazy mają `maxRetries: 0` (D17). `NoImageGeneratedError` ma koszt w `calls[].providerMetadata.gateway.cost`.

### Błędy

Liczba żądań dotyczy tekstu (`maxRetries: 1`). Obrazy mają 0, czyli zawsze jedno żądanie.

| Odpowiedź | Co rzuca SDK [kod] | Żądań przy `maxRetries: 1` |
|---|---|---|
| 402 | `GatewayInternalServerError` ze `statusCode: 402`, bez ponowienia. Nazwa myli, rozpoznawaj po `statusCode` | 1 |
| 429 | `AI_RetryError`, w `lastError` `GatewayRateLimitError` | 2, odstęp 2 s albo `retry-after` |
| 500 | `AI_RetryError`, w `lastError` `GatewayInternalServerError` | 2, odstęp 2 s |
| 400, brak dostawcy bez trenowania | `GatewayInvalidRequestError`, bez ponowienia [nagrane] | 1 |
| 403, model niedostępny na darmowych kredytach | `GatewayInternalServerError` ze `statusCode: 403`, bez ponowienia [nagrane] | 1 |
| przerwanie `AbortSignal.timeout` w trakcie wywołania | `TimeoutError` bez opakowania | – |
| przerwanie w czasie czekania na ponowienie | `AbortError`, więc limit czasu rozpoznawaj po `signal.aborted`, nie po nazwie błędu | 1 |

- Treść 402: `{ "error": { "message": "API key budget exceeded. Current spend: …", "type": "quota_for_entity_exceeded" } }`. 402 z innym `type` znaczy brak kredytów. 429: `type: "rate_limit_exceeded"`, czasem z nagłówkiem `retry-after`. [dok], [niepotwierdzone]
- Nagrane odmowy mają `error.param.name` z dokładną nazwą: 400 `NoNonTrainingProvidersError` (`type: "invalid_request_error"`), 403 `RestrictedModelsError` (`type: "no_providers_available"`). Mają też `providerMetadata.gateway.generationId`, ale bez kosztu. Wywołania modelu nie było (`totalProviderAttemptCount: 0`), więc koszt to 0. [nagrane]
- Darmowe kredyty (D15) mają niższe limity zapytań, więc 429 będzie częstsze. SDK ponawia raz, potem pole pokazuje „Błąd” ze „Spróbuj ponownie”. [dok]
- Błędy SDK trzymają żądanie razem z promptem (`cause`). Nie loguj ich i nie przekazuj dalej: klient rzuca `GatewayCallError`, który ma tylko powód i status.
- Budżet klucza w Vercel to limit miękki, sprawdzany na starcie zapytania, i odnawia się o północy **UTC**, a nie w czasie polskim. [dok] Przez 1–2 h na przełomie miesiąca nasz licznik jest już wyzerowany, a licznik Vercel jeszcze nie.

## 3. Opcje zapytania

`providerOptions.gateway`: [kod], [dok]

| Opcja | Nazwa | Koszt i uwagi |
|---|---|---|
| ZDR | `zeroDataRetention: true` | **Per zapytanie za darmo.** 0,10 USD za 1000 kosztuje tylko przełącznik zespołu (spec §2 i §6 podają ten koszt także dla zapytania). Wymaga kupionych kredytów, inaczej 403 [dok]. **Przy D15 (tylko darmowe kredyty) raczej niedostępne, a F10 go wymaga.** Na koncie nie sprawdzano. Brak dostawcy z ZDR dla modelu: 400 |
| zakaz trenowania | `disallowPromptTraining: true` | Istnieje per zapytanie i jest darmowy. Zgodnie ze spec §6 klient wysyła go **zawsze**. Wyklucza modele bez takiego dostawcy: odpowiedź 400 [nagrane] |
| zapasowe modele | `models: ["dostawca/model"]` | Zakazy ZDR i trenowania obowiązują też modele zapasowe. Cena w `AI_MODELS` to najwyższa z listy |

## 4. Model zadania testowego

`mistral/mistral-nemo`: **0,029 USD za 1 mln tokenów wejścia, 0,03 USD za 1 mln wyjścia**, źródło `https://ai-gateway.vercel.sh/v1/models` (bez klucza), 2026-12-15. Najtańszy płatny model tekstowy ze znacznikiem `structured-output`, nie jest modelem rozumującym, dostawca nie trenuje na danych. Wywołanie z 1000 tokenów kosztuje ok. 0,00003 USD. [dok] Nagrane wywołanie (43 tokeny wejścia, 35 wyjścia, 2,9 s) kosztowało 0,000002297 USD, dokładnie według tych cen. [nagrane]

- Modele za 0 USD pominięto: nie da się na nich sprawdzić rozliczenia kosztu.
- Ma jednego dostawcę (`deepinfra`), który nie daje ZDR. Nie używaj go do sprawdzania `zeroDataRetention` na prawdziwym Gateway.
- `Output.object` z tym modelem działa i model jest dostępny na darmowych kredytach. [nagrane] Gdyby zawodził, następny jest `openai/gpt-oss-20b` (0,03 / 0,14 USD, czterech dostawców, rozumujący).

## 5. Obrazy wejściowe

- SDK przyjmuje bajty (wysyła base64 w treści) i adres `http(s)` (przekazuje go do Gateway bez pobierania). [kod] Czy Gateway sam pobiera adres: [niepotwierdzone], dokumentacja tego nie opisuje. Czy model przyjmuje bajty: też [niepotwierdzone], obie próby zostały odrzucone przed wywołaniem modelu.
- **Decyzja w kontrakcie: bajty.** Pliki w Storage nie mają publicznego adresu, adres z emulatora nie działa z internetu, a podpisany adres zdjęcia byłby widoczny u dostawcy modelu. Zadanie podaje ścieżki w Storage, worker czyta pliki.
- Limit wielkości żądania: [niepotwierdzone]. Zdjęcia trzeba pewnie zmniejszyć przed wysłaniem, to sprawa spec F5.
- Dla F5: część modeli obrazów (np. rodzina `google/gemini-*-image`) to modele językowe, które oddają obraz przez `generateText` w `result.files`, a nie przez `generateImage`. [dok] `generateImage` w kliencie obsłuży tylko modele typu `image`; gdy F5 wybierze model językowy, zmienia się wnętrze klienta, nie kontrakt.

### Wybór modelu w F5

- **Modele obrazów są niedostępne na darmowych kredytach:** 403 `RestrictedModelsError` dla `meta/muse-image-1.0`. [nagrane] Przy D15 F5 nie ruszy bez zakupu kredytów.
- **`disallowPromptTraining` wyklucza 25 z 44 modeli typu `image`** (`no_training: "none"` w `/v1/models`): całą rodzinę `bfl/*`, `recraft/*`, `minimax/*` i `topaz/*`. [dok], dla `bfl/flux-3-image-klein` odmowa 400 [nagrane]. Odpada więc podany w spec §2 przykład `bfl/flux-kontext-pro`. F5 wybiera z pozostałych albo prosi właściciela o zgodę na dostawcę, który może trenować na zdjęciach.
- Po zakupie kredytów trzeba nagrać jedną udaną odpowiedź obrazową i porównać ją z `fakeServices.ts`, zanim F5 zacznie na niej polegać.

### Udawany Gateway w testach int

`fake` z `tests/drivers/fakeServices.ts`, adres ustawia sam (`AI_GATEWAY_BASE_URL`), stan zeruje się przed każdym testem:

| Pole | Działanie |
|---|---|
| `fake.aiOutput` | wynik modelu tekstowego, domyślnie `{ text: "Propozycja AI" }`. Wartość niezgodna ze schematem zadania daje `INVALID_OUTPUT` |
| `fake.aiCostUsd` | koszt jako tekst, `null` to odpowiedź bez kosztu (`costSource: "ESTIMATE"`) |
| `fake.mode.ai` | `"ok"`, `"down"` (500, SDK ponawia po 2 s, więc test trwa ponad 2 s), `"budget"` (402) |
| `fake.aiGate` | `Promise`, na którą czeka odpowiedź. `new Promise(() => {})` to brak odpowiedzi, do testu limitu czasu |
| `fake.aiRequests` | `{ kind, model, body }` każdego wywołania, bez nagłówków: ZDR w `body.providerOptions.gateway`, poprawka w `body.prompt` |

## 6. Liczniki: Firestore i plan Lua

### Agregacja `sum`

| Zapytanie na `aiUsage` | Emulator | Firestore projektu dev |
|---|---|---|
| `month ==` + `sum(costUsd)` | działa | **`FAILED_PRECONDITION`: wymaga indeksu** |
| `actor ==`, `day ==` + `sum(costUsd)` | działa | **`FAILED_PRECONDITION`: wymaga indeksu** |
| `actor ==`, `day ==` + `count()` | działa | działa |

[sprawdzone] Testy int tego nie wykryją. Licznika nie ma też przy **pierwszym wywołaniu każdego miesiąca i każdego dnia osoby**, więc to zwykła droga, nie tylko awaryjna.

**Decyzja D13:** bez `sum` i bez indeksów. `sumMonth` i `sumActorDay` pobierają same kwoty przez `select("costUsd")` i sumują je w kodzie, a liczba wywołań to liczba dokumentów. W normalnej pracy czyta to 0 dokumentów, po utracie Redis najwyżej kilka tysięcy.

Suma liczb zmiennoprzecinkowych daje np. `0.30000000000000004`: zamień ją na całkowite mikrodolary przez zaokrąglenie.

### Plan skryptów (`limits.ts`)

Pułapki `cjson` i klienta Redis: [tech-notes F9](../F9-akcje-w-tle/tech-notes.md) §1. Kwoty to całkowite mikrodolary, koszt z Gateway zaokrąglany w górę. `ai:reservations` to hash `jobId` → JSON `AiReservation`. Każdy skrypt dostaje w `KEYS` wszystkie klucze, których dotyka: miesiąc firmy, koszt osoby, liczba wywołań (osoby albo „Systemu”), rezerwacje.

**`RESERVE`**
0. Wpis tego `jobId` już jest: zwraca `RESERVED` i nic nie zmienia (ponowienie żądania do Redis).
1. Brak licznika, którego potrzebuje: zwraca `{ status: "missing" }`. TS odtwarza go z dziennika (`SET … NX EX`) i woła skrypt ponownie. Licznik zerowy też się zapisuje, inaczej pętla się nie skończy.
2. Z hasha sumuje rezerwacje tego miesiąca (firma) oraz tej osoby i dnia (koszt i liczba). Termin nie ma znaczenia: **rezerwacja po terminie zostaje w hashu i dalej liczy się w całości**. Nie trzeba jej przenosić do liczników, więc skrypt nie dotyka kluczy spoza `KEYS`, a spóźnione rozliczenie podmienia ją na prawdziwy koszt.
3. Najpierw firma, potem osoba. Za dużo: `{ status: "limit", scope }`, nic nie zapisuje.
4. Zapisuje rezerwację i usuwa z hasha te po terminie **z poprzednich miesięcy**.

**Kolejność w workerze:** dziennik → `SETTLE` → zapis wersji. Nieudany zapis dziennika nie zatrzymuje rozliczenia.

**`SETTLE`**
- Są wszystkie liczniki, których potrzebuje: usuwa rezerwację i dodaje koszt oraz jedno wywołanie do dnia i miesiąca **z rezerwacji**. Dodaje także wtedy, gdy rezerwacji już nie ma (mogła zginąć razem z Redis).
- Brakuje któregokolwiek: nie dodaje do żadnego i zapisuje rezerwację z powrotem (`HSET`, także gdy zginęła) z prawdziwym kosztem zamiast szacunku. `INCRBY` na brakującym kluczu utworzyłby licznik z samym tym kosztem, a odtworzenie (NX) już by go nie poprawiło.

**Znane niedokładności po utracie Redis:**
- Zawyżenie: licznik odtworzony z dziennika zawiera już koszt, który `SETTLE` trzyma też w rezerwacji albo doda po odtworzeniu. Koszt liczy się wtedy dwa razy, do końca dnia (osoba) albo miesiąca (firma). To bezpieczny kierunek błędu.
- Zaniżenie: rezerwacje trwających wywołań giną, a w dzienniku jeszcze ich nie ma, więc nowe rezerwacje ich nie widzą. Budżet można przekroczyć o koszt tych wywołań. Chroni wtedy tylko budżet klucza w Vercel, o ile jest ustawiony (D15).

**`RELEASE`**: tylko usuwa rezerwację.

**Odczyt dla panelu** co 2 s: liczniki i hash jednym poleceniem. Ten sam warunek co w `RESERVE`, bez nowej kwoty: `LIMIT` przy wydanych i zarezerwowanych ≥ limit albo liczbie wywołań ≥ 200.

### Uwagi dla S1

- Szacunek wejścia musi obejmować `system`, prompt, poprzednią wersję przy poprawce **i schemat JSON wyniku**. SDK wysyła schemat w żądaniu, a w F2 (listy Allegro) będzie większy od promptu. Bez tego rezerwacja nie jest „najwyższym możliwym kosztem”.
- Nieudane wywołanie bez odpowiedzi: 4xx (w tym 400, 402 i 403) kosztuje 0. Przy przekroczeniu czasu i 5xx nie wiadomo, czy dostawca policzył koszt, więc rozlicz całą rezerwację z `costSource: "ESTIMATE"`.
- Błąd wysyłki wiadomości nie znaczy, że nie dotarła. Przed `release` zabierz zlecenie przez `takeJob`: gdy worker zdążył je zająć, zostaw rezerwację i „generowanie” bez zmian.
- Klient QStash F9 ma krótkie ponowienia (`src/server/background-actions/service.ts`), bo domyślny trzyma klik przez kilka sekund. Akcja ma się skończyć poniżej 1 s.
- `imageUrl`: podpisany adres zmienia się z każdym podpisem, więc obraz ładowałby się od nowa co 2 s. Początek i koniec ważności zaokrąglij do wspólnego okna, np. godziny.
- `expireAt` wraca z Firestore jako `Timestamp`. Odczyt bez `parse` (`docs/architecture.md`).
- Nazwę osoby daje wzór `personOf` z silnika F9. Odczyt co 2 s nie może za każdym razem czytać `users`.

## 7. Decyzje A1 w kontrakcie

Doprecyzowania wobec spec §5, §7.1 i implementation.md §6:

- **`generating.expiresAt`**, nowe pole w `aiProposals` (zatwierdzone, D14). „Błąd” po limicie czasu i 60 s zależy od `timeoutMs` zadania, a dokument nie mówił, które zadanie trwa.
- **`output` w zadaniu to funkcja** `output(input)`, bo F2 buduje schemat z list Allegro dla kategorii z wejścia, a rejestr zadań jest stały. Zwykły przypadek: `output: () => Schema`.
- **Zadanie obrazu** nie ma `output`, `check` ani `maxOutputTokens`. Wynikiem wersji jest plik, `output` to `null`.
- **Poprawka** to jeden argument `fix: { instruction, basedOn }`, bo jedno bez drugiego nie ma sensu. Schemat `ProposalFixSchema` jest gotowy do wejść akcji funkcji.
- **`onResult`** dostaje wynik albo błąd (`AiTaskResult`), a przy odrzuceniu przez `check` także jego tekst w `message` (D16). Ten tekst może cytować rozmowę, więc nie trafia do logów, dziennika ani `aiProposals`. Nie jest wołane, gdy worker zginął, więc F10 nie może trzymać stanu „generuje się” tylko na podstawie `onResult`.
- **`AiProposalView.current`**: którą wersję pokazać najpierw. Zaakceptowana, gdy po akceptacji nic nie wygenerowano, inaczej najnowsza.
- **`AiLimits.resetsAt`**: daty odnowienia z serwera. Pasek bierze z nich nazwę miesiąca i nie liczy czasu polskiego w przeglądarce.
- **Odmowa z powodu limitu** zostaje w hooku do `resetsAt` albo `refresh()`. Blisko limitu odczyt może mówić „OK”, choć kolejne, droższe wywołanie już się nie mieści.
- **Oba limity naraz**: wygrywa firma, bo blokuje dłużej.
- **`getProposalVersion`** (D16): serwerowy odczyt wersji dla akcji akceptacji (kopiowanie obrazu w F5, ustalenie `edited`).
- **Plik obrazu** to `ai-proposals/{subjectKey}/{n}-{jobId}.png` (D17), więc spóźnione zlecenie nie nadpisze nowszej wersji.
- **`refresh()` w hooku**: jeden odczyt po akcji akceptacji funkcji, zdejmuje też zapamiętaną odmowę z powodu limitu. Odczyt co 2 s nadal tylko w trakcie generowania, tylko o pola, które się generują, po najwyżej 50 kluczy.
- **`fixtures.ts`** importuje tylko serwerowy `page.tsx` strony demonstracyjnej i przekazuje stany w propsach, żeby nie trafiły do paczki przeglądarki.
- Akceptacja zdejmuje stan „Błąd”: osoba może przyjąć wcześniejszą wersję po nieudanym generowaniu.
- **Strona demonstracyjna**: `DemoOutputSchema`, wejścia akcji i `DemoField` są w `src/modules/ai/schemas.ts`. Funkcje serwisu (`generateDemo`, `acceptDemo`, `saveDemoNote`) pisze S1, akcje `createAction` i stronę U1.

Zamrożone dla U1 i funkcji: `types.ts`, `schemas.ts`, sygnatury w `service.ts`, `task.ts`, `untrusted.ts`, `estimateCost`, `src/modules/ai/{schemas,fixtures}.ts`, `modules/ai/server/{service,queries}.ts`, propsy paska i hooka. `store.ts`, `limits.ts`, `usage.ts`, `job.ts` i klient są prywatne dla silnika, S1 może zmienić ich sygnatury.

## 8. Ustalenia S1 (silnik, 2026-12-15)

- **Błąd Upstash zawiera całe polecenie** („command was: …”), więc nieudany zapis `ai:job` wpisałby do logów rozmowę z F10. `putJob` rzuca własny błąd bez treści. Każdy nowy zapis treści do Redis musi robić to samo. [kod]
- Błędy z kodu zadania (`build`, `check`, `onResult`) trafiają do logu bez komunikatu, tylko nazwa i miejsce, bo komunikat może cytować dane. `check`, który rzuca, odrzuca wynik jak zwrócony powód.
- **408 i 424 nie są darmowe**, choć to 4xx: 408 to limit czasu po stronie klienta SDK, 424 to awaria dostawcy. Rozliczana jest cała rezerwacja. Po ponowieniu liczy się najgorsza z prób. [kod]
- **Rezerwacja tekstu obejmuje dwie próby** (D20, `maxRetries: 1`), obrazu jedną (D17). `estimateCost` to nadal cena jednego wywołania, podwaja ją dopiero `requestProposal`. Gdy pierwsza próba padnie (5xx), a druga się uda, rozliczany jest tylko koszt znany z Gateway, czyli drugiej: jeśli dostawca policzył też pierwszą, licznik jest o nią za niski.
- Klient Redis sam ponawia żądanie po zerwanym połączeniu. `RESERVE` i `RELEASE` są na to odporne, `SETTLE` może wtedy policzyć koszt dwa razy (bezpieczny kierunek).
- `aiUsage/{jobId}`: identyfikator wpisu to zlecenie, więc powtórzony zapis nie dubluje kosztu.
- `output` przechodzi przez JSON przed zapisem (Firestore odrzuca `undefined`). **Tablicy w tablicy Firestore nie przyjmie**, więc schemat wyniku zadania nie może jej mieć: wywołanie byłoby płatne, a pole pokazałoby „Błąd”.
- Wyjęcie zlecenia po nieudanej wysyłce nie rozstrzyga, gdy nie odpowiada też Redis. Rezerwacja i „generowanie” wtedy zostają, pole po terminie pokaże „Błąd”.
- **Testy promptów:** `expectPromptSnapshot(task, input)` z `tests/support/aiPrompts.ts`. Po zmianie promptu podbij `version` i uruchom test raz z `UPDATE_PROMPTS=1`. Wzór obejmuje też schemat wyniku, bo model go czyta.
- **Testy int zadań:** `tests/drivers/ai.ts`. QStash udaje `fake` (D19): `fake.mode.qstash` to `"down"` (domyślnie, zerwane połączenie jak zamknięty port), `"ok"` albo `"lost"` (wiadomość dociera, odpowiedź ginie), przyjęte wiadomości są w `fake.qstashMessages`. Testy AI włączają go przez `startQstash()`.
- **`findSimilarProducts`** jest w `src/modules/offers/server/queries.ts` (D18): produkt nie ma tytułu ani daty utworzenia. Tytuł pochodzi z oferty pierwszego koloru (samo pole `title`), a wiek z `createTime` dokumentu. Produkty bez oferty albo z ofertą bez tytułu są pomijane i nie zajmują miejsca w piątce.
- **Świadomie zostaje** (review R1, nr 6): dwa równoczesne kliknięcia tego samego pola przy ostatnim wolnym miejscu w limicie mogą dać jedno „generowanie” i jedną odmowę „limit”. Drugie żądanie dostaje odmowę, zanim pierwsze zapisze `generating`. Model jest wołany raz, pieniądze się zgadzają, a po odświeżeniu pole pokazuje trwające generowanie.
- Numer wersji i `createdAt` powstają przy zapisie. Wersja nie ma `jobId`, więc powtórzony przebieg transakcji rozpoznaje własny zapis po numerze i czasie, które sam nadał, gdy pole czekało na to zlecenie.
