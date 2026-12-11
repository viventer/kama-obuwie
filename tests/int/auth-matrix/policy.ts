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
    "modules/shipping/actions.ts#createInpostShipmentAction",
    "modules/shipping/actions.ts#createAllegroShipmentAction",
    "modules/shipping/actions.ts#requestPickupAction",
    "modules/shipping/actions.ts#getLabelUrlAction",
    "modules/orders/actions.ts#getOrderAction",
    "modules/orders/actions.ts#markInvoiceAddedAction",
    "modules/orders/actions.ts#markMessageReadAction",
    "modules/offers/actions.ts#createOfferDraftAction",
    "modules/offers/actions.ts#postOfferAction",
    "modules/offers/actions.ts#editOfferAction",
    "modules/offers/actions.ts#setAvailabilityAction",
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
    "modules/stats/actions.ts#downloadAllegroCustomersAction",
    "modules/returns/actions.ts#refundAllegroPaymentAction",
    "modules/returns/actions.ts#recordTransferRefundAction",
    "modules/returns/actions.ts#createReturnFormAction",
    "modules/returns/actions.ts#getRefundDocumentLinkAction",
    "modules/returns/actions.ts#hasAllegroReturnAction",
  ]),

  ...fill(panel(), [
    "PATCH /api/products/[id]",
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
