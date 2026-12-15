# F0. Ustalenia techniczne (A1, 2026-12-15)

Obowiązują S1, U1 i koordynatora. Każdy fakt ma źródło:

- **[kod]**: zainstalowany pakiet albo próba z podstawionym `fetch`, bez sieci,
- **[dok]**: dokumentacja Vercel albo publiczna lista modeli, 2026-12-15,
- **[sprawdzone]**: wykonane na emulatorze albo na Firestore projektu dev (sam odczyt),
- **[czeka]**: wymaga prawdziwej odpowiedzi Gateway. **Na razie żaden fakt o odpowiedziach Gateway nie jest potwierdzony prawdziwym wywołaniem** (§5).

## 1. Pakiety i adres

- `ai` 7.1.5. Dostawca Gateway (`@ai-sdk/gateway` 4.0.167) jest jego zależnością, a `createGateway` eksportuje samo `ai`, więc osobnego pakietu nie dodano. [kod]
- `createGateway({ apiKey, baseURL })`. Domyślny adres to `https://ai-gateway.vercel.sh/v4/ai`, a `baseURL` zastępuje go **w całości, ze ścieżką**. Bez klucza dostawca próbuje OIDC Vercela, dlatego klucz podajemy zawsze jawnie z `getAiEnv()`. [kod]
- Tekst: `gateway("dostawca/model")`, obraz: `gateway.imageModel("dostawca/model")`. [kod]

## 2. Protokół (dla udawanego Gateway)

Wszystko w tej sekcji to [kod]: żądania złapane z prawdziwego SDK, odpowiedzi w kształcie, który SDK przyjmuje.

| | Tekst | Obraz |
|---|---|---|
| Żądanie | `POST {baseURL}/language-model` | `POST {baseURL}/image-model` |
| Model | nagłówek `ai-language-model-id` (nie ma go w treści) | nagłówek `ai-model-id` |
| Treść | `prompt` (tablica wiadomości `system`, `user`), `responseFormat: { type: "json", schema }`, `maxOutputTokens`, `providerOptions.gateway` | `prompt` (tekst), `n`, `size`, `files`, `providerOptions.gateway` |
| Odpowiedź | `content: [{ type: "text", text: "<JSON>" }]`, `finishReason: { unified, raw }`, `usage: { inputTokens: { total }, outputTokens: { total } }`, `providerMetadata` | `images: ["<base64>"]`, `usage`, `providerMetadata` |

- Autoryzacja: `authorization: Bearer …`. Zapis żądań w `fakeServices` nie może obejmować nagłówków.
- **Koszt: `providerMetadata.gateway.cost` to tekst dziesiętny** (`"0.0045405"`), nie liczba; obok `generationId` (`gen_…`) i `routing`. [dok], [czeka]
- `response.modelId` w SDK to zawsze model, o który prosiliśmy. [kod] Model, który odpowiedział, trzeba wziąć z `routing` (wpis `modelAttempts` z `success: true`, pole `canonicalSlug`). [dok], [czeka]

### Niezgodny wynik a koszt (K9)

`generateText` sam sprawdza wynik schematem i przy niezgodności, niepoprawnym JSON-ie albo urwanej odpowiedzi (`finishReason: "length"`) rzuca `NoObjectGeneratedError`. **Ten błąd nie ma `providerMetadata`, więc koszt przepada.** Callback `onStepEnd` dostaje koszt także wtedy (sprawdzone dla wszystkich trzech przypadków). [kod] Klient ma brać koszt i zużycie z `onStepEnd`, a `NoObjectGeneratedError` zamieniać na `status: "invalid"`.

### Błędy

| Odpowiedź | Co rzuca SDK [kod] | Żądań przy `maxRetries: 1` |
|---|---|---|
| 402 | `GatewayInternalServerError` ze `statusCode: 402`, bez ponowienia. Nazwa myli, rozpoznawaj po `statusCode` | 1 |
| 429 | `AI_RetryError`, w `lastError` `GatewayRateLimitError` | 2, odstęp 2 s albo `retry-after` |
| 500 | `AI_RetryError`, w `lastError` `GatewayInternalServerError` | 2, odstęp 2 s |
| przerwanie `AbortSignal.timeout` | `TimeoutError` bez opakowania | – |

- Treść 402: `{ "error": { "message": "API key budget exceeded. Current spend: …", "type": "quota_for_entity_exceeded" } }`. 402 z innym `type` znaczy brak kredytów. 429: `type: "rate_limit_exceeded"`, czasem z nagłówkiem `retry-after`. [dok], [czeka]
- Błędy SDK trzymają żądanie razem z promptem (`cause`). Nie loguj ich i nie przekazuj dalej: klient rzuca `GatewayCallError`, który ma tylko powód i status.
- Budżet klucza w Vercel to limit miękki, sprawdzany na starcie zapytania, i odnawia się o północy **UTC**, a nie w czasie polskim. [dok] Przez 1–2 h na przełomie miesiąca nasz licznik jest już wyzerowany, a licznik Vercel jeszcze nie.

## 3. Opcje zapytania

`providerOptions.gateway`: [kod], [dok]

| Opcja | Nazwa | Koszt i uwagi |
|---|---|---|
| ZDR | `zeroDataRetention: true` | **Per zapytanie za darmo.** 0,10 USD za 1000 kosztuje tylko przełącznik zespołu (spec §2 i §6 podają ten koszt także dla zapytania). Wymaga kupionych kredytów, inaczej 403. Brak dostawcy z ZDR dla modelu: 400 |
| zakaz trenowania | `disallowPromptTraining: true` | Istnieje per zapytanie i jest darmowy. Zgodnie ze spec §6 klient wysyła go **zawsze** |
| zapasowe modele | `models: ["dostawca/model"]` | Zakazy ZDR i trenowania obowiązują też modele zapasowe. Cena w `AI_MODELS` to najwyższa z listy |

## 4. Model zadania testowego

`mistral/mistral-nemo`: **0,029 USD za 1 mln tokenów wejścia, 0,03 USD za 1 mln wyjścia**, źródło `https://ai-gateway.vercel.sh/v1/models` (bez klucza), 2026-12-15. Najtańszy płatny model tekstowy ze znacznikiem `structured-output`, nie jest modelem rozumującym, dostawca nie trenuje na danych. Wywołanie z 1000 tokenów kosztuje ok. 0,00003 USD. [dok]

- Modele za 0 USD pominięto: nie da się na nich sprawdzić rozliczenia kosztu.
- Ma jednego dostawcę (`deepinfra`), który nie daje ZDR. Nie używaj go do sprawdzania `zeroDataRetention` na prawdziwym Gateway.
- `Output.object` z tym modelem: [czeka]. Gdy zawiedzie, następny jest `openai/gpt-oss-20b` (0,03 / 0,14 USD, czterech dostawców, rozumujący).

## 5. Obrazy wejściowe

- SDK przyjmuje bajty (wysyła base64 w treści) i adres `http(s)` (przekazuje go do Gateway bez pobierania). [kod] Czy Gateway sam pobiera adres: [czeka], dokumentacja tego nie opisuje.
- **Decyzja w kontrakcie: bajty.** Pliki w Storage nie mają publicznego adresu, adres z emulatora nie działa z internetu, a podpisany adres zdjęcia byłby widoczny u dostawcy modelu. Zadanie podaje ścieżki w Storage, worker czyta pliki.
- Limit wielkości żądania: [czeka]. Zdjęcia trzeba pewnie zmniejszyć przed wysłaniem, to sprawa spec F5.
- Dla F5: część modeli obrazów (np. rodzina `google/gemini-*-image`) to modele językowe, które oddają obraz przez `generateText` w `result.files`, a nie przez `generateImage`. [dok] `generateImage` w kliencie obsłuży tylko modele typu `image`; gdy F5 wybierze model językowy, zmienia się wnętrze klienta, nie kontrakt.

**Po otrzymaniu klucza** skrypt rejestrujący (poza repo, ścieżka w raporcie A1) robi jedno wywołanie tekstu i jedno obrazu. Potwierdza: kształt i typ kosztu, `generationId`, `routing`, `usage`, `Output.object` na wybranym modelu i bajty obrazu na wejściu. 402 i 429 nie da się tanio wywołać, zostają z dokumentacji.

## 6. Liczniki: Firestore i plan Lua

### Agregacja `sum`

| Zapytanie na `aiUsage` | Emulator | Firestore projektu dev |
|---|---|---|
| `month ==` + `sum(costUsd)` | działa | **`FAILED_PRECONDITION`: wymaga indeksu** |
| `actor ==`, `day ==` + `sum(costUsd)` | działa | **`FAILED_PRECONDITION`: wymaga indeksu** |
| `actor ==`, `day ==` + `count()` | działa | działa |

[sprawdzone] Testy int tego nie wykryją. To nie jest tylko droga awaryjna: licznika nie ma też przy **pierwszym wywołaniu każdego miesiąca i każdego dnia osoby**, więc bez indeksu AI nie ruszy w ogóle. Dwa wyjścia, decyzja należy do koordynatora:

1. **Bez agregacji (rekomendacja):** pobrać same `costUsd` przez `select("costUsd")` i zsumować w kodzie. Działa bez indeksu i tak samo w emulatorze. W normalnej pracy czyta 0 dokumentów, po utracie Redis najwyżej kilka tysięcy (ułamek centa).
2. `sum` i dwa indeksy w `firestore.indexes.json` (`month, costUsd` oraz `actor, day, costUsd`), które trzeba wdrożyć przed F0 w każdej bazie.

Suma liczb zmiennoprzecinkowych daje np. `0.30000000000000004`: zamień ją na całkowite mikrodolary przez zaokrąglenie.

### Plan skryptów (`limits.ts`)

Pułapki `cjson` i klienta Redis: [tech-notes F9](../F9-akcje-w-tle/tech-notes.md) §1. Kwoty to całkowite mikrodolary, koszt z Gateway zaokrąglany w górę. `ai:reservations` to hash `jobId` → JSON `AiReservation`. Każdy skrypt dostaje w `KEYS` wszystkie klucze, których dotyka: miesiąc firmy, koszt osoby, liczba wywołań (osoby albo „Systemu”), rezerwacje.

**`RESERVE`**
1. Brak licznika, którego potrzebuje: zwraca `{ status: "missing" }`. TS odtwarza go z dziennika (`SET … NX EX`) i woła skrypt ponownie. Licznik zerowy też się zapisuje, inaczej pętla się nie skończy.
2. Z hasha sumuje rezerwacje tego miesiąca (firma) oraz tej osoby i dnia (koszt i liczba). Termin nie ma znaczenia: **rezerwacja po terminie zostaje w hashu i dalej liczy się w całości**. Nie trzeba jej przenosić do liczników, więc skrypt nie dotyka kluczy spoza `KEYS`, a spóźnione rozliczenie podmienia ją na prawdziwy koszt.
3. Najpierw firma, potem osoba. Za dużo: `{ status: "limit", scope }`, nic nie zapisuje.
4. Zapisuje rezerwację i usuwa z hasha te po terminie **z poprzednich miesięcy**.

**`SETTLE`**: usuwa rezerwację, a potem dodaje koszt i jedno wywołanie do liczników dnia i miesiąca **z rezerwacji**. Dodaje tylko do klucza, który istnieje: `INCRBY` na brakującym kluczu utworzyłby licznik z samym tym kosztem i odtworzenie z dziennika (NX) już by go nie poprawiło. Brak rezerwacji nie wstrzymuje dodania (mogła zginąć razem z Redis).

**`RELEASE`**: tylko usuwa rezerwację.

**Odczyt dla panelu** co 2 s: liczniki i hash jednym poleceniem. Ten sam warunek co w `RESERVE`, bez nowej kwoty: `LIMIT` przy wydanych i zarezerwowanych ≥ limit albo liczbie wywołań ≥ 200.

### Uwagi dla S1

- Szacunek wejścia musi obejmować `system`, prompt, poprzednią wersję przy poprawce **i schemat JSON wyniku**. SDK wysyła schemat w żądaniu, a w F2 (listy Allegro) będzie większy od promptu. Bez tego rezerwacja nie jest „najwyższym możliwym kosztem”.
- Nieudane wywołanie bez odpowiedzi: 4xx (w tym 402) kosztuje 0. Przy przekroczeniu czasu i 5xx nie wiadomo, czy dostawca policzył koszt, więc rozlicz całą rezerwację z `costSource: "ESTIMATE"`.
- Błąd wysyłki wiadomości nie znaczy, że nie dotarła. Przed `release` zabierz zlecenie przez `takeJob`: gdy worker zdążył je zająć, zostaw rezerwację i „generowanie” bez zmian.
- Klient QStash F9 ma krótkie ponowienia (`src/server/background-actions/service.ts`), bo domyślny trzyma klik przez kilka sekund. Akcja ma się skończyć poniżej 1 s.
- `imageUrl`: podpisany adres zmienia się z każdym podpisem, więc obraz ładowałby się od nowa co 2 s. Początek i koniec ważności zaokrąglij do wspólnego okna, np. godziny.
- `expireAt` wraca z Firestore jako `Timestamp`. Odczyt bez `parse` (`docs/architecture.md`).
- Nazwę osoby daje wzór `personOf` z silnika F9. Odczyt co 2 s nie może za każdym razem czytać `users`.

## 7. Decyzje A1 w kontrakcie

Doprecyzowania wobec spec §5, §7.1 i implementation.md §6:

- **`generating.expiresAt`**, nowe pole w `aiProposals`. „Błąd” po limicie czasu i 60 s zależy od `timeoutMs` zadania, a dokument nie mówił, które zadanie trwa.
- **`output` w zadaniu to funkcja** `output(input)`, bo F2 buduje schemat z list Allegro dla kategorii z wejścia, a rejestr zadań jest stały. Zwykły przypadek: `output: () => Schema`.
- **Zadanie obrazu** nie ma `output`, `check` ani `maxOutputTokens`. Wynikiem wersji jest plik, `output` to `null`.
- **Poprawka** to jeden argument `fix: { instruction, basedOn }`, bo jedno bez drugiego nie ma sensu. Schemat `ProposalFixSchema` jest gotowy do wejść akcji funkcji.
- **`onResult`** dostaje wynik albo błąd (`AiTaskResult`). Nie jest wołane, gdy worker zginął, więc F10 nie może trzymać stanu „generuje się” tylko na podstawie `onResult`.
- **`AiProposalView.current`**: którą wersję pokazać najpierw. Zaakceptowana, gdy po akceptacji nic nie wygenerowano, inaczej najnowsza.
- **`AiLimits.resetsAt`**: daty odnowienia z serwera. Pasek bierze z nich nazwę miesiąca i nie liczy czasu polskiego w przeglądarce.
- **Odmowa z powodu limitu** zostaje w hooku do `resetsAt`. Blisko limitu odczyt może mówić „OK”, choć kolejne, droższe wywołanie już się nie mieści.
- **Oba limity naraz**: wygrywa firma, bo blokuje dłużej.
- **`refresh()` w hooku**: jeden odczyt po akcji akceptacji funkcji. Odczyt co 2 s nadal tylko w trakcie generowania.
- Akceptacja zdejmuje stan „Błąd”: osoba może przyjąć wcześniejszą wersję po nieudanym generowaniu.
- **Strona demonstracyjna**: `DemoOutputSchema`, wejścia akcji i `DemoField` są w `src/modules/ai/schemas.ts`. Funkcje serwisu (`generateDemo`, `acceptDemo`, `saveDemoNote`) pisze S1, akcje `createAction` i stronę U1.

Zamrożone dla U1 i funkcji: `types.ts`, `schemas.ts`, sygnatury w `service.ts`, `task.ts`, `untrusted.ts`, `estimateCost`, `src/modules/ai/{schemas,fixtures}.ts`, `modules/ai/server/{service,queries}.ts`, propsy paska i hooka. `store.ts`, `limits.ts`, `usage.ts`, `job.ts` i klient są prywatne dla silnika, S1 może zmienić ich sygnatury.
