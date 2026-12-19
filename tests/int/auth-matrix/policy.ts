/**
 * The server actions and API routes that are NOT behind `panel.access`. Every other action and route that
 * discovery finds must refuse without a session and for UNVERIFIED, so a new endpoint is checked without an entry here.
 * Action key: path without `src/`, e.g. `modules/<module>/actions.ts#export`. Route key: `METHOD /api/...`
 * (dynamic segments in brackets).
 *
 * PUBLIC: open to guests. SESSION: needs a valid session or one-time state, checked before any work.
 * QSTASH: needs a valid QStash signature.
 */
export type Access = "PUBLIC" | "SESSION" | "QSTASH";

export const policy: Record<string, Access> = {
  "POST /api/orders": "PUBLIC", // guest checkout
  "POST /api/p24/register": "PUBLIC", // the amount comes from the order
  "POST /api/p24/status": "PUBLIC", // P24 webhook, checked by its signature
  "POST /api/p24/refund": "PUBLIC", // P24 webhook, checked by its signature
  // The store return form (F8). Rate limited; without the InPost keys 404.
  "POST /api/returns/order": "PUBLIC", // the order number with the e-mail is the proof
  "POST /api/returns/link": "PUBLIC", // always the same answer
  "POST /api/returns/link/open": "PUBLIC", // the one-time token is the proof
  "POST /api/returns": "PUBLIC", // the service takes only orders of the guest session
  "GET /api/offers/[id]": "PUBLIC", // stock and prices for the storefront, no other fields
  "GET /api/store/search": "PUBLIC",
  "GET /api/inpost/geowidget/token": "PUBLIC",
  "POST /api/auth/login": "PUBLIC",
  "POST /api/auth/logout": "PUBLIC",
  // Without a valid one-time state 401, before the code is exchanged.
  "GET /api/auth/allegro/callback": "SESSION",
  "POST /api/sync/allegro-offers": "QSTASH",
  "POST /api/sync/allegro-offers/worker": "QSTASH",
  "POST /api/sync/allegro-orders": "QSTASH",
  "POST /api/sync/gmc/availability": "QSTASH",
  "POST /api/sync/gmc/availability/worker": "QSTASH",
  "POST /api/jobs/background-actions": "QSTASH",
  "POST /api/jobs/promotions-refresh": "QSTASH",
  "POST /api/jobs/quantity-discounts": "QSTASH",
  "POST /api/jobs/ai-proposals": "QSTASH",
  "POST /api/jobs/returns-refresh": "QSTASH",
};
