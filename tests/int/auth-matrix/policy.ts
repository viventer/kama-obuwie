/**
 * Access policy for every server action and API route. Action key: `server-actions/...ts#export`.
 * Route key: `METHOD /api/...` (dynamic segments in brackets). Initial state: docs/refactor/inventory/auth-hotfix.md.
 *
 * ADMIN_OR_VERIFIED is `requireUser()` / `guardRoute()` with the default roles; ADMIN is an explicit `["ADMIN"]`.
 * `bug` marks an action that is KNOWINGLY unprotected today; matrix.test.ts requires that list to match reality exactly.
 */
export type Access =
  | "PUBLIC"
  | "ADMIN"
  | "ADMIN_OR_VERIFIED"
  | "SESSION"
  | "QSTASH";

/** B11: verifyUser ignores its result. B15: export of a use-server file without a session check. B29: argument destructured before the guard. */
export type PolicyBug = "B11" | "B15" | "B29";

export interface PolicyEntry {
  access: Access;
  bug?: PolicyBug;
  reason?: string;
}

const entry = (
  access: Access,
  bug?: PolicyBug,
  reason?: string,
): PolicyEntry => ({ access, ...(bug && { bug }), ...(reason && { reason }) });
const av = (bug?: PolicyBug, reason?: string) =>
  entry("ADMIN_OR_VERIFIED", bug, reason);
const admin = (bug?: PolicyBug, reason?: string) => entry("ADMIN", bug, reason);
const pub = (reason: string) => entry("PUBLIC", undefined, reason);
const fill = (
  value: PolicyEntry,
  keys: string[],
): Record<string, PolicyEntry> =>
  Object.fromEntries(keys.map((key) => [key, value]));

export const policy: Record<string, PolicyEntry> = {
  ...fill(av(), [
    "server-actions/allegro/categories.ts#getAllegroCategories",
    "server-actions/allegro/offers.ts#postAllegroOffer",
    "server-actions/allegro/offers.ts#formatAllegroProductParameters",
    "server-actions/allegro/shipmentManagement.ts#requestPickup",
    "server-actions/allegro/shipmentManagement.ts#getCreatePickupStatus",
    "server-actions/allegro/sync/syncOffersBackground.ts#triggerAllegroSync",
    "server-actions/allegro/sync/syncOffersBackground.ts#getAllegroSyncStatus",
    "server-actions/files/files.ts#uploadImageToStorage",
    "server-actions/files/files.ts#deleteImageFromStorage",
    "server-actions/files/files.ts#deleteRawPhoto",
    "server-actions/files/files.ts#deleteUnusedPhotosFromStorage",
    "server-actions/offers/offers.ts#syncOffersAvailability",
    "server-actions/orders/orders.ts#getOrderByAllegroId",
    "server-actions/products/SKU.ts#generateUniqueSKU",
    "server-actions/products/categories.ts#updateCategory",
    "server-actions/products/sizingTables.ts#updateSizingTable",
    "server-actions/reports/allegroCustomers.ts#generateAllegroCustomersCsv",
  ]),
  ...fill(admin(), [
    "server-actions/allegro/auth.ts#invalidateAllegroTokenCache",
    "server-actions/merchantCenter/manageProducts.ts#resetLegacyOffersMerchantCenterFlags",
  ]),
  ...fill(av("B11"), [
    "server-actions/allegro/refunds.ts#createAllegroRefund",
    "server-actions/allegro/sizingTables.ts#createAllegroSizingTable",
    "server-actions/allegro/sizingTables.ts#updateAllegroSizingTable",
    "server-actions/allegro/sync/syncGMCAvailability.ts#triggerGMCSync",
    "server-actions/allegro/sync/syncOffers.ts#getAllAllegroOffers",
    "server-actions/files/files.ts#uploadImagesToStorage",
    "server-actions/files/files.ts#getSignedUrl",
    "server-actions/files/files.ts#makeFilePublic",
    "server-actions/inpost/shipment.ts#createInpostShipment",
    "server-actions/inpost/shipment.ts#getInpostShipmentData",
    "server-actions/inpost/shipment.ts#getInpostShipmentLabel",
    "server-actions/offers/offers.ts#createOffer",
    "server-actions/offers/offers.ts#updateOffer",
    "server-actions/orders/orders.ts#updateOrder",
    "server-actions/orders/orders.ts#getOrders",
    "server-actions/products/categories.ts#createCategory",
    "server-actions/products/products.ts#createProduct",
    "server-actions/products/products.ts#updateProduct",
    "server-actions/products/sizingTables.ts#createSizingTable",
    "server-actions/stats/dashboard.ts#getSalesDaily",
    "server-actions/stats/dashboard.ts#getOrderStatusCounts",
    "server-actions/stats/dashboard.ts#getProductStageCounts",
    "server-actions/stats/dashboard.ts#getReturnsStatusCounts",
  ]),
  "server-actions/offers/offers.ts#getPostOfferBody": av(
    "B29",
    "requireUser is there, but destructuring the argument runs first, so a call without arguments throws TypeError.",
  ),
  "server-actions/orders/orders.ts#createOrder": av(
    "B11",
    "The public checkout is POST /api/orders, not this action.",
  ),
  ...fill(admin("B11"), [
    "server-actions/merchantCenter/manageProducts.ts#syncOffersWithGoogleMerchantCenter",
    "server-actions/merchantCenter/manageProducts.ts#syncAllOffersWithGoogleMerchantCenter",
    "server-actions/merchantCenter/manageProducts.ts#syncMerchantCenterProductAvailability",
    "server-actions/merchantCenter/manageProducts.ts#changeIndividualSizeMerchantCenterAvailability",
    "server-actions/merchantCenter/manageProducts.ts#insertNewOfferToMerchantCenter",
  ]),
  ...fill(av("B15"), [
    "server-actions/allegro/afterSalesServices.ts#getAllegroReturnPolicies",
    "server-actions/allegro/afterSalesServices.ts#getAllegroImpliedWarranties",
    "server-actions/allegro/afterSalesServices.ts#getAllegroWarranties",
    "server-actions/allegro/categories.ts#getAllegroCategoryById",
    "server-actions/allegro/offers.ts#convertToAllegroDescription",
    "server-actions/allegro/offers.ts#editAllegroOffer",
    "server-actions/allegro/offers.ts#getAllegroOffer",
    "server-actions/allegro/offers.ts#postIndividualAllegroOffer",
    "server-actions/allegro/offers.ts#postIndividualAllegroOfferFromLegacy",
    "server-actions/allegro/orders.ts#updateAllegroOrderStatus",
    "server-actions/allegro/orders.ts#getAllegroOrderEvents",
    "server-actions/allegro/orders.ts#getAllegroOrderDetails",
    "server-actions/allegro/orders.ts#syncAllegroOrders",
    "server-actions/allegro/returns.ts#getAllegroReturns",
    "server-actions/allegro/shipmentManagement.ts#getAllegroDeliveryServices",
    "server-actions/allegro/shipmentManagement.ts#createAllegroShipment",
    "server-actions/allegro/shipmentManagement.ts#getShipmentStatus",
    "server-actions/allegro/shipmentManagement.ts#getShipmentLabel",
    "server-actions/allegro/shipmentManagement.ts#getShipmentDetails",
    "server-actions/allegro/shipmentManagement.ts#getPickupProposals",
    "server-actions/allegro/shippingRates.ts#getAllegroShippingRates",
    "server-actions/allegro/sizingTables.ts#getAllegroSizingTables",
    "server-actions/allegro/sizingTables.ts#getAllegroSizingTable",
    "server-actions/allegro/sync/syncGMCAvailability.ts#syncGMCAvailability",
    "server-actions/allegro/sync/syncOffers.ts#transformAllegroAL1OfferToOffer",
    "server-actions/allegro/sync/syncOffers.ts#syncAllegroOffers",
    "server-actions/p24.ts#registerTransaction",
    "server-actions/p24.ts#verifyTransaction",
    "server-actions/products/SKU.ts#generateUniqueSKUs",
    "server-actions/products/SKU.ts#addSKUsToUsed",
    "server-actions/products/SKU.ts#getUsedSKUsCount",
    "server-actions/products/SKU.ts#clearAllUsedSKUs",
  ]),
  ...fill(admin("B15", "Token getter or GMC registration without a session."), [
    "server-actions/allegro/auth.ts#getAllegroClientAccessToken",
    "server-actions/allegro/auth.ts#getAllegroUserAccessTokens",
    "server-actions/allegro/auth.ts#getAllegroUserAccessToken",
    "server-actions/allegro/auth.ts#getAllegroAccessTokensForBackgroundJob",
    "server-actions/allegro/auth.ts#exchangeCodeForTokens",
    "server-actions/allegro/auth.ts#checkAccountInfo",
    "server-actions/merchantCenter/auth.ts#registerGcpWithMerchant",
    "server-actions/merchantCenter/auth.ts#getExistingGcpRegistration",
    "server-actions/merchantCenter/manageProducts.ts#insertGoogleMerchantProduct",
    "server-actions/merchantCenter/manageProducts.ts#updateGoogleMerchantProductAvailability",
    "server-actions/merchantCenter/manageProducts.ts#insertProductsToGoogleMerchantCenter",
    "server-actions/merchantCenter/manageProducts.ts#convertOfferToMerchantCenterProducts",
  ]),
  "server-actions/auth/auth.ts#verifyUser": pub(
    "Session predicate: no session returns false, a wrong role redirects; not a panel action.",
  ),
  "server-actions/auth/auth.ts#getCurrentUserId": pub(
    "Returns null without a session and exposes nothing.",
  ),
  "server-actions/emails/orderEmails.ts#sendOrderEmail": pub(
    "Called by guest checkout and the P24 webhook; the relay is closed by POST /api/email/send.",
  ),
  "server-actions/files/files.ts#getImageUrl": pub(
    "Explicitly public file URL, no I/O, no secrets.",
  ),
  "server-actions/files/files.ts#getImagesUrls": pub(
    "Explicitly public file URL, no I/O, no secrets.",
  ),
  "server-actions/orders/orders.ts#transformFrontendOrderToOrder": pub(
    "Cart conversion in the public checkout; the order write is in createOrder.",
  ),
  "server-actions/products/products.ts#getProductsListingData": pub(
    "Storefront listing.",
  ),
  "server-actions/store/getStoreProductPageData.ts#getStoreProductPageData":
    pub("Storefront product page."),
  "server-actions/store/searchProducts.ts#searchProducts":
    pub("Storefront search."),

  ...fill(av(), [
    "GET /api/categories/[id]",
    "PATCH /api/categories/[id]",
    "DELETE /api/categories/[id]",
    "POST /api/categories",
    "GET /api/categories",
    "GET /api/products/[id]",
    "PATCH /api/products/[id]",
    "DELETE /api/products/[id]",
    "GET /api/products/downloadPhotos",
    "POST /api/products",
    "GET /api/products",
    "GET /api/sizing-tables/[id]",
    "PATCH /api/sizing-tables/[id]",
    "DELETE /api/sizing-tables/[id]",
    "POST /api/sizing-tables",
    "GET /api/sizing-tables",
    "GET /api/allegro/categories/[rootCategoryName]",
    "POST /api/allegro/description/convert",
    "GET /api/allegro/implied-warranties",
    "PATCH /api/allegro/offers/[id]",
    "GET /api/allegro/offers/[id]",
    "POST /api/allegro/offers/individual",
    "POST /api/allegro/offers",
    "GET /api/allegro/orders/events",
    "POST /api/allegro/orders/refunds",
    "PUT /api/allegro/orders/status/[id]",
    "GET /api/allegro/parameters/[categoryId]",
    "GET /api/allegro/parameters/shoeColors",
    "GET /api/allegro/responsible-producers",
    "GET /api/allegro/return-policies",
    "POST /api/allegro/returns/return-form",
    "GET /api/allegro/returns",
    "GET /api/allegro/shipment-management/delivery-services",
    "POST /api/allegro/shipment-management/label",
    "POST /api/allegro/shipment-management/pickup",
    "GET /api/allegro/shipping-rates",
    "GET /api/allegro/sizing-tables/[id]",
    "PUT /api/allegro/sizing-tables/[id]",
    "GET /api/allegro/sizing-tables",
    "POST /api/allegro/sizing-tables",
    "GET /api/allegro/warranties",
    "POST /api/email/send",
    "GET /api/inpost/shipment/label/[shipmentId]",
    "POST /api/inpost/shipment",
    "POST /api/merchant-center/offer/[id]",
    "PATCH /api/merchant-center/offer/[id]",
    "PATCH /api/offers/[id]",
    "DELETE /api/offers/[id]",
    "POST /api/offers",
    "GET /api/offers",
    "GET /api/orders/[id]",
    "PATCH /api/orders/[id]",
    "DELETE /api/orders/[id]",
    "POST /api/orders/refund-document",
    "GET /api/orders/shipment-management/label/[id]",
    "GET /api/sync/allegro-offers/status",
  ]),
  "GET /api/allegro/status": av(
    undefined,
    "B18: with AL1 configured the status reads only the Redis cache, not Firestore.",
  ),
  "GET /api/auth/allegro": admin(),
  "POST /api/orders": pub("Guest checkout."),
  "POST /api/p24/register": pub(
    "Payment registration; the amount comes from the order.",
  ),
  "POST /api/p24/status": pub("P24 webhook."),
  "GET /api/offers/[id]": pub("Offer availability in the storefront."),
  "GET /api/store/search": pub("Storefront search."),
  "GET /api/inpost/geowidget/token": pub("Geowidget token for the cart."),
  "POST /api/auth/login": pub("Login."),
  "POST /api/auth/logout": pub("Logout."),
  "GET /api/auth/me": pub("Without a session it returns user: null, not 401."),
  "POST /api/auth/refresh/firebase-token": entry(
    "SESSION",
    undefined,
    "Any logged-in role; without a session 401.",
  ),
  "GET /api/auth/allegro/callback": entry(
    "SESSION",
    undefined,
    "Without a Redis session 401, before the code is exchanged (B6).",
  ),
  ...fill(entry("QSTASH"), [
    "POST /api/sync/allegro-offers",
    "POST /api/sync/allegro-offers/worker",
    "POST /api/sync/allegro-orders",
    "POST /api/sync/gmc/availability",
    "POST /api/sync/gmc/availability/worker",
  ]),
};
