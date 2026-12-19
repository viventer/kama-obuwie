# Improvements to existing features

Next ID: `U-021`. Add a title and a short description of the problem or desired outcome.

Only implement tasks explicitly requested by the owner. The 2026-12-11 review predates stage 5 of the refactor. Its paths are relative to `src/` and may have changed. Short `server/…` paths for offers refer to `src/modules/offers/`.

<details>
<summary>Scope and recommendations of the 2026-12-11 review</summary>

The reviewer advised against standalone work to split 400–470 line files, adjust module imports or change cached single Firestore reads on product pages. Revisit only alongside relevant changes.

The review covered server code for orders, checkout, returns, shipping, offers, catalog and authentication except `legacyProduct.ts`, `sizingTableSyncHelpers.ts`, `returns/server/documents.ts` and `search/buildDocs.ts`. It also covered API routes, integrations, cart, checkout and order screens. Product and offer forms, filters, search, home page, dashboard, information pages, scripts and most tests received little or no review. Knip was not run.

The reviewer found no missing access checks in the actions or routes examined. P24 payment confirmation, duplicate Allegro refund prevention and shipment creation appeared correct on inspection.

</details>

## Owner proposals

### U-001 — Remove duplicate photos before editing an offer

When listing a product, I want an option to remove duplicate uploads automatically before editing the photos. Keep one copy of each photo.

## Owner-approved proposals

## Legacy entries pending review

### U-002 — Use one shopping cart state

Keep the storefront and checkout in sync.

<details>
<summary>Context and previous findings</summary>

`CheckoutForms`, `DeliveryMethodSelector` and `OrderSummary` use the `useShoppingCart` hook in `src/modules/checkout/hooks/useShoppingCart.ts`. Other pages use `ShoppingCartProvider`. Only `localStorage` links the copies. Consider retaining the provider. Test the entire purchase because the hook clears storage immediately and the provider uses an effect.

</details>

### U-003 — Support multiple partial refunds

Revisit this if switching to Sales Center for subsequent refunds becomes inconvenient.

<details>
<summary>Context and previous findings</summary>

After one refund, `getRefundMethod` in `src/modules/returns/refund-method.ts` refuses another. Changing this needs a refund list instead of one `refund` and a different `refundAttempts` ID. On 2026-12-14 the owner accepted this F10 limitation for launch, including claims following a missing-size refund.

</details>

### U-004 — Retire legacy brand conversion

Simplify brand handling once older products have been corrected.

<details>
<summary>Context and previous findings</summary>

Production verification on 2026-12-16 found published products still using `inna`, which Allegro no longer recognizes. Keep conversion to `bez marki` in `formatAllegroProductParameters` in `src/modules/offers/server/allegro/parameters.ts` until then.

</details>

### U-005 — Simplify cancellation of promotion requests

Remove the F7 workaround while preserving safeguards for paid requests.

<details>
<summary>Context and previous findings</summary>

Since F1 K1 on 2026-12-15, `allegroRequest` honors `signal` even while waiting for a token. Review the separate token race in `src/modules/promotions/server/enable-highlight.ts`. Keep the remaining-time check to avoid interrupting paid requests midway.

</details>

### U-006 — Add a panel error page

Give staff a clear message and retry option when data cannot load.

<details>
<summary>Context and previous findings</summary>

Only `src/app/(store)/error.tsx` exists. Consider `src/app/admin-panel/error.tsx` and `src/app/global-error.tsx` to replace the default Next.js error screen.

</details>

### U-007 — Align refund refusal messages

The order table and submitted form should explain the same refusal consistently.

<details>
<summary>Context and previous findings</summary>

The owner must approve changes to panel wording.

</details>

### U-008 — Standardize photo upload and deletion actions

Handle input validation and errors consistently for both operations.

<details>
<summary>Context and previous findings</summary>

In `src/modules/catalog/actions.ts`, `uploadImageToStorage` and `deleteImageFromStorage` check sessions but skip input validation and throw errors. Consider moving them and their forms to `createAction`. Internal cleanup only.

</details>

## Agent proposals pending review

### U-009 — Confirm order rejection

One menu click cancels an order and immediately sends an irreversible customer email.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 12. Confirmed in code.

Location: `modules/orders/hooks/useOrderActions.ts:115-120`.

Original estimate: S, low risk, immediate.

Consider the existing confirmation dialog.

</details>

### U-010 — Reduce checkout delays caused by Google and Allegro

After saving, the server waits sequentially for both services per item with 60-second timeouts per call. A timeout can prompt a retry that creates a second order.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 15. Needs verification.

Location: `modules/checkout/server/service.ts:36`, `modules/offers/server/availability.ts:45-51` and `71-89`, `integrations/gmc/client.ts:15`.

Original estimate: S–M, medium risk, stage 5.

Consider five-second timeouts and a random cart key to prevent duplicate writes. Surface missed Allegro stock updates. Defer queuing until background jobs are available.

</details>

### U-011 — Avoid asking for the payment method twice

A customer choosing BLIK in the store must select it again in P24.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 16. Needs verification.

Location: `modules/checkout/schemas.ts:9`, `integrations/p24/client.ts:42-74`.

Original estimate: S, low risk, stage 5.

Consider a single online payment option covering BLIK, transfer and card. Forwarding the method to P24 adds complexity for little benefit.

</details>

### U-012 — Allow cart corrections when stock drops

Customers must remove and re-add a line to reduce two pairs to one. Missing sizes still appear available and checkout fails without identifying the item.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 17. Needs verification.

Location: `modules/checkout/components/shopping-cart/ShoppingCartItem.tsx:118`, `modules/checkout/checkCartAvailability.ts:80`.

Original estimate: S, low risk, immediate.

Keep quantity editing available and treat missing sizes as zero stock. Coordinate with B-005.

</details>

### U-013 — Improve product and listing metadata

Products share a generic title, listings lack individual titles, and unbranded products lack a visible name heading. No sitemap or robots file was found.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 21. Needs verification.

Location: `app/(store)/product/[id]/page.tsx:22-26`, `modules/storefront/components/product/ProductPage.tsx:350`, missing `app/sitemap.ts` and `app/robots.ts`.

Original estimate: S–M, low risk, stage 5.

Use brand, category and color for titles and descriptions. Add a sitemap and always render a heading. The review rated this especially valuable for a low-traffic store.

</details>

### U-014 — Reduce unused Firebase code in the storefront

Analytics also loads database, authentication and storage code. The reviewed home page bundle included a 286 KB uncompressed file.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 22. Needs verification.

Location: `lib/firebase-client.ts:1-38`.

Original estimate: S, low risk, stage 5.

Isolate analytics and remove unused `db` and `storage` imports. Verify panel sign-in.

</details>

### U-015 — Serve smaller thumbnails

A 300 px thumbnail downloads the original photo.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 23. Needs verification.

Location: `next.config.ts:9` (repository root).

Original estimate: M, medium risk, stage 5.

Measure actual file sizes first. If large, consider creating thumbnails on upload. Next.js optimization would increase Cloud Run load where memory is already a concern.

</details>

### U-016 — Expire temporary photo archives

The ZIP deletion date is metadata only. Application code never removes the file.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 28. Needs verification.

Location: `modules/catalog/server/files.ts:104-109`.

Original estimate: S, low risk, stage 5.

Check for an existing Google Cloud lifecycle rule before considering deletion under `temp-downloads/` after one day.

</details>

### U-017 — Limit public offer data

The public offer response includes prices for every channel and Allegro offer IDs.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 29. Needs verification.

Location: `/api/offers/[id]` (`getPublicOffer`) and data passed to `ProductPage.tsx`.

Original estimate: S, low risk, stage 5.

Consider returning only the DTC price, availability and fields needed for the cart.

</details>

### U-018 — Review remaining refactor cleanup

Check which stage 5 cleanup items still apply.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 30. Needs verification.

The review rated each item small and low risk. Check hardcoded ngrok links in four `modules/orders/emails/order/` templates, commented code in `CheckoutForms.tsx:152-166`, `AppSidebar` and `OrdersDataTable.tsx:144`, and unfinished order table copy. Check duplicate status notifications in `useOrderActions.ts:99` and `155`, repeated `view_cart` events in `ShoppingCartPage.tsx:66-94`, and remaining `any` uses in `server/helpers.ts` and `InPostSelector.tsx:16` (127 Biome warnings at review time). Verify Upstash schedules before removing apparently unused `/api/sync/allegro-offers` and `/api/sync/gmc/availability` routes that the app appears to bypass.

</details>

### U-019 — Polish label of the sheet close button

Screen readers announce „Close” in every side sheet (`src/components/ui/sheet.tsx`). It should be „Zamknij”.

### U-020 — Count the style rules in the photo cost reservation

The reservation of 0.20 USD per image does not count the rules from „Ustawienia › Zasady AI”. A full field of 6000 characters adds about 0.0085 USD. Check it against the real cost of F5 photos on production before changing anything.
