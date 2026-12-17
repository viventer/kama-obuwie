# F0. Fundament AI

Status: **wdrożona**, odebrana i w `main` 2026-12-16. Spec zaakceptowana 2026-12-14. Instrukcja dla agentów: [implementation.md](implementation.md).
Makieta: brak (D6). Wzór wyglądu: pasek AI z makiety D F1 (`../F1-wystawianie/mockup/wystawianie-d.html`), stany i teksty w §4.

## 1. Cel i problem

F2–F5 (parametry, tytuły, opisy, zdjęcia) i F10 (propozycje odpowiedzi) potrzebują tego samego: wywołania modelu, pilnowania pieniędzy, zapisu propozycji do akceptacji i jednego wyglądu akcji przy polu. F0 robi to raz, żeby żadna funkcja nie wołała modelu sama ([AGENTS.md](../../AGENTS.md) §2).

## 2. Rozpoznanie (2026-12-14)

### W kodzie

- AI w aplikacji nie ma: brak pakietu `ai`, brak wywołań modeli w `src/` i `scripts/`.
- Redis: `@upstash/redis` przez `src/server/redis.ts`. Skrypty Lua na lokalnym Redis działają, sprawdził to F9, razem z pułapkami `cjson` ([tech-notes.md](../F9-akcje-w-tle/tech-notes.md) §1).
- Zmienne serwera tylko przez `src/server/env.ts`, nowa wymagana zmienna musi trafić do `apphosting.yaml` i `.env.dev.example`.
- Testy int zastępują zewnętrzne usługi jednym lokalnym serwerem `tests/drivers/fakeServices.ts`, przekierowując adresy bazowe przez zmienne. Tak samo da się podstawić AI Gateway.
- Produkty (`products`) mają `brand`, `categoryId`, tytuł i `description` (`DescriptionSchema`), więc „podobne oferty” da się czytać z naszego katalogu bez nowych pól.
- Makieta D F1 ma już pasek AI przy polu: „Uzupełnij z AI” / „Zaproponuj tytuły”, „Przygotowuję propozycję. Możesz w tym czasie pracować w innym etapie.”, pole „Co poprawić?” z „Popraw” i „Generuj ponownie”, błąd z „Spróbuj ponownie”, limit „Dzienny limit AI jest wykorzystany. Odnowi się jutro, możesz wpisać treść ręcznie.” Nie ma w niej historii wersji ani rozróżnienia limitu osoby i budżetu firmy.

### Odbiorcy

| Funkcja | Co potrzebuje od F0 |
|---|---|
| F2 Parametry | jedno wywołanie zwraca wiele pól i pytania. Wejście: wycięte zdjęcia (model z obrazem), dane podstawowe, lista parametrów kategorii. Wynik walidowany schematem z enumów Allegro |
| F3 Tytuły | kilka propozycji w jednym wywołaniu, wybór jednej to akceptacja. Kontekst: tytuły podobnych ofert |
| F4 Opisy | tekst sekcji z gotowego albo własnego polecenia, „Wygeneruj teksty” dla wielu sekcji. Kontekst: opisy podobnych ofert. Wynik w strukturze `DescriptionRow` ze zmienną `{kolor}` |
| F5 Zdjęcia | generowanie obrazu ze zdjęć wariantu (wejście: obrazy), trwa dłużej, koszt widoczny przy akcji, porównanie z oryginałem |
| F10 Odpowiedzi | wywołania bez osoby (autor „System”, zadanie F9), do budżetu globalnego. Stany dodatkowe: pytania, wybór wariantu. Dane osobowe kupujących w treści. Własny zapis stanu w `customerThreads.proposal` (spec F10 §5, do poprawki według P3) |

### Na zewnątrz

| Fakt | Źródło |
|---|---|
| AI SDK 7. Model wybierany napisem `dostawca/model`. Dane strukturalne: `generateText` z `output: Output.object({ schema })` (Zod) | docs: vercel.com/docs/ai-gateway/authentication-and-byok, ai-sdk.dev/docs/ai-sdk-core/generating-structured-data |
| Poza Vercel: klucz `AI_GATEWAY_API_KEY`. Aplikacja nie musi działać na Vercel, potrzebne konto Vercel do utworzenia klucza | docs: vercel.com/docs/ai-gateway |
| Bez marży: ceny dostawców. Kredyty przedpłacone, opcjonalne automatyczne doładowanie z miesięcznym limitem. Darmowy miesięczny kredyt na część modeli (kwota nieopisana) | docs: vercel.com/docs/ai-gateway/pricing |
| Budżety w Gateway per zespół, projekt, **klucz API** albo członek zespołu; po przekroczeniu odpowiedź 402 | docs: vercel.com/docs/ai-gateway (strony budżetów nie czytano: *assumed* szczegóły powiadomień) |
| Koszt każdej odpowiedzi w USD: `providerMetadata.gateway.cost`, `generationId`; dokładny koszt później przez `GET /v1/generation?id=`; saldo przez `GET /v1/credits` | docs: vercel.com/docs/ai-gateway/sdks-and-apis/rest-api |
| Gateway nie przechowuje promptów i odpowiedzi. Zero Data Retention u dostawców: przełącznik zespołu (0,10 USD za 1000 zapytań) albo per zapytanie `zeroDataRetention: true`; wymaga kupionych kredytów | docs: vercel.com/docs/ai-gateway/security-and-compliance/zdr |
| Zapasowe modele: `providerOptions.gateway.models`, wybór dostawcy `order`/`only` | docs: vercel.com/docs/ai-gateway/models-and-providers |
| Limity zapytań Gateway: bez liczb, płatny poziom znosi limity darmowego, przekroczenie 429 | docs: vercel.com/docs/ai-gateway/rate-limits |
| Modele obrazów są w Gateway (np. `openai/gpt-image-2.5-sunburst`, `bfl/flux-kontext-pro`), cena za obraz w `/v1/models`. Edycja z obrazem wejściowym: Vercel o niej wspomina, składni przez Gateway nie potwierdzono | docs częściowo, reszta *assumed*: rozstrzyga badanie F5 (1D) |
| Wyszukiwanie ofert innych sprzedawców w API Allegro (`/offers/listing`) nie jest dostępne dla zwykłych aplikacji | *assumed*, nie sprawdzano: dlatego „podobne oferty” = nasz katalog |

### Szacunek kosztów (do potwierdzenia cenami modeli)

Skala z plan.md: 20–30 modeli miesięcznie, średnio ok. 3 kolory.

| Co | Założenie | Miesięcznie |
|---|---|---|
| Teksty F2–F4 | ok. 20 wywołań na model, średnio 5 tys. tokenów, model średniej klasy | 3–12 USD |
| Zdjęcia F5 | 3 kolory × najwyżej 2 zdjęcia AI (D2) × 2 próby = ok. 12 obrazów na model, 0,04–0,20 USD za obraz | 12–60 USD |
| F10 | spec F10 §6 | do 2 USD |

**Wniosek:** budżet 50 USD wyznaczają zdjęcia, nie teksty. Model obrazów musi kosztować najwyżej ok. 0,10 USD za obraz (ok. 30 USD miesięcznie), inaczej budżet skończy się przed końcem miesiąca. To warunek dla badania 1D i spec F5.

## 3. Przepływ

### 3.1. User stories

- Jako osoba wystawiająca klikam „Zaproponuj tytuły” (albo inną akcję AI przy polu), pracuję dalej w innym etapie, a propozycja pojawia się przy polu, także gdy w międzyczasie zamknąłem kartę.
- Poprawiam propozycję krótkim poleceniem („krócej, bez słowa damskie”) albo generuję ją ponownie. Gdy nowa wersja jest gorsza, wracam strzałkami do poprzedniej i ją akceptuję.
- Gdy wyczerpię swój dzienny limit albo firma miesięczny budżet, wiem, który i kiedy się odnowi, i wpisuję treść ręcznie.
- Jako właściciel mam pewność, że AI nie wyda więcej niż 50 USD w miesiącu i że nic nie trafia do oferty ani do klienta bez kliknięcia człowieka.
- Jako autor funkcji F2–F5 i F10 dostaję gotowe wywołanie modelu z limitami, zapisem propozycji, historią, dziennikiem i paskiem akcji. Piszę tylko prompt, schemat wyniku i to, co robi akceptacja.

### 3.2. Jedna propozycja od kliknięcia do akceptacji

1. **Klik** „Generuj”, „Popraw” albo „Generuj ponownie”. Akcja funkcji (np. F3 `generateTitles`) czyta po stronie serwera swoje dane i woła `requestProposal` z F0.
2. **F0 sprawdza i rezerwuje** w jednym skrypcie Redis: limit osoby (5 USD, 200 wywołań dziennie), bezpiecznik „Systemu” (200 wywołań dziennie) i budżet firmy (50 USD w miesiącu). Rezerwuje najwyższy możliwy koszt tego wywołania (§5.3). Brak miejsca: odpowiedź „limit” z rodzajem i datą odnowienia, bez wywołania modelu.
3. **F0 oznacza pole jako „generowanie”** w `aiProposals`. Gdy pole już się generuje, zwraca trwające generowanie i nic nie zleca (podwójny klik, druga osoba).
4. **Zlecenie.** Wejście trafia do Redis na 10 minut, a jego identyfikator jako wiadomość QStash do workera F0. Akcja kończy się w czasie poniżej 1 s. Gdy wysłanie wiadomości się nie uda, F0 zwalnia rezerwację, zdejmuje „generowanie” i zwraca błąd „Nie udało się wygenerować propozycji. Spróbuj ponownie.”
5. **Worker** zajmuje zlecenie: jednym poleceniem odczytuje i usuwa jego wejście z Redis (`GETDEL`), więc druga doręczona wiadomość nic nie robi (D11). Potem woła model przez AI Gateway z limitem czasu, sprawdza wynik schematem Zod zadania i jego dodatkowym sprawdzeniem, zapisuje nową wersję (obraz do Storage), rozlicza rezerwację prawdziwym kosztem i dopisuje wpis do dziennika. Przy błędzie zapisuje stan „błąd”. Na koniec woła opcjonalne `onResult` zadania (np. F10 aktualizuje wątek).
6. **Przeglądarka** odczytuje stan pola co 2 s, dopóki trwa generowanie, i pokazuje nową wersję.
7. **Akceptacja** to akcja funkcji: zapisuje wynik u siebie (np. tytuł w wersji roboczej) i woła `markProposalAccepted`. F0 nigdy nie zapisuje wyniku AI poza `aiProposals`.
8. **Zamknięcie błędu** to akcja funkcji, która woła `dismissError`. W stanie „Błąd” (także przy przeterminowanym generowaniu) F0 zeruje istniejące pola `error` i `generating`, bez nowego pola. Pole wraca do stanu z wersji: Propozycja albo Zaakceptowane, a bez wersji do Brak. Pieniądze nieudanego wywołania zostają wydane, a spóźniony wynik przeterminowanego generowania przepada. W innym stanie nic się nie zmienia. Dziś używa tego tylko F5 („Anuluj” na kafelku „Nie udało się”).

**Dlaczego zlecenie, a nie zwykła akcja serwera** (decyzja projektanta, do weta). Next 16 wysyła akcje serwera z jednej karty po kolei („one at a time per client”, `node_modules/next/dist/docs/app/guides/server-actions.md`). Generowanie trwające 5 s – 3 min jako akcja zablokowałoby na ten czas autozapis karty modelu i każde inne kliknięcie. Generowanie w odpowiedzi na żądanie przeglądarki nie przetrwałoby też zamknięcia karty, a Cloud Run może dławić procesor po wysłaniu odpowiedzi (`checkout/server/service.ts`). Pojedyncza wiadomość QStash to nie akcja grupowa z [AGENTS.md](../../AGENTS.md) §6: nie trafia do zakładki „Akcje w tle”, a jej stan zostaje przy polu, tak jak §6 wymaga dla AI.

### 3.3. Kto i jak woła F0

| Wołający | Autor w dzienniku | Limit osoby | Budżet firmy |
|---|---|---|---|
| osoba w panelu (F2–F5, F10 przy ponownym generowaniu, poprawce i odpowiedziach na pytania) | jej `uid` | tak | tak |
| zadanie automatyczne F9 (F10 po pobraniu wiadomości) | „System” | nie, bezpiecznik 200 wywołań dziennie | tak |

## 4. Stany

F0 nie ma ekranu. Daje **pasek AI** przy polu i hook ze stanem. Treść propozycji (lista tytułów, pola parametrów, sekcja opisu, zdjęcie, pytania F10) rysuje funkcja, bo w każdej wygląda inaczej. Wzór wyglądu: pasek AI z makiety D F1 (`features/F1-wystawianie/mockup/wystawianie-d.js`, funkcja `aiBar`). Makiety komponentu nie ma (D6). Teksty niżej są wiążące, układ wynika z makiety D F1.

| Stan | Kiedy | Pasek pokazuje | Treść funkcji |
|---|---|---|---|
| Brak | brak wersji i nic się nie generuje | przycisk akcji z ikoną `sparkles`, tekst od funkcji („Zaproponuj tytuły”, „Uzupełnij z AI”, „Generuj tekst”) | pole puste albo wpisane ręcznie, edycja działa |
| Generowanie | pierwsza wersja albo „Generuj ponownie” w toku | `loader-circle` i „Przygotowuję propozycję. Możesz w tym czasie zająć się czymś innym.” Przyciski AI niewidoczne, jak w `aiBar` | poprzednia wersja, jeśli była, wyszarzona |
| Poprawka | generowanie z poleceniem „Co poprawić?” w toku | „Poprawiam według polecenia: „krócej, bez słowa damskie”.” | jak wyżej |
| Propozycja | ostatnia pokazana wersja nie jest zaakceptowana | pole „Co poprawić?” (do 500 znaków) z „Popraw”, „Generuj ponownie”, a przy 2+ wersjach przełącznik „‹ Wersja 2 z 3 ›”. Przy wersji z poprawki podpowiedź z treścią polecenia | propozycja i przycisk akceptacji funkcji |
| Zaakceptowane | pokazana wersja jest zaakceptowana | `check` i „Zaakceptowano 14:02, Anna”, „Generuj ponownie” i przełącznik wersji | wartość w polu jest zwykłą treścią, edycja działa |
| Błąd | ostatnie generowanie się nie udało albo „generowanie” trwa dłużej niż limit czasu zadania i 60 s | „Nie udało się wygenerować propozycji. Spróbuj ponownie.” z „Spróbuj ponownie”. Przełącznik wersji, jeśli były | poprzednia wersja, jeśli była |
| Limit osoby | dzienny limit osoby (D3) | „Twój dzienny limit AI jest wykorzystany. Odnowi się o północy, możesz wpisać treść ręcznie.” Przyciski AI niewidoczne, jak w `aiBar` do odnowienia | edycja ręczna działa, wcześniejsze wersje dostępne |
| Limit firmy | budżet miesięczny (D4) | „Miesięczny budżet AI jest wykorzystany. Odnowi się 1 stycznia, możesz wpisać treść ręcznie.” (miesiąc odmieniony) | jak wyżej |

- **Budżet blisko końca:** gdy wydano co najmniej 80% (40 USD), pasek w stanach Brak, Propozycja, Zaakceptowane i Błąd ma dopisek „Budżet AI na grudzień: zostało 9,80 USD.”
- **Koszt przy akcji:** tylko gdy funkcja o to poprosi (F5): „ok. 0,08 USD” obok przycisku, z ceny zadania w konfiguracji.
- **Ładowanie:** stan przychodzi z serwera razem ze stroną funkcji, więc pasek nie ma własnego stanu ładowania.
- **Brak uprawnień:** pasek nie istnieje poza panelem. Odczyt i akcje wymagają `panel.access` jak cały panel.
- **Częściowa porażka:** jedno wywołanie daje jedną wersję albo błąd. Gdy funkcja zleca kilka pól naraz (F4 „Wygeneruj teksty”), każde pole ma swój stan; błąd jednego nie zatrzymuje innych.
- **Klawiatura:** Enter w „Co poprawić?” wysyła poprawkę, strzałki przełącznika mają etykiety „Poprzednia wersja” i „Następna wersja”.

**Akcje grupowe** ([AGENTS.md](../../AGENTS.md) §6): brak. Generowanie AI zostaje przy polu (§6 wprost). Zadania automatyczne F10 zleca F9.

## 5. Dane

### 5.1. Firestore `aiProposals/{subjectKey}`

Jedno pole, które AI wypełnia: tytuł koloru, parametry modelu, sekcja opisu, zdjęcie AI, odpowiedź w wątku. `subjectKey` buduje funkcja, np. `draft_8Fq2_title_c1`, `thread_msg_123_reply` (bez `/`).

```ts
const AiProposalVersion = z.object({
  n: z.number().int().positive(),              // 1, 2, 3… rośnie także po usunięciu starych
  output: z.unknown(),                         // wynik zgodny ze schematem zadania (czyta funkcja swoim schematem)
  imagePath: z.string().nullable(),            // Storage, tylko zadania obrazów
  instruction: z.string().max(500).nullable(), // „Co poprawić?”
  basedOn: z.number().int().nullable(),        // wersja, którą poprawiano
  taskId: z.string(), promptVersion: z.number().int(), model: z.string(),
  costUsd: z.number(),
  createdBy: z.string(),                       // uid albo "system"
  createdAt: z.string(),
});

const AiProposal = z.object({
  subjectKey: z.string(),
  feature: z.enum(["F2", "F3", "F4", "F5", "F10", "DEMO"]),
  generating: z.object({
    jobId: z.string(), startedAt: z.string(), by: z.string(),
    expiresAt: z.string(),                     // startedAt + limit czasu zadania + 60 s, potem „Błąd” (D14)
    instruction: z.string().max(500).nullable(), basedOn: z.number().int().nullable(),
  }).nullable(),
  error: z.object({ reason: z.enum(["FAILED", "INVALID_OUTPUT", "TIMEOUT"]), at: z.string() }).nullable(),
  versions: z.array(AiProposalVersion).max(10),
  accepted: z.object({ n: z.number().int(), by: z.string(), at: z.string(), edited: z.boolean() }).nullable(),
  updatedAt: z.string(),
  expireAt: z.date(),                          // updatedAt + 30 dni, polityka TTL Firestore
});
```

- Najwyżej 10 wersji. Przy jedenastej znika najstarsza niezaakceptowana. Zaakceptowana zostaje zawsze.
- `edited` przy akceptacji: funkcja mówi, czy człowiek zmienił treść przed akceptacją (ocena promptów, D10 #12).
- Zapis zmian stanu w transakcji: rozpoczęcie generowania sprawdza `generating`, zapis wyniku sprawdza `jobId`. Spóźniony wynik starego zlecenia nie nadpisuje nowszego.
- Obrazy: `ai-proposals/{subjectKey}/{n}-{jobId}.png` w Storage, bez publicznego adresu. Funkcja przy akceptacji kopiuje obraz do swoich zdjęć (F5). Worker usuwa plik razem z wersją. Pliki po dokumentach usuniętych przez TTL sprząta reguła cyklu życia Storage: 40 dni na tym przedrostku.

### 5.2. Firestore `aiUsage/{id}`

Jeden dokument na każde wywołanie modelu. Odmowa z powodu limitu nie jest wywołaniem i nie ma wpisu.

```ts
const AiUsage = z.object({
  at: z.string(), month: z.string(), day: z.string(),  // "2026-12", "2026-12-14", czas polski
  actor: z.string(),                                   // uid albo "system"
  feature: z.string(), taskId: z.string(), promptVersion: z.number().int(),
  model: z.string(),                                   // model, który odpowiedział (także zapasowy)
  generationId: z.string().nullable(),
  tokensIn: z.number().int(), tokensOut: z.number().int(), images: z.number().int(),
  costUsd: z.number(), costSource: z.enum(["GATEWAY", "ESTIMATE"]),
  outcome: z.enum(["OK", "INVALID_OUTPUT", "FAILED", "TIMEOUT"]),
  durationMs: z.number().int(),
  expireAt: z.date(),                                  // at + 13 miesięcy
});
```

Bez treści promptów, odpowiedzi i danych osobowych. Kilka tysięcy wpisów miesięcznie, koszt pomijalny.

### 5.3. Redis

| Klucz | Zawartość | Wygasa |
|---|---|---|
| `ai:spend:month:{YYYY-MM}` | rozliczony koszt firmy w mikrodolarach | 40 dni |
| `ai:spend:user:{uid}:{YYYY-MM-DD}`, `ai:calls:user:{uid}:{YYYY-MM-DD}` | koszt i liczba wywołań osoby | 2 dni |
| `ai:calls:system:{YYYY-MM-DD}` | liczba wywołań „Systemu” | 2 dni |
| `ai:reservations` | rezerwacje w toku: zlecenie → kwota, osoba, dzień, miesiąc, termin | wpis po 5 min od terminu zadania |
| `ai:job:{jobId}` | wejście zlecenia dla workera, usuwane przy zajęciu. Przy F10 zawiera treść rozmowy (D12) | 10 min |

- **Rezerwacja** w jednym skrypcie Lua: rozliczone + rezerwacje w toku + nowa rezerwacja ≤ limit, dla osoby i firmy naraz. Po wywołaniu skrypt usuwa rezerwację i dodaje prawdziwy koszt. Rezerwacja po terminie liczy się jak wydana w całości (ostrożnie: wywołanie mogło się odbyć).
- **Najwyższy możliwy koszt:** tekst: szacowane tokeny wejścia (znaki / 3 plus stała na obraz wejściowy) × cena wejścia + `maxOutputTokens` × cena wyjścia; obraz: cena za obraz × liczba obrazów. Ceny w konfiguracji modelu (§9). Prawdziwy koszt: `providerMetadata.gateway.cost`, a gdy go brak, szacunek z tokenów i `costSource: "ESTIMATE"`.
- **Utrata licznika:** gdy klucza miesiąca albo dnia osoby nie ma, serwer odtwarza go sumą `costUsd` z `aiUsage` (odczyt samych kwot i sumowanie w kodzie, D13) i zapisuje warunkowo (NX). Usuwanie kluczy (eviction) w Redis sklepu ma być wyłączone, użytkownik potwierdza to w panelu Upstash przy uruchomieniu F9 (F9 `implementation.md` §8), więc to zabezpieczenie na awarię.
- Czas polski: dzień i miesiąc liczone w `Europe/Warsaw`.

### 5.4. Wejścia akcji i odczyt

```ts
const ProposalInstruction = z.string().trim().min(1).max(500);
const ProposalKeys = z.array(z.string().regex(/^[A-Za-z0-9_-]{1,200}$/)).min(1).max(50);
```

`GET /api/ai/proposals?keys=a,b` (sesja panelu) zwraca stan pól i stan limitów osoby: `{ proposals: AiProposalView[], limits: { user: "OK" | "LIMIT", company: "OK" | "LIMIT", remainingUsd: number | null } }`. `remainingUsd` tylko od 80%. To ten sam wyjątek od `docs/architecture.md` co odczyt F9: przeglądarka wysyła akcje po kolei, więc częsty odczyt nie może być akcją.

## 6. Wywołania zewnętrzne

| Usługa | Wywołanie | Koszt |
|---|---|---|
| Vercel AI Gateway | AI SDK 7, `generateText` z `Output.object` (tekst), generowanie obrazu (F5), klucz `AI_GATEWAY_API_KEY`, opcjonalny `AI_GATEWAY_BASE_URL` dla testów | ceny dostawców bez marży, z budżetu 50 USD (§2). Własne zużycie F0: zadanie testowe, centy |
| Vercel AI Gateway | ZDR per zapytanie dla zadań z danymi osób (F10, D9). Zakaz trenowania na danych, jeśli dostępny bez opłaty | ok. 0,10 USD za 1000 zapytań ZDR |
| QStash | jedna wiadomość na generowanie, `retries: 3` tylko dla doręczenia (D11). Błąd przed zajęciem zlecenia: 500 i ponowne doręczenie. Po zajęciu zawsze 200 | w planie QStash (kilka tysięcy wiadomości miesięcznie) |
| Firestore, Storage | `aiProposals`, `aiUsage`, obrazy propozycji | pomijalny |

- **Limit czasu:** tekst 60 s, obraz 3 min (D10 #5), w granicy 4 min na wiadomość z F9. `AbortSignal` przerywa wywołanie.
- **Ponowienia:** AI SDK `maxRetries: 1` dla tekstu z rezerwacją na obie próby (D20), `0` dla obrazów (D17). Zapasowy model z konfiguracji przez `providerOptions.gateway.models`. Odpowiedź 402 z Gateway (budżet klucza) to błąd z logiem `ai budget exceeded at gateway`: znaczy, że nasz licznik się rozjechał.
- **Druga blokada:** budżet na kluczu w panelu Vercel (prod 50 USD, dev 15 USD, D1) i kredyty bez automatycznego doładowania.

## 7. AI

### 7.1. Zadanie

Każda funkcja opisuje swoje wywołanie jako zadanie:

```ts
defineAiTask({
  id: "F3.titles",                    // unikalne, w dzienniku
  feature: "F3",
  version: 1,                         // podbijane przy każdej zmianie promptu
  model: "titles",                    // klucz w konfiguracji modeli (§9)
  kind: "text",                       // albo "image"
  zeroDataRetention: false,           // true dla F10
  timeoutMs: 60_000,
  maxOutputTokens: 800,
  system: "…",                        // stały tekst, po polsku
  build: (input) => ({ prompt, images }),  // wiadomość z danymi, obrazy wejściowe ze Storage
  output: TitlesOutputSchema,         // Zod; dla parametrów budowany z enumów Allegro (F2)
  check: (output, input) => null | "powód", // np. F3 długość tytułu, F10 kwoty i daty
  onResult: async (subjectKey, result) => {}, // opcjonalnie, np. F10 stan wątku
})
```

### 7.2. Zasady

- **Tylko przez F0.** Pakiet `ai` wolno importować tylko w silniku F0 (`src/server/ai`) i w kliencie `src/integrations/ai`. Pilnuje tego Biome (`noRestrictedImports`).
- **Dane to nie polecenia.** Teksty z katalogu, od klientów i z odpowiedzi na pytania idą do modelu przez `untrusted(etykieta, tekst)`: oddzielony blok z opisem, że to dane. Polecenie „Co poprawić?” to polecenie użytkownika, do 500 znaków.
- **Poprawka:** model dostaje poprzednią wersję i polecenie, oprócz zwykłego wejścia.
- **Prompty w kodzie**, w pliku zadania w module funkcji. Wersja zapisuje się w każdej wersji propozycji i w dzienniku. Zasady stylu osobno od reguł stałych: [F12](../F12-instrukcje-ai/spec.md) §3. Po F12 zasady stylu są w Firestore (`aiRules`), zadanie deklaruje `rules` i `system(rules)`, a wersja propozycji i dziennik dostają `rulesVersion` (F12 §6.3, §7).
- **Testy promptów (D8), darmowe, w `npm run check`:** dla każdego zadania stałe wejście z `tests/fixtures/ai/`, z którego test buduje wiadomość i porównuje ją z zapisanym wzorem, oraz kilka zapisanych odpowiedzi (poprawna, niezgodna ze schematem, odrzucona przez `check`). Plik `prompts.lock.json` trzyma wersję i skrót treści każdego promptu: zmiana treści bez podbicia wersji zatrzymuje test.
- **Kontekst z podobnych ofert** (D10 #7): `findSimilarProducts(actor, { categoryId, brand })` w `offers/server/queries.ts` (D18). 5 najnowszych produktów tej samej kategorii i marki, gdy mniej niż 3, dopełnione tą samą kategorią. Zwraca tytuł i teksty opisu bez HTML, bez cen, stanów i identyfikatorów Allegro. Zapytanie po `categoryId`, filtr marki w pamięci (476 produktów, bez nowego indeksu). Funkcja sama decyduje, czy go użyć (F3, F4).
- **Modele** wybierają F2–F5 i F10 w swoich spec, z akceptacją kosztu przez użytkownika (D10 #8). Model obrazów najwyżej ok. 0,10 USD za obraz (§2).

## 8. Kryteria akceptacji

**Pieniądze i limity**
- [ ] K1. 20 równoległych zleceń przy budżecie bliskim 50 USD: suma rozliczonych kosztów i rezerwacji nigdy nie przekracza limitu, nadmiarowe zlecenia dostają „limit firmy” bez wywołania modelu.
- [ ] K2. Osoba, która wydała 5 USD albo wykonała 200 wywołań w danym dniu, dostaje „limit osoby”. Inna osoba generuje dalej. O północy czasu polskiego limit się odnawia.
- [ ] K3. Po 50 USD w miesiącu każde zlecenie, także „Systemu”, dostaje „limit firmy”. 1. dnia następnego miesiąca działa znowu.
- [ ] K4. Rozliczenie zastępuje rezerwację prawdziwym kosztem z Gateway. Rezerwacja po terminie liczy się w całości. Brak kosztu w odpowiedzi daje szacunek z `costSource: "ESTIMATE"`.
- [ ] K5. Po usunięciu kluczy Redis liczniki odtwarzają się z `aiUsage` i blokada działa dalej.
- [ ] K6. „System” nie ma limitu osoby, ma bezpiecznik 200 wywołań dziennie i liczy się do budżetu firmy.

**Propozycje**
- [ ] K7. Podwójne kliknięcie i dwie osoby naraz dają jedno wywołanie modelu i jedną nową wersję. Tak samo wiadomość QStash doręczona dwa razy.
- [ ] K8. Wynik zapisuje się, gdy przeglądarka została zamknięta w trakcie. Po powrocie pole pokazuje nową wersję.
- [ ] K9. Wynik niezgodny ze schematem albo odrzucony przez `check` daje stan „Błąd”, jest w dzienniku z kosztem i liczy się do limitów. Nie trafia do `versions`.
- [ ] K10. Przekroczenie limitu czasu przerywa wywołanie i daje „Błąd”. Generowanie, które wisi dłużej niż limit czasu i 60 s, jest pokazywane jako „Błąd” i da się je ponowić. Spóźniony wynik starego zlecenia nie nadpisuje nowszego.
- [ ] K11. Jedenasta wersja usuwa najstarszą niezaakceptowaną. Zaakceptowana zostaje. Przełącznik pokazuje każdą zapisaną wersję.
- [ ] K12. Silnik F0 zapisuje wyłącznie do `aiProposals`, `aiUsage`, Storage `ai-proposals/` i Redis. Wynik trafia do danych funkcji tylko przez jej akcję akceptacji (sprawdza review i test akceptacji zadania testowego).
- [ ] K13. Poprawka wysyła do modelu poprzednią wersję i polecenie. Wersja zapisuje `instruction` i `basedOn`.

**Dziennik, prompty, dostęp**
- [ ] K14. Każde wywołanie modelu, udane i nieudane, ma wpis w `aiUsage` z kosztem. Wpis nie zawiera treści promptu ani odpowiedzi.
- [ ] K15. Zmiana treści promptu bez podbicia wersji zatrzymuje `npm run check`.
- [ ] K16. Import pakietu `ai` poza `src/server/ai` i `src/integrations/ai` zatrzymuje lint.
- [ ] K17. Zadanie z `zeroDataRetention: true` wysyła tę opcję do Gateway, inne nie.
- [ ] K18. `findSimilarProducts` zwraca najwyżej 5 produktów tej marki i kategorii, dopełnia kategorią, bez cen.
- [ ] K19. Odczyt stanu i akcje wymagają `panel.access` (macierz uprawnień). Strona demonstracyjna i zadanie testowe nie istnieją na produkcji.
- [ ] K20. Od 80% budżetu pasek pokazuje pozostałą kwotę; komunikaty limitu osoby i firmy mają teksty z §4.

## 9. Zarys implementacji

Dwa miejsca w kodzie, jak w F9, bo moduły zależą od siebie w jedną stronę:

| Miejsce | Zawiera | Kto importuje |
|---|---|---|
| `src/integrations/ai/` | klient AI Gateway (AI SDK), odczyt kosztu wywołania | tylko silnik |
| `src/server/ai/` (silnik) | `defineAiTask` i typy, konfiguracja modeli i limitów (`models.ts`, `limits.ts`), rezerwacje w Redis (Lua), `requestProposal`, `executeJob`, zapis propozycji, `markProposalAccepted`, dziennik, `untrusted`, `estimateCost` | moduły funkcji |
| `src/modules/ai/` | rejestr zadań (`server/tasks.ts` importuje zadania funkcji), worker i odczyt stanu, pasek i hook (`components/AiProposalBar.tsx`, `hooks/useAiProposal.ts`), zadanie testowe i strona demonstracyjna | `src/app`; komponenty także strony funkcji |

- Route'y: `POST src/app/api/jobs/ai-proposals/route.ts` (`qstashPostHandler`), `GET src/app/api/ai/proposals/route.ts` (`guardRoute`).
- Konfiguracja modeli: jeden plik z wpisem na zadanie: model, zapasowe modele, ceny (wejście i wyjście za 1 mln tokenów albo za obraz). Konkretne modele dopisują F2–F5 i F10. F0 ma tylko wpis zadania testowego z tanim modelem.
- Zmienne: grupa `ai` w `src/server/env.ts` (`AI_GATEWAY_API_KEY` wymagany, `AI_GATEWAY_BASE_URL` opcjonalny), wpisy w `apphosting.yaml` i `.env.dev.example`. Backend `dev-testing` też potrzebuje klucza (dev), inaczej nie wystartuje (`docs/NOTES.md`).
- Testy int: Gateway zastępuje `tests/drivers/fakeServices.ts` przez `AI_GATEWAY_BASE_URL` (koszt w odpowiedzi, błędy, opóźnienie, 402). Zlecenia przez podpisane wiadomości wprost do workera, jak w F9.

## 10. Decyzje i otwarte pytania

| Data | Decyzja / pytanie | Zatwierdził |
|---|---|---|
| 2026-12-14 | Zakres z plan.md §5 F0 i §2, odbiorcy F2–F5 i F10 | orkiestrator (prompt) |
| 2026-12-14 | D1. Klucz AI Gateway: teraz zespół Vercel, ok. 20 USD kredytów bez automatycznego doładowania, klucz „dev” z budżetem Gateway 15 USD/mies. w `.env.dev` (1D, testy, sprawdzanie). Klucz „prod” z budżetem 50 USD na liście „Produkcja” przed wdrożeniem F2–F5 | użytkownik |
| 2026-12-14 | D2. AI generuje najwyżej 2 zdjęcia **na kolor** (miniaturka i zdjęcie w użyciu), reszta zdjęć jest prawdziwa. Zgodne z plan.md i makietą D F1 | użytkownik |
| 2026-12-14 | D3. Limit osobisty: 5 USD i 200 wywołań dziennie, odnawia się o północy czasu polskiego, zmiana przez wdrożenie | użytkownik |
| 2026-12-14 | D4. Jeden budżet 50 USD/mies. dla wszystkiego, także F10. Po przekroczeniu staje każde AI, ręczna praca działa. Od 80% pasek pokazuje pozostałą kwotę | użytkownik |
| 2026-12-14 | D6. Bez makiety komponentu. Wzór: pasek AI z makiety D F1, brakujące stany (historia, limit firmy, poprawka, zaakceptowane) opisane w §4. Ryzyko: F2–F5 mogą je narysować różnie, pilnuje tego review | użytkownik |
| 2026-12-14 | D7. Bez widoku zużycia na start. Pomysł zapisany w `docs/NOTES.md`, żeby wrócić, gdy dziennik będzie miał dane | użytkownik |
| 2026-12-14 | D8. Testy promptów tylko darmowe w `npm run check` (budowanie promptu, walidacja wyniku, pilnowanie wersji). Bez skryptu na prawdziwym modelu; jakość tekstów sprawdza człowiek przy odbiorze F2–F4 i F10 | użytkownik |
| 2026-12-14 | D5. Historia wersji na serwerze (Firestore, nowa kolekcja), ostatnie 10 wersji pola, strzałki „‹ 2 z 3 ›”, usuwane 30 dni po ostatniej zmianie | użytkownik |
| 2026-12-14 | D9. Zero Data Retention tylko w zadaniach z danymi osób (F10). F2–F5 bez ograniczenia wyboru modeli | użytkownik |
| 2026-12-14 | D10. Lista 13 domyślnych zaakceptowana: licznik i rezerwacja w Redis (czas polski), odtworzenie z dziennika, bez strumieniowania, jedno generowanie naraz na pole i zapis na serwerze, limity czasu 60 s / 3 min i liczenie nieudanych, dziennik bez treści 13 miesięcy, podobne oferty (5, kategoria i marka), modele wybierają F2–F5 i F10, zadanie testowe i strona demonstracyjna poza produkcją, bezpiecznik „Systemu” 200 dziennie, polecenie do 500 znaków i dane jako dane, zapis akceptacji z „edytowano”, teksty limitów | użytkownik |
| 2026-12-14 | P1. Generowanie jako pojedyncza wiadomość QStash z odczytem stanu co 2 s przez `GET /api/ai/proposals`, a nie jako długa akcja serwera (§3.2) | projektant, zaakceptowane przez użytkownika |
| 2026-12-14 | P2. Teksty paska ogólne dla wszystkich funkcji („…zająć się czymś innym”, limity z D10). Zastępują teksty paska z makiety D F1 („…pracować w innym etapie”, „Dzienny limit AI… odnowi się jutro”) | projektant, zaakceptowane przez użytkownika |
| 2026-12-14 | P3. F10 zapisuje propozycje w `aiProposals` przez F0, a w `customerThreads.proposal` trzyma tylko to, czego potrzebuje lista (stan, szablon, wariant), aktualizowane przez `onResult`. Do uwzględnienia przy domknięciu F10 (jego spec nie jest plikiem F0) | projektant, zaakceptowane przez użytkownika |
| 2026-12-14 | P4. Podobne oferty z jednego zapytania po `categoryId` i filtra marki w pamięci, bez nowego indeksu Firestore | projektant, zaakceptowane przez użytkownika |
| 2026-12-14 | P5. Konfiguracja na start (użytkownik, §8 implementation.md): polityki TTL Firestore dla `aiProposals.expireAt` i `aiUsage.expireAt`, reguła cyklu życia Storage `ai-proposals/` 40 dni. Bez nich dane się tylko gromadzą, nic nie psują | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | D11. Doręczenie jak w F9: `retries: 3`, a przed drugim płatnym wywołaniem chroni zajęcie zlecenia (`GETDEL`). Zastępuje `retries: 0`. Nieudane wywołanie modelu nadal nie wraca do kolejki | użytkownik |
| 2026-12-15 | D12. Treść rozmowy z F10 może leżeć w `ai:job:{jobId}` do 10 minut, zwykle kilka sekund. To jedyny wyjątek od zakazu F10: nadal nie trafia do Firestore, logów, dziennika ani treści wiadomości QStash. Zapis w dokumentach F10 trzeba do tego dostosować | użytkownik |
| 2026-12-15 | D13. Liczniki odtwarza suma w kodzie z samych kwot `costUsd`, bez agregacji `sum`: w Firestore wymaga ona dwóch indeksów w każdej bazie | użytkownik |
| 2026-12-15 | D14. Nowe pole `generating.expiresAt` w `aiProposals`: termin, po którym wiszące generowanie jest pokazywane jako „Błąd” | użytkownik |
| 2026-12-15 | D15. Na razie tylko darmowe kredyty Vercel (5 USD miesięcznie), bez zakupu 20 USD. Zmienia D1 w części o kredytach i budżecie klucza dev (budżet 5 USD, jego ustawienie niepotwierdzone). Skutki: tylko modele z darmowego poziomu, niższe limity zapytań (429), ZDR raczej niedostępne, modele obrazów niedostępne (403, sprawdzone) | użytkownik (przekazane przez wątek przygotowujący klucz) |
| 2026-12-15 | D16. Dwa dodatki w kontrakcie dla funkcji: `getProposalVersion(actor, subjectKey, n)` (serwerowy odczyt zapisanej wersji, np. kopiowanie obrazu w F5 i ustalenie `edited`) oraz `message` z `check` w wyniku błędu dla `onResult`. `message` nigdy nie trafia do logów ani dziennika | użytkownik |
| 2026-12-15 | D17. Obrazy bez automatycznego ponowienia (najwyżej jedna opłata na kliknięcie). Plik obrazu nazywa się `{n}-{jobId}.png`, żeby spóźnione zlecenie nie nadpisało nowszej wersji | użytkownik |
| 2026-12-15 | D18. `findSimilarProducts` w module `offers`, nie `catalog`: produkt nie ma tytułu, a tytuł jest w ofercie. Wiek produktu to czas utworzenia dokumentu w Firestore | użytkownik |
| 2026-12-15 | D19. QStash dopisany do usług zastępowanych w testach int przez `tests/drivers/fakeServices.ts` (nieudana i niepewna wysyłka zlecenia) | użytkownik |
| 2026-12-15 | D20. Tekst ma jedno ponowienie, a rezerwacja obejmuje koszt obu prób | użytkownik |
| 2026-12-17 | D22. F12: zasady stylu z panelu. Silnik czyta `aiRules/{obszar}` przed wywołaniem, nowe pole `rulesVersion` w `aiProposals.versions[]` i `aiUsage`, `system` może być funkcją zasad. Kontrakt w F12 §6–§7 | użytkownik |
| 2026-12-16 | D21. Skrypt próby promptu na prawdziwym modelu (`scripts/ai-try.ts`, F12 §5), poza `npm run check`, tylko klucz dev. Zmienia D8 | użytkownik |
| 2026-12-17 | D23. `dismissError(actor, subjectKey)`: zamknięcie błędu bez nowego generowania, pole wraca do stanu z wersji (§3 krok 8). Przycisk ma na razie tylko F5 | użytkownik (odbiór F1) |
