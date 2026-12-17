# F1b. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-16: spec gotowa, kodu brak. F1b wdraża się w etapie 3 ([wdrozenie.md](../../wdrozenie.md) §5, pozycja 3B), z gałęzi `feature/F1-wystawianie` i do niej wraca. `src/modules/drafts` powstaje w F1 K2, więc nazwy z tego modułu sprawdź w kodzie przed startem.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. wygląd: etap „Zdjęcia” i okno zdjęcia w [makiecie D F1](../F1-wystawianie/mockup/wystawianie-d.html), poza różnicami ze spec §4. Osobnej makiety nie ma i nie trzeba jej robić,
3. przetwarzanie obrazu: spec §3. Skrypt właściciela (`skrypt-wlasciciela/obrobka.py`) rozstrzyga o kolorach i kadrze,
4. struktura kodu: `docs/architecture.md` (sekcja „Akcje w tle (F9)”), `docs/testing.md`, potem kod na gałęzi,
5. podział pracy: ten plik.

[proba.md](proba.md) to historia. Rekomendacje w jej tekście, których nie ma w spec, nie obowiązują. Kod makiety i `/home/oskar/.cache/kama-f1b/node/cutout.mts` to wzory, nie kod do wklejenia.

## 1. Warunki startu

Niespełniony warunek 1–3 = stop i informacja dla użytkownika. Bez warunku 4 można zrobić falę 0 i 1. Warunek 5 blokuje falę 2.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Fala 0 F1 K2 jest scalona na `feature/F1-wystawianie` | w `src/modules/drafts` są schemat `DraftPhoto`, `addPhotoVersion` i `requestCutout`. Stan w `progress-k2.md` |
| 2 | Koordynator K2 przyjął ustalenia z §6 „Od F1 K2” | zapis w `progress-k2.md` albo odpowiedź w jego wątku |
| 3 | `npm run check` przechodzi na czystej gałęzi bazowej | uruchomić |
| 4 | Dostęp do projektu Google dev i zgoda na zmiany w nim (§11) | `gcloud projects describe <projekt dev>`. Identyfikator weź z `.env.dev`. **Musi być różny od `kama-obuwie-prod`**. Projekt ma włączone płatności |
| 5 | Fala 1 K2 scalona: etap Zdjęcia i import działają bez F1b | `src/modules/drafts/components/stages/PhotosStage.tsx` ma kafelki i okno zdjęcia |

Wzorce do porównania (tylko na tym komputerze, nie usuwać): 8 surowych zdjęć w `/media/oskar/nvmecommon/obrobka v2/wejscie` (tylko odczyt), oczekiwane wyniki w `/home/oskar/.cache/kama-f1b/wyniki/wzor_b/01.png`–`08.png`, w kolejności nazw plików. Wygładzenie odtwarza `/home/oskar/.cache/kama-f1b/scripts/smooth.mjs` (wartość 1). Gdy surowych zdjęć już tam nie ma, zapytaj użytkownika o 8 innych i porównaj je wzrokowo.

## 2. Pytania na start

Brak. Decyzje są w spec §11. Nowe pytania tylko w przypadkach z §9.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Podstawy, potem usługa i aplikacja (rekomendowany) | C. Osobno silnik F9, usługa, serwer, ekran |
|---|---|---|---|
| Podział | – | po krótkiej fali kontraktu dwóch agentów | czterech agentów |
| Konflikty | brak | **prawie żadne**: usługa ma własny katalog | silnik i operacja czekają na siebie |
| Czas | najdłuższy, w nim czekanie na budowanie obrazu | **krótszy**: usługa uruchamia się w chmurze, gdy powstaje aplikacja | nie krótszy, dochodzi scalanie |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** usługę i aplikację łączy tylko jedno żądanie HTTP z §6. To ocena, nie pomiar.

## 4. Przebieg

```
Fala 0   A1 kontrakty, dokładanie elementów w F9   1 agent, potem review (R1)
Fala 1   U1 usługa i jej wdrażanie             ┐   2 agentów równolegle
         P1 operacja i podmiana pliku          ┘
         scalenie, usługa działa na projekcie dev  koordynator
         ── czeka na falę 1 F1 K2 ──
Fala 2   P1 ekran: etap Zdjęcia, okno zdjęcia      1 agent
Fala 3   R1 review, poprawki: autor                1 recenzent
         V1 sprawdzenie na usłudze dev             1 agent
Fala 4   scalenie do feature/F1-wystawianie        koordynator F1 K2
         odbiór razem z całym wystawianiem         użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, V1 | Opus 5.5 | – |
| A1 | Opus 5.5 | wyjątek: zmienia skrypty Lua silnika F9, od których zależy publikacja ofert. Błąd może zgubić akcję albo wykonać ją dwa razy |
| U1, P1 | Sonnet 5.5 | – |

**Gałęzie.** Główna `feature/F1b-usuwanie-tla` od `feature/F1-wystawianie` po fali 0 K2. Agenci `feature/F1b-a1`, `-u1`, `-p1`, każdy w osobnym worktree. Przed falą 2 dołącz `feature/F1-wystawianie`. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<od orkiestratora, różny dla każdego agenta>`. W nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady. Pełne `npm run check` uruchamia koordynator.
- **Modelu nie uruchamiaj na tym komputerze i nie buduj tu obrazu usługi.** Robi to Cloud Build w projekcie dev.
- **Dev-stack** tylko w fali 2 i V1. Sprawdź `docker ps`: gdy działają dwa, nie uruchamiaj trzeciego, tylko uzgodnij z koordynatorem K2 pracę na jego stacku.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym, zgłasza ją koordynatorowi.

### A1, fala 0

| Co | Pliki |
|---|---|
| `addActionItems` (§6): utworzenie akcji, dołożenie elementów i ponowne uruchomienie zakończonych w jednym skrypcie Lua. Test int, także dwa równoległe wywołania i dołożenie w chwili, gdy kończy się ostatni element | `src/server/background-actions/{store,service}.ts`, test obok istniejących testów silnika |
| Czyste funkcje kadru i kolorów z testem unit. Wartości wzorcowe z `correct_colors` w skrypcie właściciela, dla 6 kolorów | `src/lib/photoFormat.ts` |
| Schemat żądania i odpowiedzi usługi, pusty klient, zmienna `CUTOUT_SERVICE_URL` | `src/integrations/cutout/client.ts`, `src/server/env.ts`, `.env.dev.example`, `apphosting.yaml` |
| `services` w `exclude` w `tsconfig.json`, żeby `next build` nie sprawdzał typów usługi | `tsconfig.json` |

### U1, fala 1: usługa

Pliki: `services/cutout/**`, `scripts/cutout-setup.sh`.

1. **Serwer** na `node:http`: `POST /cutout`, jedno zdjęcie naraz. Przetwarzanie według spec §3, odmowy według §6. Nasłuch dopiero po wczytaniu modelu. Log na zdjęcie: czasy kroków, rozmiar i szczyt pamięci, bez adresów.
2. **Obraz:** `node:22-bookworm-slim`, `npm ci --omit=dev` z `ONNXRUNTIME_NODE_INSTALL=skip` (inaczej paczka pobierze pliki dla kart graficznych), model z przypiętego adresu z `sha256sum -c`:
   `https://huggingface.co/PramaLLC/BEN3/resolve/65375e59851e9ce58ca5033bfa44f4ff75aa00d5/ben3.onnx`, suma `a8aee342cb7742e95cf1a3251201608e0978701c6ddc39598ca1b6fce7ccd4f3`. Adres jest argumentem budowania, żeby w razie potrzeby podać kopię zapasową.
   Kontekst budowania to katalog główny repozytorium (`docker build -f services/cutout/Dockerfile .`), bo usługa używa `src/lib/photoFormat.ts`. W obrazie zachowaj te same ścieżki względne. Model dodaj przed kodem, wtedy zmiana kodu nie wysyła go od nowa.
3. **`services/cutout/cloudbuild.yaml`:** budowanie, wysłanie do Artifact Registry, `gcloud run deploy` ze wszystkimi ustawieniami ze spec §6 i `--no-allow-unauthenticated`. Jeden plik dla dev i produkcji, różnią się tylko podstawieniami (`_REGION` itd.).
4. **`scripts/cutout-setup.sh <dev|prod>`**, bezpieczny przy powtórzeniu. Na `prod` wypisuje projekt i listę zmian i czeka na wpisanie nazwy projektu. Kolejno:
   - włącza potrzebne API i zakłada repozytorium obrazów, które trzyma 3 ostatnie wersje,
   - zakłada konto usługi bez ról i konto budujące z rolami z [dokumentacji](https://docs.cloud.google.com/build/docs/deploying-builds/deploy-cloud-run), zawężonymi, gdzie się da,
   - pierwsze wdrożenie: `gcloud builds submit` z tym samym `cloudbuild.yaml`,
   - `run.invoker` dla konta aplikacji (`FIREBASE_CLIENT_EMAIL`), tylko na tej usłudze,
   - kopia modelu w prywatnym folderze Storage. Sprawdza, że nie ma publicznego adresu,
   - tylko `prod`: wyzwalacz na `^production$` z plikami `services/cutout/**` i `src/lib/photoFormat.ts` oraz sekret `CUTOUT_SERVICE_URL` z dostępem takim jak sekret `AI_GATEWAY_API_KEY`,
   - na końcu wypisuje adres usługi i to, co zostało do zrobienia ręcznie.
5. `services/cutout/README.md` po polsku, do 40 linii: co to jest, jak sprawdzić, jak cofnąć wersję, jak zmienić model, licencje (MIT, DINOv3).
6. Własny `tsconfig.json` i skrypt `npm run typecheck --prefix services/cutout`. Nie wchodzi do `npm run check`. Uruchamia go ten, kto zmienia usługę. Biome obejmuje katalog bez zmian.

W zadaniu U1 uruchamia skrypt **tylko z `dev`**. Część `prod` sprawdza R1 przez czytanie. Składnię polecenia tworzącego wyzwalacz sprawdź w dokumentacji `gcloud`: spec potwierdza samą funkcję, nie nazwy parametrów.

### P1, fala 1 i 2: aplikacja

| Krok | Pliki | Kryteria |
|---|---|---|
| Klient usługi: token przez `google.auth.JWT` z `googleapis` (jest w projekcie, wzór `src/integrations/gmc/auth.ts`), konto Firebase, adres usługi jako odbiorca. Dla adresu `http://` bez tokenu (testy) | `src/integrations/cutout/client.ts` | K15 |
| Operacja F9, zlecanie, stan pokazywany, akcje „Ponów” i „Przywróć” | `src/modules/drafts/server/cutout.ts`, `src/modules/drafts/cutoutState.ts` | K1, K5, K8, K10–K14, K18 |
| Przygotowanie podmienianego pliku w przeglądarce | `src/modules/drafts/client/prepareReplacement.ts` | K7 |
| Testy | `tests/int/**` z nazwą `cutout`, wpis w `tests/drivers/fakeServices.ts` | – |
| **Fala 2:** stan na kafelku, przyciski okna, odświeżanie otwartej karty | `src/modules/drafts/components/cutout/*` i ich osadzenie w etapie Zdjęcia | K6, K7, K9 |

**Dopiski w plikach wspólnych** (każdy tylko swoje linie): `src/modules/background-actions/server/operations.ts`, `src/modules/drafts/server/service.ts`, `src/modules/drafts/actions.ts`, `docs/architecture.md`, `docs/NOTES.md`.

**Zasady dla P1:**
- Wersję zdjęcia zapisuje wyłącznie `addPhotoVersion`. Wersja `cutout` ma stałe id.
- Plik wyniku usługi ma stałą ścieżkę, a `verify` sprawdza tylko, czy istnieje, i w razie potrzeby kończy zapis w Firestore.
- Odświeżanie karty korzysta z istniejącego odpytywania F9 (`useBackgroundActions`). Bez własnej pętli. `router.refresh()` tylko wtedy, gdy zmieniła się liczba gotowych elementów, i nigdy kosztem niezapisanych pól.
- Przekierowań, przejść między etapami i braków etapu nie zmienia.

### Pliki zakazane dla F1b

Schemat wersji roboczej, `stages.ts`, import, hook autozapisu, pozostałe etapy karty (F1 K2), moduł `offers`, silnik F9 poza `addActionItems`, `src/server/ai`, `src/modules/ai`. Osadzenie w `PhotosStage.tsx` uzgodnij z koordynatorem K2, bo miejsce na AI w tym pliku należy potem do F5.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres, pliki dozwolone i zakazane z tabel wyżej, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `spec.md`, ten plik, `tech-notes.md`; dla A1 i P1 także spec F9 §5 i `src/server/background-actions`; dla P1 spec F1 §2 „Zdjęcia po imporcie” i §9 oraz funkcję `stagePhotos` i okno `photo` z `wystawianie-d.js`; dla U1 `proba.md` §4–§5, skrypt właściciela i `cutout.mts` z próby), kryteria, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy może doprecyzować A1, znaczenia nie zmienia.

### F1b

| Kontrakt | Zawartość |
|---|---|
| `addActionItems(actor, operation, { id, title, items, settings })` | gdy akcji nie ma, tworzy ją jak `startBackgroundAction`. Gdy jest: nowe elementy dopisuje na końcu, zakończone uruchamia od nowa z `verify`, aktywne zostawia. Zdejmuje „załatwione” i „zatrzymane”, pominiętych nie rusza. Autor, tytuł i ustawienia zostają pierwsze. Blokady i liczniki w tym samym skrypcie Lua. Element zajęty przez inną akcję = odmowa, nic się nie zmienia |
| `cutoutOperation` | `type: "drafts.cutout"`, `label: "Usuwanie tła"`, `itemNoun` zdjęcie, zdjęcia, zdjęć, `parallelism` 5, bez `repeatRisk`. Element: klucz = id zdjęcia, nazwa = nazwa pliku |
| `requestCutout(actor, photoIds)` | wypełnia miejsce z K2. Pomija zdjęcia z wersją `cutout` i zdjęcia AI. Najpierw `processing` w dokumencie, potem `addActionItems`. Nieudane zlecenie nie cofa wgrania. Akcja: `cutout-{importId}`, a dla zdjęcia bez importu `cutout-{draftId}`. Bez adresu usługi: od razu `ready` z surowym |
| `retryCutout(actor, { photoId })` | blokada osoby, potem to samo co `requestCutout` |
| `restoreCutout(actor, { photoId })` | blokada osoby, ustawia `versionId` na `cutout`. Odmowa, gdy tej wersji nie ma |
| `settleCutout(actor, photo)` | po podmianie albo usunięciu zdjęcia z błędem uruchamia jego element, który kończy się bez wołania usługi. Dzięki temu znika błąd w „Akcjach w tle” |
| `cutoutDisplayState(photo, activeItems)` | tabela ze spec §5, czysta funkcja |
| `callCutoutService({ source, target, signal })` | `done`, `rejected` z powodem, a przy 429, 401 i 403 `RetryableError`. Wszystko inne rzuca zwykły błąd: wynik nieznany |
| `prepareReplacement(file)` | JPEG 1280 × 1280 albo odmowa z tekstem, spec §3 |
| `photoFormat.ts` | rozmiar, margines, suwaki, położenie na płótnie, korekta koloru. Bez zależności i bez składni TypeScript, której Node nie usunie (np. `enum`) |

**`perform` po kolei:** świeży odczyt zdjęcia → brak dokumentu: koniec z „Zdjęcie usunięte” → podmienione: koniec z „Podmienione ręcznie” → podpisane linki → usługa z `context.signal` → `addPhotoVersion`. Gdy zdjęcie usunięto w trakcie, kasuje plik wyniku. Odmowa usługi: `failed` z powodem w dokumencie, potem `DataError` z linkiem „Otwórz zdjęcie”.

### Od F1 K2

Do potwierdzenia przez koordynatora K2 przed startem (warunek 2):

| Co | Dlaczego |
|---|---|
| `addPhotoVersion` działa w transakcji, jest powtarzalne po id wersji, zwraca informację, że zdjęcia już nie ma, a wersja `cutout` nie zmienia `versionId`, gdy używana jest `replaced` | K8 i powtórki F9 |
| `requestCutout` dostaje `actor` jako pierwszy argument | F9 zapisuje autora |
| „Podmień plikiem” (C1) przepuszcza plik przez `prepareReplacement` przed wysłaniem. Do scalenia F1b może wysyłać go bez zmian | K7 |
| Kafelek i okno zdjęcia mają nazwane miejsce na stan obróbki i przyciski. Okno bez „Wytnij ponownie” | spec §4 |
| Usuwanie zdjęcia woła `settleCutout`. **Zmiana po sprawdzeniu przez K2 (2026-12-16):** dokument zdjęcia nie znika od razu, bo usunięcie da się cofnąć (F1 kryt. K11), tylko razem z wersją roboczą albo importem. „Usunięte” znaczy więc: dokumentu nie ma **albo** zdjęcia nie ma w żadnym kolorze ani grupie. Mówi to `isPhotoInUse(photo)` z K2, a `perform` i `settleCutout` używają jej zamiast samego sprawdzenia dokumentu | K14 |

### Testy

Mało, `docs/testing.md`: int `addActionItems` (A1), unit `photoFormat` (A1), int obróbki na udawanej usłudze (P1): sukces, odmowa, 429, zerwane połączenie z zapisanym wynikiem, podmiana w trakcie, odmowa bez blokady. Bez testów komponentów i bez testu z prawdziwym modelem w `npm run check`.

## 7. Scalenie, review, odbiór

**Scalanie:** A1, potem U1, potem P1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check`.

**R1 sprawdza:** równoległe dokładanie elementów i koniec akcji, publikację ofert bez zmian po zmianie silnika, przerwanie w każdym kroku `perform`, spóźniony wynik po podmianie i po usunięciu, zdjęcie przeniesione z importu do karty w trakcie obróbki, dwa „Ponów” naraz, żądania wprost na serwer, adres spoza Storage, podpisane linki w logach, role w skrypcie `prod`, to, że `services/` nie trafia do budowania sklepu, pliki spoza §5.

**V1 na usłudze dev**, wyniki w `tech-notes.md`:
- 8 zdjęć wzorcowych: porównanie z `wzor_b` (tablica obok siebie w `/home/oskar/.cache/kama-f1b/`, nie w repozytorium),
- 30 zdjęć naraz po co najmniej 20 min bezczynności: czas pierwszego i ostatniego, liczba 429, szczyt pamięci, powtórki,
- największe dopuszczalne zdjęcie (60 megapikseli) dwa razy z rzędu na tym samym serwerze,
- usługa z celowo za małą pamięcią i z wersją, która nie startuje (K17), potem powrót do właściwych ustawień. Działa z niej każdy stack, więc uprzedź koordynatora K2,
- każdy stan ze spec §4, podmiana: plik przezroczysty, biały prostokątny, uszkodzony, przy wyłączonej usłudze,
- zamknięcie przeglądarki w trakcie wgrywania i restart kontenera aplikacji w trakcie obróbki.

**Gdy pomiar wyjdzie źle:** ponad 60 s na zdjęcie albo ponad 5 GB pamięci = 4 vCPU i 8 GiB i pomiar jeszcze raz. Mieści się to w koszcie ze spec, więc zgłaszasz, a nie pytasz.

**Scalenie** do `feature/F1-wystawianie` robi koordynator K2, po zielonym `npm run check` i zamkniętym review. Do `main` trafia całe wystawianie razem, po jednym odbiorze użytkownika.

**Przekazanie** w jednej wiadomości: gałąź i SHA, co przeklikać, tabela kryteriów K1–K18 (spełnione, niespełnione, niesprawdzone i dlaczego), pomiary, tablica 8 zdjęć, koszt w projekcie dev, odstępstwa, drobne decyzje, ryzyka, lista z §8.

W commicie scalenia: status spec „wdrożona na gałęzi wystawiania”, opis usługi i `addActionItems` w `docs/architecture.md`, `CUTOUT_SERVICE_URL` w opisie `docs/dev-stack.md`, w `docs/NOTES.md` kolejność uruchomienia z §8.

## 8. Uruchomienie na produkcji (robi użytkownik, osobna decyzja)

Kolejność ma znaczenie: bez kroków 1–3 nowa wersja sklepu nie wystartuje i zostanie poprzednia.

**Stan 2026-12-17: kroki 1–3 są zrobione.** Usługa `cutout` działa w `europe-west4`, sekret `CUTOUT_SERVICE_URL` ma wersję 1, a wyzwalacz `cutout` buduje usługę z gałęzi `production`. Skrypt zatrzymał się na wyzwalaczu (zła nazwa repozytorium, poprawione w skrypcie), więc wyzwalacz i sekret dokończono ręcznie. Na produkcji skryptu nie uruchamiaj ponownie. Zostają kroki 4 i 5.

1. **Połącz GitHuba z Cloud Build** (raz, w przeglądarce): konsola Google Cloud, projekt `kama-obuwie-prod`, Cloud Build → Repositories → 2nd gen → Create host connection → GitHub, region taki jak sklep. Zezwól tylko na repozytorium sklepu, potem „Link repository”.
2. **Uruchom raz `scripts/cutout-setup.sh prod <konto aplikacji>`** (wartość `FIREBASE_CLIENT_EMAIL` z produkcji; `REGION=…`, gdy sklep nie jest w `europe-west4`) na swoim koncie Google. Skrypt pokaże listę zmian i poprosi o potwierdzenie. Na końcu poda adres usługi. Agent może to zrobić tylko za Twoją osobną zgodą.
3. **Sprawdź sekret:** skrypt ma napisać, że `CUTOUT_SERVICE_URL` istnieje, a App Hosting ma do niego dostęp.
4. **Push na `production`** razem z całym wystawianiem. Od teraz usługa wdraża się sama, gdy zmienią się jej pliki.
5. **Sprawdź jeden import:** kilka zdjęć zwykłego buta, potem białe buty, każde zdjęcie osobno.

**Cofnięcie usługi:** konsola → Cloud Run → `cutout` → Revisions → skieruj ruch na poprzednią wersję. Sklep działa wtedy bez zmian.

Backend dev (`dev-testing`) potrzebuje `CUTOUT_SERVICE_URL` w swoim `apphosting.yaml`, adresu usługi dev.

## 9. Zakazy i kiedy zapytać

**Zakazy:** projekt `kama-obuwie-prod` w jakiejkolwiek formie, klucze produkcyjne, push, PR, scalenie do `main`, uruchamianie modelu i budowanie obrazu na tym komputerze, wysyłanie zdjęć poza nasz projekt dev, zdjęcia butów i plik modelu w repozytorium (jest publiczne), usługa dostępna bez logowania, zapis w `/media/oskar/nvmecommon/obrobka v2/`, usuwanie czegokolwiek z `/home/oskar/.cache/kama-f1b`, nowe zależności poza `onnxruntime-node` i `sharp` w usłudze, nowe pola w danych, `any`, `skip`, rozszerzanie zakresu.

**Nie należą do F1b:** użycie surowego zdjęcia jednym kliknięciem, retusz w panelu, zdjęcia już wystawionych produktów, inny kolor tła, ocena jakości przez system, zdjęcia AI (F5).

**Koordynator pyta użytkownika, gdy:** wynik usługi widocznie różni się od wzorca, 4 vCPU i 8 GiB nie wystarcza, koszt przekroczyłby 5 USD miesięcznie, projekt dev nie ma płatności albo uprawnień, `addActionItems` wymaga innej zmiany silnika niż opisana, spec i makieta są sprzeczne poza różnicami ze spec §4, kryterium nie da się spełnić. Pytania zbiera i zadaje razem. Decyzje trafiają do spec §11.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej F1b: stan fal, gałęzie, ostatni commit, co jest wdrożone w projekcie dev, ustalenia z K2, otwarte pytania. Aktualizuje go po każdej fali. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu, `tech-notes.md` zostaje.

## 11. Prompt

```text
Wdróż funkcję F1b: usuwanie tła ze zdjęć w nowym wystawianiu.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Pracujesz z gałęzi
feature/F1-wystawianie i do niej wracasz. Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md i spec.md
w docs/new-version/features/F1b-usuwanie-tla/. Osobnej makiety nie ma: wzorem jest etap „Zdjęcia”
z makiety D F1, a różnice opisuje spec §4.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli warunek 1–3 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje. Pytań na start nie ma.

Potem pracuj dokładnie według implementation.md, wariant B: A1, potem równolegle U1 (usługa)
i P1 (aplikacja), ekran po fali 1 F1 K2, review (R1) i sprawdzenie na usłudze dev (V1).

Zgadzam się na:
- subagentów w osobnych worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F1b-*,
- w projekcie Google dev (nigdy kama-obuwie-prod): włączenie potrzebnych API, konta i role opisane
  w §5, budowanie obrazu w Cloud Build, usługę Cloud Run „cutout” i kopię modelu w Storage,
- wysłanie do projektu dev 8 zdjęć z „/media/oskar/nvmecommon/obrobka v2/wejscie” (folder tylko
  do odczytu),
- dopisanie adresu usługi dev do .env.dev w głównym checkoucie,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db), tylko gdy na maszynie działa
  najwyżej jeden inny.

Nie zgadzam się na push, PR, scalenie do main, jakąkolwiek zmianę albo odczyt w produkcji,
uruchamianie modelu na tym komputerze, wysyłanie zdjęć do usług innych niż nasz projekt dev
ani operacje masowe na wspólnej bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie” w §7.
```
