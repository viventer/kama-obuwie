# Bugs

Next ID: `B-058`. Add a title and a short description of the problem or desired outcome.

Only implement tasks explicitly requested by the owner. The 2026-12-11 review predates stage 5 of the refactor. Its paths are relative to `src/` and may have changed. Short `server/…` paths for offers refer to `src/modules/offers/`.

B23 and B24 are legacy references.

## Owner proposals

### B-056 — Dev stack preview can show stale code

On 2026-12-18 Turbopack in the app container compiled nothing after a source edit, so two page reloads showed the old code until the container was restarted (details in `docs/NOTES.md`, dev stack section). The owner requires the dev preview to always show the latest changes: if it happens again, find the cause and fix it, for example with a polling watcher or a restart hook, instead of restarting by hand.

## Owner-approved proposals

### B-021 — Allegro sync failures disappear from background actions

A failed listing request can look like a successful run with zero offers and remove the job.

<details>
<summary>Context and previous findings</summary>

The owner agreed on 2026-12-14 to address this F9 finding in the dedicated sync thread. The original reporter is undocumented. `getAllAllegroOffers` in `server/sync/allegroListing.ts` returns partial data. Only exceptions from `syncAllegroOffers` reach F9. Integration tests cannot trigger this without a mock. Only `store.test.ts` checks one entry and one increment per run. No F9 change expected. See B-048.

</details>

## Legacy entries pending review

### B-001 — Allegro imports can lose orders

A failed write can permanently skip an order or cancellation.

<details>
<summary>Context and previous findings</summary>

In `src/modules/orders/server/allegroOrders.ts`, `takeAllegroOrderEvents` advances the Redis cursor `allegro:lastEventId` before saving. Only `orders.importAllegroOrder` or `orders.updateAllegroOrder` gets logged. Consider advancing after the entire batch succeeds. Release the 300-second `allegro:orderImport:<id>` lock on failure so retries can run.

</details>

### B-002 — Concurrent orders can sell the last pair twice

Two checkouts can both pass the stock check before either reserves the pair.

<details>
<summary>Context and previous findings</summary>

The check in `src/modules/checkout/server/buildOrder.ts` precedes `saveStock` in `src/modules/offers/server/availability.ts`, which clamps stock to zero. Consider checking and decrementing in the order transaction. Agree on how to handle a P24 payment already in progress.

</details>

### B-003 — Duplicate size entries can exceed stock

Two lines for the same size pass separate stock checks even if their combined quantity is unavailable.

<details>
<summary>Context and previous findings</summary>

The cart normally merges lines, so risk is low. Check multiple tabs and direct API calls. Consider summing by `offerId` and size in `buildOrder`.

</details>

### B-004 — Cancellation leaves stock unchanged

Decide when a cancelled pair should return to stock and prevent double restocking.

<details>
<summary>Context and previous findings</summary>

Code review found that `changeOrderStatus` in `src/modules/orders/server/service.ts` and imported Allegro cancellations only adjust statistics. Only `finishRefund` restores stock. Confirm the intended behavior with the owner and check what Allegro restores.

</details>

### B-005 — One missing offer blocks the cart

A missing offer prevents availability checks for all other items and blocks checkout.

<details>
<summary>Context and previous findings</summary>

After manual deletion from the database, a 404 from `/api/offers/<id>` makes `fetchOffersData` throw in `src/modules/checkout/checkCartAvailability.ts`. The app does not delete offers. Consider flagging the item for removal and preserving other errors.

</details>

### B-006 — Delivery estimates fall on Sundays and holidays (B24)

The storefront miscalculates delivery around holidays and month boundaries.

<details>
<summary>Context and previous findings</summary>

Confirmed in `calculateShippingDays` in `src/modules/storefront/store.ts`. Before 13:00 on 2026-12-24 it returns Sunday, December 27. After 13:00 on 2025-04-30 it returns May 3, a holiday. Confirm whether Saturdays count, then consider iterating one day at a time.

</details>

### B-007 — Allegro labels can omit cash on delivery

A COD label can silently omit the amount to collect.

<details>
<summary>Context and previous findings</summary>

Check `payloads.ts` and `CreateAllegroLabelForm.tsx` when the service omits `cashOnDelivery.forceRequireIban`. The bank account also lacks `ownerName`. The form displays courier pickup but sends nothing without an explicit selection.

</details>

### B-008 — Second shipment can collect payment twice

A second label for the same order can charge the full amount again.

<details>
<summary>Context and previous findings</summary>

The label request does not check for an existing COD shipment.

</details>

### B-009 — Incorrect VAT on refund confirmations

For PLN 123 gross, the document shows PLN 28.29 VAT and PLN 94.71 net instead of PLN 23 and PLN 100.

<details>
<summary>Context and previous findings</summary>

The owner confirmed this on 2026-12-11. In `src/modules/returns/server/documents.ts`, `refundDocumentHtml` takes 23% of gross instead of 23/123. The document supplies the VAT reduction amount. Ask the accountant about previously issued documents.

</details>

### B-010 — Withdrawal form ignores quantity

Two pairs at PLN 100 each produce a total of PLN 100.

<details>
<summary>Context and previous findings</summary>

In `src/modules/returns/server/documents.ts`, `returnFormHtml` sums `price.amount` without multiplying by `quantity`. Confirm that Allegro specifies unit prices, as assumed by the returns list.

</details>

### B-011 — Revoked Allegro access still appears connected

The admin panel prevents reconnection after authorization is revoked.

<details>
<summary>Context and previous findings</summary>

In `src/integrations/allegro/auth.ts`, `getAllegroConnection` checks only for a stored `refreshToken`. The `/admin-auth/allegro-connect` page redirects to the panel. Consider a reconnect link in `AppSidebar` and allowing access with an existing token.

</details>

### B-012 — Older size offers may lack VAT settings

Check whether older sizes need the VAT invoice option and 23% rate.

<details>
<summary>Context and previous findings</summary>

New offers include both since F1 K1 (2026-12-16). Obtain explicit owner approval before any bulk update.

</details>

### B-013 — Availability edits can undo a sale

Saving one size can restore another pair sold while the form was open.

<details>
<summary>Context and previous findings</summary>

The form submits its entire initial snapshot. Since F1 K2, `setAvailability` in `src/modules/offers/server/edit-offer.ts` updates only submitted sizes. Consider sending just the changes.

</details>

### B-014 — Offer edits overwrite size-specific prices

Editing only a title can replace individual Allegro prices with the AL1 price.

<details>
<summary>Context and previous findings</summary>

The database retains stale `allegroIndividualPrices`. Consider using these prices in `editOffer` where present. Ask whether changing the AL1 price should clear overrides.

</details>

### B-015 — Google Merchant Center retains stale prices

Google can keep the initial DTC price after the storefront price changes.

<details>
<summary>Context and previous findings</summary>

Product rejection is a possible consequence. `changePrices` sends nothing and `editOffer` sends availability only. Consider a post-save update with warnings via `src/integrations/gmc/client.ts` and a one-time reconciliation.

</details>

### B-016 — Recreated children's offers retain two size parameters (B23)

Legacy children's offers may include both the old and new Allegro size fields.

<details>
<summary>Context and previous findings</summary>

In `server/allegro/legacyOffer.ts`, `removeDynamicSizeAndInsoleParameters` removes only `Rozmiar`. Then `buildLegacyOffer` adds it even for children, whose new products use `Rozmiar (new)`. No test covers this. Check the sandbox first.

</details>

### B-017 — Offer sync matches by signature instead of SKU

Models sharing a signature can inherit each other's sizes.

<details>
<summary>Context and previous findings</summary>

F1 review, 2026-12-15. The signature in `external.id` persists after first publication even if the brand or code changes (`server/publication/prepare.ts`). An incorrect code and matching color can cause collisions. Consider matching by SKU from `external.id` first in `server/sync/syncOffers.ts`.

</details>

### B-018 — Allegro half sizes do not decrement stock

An order for size 40.5 can leave the pair available for another sale.

<details>
<summary>Context and previous findings</summary>

Review on 2026-12-17 found that `parseExternalId` in `src/modules/offers/externalId.ts`, the `signature` replacement and `cleanOldExternalId` accept integers like `40` and ranges like `34-35` only. With `[SKUr40.5]`, `transformAllegroToOrder` in `src/modules/orders/server/allegroOrders.ts` misses the product and `syncOffersAvailabilityInternal` skips it. The owner has never sold half sizes, but `src/modules/catalog/sizingTables.ts` and the new listing flow allow them. Cover all three patterns and test before the first sale.

</details>

### B-019 — Sync clears stock on inactive offers

An offer still being published can lose all stock both locally and on Allegro.

<details>
<summary>Context and previous findings</summary>

In `server/sync/syncSizes.ts`, `syncAl1SizesForSignature` zeroes positive stock for `INACTIVE` and `ENDED`. Agree on eligible statuses in the dedicated sync thread.

</details>

### B-020 — Offer and GMC sync can stall after failure

An interrupted run can block new runs for seven days.

<details>
<summary>Context and previous findings</summary>

The worker records completion before publishing the next batch. In the sync thread consider publishing with `deduplicationId` before marking completion, tolerating duplicate execution and releasing `running` after 30 minutes of inactivity. Pass the actor instead of using `runAsSystem`, remove emoji logs and shared duplication. The summary always reports zero errors because `errorCount` never increases in `server/sync/syncOffers.ts`.

</details>

### B-022 — Failed offer activations go unnoticed

A size may remain unpublished without warning the seller.

<details>
<summary>Context and previous findings</summary>

Allegro returns 202 and `src/modules/offers/server/allegro/offers.ts` never checks the result. Consider a delayed F9 status check with failure reporting in background actions. See `docs/architecture.md`.

</details>

### B-023 — Allegro receives content before the product is saved

A failed Firestore write can leave photos, descriptions and parameters inconsistent across channels.

<details>
<summary>Context and previous findings</summary>

Consider saving first in `src/modules/offers/server/product-content.ts`, then reporting Allegro failures as warnings as in `edit-offer.ts`. Check `updatePublished`, which reads the old product.

</details>

### B-024 — Legacy drafts may store a literal brand placeholder

Check whether older drafts and products store the unbranded label instead of an empty brand.

<details>
<summary>Context and previous findings</summary>

Unverified code review on 2026-12-17. The previous toggle stored `bez marki`, which propagated to products, signatures and statistics. Check older production records only with permission. Correct affected entries manually. Storefront and GMC already hide the label in `footwearProduct.ts` and `ProductPage.tsx`.

</details>

### B-025 — Redis failures can assign an existing SKU

A lookup failure could publish a model to another model's offer.

<details>
<summary>Context and previous findings</summary>

Low likelihood. Deferred beyond F1 Q7 by the owner on 2026-12-14. `isSKUUsed` in `src/modules/catalog/server/skuInternal.ts` reports a free SKU on Redis errors. `insertOffer` in `server/store.ts` silently returns the existing offer ID. Consider refusing allocation when Redis is unavailable.

</details>

### B-026 — Loading screen remounts the page

A rejected save clears form input for offers, parameters, descriptions and photos.

<details>
<summary>Context and previous findings</summary>

F1 K1, 2026-12-16. `FullPageLoader` changes the component tree. Preserve the availability dialog's close-on-save behavior, which depends on remounting, and prevent interaction during saves.

</details>

### B-027 — Incorrect order times in the panel

Order times may appear one or two hours early.

<details>
<summary>Context and previous findings</summary>

Verified 2026-12-11. `OrderInfoDisplay.tsx` renders UTC on the server. The label page stays incorrect and order lists show hydration errors before browser correction. Set `timeZone: "Europe/Warsaw"`.

</details>

### B-028 — Image tables trigger hydration errors

Invalid table markup forces the browser to rebuild lists, slowing initial rendering.

<details>
<summary>Context and previous findings</summary>

Verified on 2026-12-11 and again in development on 2026-12-17 at `/admin-panel/offers`. In `src/components/admin/data-table/DataTableRowWithImage.tsx:63`, a row directly contains a `div` around cells. Console error only. Deferred until after deployment.

</details>

### B-029 — Clickable elements lack keyboard access

Make home page categories and the image gallery accessible by keyboard.

<details>
<summary>Context and previous findings</summary>

Consider a link in `ProductSeriesCategoriesList.tsx` and a button in `ImagesSliderContent.tsx`. Biome suppressions refer to the shared notes.

</details>

### B-030 — Size dialog ignores the first click

Verify whether customers must choose a size twice before adding the item to the cart.

<details>
<summary>Context and previous findings</summary>

Code review suggests `isInitialMount` discards the first `onSizeChange` in `src/modules/storefront/components/product/SelectSizeDialogContent.tsx`, although the list emits nothing on mount. Reproduce before removing the ref.

</details>

### B-031 — Discard button does nothing in offer editing

Sellers should be able to leave without saving.

<details>
<summary>Context and previous findings</summary>

The button in `src/modules/offers/components/forms/EditOfferForm.tsx` has no handler. Consider confirmation and navigation as in `EditProductParametersForm`, or removing the button.

</details>

### B-032 — Sales leave the search index stale

Sold-out products can appear available until another product or offer change, for up to 24 hours.

<details>
<summary>Context and previous findings</summary>

Consider calling `invalidateSearchIndex` from `saveStock` only when stock crosses zero in either direction.

</details>

## Agent proposals pending review

### B-033 — Unpaid orders block stock indefinitely

Checkout deducts stock before P24 payment, potentially ending an Allegro offer at zero. Abandoned orders have no panel view or automatic cancellation.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 1. Needs verification. The reviewer recommended prioritizing this item.

Location: `modules/checkout/server/buildOrder.ts:89`, `modules/orders/server/createOrder.ts:35`, `modules/offers/server/availability.ts:92-96`, `modules/orders/hooks/useOrderActions.ts:252`.

Original estimate: M, medium risk, immediate.

Consider listing unpaid orders with manual cancellation and stock restoration alongside B-004. Prevent duplicate restocking on refund and cancellation, and deduct stock again on resuming fulfillment. Consider automatic expiry after 24 hours later.

</details>

### B-034 — Allegro errors hide storefront orders

Opening new orders runs a sync. Any failure redirects to account connection, which can loop back to the panel after revoked access (B-011).

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 2. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `app/admin-panel/(sale)/orders/new/page.tsx:13-17`, `app/admin-panel/(sale)/returns/page.tsx:19-22`.

Original estimate: S, low risk, immediate.

Show stored orders with a sync warning. Returns depend entirely on Allegro and should show an error instead of redirecting.

</details>

### B-035 — Failed payment startup leaves checkout empty

The cart clears before P24 starts. Except for 409, failures leave a transient message and an empty cart even though the order exists and stock was deducted. Retrying can duplicate the order.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 3. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `modules/checkout/components/CheckoutForms.tsx:179` and `212-225`.

Original estimate: S, low risk, immediate.

Consider redirecting to `/order/details/{id}` for payment retry.

</details>

### B-036 — Checkout silently disables the order button

Step two hides validation failures. Postal code 32700 blocks checkout, names and streets require three characters, and pasted +48 numbers are truncated to nine characters. Phone fields lack autocomplete and numeric keyboard hints.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 4. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `modules/checkout/components/order/OrderSummary.tsx:40-76` and `107`, `modules/checkout/schemas.ts:21-51`, `modules/checkout/components/FirstStepForm.tsx:86`.

Original estimate: S, low risk, immediate.

Consider validating on click, focusing the first invalid field, accepting two characters, stripping +48 and spaces, and adding `autoComplete` and `inputMode`.

</details>

### B-037 — Checkout can charge a different price from the cart

The cart stores the original price but P24 or the courier collects the current server price without checking the difference. The displayed total also omits PLN 9.99 shipping.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 5. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `modules/checkout/server/buildOrder.ts:42`, `modules/checkout/components/order/OrderSummary.tsx:24-35`, `modules/checkout/components/shopping-cart/ShoppingCartPage.tsx:125-150`.

Original estimate: S–M, low risk, immediate.

First fix `totalToPay`, calculated only once and often before cart loading. Refresh prices with availability data and reject mismatched totals with a price change message.

</details>

### B-038 — New products and price changes reach listings late

Offer writes refresh only the product page. Listings can remain stale for 24 hours and the home page until sync or deployment. Content edits miss even the product page and category changes refresh nothing.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 6. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `modules/offers/server/store.ts:38-54`, `modules/catalog/server/service.ts:47-61` and `92-119`. Only listing refresh call: `modules/offers/server/sync/syncOffers.ts:187`.

Original estimate: S, low risk, immediate.

Consider calling `revalidateStorefrontListings` and `revalidateProductPage` on these writes.

</details>

### B-039 — Customers receive outdated tracking numbers

New numbers are appended, but email and order details use the first one even after another label is created.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 7. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `modules/orders/emailData.ts:31`, `modules/checkout/components/order/OrderDeliveryDetails.tsx:16`, written in `modules/shipping/server/service.ts:405`.

Original estimate: S, low risk, immediate.

Use the latest number or show all shipments.

</details>

### B-040 — Allegro buyers see incorrect payment and tracking information

Shipment and cancellation emails link to a page showing P24 for all non-COD orders, including paid Allegro purchases. Cancelled unpaid orders offer a retry that always fails. Tracking always points to InPost, sometimes with `number=null`.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 8. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `app/(store)/order/details/[orderId]/page.tsx:42`, `modules/checkout/components/order/OrderTransactionDetails.tsx:94`, `modules/orders/emails/order/OrderStatusAndPayment.tsx:16-21`, `modules/checkout/components/order/OrderDeliveryDetails.tsx:31` and `54-57`.

Original estimate: S, low risk, immediate.

Limit the section to `P24`, retry to `UNPAID`, and InPost links to InPost shipments with a number.

</details>

### B-041 — Order pages and emails promise incorrect delivery dates

A relative estimate based on order creation can still promise next-day delivery in an email sent three days later. UTC formatting shifts the time and 13:00 cutoff by one or two hours.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 9. Needs verification.

Location: `modules/orders/emailData.ts:20`, `modules/checkout/components/order/OrderInfo.tsx:12` and `39`, `modules/orders/emails/order/OrderAdditionalInfo.tsx:22`, `modules/storefront/store.ts:178-209`.

Original estimate: S, low risk, with B-006.

Use an absolute date and `Europe/Warsaw`. Omit the estimate in shipment emails. Coordinate with B-006.

</details>

### B-042 — Unsupported COD orders for parcel lockers

Switching from courier COD to a locker hides the selected payment method but leaves it active. The server accepts the combination.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 10. Confirmed in code.

Location: `modules/checkout/components/PaymentMethodSelector.tsx:19-23`, `modules/checkout/schemas.ts:69-80`.

Original estimate: S, low risk, immediate.

Clear payment selection on delivery changes and reject the combination in the schema.

</details>

### B-043 — Adding a storefront shipment opens a 404

The dialog always opens the Allegro form, which requires `allegroId`. Staff cannot add a second storefront parcel.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 11. Confirmed in code. The reviewer recommended prioritizing this item.

Location: `modules/orders/components/ShipmentsDialogContent.tsx:20`, `app/admin-panel/(sale)/orders/allegro/create-label/[orderId]/page.tsx:29`.

Original estimate: S, low risk, immediate.

Route by sales channel as in `ordersColumns.tsx:60-66`.

</details>

### B-044 — Cancellation hides paid P24 refunds

The panel checks only Allegro payments and can tell staff there is nothing to refund, risking a missed payment.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 13. Confirmed in code.

Location: `modules/orders/hooks/useOrderActions.ts:49-56`.

Original estimate: S, low risk, immediate.

For completed P24 payments, direct staff to refund through P24 even before integrated refunds are available.

</details>

### B-045 — Locker selector errors trap mobile users

If the map token fails to load, the full-screen error has no close button. Customers must reload.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 14. Needs verification.

Location: `modules/checkout/components/InPostSelector.tsx:162-186`.

Original estimate: S, low risk, immediate.

Keep close and retry actions available.

</details>

### B-046 — Missing storefront prices fail only at checkout

The product page falls back to Allegro pricing, then checkout fails with a generic error. The existence of affected offers is unverified.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 18. Needs verification.

Location: `modules/storefront/components/product/ProductPage.tsx:230-234`, `buildOrder.ts:38`.

Original estimate: S, low risk, stage 5.

Check data first. Consider hiding offers without a DTC price.

</details>

### B-047 — Sync can reverse storefront sales

A batch of 200 offers writes back entire snapshots from the start of the batch. A concurrent sale can be overwritten and the pair sold again.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 19. Needs verification.

Location: `modules/offers/server/sync/syncOffers.ts:133`, `syncSizes.ts:47` and `177`, `syncOffersHelpers.ts:46-63`.

Original estimate: M, medium risk, sync thread.

In the dedicated sync thread, consider updating only the affected size and reading current stock immediately before writing.

</details>

### B-048 — Partial Allegro listings count as complete

A failed page fetch skips all remaining offers but reports success.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 20. Needs verification.

Location: `modules/offers/server/sync/allegroListing.ts:24-30`.

Original estimate: S, low risk, sync thread.

Fail the sync job visibly. Coordinate with B-021.

</details>

### B-049 — Transient network errors sign staff out

Any token refresh failure deletes the session.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 24. Needs verification.

Location: `server/auth/actor.ts:94-97`.

Original estimate: S, low risk, stage 5.

Only clear the session when Firebase rejects the token. Run authentication tests.

</details>

### B-050 — One invalid Allegro category breaks the list

Other categories should remain accessible if one row fails.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 25. Needs verification.

Location: `modules/catalog/server/queries.ts:114-121`, `modules/catalog/server/allegroCategories.ts:83-91`.

Original estimate: S, low risk, stage 5.

Show an error on the affected row only.

</details>

### B-051 — Merged variant groups have one-way links

Only the second offer joins the group, leaving its previous links behind.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 26. Needs verification.

Location: `modules/offers/server/edit-offer.ts:109-120`.

Original estimate: S, low risk, stage 5.

Merge both sets of related offers.

</details>

### B-052 — Deleting a raw photo can overwrite concurrent edits

The operation saves an entire product loaded before the other change.

<details>
<summary>Context and previous findings</summary>

Review of 2026-12-11, item 27. Needs verification.

Location: `modules/catalog/server/files.ts:46-54`.

Original estimate: S, low risk, stage 5.

Consider updating only `rawPhotos`.

</details>

### B-053 — Cancelled Allegro orders may arrive as new

Check whether orders cancelled before first import reduce stock and appear as new.

<details>
<summary>Context and previous findings</summary>

Unconfirmed on 2026-12-11. Initial import in `modules/orders/server/allegroOrders.ts:299` copies `fulfillment` without checking `CANCELLED`, unlike the update at line 334. Inspect Allegro's `fulfillment.status` for this case.

</details>

### B-054 — Zero-stock sizes may be published on Allegro

Check whether sizes added from a sizing table can be listed with no stock.

<details>
<summary>Context and previous findings</summary>

Unconfirmed on 2026-12-11. Verify `updateSizeOffers` in the sandbox.

</details>

### B-055 — Cached product pages may show outdated delivery estimates

The time-dependent estimate can remain cached for 24 hours.

<details>
<summary>Context and previous findings</summary>

Unconfirmed on 2026-12-11. Compare the same page before and after 13:00.

</details>

### B-057 — Store cookie banner covers panel controls

The storefront cookie banner comes from `src/app/layout.tsx`, so it also opens in the admin panel and covers sticky bars, for example „Zapisz” in „Zasady AI”, until someone answers it.
