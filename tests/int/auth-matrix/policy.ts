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
    "modules/orders/actions.ts#changeOrderStatusAction",
    "modules/orders/actions.ts#getOrderAction",
    "modules/orders/actions.ts#markInvoiceAddedAction",
    "modules/orders/actions.ts#markMessageReadAction",
    "modules/offers/server/allegro/offers.ts#editAllegroOffer",
    "modules/offers/server/allegro/offers.ts#getAllegroOffer",
    "modules/offers/server/sync/syncGMCAvailability.ts#syncGMCAvailability",
    "modules/offers/server/sync/syncOffers.ts#syncAllegroOffers",
    "modules/catalog/server/allegroCategories.ts#getAllegroCategories",
    "modules/offers/server/allegro/offers.ts#postAllegroOffer",
    "modules/offers/server/allegro/offers.ts#formatAllegroProductParameters",
    "modules/shipping/server/allegroShipments.ts#requestPickup",
    "modules/shipping/server/allegroShipments.ts#getCreatePickupStatus",
    "modules/offers/server/sync/syncOffersBackground.ts#triggerAllegroSync",
    "modules/offers/server/sync/syncOffersBackground.ts#getAllegroSyncStatus",
    "modules/catalog/server/files.ts#uploadImageToStorage",
    "modules/catalog/server/files.ts#deleteImageFromStorage",
    "modules/catalog/server/files.ts#deleteRawPhoto",
    "modules/catalog/server/files.ts#deleteUnusedPhotosFromStorage",
    "modules/offers/server/offers.ts#syncOffersAvailability",
    "modules/catalog/server/SKU.ts#generateUniqueSKU",
    "modules/catalog/server/categories.ts#updateCategory",
    "modules/catalog/server/sizingTables.ts#updateSizingTable",
    "modules/stats/server/allegroCustomers.ts#generateAllegroCustomersCsv",
    "modules/offers/server/merchantCenter/manageProducts.ts#resetLegacyOffersMerchantCenterFlags",
    "modules/returns/actions.ts#refundAllegroPaymentAction",
    "modules/returns/actions.ts#recordTransferRefundAction",
    "modules/returns/actions.ts#createReturnFormAction",
    "modules/returns/actions.ts#getRefundDocumentLinkAction",
    "modules/returns/actions.ts#hasAllegroReturnAction",
    "modules/offers/server/allegro/sizingTables.ts#createAllegroSizingTable",
    "modules/offers/server/allegro/sizingTables.ts#updateAllegroSizingTable",
    "modules/offers/server/sync/syncGMCAvailability.ts#triggerGMCSync",
    "modules/offers/server/sync/syncOffers.ts#getAllAllegroOffers",
    "modules/catalog/server/files.ts#uploadImagesToStorage",
    "modules/catalog/server/files.ts#getSignedUrl",
    "modules/catalog/server/files.ts#makeFilePublic",
    "modules/shipping/server/inpostShipments.ts#createInpostShipment",
    "modules/shipping/server/inpostShipments.ts#getInpostShipmentData",
    "modules/shipping/server/inpostShipments.ts#getInpostShipmentLabel",
    "modules/offers/server/offers.ts#createOffer",
    "modules/offers/server/offers.ts#updateOffer",
    "modules/catalog/server/categories.ts#createCategory",
    "modules/catalog/server/products.ts#createProduct",
    "modules/catalog/server/products.ts#updateProduct",
    "modules/catalog/server/sizingTables.ts#createSizingTable",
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
    "modules/catalog/server/allegroCategories.ts#getAllegroCategoryById",
    "modules/offers/server/allegro/offers.ts#convertToAllegroDescription",
    "modules/offers/server/allegro/offers.ts#postIndividualAllegroOffer",
    "modules/offers/server/allegro/offers.ts#postIndividualAllegroOfferFromLegacy",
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
    "modules/catalog/server/SKU.ts#generateUniqueSKUs",
    "modules/catalog/server/SKU.ts#addSKUsToUsed",
    "modules/catalog/server/SKU.ts#getUsedSKUsCount",
    "modules/catalog/server/SKU.ts#clearAllUsedSKUs",
  ]),
  ...fill(panel("B15", "GMC registration without a session."), [
    "integrations/gmc/auth.ts#registerGcpWithMerchant",
    "integrations/gmc/auth.ts#getExistingGcpRegistration",
    "modules/offers/server/merchantCenter/manageProducts.ts#insertGoogleMerchantProduct",
    "modules/offers/server/merchantCenter/manageProducts.ts#updateGoogleMerchantProductAvailability",
    "modules/offers/server/merchantCenter/manageProducts.ts#insertProductsToGoogleMerchantCenter",
    "modules/offers/server/merchantCenter/manageProducts.ts#convertOfferToMerchantCenterProducts",
  ]),
  "modules/catalog/server/files.ts#getImageUrl": pub(
    "Explicitly public file URL, no I/O, no secrets.",
  ),
  "modules/catalog/server/files.ts#getImagesUrls": pub(
    "Explicitly public file URL, no I/O, no secrets.",
  ),
  "modules/catalog/server/products.ts#getProductsListingData": pub(
    "Storefront listing.",
  ),
  "modules/storefront/server/getStoreProductPageData.ts#getStoreProductPageData":
    pub("Storefront product page."),
  "modules/storefront/server/searchProducts.ts#searchProducts":
    pub("Storefront search."),

  ...fill(panel(), [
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
    "GET /api/allegro/parameters/[categoryId]",
    "GET /api/allegro/parameters/shoeColors",
    "GET /api/allegro/responsible-producers",
    "GET /api/allegro/return-policies",
    "GET /api/allegro/shipment-management/delivery-services",
    "POST /api/allegro/shipment-management/label",
    "POST /api/allegro/shipment-management/pickup",
    "GET /api/allegro/shipping-rates",
    "GET /api/allegro/sizing-tables/[id]",
    "PUT /api/allegro/sizing-tables/[id]",
    "GET /api/allegro/sizing-tables",
    "POST /api/allegro/sizing-tables",
    "GET /api/allegro/warranties",
    "GET /api/inpost/shipment/label/[shipmentId]",
    "POST /api/inpost/shipment",
    "POST /api/merchant-center/offer/[id]",
    "PATCH /api/merchant-center/offer/[id]",
    "PATCH /api/offers/[id]",
    "DELETE /api/offers/[id]",
    "POST /api/offers",
    "GET /api/offers",
    "PATCH /api/orders/[id]",
    "GET /api/orders/shipment-management/label/[id]",
    "GET /api/sync/allegro-offers/status",
  ]),
  "GET /api/allegro/status": panel(),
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
  "GET /api/auth/allegro/callback": entry(
    "SESSION",
    undefined,
    "Without a valid one-time state 401, before the code is exchanged.",
  ),
  ...fill(entry("QSTASH"), [
    "POST /api/sync/allegro-offers",
    "POST /api/sync/allegro-offers/worker",
    "POST /api/sync/allegro-orders",
    "POST /api/sync/gmc/availability",
    "POST /api/sync/gmc/availability/worker",
  ]),
};
