# Przegląd jakości refaktoryzacji (2026-12-11): pełne raporty

Surowe raporty czterech recenzentów. Plan prac i to, co zatwierdził właściciel: `stage-5-quality.md`. Plik do usunięcia po etapie 5.

## Jakość kodu: zamówienia, kasa, wysyłka, zwroty, P24, InPost, Resend

Ścieżki względem `src/`. Tylko czytanie; z narzędzi uruchomiłem wyłącznie `biome check` na swoim obszarze (12 ostrzeżeń, 5 informacji, 0 błędów).

**Wniosek:** serwer jest dobry, a cztery moduły mają ten sam szkielet: cienkie akcje, `authorize` w pierwszej linii, `AppError`, `warnings` po zapisie, `logError` z nazwą operacji. Rozjazd jest w trzech miejscach: obsługa wyniku akcji w kliencie, miejsce liczenia kwot (zwroty na serwerze, etykiety w przeglądarce) i reguły powtórzone zamiast użytych wspólnie. UI kasy i formularze etykiet to w większości stary kod, tylko przeniesiony.

Nie znalazłem nowej zmiany zachowania spowodowanej refaktorem. Jedną podejrzaną sprawdziłem: e-mail o anulowaniu bez zdania o zwrocie był taki sam przed refaktorem (patrz 13).

### 1. Oceny

| Część | Ocena | Dlaczego |
|---|---|---|
| `orders` (serwer, akcje) | 4 | Czytelny wzorzec, ale zmiana statusu ma własny zapis obok `updateOrder`. |
| `orders` (UI, e-maile) | 3 | Wiersz tabeli i hook są w porządku; 4 szablony kopiują tę samą konfigurację, w tabeli jest martwy kod. |
| `checkout` (serwer) | 4 | Płatności jasne i dobrze nazwane; reguła kosztu dostawy wpisana liczbami. |
| `checkout` (UI) | 2 | Prawie nieruszony: dwa koszyki (NOTES), walidacja liczona dwa razy, powielona analityka. |
| `shipping` (serwer) | 4 | Dobra kolejność kroków i komunikaty „nie twórz drugiej przesyłki”. |
| `shipping` (formularze, schematy) | 3 | Żądanie do przewoźnika i kwoty powstają w przeglądarce; dużo martwych schematów. |
| `returns` | 4,5 | Najlepszy z czterech: kwoty na serwerze, jedna reguła `getRefundMethod`, małe pliki. |
| `integrations/p24` | 5 | Mały klient, walidowane odpowiedzi, błędy bez sekretów. |
| `integrations/inpost` | 4 | Klient dobry, w `schemas.ts` ok. 1/4 pliku jest nieużywana. |
| `integrations/resend` | 4 | Proste; adres Gmail w kodzie jest już w NOTES. |
| Strony i API | 4 | Strony panelu cienkie i jednakowe; wyjątki w punktach 5, 8 i 9. |

### 2. Wnioski, od najcenniejszego

**1. Kwoty i żądanie o etykietę buduje przeglądarka, a o zwrot serwer.**
- Problem: formularze liczą ubezpieczenie i pobranie oraz składają całe żądanie InPost i Allegro, razem z nadawcą i IBAN. Serwis je tylko przekazuje. Kwoty pochodzą z chwili otwarcia strony i nie ma na nie testu. W zwrotach klient wysyła ilości i kwoty pozycji, a resztę składa serwis. F8 doda kolejny przepływ InPost i trzeba będzie wybrać jeden z dwóch stylów.
- Gdzie: `modules/shipping/components/CreateLabelForm.tsx:106-172`, `modules/shipping/components/allegro/CreateAllegroLabelForm.tsx:105-147`, `modules/shipping/server/service.ts:56-72` i `100-115`. Wzór: `modules/returns/server/service.ts:209`.
- Zmiana: akcja przyjmuje `orderId`, odbiorcę, paczkę, numer referencyjny i sposób nadania. Serwis składa resztę z zamówienia w `server/inpostPayload.ts` i `server/allegroPayload.ts`. Dwa testy kwot: pobranie i zwrot częściowy.
- **M, ryzyko średnie (potrzebny sandbox). Etap 5, przed F8.**

**2. Wynik akcji obsługuje się na kilka sposobów.**
- Problem: obok `useRunAction` są ręczne `.catch(() => null)` i sprawdzanie `ok` w 5 miejscach. Błędy wyglądają różnie: zamówienia pokazują kod techniczny („… (NOT_FOUND)”), zwroty i wysyłka nie. Pobranie etykiety włącza ekran ładowania, a zmiana statusu nie, choć czeka na e-mail i Allegro, więc można kliknąć drugi raz. `useSaveAction` w ofertach to kolejny wariant, z gotowymi polskimi tekstami ostrzeżeń z serwera zamiast kodów.
- Gdzie: `hooks/useRunAction.ts:13-25`, `modules/returns/hooks/useRefundResult.ts:24-37`, `modules/returns/components/tables/ReturnsDataTable.tsx:126-138`, `CreateLabelForm.tsx:174-186`, `CreateAllegroLabelForm.tsx:149-162`, `modules/shipping/components/RequestPickupForm.tsx:62-81`, `modules/orders/hooks/useOrderActions.ts:65` (bez ładowania) i `125-130`.
- Zmiana: `useRunAction` dostaje opcje `{ failed, noResponse, loading }` i przestaje pokazywać kod. Te 5 miejsc go używa. Własne teksty ostrzeżeń zostają w modułach.
- **S, ryzyko małe. Etap 5.**

**3. Reguła „czy i jak zwrócić wpłatę” jest w trzech wersjach.**
- Problem: `getRefundMethod` istnieje, ale hook zamówień i strona zwrotu mają własne warunki. Strona pokazuje formularz także dla zamówienia już zwróconego i odmawia dopiero po wysłaniu. Fałszywy komunikat z punktu 13 przeglądu trzeba by dziś poprawiać w hooku osobno.
- Gdzie: `modules/returns/refund-method.ts:11`, `useOrderActions.ts:42-57` i `91-95`, `app/admin-panel/(sale)/orders/allegro/send-refund/[id]/page.tsx:29`.
- Zmiana: wszędzie `getRefundMethod` i `REFUND_REFUSALS`; parametr zawężony do `Pick` potrzebnych pól. Zmienią się teksty odmów, więc właściciel powinien je zobaczyć.
- **S, ryzyko małe. Etap 5, razem z punktem 13 przeglądu.**

**4. Koszt dostawy (9,99 zł i próg 55 zł) jest wpisany liczbami w kasie.**
- Problem: zmiana cennika wymaga edycji kilku miejsc, w `buildOrder` dwóch obok siebie. Pominięcie jednego daje inną kwotę na ekranie niż w zamówieniu.
- Gdzie: `modules/checkout/server/buildOrder.ts:67-70` i `97`, `components/order/OrderSummary.tsx:28`, `33`, `83`, `92` i `101`, `components/DeliveryMethodSelector.tsx:24`, `57` i `86`. Teksty w sklepie (regulamin, kontakt, baner) zostawić.
- Zmiana: `checkout/delivery.ts` ze stałymi i `deliveryCost(total)`.
- **S, ryzyko małe. Etap 5**, przy okazji punktu 5 przeglądu.

**5. Trzy kopie „weź zamówienie albo NOT_FOUND” i dwie kopie odczytu po ID z Allegro.**
- Gdzie: `modules/orders/server/service.ts:141`, `modules/shipping/server/service.ts:250`, `modules/returns/server/service.ts:199`, do tego `modules/orders/actions.ts:29-30`. Odczyt paczkami: `modules/orders/server/allegroOrders.ts:102-116` (po 10) i `modules/returns/server/queries.ts:48-59` (po 30). Publiczne strony zamówienia czytają kolekcję wprost: `app/(store)/order/details/[orderId]/page.tsx:22` i `thank-you/[orderId]/page.tsx:22`, z typem, który obiecuje pola nieobecne w zamówieniach z 2025.
- Zmiana: w `orders/server/queries.ts` dodać `requireOrder` i `getOrdersByAllegroIds`, usunąć nieużywane `getOrderByAllegroId` (linia 22). Dla stron sklepu dodać `checkout/server/queries.ts` z publicznym odczytem; tam wejdzie ograniczenie danych z A8.
- **S, ryzyko małe. Etap 5.**

**6. Status zamówienia zapisują dwie ścieżki w module `orders`.**
- Problem: `changeOrderStatus` sam ustawia `statusChangedAt`, zapisuje i liczy statystyki, a `updateOrder` robi to samo. Oddawanie stanu po anulowaniu (NOTES, punkt 1 przeglądu) trzeba by dopisać w obu. Trzecie miejsce, transakcja płatności w `modules/checkout/server/recordPayment.ts:54-57`, jest uzasadnione i zostaje.
- Gdzie: `modules/orders/server/service.ts:36-46`, `modules/orders/server/updateOrder.ts:16-34`.
- Zmiana: `updateOrder` zwraca zamówienie po zmianie, a `changeOrderStatus` go używa. `syncOrderSaleStats` przenieść z `createOrder.ts:8` do osobnego pliku, użyć w nim `logError`, a w `recordPayment.ts:106-110` wołać tę funkcję zamiast własnego `try`.
- **S, ryzyko małe (testy `change-status` i `save-fields`). Etap 5, przed pracą nad anulowaniem.**

**7. E-mail o zamówieniu: powtórzony schemat wysyłki i cztery kopie oprawy.**
- Problem: każdy wywołujący podaje szablon, adres, temat i `transformOrderToEmailOrderData`, choć wszystko wynika z szablonu i zamówienia. `sendOrderEmail` loguje błąd i rzuca nowy bez przyczyny, więc jedna awaria daje dwa wpisy, a tylko pierwszy jest użyteczny. Konfiguracja kolorów (43 linie), `baseUrl` i ramka są skopiowane w 4 szablonach.
- Gdzie: `modules/orders/server/orderEmails.ts:34-43`, `modules/orders/server/service.ts:155-164`, `modules/checkout/server/service.ts:43-48`, `recordPayment.ts:113-118`; `modules/orders/emails/order/{OrderCreated,OrderPaymentConfirmation,OrderSent,OrderCancelled}.tsx:20-66`.
- Zmiana: `sendOrderEmail(template, order)` z tematami w tabeli szablonów, bez własnego `catch`. Wspólny `OrderEmailLayout`; razem z nim zniknie adres ngrok z punktu 30 przeglądu.
- **S, ryzyko małe (porównać wygenerowany HTML). Etap 5**, bo F8 doda kolejne e-maile.

**8. Import zamówień z Allegro omija zasady modułu.**
- Problem: strona i route importują plik prywatny, bo Biome nie pilnuje `app`. Oba logują cały obiekt błędu, czego zabrania architektura 3.1, a route odsyła treść błędu i ma więcej logów niż logiki.
- Gdzie: `app/api/sync/allegro-orders/route.ts:2`, `8-16` i `24-39`, `app/admin-panel/(sale)/orders/new/page.tsx:4` i `16`.
- Zmiana: wystawić `syncAllegroOrders` przez `orders/server/service.ts`, użyć `logError`, skrócić route. Dodać blok Biome dla `src/app/**`.
- **S, ryzyko małe. Etap 5.**

**9. Rzutowania i `!` ukrywają prawdziwy brak danych w formularzach etykiet.**
- Problem: strony rzutują `data as OrderWithId`, a formularz Allegro przy braku adresu woła `router.replace` i komunikat w trakcie renderowania, po czym i tak czyta `address!.street`, więc się wywróci. Stary błąd, przeniesiony bez zmian.
- Gdzie: `app/admin-panel/(sale)/orders/create-label/[orderId]/page.tsx:33`, `.../allegro/create-label/[orderId]/page.tsx:58`, `CreateAllegroLabelForm.tsx:38-49` i `60-63`, `CreateLabelForm.tsx:35-37` i `52`.
- Zmiana: warunek na stronie (serwer), do formularza tylko potrzebne pola z prawdziwym typem.
- **S, ryzyko małe. Razem z punktem 1.**

**10. Martwe schematy i typy.**
- `integrations/inpost/schemas.ts:165-200` i typy `220-231`. Przy okazji `tracking_number` (linia 127) jest zadeklarowany jako zawsze obecny, choć serwis sprawdza jego brak (`shipping/server/service.ts:300`). Wystarczy mały schemat z `id`, `status` i opcjonalnym `tracking_number`, walidowany jak `CreatedShipmentSchema`.
- `modules/shipping/schemas.ts:4-7`, `23-34`, `194-203` i `223`; `modules/returns/schemas.ts:156-161` i `165-167`.
- `CreateLabelForm.tsx:18-23`: nieużywana kopia typu z `AllegroPackageDataFormSection.tsx`. `InPostSelector.tsx:16`, `40` i `112-114`: parametr, którego nikt nie podaje, z jedynym `any` w obszarze.
- `OrderSchema`: `DTCShipmentId` i `returnDocumentFilePath` (`modules/orders/schemas.ts:227` i `292`) nie są używane w kodzie. Sprawdzić dane przed usunięciem.
- **S, ryzyko małe. Etap 5.**

**11. Wejścia akcji nazwane różnie.**
- Trzy style: `ChangeOrderStatusSchema`, `CreateInpostShipmentInputSchema` i schemat wpisany w akcji. `{ orderId }` zdefiniowano trzy razy: `orders/schemas.ts:365`, `shipping/schemas.ts:253`, `returns/actions.ts:47`.
- Zmiana: nazwa bez `Input`, wspólny `OrderIdSchema`.
- **S, ryzyko żadne. Przy okazji punktu 1.**

**12. `OrderItemFromList` trzyma wyliczenie w stanie i efekcie.**
- Problem: kwota po zwrocie powstaje w `useEffect` z pustą listą zależności. Po `refresh()` bez odmontowania zostałaby stara, a przy pierwszym renderze miga kwota sprzed zwrotu.
- Gdzie: `modules/orders/components/OrderItemFromList.tsx:19-35`.
- Zmiana: trzy zwykłe stałe, bez `useState`, `useEffect` i `"use client"`.
- **S, ryzyko małe. Etap 5.**

**13. Drobne pozostałości (S, etap 5, jednym commitem).**
- `OrderCancelled.tsx:90-100`: zdanie o zwrocie wpłaty wymaga statusu `NEW`, a e-mail zawsze ma `CANCELLED`, więc nigdy się nie pokazuje. Właściciel decyduje: usunąć czy poprawić warunek. Dziś obiecywałoby automat, którego nie ma.
- `ReturnsDataTable.tsx:268`: literówka `COMISSION_REFUNDED`, przez którą brakuje filtra „Prowizja zwrócona” (stary błąd).
- `OrdersDataTable.tsx:143-156` i `167-178` oraz stan `expanded` w obu tabelach: rozwijania nie da się włączyć.
- `modules/orders/schemas.ts:8`: zamówienia importują `DeliveryMethodSchema` z kasy, odwrotnie niż w architekturze. Przenieść do `lib/common-schemas.ts`, gdzie leży `PaymentMethodSchema`.
- `getOrderAmountInGrosze` leży w `orders/emailData.ts:7`, a `pln` i `toGrosze` w `returns/server/service.ts:31-35`. Zebrać w `lib/money.ts`.
- Adres hali jako „box” i „boks”: `returns/server/documents.ts:15`, `shipping/senderAddress.ts:5`. Jedna stała; pisownię potwierdzić z właścicielem.
- Polskie komentarze, głównie w `allegroOrders.ts:105-283` i `CheckoutForms.tsx`. Tłumaczyć tylko przy edycji pliku.

**14. UI kasy.**
- `OrderSummary.tsx:40-76` sprawdza schemat, a potem ręcznie te same pola. `ShoppingCartPage`, `ShoppingCartItem` i `CheckoutForms` mają cztery kopie tego samego obiektu analityki.
- Zmiana: jedna funkcja `toAnalyticsItem`, walidacja tylko schematem.
- **M, ryzyko średnie (zakup). Tylko razem z punktem 4 przeglądu i usunięciem drugiego koszyka**, nie osobno.

**15. Zostawić.**
- Osobne tabele zamówień i zwrotów obok wspólnego `DataTable`: wspólny ma już ponad 20 parametrów, kolejne by go popsuły.
- Trzy podobne klienty HTTP (Allegro, InPost, P24): różnią się błędami, wspólna baza nic nie da.
- `authorize` wołane ponownie w zagnieżdżonych serwisach: tanie i zgodne z ustaleniami.
- HTML dokumentów w `documents.ts`: długi, ale prosty.

**Jeśli robić tylko część:** 2, 3, 4, 5 i 6 (wszystkie S), potem 1 razem z 9 przed F8.

### 3. Wzorce do zachowania
- `returns/server/service.ts` z `refund-attempt.ts`: rezerwacja, pieniądze, zapis, skutki uboczne jako `warnings`.
- `integrations/p24`: walidacja odpowiedzi, powód błędu bez danych klienta.
- `shipping/server/service.ts`: po opłaceniu przesyłki błąd mówi, co już istnieje.
- `getRefundMethod`: reguła bez I/O, wspólna dla serwera i klienta.
- Strony list zamówień: kilkanaście linii, odczyt w `queries`.

### 4. Zakres
- **W całości:** kod serwerowy, akcje, schematy i hooki czterech modułów, trzy integracje, strony i route'y zamówień, zwrotów, P24 i InPost, komponenty wszystkich czterech modułów oraz szablony e-maili.
- **Pobieżnie:** `stats/server/service.ts`, `offers/server/service.ts`, wspólny `DataTable`, testy (tylko lista i wyszukiwanie). Stary kod porównałem punktowo: zmiana statusu, etykieta Allegro, e-mail o anulowaniu, filtr zwrotów.
- **Nieuruchamiane:** testy, build, aplikacja i sandboxy.

## Jakość kodu: offers, catalog, integracje Allegro i GMC

**Zmiana zachowania przez refaktor: nie znalazłem żadnej nowej.** Trzy dziwne miejsca wyglądały podejrzanie, ale były już w 9801525: „Odrzuć” w edycji oferty bez działania, loader `isPosting`, okno stanów niezamykane po zapisie.

**Wniosek:** serwer jest dobry i warto go trzymać. Panel (formularze, tabele) i synchronizacja to stary kod w nowych folderach. Dodanie operacji serwerowej jest tanie: schemat, serwis, akcja. Drogie jest dodanie:
- pola oferty: ok. 12 miejsc,
- etapu lub kolumny w tworzeniu produktu: 5–6 plików.

Skróty ścieżek: `offers/…` i `catalog/…` = `src/modules/…`; `(assortment)/…` = `src/app/admin-panel/(assortment)/…`.

### 1. Oceny

| Część | Ocena | Dlaczego |
|---|---|---|
| `integrations/allegro` | 4 | Jeden klient i czytelne błędy; został parametr konta z jedyną wartością „AL1”. |
| `integrations/gmc` | 4 | Mała i prosta; kilka martwych schematów. |
| `offers`: akcje, `edit-offer`, `post-offer`, `product-content`, `store`, `availability` | 4 | Cienkie akcje, jeden zapis oferty, porażki częściowe jako ostrzeżenia. |
| `offers/server/allegro` | 3 | Te same warunki sprzedaży budowane w trzech miejscach. |
| `offers/server/sync` | 2 | 1354 linie przeniesione bez porządków. |
| `offers/components` | 3 | `OfferOptionsFields` dobre, walidacja stara i powtórzona. |
| `catalog/server` | 4 | Proste serwisy i zapytania; jedna zbędna walidacja. |
| `catalog/components` | 2 | Kopie tabel i formularzy, propsy kopiowane do stanu przez `useEffect`. |
| Strony i route'y | 3 | Cienkie, ale w parach prawie identycznych; część czyta Firestore z pominięciem zapytań modułu. |
| Granica offers–catalog | 2–3 | Serwer i schematy katalogu importują offers, wbrew ustalonemu kierunkowi. |

### 2. Znaleziska (od najcenniejszych)

**1. Warunki sprzedaży oferty są budowane trzy razy.**
- Budowniczowie: `offers/server/allegro/productOffer.ts:67-80`, `offers/server/allegro/legacyOffer.ts:56-65,109-119`, `offers/allegroOffers.ts:155-224`. Odczyt z powrotem: `offers/server/sync/syncSizes.ts:147-192`.
- Różnią się zachowaniem: `legacyOffer` odmawia przy braku wartości, a `productOffer` ukrywa brak przez `as string` (linie 69, 73, 77, 78).
- Do tego dochodzą `OfferSchema`, `EditOfferSchema`, `PostOfferFormSchema`, wartości domyślne obu formularzy, `SALE_TERMS` w `post-offer.ts:38` i `keepAL2` w `edit-offer.ts:36-40`.
- Koszt: nowe pole łatwo trafi do nowych ofert, a nie trafi do edycji albo ofert legacy.
- Zmiana: jedna funkcja `buildSaleTerms(offer)` (cena, dostawa, obsługa posprzedażowa), która odmawia z komunikatem; używają jej wszystkie trzy miejsca.
- **M, ryzyko średnie** (częściowo pilnuje `allegroOffers.test.ts`). **Etap 5**, przed nowymi funkcjami ofert.

**2. Pięć tabel tworzenia produktu to kopie (745 linii).**
- `catalog/components/create-products/CreateProducts{New,Photos,Parameters,Description,PostOffer}DataTable.tsx`, podobnie `catalog/components/products/ProductsDataTable.tsx:48-91`.
- Każda kopiuje propsy do stanu przez `useEffect`, ma te same kolumny, na sztywno wpisany poprzedni i następny etap oraz `try/catch` wokół `run`, które nie rzuca. Cztery używają `useRunAction` (bez loadera), jedna `useSaveAction`.
- Gotowość do przejścia dalej sprawdza tylko klient; `moveProductStageAction` (`catalog/actions.ts:61`) zapisuje dowolny etap.
- Zmiana: jedna `ProductStageTable` z parametrami `stage`, `isReady`, link edycji; wiersze liczone przy renderze; kolejność etapów z jednej listy.
- **M, ryzyko małe. Etap 5** (najlepszy stosunek zysku do kosztu w panelu).

**3. Katalog zna oferty, choć ma być odwrotnie.** Cykli plików nie ma, ale cykl modułów jest.
- `catalog/server/service.ts:4-7` bierze tabele rozmiarów Allegro z `offers/server/service`, a serwer ofert importuje serwis katalogu (`post-offer.ts:13`, `product-content.ts:14`, trzy pliki w `sync/`).
- `catalog/legacy-schemas.ts:2` i `catalog/productInfo.ts:2` importują `offers/schemas`, które importuje `catalog/schemas`.
- `offers/server/allegro/productOffer.ts:5` (serwer) bierze logikę z `catalog/components/helpers/allegroParameters`.
- `useSaveAction` leży w offers, a używają go 4 komponenty katalogu.
- Zmiana:
  - `offers/server/allegro/sizingTables.ts` do `catalog/server`;
  - typy opisu i parametrów Allegro do schematów katalogu;
  - `addMissingAllegroParameters` do `offers/server/allegro`;
  - `useSaveAction` do `src/hooks`;
  - na końcu planowany w etapie 3 blok kierunków w `biome.json`, którego dziś nie ma (linie 86-113 bronią tylko prywatnych plików; `src/app` nie ma tej reguły wcale).
- Formularze produktu wołające akcje offers (`saveProduct*Action`) zostawić: to zgodne z regułą 6 etapu 4.
- **S–M, ryzyko małe. Etap 5.** Bez reguły w Biome kierunek znów się rozjedzie.

**4. Walidacja formularzy oferty jest napisana ręcznie obok schematu.**
- `offers/components/helpers/validation.ts` (159 linii) powtarza reguły RHF, Zod i serwera; blok „wymagaj AL1” skopiowany cztery razy, rzutowanie `as unknown as UseFormReturn`.
- `PostOfferFormSchema` sam nie wymaga wartości AL1, więc prawdziwa reguła żyje tylko w kliencie.
- Zmiana: wymaganie AL1 w jednym schemacie dla formularza i akcji; z helpera zostaje toast pierwszego błędu.
- **S–M, ryzyko małe. Etap 5, razem z nr 1.**

**5. Powiązanie produktu z ofertą jest zapisane w kilku miejscach.**
- `offer.productId` + `colorVariantName`, `product.offersIds`, `product.SKU`, sygnatura, `legacyProductId`.
- Sklep łączy przez `offersIds` (`storefront/server/listingJoins.ts:79,152,350`, `productPage.ts:91`). Zapis zmian produktu szuka ofert po `product.SKU` (`offers/server/product-content.ts:212-220`), jednym zapytaniem na wariant. Nikt inny nie czyta `product.SKU`.
- Spójność utrzymują `post-offer.ts:106-110` i cały `sync/matchingProducts.ts` (205 linii).
- Koszt: gdy pola się rozjadą, sklep pokaże ofertę, której edycja produktu nie zaktualizuje.
- Zmiana teraz: `updatePublished` czyta po `offersIds`, jak sklep (S, ale najpierw sprawdzić, że `offersIds` jest wszędzie tam, gdzie `SKU`). Docelowo jedno źródło (`offer.productId`); to zmiana danych, więc decyzja właściciela.
- **S teraz, L docelowo; ryzyko średnie. Przy wątku synchronizacji lub przed zestawami (F6).**
- Produkty legacy rozstrzygane osobno w `allegro/sizeOffers.ts:81-86` i `gmc/offerProducts.ts:86-107` (i w sklepie). To dobrze odcięte; zostawić.

**6. Formularze produktu powtarzają pola i kod.**
- Te same pola: `ProductCreateForm.tsx:91-183` i `EditProductParametersForm.tsx:175-274`.
- `rules` w `ProductCreateForm` nigdy nie działają, bo `handleSubmit` (58-71) nie wywołuje walidacji.
- Okno „odrzuć zmiany” skopiowane 4 razy: `ProductCreateForm:73-85`, `EditProductParametersForm:158-170`, `EditProductDescriptionForm:66-81`, `PostOfferForm:86-99`. W `EditOfferForm.tsx:95-97` przycisk „Odrzuć” nic nie robi (stan zastany).
- `PostOfferForm.tsx:40,74,78,101-103`: własny `isPosting` dubluje loader i odmontowuje formularz; po błędzie `MerchantCenterField` zapomina, że tytuły GMC edytowano ręcznie (stan zastany).
- Zmiana: `ProductBasicFields`, `useRejectChanges`, prawdziwa walidacja, usunąć `isPosting`, „Odrzuć” podłączyć lub usunąć.
- **M, ryzyko małe. Etap 5:** `isPosting`, „Odrzuć” i walidacja. Wspólne pola przy najbliższej zmianie formularza.

**7. Synchronizacja ofert to stary kod.** `offers/server/sync/*`.
- Logi z emoji, mieszanka języków, surowe błędy zamiast `logError` (`legacyProduct.ts:74,108,154,241`, `matchingProducts.ts:137,202`, `syncSizes.ts:65`, `syncOffers.ts:189,197`).
- Martwa gałąź: `sizingTableSyncHelpers.ts:80-83` (wołane tylko bez dopasowanych produktów, `syncOffers.ts:64,80`); parametr `channel` z jedną wartością; wyjątek łapany w tej samej funkcji (`legacyProduct.ts:56→240`).
- Oba workery (`src/app/api/sync/allegro-offers/worker/route.ts`, `…/gmc/availability/worker/route.ts`) mają własną kopię logiki zadania i importują prywatne pliki modułu.
- **L, ryzyko średnie/duże.** Nie ruszać osobno; zrobić w zaplanowanym wątku synchronizacji (A6).

**8. Adresy zdjęć udają operację asynchroniczną, która może się nie udać.**
- `src/server/storage-urls.ts` tylko składa napis, a mimo to serwisy i 3 strony obsługują `null`. `DescriptionElementImageSelector.tsx:37-44` wysyła akcję serwerową na każde zdjęcie po stały adres. Komentarz w liniach 6-8 wskazuje nieistniejący `files.ts`.
- Zmiana: synchroniczne `imageUrl(path): string`. Znikają dwie z czterech zwykłych funkcji opisanych w NOTES:85.
- Przy okazji: `thumbnail` bywa ścieżką (`post-offer.ts:183`) albo adresem (`product-content.ts:189`), więc rozpoznawanie powtarza się w 3 miejscach; niech robi to ta sama funkcja.
- **S–M, ryzyko małe. Etap 5.**

**9. Odczyty i szukanie wariantu powtarzane.**
- Wariant po nazwie, jego zdjęcia i adresy: `post-offer.ts:87,141-149`, `sizeOffers.ts:111-124`, `gmc/offerProducts.ts:117-143`, `product-content.ts:226-228,286-301`.
- „Odczytaj albo NOT_FOUND”: `edit-offer.ts:138`, `post-offer.ts:66-74`, `product-content.ts:304`, `merchant-center.ts:16`, `sizeOffers.ts:71-75`.
- Strony `offers/[id]/page.tsx:43-52` i `offers/create/[id]/page.tsx:35-49` (w `src/app/admin-panel`) czytają kolekcje katalogu wprost, choć są `getProduct` i `getSizingTable`.
- Sygnatura składana w `post-offer.ts:180-182` i `productOffer.ts:121`, a parsowana w `signature.ts`.
- Zmiana: `getVariant(product, name)`, `requireOffer`, `buildSignature` w `signature.ts`, strony przez zapytania katalogu.
- **S, ryzyko małe. Etap 5.**

**10. Ostrzeżenia mają dwa kontrakty.**
- Offers zwraca polskie zdania (`action-schemas.ts:12`), katalog kody (`catalog/server/service.ts:175`), tak samo orders, returns i shipping. `useSaveAction.ts:35-36` rzutuje nieznany typ na `string[]`, więc dla kodu pokazałby użytkownikowi „allegro”.
- Zmiana: decyzja o jednym kontrakcie dla wszystkich modułów. Polecam zdania z serwera: mniej kodu, a tylko on zna szczegóły.
- **S w tym obszarze, M w całości; ryzyko małe. Etap 5, wspólnie z orders.**

**11. Kod używany tylko przez sklep leży w offers i catalog.**
- `offers/prices.ts:4-29,199-206,213-253`, `offers/availability.ts:4-16`, większość `catalog/sizes.ts`, `catalog/schemas.ts:290-311`.
- Zmiana: przenieść do `storefront`. **S, ryzyko małe. Przy zmianie tego kodu.**

**12. Prawie identyczne strony.**
- `(assortment)/create-products/parameters/[id]` i `products/parameters/[id]` różnią się tylko tytułem; para `description/[id]` tytułem i `isDone`.
- Blok zdjęcia poglądowego skopiowany w `create-products/photos/[id]`, `photos-edit/[id]`, `products/images/[id]`.
- `products/images/[id]/page.tsx:34-39` czyta tabelę rozmiarów tylko po to, by zwrócić 404; formularz jej nie dostaje. Usunięcie zmieni zachowanie: zdjęcia będzie można edytować także bez tabeli.
- **S, ryzyko małe. Etap 5, razem z nr 2.**

**13. Martwy kod i mylące komentarze.**
- Bez użycia w `src`: `getAllegroClientAccessToken` (`integrations/allegro/auth.ts:265`), `updateOffer` (`offers/server/service.ts:18`), `getAllegroSizingTables`, `getAllListingSizes`, `ProductFromSelect.tsx`, `addPercentToPrice` (tylko test), `AccessoriesGroup*`, `BrandInfo*` i `ProductUpdateDataSchema` w `catalog/schemas.ts`, `shippingRateSchema` w offers, trzy schematy bazowe i wysyłki GMC.
- Parametr `account` z jedyną wartością „AL1”: `integrations/allegro/client.ts:43,68`, `offers/server/allegro/offers.ts:17`, `sizingTables.ts:26`.
- Komentarz nieprawdziwy: `catalog/server/service.ts:27` mówi, że dokumenty są zapisywane tak, jak przyszły, a `createAction` przekazuje wynik parsowania (z domyślnymi wartościami, bez nadmiarowych kluczy). Sam `assertValid` (28-32) powtarza walidację akcji; usunąć razem z nim.
- Historia Zod 3: `catalog/schemas.ts:152,157,179`, `legacy-schemas.ts:21`. Polskie komentarze: `titles.ts`, `productInfo.ts`, `externalId.ts`, `validation.ts`, `skuInternal.ts`.
- **S, ryzyko małe. Etap 5.** Nie ruszać odświeżania tokenów ani odczytu starych danych AL2.

**14. Drobiazgi, tylko przy okazji.**
- `getAllegroCategoriesAction` i `getAllegroParametersAction` (`catalog/actions.ts:128-140`) omijają zapytania modułu; luki nie ma, bo akcja sprawdza uprawnienia.
- `ImportProductDescription.tsx:24-32` pobiera pełne produkty przy każdym otwarciu.
- Adres sklepu na sztywno w `offers/server/gmc/footwearProduct.ts:150-154`, a w linii 16 import ze `storefront`.
- `any` w `LongProductInfo.tsx:21`, `RootCategorySelector.tsx:10`, `AllegroParametersSectionFormItem.tsx:12`.

**Kolejność w etapie 5:** 13 → 3 → 8 i 9 → 1 z 4 → 2 z 12 → szybkie części 6 → 10. Jeśli czasu jest mało: 1 z 4, 2 i 3.

### 3. Wzór, który ma zostać
- `offers/actions.ts` + `action-schemas.ts`: jedna czynność użytkownika = jedna cienka akcja.
- `offers/server/edit-offer.ts`: najpierw zapis, skutki uboczne jako ostrzeżenia.
- `offers/server/store.ts`: jedyna droga zapisu oferty (historia cen, indeks, odświeżenie stron).
- `allegroRequest` / `AllegroError`: jedno wejście do API.
- `OfferOptionsFields` i `CatalogLists`: listy czytane na serwerze, bez pobierania w `useEffect`.

### 4. Zakres
- **W całości:** `src/modules/offers`, `src/modules/catalog` (z formularzami), `src/integrations/allegro`, `src/integrations/gmc`, strony `admin-panel/offers` i `(assortment)`, workery synchronizacji, `api/offers/[id]`, `api/allegro/status`, callback Allegro, `api/store/search`, wspólne pliki `src/server`, z których korzystają.
- **Pobieżnie:** stary kod z 9801525 (porównanie formularzy; różnice pięciu formularzy katalogu widziałem częściowo), testy (głównie nazwy), startery `api/sync/*`, strona listingu sklepu, użycia w storefront (tylko wyszukiwanie).
- Testów ani builda nie uruchamiałem; w repo nic nie zmieniłem.

## Przegląd jakości: storefront, stats, components, hooks, lib, server, app, konfiguracja + widok całego repo

**Werdykt.** Warstwa serwerowa i routing są proste i spójne. Niedokończone są trzy rzeczy: porządek w folderach wspólnych (15 martwych plików, kod sklepu i katalogu w `components/`, worki `lib/` i `server/helpers.ts`), granice modułów (udokumentowane kierunki łamie 8 plików i nic ich nie pilnuje) oraz `storefront` (karta produktu i ładowanie katalogu w dwóch kopiach). Nie znalazłem w swoim obszarze nowej zmiany zachowania spowodowanej refaktorem. Znalazłem jeden stary błąd klienta, którego nie ma w NOTES (nr 1).

Ścieżki poza `docs/` są względne do `src/`. Wszystko pochodzi z czytania kodu, knipa, Biome i własnego skryptu grafu importów. Niczego nie uruchamiałem w przeglądarce.

### 1. Oceny

| Część | Ocena | Dlaczego |
|---|---|---|
| `modules/storefront` | 3 | Filtry i wyszukiwarka są czyste. `ProductPage`, `productPage.ts` i dwa ładowania katalogu to stary kod przeniesiony bez uproszczenia. |
| `modules/stats` | 4 | Mały i czytelny, ale jego zapytania trzymają się innego kontraktu niż reszta modułów. |
| `components` | 3 | 9 martwych plików, mylące nazwy folderów, kod sklepu i katalogu w części wspólnej. |
| `hooks` | 4 | `useRunAction` to dobry wzorzec, ale nie wszyscy go używają. |
| `lib` | 3 | Nic nie mówiące nazwy (`other.ts`, `other-schemas.ts`), stałe należące do modułów, martwe schematy. |
| `server` | 4 | `env`, `guards`, `permissions`, `action` i `read-document` są dobre. Słabe: `helpers.ts`, zbędny `runAsSystem`, `null` zamiast pustej listy. |
| `app` | 4 | Cienkie strony. Brakuje `error.tsx` w panelu, a 4 strony czytają Firestore z pominięciem modułów. |
| `proxy`, `instrumentation`, `next.config` | 5 | Krótkie i bez zbędnej logiki. |
| `biome.json` | 3 | Blokuje prywatne pliki modułów, ale nie kierunki. 127 ostrzeżeń ginie w szumie. |
| Granice modułów (repo) | 3 | Brak cykli plików i żaden moduł nie importuje prywatnego pliku innego, ale na poziomie modułów są 3 pętle. |

### 2. Uwagi, od najcenniejszej

**1. Pierwsze kliknięcie rozmiaru w oknie „Wybierz rozmiar” jest ignorowane (błąd sprzed refaktoru, brak w NOTES).**
- `modules/storefront/components/product/SelectSizeDialogContent.tsx:17-23`: `isInitialMount` odrzuca pierwsze wywołanie `onSizeChange`. `FilterChipGroup` nie woła `onChange` przy montowaniu, więc przepada pierwszy klik klienta, na ścieżce do koszyka.
- Zmiana: usunąć ref i dodać test komponentu. Najpierw potwierdzić klikiem.
- S, małe ryzyko. **Etap 5, jako pierwsze.**

**2. Panel nie ma strony błędu.**
- Jedyny plik to `app/(store)/error.tsx`. Błąd odczytu w panelu lub na `admin-auth` pokazuje goły ekran Next. Przykład: `getSalesDaily` (`modules/stats/server/queries.ts:63`) rzuca i przewraca cały pulpit, a sąsiednie zapytania zwracają `{error}`.
- Zmiana: `app/admin-panel/error.tsx` z przyciskiem „Spróbuj ponownie” oraz `app/global-error.tsx`.
- S, małe ryzyko. **Etap 5.**

**3. Martwy kod potwierdzony grepem (knip).** Koszt: mylące wyniki wyszukiwania i fałszywe „użycia” przy zmianach.
- **15 plików:**
  - `components/admin/`: `data-table/IndeterminateCheckbox`, `DialogWindow`, `ElementsList`, `form/MultipleSelect`, `SearchBar`
  - `components/store/`: `MobileFooterLinks`, `ReviewsDialogContent`, `ReviewsSlider`, `ShopReviewsWidget`
  - `modules/catalog/components/ProductFromSelect`
  - `modules/storefront/components/home/`: `HomeGrid`, `ProductsList`
  - `modules/storefront/components/product/`: `DeliveryAndPaymentMethodsDialogContent`, `DeliveryAndReturnsDialogContent`, `MobileProductPageShopAdvantages`
- **Kaskada:** `modules/storefront/reviews.ts`. W `Footer` jest też zakomentowany `MobileFooterLinks`.
- **Pliki bez użycia w kodzie aplikacji:** `modules/stats/schemas.ts` (żadnego importu) i `server/auth/user-schema.ts`.
- **Eksporty bez żadnego wywołania:** `offers/server/service.ts:18 updateOffer`, `orders/server/queries.ts:22 getOrderByAllegroId`, `offers/server/allegro/sizingTables.ts:16 getAllegroSizingTables`, `storefront/listingFilters/applyFilters.ts:103 hasActiveFilters`, `catalog/sizes.ts:106 getAllListingSizes`, `shipping/schemas.ts:4 AllegroAuthError`, schematy `AccessoriesGroup*` i `BrandInfo*` w `catalog/schemas.ts:185-276`, `lib/constants.ts:38 availableUserRoles`, `lib/other-schemas.ts:16 AllegroAuthDataSchema`, większość `lib/analytics-schemas.ts` (poza plikiem używane są tylko `ItemType`, `UserDataType`, `UserDataAddressType`).
- **Używane tylko przez własne testy:** `server/helpers.ts:8 isValidSKU`, `offers/prices.ts:190 addPercentToPrice`, `listingFilters/extractAttributes.ts:61`. Usunąć razem z testami.
- **Zależność:** `uuid` jest importowany w `app/api/auth/login/route.ts:3`, a nie ma go w `package.json`. Działa tylko przez pakiet pośredni, więc aktualizacja innej paczki może zepsuć logowanie. Zmiana: `randomUUID` z `node:crypto`.
- **Fałszywe alarmy knipa, nie usuwać:** `multilingual-stemmer`, `tw-animate-css`, `tailwind-scrollbar`, `tailwindcss`, `@react-email/preview-server`, nieużywane eksporty `components/ui/*`.
- S, małe ryzyko. **Etap 5, jeden commit.**

**4. Kierunki zależności z architektury §2 są złamane i nikt ich nie pilnuje.** `biome.json:86-112` ma jedną ogólną regułę dla `src/modules/**`. Blokad kierunku, które miały powstać na koniec fali każdego modułu, nie ma.

| Naruszenie | Naprawa |
|---|---|
| `offers/server/gmc/footwearProduct.ts:16` → `storefront/productUrl` | przenieść `productUrl.ts` do `catalog` albo `lib` |
| `orders/emailData.ts:1` → `storefront/store` | `store.ts` (data wysyłki, w samym storefront nieużywany) → `lib/shipping-date.ts` |
| `orders/schemas.ts:8` → `checkout/schemas` (`DeliveryMethodSchema`) | przenieść schemat do `lib/common-schemas.ts` |
| `stats/sales.ts`, `stats/server/queries.ts`, `stats/server/service.ts` → `orders/schemas`, `returns/schemas`, `returns/server/queries`, a `orders` → `stats` | decyzja: dopisać wyjątek „stats czyta schematy i zapytania orders/returns” |
| `catalog/server/service.ts:4-7` → `offers/server/service`; `catalog/legacy-schemas.ts:2` i `catalog/productInfo.ts:2` → `offers/schemas` | `AllegroOfferDescriptionSchema` przenieść do `catalog`. Zapis tabeli rozmiarów z wysyłką na Allegro: przenieść do `offers` albo dopisać wyjątek |

- Dokument też wymaga poprawki. Około 50 importów używa plików z katalogu głównego modułu (`offers/prices`, `catalog/sizes`, `offers/signature` i podobne), których §2.2 nie wymienia jako publicznych. To rozsądne, więc zmienić regułę na: „publiczne jest wszystko poza `server/**`, z wyjątkiem `service` i `queries`”.
- `src/app/**` nie ma reguły i importuje prywatne pliki: `orders/server/allegroOrders`, `offers/server/sync/syncOffers`, `offers/server/sync/syncGmc`.
- Zmiana: 3 tanie przeniesienia, zapisane wyjątki, potem bloki kierunkowe w Biome. Bez reguły nowe funkcje szybko dołożą kolejne pętle.
- M, małe ryzyko (kompilator łapie pomyłki). **Etap 5.**

**5. `server/auth/actor.ts:10-35`: `runAsSystem` z `AsyncLocalStorage` nie jest już potrzebny.**
- Komentarz uzasadnia go tym, że wywoływane funkcje są eksportami plików „use server”. Dziś usługi dostają `actor` w parametrze, a jedyny użytkownik to `server/jobs/qstashRoute.ts:16`. Koszt: ukryty kanał uprawnień, o którym trzeba pamiętać przy każdej zmianie autoryzacji.
- Zmiana: `qstashPostHandler` przekazuje aktora systemowego do `handler(request, actor)`, a trzy trasy synchronizacji podają go dalej zamiast `await requireUser()`.
- S/M, średnie ryzyko (autoryzacja, potrzebne testy tras). **Etap 5, w uzgodnieniu z wątkiem synchronizacji (A6).**

**6. `modules/storefront/components/product/ProductPage.tsx` (441 linii): zbędny stan i obejścia.**
- `:64-115`: warianty kolorystyczne są stanem ustawianym w efekcie, więc wyboru koloru nie ma w HTML z serwera i pojawia się dopiero po hydratacji. Liczyć je w renderze.
- `:69-75`: warunek, który nie może zajść, z `console.log`.
- `:47` i `:141-147`: strona nigdy nie podaje `initialColorVariantName`.
- `:117-139`: obiekt analityki budowany ręcznie drugi raz przy dodaniu do koszyka. Wydzielić `toAnalyticsItem()`.
- `:153-157` i `setTimeout(…, 250)`: obejście błędu okien. `components/admin/GlobalDialogWindow.tsx:19-22` woła `onConfirm`, a potem `closeDialog`, który po 200 ms czyści konfigurację (`components/providers/DialogWindowProvider.tsx:50-54`). Okno nie może więc otworzyć następnego. Naprawa: najpierw zamknąć, potem `onConfirm`, a w `openDialog` anulować stary timer.
- `modules/storefront/hooks/useLiveProductAvailability.ts:8-18`: publiczna odpowiedź jest rzutowana na pełne `OfferWithId`. Kto użyje z niej innego pola, dostanie `undefined` bez błędu kompilacji. Wyeksportować z `offers` typ `PublicOffer`. `isRefreshing` nikt nie czyta.
- M, średnie ryzyko (ścieżka zakupu, jest test E2E). **Etap 5.** Poprawka okien jest osobna i mała (S).

**7. Ładowanie katalogu sklepu jest napisane dwa razy.**
- `modules/storefront/search/buildDocs.ts` i `modules/storefront/server/listing.ts` + `listingJoins.ts` osobno pobierają i łączą produkty, oferty i stare produkty, z różnymi paczkami zapytań `in` (10 i 30). Zmiana reguły „co widać w sklepie” wymaga dwóch edycji, a pominięcie jednej rozjedzie listing z wyszukiwarką.
- `modules/storefront/server/productPage.ts:33-267`: jedna funkcja na 230 linii z dwiema niezależnymi ścieżkami (nowy i stary produkt) na wspólnych zmiennych. Warunek `:263` jest zawsze prawdziwy, `connectedOffers` wraca dwa razy (`:243`, `:264`), a `colorVariantName` nikt nie podaje.
- Zmiana: wspólne `loadCatalog(categoryIds)`; `productPage.ts` podzielić na dwie funkcje i krótki wybór między nimi.
- M, średnie ryzyko (porównać wynik na danych testowych przed i po). **Etap 5.**

**8. Główne kategorie butów i drobne reguły są powtórzone.**
- `catalog/schemas.ts:32` ma `RootCategoryValues`, ale brakuje zawężenia do butów. Lista lub etykiety są wpisane ręcznie w: `storefront/search/types.ts:29`, `storefront/bestsellers.ts:8`, `storefront/schemas.ts:46`, `storefront/listingFilters/types.ts:58-80`, `SelectedFiltersContent.tsx:39`, `CategoryStageFilters.tsx:8`, `SearchRootCategoryToggle.tsx:10`, `MobileCategoryPathBar.tsx:10`, `ProductSeriesRootCategorySelector.tsx:26`, `components/store/MainNavClient.tsx:15`, `catalog/components/products/RootCategoryFilterSelector.tsx:20`. Dodać stałą `SHOE_ROOT_CATEGORIES`, typ `ShoeRootCategory` i jedne etykiety.
- „Czy rozmiar jest dostępny” w 5 miejscach: `storefront/server/listingJoins.ts:163` i `:280`, `ProductPage.tsx:81`, `ProductPageSizeSelector.tsx:23`, `checkout/…/EditCartItemDialog:50`. Dodać `isSizeAvailable()` w `offers/availability`.
- Opcje MiniSearch dwa razy w `storefront/search/indexCache.ts`. Muszą być identyczne, inaczej wczytany indeks szuka inaczej niż zbudowany.
- S, małe ryzyko. **Etap 5.**

**9. Foldery wspólne trzymają kod jednego modułu.**
- `components/store/*` (nagłówek, menu, stopka) to układ sklepu i importuje moduły → `modules/storefront/components/layout`.
- `components/admin/uploaders/*` oraz `form/{InputFormItem,MultipleSearchSelect,SingleSearchSelect}` używa tylko `catalog` → `modules/catalog/components`.
- `components/admin` zawiera rzeczy używane też w sklepie (`SubpageHeading`, `IconButton`, `LinkText`, `FullPageLoader`, okna). Plan (`docs/refactor/PLAN.md:68`) przewidywał `components/shared`.
- `lib/constants.ts`: tłumaczenia zwrotów → `returns`; `orderStatusTranslations` (używa go tylko `checkout`) → obok schematu statusu w `orders`; `safetyInformation` → `offers`; `availableProductFeatures` → `catalog`; `bankAccountData` → `shipping`.
- `lib/utils.ts getFormattedSizingTable` i `lib/other.ts` (jedna funkcja) używa tylko `offers`; `lib/files.ts` tylko katalog i jego uploadery.
- M, małe ryzyko, ale duży diff. **Etap 5, osobny commit z samymi przenosinami, po nr 3.** Robić tylko przed startem nowych funkcji, później koszt konfliktów przewyższy zysk.

**10. `server/firestore.ts:35-37` zwraca `null` dla pustego wyniku.**
- Wywołujący dopisują `?? []`. W `storefront/server/listing.ts:46-48` i `storefront/search/buildDocs.ts:106-121` stoi ono na obietnicy, więc nic nie robi, a błąd maskuje `.flat().filter(Boolean) as …`.
- Zmiana: zwracać `[]`, typ bez `null`, usunąć obejścia (ok. 25 wywołań w 14 plikach). Uwaga na miejsca, które sprawdzają `if (!orders)`: pusta lista jest prawdziwa, więc kompilator ich nie wskaże.
- S/M, średnie ryzyko. **Etap 5.**

**11. Strony czytają Firestore z pominięciem zapytań modułów.**
- `app/admin-panel/offers/[id]/page.tsx:45`, `app/admin-panel/offers/create/[id]/page.tsx:35,45` (`catalog` ma gotowe `getProduct` i `getSizingTable`).
- `app/(store)/order/details/[orderId]/page.tsx:22` i `app/(store)/order/thank-you/[orderId]/page.tsx:22` rzutują dokument na pełne `Order`, choć starym dokumentom brakuje pól. `StoredOrder` i `readDocument` istnieją właśnie po to. Dodać jedno zapytanie publiczne w `orders`.
- S, małe ryzyko. **Etap 5.**

**12. Biome: 127 ostrzeżeń i 19 informacji, 0 błędów. Nikt tego nie czyta, więc nowe ważne ostrzeżenie zginie.**

| Reguła | Liczba | Ocena |
|---|---|---|
| noArrayIndexKey | 25 | w szkieletach szum; poprawić na sortowanej liście zdjęć `components/admin/uploaders/MultipleImageUploader.tsx:189` (klucz `img.filePath`) i przejrzeć edytowalne listy |
| useOptionalChain, noDoubleEquals | 16 + 12 | kosmetyka. `==` poprawiać ręcznie, bo przy `null`/`undefined` zmienia wynik |
| noImportantStyles | 13 | tylko `globals.css`, wyłączyć dla tego pliku |
| noExplicitAny | 10 | 6 w `server/helpers.ts` (nr 13), reszta: `InPostSelector:16`, `LongProductInfo:21`, `RootCategorySelector:10`, `AllegroParametersSectionFormItem:12`. AGENTS.md zakazuje `any` |
| useButtonType | 9 | ważne wewnątrz formularzy (domyślny typ to submit) |
| noUnusedVariables, noUnusedFunctionParameters | 9 + 4 | usunąć |
| useKeyWithClickEvents, noStaticElementInteractions | 3 + 4 | ważne w sklepie: kafelek kategorii `storefront/components/home/product-series/ProductSeriesCategoriesList.tsx:28-31` to `div` z `router.push`, więc nie ma linku dla Google ani klawiatury. Zmienić na `Link`. Tak samo przycisk w `HomeSlider.tsx:97` |
| pozostałe | ok. 22 | pojedyncze, m.in. `noNonNullAssertedOptionalChain` w `orders/emailData.ts:16` |

- `useExhaustiveDependencies` jest wyłączone w całości (`biome.json:41`), więc błędy zależności efektów nie są widoczne. Włączyć jako ostrzeżenie dopiero po zejściu do zera.
- Zmiana: poprawić ważne, świadomie wyłączyć szum, potem `--error-on-warnings` w CI.
- M, małe ryzyko. **Etap 5.**

**13. `server/helpers.ts` i odpowiedzi tras API.**
- `apiErrorResponse` przyjmuje `errors` i `details` typu `any`, których żadne z 5 wywołań nie podaje. `apiResponse` gubi `message` przy odpowiedziach 2xx.
- Trasy mają trzy kształty błędu (`{message}`, `{message,status}`, `{error}`). Mapowanie `AppError` na status jest osobno w `app/api/orders/route.ts:22` (zawsze 409) i `app/api/p24/register/route.ts:26`.
- Zmiana: jedno `toErrorResponse(error)` zgodnie z §3.5 architektury, `generateOrderNumber` do `orders`, plik do usunięcia. Zachować kody statusów, na których polega checkout.
- S, małe ryzyko. **Etap 5.**

**14. `stats` odbiega od wspólnego kontraktu.**
- Zapytania wołają `requireUser()` zamiast przyjmować `actor` (`modules/stats/server/queries.ts:66,123,208,228,299`), a akcja ignoruje aktora (`modules/stats/actions.ts:10`).
- `firestoreErrorMessage` (`:58-61`) pokazuje użytkownikowi surowy błąd bazy. Powinno być `logError` i stały komunikat.
- `days` jest zawsze 30, a walidacja Zod (`:68`) sprawdza typ już pilnowany przez TypeScript.
- S, małe ryzyko. **Etap 5.**

**15. Obsługa wyniku akcji nie wszędzie idzie przez `useRunAction`.**
- Ręczne wersje: `ReturnsDataTable:127`, `CreateAllegroLabelForm:149`, `RequestPickupForm:62`, `CreateLabelForm:174`, `DownloadAllegroCustomersButton:15`, `AllegroSyncPanel:17,77`.
- `offers/components/useSaveAction.ts` (loader i ostrzeżenia) jest ogólny i używa go też `catalog` → `src/hooks`.
- S, małe ryzyko. **Przenieść hook w etapie 5, formularze przy okazji zmian w nich.**

**16. Drobne, przy okazji.**
- `components/admin/data-table/DataTableRowWithImage.tsx:28-45`: osobna akcja serwerowa na każdy wiersz, choć adres to czyste obliczenie. Liczyć go na serwerze lub zwykłą funkcją. To jedyna pozycja z tej listy odczuwalna dla użytkownika (wolne miniatury).
- `components/store/DesktopHelpLinks.tsx:11-19` ignoruje `className`, więc klasy ukrywające z `Footer` nie działają.
- `components/admin/AppSidebar.tsx`: `allegroConnected` jest zawsze prawdziwe, bo layout wcześniej przekierowuje.
- `components/store/MainNavClient.tsx` powiela efekt z `storefront/hooks/useStickyHeaderOffset.ts`.
- `lib/datetime.ts:61-63`: osierocony opis innej funkcji. Nieaktualne komentarze: `server/errors.ts` (axios), `server/storage-urls.ts` („files.ts”).
- `server/redis.ts`: stałe `COMMAND_LOG_ENABLED = true` zostawia martwe gałęzie.
- Nieużywane `searchParams` w typach propsów części stron panelu.
- `ListingFiltersContext.tsx`: nowy filtr wymaga ok. 8 edycji w jednym pliku. Uprościć do `update(patch)` i `remove(key, value)` przy najbliższej zmianie filtrów.
- S każda. **Tylko przy okazji.**

**17. Zostawić.**
- Powielenie tras synchronizacji Allegro i GMC, `server/jobs/syncJobState.ts`, emoji w logach i resztki AL2: osobny wątek (A6).
- ok. 230 linii polskich komentarzy w `src`: tłumaczyć tylko przy zmianie pliku.
- Pliki `components/ui/*`.

**Kolejność w etapie 5:** 1 i 2 → 3 → 4 → 10, 11, 13, 14 → 8 → 6 i 7 → 9 → 12 na końcu. Jeśli czasu jest mało: 1, 2, 3, 4 i poprawka okien z nr 6.

### 3. Co zostawić jako wzorzec
- `createAction` + `service(actor, input)` + `useRunAction`: krótka i przewidywalna ścieżka zapisu.
- `server/env.ts`, `server/read-document.ts`, `server/storefront-cache.ts`: jedno zadanie na plik.
- `storefront/listingFilters/*` i ranking wyszukiwarki: czyste funkcje bez Reacta.
- Cienkie strony w `app/` i `proxy.ts` bez logiki biznesowej.
- Integracje importują tylko `server` i `lib`, co pilnuje Biome. Tak samo powinny działać kierunki modułów.

### 4. Zakres
- **Przeczytane w całości:** `modules/storefront` (serwer, wyszukiwarka, filtry, hooki, karta produktu), `modules/stats`, `server`, `lib`, `hooks`, `components/admin`, `components/providers`, większość `components/store`, layouty, strony sklepu z danymi, trasy API, `proxy.ts`, `instrumentation.ts`, `next.config.ts`, `biome.json`.
- **Przejrzane pobieżnie:** strony `info/*`, `components/store/cookie-consent`, małe szkielety i panele mobilne sklepu, strony panelu będące tylko opakowaniem.
- **Nieczytane:** `components/ui/*` (shadcn) oraz wnętrza `catalog`, `offers`, `orders`, `checkout`, `shipping`, `returns`. Te ostatnie widziałem tylko przez graf importów, knip, Biome i grep. Numery linii w plikach tych modułów z nr 8 (`EditCartItemDialog`), 12 i 15 pochodzą z narzędzi lub wcześniejszego wyszukiwania, więc sprawdź je przed edycją.

## Przegląd jakości: testy, skrypty, dokumentacja

Testy unit przechodzą (61/61, 0,5 s). Testów int, sandbox i E2E nie uruchamiałem. Nie znalazłem nowej zmiany zachowania spowodowanej refaktorem.

**Werdykt:** testy pieniędzy i zamówień są dobre. Zaplecze jest większe, niż na to zasługują: testy E2E mają 113 linii, a ich wsparcie 503. Najgorsza jest dokumentacja. Główny `AGENTS.md` nie opisuje nowej architektury, a dokumenty nowej wersji odsyłają do starego projektu.

### 1. Oceny

| Część | Ocena | Dlaczego |
|---|---|---|
| `tests/int` p24, orders, returns, shipping, offers | 4,5 | Sprawdzają skutki w bazie i w żądaniach na zewnątrz, także awarie i podwójne kliknięcia. Brakuje kilku ścieżek (pkt 1). |
| `tests/int/auth-matrix` | 3,5 | Wykrywa niechroniony endpoint, ale ma ręczną listę 48 akcji i martwy mechanizm B15. |
| `tests/int` pozostałe (sesje, katalog, wyszukiwarka) | 4 | Krótkie i sensowne. Słaby jest tylko test B12. |
| `tests/unit` | 4 | Szybkie i czytelne. Kilka mało wartych (synonimy, numer zamówienia), ale ich koszt jest bliski zeru. |
| `tests/sandbox` | 4,5 | Wołają nasz kod, nie własny. Jeden test zbędny. |
| `tests/e2e` | 3,5 | 5 dobrych scenariuszy, ciężkie przygotowanie. Strażnik bazy jest potrzebny. |
| `drivers`, `support`, `fixtures` | 3 | 1461 linii samych sterowników. Część to puste przekazania albo używana przez jeden test. Nazwy wprowadzają w błąd. |
| `scripts/test`, `vitest`, `playwright`, `compose.yaml`, `dev/` | 4 | Proste i dobrze opisane. |
| `scripts/dev-stack*` | 3 | Działa, ale `own-db.ts` ma 924 linie, żeby założyć bazę z 3 indeksami. |
| `docs/NOTES.md` | 4,5 | Sprawdziłem ścieżki i nazwy z kodu, wszystkie istnieją. Jedno zdanie jest fałszywe (pkt 4). |
| `AGENTS.md`, `README.md`, `docs/new-version/AGENTS.md` | 2 | Brak nowej architektury, nieaktualne liczby i odsyłacze. |
| `docs/refactor/*` | 2 jako instrukcja | To historia. Część jest nadal podawana jako wiążąca. |

### 2. Znaleziska

**1. Trzy najważniejsze ścieżki bez testu.** Wniosek z czytania kodu i testów.
- **Zakup P24 od koszyka do wpłaty, z dostawą 9,99 zł.** Każdy test `POST /api/orders` używa pobrania (`tests/int/orders/_fixtures.ts:20`, `tests/fixtures/frontend-order.ts:46`), także E2E. Testy P24 zaczynają od gotowego dokumentu. Gałęzie `UNPAID` i `totalPrice >= 55` w `src/modules/checkout/server/buildOrder.ts` nie są sprawdzane. Potrzebny jeden test: tani but, P24, rejestracja, powiadomienie, zamówienie `NEW` z właściwą kwotą.
- **Sprzedaż w sklepie zmniejsza stan na Allegro** (koniec `changeItemStock` w `src/modules/offers/server/availability.ts`). `cod.test.ts` używa oferty bez ID Allegro. Regresja oznacza sprzedaż pary, której nie ma. Wystarczy rozszerzyć `cod.test.ts`.
- **Stany w synchronizacji ofert** (`src/modules/offers/server/sync/syncSizes.ts`). Test sandbox celowo nie sprawdza stanu (`tests/sandbox/allegro/offers.test.ts:136`). Dopisać w osobnym wątku o synchronizacji.
- S + S + M, ryzyko małe. **Dwa pierwsze w etapie 5, trzeci w wątku synchronizacji.**

**2. Architektura nie jest opisana tam, gdzie szuka jej następny agent.**
- `AGENTS.md` mówi tylko, że kod leży w `src/`. Nie ma modułów, plików publicznych, `createAction`, `authorize`, `warnings` ani `queries`. Nie ma też Node 22 i `TEST_SLOT`.
- `docs/new-version/AGENTS.md:3` i `:47` odsyła do `docs/refactor/PLAN.md` §2. Tamten projekt przewiduje `withRoute`, `ctx`, `index.ts` i `repo.ts` wszędzie. Świadomie z tego zrezygnowano, więc F1, F6 i F7 mogłyby to zbudować.
- `stage-4.md:3` podaje jako wzorzec `src/modules/orders/change-status.ts`, którego nie ma (powtarza to też brief tego przeglądu). `stage-3-architecture.md:111` wskazuje `src/hooks/useOrderActions.ts`, a plik jest w `src/modules/orders/hooks/`. Przykład `PERMISSIONS` w §4 też nie odpowiada kodowi: jest jedno uprawnienie `panel.access`.
- **Zmiana:** ok. 30 linii w `AGENTS.md` albo krótki `docs/architecture.md`: układ modułu, co wolno importować, kontrakt serwisu i akcji, odczyt dokumentów, czego nie budujemy, zasady testów. Poprawić odsyłacze w `docs/new-version/AGENTS.md`.
- S, bez ryzyka. **Etap 5, najpierw.**

**3. Macierz uprawnień: odwrócić listę i usunąć martwy B15.**
- `policy.ts:33-85` wymienia ręcznie 48 akcji z tą samą wartością `panel()`. Każda nowa akcja wymaga wpisu, który niczego nie chroni.
- Żaden wpis nie ma już `bug`. `recordedGaps` (`matrix.test.ts:35`) jest zawsze puste, a test z linii 189-202 powtarza test z linii 176-187.
- `discover.ts:31-51` nie obejmuje plików `.tsx` w `src/modules` ani katalogów `components`, `hooks` i `lib`. Wpisana tam akcja `"use server"` przeszłaby niezauważona. Dziś takiej nie ma.
- **Zmiana:** endpoint bez wpisu ma wymagać dostępu do panelu. Lista zawiera tylko wyjątki: publiczne, QStash i callback. Usunąć `PolicyBug`, `recordedGaps` i powtórzony test. Źródła czytać z `src/**/*.{ts,tsx}`. Macierz spada z 546 do ok. 400 linii i staje się szczelniejsza.
- Do zapamiętania: 44 z 48 akcji przechodzi przez jedną linię w `createAction`. Macierz nie dowodzi, że serwis woła `authorize`.
- S, ryzyko małe (sprawdzić celowym zepsuciem akcji). **Etap 5.**

**4. Nieaktualne zdania, które wprowadzą w błąd.**
- `README.md:3`, `:60`, `:69`: dwa konta Allegro. AL2 jest usunięte. Linia `:14` (4 kanały) też do sprawdzenia.
- `README.md:16`: 56 route'ów, a jest 16 plików. Stron jest 59, plików TS ok. 556, commitów 1117.
- `README.md:104`: route'y zwracają etykiety. Dziś robi to akcja z podpisanym linkiem.
- `README.md:127`: w testach sandbox brakuje GMC i Resend.
- `docs/plans/worktree-dev-stack.md:3`: „szkic, nic nie jest zaimplementowane”, a całość działa. `docs/dev-stack.md:3` podaje ten plik jako uzasadnienie.
- `docs/NOTES.md:74` (B23): test `allegroOffers.test.ts` rzekomo przypina obecne zachowanie. Test nie zawiera „Rozmiar (new)”, więc naprawa B23 go nie zaczerwieni.
- `stage-1-test-infra.md` §2, §3 i §7: sterowniki jako „jedyne miejsce”, zamiennik HTTP tylko dla P24 i Resend, lista B15. Wszystko nieprawda.
- S, bez ryzyka. **Etap 5.**

**5. `knownBug` i test B12 do usunięcia.**
- Cały mechanizm (`tests/support/known-bug.ts`, 42 linie) służy jednemu testowi błędu, który właściciel odłożył i który jest opisany w NOTES.
- Test jest zielony przy **każdej** nieudanej asercji (`tests/int/catalog/product-delete.test.ts:55-59`). Gdyby usuwanie produktu przestało działać, też byłby zielony.
- **Zmiana:** usunąć oba pliki i sterowniki używane tylko tam (`deleteStoreProduct`, `offersForProduct`). `scripts/test/check-no-skip.sh` zastąpić regułami Biome `noSkippedTests` i `noFocusedTests`. Sprawdziłem: łapią `skip`, `only` i `skipIf`, nie łapią `todo`, `fails` i `fixme`. To wystarczy.
- S, ok. 130 linii mniej, ryzyko małe. **Etap 5.**

**6. Wspólny zamiennik usług ma złą nazwę i powtórzony start.**
- `tests/drivers/p24Fake.ts` (280 linii) udaje P24, Resend, InPost i Allegro. Nowy agent szukający zamiennika Allegro go nie znajdzie.
- Osiem plików int powtarza ten sam blok `vi.hoisted` z `afterAll`. Pola stanu są wypisane trzy razy: typ, start i `reset`.
- **Zmiana:** nazwa `fakeServices.ts`, jedna funkcja stanu początkowego, uruchamianie w pliku startowym int zamiast w każdym teście. Nie dzielić na cztery serwery.
- S–M, ryzyko małe: `connect.test.ts` ma własny serwer, a test tabeli rozmiarów liczy na odmowę Allegro. **Etap 5.**

**7. Testy powtórzone lub przypinające szczegóły.**
- `tests/int/checkout/cart-price.test.ts`: połączyć z `cod.test.ts`. Wystarczy wysłać tam cenę 0,01.
- `tests/sandbox/allegro/me.test.ts`: dzierżawę tokenu sprawdza już `offers.test.ts`, a `/me` test `connect.test.ts`. Usunąć.
- `tests/drivers/p24.ts:49-61`: podglądanie własnego `verifyTransaction`, choć `status.test.ts:116` sprawdza to samo na serwerze. Usunąć, łamie zasadę „bez mockowania własnych modułów”.
- `tests/int/offers/al1-preserves-al2.test.ts`: woła prywatną funkcję synchronizacji, żeby chronić dane zamkniętego konta. Usunąć przy pracy nad synchronizacją, razem z `saveAl1OfferSize` i `readOffer`.
- `tests/unit/server/env.test.ts:69-76`: sprawdza ponowny odczyt zmiennych, potrzebny głównie testom. Test starej nazwy e-maila (linia 78) usunąć razem z B22.
- S, ryzyko małe. **Pierwsze trzy w etapie 5, reszta przy dotykaniu.**

**8. `/api/allegro/status` istnieje już tylko dla testów i kontroli zdrowia.**
- Panel czyta stan na serwerze, co mówi komentarz w samym pliku. Route trzymają `compose.yaml:36`, `tests/e2e/support/auth.ts:98`, `tests/e2e/admin-panel.spec.ts:23` i osobny test z ok. 50 liniami sterownika. Architektura (§7) zakładała jego usunięcie.
- **Zmiana:** kontrola zdrowia na `/admin-auth/login`, E2E opiera się na braku przekierowania, test int woła `getAllegroConnection()`.
- S, ryzyko małe (uruchomić dev-stack i E2E). **Etap 5.**

**9. `own-db.ts`: kod na przypadki, których nie ma.**
- `firestore.indexes.json` ma 3 zwykłe indeksy i 0 nadpisań pól. Mimo to skrypt obsługuje wektory, TTL, gęstość, `multikey` i nadpisania (m.in. linie 54-92, 529-558, 625-664, 679-723).
- Nikt nie woła `wipe` (806). Sprawdzanie IAM (265-293, 383-398) tylko wypisuje tekst. Konta `-unverified` (834) testy już nie tworzą.
- **Zmiana:** w etapie 5 usunąć `wipe`, konto `-unverified` i sprawdzanie IAM. Obsługę nadpisań i wektorów wyciąć przy następnej zmianie (szacunkowo ok. 200 linii), bo skrypt działa, a sprawdzenie wymaga prawdziwej bazy dev.
- S teraz, M reszta, ryzyko średnie. **Część w etapie 5, reszta przy dotykaniu.**

**10. Sterowniki: zasada, której nikt nie przestrzega.**
- Część testów woła akcje wprost (`catalog-actions`, `refund`, `create-shipment`), część przez jednolinijkowe opakowania (`loginAs`, `revokeUserSession`, `orderSalesDay`). Powód sterowników, czyli zmiany w etapach 3 i 4, już minął.
- **Zmiana:** nowa zasada: test woła akcję lub route wprost, sterownik powstaje tylko dla kilku kroków. Puste opakowania usuwać przy okazji.
- S, ryzyko małe. **Zasada w etapie 5, kod przy dotykaniu.**

**11. Drobne, w jednym commicie.**
- `tests/support/env/guards.ts:4-7`: nieużywany import, Biome go zgłasza. `assertIntEnv` i `assertSandboxEnv` powtarzają ok. 25 linii.
- `tests/int/orders/_fixtures.ts:14`: komentarz „bez numeru mieszkania zapis się nie uda (B27)” jest nieprawdziwy. Usunąć go razem z `addressWithApartment`. Plik używa 6 katalogów, więc przenieść do `tests/support`.
- `tests/unit/helpers` i `tests/unit/server-actions`: nazwy katalogów, których nie ma już w `src`.
- `tests/support/env/sandbox.ts:31`: port QStash 20906, którego infrastruktura nie uruchamia.
- `tests/int/shipping/create-shipment.test.ts:15`: komentarz przeczy sam sobie.
- `--configLoader runner` w Vitest jest przestarzały i zniknie w Vite 9.
- S, ryzyko małe. **Etap 5.**

#### Dokumenty refaktoru po jego zakończeniu
Historia jest w gicie, więc osobne archiwum nie jest potrzebne.

| Dokument | Co zrobić |
|---|---|
| `al2-removal.md`, `stage-1-review.md`, `inventory/baseline.md`, `inventory/auth-hotfix.md` | Usunąć. Odsyłacze poprawić w `policy.ts:3` i `docs/plans/worktree-dev-stack.md:20`. |
| `stage-4.md`, `LOG.md`, `PLAN.md` | Usunąć po etapie 6. Najpierw zastąpić odsyłacze w `docs/NOTES.md:17` i `:46`, `docs/new-version/AGENTS.md`, `docs/new-version/plan.md:34` oraz `implementation.md` funkcji F7 i F8, które sprawdzają `LOG.md` przed startem. |
| `stage-3-architecture.md` | Skrócić do `docs/architecture.md` (pkt 2), potem usunąć. Czytają go F7 i F8. |
| `stage-1-test-infra.md` | Przenieść do `docs/testing.md` i poprawić. Odsyłają do niego `infra.sh`, `check-no-skip.sh` i `tests/infra/compose.yaml`. |
| `stage-4-review.md` | Zostaje, dopóki właściciel nie rozstrzygnie listy. To żywe zadania, nie historia. |
| `docs/plans/worktree-dev-stack.md` | Usunąć razem z odsyłaczem w `docs/dev-stack.md:3`. |

`PLAN.md` nie może zniknąć przed wdrożeniem hotfixa uprawnień, chyba że NOTES przejmie jego §8.

### 3. Co zostawić jako wzorzec
- `tests/int/returns/refund.test.ts`: pieniądze, stan i awarie w czterech krótkich testach.
- `tests/int/p24/status.test.ts`: prawdziwe żądania zamiast mocków. Długie testy dzielić dopiero przy zmianie.
- Dane testowe sprawdzane schematami Zod aplikacji (`tests/fixtures/build.ts`).
- `panel-pages.test.ts`: nowa strona panelu jest sprawdzana automatycznie.
- Strażnicy środowiska i `docs/NOTES.md` z zasadą usuwania załatwionych wpisów.

### 4. Co przeczytałem
- **W całości:** wszystkie testy int, sandbox, unit i E2E, sterowniki, `support`, `fixtures`, `infra`, `scripts/**` z mojego zakresu, `compose.yaml`, `dev/**`, konfiguracje, `AGENTS.md`, `README.md`, `docs/dev-stack.md`, `stage-3-architecture.md`, `stage-4.md`, `stage-4-review.md`, `stage-1-test-infra.md`, `PLAN.md`, `inventory/baseline.md`, `inventory/auth-hotfix.md`.
- **Prawie całe:** `docs/NOTES.md`, poza początkiem sekcji o wdrożeniu.
- **Pobieżnie:** `LOG.md`, `al2-removal.md`, `stage-1-review.md`, `docs/plans/worktree-dev-stack.md`, dokumenty F7 i F8 (tylko odsyłacze), `scripts/mockups.py` (nieczytany).
- **Kod w `src`:** tylko tyle, ile trzeba do sprawdzenia testów i dokumentów.
