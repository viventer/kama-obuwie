# F1. Przegląd obecnej logiki wystawiania

Wątek 1B, 2026-12-14. Wynik przeglądu z spec F1 §7 („Przegląd przed implementacją”), zrobiony na kodzie po refaktorze (`main` w `57f46a7`). Dokument opisuje fakty. Decyzje należą do użytkownika, a zmiany w spec wprowadza wątek 1F.

**Metoda.** Tylko czytanie kodu i dokumentacji. Nic nie było uruchamiane, a Allegro, także sandbox, nie dostało żadnego wywołania. Dokumentację Allegro czytano z publicznych stron `developer.allegro.pl` i z pliku `swagger.yaml`. Gdy coś jest przypuszczeniem, jest tak oznaczone.

**Szacunki** są w godzinach pracy agenta, z testami, bez czasu użytkownika. Mają charakter orientacyjny.

## 1. Gdzie dziś jest logika (mapa po refaktorze)

Spec F1 podaje ścieżki sprzed refaktoru. Odpowiedniki:

| Spec (stara ścieżka) | Dziś | Rola |
|---|---|---|
| `PostOfferForm.tsx` | `src/modules/offers/components/forms/PostOfferForm.tsx`, strona `src/app/admin-panel/offers/create/[id]/page.tsx` | formularz „Wystaw”. Woła jedną akcję serwera i czeka |
| `server-actions/offers/offers.ts`, `server-actions/allegro/offers.ts` | `src/modules/offers/actions.ts:44` (`postOfferAction`) → `src/modules/offers/server/post-offer.ts:62` (`postOffer`) | cała publikacja modelu |
| `app/api/allegro/offers/*` | `src/modules/offers/server/allegro/offers.ts` (`createAllegroOffer`, `patchAllegroOffer`) | wywołania `/sale/product-offers`. Tras API dla panelu już nie ma |
| `helpers/allegroOffers.ts` | `src/modules/offers/allegroOffers.ts` (opis), `src/modules/offers/server/allegro/productOffer.ts` (żądanie jednej oferty), `.../productContent.ts` (zmienne opisu) | budowa żądania do Allegro |
| `allegroParameters.ts` | `src/modules/offers/server/allegro/parameters.ts` | parametry produktu, kolor, kod producenta, rozmiar |
| `app/api/allegro/offers/individual/route.ts` | `createSizeOffer` w `src/modules/offers/server/allegro/sizeOffers.ts:70` | oferta jednego rozmiaru po wystawieniu |
| zmiana stanu i ceny po wystawieniu | `src/modules/offers/server/edit-offer.ts` (`editOffer:26`, `setAvailability:52`, `changePrices:71`), sprzedaż i zwroty: `src/modules/offers/server/availability.ts` | |
| `helpers/productInfo.ts` | `src/modules/catalog/productInfo.ts` | sklep czyta z opisu opis sprzedażowy i zalety |
| Merchant Center | `src/modules/offers/server/gmc/sync.ts`, `.../gmc/offerProducts.ts`, `src/integrations/gmc/client.ts` | |
| `POST /api/sizing-tables` | `createSizingTable` i `saveSizingTable` w `src/modules/catalog/server/service.ts:142`, `:173` | tabela rozmiarów u nas i na Allegro |
| `docs/refactor/PLAN.md` (spec §7, §13) | nie istnieje. Struktura jest w `docs/architecture.md` | |

**Przebieg `postOffer` dziś** (`post-offer.ts:62–125`):

1. Czyta szkic oferty, produkt, tabelę rozmiarów i kategorię Allegro (z parametrami i listą producentów odpowiedzialnych).
2. `saveVariantOffers` (`:150`): dla każdego koloru zapisuje albo uzupełnia dokument `offers` z nowym SKU (`:178`). Dostępność, ceny i warunki są wspólne dla wszystkich kolorów, tytuł osobny.
3. Dla każdego koloru po kolei: `createSizes` (`:195`) tworzy jedną ofertę Allegro na każdy rozmiar **z tabeli rozmiarów**. Przy pierwszym kolorze najpierw pierwszy rozmiar osobno (jego błąd przerywa całość), potem reszta po 4 naraz (`:37`). Błędy kolejnych rozmiarów są tylko ostrzeżeniami.
4. Po każdym kolorze: zapis identyfikatorów ofert tego koloru (`:101`), potem `products.offersIds`, `SKU` i `creationStage: "done"` (`:102–106`).
5. Merchant Center: po każdym kolorze, gdy zaznaczono „Dodaj do Merchant Center”. Błąd jest ostrzeżeniem (`:108–117`).

Żądanie do Allegro (`productOffer.ts:48–123`): `productSet` z nazwą `"{tytuł} {rozmiar}"`, kategorią, parametrami, zdjęciami, producentem odpowiedzialnym, informacją o bezpieczeństwie i osobą odpowiedzialną; `sellingMode`, `delivery`, `afterSalesServices` (`saleTerms.ts`), `stock`, opis z podstawionymi zmiennymi, `sizeTable` (tylko gdy tabela ma `allegroId`), `external.id = "{sygnatura} [{SKU}r{rozmiar}]"`, zdjęcia AI. `postOffer` dokłada `payments.invoice: "VAT"` i stawkę 23% (`post-offer.ts:39`). Pola `publication` nie ma.

## 2. Pola z obecnego formularza: gdzie są dziś

| Pole | Gdzie w kodzie | Uwagi dla F1 |
|---|---|---|
| marka, kod producenta | `ProductSchema`, `src/modules/catalog/schemas.ts:161–162` (do 32 znaków) | marka opcjonalna w schemacie |
| kolory | `ColorVariantSchema`, `schemas.ts:112` (kolor 3–32 znaki, odcień i kolor dodatkowy opcjonalne) | nazwa koloru: luka 5 |
| cena zakupu i sugerowana | `schemas.ts:174`, `:176` (tylko `min(0)`) | „sugerowana > zakupu” sprawdza tylko formularz (`EditProductParametersForm.tsx:129`), serwer nie (N12) |
| ceny sprzedaży i warunki | `PostOfferFormSchema`, `src/modules/offers/schemas.ts:207`, braki: `findMissingSaleTerm`, `action-schemas.ts:17` | serwer sprawdza (`superRefine`) |
| tabela rozmiarów | `product.sizingTableId`, `SizingTableSchema` `schemas.ts:71` (nazwa do 32 znaków) | luka 12 |
| dostępność | `OfferSchema.availability`, `offers/schemas.ts:74`, wartość tekstowa | **jedna mapa dla wszystkich kolorów** (N3) |
| tytuł | `PostOfferFormSchema.title`, `offers/schemas.ts:216` (12–72 znaki na kolor) | limit Allegro 75 dotyczy tytułu z rozmiarem (N6) |
| kategoria główna | `product.rootCategory`, `schemas.ts:179` | decyduje o nazwach „Rozmiar (new)” i „Długość wkładki wew.” (`parameters.ts:64–70`). Musi wynikać z kategorii, jak w spec |
| zdjęcie poglądowe | `product.samplePhoto`, `schemas.ts:164`, używane w listach panelu (`ProductsDataTable`, `ProductStageTable`, `SamplePhoto.tsx`) | |
| EAN | `PostOfferFormSchema.EAN`, formularz wysyła `{}` (`PostOfferForm.tsx:59`) | zgodnie ze spec: wyłączony |
| SKU | `generateUniqueSKU`, `post-offer.ts:178`, zbiór w Redis (`catalog/server/skuInternal.ts`) | nadawany przy każdej próbie od nowa (N1) |
| producent odpowiedzialny | `product.responsibleProducer.AL1`, wymagany w `productOffer.ts:55` | P7 |
| cechy | `product.features`, `schemas.ts:177`, czyta wyszukiwarka sklepu (`storefront/search/*`) | P8 |
| Merchant Center | `PostOfferFormSchema` `offers/schemas.ts:220–235` (tytuł 3–140, wymagany przy zaznaczeniu), wysyłka `post-offer.ts:108` | P9 |
| gwarancja, pasujące kategorie, inne informacje | `schemas.ts:169`, `:172`, `:178` | P10 |

## 3. Luki 1–12 ze spec §7

Status: **potwierdzona**, **zmieniona** (jest, ale wygląda inaczej niż w spec), **nieaktualna**.

### Luka 1. Publikacją steruje przeglądarka — zmieniona

- **Dziś.** Po refaktorze sekwencja jest już na serwerze: formularz woła jedną akcję (`PostOfferForm.tsx:80`), a całą publikację robi `postOffer`. Przeglądarka nie steruje kolejnością.
- **Brakuje.** To nadal jedno żądanie HTTP na cały model: bez postępu, bez wznowienia, z limitem czasu żądania na Cloud Run (5 min według spec F9 §5.2). Model z 3 kolorami i 10 rozmiarami to 30 żądań do Allegro, a każde może trwać do 60 s (`src/integrations/allegro/client.ts:64`). Czy akcja serwera kończy pracę po zamknięciu karty, nie sprawdzano (przypuszczenie: Next nie przerywa jej sam, ale wynik nigdzie nie trafia).
- **Ryzyko.** Średnie dziś, wysokie przy większych modelach. Przerwanie w połowie prowadzi do luk 2 i N1.
- **Praca.** W całości przejmuje to F9 (silnik) i K1 (operacja na jednej ofercie). Osobnej poprawki nie potrzeba.

### Luka 2. Częściowa porażka gubi oferty — potwierdzona, zmieniona

- **Dziś.** Identyfikatory zapisują się po każdym kolorze (`post-offer.ts:101`), nie na końcu całości. Wewnątrz koloru nadal dopiero po wszystkich rozmiarach. Przerwanie żądania w trakcie koloru gubi identyfikatory ofert już utworzonych na Allegro.
- **Brakuje.** Zapisu identyfikatora od razu po utworzeniu jednej oferty (tak robi już `createSizeOffer`, `sizeOffers.ts:84–87`, przez `FieldPath`, czyli bez nadpisywania innych rozmiarów).
- **Ryzyko.** Wysokie: duplikaty na Allegro i oferty, o których panel nie wie (stan się nie zsynchronizuje ze sprzedażą w sklepie).
- **Praca.** Część K1. Około 2 h razem z N1.

### Luka 3. `creationStage: "done"` po pierwszym kolorze — potwierdzona

- **Dziś.** `post-offer.ts:102–106`, w pętli po kolorach, więc już po pierwszym kolorze produkt jest „done”. `creationStage === "done"` przełącza też edycję treści na wysyłanie zmian do ofert Allegro (`product-content.ts:61`, `:100`, `:130`).
- **Brakuje.** W F1 wersja robocza jest osobno (`productDrafts`, P11), a `products` powstaje przy publikacji. Trzeba ustalić, kiedy produkt jest „done”: proponowana zasada to „po pierwszej udanej ofercie”, bo od tej chwili edycja treści ma iść na Allegro.
- **Ryzyko.** Średnie: stara lista etapów pokazuje model jako wystawiony, gdy część kolorów nie powstała.
- **Praca.** 0,5 h w K1, gdy zasada będzie ustalona.

### Luka 4. Stan 0 — potwierdzona, a do tego serwer nie sprawdza stanu wcale

- **Dziś.** Zakaz 0 jest tylko w przeglądarce: `validateAvailability` (`src/modules/offers/availability.ts:37`) woła `PostOfferForm.tsx:72`. `postOffer` dostępności nie sprawdza. Formularz domyślnie wpisuje 1 (`PostOfferForm.tsx:53`). `createSizes` iteruje po **tabeli rozmiarów** (`post-offer.ts:201`), a stan bierze z dostępności (`productOffer.ts:109`), z zerem dla brakującego klucza.
- **Brakuje.** Pomijania rozmiarów ze stanem 0 (i oznaczenia ich jako „pominięte”), sprawdzenia na serwerze, że model ma co najmniej jeden rozmiar > 0, oraz odrzucenia pustego pola.
- **Ryzyko.** Dziś bezpośrednie wywołanie akcji z 0 utworzy aktywną ofertę z zerowym stanem albo dostanie odmowę Allegro (nie sprawdzano, które).
- **Praca.** 1–1,5 h w K1 (filtr, walidacja serwerowa, testy).

### Luka 5. Nazwa koloru bierze odcień — potwierdzona, zasięg większy niż w spec

- **Dziś.** `getColorVariantName` (`src/modules/catalog/colorVariants.ts:9`): `odcień || kolor` plus `-kolor dodatkowy`. Klucz łączy zdjęcia (`editedPhotos.colorVariantName`), dokument `offers.colorVariantName`, `products.offersIds` i `SKU`, sygnaturę, wybór koloru w sklepie i **parametr Allegro „Kod producenta”** (`parameters.ts:58`: `"{kod} {nazwa koloru}"`).
- **Brakuje.** Ochrony przed dwoma kolorami jednego modelu o tej samej nazwie. Dziś nic jej nie sprawdza: drugi kolor nadpisze klucze pierwszego, a na Allegro oba dostaną ten sam „Kod producenta”.
- **Ryzyko.** Wysokie, gdy się zdarzy (pomieszane zdjęcia i oferty). Prawdopodobieństwo zależy od tego, czy słownik odcieni Allegro powtarza nazwy pod różnymi kolorami. Nie sprawdzano.
- **Opcje.** (a) zmiana klucza na `kolor-odcień-dodatkowy`: zmienia sygnatury, `external.id`, klucze w `products` i Allegro, więc wymaga migracji danych i operacji masowej. (b) odmowa przy imporcie i publikacji, gdy dwa kolory modelu dają tę samą nazwę: 1 h, bez migracji. Rekomendacja: (b). Pytanie Q3.

### Luka 6. `parseSignature` bierze ostatnie słowo — potwierdzona, mniejsza waga dla F1

- **Dziś.** `src/modules/offers/signature.ts:29–30`: ostatnie słowo to kolor, przedostatnie to kod. Nazwa koloru łączy części myślnikiem, więc psuje się tylko wartość ze spacją w środku. Tak samo psuje się **kod producenta ze spacją** (`AB 123`). Odczytu używają: dopasowanie oferty bez `productId` do produktu (`sizeOffers.ts:183`), synchronizacja (`sync/matchingProducts.ts:16`, `sync/syncOffers.ts:53`, `sync/syncSizes.ts:142`), strona produktu i listing w sklepie, Merchant Center (`gmc/offerProducts.ts:127`, `:150`).
- **Dla F1.** Nowe oferty mają `productId`, więc publikacja i `createSizeOffer` nie czytają sygnatury. Odczyt zostaje w synchronizacji i sklepie dla ofert połączonych (`connectedOffers`).
- **Ryzyko.** Niskie dla F1, średnie dla synchronizacji. Spec §3 normalizuje kody bez spacji tylko do porównania, zapis zostaje z pisownią użytkownika.
- **Praca.** Poza F1. Rekomendacja: nie ruszać teraz, dopisać do wątku o synchronizacji (NOTES, „Oferty Allegro i Google”).

### Luka 7. Tworzenie pojedynczej oferty — zmieniona

- **Dziś.** Trasy `offers/individual` nie ma. Jej rolę ma `createSizeOffer` (`sizeOffers.ts:70`), wołane przez `updateSizeOffers` z „Edytuj ofertę” i „Zmień dostępność” dla rozmiaru bez oferty albo z ofertą usuniętą na Allegro (404). Identyfikator zapisuje się od razu (to już jest dobrze).
- **Brakuje.** (a) VAT i faktury: `SALE_TERMS` dokłada tylko `postOffer` (potwierdza NOTES). (b) Ceny rozmiaru: `buildSaleTerms` bierze `sellingPrices.AL1`, nie `allegroIndividualPrices`. (c) Sprawdzenia duplikatu: brak identyfikatora w bazie wystarcza, żeby utworzyć nową ofertę. (d) Pomijania stanu 0: `updateSizeOffers` (`sizeOffers.ts:47`) bierze wszystkie rozmiary, a `setAvailability` dla 0 tworzy ofertę i od razu ją kończy (`getStockPatch`, `availability.ts:92`).
- **Ryzyko.** Średnie: oferty bez faktury VAT i w złej cenie, możliwe duplikaty po zgubionym zapisie.
- **Praca.** Wspólna funkcja „utwórz brakującą ofertę rozmiaru” dla publikacji, ponowienia i zwiększenia stanu (spec §4): 2–3 h. To ta sama operacja, której potrzebuje F9 (`perform`), więc warto ją zbudować raz w K1.

### Luka 8. Porównanie marki — nieaktualna jako luka kodu

- **Dziś.** Kod nie ma żadnego wykrywania istniejącego modelu. Jedyne porównanie to synchronizacja: `where("manufacturerCode", "==", …)` (`sync/matchingProducts.ts:29`, `sizeOffers.ts:190`), czyli dokładny kod, z wielkością liter, bez marki.
- **Dla F1.** To opis nowego zachowania (§3 spec: wykrywanie w karcie, od 2026-12-17 nie w imporcie), nie błąd do poprawy. Zostaje uwaga: literówki w marce dadzą osobny model, a pole `manufacturerCodeNormalized` wymaga jednorazowego uzupełnienia na wspólnej bazie (operacja masowa, tylko za zgodą).

### Luka 9. Zdjęcie o zbyt wysokim numerze — potwierdzona

- **Dziś.** `convertToAllegroDescription` (`src/modules/offers/allegroOffers.ts:134–139`): „rozmiarówka” to ostatni adres, a numer `n` to `imagesUrls[n-1]`. Lista ma na końcu zdjęcie „jak wybrać rozmiar” (`productContent.ts:19–22`), więc numer równy liczbie zdjęć + 1 daje to zdjęcie, a wyższy daje `undefined`. Brak numeru w elemencie (`element.image!`) też daje `undefined`. Serwer niczego nie sprawdza.
- **Do tego.** Pusty tekst jest pomijany (`:127`), więc sekcja z samym pustym tekstem trafia do Allegro bez elementów (prawdopodobnie odmowa Allegro, niesprawdzone).
- **Praca.** Sprawdzenie w funkcji braków (spec §9: „jedna wspólna funkcja”) i przed publikacją: 1 h.

### Luka 10. Sklep rozpoznaje sekcje po znakach — potwierdzona

- **Dziś.** `src/modules/catalog/productInfo.ts:78` (zalety po ✅) i `:118–145` (opis sprzedażowy po `<h2>` bez słów „rozmiar”, „dane”, „cechy”, „zalety” i podobnych).
- **Dla F1/F4.** Gotowe polecenia muszą dawać ten format. To wymaganie dla promptów F4, nie zmiana kodu F1. Testy promptów na stałych danych (AGENTS.md §2) powinny sprawdzać `parseProductDescription` na wyniku.

### Luka 11. `{kolor}` w formie podstawowej — potwierdzona

- **Dziś.** `productContent.ts:58`: `kolor: colorVariant.color`, czyli kolor bazowy, bez odcienia i bez odmiany.
- **Dla F1.** Odmiana przez przypadki wymaga słownika form dla wartości Allegro (kilkadziesiąt kolorów) albo unikania takich zdań w promptach F4. Rekomendacja: unikać w promptach, bez słownika (Q6). Ta sama potrzeba dotyczy „Kopiuj do pozostałych kolorów” w Tytule (K15 mówi o „poprawnej formie”).

### Luka 12. Tabela rozmiarów — częściowo nieaktualna

- **Dziś.** `POST /api/sizing-tables` nie istnieje. „Utwórz nową” (`SizingTablesDataTable.tsx:106`) zapisuje pustą tabelę w Firestore z charakterystyką „normalna” (domyślna wartość schematu, `schemas.ts:82`) i przechodzi do formularza edycji. Dopiero zapis w edycji (`saveSizingTable`, `service.ts:173`) zapisuje charakterystykę i tworzy tabelę na Allegro. Odmowa Allegro jest tylko ostrzeżeniem.
- **Brakuje.** Jednej operacji „utwórz tabelę u nas i na Allegro” dla okna z F1. Do tego oferta bez `allegroId` tabeli powstaje bez tabeli rozmiarów, po cichu (`productOffer.ts:74–76`).
- **Praca.** 1 h: serwis łączący `createSizingTable` i `saveSizingTable`, okno pokazuje ostrzeżenie. Pytanie Q5: czy brak tabeli na Allegro ma blokować publikację.

## 4. Nowe luki (spoza listy w spec)

| # | Luka | Gdzie | Ryzyko | Praca |
|---|---|---|---|---|
| N1 | **Ponowienie po przerwaniu duplikuje pierwszy kolor.** Przy ponownym wysłaniu formularza pierwszy kolor ma już identyfikatory ofert, więc nie pasuje do warunku „bez `allegroOffersIds`”, ale dostaje szkic (`index === 0 && isDraft`). Wtedy dostaje nowe SKU i wszystkie rozmiary tworzą się drugi raz, a zapis `allegroOffersIds: { AL1: ids }` nadpisuje stare identyfikatory | `post-offer.ts:183–190`, `:101` | wysokie, dziś możliwe po błędzie drugiego koloru i ponownym wejściu w formularz (niesprawdzone, czy panel pozwala wejść ponownie po `done`) | w K1 |
| N2 | **SKU nadawany przy każdej próbie.** Oferta koloru bez identyfikatorów dostaje nowe SKU przy każdym wysłaniu (`:178`). SKU jest w `external.id`, więc oferta utworzona na Allegro przed przerwaniem ma inne `external.id` niż ta, której szukałoby `verify` z F9 | `post-offer.ts:178`, `productOffer.ts:112–118` | wysokie dla F9: `verify` po `external.id` nie znajdzie oferty i zrobi duplikat | SKU nadawany raz, przy zakładaniu akcji, zapisany przed pierwszym wywołaniem Allegro. 0,5 h |
| N3 | **Dostępność wspólna dla wszystkich kolorów.** Formularz ma jedną mapę dostępności, a `postOffer` kopiuje ją do każdego koloru | `offers/schemas.ts:210`, `post-offer.ts:156–172` | F1 wymaga „Rozdziel na kolory” | dostępność na kolor w danych wejściowych publikacji: 1 h |
| N4 | **Serwer nie sprawdza dostępności przy wystawianiu** (luka 4) | `post-offer.ts:62–76` | średnie | w K1 |
| N5 | **Wynik 202 nie jest odczytywany.** Dokumentacja Allegro: POST bez `publication` aktywuje ofertę od razu; 201 to oferta utworzona, 202 to przyjęte do sprawdzenia (opis, duplikaty, do 2 h dla nowego produktu w katalogu), wynik pod `GET /sale/product-offers/{offerId}/operations/{operationId}`. Kod bierze `id` z odpowiedzi i nie rozróżnia kodów (potwierdza NOTES) | `server/allegro/offers.ts:33–41` | średnie: oferta odrzucona po 202 wygląda w panelu jak wystawiona | F9 §4 już to przewiduje. Do ustalenia, czy „udany” to 201/202, czy dopiero aktywna oferta (Q2) |
| N6 | **Tytuł z rozmiarem może przekroczyć 75 znaków.** Nazwa produktu na Allegro to `"{tytuł} {rozmiar}"` (`productOffer.ts:88`), a limit Allegro to 12–75 znaków i co najmniej 3 słowa (dokumentacja `createProductOffers`). Tytuł 72 znaki + „ 34-35” daje 78 | `offers/schemas.ts:216`, `productOffer.ts:88` | niskie, ale błąd danych dopiero przy publikacji | limit tytułu liczony z najdłuższym rozmiarem tabeli: 0,5 h |
| N7 | **Zwrot podnosi stan bez tworzenia oferty.** Spec §4 wymienia trzy ekrany, a czwarta droga do stanu > 0 to zwrot: `changeItemStock` łata tylko istniejącą ofertę Allegro | `server/availability.ts:79–88` | średnie: rozmiar wystawiony z 0 i zwrócony nie wróci na Allegro | ta sama funkcja co luka 7, wołana jako ostrzeżenie: 0,5 h (Q4) |
| N8 | **„Zmień ceny” ostrzega o rozmiarze bez oferty** („Brak oferty na AL1 dla rozmiaru…”), choć cenę zapisuje. Spec §4 chce zapisu bez komunikatu | `edit-offer.ts:93` | niskie | 0,25 h |
| N9 | **Cena sugerowana > zakupu tylko w formularzu** | `EditProductParametersForm.tsx:129`, `schemas.ts:174` | niskie, ale F1 ma nowy formularz | reguła w schemacie Dane podstawowe: 0,25 h |
| N10 | **Kolizja SKU przy awarii Redis.** `isSKUUsed` przy błędzie Redis zwraca „wolne” (`skuInternal.ts:37`), a `insertOffer` przy istniejącym SKU zwraca **cudzy** dokument bez zapisu (`store.ts:22–25`). Publikacja pisałaby wtedy identyfikatory do oferty innego modelu | `skuInternal.ts:30–39`, `store.ts:22` | niskie prawdopodobieństwo, wysoki skutek | przy awarii Redis odmówić nadania SKU: 0,5 h. Pytanie, czy w ramach F1 (Q7) |
| N11 | **Merchant Center to wpis na rozmiar, nie na kolor.** `buildGmcProducts` tworzy produkt na każdy rozmiar (`gmc/offerProducts.ts:67`), więc spec §10 („jeden wpis na kolor”) jest nieścisła. Rozmiary ze stanem 0 idą jako niedostępne, zgodnie ze spec §4 | `gmc/sync.ts:18–40` | brak | poprawka spec w 1F |
| N12 | **Oferta może wyjść bez tabeli rozmiarów** na Allegro, gdy tabela nie ma `allegroId` (luka 12) | `productOffer.ts:74–76` | niskie | Q5 |

## 5. Zostaje bez zmian

Spec mówi: „Tworzenie i wystawianie ofert zostaje takie jak dziś, razem z kontraktami API”. Po przeglądzie bez zmian mogą zostać:

- budowa żądania jednej oferty: `buildProductOffer` (`productOffer.ts:48`), `buildSaleTerms` (`saleTerms.ts`), `formatAllegroProductParameters` i `addMissingAllegroParameters` (`parameters.ts`), `buildSizeDescription` (`productContent.ts:39`). Przyjmują gotowe dane i nie znają interfejsu. To dobry punkt startu dla K1, a test porównawczy z K24 może porównać ich wynik przed i po;
- kształt dokumentów `offers` i `products` (poza dostępnością na kolor, N3, która mieści się w obecnym kształcie, bo każdy kolor ma własny dokument `offers`);
- `external.id` w formacie `"{sygnatura} [{SKU}r{rozmiar}]"` (`externalId.ts:56`), pod warunkiem N2;
- klient Allegro (`src/integrations/allegro/client.ts`): rozróżnia brak odpowiedzi (`status: 0`, `:84`) od odmowy z kodem i listą błędów. To wystarcza F9 do podziału na „wynik nieznany”, „błąd przejściowy” (5xx, 429) i „błąd danych” (4xx);
- Merchant Center (`addOfferToGmc`) i reguła „błąd GMC nie cofa ofert”;
- ukrywanie koloru z samymi zerami na liście, w wyszukiwarce i w wyborze koloru: **już działa** (`listingJoins.ts:96`, `:147`, `search/buildDocs.ts:106`, `ProductPage.tsx:66–69`). Z §4 spec brakuje tylko domyślnego koloru strony produktu (`ProductPage.tsx:78` bierze pierwszy kolor bez względu na stan): 0,25 h.

## 6. Do oddzielenia od interfejsu

| Co | Dziś | Docelowo |
|---|---|---|
| sprawdzenie dostępności | `validateAvailability` w przeglądarce | wspólna funkcja braków (spec §9), wołana przez kartę i serwer |
| reguły cen (sugerowana > zakupu) | `EditProductParametersForm.tsx:129` | schemat etapu Dane podstawowe |
| numery zdjęć w opisie | nigdzie | funkcja braków (luka 9) |
| tytuł Merchant Center | pole formularza | zależnie od P9 |
| dane wejściowe publikacji | `PostOfferFormValues` + produkt + szkic oferty | jeden obiekt „model do publikacji”, budowany z wersji roboczej F1 albo ze starego formularza (wdrożenie 2C: stary formularz ma korzystać z nowej publikacji) |

## 7. Co zmienia F9

F9 spec §4 i §11 ustala: publikacja to jedna akcja na model, grupy to kolory, element to oferta rozmiaru (osobno wpis koloru w Merchant Center), `verify` szuka zapisanego identyfikatora, a gdy go brak, oferty po `external.id`.

| Punkt §7 / spec F1 | Po F9 |
|---|---|
| luka 1 | **nieaktualna jako osobna praca**: rozwiązuje ją silnik F9 |
| luki 2, 3 | zostają, ale zmienia się kształt rozwiązania: `perform` tworzy jedną ofertę i od razu zapisuje jej identyfikator przez `FieldPath` (jak `createSizeOffer`), `onFinished` zamyka wersję roboczą i ustala „done” |
| luka 7 | ta sama funkcja staje się `perform`. Brak sprawdzenia duplikatu zastępuje `verify` |
| N2 | **warunek konieczny dla `verify`**: SKU musi być znane przed pierwszą próbą |
| N5 | F9 §4 każe sprawdzić aktywację. Wymaga decyzji Q2 |
| kolejność | dziś Merchant Center idzie po ofertach koloru. F9 ustala, że nie czeka na Allegro |
| równoległość | dziś 4 rozmiary naraz. F9 §4 każe sprawdzić na sandboxie, czy równoległe rozmiary nie tworzą kilku produktów w katalogu Allegro. Przypuszczenie: ryzyko jest małe, bo każdy rozmiar to osobny produkt (nazwa i parametr „Rozmiar” zawierają rozmiar), ale „Kod producenta” jest wspólny dla koloru. Do sprawdzenia w K1 |
| pierwszy rozmiar jako próba | dziś błąd pierwszego rozmiaru zatrzymuje całość (`post-offer.ts:221`). W F9 każdy element jest niezależny, a P1 (spec F1 §5) mówi, że wspólny błąd po częściowej publikacji można pominąć. Bez tej próby błąd danych wspólny dla modelu (np. zły parametr) da N nieudanych elementów z tym samym powodem: F9 łączy je w jeden wiersz (K15 F9), więc to akceptowalne |
| spec F1 §10, ostatni wiersz | „zadanie obsługuje małą porcję ofert i zleca następną” jest nieaktualne: jeden element na ofertę (F9 §11) |
| spec F1 §13 | krok 5 zależy od F9, krok 1 to K1 z jedną ofertą na wywołanie |

## 8. Punkty §7 nieaktualne

- Luka 1 w obecnym brzmieniu („steruje przeglądarka”): sekwencja jest na serwerze. Zostaje problem jednego długiego żądania, który rozwiązuje F9.
- Luka 7: trasa `offers/individual` nie istnieje, jest `createSizeOffer`, które już zapisuje identyfikator od razu.
- Luka 8: nie opisuje błędu w kodzie, tylko założenie nowej funkcji.
- Luka 12: `POST /api/sizing-tables` nie istnieje. Charakterystyka i tabela na Allegro zapisują się w edycji, ale nie w jednym kroku.
- Ścieżki w §7 i §13 (`PostOfferForm.tsx`, `app/api/allegro/offers/*`, `server-actions/*`, `helpers/*`, `docs/refactor/PLAN.md`, gałęzie `refactor/*`): zastępuje je tabela w §1 tego dokumentu.
- Spec §10: „Merchant Center, jeden wpis na kolor” to jeden wpis na rozmiar (N11), a publikacja w porcjach to element na ofertę.
- Spec §4, K29: ukrywanie koloru z samymi zerami na liście i w wyszukiwarce już działa. Zostaje domyślny kolor strony produktu.

## 9. Opis z dwoma tekstami w sekcji (spec §7)

- **Dokumentacja.** Schemat `StandardizedDescription` w `swagger.yaml` Allegro określa sekcję jako listę elementów TEXT albo IMAGE, bez ograniczenia ich liczby i kombinacji w samym schemacie. Jedyny podany limit to 40 000 bajtów opisu. Allegro sprawdza „politykę opisów” asynchronicznie (odpowiedź 202), a jej treści nie znaleziono w czytanych stronach.
- **Wiedza ogólna, niesprawdzona:** edytor Allegro oferuje układy: tekst, zdjęcie, zdjęcie i tekst, tekst i zdjęcie, dwa zdjęcia. Dwóch tekstów w jednej sekcji nie ma, więc prawdopodobnie Allegro je odrzuci.
- **Kod.** `DescriptionRowSchema` (`schemas.ts:103–108`) pozwala na dowolny układ, a `convertToAllegroDescription` przepisuje go 1:1.
- **Rozstrzygnie to** jedno żądanie na sandboxie, za zgodą (Q1). Wyjście awaryjne bez API: w sklepie dwa teksty obok siebie, a na Allegro sklejone w jeden element TEXT.

## 10. Wnioski

1. Logikę publikacji da się zachować: budowa żądania (`buildProductOffer`, parametry, opis, warunki) jest już czysta i nie zna interfejsu. Zmienić trzeba orkiestrację w `postOffer`, nie kontrakty API.
2. Luka 1 jest w połowie załatwiona przez refaktor (sekwencja na serwerze). Resztę, czyli długie żądanie bez postępu i wznowienia, zamyka F9.
3. Najgroźniejsze dziś są luki 2, N1 i N2: przerwanie albo ponowienie publikacji może zdublować oferty na Allegro albo zgubić ich identyfikatory. K1 musi tworzyć jedną ofertę na wywołanie, zapisywać identyfikator od razu i nadawać SKU raz, przed pierwszą próbą.
4. Bez N2 `verify` z F9 (szukanie po `external.id`) nie zadziała, bo SKU jest częścią `external.id` i dziś zmienia się przy każdej próbie.
5. Stan 0 wymaga więcej niż zmiany `validateAvailability`: serwer dziś w ogóle nie sprawdza dostępności, publikacja iteruje po tabeli rozmiarów, a dostępność jest wspólna dla kolorów (N3, N4).
6. Mechanizm „utwórz brakującą ofertę” z §4 ma cztery wejścia, nie trzy: publikacja, ponowienie, ręczna zmiana stanu i zwrot (N7). `createSizeOffer` jest dobrym punktem startu, brakuje mu VAT, faktury, ceny rozmiaru i pominięcia stanu 0.
7. Nazwa koloru (luka 5) jest kluczem w ośmiu miejscach, łącznie z parametrem „Kod producenta” na Allegro. Zmiana klucza to migracja danych. Tańsza i bezpieczna jest odmowa dwóch kolorów o tej samej nazwie w jednym modelu.
8. Luki 6, 8 i 10 nie wymagają zmian w kodzie F1: 6 dotyczy synchronizacji, 8 to założenie nowej funkcji, 10 to wymaganie dla promptów F4.
9. Ukrywanie kolorów z samymi zerami w sklepie już działa. Z §4 dla sklepu zostaje jedna poprawka domyślnego koloru strony produktu.
10. Szacunek poprawek logiki ponad sam F9: ok. 10–13 h agenta w K1 (luki 2–4, 7, 9, 12, N1–N4, N6–N9), w tym ok. 3 h na wspólną funkcję „utwórz brakującą ofertę”. Otwarte zostają dwie rzeczy do sprawdzenia na sandboxie: dwa teksty w sekcji opisu i równoległe tworzenie rozmiarów.

## 11. Pytania do użytkownika

| # | Pytanie | Opcje | Rekomendacja |
|---|---|---|---|
| Q1 | Sekcja opisu z dwoma tekstami: sprawdzić na sandboxie Allegro? | (a) jedno żądanie na sandboxie w K1, (b) od razu sklejać dwa teksty w jeden element TEXT na Allegro, (c) usunąć układ z makiety | (a), a przy odmowie (b). Koszt: jedno żądanie do sandboxa, 0 zł |
| Q2 | Kiedy oferta liczy się jako wystawiona: po 201/202 czy po potwierdzeniu, że jest aktywna? | (a) po 201/202, aktywację sprawdza osobny odczyt później, (b) element czeka na wynik operacji 202 (do 2 h dla nowego produktu w katalogu) | (a): element kończy się szybko. Odczyt statusu jako ostrzeżenie. Uwaga: w sandboxie oferty wiszą w `INACTIVE` (NOTES) |
| Q3 | Dwa kolory modelu o tej samej nazwie (luka 5) | (a) odmowa przy imporcie i publikacji, (b) zmiana klucza z migracją | (a), 1 h, bez migracji |
| Q4 | Zwrot podnoszący stan rozmiaru bez oferty (N7): tworzyć ofertę? | (a) tak, ten sam mechanizm, błąd jako ostrzeżenie, (b) nie, tylko „Ponów” na liście ofert | (a), bo spec §4 mówi „stan > 0 i brak oferty, to ją utworzyć” |
| Q5 | Tabela rozmiarów bez odpowiednika na Allegro: blokować publikację? | (a) blokować z odnośnikiem do tabeli, (b) wystawiać bez tabeli, jak dziś | (a), bo K13 i tak wymaga tabeli na Allegro |
| Q6 | Odmiana `{kolor}` w opisie i tytule (luka 11) | (a) prompty F3/F4 unikają odmiany, „Kopiuj do pozostałych kolorów” podmienia tylko formę podstawową, (b) słownik form koloru | (a). K15 („poprawna forma”) trzeba wtedy przeformułować |
| Q7 | Kolizja SKU przy awarii Redis (N10): poprawić w F1? | (a) tak, w K1, (b) wpis do NOTES, poza F1 | (a), bo K1 i tak zmienia nadawanie SKU (N2) |
| Q8 | Kiedy produkt jest „done” przy częściowej publikacji (luka 3)? | (a) po pierwszej udanej ofercie, (b) po pełnym sukcesie | (a): od tej chwili zmiany treści muszą iść na Allegro. Wersja robocza i tak znika dopiero po pełnym sukcesie |

## 12. Decyzje użytkownika (2026-12-14)

Do wprowadzenia w spec F1 przez wątek 1F.

| # | Decyzja |
|---|---|
| Q1 | Układ „dwa teksty” w sekcji opisu znika z edytora opisu (makieta D i spec §2). Allegro nie przyjmuje dwóch tekstów obok siebie. Sprawdzenie na sandboxie niepotrzebne |
| Q2 | Oferta jest wystawiona po odpowiedzi Allegro 201 albo 202 |
| Q3 | Dwa kolory jednego modelu o tej samej nazwie: odmowa przy imporcie i publikacji, bez zmiany klucza |
| Q4 | Zwrot zostaje jak dziś: wznawia istniejącą ofertę, nowej nie tworzy. Ręczna zmiana stanu z 0 na więcej wznawia ofertę, a gdy jej nie ma, tworzy ją. Po F1 ma działać tak samo (spec §4) |
| Q5 | Tabela rozmiarów bez odpowiednika na Allegro blokuje publikację |
| Q6 | Zmienne (`{kolor}` i inne) wstawia się tylko w specyfikacji, w formie „Kolor: {kolor}”, więc odmiana jest niepotrzebna. Prompty F4 nie używają zmiennych w zdaniach. **Otwarte:** „Kopiuj do pozostałych kolorów” w Tytule nadal podmienia nazwę koloru w formie podstawowej (z „Sandały damskie białe” zrobi „… czarny”), a K15 wymaga poprawnej formy. Do rozstrzygnięcia w 1F |
| Q7 | Kolizja SKU przy awarii Redis (N10) poza F1. Wpis do `docs/NOTES.md` (sekcja „Oferty Allegro i Google”) dodaje wątek, który może zmieniać ten plik |
| Q8 | Produkt jest „wystawiony” (`creationStage: "done"`) po pierwszej udanej ofercie. Wersja robocza znika dopiero po pełnym sukcesie |
