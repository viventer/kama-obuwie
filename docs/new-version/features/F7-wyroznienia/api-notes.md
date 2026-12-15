# F7. Jak działa API Allegro (A0)

Sprawdzone na sandboxie 2026-12-15, konto AL1. „Z dokumentacji” oznacza, że nie dało się tego sprawdzić na sandboxie. Czasy w UTC.

## Założenia

| Założenie | Wynik | Co wiadomo |
|---|---|---|
| `CHANGE` i zaraz potem `REMOVE_WITH_END_OF_CYCLE` daje `validTo` i puste `nextCycleDate` (spec §5) | **potwierdzone** | Widać to już w odpowiedzi `POST`. Drugie żądanie poszło po 100 ms |
| Powtórzone `CHANGE` (spec §5, pytanie 2 z A0) | **potwierdzone, z pułapką** | 200, bez nowego cyklu i bez drugiej opłaty. Ale `CHANGE` po `REMOVE` **przywraca płatne odnowienie** |
| `REMOVE_WITH_END_OF_CYCLE` można powtarzać | **potwierdzone** | 200, ten sam stan |
| `emphasized10d` jest w pakietach | **potwierdzone** | Cykl `PT240H` |
| Lista `promo-options` mówi, czy oferta była kiedyś wyróżniona (spec §4) | **inaczej** | Sam `REMOVE` na ofercie nigdy niewyróżnionej też dodaje ją do listy, z pustym pakietem |
| `checkout-forms` filtruje po dacie zakupu i zwraca anulowane | **potwierdzone** | Domyślnie wszystkie statusy. `offset + limit` najwyżej 10 000 |
| Zwrócone zamówienia da się rozpoznać po statusie | **niesprawdzone** | `fulfillment.status=RETURNED` to status sprzedawcy. Na koncie nie ma takiego zamówienia |
| Rozliczenia dają daty i koszty dawnych wyróżnień (spec §4: „prawdopodobnie”) | **potwierdzone** | Typ `FEA`, z ofertą, datą i kwotą. Wpis pojawia się z opóźnieniem |
| Kod błędu bez `allegro:api:billing:read` | **niesprawdzone** | Token sandboxa ma to uprawnienie. Patrz punkt 6 |
| `GET /sale/offers` ma wizyty, ulubione, sprzedaż, stan, sygnaturę i datę | **potwierdzone** | Data to `publication.startedAt`. Wartości wizyt i sprzedaży były zerowe |
| Koszt 5,90 zł brutto | **niesprawdzone** | Sandbox naliczył 19,00 zł. To nie dowodzi ceny na produkcji |

## Wskazówki dla S1 i S3

**S3**

1. Stan po `POST` jest w odpowiedzi i od razu w `GET`. Nie trzeba czekać ani odpytywać.
2. Potwierdzenie wygaśnięcia musi sprawdzać cztery rzeczy: `basePackage.id === "emphasized10d"`, `validTo` ustawione, `nextCycleDate` puste, `pendingChanges` puste. Same daty nie wystarczą: po zmianie pakietu `emphasized1d` na `emphasized10d` stary pakiet też ma `validTo` bez `nextCycleDate`, a nowy czeka w `pendingChanges` (z dokumentacji).
3. Po każdym `CHANGE`, także powtórzonym, musi iść `REMOVE`. Nie wysyłaj `CHANGE` na ofercie, która ma już `validTo`.
4. Nie wysyłaj `REMOVE` na ofercie bez wyróżnienia. Nic nie zmieni, ale oferta zacznie wyglądać na kiedyś wyróżnioną. Odpowiedź to też 200, więc samo 200 niczego nie potwierdza.
5. Krok 1 i krok 3 z implementation.md §5 zostają. Powtórzone `CHANGE` nie kosztowało w tym samym cyklu, ale sprawdziliśmy to raz, na sandboxie.
6. Nie potwierdzaj włączenia przez rozliczenia, wpis jest opóźniony.
7. Edycja oferty nie może wysyłać pola `promotion`: `emphasized: false` wyłącza wyróżnienie ([#4458](https://github.com/allegro/allegro-api/issues/4458), 2021). Nasz kod go nie wysyła. `PATCH` samego tytułu nie ruszył wyróżnienia.

**S1**

1. „Kiedyś wyróżniona” bierz z `FEA` i `FE1` w rozliczeniach oraz z `promotionHighlights`. Pusty pakiet na liście to słabszy sygnał, pomocny bez uprawnienia do rozliczeń. Na liście może też być oferta z samym pakietem dodatkowym.
2. Zamówienia pobieraj oknami dat, np. po kilka dni, z `boughtAt.gte` i `boughtAt.lte`, `limit=100`. Gdy `totalCount` okna przekracza 10 000, podziel okno. Stałe `lte` i `sort=lineItems.boughtAt` chronią przed przesuwaniem stron przez nowe zamówienia.
3. Jedno zamówienie może mieć kilka pozycji. Licz je raz na ofertę, datę bierz z `lineItems[].boughtAt`.
4. Statusy: `READY_FOR_PROCESSING` i `CANCELLED`. Pomiń `BOUGHT` i `FILLED_IN`, bo nie są opłacone. Zwrócone przez klienta zostają przy swoim statusie, więc osobny filtr nie jest potrzebny (wniosek z dokumentacji).
5. Rozliczenia też pobieraj oknami dat: `offset` najwyżej 10 000, a odpowiedź nie ma `totalCount`. Koniec to strona krótsza niż `limit`.
6. Oferty: `limit=1000`, zwykły `offset` wystarczy.

## Próby

### 1 i 2. Włączanie i wyłączanie

`POST /sale/offers/7782722174/promo-options-modification`, treść `{"modifications":[{"modificationType":"…","packageType":"BASE","packageId":"emphasized10d"}]}`. Oferta była `ACTIVE`. Każda odpowiedź: 200, 73–158 ms.

| Kolejność | Żądanie | `validFrom` | `validTo` | `nextCycleDate` |
|---|---|---|---|---|
| 1 | `REMOVE`, oferta nigdy niewyróżniona | pusty `basePackage` | | |
| 2 | `CHANGE` (13:15:52.592) | 13:15:52.655 | `null` | 25.12 13:15:52.655 |
| 3 | `REMOVE` zaraz potem (13:15:52.692) | 13:15:52.698 | 25.12 13:15:52.655 | `null` |
| 4 | drugie `REMOVE` po 30 s | bez zmian | bez zmian | `null` |
| 5 | `CHANGE` po `REMOVE` | bez zmian | **`null`** | **25.12 13:15:52.655** |
| 6 | drugie `CHANGE` przy włączonym odnowieniu | bez zmian | `null` | bez zmian |
| 7 | końcowe `REMOVE` | bez zmian | 25.12 13:15:52.655 | `null` |

`POST` zwraca cały stan, nie 202:

```json
{"offerId":"7782722174","marketplaceId":"allegro-pl",
 "basePackage":{"id":"emphasized10d","validFrom":"2026-12-15T13:15:52.698Z","validTo":"2026-12-25T13:15:52.655Z","nextCycleDate":null},
 "extraPackages":[],"pendingChanges":null,"additionalMarketplaces":[]}
```

- **Opóźnienie:** pierwszy `GET …/promo-options`, wysłany od razu po odpowiedzi, miał już nowy stan (odpowiedź po ok. 50 ms). Lista też, w ok. 100 ms. Tak samo po każdym kroku. Produkcja może być wolniejsza.
- **Opłata:** jeden wpis `FEA` za całą serię, także ponad 4 min po ostatnim `CHANGE`.
- **Oferta `INACTIVE`:** `GET …/promo-options` zwraca 200 i pusty pakiet. `POST` na takiej ofercie **niesprawdzony**: nieaktywna została tylko oferta 3, która ma zostać niewyróżniona. Stanu `ACTIVATING` nie zaobserwowano.
- Nie sprawdzono, czy wyróżnienie faktycznie wygasa 25.12. Było zgłoszenie odnowienia mimo `validTo` (#4458, tam przyczyną mogło być pole `promotion`). Codzienna kontrola ze spec §5 jest więc potrzebna.

### 3. `GET /sale/offer-promotion-packages` → 200

| Rodzaj | `id` | Nazwa | Cykl |
|---|---|---|---|
| `basePackages` | `emphasized10d` | Wyróżnienie | `PT240H` |
| `basePackages` | `emphasized1d` | Wyróżnienie Elastyczne | `PT24H` |
| `extraPackages` | `departmentPage` | Promowanie na stronie działu | `PT240H` |

Rynki cz, sk i hu (`additionalMarketplaces`) mają te same pakiety podstawowe, bez dodatkowych.

### 4. `GET /sale/offers/promo-options` → 200

| Oferta | Na liście | `GET` pojedynczej oferty |
|---|---|---|
| nigdy nieruszana | nie ma jej | `basePackage: null`, `marketplaceId: "unknown"` |
| wyróżniona teraz | pełny `basePackage` | to samo |
| po samym `REMOVE`, nigdy niewyróżniona | `basePackage: null`, `marketplaceId: "allegro-pl"` | to samo |
| kiedyś wyróżniona | `basePackage: null` (z dokumentacji, [#11013](https://github.com/allegro/allegro-api/issues/11013)) | niesprawdzone |

`limit` 1–5000, domyślnie 5000. 5001 i 0 → 400 `invalidDataFormat`. `offset` poza zakresem → 200 i pusta lista, 1 000 000 też. Odpowiedź ma `count` i `totalCount`. Lista może zawierać oferty usunięte i zarchiwizowane (#11013).

### 5. `GET /order/checkout-forms`

- Bez `status` zwraca także `CANCELLED`, również z `lineItems.boughtAt.gte`. Na koncie jest jedno zamówienie: `CANCELLED`, nieopłacone.
- `limit` najwyżej 100. 101 → 422 `VALIDATION_ERROR`.
- `offset + limit` najwyżej 10 000: 9900 + 100 działa, 9901 + 100 → 422 `TooLargeMaxResultWindowException`.
- `status` można powtórzyć: `status=READY_FOR_PROCESSING&status=CANCELLED`. Nieznany → 400.
- `fulfillment.status=RETURNED` i `CANCELLED` są przyjmowane (200), ale to statusy ustawiane przez sprzedawcę.
- `CANCELLED` obejmuje zamówienia opłacone i nieopłacone (nieopłacone Allegro anuluje samo po 7 dniach, z dokumentacji). Rozróżnia je `payment.finishedAt`. `READY_FOR_PROCESSING` obejmuje też płatność przy odbiorze.
- Historia: 12 miesięcy według poradnika, gwarantowane 180 dni ([#8363](https://github.com/allegro/allegro-api/issues/8363)). 100 dni wystarcza.

Potrzebne pola: `id`, `status`, `fulfillment.status`, `payment.type`, `payment.finishedAt`, `lineItems[].offer.id`, `lineItems[].quantity`, `lineItems[].boughtAt`, `count`, `totalCount`. Odpowiedź zawiera też dane kupującego (`buyer`, `delivery`, `invoice`): nie zapisywać i nie logować.

### 6. Rozliczenia

`GET /billing/billing-types` → 200, płaska lista `{id, description}`:

| `id` | Opis |
|---|---|
| `FEA` | Opłata za wyróżnienie |
| `FE1` | Opłata za wyróżnienie elastyczne |
| `FSF` | Prowizja od sprzedaży oferty wyróżnionej |
| `DPG` | Opłata za promowanie na stronie działu |
| `FHB` | Opłata za Pakiet Promo |

`GET /billing/billing-entries` → 200:

```json
{"occurredAt":"2026-12-15T13:16:03.005Z","type":{"id":"FEA","name":"Opłata za wyróżnienie","group":{"id":"promotion","name":"Reklama i promowanie"}},
 "asset":"DEBIT","marketplaceId":"allegro-pl","offer":{"id":"7782722174","name":"…"},"value":{"amount":"-19.00","currency":"PLN"},"tax":{"percentage":"23.00"}}
```

- Filtry działają: `type.id` (powtórzony albo po przecinku), `offer.id`, `occurredAt.gte`, `occurredAt.lte`. Nieznany typ → 200 i pusta lista.
- `limit` najwyżej 100 (101 → 422). `offset` najwyżej 10 000 (10 001 → 422 `VALIDATION_ERROR_OFFSET`).
- `occurredAt` był o 10 s późniejszy niż `CHANGE`. Po 30 s wpisu jeszcze nie było, po 71 s był.
- Wpis nie ma daty końca. Dla `FEA` przyjmij `occurredAt` + 10 dni. Odnowienie powinno dać kolejny wpis (niesprawdzone).
- Historia: 6 lat, trzeba podać okno dat (#8363). Filtr sprzed 10 lat nie daje błędu.
- Bez uprawnienia: spodziewane **403 `AccessDenied`**. Tak odpowiada inny zasób przy braku swojego uprawnienia ([#12836](https://github.com/allegro/allegro-api/issues/12836)). Obsłuż każde 403 z tego zasobu, nie tylko ten kod. Nowe uprawnienie wymaga ponownego połączenia konta, odświeżenie tokenu nie wystarczy.

### 7. `GET /sale/offers`

- `publication.status=ACTIVE` działa, można podać kilka statusów.
- `limit` najwyżej 1000 (1001 → 400). `offset + limit` najwyżej 10 000 000, powyżej → 400. Innego stronicowania nie trzeba.
- Są `count`, `totalCount`, `stats.visitsCount`, `stats.watchersCount`, `stock.sold`, `stock.available`, `external.id`. `stats` może być `null` (z dokumentacji).
- Aktywna oferta: `publication.startedAt` z datą aktywacji, `startingAt: null`. Nieaktywna: oba `null`. `startingAt` dotyczy zaplanowanego wystawienia. Po wznowieniu oferty `startedAt` może być nowsze niż pierwsze wystawienie (niesprawdzone), więc „nowy” lepiej liczyć z naszej daty dodania.

## Oferty testowe

Konto AL1, cena 219 zł, po 3 pary, sygnatury `Marka KT-1215T1313-0bb6 czarny-biały [ZUR3r<rozmiar>]`. Stan z 13:21. Kończy je koordynator.

| # | ID | Rozmiar | Status | Wyróżnienie |
|---|---|---|---|---|
| 1 | `7782722174` | 41 | `ACTIVE` | `emphasized10d` do 2026-12-25 13:15, bez odnowienia |
| 2 | `7782722175` | 42 | `ACTIVE` | nigdy |
| 3 | `7782722176` | 43 | **`INACTIVE`** | nigdy |

- Oferta 3 zawisła przy aktywacji. Ponowny `PATCH` ze statusem `ACTIVE` dał 202, ale po 3 min nadal była nieaktywna. Oferty 1 i 2 aktywowały się w ok. 10 s.
- Z tytułów ofert 1 i 2 ok. 2 min po aktywacji zniknął przedrostek `[TEST F7]`, razem ze zdarzeniem `OFFER_VISIBILITY_CHANGED`. Przyczyna nieustalona, prawdopodobnie moderacja tytułu. Przywrócony przez `PATCH`, po 3 min został. Szukaj tych ofert po ID.
- Produkt i oferta w naszej bazie były tylko w emulatorze i już ich nie ma. V1 musi zaimportować oferty albo dodać dokument `offers` z tymi ID.
