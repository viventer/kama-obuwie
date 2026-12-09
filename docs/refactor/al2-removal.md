# Usunięcie konta Allegro AL2

Decyzja właściciela (2026-12-09): konto AL2 jest wygaszone (brak aktywnych ofert, otwartych zamówień i zwrotów). Sprzedaż tylko na AL1. Kod AL2 usuwamy **przed** Etapem 1 (bez siatki testów; zabezpieczenie = `tsc`, lint, build, review, ręczny test na sandboksie AL1).

To jest **zmiana zachowania**, nie refaktor. Poza AL2 nie zmieniamy niczego (żadnych porządków „przy okazji”).

## Decyzje

| # | Decyzja |
|---|---|
| D-AL2-1 | Akcje Allegro na starych zamówieniach z `salesChannel === "AL2"` (etykieta, pickup, zwrot pieniędzy, zmiana statusu w Allegro, pobieranie zwrotów) są **blokowane w runtime** z komunikatem „Konto Allegro AL2 jest zamknięte”. Nigdy nie wolno wysłać zamówienia AL2 do API AL1 (rzutowanie `as AllegroSalesChannel` tego nie wyłapie). |
| D-AL2-2 | Filtr „Allegro 2” na liście zamówień zostaje (historia). |
| D-AL2-3 | Pole i kolumna ceny AL2 w UI ofert znikają. `sellingPrices.AL2` w Firestore zostaje i nie jest kasowane. Fallback ceny w sklepie (DTC → AL1 → AL2) zostaje. |
| D-AL2-4 | Zwroty starych zamówień AL2 znikają z listy zwrotów i licznika dashboardu (brak tokenu AL2). Akceptowane. |
| D-AL2-5 | Dane historyczne zostają czytelne: `SalesChannelSchema` z `"AL2"`, statystyki per kanał, `allegroOffersIds.AL2`, `LabelMetadataSchema.account`, stany jobów synchronizacji. Bez migracji danych. |

## Niezmienniki (każdy agent)

1. Zachowanie AL1 bez zmian.
2. **Nie kasować istniejących danych AL2 przy zapisie AL1.** Gdzie kod zapisuje cały obiekt (`allegroOffersIds`, `sellingPrices`, `initialSellingPrices`, polityki), istniejące klucze AL2 muszą przetrwać (spread istniejącej wartości). Nowo tworzone obiekty po prostu nie dostają klucza AL2.
3. Pliki KEEP-READ (lista w „Audyt”) zostają z `"AL2"`.
4. Nie dotykasz Firestore, Redis, sandboksów ani dev-stacka. Tylko kod.

## Pliki wspólne: ZAKAZANE w fali A

Zmienia je dopiero fala B:
`server-actions/allegro/global.ts`, `server-actions/allegro/tokenCache.ts`, `server-actions/allegro/auth.ts`, `lib/constants.ts`, `firebase/schemas/*`, `app/api/auth/allegro/**`, `app/api/allegro/status/route.ts`, `components/adminPanel/auth/AllegroConnectForm.tsx`, `components/adminPanel/global/AppSidebar.tsx`, `apphosting.yaml`, `.env.dev.example`, `docs/**` (poza LOG.md, który prowadzi supervisor).

W fali A agent **przestaje konsumować** AL2 w swoich plikach (np. bierze tylko `headers.AL1` z `getAllegroHeaders`, nie destrukturyzuje `AL2Token`). Typ `AllegroSalesChannel` jest jeszcze `"AL1" | "AL2"`: lokalne unie `"AL1" | "AL2"` w swoich plikach zawężaj do `"AL1"`, ale tam, gdzie wartość pochodzi z zamówienia (`order.salesChannel`), dodaj jawny guard D-AL2-1 zamiast rzutowania.

Jeśli do wykonania zadania musisz zmienić plik spoza swojej listy: **zatrzymaj się i zgłoś to** w raporcie, nie zmieniaj go.

## Protokół agenta (fala A)

- Pracujesz wyłącznie w swoim worktree (ścieżka w briefie), na swojej gałęzi. Node 22: `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH`.
- Po zmianach: `npx tsc --noEmit` (0 błędów) i `npm run lint` (0 błędów, ostrzeżenia jak w baseline). **Nie uruchamiaj `npm run build`** (pamięć; build robi supervisor).
- Jeden commit (A3, A4: maks. dwa), do ok. 400 zmienionych linii, wiadomość `refactor(al2): …`, zakończona linią `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Raport końcowy: hash(e) commitów, lista zmienionych plików, wynik `tsc`/lint, każde miejsce, gdzie zachowanie AL1 mogło się zmienić, pliki spoza listy, których potrzebowałeś, i otwarte wątpliwości.

## Fala A: briefy

Numery linii z inwentaryzacji 2026-12-09, mogą się przesunąć o kilka.

### A1 Synchronizacja ofert (review: Opus)
Pliki: `server-actions/allegro/sync/syncOffers.ts`, `server-actions/allegro/sync/syncOffersHelpers.ts`, `app/api/sync/allegro-offers/route.ts`, `app/api/sync/allegro-offers/worker/route.ts`, `upstash/syncJobState.ts`, `app/admin-panel/offers/sync/page.tsx`.
- Usuń `syncAL2Offers` (ok. :754–950) i gałąź AL2 w `syncAllegroOffers` (:996–1004). Kanał tylko `"AL1"`.
- **Automat:** dziś po ostatniej paczce AL1 job kolejkuje AL2 batch 0 (`nextChannel`, `hasMore = hasMoreInChannel || currentChannel === "AL1"`, :985–988). Po zmianie ostatnia paczka AL1 kończy job (`hasMore = false`). Worker (:62–70, :78) nie może kolejkować AL2; `hasAnySuccess` tylko z AL1.
- Wiadomość QStash z `channel: "AL2"` (w locie w czasie deployu) ma zostać odrzucona czysto (bez wyjątku, bez pętli), job oznaczony jako zakończony / zignorowany.
- `syncJobState.ts`: `AL2?` w wyniku i `channelOrder` zostają tolerancyjne dla starych stanów (KEEP-READ), nowy kod nie produkuje AL2.
- `syncOffers.ts:154–173`: nowo budowane oferty nie dostają `sellingPrices.AL2` / `initialSellingPrices.AL2` (AL1 +10%).
- `syncOffersHelpers.ts:256–330`: usuń gałąź AL2 (`al2Updates`, :283–319). **Zachowaj** spread istniejących `allegroOffersIds.AL2` i innych kluczy AL2 przy zapisie AL1 (:270–271, :324–325). Sprawdź, czy zapis to `set` całego obiektu czy ścieżki z kropką, i opisz w raporcie. Detekcja starej struktury (:213–214) zostaje.
- Strona `offers/sync`: bez wiersza AL2, ale stary stan z `AL2` nie może jej wywrócić.

### A2 Zamówienia, zwroty pieniędzy, etykiety, pickup (review: Opus)
Pliki: `server-actions/allegro/orders.ts`, `server-actions/allegro/refunds.ts`, `app/api/allegro/orders/status/[id]/route.ts`, `app/api/allegro/orders/refunds/route.ts`, `app/api/allegro/orders/events/route.ts`, `app/api/allegro/shipment-management/pickup/route.ts`, `app/api/allegro/shipment-management/label/route.ts`, `hooks/useOrderActions.ts`, `components/adminPanel/orders/forms/SendRefundForm.tsx`, `components/adminPanel/returns/tables/ReturnsDataTable.tsx`, `app/admin-panel/(sale)/orders/pickup/[orderId]/page.tsx`.
- `orders.ts`: `getAllegroOrderEvents` (:44–114) tylko AL1 (bez `urlAL2`, bez AL2 w `Promise.all`, bez `lastEventId.AL2`, :144 bez `events.AL2`). Zwracany kształt: zostaw `{AL1}` (A2 jest właścicielem route'u events i jego guardu `!data.AL2`, :11). Pozostałe parametry konta zawęź do `"AL1"`.
- `refunds.ts`, route'y status/refunds/pickup/label: konto `"AL1"`; żądanie z innym kontem → 400 z czytelnym komunikatem.
- D-AL2-1: `useOrderActions.ts:80`, `SendRefundForm.tsx:104, :255`, `ReturnsDataTable.tsx:127`, strona pickup (:33, :53): dla zamówień AL2 brak wywołania Allegro, akcja wyłączona albo komunikat. Usuń rzutowania `as "AL1" | "AL2"` / `as AllegroSalesChannel` zastępując je zawężeniem po sprawdzeniu `=== "AL1"`.
- Nie ruszaj `shipmentManagement.ts` (należy do A3) ani strony create-label (A3).

### A3 Odczyty Allegro i selektory
Pliki: `server-actions/allegro/afterSalesServices.ts`, `shippingRates.ts`, `returns.ts`, `responsibleProducers.ts`, `shipmentManagement.ts`; route'y `app/api/allegro/{warranties,implied-warranties,return-policies,shipping-rates,responsible-producers,returns,shipment-management/delivery-services}/route.ts`; `app/admin-panel/(sale)/returns/page.tsx`, `app/admin-panel/(sale)/orders/allegro/create-label/[orderId]/page.tsx`, `app/admin-panel/(sale)/orders/create-label/[orderId]/page.tsx`; `components/adminPanel/orders/tables/ordersColumns.tsx`, `server-actions/stats/dashboard.ts`; `components/adminPanel/offers/forms/{WarrantySelector,ReturnPolicySelector,ImpliedWarrantySelector,ShippingRatesSelector}.tsx`, `components/adminPanel/assortment/parameters/ResponsibleProducerSelector.tsx`.
- Każda akcja z `Promise.all([AL1, AL2])` zwraca `{ AL1 }`. `responsibleProducers.ts:89–107`: wymaga tylko tokenu AL1.
- Guardy `!data.AL2` w 7 route'ach: usuń część AL2.
- `returns/page.tsx:22`, `ordersColumns.tsx:141`, `dashboard.ts:228`: bez `AL2`. `dashboard.ts:105, :156` (zapytania i suma kanałów) **zostają** z AL2 (KEEP-READ).
- Selektory: typ props bez pola `AL2`, bez sprawdzeń `.AL2.length`.
- `shipmentManagement.ts`: `getDeliveryServices` tylko AL1; parametry konta zawęź do `"AL1"`. Strona create-label: bez `!deliveryServices.AL2` (:30), guard D-AL2-1 zamiast rzutowania (:35).
- Uwaga: `EditOfferForm` (A4) przekazuje dane do selektorów. Nie zmieniaj go; opisz w raporcie nowy kształt props.

### A4 Oferty i formularze ofert/produktów
Pliki: `server-actions/allegro/offers.ts`, `server-actions/allegro/sizingTables.ts`, `server-actions/offers/availability.ts`, `app/api/allegro/offers/[id]/route.ts`, `app/api/allegro/offers/individual/route.ts`, `app/api/allegro/sizing-tables/[id]/route.ts`; `components/adminPanel/offers/{ChangePricesDialogContent,ChangeAvailabilityDialogContent}.tsx`, `components/adminPanel/offers/forms/{EditOfferForm,SellingPricesField,PostOfferForm}.tsx`, `components/adminPanel/offers/tables/OffersDataTable.tsx`, `components/adminPanel/offers/helpers/offers.ts`, `components/adminPanel/assortment/description/EditProductDescriptionForm.tsx`, `components/adminPanel/assortment/create-products/CreateProductsPhotosForm.tsx`, `components/adminPanel/assortment/parameters/EditProductParametersForm.tsx`, `helpers/validation.ts` (tylko jeśli konieczne dla D-AL2-3).
- `offers.ts:149–184`: `postAllegroOffer` tworzy ofertę tylko na AL1. Unie kanału zawęź.
- `availability.ts:20–25, :139`: synchronizacja stanów między kontami: dla AL1 brak „innych kont”, dla POS/DTC tylko AL1. Zwrot/sprzedaż na historycznym zamówieniu AL2 nie woła API AL2 (nadal synchronizuje AL1, jeśli dziś to robi).
- Route'y ofert: komunikat „AL1 lub AL2” → tylko AL1; `sizing-tables` bez gałęzi AL2.
- Formularze (D-AL2-3): bez pola ceny AL2 i bez PATCH na oferty AL2. `EditProductDescriptionForm` / `CreateProductsPhotosForm`: lista rozmiarów tylko z ofert AL1. `EditProductParametersForm:169–190`: **jawny filtr** do AL1 (dane mogą mieć klucz AL2). Walidacja `validation.ts:44–50` nie może blokować zapisu oferty z historycznym, pustym `sellingPrices.AL2`. Zapis oferty nie może skasować istniejącego `sellingPrices.AL2`.
- `SellingPricesField` / `OffersDataTable`: dziś iterują `salesChannels` z `lib/constants.ts` (plik zakazany). Odfiltruj `"AL2"` lokalnie w tych komponentach.
- `EditOfferForm` korzysta z selektorów zmienianych przez A3 (props bez `AL2`). Przekazuj tylko część AL1; po scaleniu supervisor uzgodni typy.

## Fala B (po scaleniu A; 1 agent, review: Opus)
`auth.ts` (konta, tokeny, `checkAccountInfo`, `isAccountConfigured`), `tokenCache.ts` (`AllegroAccount`, `AllegroTokens` → AL1), `global.ts` (`getAllegroHeaders` → jedno konto), route'y `auth/allegro*` (tylko AL1), `allegro/status`, `AllegroConnectForm`, `AppSidebar`, `AllegroAuthDataSchema` (AL2 opcjonalne/usunięte), `lib/constants.ts` (`AllegroSalesChannel = "AL1"`, `allegroSalesChannels = ["AL1"]`; `SalesChannel` zostaje), pozostałe unie wskazane przez `tsc`, `apphosting.yaml` i `.env.dev.example` (usunięcie `AL2_*`), dokumenty (`docs/dev-stack.md`, `docs/plans/worktree-dev-stack.md`, PLAN.md). Sekrety `AL2_*` w Secret Manager usuwa właściciel po wdrożeniu.

## Fala C: weryfikacja
1. Audyt: `grep -rn AL2` (bez `node_modules`, `.next`). Dozwolone tylko w KEEP-READ: `firebase/schemas/{otherSchemas,offersSchemas,statsSchemas,shipmentsSchemas,ordersSchemas,productsSchemas}.ts`, `lib/stats/sales.ts`, `components/adminPanel/dashboard/SalesStatsWidget.tsx`, `server-actions/stats/dashboard.ts` (zapytania i suma kanałów), `scripts/rebuild-sales-daily.ts`, `server-actions/helpers.ts` (prefiks numeru zamówienia), `lib/products/listingJoins.ts`, `components/store/product/ProductPage.tsx`, `syncOffersHelpers.ts` (detekcja starej struktury, zachowanie istniejących kluczy), `upstash/syncJobState.ts`, filtr zamówień (`SalesChannelFilterSelector`, `OrdersDataTable`), `lib/constants.ts` (`SalesChannel`), `helpers/externalId.ts` (komentarz), `server-actions/reports/*`.
2. Verifier (Sonnet): `tsc`, lint, build na scalonym `refactor/stage-0`.
3. Ręczny test na dev-stacku z sandboksem AL1 (wymaga zgody właściciela): wystawienie oferty, zmiana ceny i dostępności, pobranie zdarzeń zamówień, jedna synchronizacja ofert, strona zwrotów, formularz etykiety.
