/**
 * Access policy for every server action and API route. Action key: path without `src/`, e.g. `modules/<module>/actions.ts#export`.
 * Route key: `METHOD /api/...` (dynamic segments in brackets). Initial state: docs/refactor/inventory/auth-hotfix.md.
 *
 * PANEL is the `panel.access` permission: ADMIN and VERIFIED alike. No permission is ADMIN-only today.
 * `bug` marks an action that is KNOWINGLY unprotected today; matrix.test.ts requires that list to match reality exactly.
 */
export type Access = "PUBLIC" | "PANEL" | "SESSION" | "QSTASH";

/** B15: export of a use-server file without a session check. */
export type PolicyBug = "B15";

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
const panel = (bug?: PolicyBug, reason?: string) => entry("PANEL", bug, reason);
const pub = (reason: string) => entry("PUBLIC", undefined, reason);
const fill = (
  value: PolicyEntry,
  keys: string[],
): Record<string, PolicyEntry> =>
  Object.fromEntries(keys.map((key) => [key, value]));

export const policy: Record<string, PolicyEntry> = {
  ...fill(panel(), [
    "modules/catalog/actions.ts#createProductAction",
    "modules/catalog/actions.ts#updateProductAction",
    "modules/catalog/actions.ts#moveProductStageAction",
    "modules/catalog/actions.ts#updateLegacyProductAction",
    "modules/catalog/actions.ts#deleteProductAction",
    "modules/catalog/actions.ts#createCategoryAction",
    "modules/catalog/actions.ts#updateCategoryAction",
    "modules/catalog/actions.ts#deleteCategoryAction",
    "modules/catalog/actions.ts#createSizingTableAction",
    "modules/catalog/actions.ts#saveSizingTableAction",
    "modules/catalog/actions.ts#deleteSizingTableAction",
    "modules/catalog/actions.ts#getAllegroCategoriesAction",
    "modules/catalog/actions.ts#getAllegroParametersAction",
    "modules/catalog/actions.ts#listProductsForDescriptionImportAction",
    "modules/catalog/actions.ts#createPhotosArchiveAction",
    "modules/catalog/actions.ts#deleteRawPhotoAction",
    "modules/catalog/actions.ts#getImageUrl",
    "modules/catalog/actions.ts#getImagesUrls",
    "modules/catalog/actions.ts#uploadImageToStorage",
    "modules/catalog/actions.ts#deleteImageFromStorage",
    "modules/catalog/actions.ts#deleteUnusedPhotosFromStorage",
    "modules/catalog/actions.ts#generateUniqueSKU",
  ]),

  ...fill(panel(), [
    "modules/orders/actions.ts#changeOrderStatusAction",
    "modules/offers/server/allegro/offers.ts#editAllegroOffer",
    "modules/offers/server/allegro/offers.ts#getAllegroOffer",
    "modules/orders/server/allegroOrders.ts#syncAllegroOrders",
    "modules/offers/server/sync/syncGMCAvailability.ts#syncGMCAvailability",
    "modules/offers/server/sync/syncOffers.ts#syncAllegroOffers",
    "modules/offers/server/allegro/offers.ts#postAllegroOffer",
    "modules/offers/server/allegro/offers.ts#formatAllegroProductParameters",
    "modules/shipping/server/allegroShipments.ts#requestPickup",
    "modules/shipping/server/allegroShipments.ts#getCreatePickupStatus",
    "modules/offers/server/sync/syncOffersBackground.ts#triggerAllegroSync",
    "modules/offers/server/sync/syncOffersBackground.ts#getAllegroSyncStatus",
    "modules/offers/server/offers.ts#syncOffersAvailability",
    "modules/orders/server/orders.ts#getOrderByAllegroId",
    "modules/stats/server/allegroCustomers.ts#generateAllegroCustomersCsv",
    "integrations/allegro/auth.ts#invalidateAllegroTokenCache",
    "modules/offers/server/merchantCenter/manageProducts.ts#resetLegacyOffersMerchantCenterFlags",
    "modules/returns/server/refunds.ts#createAllegroRefund",
    "modules/offers/server/allegro/sizingTables.ts#createAllegroSizingTable",
    "modules/offers/server/allegro/sizingTables.ts#updateAllegroSizingTable",
    "modules/offers/server/sync/syncGMCAvailability.ts#triggerGMCSync",
    "modules/offers/server/sync/syncOffers.ts#getAllAllegroOffers",
    "modules/shipping/server/inpostShipments.ts#createInpostShipment",
    "modules/shipping/server/inpostShipments.ts#getInpostShipmentData",
    "modules/shipping/server/inpostShipments.ts#getInpostShipmentLabel",
    "modules/offers/server/offers.ts#createOffer",
    "modules/offers/server/offers.ts#updateOffer",
    "modules/orders/server/orders.ts#updateOrder",
    "modules/orders/server/orders.ts#getOrders",
    "modules/stats/server/dashboard.ts#getSalesDaily",
    "modules/stats/server/dashboard.ts#getOrderStatusCounts",
    "modules/stats/server/dashboard.ts#getProductStageCounts",
    "modules/stats/server/dashboard.ts#getReturnsStatusCounts",
    "modules/offers/server/offers.ts#getPostOfferBody",
    "modules/offers/server/merchantCenter/manageProducts.ts#syncOffersWithGoogleMerchantCenter",
    "modules/offers/server/merchantCenter/manageProducts.ts#syncAllOffersWithGoogleMerchantCenter",
    "modules/offers/server/merchantCenter/manageProducts.ts#syncMerchantCenterProductAvailability",
    "modules/offers/server/merchantCenter/manageProducts.ts#insertNewOfferToMerchantCenter",
  ]),
  ...fill(panel("B15"), [
    "modules/offers/server/allegro/afterSalesServices.ts#getAllegroReturnPolicies",
    "modules/offers/server/allegro/afterSalesServices.ts#getAllegroImpliedWarranties",
    "modules/offers/server/allegro/afterSalesServices.ts#getAllegroWarranties",
    "modules/offers/server/allegro/offers.ts#convertToAllegroDescription",
    "modules/offers/server/allegro/offers.ts#postIndividualAllegroOffer",
    "modules/offers/server/allegro/offers.ts#postIndividualAllegroOfferFromLegacy",
    "modules/orders/server/allegroOrders.ts#updateAllegroOrderStatus",
    "modules/orders/server/allegroOrders.ts#getAllegroOrderEvents",
    "modules/orders/server/allegroOrders.ts#getAllegroOrderDetails",
    "modules/returns/server/returns.ts#getAllegroReturns",
    "modules/shipping/server/allegroShipments.ts#getAllegroDeliveryServices",
    "modules/shipping/server/allegroShipments.ts#createAllegroShipment",
    "modules/shipping/server/allegroShipments.ts#getShipmentStatus",
    "modules/shipping/server/allegroShipments.ts#getShipmentLabel",
    "modules/shipping/server/allegroShipments.ts#getShipmentDetails",
    "modules/shipping/server/allegroShipments.ts#getPickupProposals",
    "modules/offers/server/allegro/shippingRates.ts#getAllegroShippingRates",
    "modules/offers/server/allegro/sizingTables.ts#getAllegroSizingTables",
    "modules/offers/server/allegro/sizingTables.ts#getAllegroSizingTable",
    "modules/offers/server/sync/syncOffers.ts#transformAllegroAL1OfferToOffer",
    "modules/checkout/server/p24.ts#registerTransaction",
    "modules/checkout/server/p24.ts#verifyTransaction",
  ]),
  ...fill(panel("B15", "Token getter or GMC registration without a session."), [
    "integrations/allegro/auth.ts#getAllegroClientAccessToken",
    "integrations/allegro/auth.ts#getAllegroUserAccessTokens",
    "integrations/allegro/auth.ts#getAllegroUserAccessToken",
    "integrations/allegro/auth.ts#exchangeCodeForTokens",
    "integrations/allegro/auth.ts#checkAccountInfo",
    "integrations/gmc/auth.ts#registerGcpWithMerchant",
    "integrations/gmc/auth.ts#getExistingGcpRegistration",
    "modules/offers/server/merchantCenter/manageProducts.ts#insertGoogleMerchantProduct",
    "modules/offers/server/merchantCenter/manageProducts.ts#updateGoogleMerchantProductAvailability",
    "modules/offers/server/merchantCenter/manageProducts.ts#insertProductsToGoogleMerchantCenter",
    "modules/offers/server/merchantCenter/manageProducts.ts#convertOfferToMerchantCenterProducts",
  ]),
  "modules/orders/server/orderEmails.ts#sendOrderEmail": pub(
    "Called by guest checkout, the P24 webhook and the order status change. Importing it in a client component would open a mail relay.",
  ),
  "modules/orders/server/orders.ts#transformFrontendOrderToOrder": pub(
    "Cart conversion in the public checkout; the order write is in createOrder.",
  ),
  "modules/storefront/server/getStoreProductPageData.ts#getStoreProductPageData":
    pub("Storefront product page."),
  "modules/storefront/server/searchProducts.ts#searchProducts":
    pub("Storefront search."),

  ...fill(panel(), [
    "GET /api/categories/[id]",
    "PATCH /api/products/[id]",
    "GET /api/sizing-tables/[id]",
    "GET /api/allegro/implied-warranties",
    "PATCH /api/allegro/offers/[id]",
    "GET /api/allegro/offers/[id]",
    "POST /api/allegro/offers/individual",
    "POST /api/allegro/offers",
    "GET /api/allegro/orders/events",
    "POST /api/allegro/orders/refunds",
    "PUT /api/allegro/orders/status/[id]",
    "GET /api/allegro/parameters/[categoryId]",
    "GET /api/allegro/responsible-producers",
    "GET /api/allegro/return-policies",
    "POST /api/allegro/returns/return-form",
    "GET /api/allegro/returns",
    "GET /api/allegro/shipment-management/delivery-services",
    "POST /api/allegro/shipment-management/label",
    "POST /api/allegro/shipment-management/pickup",
    "GET /api/allegro/shipping-rates",
    "GET /api/allegro/warranties",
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
  "GET /api/allegro/status": panel(
    undefined,
    "B18: with AL1 configured the status reads only the Redis cache, not Firestore.",
  ),
  "GET /api/auth/allegro": panel(),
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
