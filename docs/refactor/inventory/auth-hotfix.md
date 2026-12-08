# Auth hotfix: inwentarz (branch `hotfix/auth`)

Legenda: PUBLIC = bez sesji; ADMIN = `guardRoute()` (role ADMIN/VERIFIED); QSTASH-SIGNATURE = weryfikacja podpisu QStash; OAUTH = redirect zewnętrzny.

## Trasy `app/api`

| Trasa | Metoda | Dostęp | Uwagi |
|---|---|---|---|
| `/api/orders` | POST | PUBLIC | Checkout. Teraz wysyła mail potwierdzający server-side i zwraca `{ id, order }`. |
| `/api/orders/[id]` | GET, PATCH, DELETE | ADMIN | GET wcześniej publiczny (PII). |
| `/api/orders/refund-document` | POST | ADMIN | |
| `/api/orders/shipment-management/label/[id]` | GET | ADMIN | |
| `/api/p24/register` | POST | PUBLIC | Kwota i email liczone z zamówienia; body walidowane Zod (`orderId`, `channel?`). |
| `/api/p24/status` | POST | PUBLIC (webhook P24) | Dodatkowo odrzuca niezgodność `notification.amount` z kwotą zamówienia. |
| `/api/email/send` | POST | ADMIN | Body `{ orderId, templateName }` (Zod); odbiorca, temat i treść budowane z zamówienia po stronie serwera. Wcześniej otwarty relay. |
| `/api/offers` | GET, POST | ADMIN | |
| `/api/offers/[id]` | GET | PUBLIC | Dostępność w storefroncie. |
| `/api/offers/[id]` | PATCH, DELETE | ADMIN | |
| `/api/store/search` | GET | PUBLIC | |
| `/api/inpost/geowidget/token` | GET | PUBLIC | |
| `/api/inpost/shipment` | POST | ADMIN | |
| `/api/inpost/shipment/label/[shipmentId]` | GET | ADMIN | |
| `/api/merchant-center/offer/[id]` | POST, PATCH | ADMIN | |
| `/api/auth/login` | POST | PUBLIC | |
| `/api/auth/logout` | POST | PUBLIC | |
| `/api/auth/me` | GET | PUBLIC | |
| `/api/auth/refresh/firebase-token` | POST | PUBLIC | |
| `/api/auth/allegro` | GET | ADMIN (tylko rola ADMIN) | Inicjuje OAuth Allegro. |
| `/api/auth/allegro/callback` | GET | OAUTH | Autoryzacja przez `state` = sessionId (patrz otwarte problemy). |
| `/api/allegro/*` (wszystkie: categories, description/convert, implied-warranties, offers, offers/[id], offers/individual, orders/events, orders/refunds, orders/status/[id], parameters/*, responsible-producers, return-policies, returns, returns/return-form, shipment-management/*, shipping-rates, sizing-tables, sizing-tables/[id], status, warranties) | wszystkie | ADMIN | |
| `/api/(products)/products`, `/products/[id]`, `/products/downloadPhotos` | wszystkie | ADMIN | |
| `/api/(products)/categories`, `/categories/[id]` | wszystkie | ADMIN | |
| `/api/(products)/sizing-tables`, `/sizing-tables/[id]` | wszystkie | ADMIN | |
| `/api/sync/allegro-offers` | POST | QSTASH-SIGNATURE | Wywoływana wyłącznie przez QStash (`publishJSON` w `triggerAllegroSync`). Wcześniej bez weryfikacji podpisu; teraz `qstashPostHandler`. |
| `/api/sync/gmc/availability` | POST | QSTASH-SIGNATURE | Jak wyżej (`triggerGMCSync`). |
| `/api/sync/allegro-offers/worker` | POST | QSTASH-SIGNATURE | Bez zmian. |
| `/api/sync/gmc/availability/worker` | POST | QSTASH-SIGNATURE | Bez zmian. |
| `/api/sync/allegro-orders` | POST | QSTASH-SIGNATURE | Bez zmian. |
| `/api/sync/allegro-offers/status` | GET | ADMIN | Nikt go nie wywołuje w kodzie. |

## Server actions osiągalne z kodu klienta

| Akcja | Plik | Zmiana |
|---|---|---|
| `invalidateAllegroTokenCache` | `server-actions/allegro/auth.ts` | `requireUser(["ADMIN"])`. Wewnętrzni wywołujący (`handleAllegroApiError`, callback OAuth) używają `invalidateAllegroTokenCacheInternal` z nowego `allegro/tokenCache.ts` (stan cache przeniesiony tam). |
| `getAllegroCategories` | `allegro/categories.ts` | `requireUser` |
| `formatAllegroProductParameters` | `allegro/offers.ts` | `requireUser`; wewnętrzne użycie przez lokalną funkcję `...Internal`. |
| `postAllegroOffer` | `allegro/offers.ts` | `requireUser` (zastąpiło ignorowany `verifyUser`) |
| `requestPickup`, `getCreatePickupStatus` | `allegro/shipmentManagement.ts` | `requireUser` |
| `triggerAllegroSync`, `getAllegroSyncStatus` | `allegro/sync/syncOffersBackground.ts` | `requireUser` (zastąpiło `verifyUser`) |
| `uploadImageToStorage`, `deleteImageFromStorage`, `deleteRawPhoto`, `deleteUnusedPhotosFromStorage` | `files/files.ts` | `requireUser` |
| `getImageUrl`, `getImagesUrls` | `files/files.ts` | `requireUser` w wrapperze; implementacja w `files/storageUrls.ts` (server-only), wszyscy wywołujący serwerowi (storefront, listingJoins, strony, sync) przełączeni na wersję wewnętrzną. |
| `resetLegacyOffersMerchantCenterFlags` | `merchantCenter/manageProducts.ts` | `requireUser(["ADMIN"])` |
| `getPostOfferBody` | `offers/offers.ts` | `requireUser` |
| `syncOffersAvailability` | `offers/offers.ts` | wrapper z `requireUser`; implementacja `syncOffersAvailabilityInternal` w `offers/availability.ts` (server-only), używana przez `createOrder` (checkout bez sesji). |
| `getOrderByAllegroId` | `orders/orders.ts` | `requireUser` |
| `generateUniqueSKU` | `products/SKU.ts` | wrapper z `requireUser`; implementacja w `products/skuInternal.ts` (server-only), używana przez sync Allegro. |
| `updateCategory` | `products/categories.ts` | `requireUser` |
| `updateSizingTable` | `products/sizingTables.ts` | `requireUser` |
| `generateAllegroCustomersCsv` | `reports/allegroCustomers.ts` | `requireUser` |

Dodatkowo: `firebase/getters.ts` nie jest już modułem `"use server"` (`import "server-only"`), więc `getDocumentFromAdminDB` / `getDocumentsFromAdminDB` nie są akcjami.

## Otwarte problemy (niezałatwione)

1. Pozostałe ~40 wywołań `await verifyUser(...)` z ignorowanym wynikiem w funkcjach niedostępnych z klienta (np. `createOffer`, `updateOrder`, `getOrders`, `uploadImagesToStorage`, `getSignedUrl`, `makeFilePublic`) nadal nic nie autoryzują. Do przebudowy w refaktorze.
2. Wszystkie eksporty plików `"use server"` bez wywołań z klienta (np. `clearAllUsedSKUs`, `addSKUsToUsed`, `exchangeCodeForTokens`, `checkAccountInfo`, `getAllegroUserAccessToken(s)`, `updateOrder`, `registerTransaction`) są dziś chronione wyłącznie tym, że Next usuwa nieużywane akcje z bundla. Dowolny import z komponentu klienckiego odsłoni je bez autoryzacji. Docelowo: przenieść do modułów server-only i zostawić `"use server"` tylko dla faktycznych akcji.
3. Callback OAuth Allegro (`/api/auth/allegro/callback`): `state` to surowy `sessionId` użytkownika (trafia do Allegro, URL-i, logów), nie losowy nonce związany z sesją. Callback nie sprawdza roli ani zgodności z cookie przeglądarki (CSRF/login-CSRF). Wymaga losowego `state` zapisanego w Redis z TTL.
4. `qstashPostHandler` jest teraz fail-closed na produkcji (`NODE_ENV=production`): bez `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` zwraca 500. **Wymóg przed deployem: utworzyć sekrety `QSTASH_CURRENT_SIGNING_KEY` i `QSTASH_NEXT_SIGNING_KEY` w Secret Manager i nadać App Hosting dostęp, inaczej wszystkie synchronizacje (trasy QSTASH-SIGNATURE) zwrócą 500.** Trasy QStash są chronione dopiero, gdy te sekrety istnieją. Zmienne dodano do `apphosting.yaml`.
5. Brak rate limitingu na publicznych endpointach: `POST /api/orders` (tworzenie zamówień i wysyłka maili na dowolny adres z `checkoutData.email`, spam/relay), `POST /api/p24/register`, `GET /api/store/search`, `GET /api/offers/[id]`, `/api/auth/login`.
6. `POST /api/orders` zaufanie do klienta: cena pozycji (`lineItems[].price`) pochodzi z koszyka klienta; tylko `totalToPay` jest liczone z cen DTC w bazie. Pozycje i podsumowanie mogą się rozjechać. Do poprawy w `transformFrontendOrderToOrder` (brak zmiany w tym hotfixie).
7. Webhook P24 `/api/p24/status` nie weryfikuje pola `sign` powiadomienia (jedyną weryfikacją jest `verifyTransaction` po stronie P24 oraz zgodność kwot). Warto dodać weryfikację sygnatury i sprawdzenie `notification.orderId`/`merchantId`.
8. `POST /api/p24/register` nie sprawdza `paymentType === "P24"` ani statusu zamówienia (można zarejestrować płatność dla zamówienia COD lub już opłaconego, jeśli zna się `orderId`).
9. `POST /api/orders` zwraca teraz pełne zamówienie (PII właściciela koszyka) w odpowiedzi; to dane tego samego klienta, ale zawiera też pola wewnętrzne (np. `stats`). Rozważyć węższy DTO.
10. Strony `/order/thank-you/[orderId]` i `/order/details/[orderId]` ujawniają zamówienie każdemu, kto zna `orderId` (Firestore ID, brak sekretu/tokenu w URL).
11. Rola `VERIFIED` ma dostęp do prawie wszystkich akcji admina; brak rozróżnienia uprawnień (poza GMC reset i `invalidateAllegroTokenCache` tylko ADMIN).
12. `next build` / testy end-to-end nie były uruchamiane w ramach hotfixa (sprawdzono `tsc` i `next lint`). Import `server-only` z komponentu klienckiego wykryje dopiero build.
