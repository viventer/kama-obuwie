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
    "modules/orders/actions.ts#getRefundDocumentUrlAction",
    "modules/orders/actions.ts#markInvoiceAddedAction",
    "modules/orders/actions.ts#markMessageReadAction",
    "modules/offers/actions.ts#createOfferDraftAction",
    "modules/offers/actions.ts#postOfferAction",
    "modules/offers/actions.ts#editOfferAction",
    "modules/offers/actions.ts#setAvailabilityAction",
    "modules/offers/actions.ts#changeAvailabilityAction",
    "modules/offers/actions.ts#changePricesAction",
    "modules/offers/actions.ts#connectOffersAction",
    "modules/offers/actions.ts#disconnectOfferAction",
    "modules/offers/actions.ts#addToMerchantCenterAction",
    "modules/offers/actions.ts#resetLegacyMerchantCenterFlagsAction",
    "modules/offers/actions.ts#saveProductPhotosAction",
    "modules/offers/actions.ts#saveProductDescriptionAction",
    "modules/offers/actions.ts#saveProductParametersAction",
    "modules/offers/actions.ts#startAllegroSyncAction",
    "modules/offers/actions.ts#getAllegroSyncStatusAction",
    "modules/catalog/server/allegroCategories.ts#getAllegroCategories",
    "modules/shipping/server/allegroShipments.ts#requestPickup",
    "modules/shipping/server/allegroShipments.ts#getCreatePickupStatus",
    "modules/catalog/server/files.ts#uploadImageToStorage",
    "modules/catalog/server/files.ts#deleteImageFromStorage",
    "modules/catalog/server/files.ts#deleteRawPhoto",
    "modules/catalog/server/files.ts#deleteUnusedPhotosFromStorage",
    "modules/orders/server/orders.ts#getOrderByAllegroId",
    "modules/catalog/server/SKU.ts#generateUniqueSKU",
    "modules/catalog/server/categories.ts#updateCategory",
    "modules/catalog/server/sizingTables.ts#updateSizingTable",
    "modules/stats/server/allegroCustomers.ts#generateAllegroCustomersCsv",
    "modules/returns/server/refunds.ts#createAllegroRefund",
    "modules/catalog/server/files.ts#uploadImagesToStorage",
    "modules/catalog/server/files.ts#getSignedUrl",
    "modules/catalog/server/files.ts#makeFilePublic",
    "modules/shipping/server/inpostShipments.ts#createInpostShipment",
    "modules/shipping/server/inpostShipments.ts#getInpostShipmentData",
    "modules/shipping/server/inpostShipments.ts#getInpostShipmentLabel",
    "modules/catalog/server/categories.ts#createCategory",
    "modules/catalog/server/products.ts#createProduct",
    "modules/catalog/server/products.ts#updateProduct",
    "modules/catalog/server/sizingTables.ts#createSizingTable",
    "modules/stats/server/dashboard.ts#getSalesDaily",
    "modules/stats/server/dashboard.ts#getOrderStatusCounts",
    "modules/stats/server/dashboard.ts#getProductStageCounts",
    "modules/stats/server/dashboard.ts#getReturnsStatusCounts",
  ]),
  ...fill(panel("B15"), [
    "modules/catalog/server/allegroCategories.ts#getAllegroCategoryById",
    "modules/returns/server/returns.ts#getAllegroReturns",
    "modules/shipping/server/allegroShipments.ts#getAllegroDeliveryServices",
    "modules/shipping/server/allegroShipments.ts#createAllegroShipment",
    "modules/shipping/server/allegroShipments.ts#getShipmentStatus",
    "modules/shipping/server/allegroShipments.ts#getShipmentLabel",
    "modules/shipping/server/allegroShipments.ts#getShipmentDetails",
    "modules/shipping/server/allegroShipments.ts#getPickupProposals",
    "modules/checkout/server/p24.ts#registerTransaction",
    "modules/checkout/server/p24.ts#verifyTransaction",
    "modules/catalog/server/SKU.ts#generateUniqueSKUs",
    "modules/catalog/server/SKU.ts#addSKUsToUsed",
    "modules/catalog/server/SKU.ts#getUsedSKUsCount",
    "modules/catalog/server/SKU.ts#clearAllUsedSKUs",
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
    "POST /api/allegro/orders/refunds",
    "PUT /api/allegro/orders/status/[id]",
    "GET /api/allegro/parameters/[categoryId]",
    "GET /api/allegro/parameters/shoeColors",
    "POST /api/allegro/returns/return-form",
    "GET /api/allegro/returns",
    "GET /api/allegro/shipment-management/delivery-services",
    "POST /api/allegro/shipment-management/label",
    "POST /api/allegro/shipment-management/pickup",
    "GET /api/allegro/sizing-tables/[id]",
    "PUT /api/allegro/sizing-tables/[id]",
    "GET /api/allegro/sizing-tables",
    "POST /api/allegro/sizing-tables",
    "GET /api/inpost/shipment/label/[shipmentId]",
    "POST /api/inpost/shipment",
    "PATCH /api/orders/[id]",
    "POST /api/orders/refund-document",
    "GET /api/orders/shipment-management/label/[id]",
  ]),
  "GET /api/allegro/status": panel(),
  "GET /api/auth/allegro": panel(),
  "POST /api/orders": pub("Guest checkout."),
  "POST /api/p24/register": pub(
    "Payment registration; the amount comes from the order.",
  ),
  "POST /api/p24/status": pub("P24 webhook."),
  "GET /api/offers/[id]": pub(
    "Stock and prices for the storefront, no other fields.",
  ),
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
