# F5. Notatki techniczne

Wynik fali 0 (2026-12-17). Zostaje po scaleniu.

## 1. Bez próby na prawdziwym modelu

Decyzja użytkownika z 2026-12-17 (spec §10): kredytów AI Gateway nie ma, płatnej próby z fali 0 nie było i żadne wywołanie prawdziwego modelu obrazów nie padło. Wszystko poniżej oznaczone **„do sprawdzenia”** pochodzi z dokumentacji, nie z pomiaru. Pierwszą prawdziwą próbę robi użytkownik na produkcji po wdrożeniu (implementation.md §8 pkt 3), a wynik trafia tutaj i do `docs/NOTES.md`.

Udawany Gateway (`tests/drivers/fakeServices.ts`) odpowiada na obraz zawsze 1 × 1 PNG, także gdy prosimy o JPEG. Testy sprawdzają więc ścieżkę „model zwrócił PNG”.

## 2. Jak silnik wysyła obraz

| Co | Wartość | Źródło | Stan |
|---|---|---|---|
| model | `openai/gpt-image-2.6-sunburst`, bez zapasowego | spec §6 | – |
| rozmiar | `size: "1280x1280"` albo `"1280x1920"` w `generateImage`, Gateway przekazuje go w ciele `/image-model` | kod `@ai-sdk/gateway` 4.0.167 (`GatewayImageModel.doGenerate`) | do sprawdzenia: dokumentacja Vercel nie podaje własnych rozmiarów dla Gateway, AI SDK podaje dla `gpt-image-2.5-*` boki podzielne przez 16, proporcje do 3:1, bok do 3840 px |
| jakość | `providerOptions.openai.quality = "high"` | AI SDK, dostawca OpenAI, `OpenAIImageModelGenerationOptions` (camelCase) | do sprawdzenia: brak przykładu `providerOptions.openai` dla obrazu przez Gateway |
| format | `providerOptions.openai.outputFormat = "jpeg"` | jak wyżej, wartości `png`, `webp`, `jpeg` | do sprawdzenia |
| zdjęcia wejściowe | `prompt: { text, images }`, bajty, do 16 | AI SDK, „Pass input images via `prompt.images`” | do sprawdzenia przez Gateway |

**Gdy model zwróci PNG albo inny rozmiar:** silnik zapisuje plik z rozszerzeniem według typu, który przyszedł (`jpg`, `png`, `webp`; typ rozpoznaje AI SDK z bajtów), a wersja ma ten sam `imagePath` w Firestore. Przyjęcie kopiuje plik bez zmiany obrazu, ze ścieżką według typu (`versionPathOf`). Metadane AI: JPEG przez APP1, PNG przez `iTXt` (`src/lib/aiImageMetadata.ts`), inny typ bez metadanych z wpisem w logu. Rozmiar nie jest sprawdzany: inny rozmiar pokaże się tak, jak przyszedł. `thumbPath` przyjętego zdjęcia to ten sam plik (spec §5), więc przy PNG kafelki pobierają cały plik, kilka MB. Gdy próba pokaże PNG, dodać podgląd JPEG przy przyjęciu.

Plik z własnym pakietem XMP bez znacznika dostaje znacznik jako kolejny `rdf:Description` w tym samym pakiecie (JPEG ma jeden pakiet główny). Pakiet PNG skompresowany albo JPEG z pakietem bez `rdf:RDF` dostaje osobny pakiet.

## 3. Koszt (niezmierzony)

Cennik Gateway z 2026-12-17 dla wszystkich `openai/gpt-image-2*`: wejście 5 USD, wyjście 30 USD za 1 mln tokenów (pola `input` i `output` w `/v1/models`, bez ceny za obraz i bez osobnej ceny tokenów obrazu).

| | Założenie | Wynik |
|---|---|---|
| obraz wyjściowy 1280 × 1280, wysoka jakość | ok. 2100 tokenów (spec §2, tabele stron trzecich) | ok. 0,063 USD |
| obraz wyjściowy 1280 × 1920 | ok. 3200 tokenów (proporcjonalnie do pola) | ok. 0,096 USD |
| zdjęcie wejściowe | najwyżej 2000 tokenów (jak `TOKENS_PER_INPUT_IMAGE` w silniku) | najwyżej 0,01 USD |
| polecenie | ok. 1000 tokenów | 0,005 USD |

- `typicalPerImage` = **0,11 USD**: kwadrat z 3 zdjęciami wychodzi ok. 0,10 USD (0,063 + 0,03 + 0,005), cena przy przycisku zatwierdzona przez użytkownika (spec §10).
- `perImage` = **0,20 USD** (rezerwacja): pion z 6 obrazami wejściowymi (4 zdjęcia, wzór, poprzednia wersja) ok. 0,16 USD, plus 20%.
- **Zdjęć w budżecie** (niezmierzone): próg 35 USD, po tekstach ok. 20–25 USD na zdjęcia, czyli ok. 190–240 zdjęć przy 0,10–0,11 USD. Rezerwacja 0,20 USD sprawia, że przy kilku równoczesnych zdjęciach próg zatrzymuje wcześniej, o najwyżej 0,20 USD na zdjęcie w toku. Dzienny limit osoby 5 USD: najwyżej 25 zdjęć naraz w toku, ok. 45 zdjęć dziennie przy prawdziwym koszcie.
- Gateway podaje koszt wywołania w `providerMetadata.gateway.cost`. Gdy go nie poda, silnik liczy całą rezerwację (0,20 USD), bo obraz nie ma ceny za token w konfiguracji.

## 4. Zmiany w silniku F0

- `AiModelConfig` obrazu: `quality`, `perImage`, `typicalPerImage`. `typicalImageCost(task)` dla serwera. Przeglądarka nie może importować `models.ts`, więc cena przy przycisku to `PHOTO_PRICE_USD` w `photoProposal.ts`, a test unit pilnuje, że jest równa `typicalPerImage`.
- `AiImageTask`: `size(input)` i `record(input)`. `record` liczy worker przed wywołaniem, więc błąd zadania nic nie kosztuje. Wynik trafia do `output` wersji.
- `AI_LIMITS.imagesMonthUsd = 35`: ten sam skrypt `RESERVE` z dodatkowym progiem dla obrazów, liczonym od wszystkich wydatków i rezerwacji miesiąca. Bez drugiego licznika, więc odtworzenie z dziennika działa bez zmian. Kolejność odmów: COMPANY, IMAGES, USER.
- `AiLimits.images` i `imagesRemainingUsd` (od 80% progu, czyli 28 USD). Pola są opcjonalne w typie, bo F2 i F4 budują w przeglądarce puste limity bez nich. Serwer wysyła je zawsze.
- Pasek: `useAiProposal({ media: "image" })` włącza próg zdjęć i teksty ze spec §4. Pola tekstowe bez zmian (test unit tekstów).

## 5. Do sprawdzenia przy pierwszej próbie na produkcji

Robi użytkownik albo agent za jego zgodą, na pierwszych 5 butach (implementation.md §8 pkt 3). Dane z `aiUsage` (koszt, tokeny, czas) i z pliku w `ai-proposals/`.

1. **Wymiary pliku:** kwadrat 1280 × 1280, pion 1280 × 1920. Inne wymiary znaczą, że Gateway pomija `size`: wtedy stop i pytanie do użytkownika.
2. **Format:** czy plik to JPEG (rozszerzenie `.jpg` w `ai-proposals/`). PNG znaczy, że `outputFormat` nie przechodzi: działa dalej, ale pliki są większe.
3. **Jakość:** liczba tokenów wyjścia w `aiUsage.tokensOut` (ok. 2100 dla kwadratu w wysokiej jakości). Dużo mniej znaczy, że `quality` nie przechodzi.
4. **Koszt:** `aiUsage.costUsd` i `costSource: "GATEWAY"` dla kwadratu z 3 zdjęciami i pionu z poprawką. Powyżej 0,15 USD za zdjęcie: pytanie do użytkownika. Potem poprawić `typicalPerImage`, `perImage` (najdroższe wywołanie + 20%) i `PHOTO_PRICE_USD`.
5. **Czas:** `aiUsage.durationMs` względem limitu 3 min (`timeoutMs`) i 4 min wiadomości QStash. Powyżej 2 min: rozważyć niższą jakość.
6. **Metadane:** czy plik z modelu ma XMP `DigitalSourceType` i manifest C2PA (`exiftool -xmp:all -c2pa:all plik`), oraz czy plik przyjęty w `drafts/` ma `trainedAlgorithmicMedia` i nadal ważny C2PA.
7. **Odmowy:** zdjęcia butów dziecięcych (spec §9, ryzyka). Odmowa to stan „Nie udało się”.
