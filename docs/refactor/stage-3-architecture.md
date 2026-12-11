# Etap 3.1: architektura

Stan kodu: commit `81ebd6e`, 2026-12-11. Dokument nie zmienia kodu. Liczby pochodzą z analizy importów, próbnych buildów w kopii roboczej i jednego odczytu bazy dev. Decyzje właściciela są w punkcie 11.

## 1. Skrót dla właściciela
**Co się zmienia**
- Kod trafia do `src/` i dzieli się na 8 modułów (zamówienia, oferty, katalog itd.). Dziś jedna funkcja sklepu jest rozrzucona po 5–6 katalogach.
- Operacje panelu, np. zmiana statusu zamówienia, wykonuje jedna funkcja na serwerze. Dziś status zmieniają 4 osobne wywołania z przeglądarki. Gdy drugie lub trzecie padnie, Allegro nie dostaje statusu.
- Uprawnienia sprawdza serwer w miejscu, gdzie czyta lub zapisuje dane, według jednej tabeli.
- Z 56 plików API zostaje 13. Resztę zastępują odczyty na serwerze i Server Actions.

**Co zostaje:** wygląd, adresy stron, dane w Firestore, adresy podane w P24, Allegro i QStash, obecne usługi. Nie ma migracji danych ani nowych zależności.

**Co to daje:** mniej operacji przerwanych w połowie, jedno miejsce na regułę biznesową i krótszą drogę do F6–F8 (zestawy, wyróżnienia, zwroty).

**Ile kosztuje**
- Etap 3 to 7 małych kroków (4 M, 3 S). Etap 4 to 5 integracji i 8 modułów. Największe są oferty i zamówienia.
- W trakcie etapu 4 działają obok siebie stary i nowy układ. Przerwanie w połowie jest gorsze niż stan dzisiejszy, więc nowe funkcje F6–F8 czekają na koniec swojego modułu.
- Sklep nie przyspieszy zauważalnie. Zysk dotyczy niezawodności panelu i kosztu zmian.

**Pilne:** krok 3.0 (kontrola dostępu na stronach panelu) powinien wejść przed resztą, razem z czekającym hotfixem. Patrz A1.

## 2. Mapa modułów
### 2.1. Stan dzisiejszy (graf zależności, D9)
551 plików, 2014 importów, 54 608 linii, 196 plików klienckich. Backend (`helpers`, `lib`, `server-actions`, `firebase`, `upstash`) to 115 plików i 329 importów między nimi.

Najwięcej zależnych plików mają: `productsSchemas.ts` 134, `lib/utils.ts` 77, `firebase/getters.ts` 69, `ordersSchemas.ts` 61, `offersSchemas.ts` 57, `auth/session.ts` 55, `server-actions/helpers.ts` 41, `lib/constants.ts` i `firebaseAdmin.ts` po 30.

- Schematy dokumentów są wspólnym językiem aplikacji. Przenosimy je na początku fali danego modułu, jednym commitem, bez zmiany treści.
- Jest 8 cykli, trzy dotyczą backendu: 12 plików wokół `offers.ts` (`offers.ts → PostOfferForm.tsx → offers.ts` oraz `offers.ts → availability.ts → manageProducts.ts → offers.ts`), `app/api/allegro/offers/route.ts ↔ server-actions/allegro/offers.ts` i `hooks/useOrderCache ↔ returns/tables/*`.
- Backend importuje UI w 19 miejscach. Najczęściej chodzi o `components/adminPanel/assortment/helpers/productsHelpers.ts`. To logika w złym katalogu.
- `axios` jest w 62 plikach, z tego 45 to UI, hooki i helpery. SWR jest w dwóch: `AuthProvider` i `useUser`.
- 30 z 46 plików w `server-actions` ma `"use server"`, choć większość funkcji woła tylko serwer.
- Największe pliki: `syncOffers.ts` 832, `allegro/offers.ts` 712, `manageProducts.ts` 616, `EditProductParametersForm` 614, `ReturnsDataTable` 570.

### 2.2. Układ docelowy
```
src/
  app/                  # routing i składanie stron
  modules/<moduł>/
    schemas.ts          # Zod i typy, bez I/O; wolno importować w kliencie
    actions.ts          # jedyne miejsce z "use server"
    components/
    server/service.ts   # zapisy i operacje
    server/queries.ts   # odczyty dla stron
    server/*.ts         # pliki prywatne modułu (repo.ts tylko w razie potrzeby)
  integrations/         # allegro, p24, inpost, gmc, resend: klient HTTP, typy, błędy
  server/               # env, auth, action, errors, jobs, firebase, redis, storefront-cache
  components/{ui,shared}/  lib/  hooks/  proxy.ts  instrumentation.ts
```
| Moduł | Co tam trafia z obecnego kodu |
|---|---|
| `catalog` | `server-actions/products/*`, `files/*` dla zdjęć, `helpers/{sizes,titles,productInfo,categories}`, `adminPanel/assortment/*`, schematy produktów i tabel rozmiarów |
| `offers` | `server-actions/offers/*`, `allegro/{offers,sizingTables,afterSalesServices,shippingRates,responsibleProducers}`, `allegro/sync/*`, `merchantCenter/*`, `helpers/{prices,availability,allegroOffers,merchantCenter,externalId}`, `adminPanel/offers/*` |
| `orders` | `server-actions/orders/*`, `allegro/orders`, `emails/*`, `store/emails`, `helpers/orders`, `adminPanel/orders/*` (bez etykiet i zwrotów) |
| `checkout` | `p24*.ts`, `app/api/orders` (POST), `store/{checkout,shopping-cart}`, `useShoppingCart`, `checkCartAvailability` |
| `shipping` | `inpost/*`, `allegro/shipmentManagement`, formularze etykiet, odbiór paczek, `shipmentsSchemas` |
| `returns` | `allegro/{returns,refunds}`, formularz i PDF zwrotu, `adminPanel/returns/*`; tu wejdzie F8 |
| `storefront` | `server-actions/store/*`, `lib/{search,products,bestsellers,reviews}`, `helpers/{listingFilters,listingVariants,productUrl,store}`, `store/{home,listing,product,search}` |
| `stats` | `server-actions/{stats,reports}/*`, `lib/stats`, `adminPanel/{dashboard,reports}` |

Kierunek importów (strzałka: „może importować”):

```
offers → catalog      stats → offers, catalog      orders → stats, offers, catalog
checkout, shipping, returns → orders i niżej      storefront → offers, catalog
```
- `auth` nie jest modułem biznesowym. Siedzi w `server/auth`.
- `reports` nie dostaje modułu: to jeden raport w `stats`.
- Odświeżanie stron sklepu trafia do `server/storefront-cache.ts`. Inaczej powstałby cykl `offers ↔ storefront`.
- **Nie robimy `index.ts` w module** (PLAN §2 go zakładał). Jeden plik mieszałby kod klienta z `server-only` i psuł build. Publiczne są: `schemas`, `actions`, `server/service`, `server/queries`, `components/*`.
- `repo.ts` powstaje tylko tam, gdzie zapytanie jest wspólne albo jest transakcja. Osobna warstwa wszędzie byłaby ceremonią.

### 2.3. Egzekwowanie w Biome 2.6.10
Składnia sprawdzona na kopii repozytorium. Jeden `override` wystarcza dla wszystkich modułów:
```jsonc
{ "includes": ["src/modules/**"],
  "linter": { "rules": { "style": { "noRestrictedImports": { "level": "error", "options": {
    "paths": { "axios": "Użyj akcji albo integracji." },
    "patterns": [{
      "group": ["@/modules/*/server/**", "!@/modules/*/server/service",
                "!@/modules/*/server/queries", "../../**", "../*/server/**", "@/app/**"],
      "message": "Importuj tylko publiczne pliki modułu." }]
}}}}}}
```
Własne pliki prywatne moduł importuje względnie (`./repo`, `./server/service`). Osobne bloki: `integrations/**` nie widzi modułów ani `app`, a `lib/**` nie widzi serwera ani modułów. `suspicious/noImportCycles` daje dziś 41 ostrzeżeń. Zostaje `warn`, a po etapie 4 zmienia się w `error`.

Czego Biome **nie** sprawdzi:
- Porównuje tekst importu, nie plik docelowy. Późniejszy `override` zastępuje wcześniejsze opcje, więc wspólne zakazy trzeba powtórzyć w każdym bloku.
- Nie wie, czy plik jest kliencki. Pilnuje tego `import "server-only"`, które przerywa build.
- Nie wie, czy funkcja sprawdza uprawnienia. Pilnuje tego macierz auth w testach.
- Kierunek między modułami wymaga osobnego bloku na moduł. Dodajemy go na końcu fali modułu.

## 3. Kontrakt serwisu
### 3.1. Zasady
| Temat | Zasada |
|---|---|
| Wejście | `service(actor, input)`. `input` ma już sprawdzony kształt. Reguły biznesowe sprawdza serwis. |
| Kto woła | `Actor = { kind: "user", userId, role } \| { kind: "system", name }`. Nie przekazujemy całego kontekstu żądania. |
| Uprawnienia | Pierwsza linia serwisu: `authorize(actor, "orders.write")`. Dzięki temu akcja, route i job mają tę samą regułę. |
| Błędy | Serwis rzuca `AppError(code, message)`. Kody: `UNAUTHORIZED`, `FORBIDDEN`, `INVALID`, `NOT_FOUND`, `CONFLICT`, `EXTERNAL`. Inny wyjątek to `INTERNAL`: log na serwerze, ogólny komunikat dla użytkownika. |
| Wynik akcji | `{ ok: true, data } \| { ok: false, error: { code, message } }`. `Result` istnieje tylko na granicy akcji, serwisy zwracają zwykłe dane. |
| Skutki częściowe | Sukces z ostrzeżeniami, np. `{ warnings: ["email"] }`. Bez kolejki zdarzeń. |
| Log | `console.error` z nazwą operacji, kodem i ID dokumentu. Bez danych klienta i bez pełnych odpowiedzi API. |
| Odświeżanie | Dane sklepu: serwis przez `server/storefront-cache`. Ekran panelu: `refresh()` w akcji. |

### 3.2. Jedyny helper akcji
Sprawdzony: przechodzi `tsc` i build, klient może go wywołać, a w manifeście jest tylko eksportowana akcja.
```ts
export function createAction<S extends z.ZodType, T>(
  schema: S, run: (actor: Actor, input: z.output<S>) => Promise<T>,
) {
  return async (raw: z.input<S>): Promise<ActionResult<T>> => {
    try {
      const actor = await requireUser();              // najpierw sesja, potem dane
      const parsed = schema.safeParse(raw);
      if (!parsed.success) throw new AppError("INVALID", "Nieprawidłowe dane.");
      return { ok: true, data: await run(actor, parsed.data) };
    } catch (error) {
      unstable_rethrow(error);                        // redirect() i notFound()
      return toActionError(error);                    // AppError → kod; reszta → log + INTERNAL
    }
  };
}
```

### 3.3. Przykład: zmiana statusu zamówienia
```ts
// modules/orders/actions.ts
"use server";
export const changeOrderStatusAction = createAction(ChangeStatusSchema, changeOrderStatus);

// modules/orders/server/service.ts
export async function changeOrderStatus(actor: Actor, { orderId, status }: ChangeStatus) {
  authorize(actor, "orders.write");
  const order = await getOrder(orderId);
  if (!order) throw new AppError("NOT_FOUND", "Zamówienie nie istnieje.");
  await saveStatus(orderId, status);
  const warnings: Warning[] = [];
  if (status === "SENT" || status === "CANCELLED")
    await sendStatusEmail(order, status).catch(warn(warnings, "email"));
  if (order.salesChannel === "AL1" && order.allegroId)
    await setAllegroStatus(order.allegroId, status).catch(warn(warnings, "allegro"));
  return { warnings };
}
```
Zastępuje wywołania PATCH, GET, e-mail i Allegro z `useOrderActions.ts`. Kontynuacja po błędzie e-maila zmienia zachowanie (A4). Przekierowanie do etykiety lub zwrotu zostaje w kliencie.

### 3.4. Przykład: webhook P24
Route zostaje zwykłym plikiem. Nie ma użytkownika, ma własny podpis i własne kody odpowiedzi (200, 400, 503):
```ts
export async function POST(request: NextRequest) {
  try {
    const notification = parseNotification(await request.text(), getP24Env().crc); // kształt + podpis
    if (!notification.ok) return reject(notification.reason);                       // 400
    const result = await confirmPayment({ kind: "system", name: "p24" }, notification.data);
    return result.ok ? status(200) : result.retry ? status(503) : reject(result.reason);
  } catch (error) { logError("p24.status", error); return status(503); }
}
```
Reguły (kwota, status transakcji, dopytanie P24) przechodzą do `confirmPayment` bez zmian. Chronią je testy z etapu 1.

### 3.5. Czego świadomie nie budujemy
`withRoute` (zostaje 13 route'ów, prawie każdy ma inną autoryzację i kody; wystarczy funkcja `toErrorResponse`), kontenera zależności, generycznego repozytorium, klas bazowych, szyny zdarzeń, kolejki ponowień, wrappera na odczyty RSC, własnego loggera.

## 4. Autoryzacja
1. **`src/proxy.ts`** sprawdza tylko obecność cookie na `/admin-panel` i przekierowuje do logowania. To wygoda, nie ochrona.
2. **Strony panelu.** Dziś dostęp sprawdza wspólny layout, a 40 stron czyta dane bez własnej kontroli. Dokumentacja Next zaleca kontrolę przy danych, bo layout nie wykonuje się przy każdej nawigacji. Krok 3.0 dodaje `await requirePageUser()` na początku każdej strony, a test pilnuje, żeby nowa strona też to miała. W etapie 4 kontrolę przejmuje `queries.ts`.
3. **Serwisy i odczyty** wołają `authorize`. To jest ochrona właściwa.
```ts
const PERMISSIONS = {
  "orders.write": ["VERIFIED", "ADMIN"],
  "refunds.create": ["ADMIN"],          // wartości do decyzji A2
  "integrations.manage": ["ADMIN"],
} satisfies Record<string, Role[]>;
```
- `getActor()` czyta sesję raz na żądanie (`cache` z React). `requireUser()` rzuca, gdy brak sesji albo rola to `UNVERIFIED`.
- Rola jest dziś kopiowana do sesji przy logowaniu, a sesja żyje rok. Odebranie uprawnień działa więc dopiero po nowym logowaniu (A3).
- Joby i webhooki używają aktora `system`. Tworzy go tylko route po sprawdzeniu podpisu. Zakup bez konta (`POST orders`, `p24/register`) ma osobną, publiczną funkcję serwisu bez `authorize`. Znikają obejścia `skipAuth` i `userId`.

Co znika i dlaczego:
- **B10** (VERIFIED ma prawie wszystko): jest jedna tabela uprawnień, jej treść ustala A2.
- **B11** (zignorowany wynik `verifyUser`): `authorize` rzuca, nie zwraca wyniku.
- **B15** (funkcje wewnętrzne w plikach `"use server"`): ta dyrektywa jest tylko w `actions.ts`, a tokeny leżą w pliku `server-only`.
- **B29** (dane czytane przed kontrolą dostępu): `createAction` zawsze najpierw sprawdza sesję.

Przy okazji znika błąd znaleziony statycznie. Zmiana dostępności przez osobę z rolą VERIFIED próbuje zaktualizować GMC, co wymaga roli ADMIN. Wyjątek trafia tylko do logu, więc GMC zostaje ze starym stanem. Po zmianie o dostępie decyduje uprawnienie do dostępności, a GMC jest jej skutkiem.

## 5. Zmienne środowiskowe
- `src/server/env.ts` (`server-only`) ma schemat Zod na grupę: `core` (Firebase, Redis), `p24`, `allegro`, `qstash`, `resend`, `inpost`, `gmc`. Grupa jest sprawdzana przy pierwszym użyciu.
- `src/lib/public-env.ts` ma wartości publiczne zapisane dosłownie (`process.env.NEXT_PUBLIC_X`). Next podmienia tylko taki zapis.
- Błąd podaje nazwy zmiennych, nigdy wartości.

Kiedy sprawdzamy:
- **Build:** zmienne publiczne i klucz Firebase Admin. Klucz jest potrzebny, bo część stron sklepu powstaje z Firestore w trakcie buildu.
- **Start serwera:** `register()` w `instrumentation.ts` sprawdza wszystkie grupy. Next nie woła go podczas buildu. Reakcja na brak: A5.

Dziś build wymaga też kluczy Redis i Resend, bo klienty powstają przy imporcie modułu. Tworzymy je przy pierwszym użyciu. Wtedy można ograniczyć te sekrety w `apphosting.yaml` do `availability: [RUNTIME]`.

- **B22:** nowa nazwa `FIREBASE_CLIENT_EMAIL`, ten sam sekret w App Hosting. Przez jedno wdrożenie kod czyta obie nazwy, potem stara znika. Zmiana obejmuje też skrypty dev-stacku i testów.
- **B26:** start jest odrzucany, gdy ustawiono dowolny `*_EMULATOR_HOST`, a projekt nie zaczyna się od `demo-`. Kontrola działa w `register()` i przy tworzeniu Firebase Admin.

## 6. Dokumenty Firestore a schematy
Jeden odczyt bazy dev, bez zapisów i bez wartości pól. Porównanie ze schematami:

| Kolekcja | Odrzucone | Przyczyny według ścieżki |
|---|---|---|
| `orders` | 58 z 133 | `delivery.address.buildingNumber` brak 56; `delivery.method` stary obiekt 42, `null` 16; `paymentType` brak 40; `lineItems[].offer.size` i `.SKU` brak 31; `number` brak 3 |
| `offers` | 24 z 710 | `initialSellingPrices` brak 24 |
| `products` | 6 z 192 | `offersIds.*` jest tablicą, schemat chce tekstu |
| `sizingTables` | 7 z 348 | `insoleLengths[].size` jest liczbą |
| `users` | 7 z 7 | `createdAt` to `Timestamp`, schemat chce `Date`; `lastName` `null` 1 |
| `categories`, `legacyProducts`, `salesDaily` | 0 | |

Wszystkie odrzucone zamówienia są z okresu 2025-07 do 2025-11. Dokumenty mają też pola spoza schematu: `payment`, `surcharges` (po 40), `P24Transaction` (13), stare rozmiary w ofertach.

Dzisiejsze odczyty niczego nie sprawdzają: to rzutowanie typu. Dlatego stare zamówienia się otwierają. Ścisły `parse` zepsułby te ekrany. Zwracanie wyniku `parse` też jest ryzykowne: usuwa nieznane pola i dopisuje wartości domyślne.

**Zasada:**
1. **Zapis** jest ścisły, jak dziś.
2. **Odczyt** robi `safeParse` tylko po to, żeby zalogować kolekcję i ścieżki (raz na proces dla tej samej ścieżki). Oddaje oryginalny dokument.
3. **Operacje na pieniądzach i paczkach** (P24, zwroty, etykiety) sprawdzają mały schemat potrzebnych pól tuż przed użyciem. Brak pola daje czytelny błąd zamiast złego żądania.
4. Typy mówią prawdę: pola, których brakuje w starych dokumentach, są w typie odczytu opcjonalne. Osobny typ odczytu dostają tylko `orders` i `users`.
5. Bez migracji danych.

Dane dev nie dowodzą kształtu danych na produkcji. Patrz A7.

## 7. Konsolidacja API
Dziś: 56 plików i 74 metody. Po etapie 4 zostaje 13 plików.

**Zostają** (adresów nie zmieniamy, część jest wpisana w zewnętrznych systemach):

| Route | Dlaczego |
|---|---|
| `p24/status`, `auth/allegro`, `auth/allegro/callback` | Adresy podane w P24 i Allegro |
| `sync/allegro-offers/worker`, `sync/gmc/availability/worker`, `sync/allegro-orders` | QStash; ostatni ma harmonogram poza repozytorium |
| `POST orders`, `POST p24/register` | Zakup. ID Server Action zmienia się po wdrożeniu, więc klient z otwartym koszykiem dostałby błąd |
| `GET offers/[id]` | Żywa dostępność, równoległe odczyty. Zwraca tylko dostępność i ceny zamiast całej oferty; 404, gdy brak |
| `GET store/search` | Podpowiedzi, przeglądarka anuluje stare żądania |
| `GET inpost/geowidget/token` | Dzięki temu `/checkout` zostaje statyczny |
| `auth/login`, `auth/logout` | Cookie sesji; używają ich testy i E2E |

**Odczyt na serwerze (RSC):**
- `auth/me` (dziś `useUser` i `AuthProvider`): użytkownik przychodzi z layoutu, SWR znika.
- `allegro/status` (dziś `AppSidebar`, `AllegroConnectForm`, a także healthcheck dev-stacku i E2E): wszystko zmieniamy w jednym kroku.
- `allegro/{shipping-rates,return-policies,warranties,implied-warranties,responsible-producers,parameters/shoeColors}`, `GET categories`, `GET sizing-tables` (dziś formularze oferty i asortymentu; `shipping-rates` także E2E).

**Server Action:**

| Grupa | Route'y | Kto woła dziś |
|---|---|---|
| Katalog | `categories`, `products`, `products/downloadPhotos`, `sizing-tables`, `allegro/sizing-tables` | formularze i tabele asortymentu |
| Oferty | `offers`, `allegro/offers` (POST, PATCH, `individual`, `[id]`), `allegro/parameters/[categoryId]`, `merchant-center/offer/[id]` | formularze ofert, okna ceny i dostępności |
| Zamówienia | `orders/[id]` PATCH i GET, `allegro/orders/status/[id]`, `email/send` | `useOrderActions`, formularze zamówienia |
| Wysyłka | `inpost/shipment`, `inpost/shipment/label`, `allegro/shipment-management/{label,pickup}`, `orders/shipment-management/label` | formularze etykiet, odbiór paczek |
| Zwroty | `allegro/returns`, `returns/return-form`, `allegro/orders/refunds`, `orders/refund-document` | tabela zwrotów, formularz zwrotu wpłaty |

- `PATCH orders/[id]` przyjmuje dziś dowolną część zamówienia. Zastępują go osobne akcje: status, przesyłka, faktura, zwrot.
- Klient wykonuje akcje po kolei, więc `Promise.all` w oknie ceny i dostępności przestałby działać równolegle. Zmiana wielu rozmiarów to jedna akcja, która zrównolegla pracę na serwerze.
- Nie powstaje `api/files/` z PLAN §2. Żaden obecny route nie zwraca pliku, wszystkie dają podpisany adres Storage.

**Do usunięcia:**
- Bez wywołań w repozytorium: `allegro/categories/[rootCategoryName]`, `allegro/description/convert`, `allegro/orders/events`, `allegro/shipment-management/delivery-services`, `sync/allegro-offers/status`, `auth/refresh/firebase-token`. Do tego metody `GET products/[id]`, `PATCH categories/[id]`, `PATCH sizing-tables/[id]`, `DELETE offers/[id]` i odczyty `allegro/sizing-tables`.
- `sync/allegro-offers` i `sync/gmc/availability`: serwis publikuje od razu do workera. Najpierw trzeba sprawdzić w Upstash, czy nie woła ich harmonogram.
- `DELETE orders/[id]`: decyzja A10.

## 8. Zadania w tle
Dziś są dwa łańcuchy paczek (synchronizacja ofert i GMC) oraz jeden cron (zamówienia Allegro). Powtarzają publikację, stan w Redis, podpis i obsługę błędu.
```ts
export const allegroOffersJob = defineJob({
  key: "allegro:sync", path: "/api/sync/allegro-offers/worker",
  input: AllegroBatchSchema,
  runBatch: async (actor, batch) => ({ next: batch.offset + SIZE, summary }), // brak next = koniec
});
export const POST = allegroOffersJob.handler;   // w route.ts
```
`defineJob` daje `enqueue`, `handler` i `getStatus`. Obejmuje to, co już mają obecne synchronizacje, i wystarczy do nocnych rabatów, usuwania tła oraz sprawdzania zaległych płatności P24. Nie budujemy postępu na element, priorytetów, panelu zadań ani ponowień poza QStash.

Do poprawy (A6):
1. Worker zapisuje paczkę jako wykonaną **przed** publikacją następnej. Gdy publikacja się nie uda, ponowienie z QStash jest pomijane i łańcuch staje. Nowa kolejność: wykonaj, opublikuj następną z `deduplicationId`, zapisz.
2. Stan `running` po awarii instancji blokuje nową synchronizację do 7 dni. Nowa zasada: brak aktywności przez 30 minut zwalnia blokadę.

Paczka może się wykonać dwa razy, więc `runBatch` musi to znosić. Krok 3.4 sprawdza to dla obu synchronizacji. Worker przez jedno wdrożenie przyjmuje też stary format wiadomości. Błędny podpis daje 403, jak dziś (B2, B28).

## 9. Przeniesienie do `src/`
Próba w kopii: `tsc` 0 błędów, Biome tyle samo ostrzeżeń (363), testy unit 55 z 55, `next build` przechodzi i widzi `src/proxy.ts`.

1. `git mv` do `src/`: `app`, `components`, `firebase`, `helpers`, `hooks`, `lib`, `server-actions`, `upstash`, `@types`, `instrumentation.ts`. W korzeniu zostają `public`, `scripts`, `tests`, `dev`, `docs`, konfiguracja i `.env*`.
2. Pliki do zmiany:
   - `tsconfig.json`: `@/*` → `./src/*`; nieużywane aliasy `@types`, `@actions`, `@components`, `@context` usunąć.
   - `vitest.config.ts` (alias `@`), `components.json` (ścieżka CSS), `package.json` (katalog w skrypcie `email`).
   - Importy względne: `scripts/dev-stack/{authorized-domains,own-db}.ts`, `scripts/test/allegro-token-lease.ts`, `tests/support/env/guards.ts`.
   - `tests/int/auth-matrix/discover.ts`: nowe globy i obcięcie `src/`, żeby klucze w `policy.ts` się nie zmieniły.
   - `tailwind.config.ts`: usunąć, Tailwind v4 go nie ładuje.
3. Importy `@/…` w kodzie się nie zmieniają. Historia plików działa przez `git log --follow`.
4. App Hosting buduje z korzenia, więc `apphosting.yaml` zostaje. Działające dev-stacki trzeba zrestartować. Otwarte worktree muszą wcześniej scalić swoje zmiany.

## 10. Kroki
Bramka każdego kroku: `npm run check`. „E2E” oznacza dodatkowo pełny przebieg na własnej bazie. Po każdym kroku `main` nadaje się do wydania.

### Etap 3
| Krok | Zakres | Rozmiar | Kto | Bramka i backlog |
|---|---|---|---|---|
| 3.0 | Kontrola dostępu na stronach panelu i test pokrycia | S | Sonnet, review Opus | test int dla każdej roli, E2E panelu; także na gałąź hotfixa |
| 3.2 | `src/`; nic innego nie trwa | S | Sonnet | `check`, E2E, start dev-stacku |
| 3.3a | `env.ts`, klienty tworzone przy użyciu | M | Sonnet, review Opus | build bez sekretów Redis i Resend; B22, B26 |
| 3.3b | `Actor`, `authorize`, rola; stare `verifyUser` działa przez nowe funkcje | M | Opus | macierz auth; B10 |
| 3.4 ‖ 3.3b | `defineJob`, obie synchronizacje | M | Sonnet, review Opus | int: ponowienie, awaria publikacji, stary format; B2, B28 bez zmian |
| 3.3c | `createAction`, `AppError`, odczyt dokumentów, **pilot: zmiana statusu od przycisku do Allegro** | M | Opus | int awarii e-maila i Allegro, sandbox, E2E; sterownik macierzy auth czyta też kody `Result` |
| 3.5 | `proxy.ts`, reguły Biome | S | Sonnet | E2E logowania |

Właściciele plików: 3.3b ma `server/auth` i `server-actions/auth`; 3.4 ma `server/jobs`, `upstash` i `api/sync`. Nie nachodzą na siebie. Pilot w 3.3c jest celowy: kontrakt sprawdzamy na jednym pełnym przypadku, zanim skopiuje go 8 modułów.

### Etap 4
| Fala | Równolegle | Rozmiar | Backlog |
|---|---|---|---|
| 4A-1 | `integrations/allegro` (sama, bo zależy od niej najwięcej) | L | B6, B15, B17, B18, B29; B23 po decyzji |
| 4A-2 | `p24` ‖ `inpost` ‖ `gmc` + `resend` | S każda | |
| W1 | `catalog` (M) ‖ `stats` (S) ‖ `storefront` (M) | | B24 |
| W2 | `offers` (L) ‖ `orders` (L) | | B1, B8, B12 |
| W3 | `checkout` (M) ‖ `shipping` (M) ‖ `returns` (M) | | B3, B5, B9, B16, B27 |
| 4C | Usunięcie pustych katalogów, `axios`, SWR; `noImportCycles: error` | S | |

- Najwyżej 3 agentów naraz. Przy jednej osobie odbierającej pracę wąskim gardłem jest odbiór, nie pisanie.
- Kolejność odwraca PLAN: `offers` przed `checkout`, bo zamówienie zmienia dostępność i czyta ceny.
- Agent modułu jest właścicielem jego katalogu, starych plików z tabeli 2.2 i jego route'ów. Wspólne pliki (`constants`, `utils`, `getters`) zmienia tylko prowadzący, między falami.
- Krok w module: schematy → serwis i odczyty → akcje → UI → usunięcie route'ów → przeniesienie komponentów. Osobny commit na każdy, testy przechodzą po każdym. Stary route znika w tym samym kroku co jego ostatnie wywołanie.
- **Sonnet:** przeniesienia, `catalog`, `stats`, `storefront`, 4C. **Review Opus obowiązkowe:** auth, env, joby, tokeny Allegro, `offers`, `orders`, `checkout`, `returns`. Dla `shipping` review Opus obejmuje tylko serwis.
- Sandbox jest bramką dla Allegro, P24 i InPost. Przed wydaniem `checkout` i `returns`: ręczny zakup i zwrot w sandboxie.

## 11. Decyzje właściciela
### Ustalenia właściciela (2026-12-11, ważniejsze niż reszta dokumentu)
| # | Decyzja |
|---|---|
| A1 | Krok 3.0 zrobiony na gałęzi refaktoru (`90b21c8`). Przeniesienie na `hotfix/auth`: bez decyzji |
| A2 | **VERIFIED ma te same uprawnienia co ADMIN.** Wyjątkiem będzie dopiero przyszła konfiguracja w panelu, tylko dla ADMIN. Dzisiejsze zabezpieczenia „tylko ADMIN” obejmują więc obie role, także aktualizacja GMC |
| A3 | Rola czytana z bazy przy każdym żądaniu |
| A4 | Błąd e-maila nie wstrzymuje statusu w Allegro; panel pokazuje ostrzeżenie |
| A5 | **Brak dowolnego wymaganego klucza: aplikacja nie startuje.** Dotyczy też integracji |
| A6 | Nie w refaktorze. Naprawa synchronizacji w osobnym wątku, więc **krok 3.4 (`defineJob`) wypada z etapu 3** |
| A7 | Bez decyzji, właściciel poprosił o wyjaśnienie |
| A8 | Bez decyzji, właściciel poprosił o listę danych |
| A9 | **Bez limitu żądań** |
| A10 | Endpoint usuwania zamówienia do skasowania |

### Pierwotne pytania i rekomendacje
| # | Pytanie i opcje | Za i przeciw | Rekomendacja |
|---|---|---|---|
| **A1** | Krok 3.0: (a) teraz, z hotfixem; (b) z etapem 3 | (a) mała zmiana, ale hotfix trzeba ponownie przetestować. (b) produkcja czeka tygodnie | **(a)** |
| **A2** | Rola VERIFIED: (a) jak dziś; (b) codzienna praca, a zwroty pieniędzy, integracje i usuwanie tylko ADMIN; (c) tylko odczyt | (a) każde konto może prawie wszystko. (b) ktoś z rolą VERIFIED może stracić dziś używaną funkcję. (c) blokuje pracę | **(b)**, po sprawdzeniu, kto ma tę rolę |
| **A3** | Rola: (a) z chwili logowania, jak dziś; (b) czytana z `users` przy każdym żądaniu | (b) kosztuje 1 odczyt na żądanie panelu, ale odebranie dostępu działa od razu | **(b)** |
| **A4** | Błąd e-maila przy zmianie statusu: (a) przerwij, jak dziś; (b) wyślij status do Allegro i pokaż ostrzeżenie | (a) Allegro zostaje ze starym statusem. (b) e-mail trzeba wysłać ręcznie | **(b)** |
| **A5** | Brak zmiennej przy starcie: (a) tylko log; (b) odmowa startu; (c) odmowa dla Firebase i Redis, log dla integracji | (b) brak klucza GMC wyłącza sklep. (c) sklep działa bez jednej integracji | **(c)** |
| **A6** | Dwie poprawki zadań w tle z punktu 8: (a) tak; (b) przenieść bez zmian | (a) zmienia zachowanie po awarii; paczka może się powtórzyć. (b) utrwala zatrzymane synchronizacje | **(a)** |
| **A7** | Raport zgodności danych na produkcji (tylko odczyt, tylko ścieżki pól): (a) uruchamiasz go przed wdrożeniem etapu 3; (b) pomijamy | (a) wymaga Twojej zgody i kluczy produkcyjnych po Twojej stronie. (b) różnice wyjdą w logach po wdrożeniu | **(a)** |
| **A8** | Strony zamówienia dostępne z linku (B8): (a) zostaw link, pokaż mniej danych; (b) podpisany link; (c) link i e-mail | (a) najprostsze, stare linki działają. (b) psuje linki z wysłanych e-maili. (c) dodatkowy krok dla klienta | **(a)**; (c) dopiero, gdy strona ma pokazywać pełne dane |
| **A9** | Limit żądań dla zamówień i P24 (B5): (a) nic; (b) licznik w Redis z wysokim progiem | (b) bez nowej usługi; ryzyko blokady klientów za wspólnym adresem IP | **(b)**, w fali `checkout`, najpierw tydzień samych logów |
| **A10** | Usuwanie zamówienia (B1, nieużywane w panelu): (a) usuń endpoint; (b) napraw zwrot stanów | (b) to praca nad funkcją, której nikt nie woła | **(a)** |

Później, przy swojej fali: B12 (oferty po usunięciu produktu), B23 (parametr rozmiaru dziecięcego), B24 (niedziela w dacie wysyłki). Nowy punkt: przyciski „Zwróć wpłatę” prowadzą do `/orders/send-refund/[id]`, a strona leży pod `/orders/allegro/send-refund/[id]`. Poprawka to 3 linie. Proponuję dodać ją do hotfixa po potwierdzeniu w przeglądarce.

**Wybory techniczne (bez decyzji):**
- `Result` tylko w akcjach; serwisy rzucają, więc kod jest krótszy.
- Bez `unauthorized()` i `forbidden()` z Next: nadal eksperymentalne.
- SWR usuwamy całkiem. D4 zostawiało go do odświeżania w tle, ale używa go tylko `useUser`.
- `fetch` zamiast `axios`; timeout w kliencie integracji, ponowienia bez zmian.

## 12. Ryzyka i rzeczy niesprawdzone
| Ryzyko | Ograniczenie |
|---|---|
| Etap 4 zatrzymany w połowie, dwa układy naraz | Każdy moduł kończy się usunięciem starego kodu; nie zaczynamy fali przed końcem poprzedniej |
| Otwarta karta panelu po wdrożeniu: akcja nie istnieje | Komunikat „odśwież stronę”; zakup zostaje na route'ach |
| Zmiana uprawnień odetnie kogoś od pracy | A2 po przeglądzie kont; macierz auth |
| Dwa wykonania tej samej paczki | Test powtórzenia w 3.4 |
| Zbyt ścisły odczyt ukryje stare zamówienia | Odczyt tylko loguje; A7 |
| Duży moduł `offers` (największe pliki i cykl 12 plików) | Najpierw rozcięcie cyklu, osobny commit, review Opus |

**Niesprawdzone:**
- Wdrożenie Next 16 i układu `src/` na App Hosting oraz zachowanie, gdy nowa wersja nie wystartuje (A5). Potrzebny rollout na backendzie dev po 3.2.
- Testy int, E2E i dev-stack po przeniesieniu. W kopii działały tylko `tsc`, Biome, unit i build.
- Limit czasu żądania Cloud Run wobec 14 minut ustawionych w QStash. Repozytorium go nie ustawia.
- Wspólny cache ISR przy kilku instancjach, harmonogramy Upstash i dane Firestore na produkcji.
- Uruchomieniowo: brak kontroli na stronach panelu, link do zwrotu i aktualizacja GMC przez rolę VERIFIED. Wynikają z czytania kodu.
