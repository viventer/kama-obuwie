# F1. Ustalenia techniczne

Fakty sprawdzone w kodzie i na sandboxie Allegro, potrzebne następnym falom. Sandbox może działać inaczej niż produkcja, na produkcji nic nie sprawdzano.

## K1, fala 0 (A1, 2026-12-15)

Dwa przebiegi na sandboxie przez `createMissingSizeOffer`: 13 ofert dwóch kolorów, a do tego 22 celowo zmienione żądania (21 odmów, 1 przyjęte). Każde przyjęte żądanie dostało odpowiedź 202 ze statusem `INACTIVE`, po 0,8–3,1 s.

### Równoległe tworzenie a produkty w katalogu

| Próba | Wynik |
|---|---|
| jeden kolor, 4 rozmiary naraz | 4 oferty, 4 różne produkty, po jednym na rozmiar |
| jeden kolor, 3 rozmiary naraz | 3 oferty, 3 różne produkty |
| drugi kolor, 3 rozmiary po kolei | 3 oferty, 3 różne produkty |

- Rozmiar jest parametrem produktu, więc osobny produkt na rozmiar jest prawidłowy. Równoległość nie tworzy dodatkowych.
- **Wniosek dla P1:** nie trzeba czekać na pierwszy rozmiar koloru. `parallelism: 4` zostaje.
- Uwaga poza K1: Allegro potrafi podpiąć ofertę pod produkt, który już jest w katalogu. Rozmiar 43 dostał produkt z innego testu, z innym kodem producenta, a rozmiary 41 i 42 obu kolorów dostały te same produkty, choć jeden kolor powstawał po kolei. Reguły dopasowania nie znamy. Marka w testach to „bez marki” i to ona ma znaczenie (niżej).
- **„Bez marki” a limit 5 ofert na produkt** (sandbox, 2026-12-16): przy tej marce Allegro podpięło ofertę pod produkt innego modelu mimo innego kodu producenta, koloru, materiału i tytułu, a potem odmówiło: `offerCounter`, „max 5 ofert do jednego produktu”. Po zmianie samej marki na „Rieker” powstał nowy produkt. Aplikacja wysyła „bez marki” także za markę „inna”. Na produkcji to nie zachodzi (właściciel, 2026-12-16). W danych testowych podawaj zwykłą markę.

### Kiedy `external.id` znajduje świeżą ofertę

`GET /sale/offers?external.id=…`, odpytywane co 0,4 s:

| Od czego liczone | Pomiary |
|---|---|
| od odpowiedzi 202 | 0,04, 0,5, 0,5, 0,95, 0,97, 0,97, 0,97, 0,98, 0,98, 1,4, 1,4 s |
| od przerwania żądania, które już wyszło | 1,4 i 2,4 s. Szukanie od razu po przerwaniu: nic |

- Przerwane żądanie (przerwane po 150 ms) **w obu próbach utworzyło ofertę**. Ponowne wywołanie ją podłączyło, bez drugiej.
- Szukanie jest dokładne: początek `external.id` i zapis małymi literami nic nie znajdują. Podwójne spacje zostają i też działają.
- Lista przez chwilę podaje stan 0, choć wysłano 2 (2 z 7 ofert pierwszego przebiegu). Dlatego podłączana oferta zawsze dostaje nasz stan, a lista nie służy do jego odczytu.
- **Wniosek dla P1:** „nie znaleziono” zaraz po próbie to „nie wiadomo”. `verify` nie zna czasu poprzedniej próby, więc gdy nic nie znajdzie, czeka ok. 30 s (zapas na produkcję, wartość przyjęta, nie zmierzona), szuka drugi raz i dopiero wtedy odpowiada `not_done`.

### Z czego powstaje `external.id`

`{offer.signature} [{SKU}r{rozmiar}]`, oba pola z **zapisanej oferty**. Z produktu tylko wtedy, gdy oferta nie ma sygnatury. Ta sama reguła obowiązuje przy tworzeniu, szukaniu i ręcznym podaniu numeru.

- Sygnatura i SKU koloru powstają raz i już się nie zmieniają: ani przez „Popraw”, ani przez ponowne „Wystaw”, ani po pierwszej ofercie. Inaczej poprawiona marka lub kod ukryłyby ofertę, która powstała bez odpowiedzi, i powstałaby druga.
- Nie ma stanu, który dowodzi, że żadna oferta nie powstała (element po odmowie mógł mieć wcześniej próbę bez odpowiedzi, a akcje znikają po 7 dniach), więc nie ma wyjątku od tej reguły.
- Skutek: po poprawieniu kodu oferta, koszyk i zamówienia nadal pokazują starą sygnaturę. Parametry oferty na Allegro i strona produktu biorą kod z produktu.

### Zmiana świeżej oferty

Dwie oferty, `PATCH` stanu, statusu i ceny ok. 0,5 s po odpowiedzi 202 na utworzenie:

| Wysłane | Wynik |
|---|---|
| stan 1, `ACTIVE`, nowa cena | 202, odczyt od razu pokazuje nowy stan i cenę. Status `INACTIVE` przez co najmniej 7 s, po 23 s `ACTIVE` |
| stan 0, `ENDED`, nowa cena | 202, odczyt od razu pokazuje stan 0 i nową cenę. Oferta nie trafiła do sprzedaży: po minucie nadal `INACTIVE`, czyli szkic, który można usunąć |

- Ten sam `PATCH` wysłany drugi raz, także ze stanem 0 i ceną, jest przyjmowany.
- **Zakończenie aktywnej oferty działa z opóźnieniem.** `PATCH` z samym `ENDED` dostał 202 i `retry-after: 120`, a oferta była `ACTIVE` jeszcze ponad minutę po kolejnym takim żądaniu. W innym przebiegu była `ENDED` po 15 s, ale lista `/sale/offers` nadal pokazywała `ACTIVE`. Dlatego `findAllegroOfferByExternalId` może przez chwilę zwrócić ofertę, którą właśnie zakończono.
- Zakończenia aktywnej oferty razem ze stanem 0 nie zmierzono.

### Ścieżki w odmowach

Wszystkie odmowy mają status 422 i `userMessage` po polsku.

| Co było złe | `path` | `code` |
|---|---|---|
| nazwa z rozmiarem ponad 75 znaków | `productSet[0].product.name` | `ProductValidationException` |
| nazwa poniżej 3 słów, niedozwolony znak w nazwie | **`productSet[0].product.parameters`** | `ProductValidationException` |
| brak wymaganego parametru, tekst zamiast liczby | `productSet[0].product.parameters` | `ProductValidationException` |
| kolor, kolor dodatkowy („brak”) albo rozmiar spoza słownika | `productSet[0].product.parameters` | `DictionaryParameterValueNotFound` |
| parametr, którego nie ma w kategorii | `productSet[0].product.parameters` | `ParameterNameNotFoundException` |
| brak zdjęć | `productSet[0].product.images` | `ProductValidationException` |
| zdjęcie nie do pobrania | `images` | `DownloadError.Forbidden` |
| cena poniżej 1 zł | `sellingMode.price.amount` | `PriceBelowMin` |
| cennik dostawy | `delivery.shippingRates.id` | `SHIPPING_RATES_NOT_FOUND` |
| warunki zwrotów, reklamacji | `afterSalesServices.returnPolicy`, `afterSalesServices.impliedWarranty` | `ConstraintViolationException.ReferencedValueExists` |
| tabela rozmiarów | `sizeTable` | `ConstraintViolationException.SizeTableOwnedBySeller` |
| producent odpowiedzialny | `productSet[0].responsibleProducer.name` | `RESPONSIBLE_PRODUCER_NAME_DOES_NOT_EXIST` |
| dwa teksty w sekcji opisu | `description.sections[0].items` | `VALIDATION_ERROR` |
| niedozwolony znacznik w opisie | `description.sections[0].items[0].content` | `VALIDATION_ERROR` |
| `external.id` ponad 100 znaków | `external` | `ConstraintViolationException.MaxLength` |

- **Wniosek dla P1:** mapa „Popraw” porównuje początek ścieżki. Sama ścieżka `parameters` nie wystarcza, bo trafiają tam też błędy tytułu: zaczynają się w `message` od „Product name”, a kolor i rozmiar rozpoznaje się po nazwie parametru w `userMessage`.
- Allegro przyjmuje nową ofertę ze stanem 0. Nie tworzymy ich, bo tak mówi spec §4.
- 429 i 401 nie udało się wywołać w kontrolowany sposób, więc ich kształt jest niesprawdzony.

### `signal` w kliencie Merchant Center

Sprawdzone na lokalnym serwerze z biblioteką `googleapis`:

- `signal` razem z `timeout`: gdy sygnał został przerwany w trakcie pobierania tokenu, gaxios go pomija i wysyła żądanie.
- sam `signal` i domyślny `node-fetch`: ten sam przypadek kończy **cały proces** nieobsłużonym błędem.

Dlatego `insertGmcProduct` łączy oba sygnały i podaje wbudowany `fetch`. Prawdziwego Merchant Center z `signal` nie sprawdzano.

## Stan K1 (przyjęte 2026-12-16)

- Silnik F9 dostał odczyty `resolveReplacedAction`, `getFailedActions` i `getAction`, bo Biome nie wpuszcza modułu do magazynu akcji.
- Niesprawdzone na żywo: odpowiedzi 429 i 401 z Allegro, błąd po stronie Google, ręczne podanie numeru oferty i „Wyślij ponownie” przy „Wymaga sprawdzenia”.
- Znane luki: parametry zmienione w trakcie publikacji nie trafią do ofert, które już powstały. Trzecia próba Merchant Center (ok. 6 min) może wyprzedzić trzecią próbę rozmiaru.
- Nazwa oferty na Allegro może pochodzić z produktu w katalogu. Właściciel: poza F1, to osobna funkcja (edycja oferty po wystawieniu).

## K2, fala 0 (A1, 2026-12-16)

### CORS zasobnika dev przed zmianą

`kama-obuwie-ap.firebasestorage.app`, odczyt przed pierwszą zmianą: pola `cors` nie było wcale (`null`), metageneration 3. Powrót do tego stanu to usunięcie całej konfiguracji CORS.

### CORS zasobnika dev po zmianie

```json
[{"origin":["https://*-dev.kama-obuwie.pl","http://localhost:*"],"method":["PUT"],"responseHeader":["Content-Type","x-goog-content-length-range"],"maxAgeSeconds":3600}]
```

Cloud Storage przyjmuje `*` w środku adresu i w miejscu portu, więc jedna reguła obejmuje wszystkie dev-stacki. Odczyt obrazków przez `<img>` CORS nie potrzebuje.

### Wysyłka z przeglądarki

Adres robi `createUploadTarget` (`src/modules/drafts/server/storage.ts`): podpis V4, 15 minut. Typ i rozmiar wymusza sam Storage, bo oba nagłówki są częścią podpisu. Przeglądarka musi wysłać dokładnie te, które dostała: `Content-Type` i `x-goog-content-length-range: 0,31457280`. Sprawdzone żądaniami z nagłówkiem `Origin`:

| Żądanie | Odpowiedź |
|---|---|
| `OPTIONS` z dev-stacka i z localhost | 200, `access-control-allow-origin` z tym adresem |
| `OPTIONS` z innej strony | 200 bez `access-control-allow-origin`, więc przeglądarka nie wyśle pliku |
| `PUT` 1 kB, `PUT` dokładnie 30 MB | 200 |
| `PUT` 31 MB | 400 `EntityTooLarge` |
| `PUT` z innym typem albo innym limitem | 403 `SignatureDoesNotMatch` |
| `PUT` bez nagłówka limitu | 400 `MalformedSecurityHeader` |

Odpowiedzi z błędem też mają nagłówki CORS, więc panel zna status. Wysyłki z prawdziwej przeglądarki nie sprawdzano.

### Kroki dla produkcji (robi właściciel, przed wdrożeniem)

1. Zapisz obecną konfigurację: `gcloud storage buckets describe gs://<zasobnik> --format="json(cors_config)" > cors-przed.json`.
2. Przygotuj `cors.json`: wszystkie reguły z `cors-przed.json` i dopisana reguła z tej sekcji, z `"origin"` równym tylko adresowi, pod którym otwiera się panel. Polecenie z punktu 3 zastępuje całą konfigurację, więc pominięta reguła znika.
3. `gcloud storage buckets update gs://<zasobnik> --cors-file=cors.json`.
4. Sprawdź, zmiana działa po chwili: `curl -i -X OPTIONS -H "Origin: <adres panelu>" -H "Access-Control-Request-Method: PUT" -H "Access-Control-Request-Headers: content-type,x-goog-content-length-range" "https://storage.googleapis.com/<zasobnik>/drafts/test"`. Odpowiedź ma `access-control-allow-origin` z adresem panelu.
5. Wgraj w panelu jedno zdjęcie i otwórz jego adres bez części po `?`. Ma być odmowa, bo pliki wersji roboczych czyta się tylko przez podpisany adres (spec §9).

Powrót: ten sam rozkaz z `cors-przed.json`, a gdy reguł nie było, `gcloud storage buckets update gs://<zasobnik> --clear-cors`.
