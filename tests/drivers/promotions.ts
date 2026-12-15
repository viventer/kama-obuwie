import { POST as promotionsRefreshJob } from "@/app/api/jobs/promotions-refresh/route";
import type { PromotionHighlight } from "@/modules/promotions/schemas";
import { getPromotionView } from "@/modules/promotions/server/queries";
import { refreshPromotions } from "@/modules/promotions/server/service";
import type { Actor } from "@/server/auth/permissions";
import { adminDB } from "@/server/firebase";
import { buildCategory } from "../fixtures/category";
import { buildOffer } from "../fixtures/offer";
import { buildProduct } from "../fixtures/product";
import { seedCategory, seedOffer, seedProduct } from "../fixtures/seed";
import { signedQstashRequest } from "../support/qstash";
import { callRouteWithRequest, type RouteHandler } from "../support/route";
import { fake } from "./fakeServices";

const DAY_MS = 86_400_000;
export const system: Actor = { kind: "system", name: "qstash" };

/** A moment `days` days before now, as Allegro writes times. */
export const daysAgo = (days: number): string =>
  new Date(Date.now() - days * DAY_MS).toISOString();
export const daysAhead = (days: number): string => daysAgo(-days);

export const refresh = (runId?: string) => refreshPromotions(system, runId);
export const readView = () => getPromotionView(system);

/** The job as QStash calls it. Returns the status and the answer. */
export async function callRefreshJob(
  body: { runId?: string } = {},
  delivery?: { messageId: string; retried: number },
) {
  const res = await callRouteWithRequest(
    promotionsRefreshJob as RouteHandler,
    signedQstashRequest(
      "http://localhost:3000/api/jobs/promotions-refresh",
      body,
      undefined,
      delivery,
    ),
  );
  return {
    status: res.status,
    body: await res.json<Record<string, unknown>>(),
  };
}

export type SeededColour = { colourId: string; productId: string };

/**
 * One colour of a model, with an active Allegro offer for each size that has `pairs` (the offers of Allegro are kept in
 * the fake). Pass `productId` of an earlier colour for another colour of the same model.
 */
export async function seedShoeColour(input: {
  code: string;
  colour: string;
  productId?: string;
  category?: { name: string; rootCategory: "obuwie męskie" | "obuwie damskie" };
  createdAt?: string;
  /** size → Allegro offer id and numbers. `pairs: 0` is a size without an active offer. */
  sizes: Record<
    string,
    { offerId: string; pairs: number; visits?: number; watchers?: number }
  >;
}): Promise<SeededColour> {
  const brand = "Norden";
  const category = input.category ?? {
    name: "półbuty",
    rootCategory: "obuwie męskie",
  };
  const productId =
    input.productId ??
    (await seedProduct(
      buildProduct({
        brand,
        manufacturerCode: input.code,
        rootCategory: category.rootCategory,
        categoryId: await seedCategory(buildCategory(category)),
      }),
    ));
  const signature = `${brand} ${input.code} ${input.colour}`;
  const colourId = await seedOffer(
    buildOffer({
      productId,
      signature,
      colorVariantName: input.colour,
      createdAt: input.createdAt ?? daysAgo(60),
      availability: Object.fromEntries(
        Object.entries(input.sizes).map(([size, { pairs }]) => [
          size,
          { value: String(pairs) },
        ]),
      ),
      allegroOffersIds: {
        AL1: Object.fromEntries(
          Object.entries(input.sizes).map(([size, { offerId }]) => [
            size,
            offerId,
          ]),
        ),
      },
    }),
  );
  for (const [size, { offerId, pairs, visits, watchers }] of Object.entries(
    input.sizes,
  )) {
    if (pairs === 0) continue;
    fake.promotions.offers.push({
      id: offerId,
      name: `${signature} ${size}`,
      external: { id: `${signature} [AB2Cr${size}]` },
      stock: { available: pairs, sold: 0 },
      stats: { visitsCount: visits ?? 0, watchersCount: watchers ?? 0 },
      publication: { status: "ACTIVE" },
    });
  }
  return { colourId, productId };
}

/** A paid order. The buyer is in it as at Allegro: the tests check that it is not kept. */
export function fakeOrder(
  id: string,
  lines: { offerId: string; boughtAt: string; externalId?: string }[],
  status = "READY_FOR_PROCESSING",
): void {
  fake.promotions.checkoutForms.push({
    id,
    status,
    buyer: { email: "buyer-secret@example.test", login: "buyer-secret" },
    delivery: { address: { street: "Secret street 1" } },
    lineItems: lines.map((line) => ({
      offer: {
        id: line.offerId,
        name: "x",
        ...(line.externalId && { external: { id: line.externalId } }),
      },
      quantity: 3,
      boughtAt: line.boughtAt,
    })),
  });
}

export function fakePromoOption(
  offerId: string,
  basePackage: {
    validFrom: string;
    validTo: string | null;
    nextCycleDate: string | null;
  } | null,
): void {
  fake.promotions.promoOptions.push({
    offerId,
    marketplaceId: "allegro-pl",
    basePackage: basePackage ? { id: "emphasized10d", ...basePackage } : null,
    extraPackages: [],
    pendingChanges: null,
    additionalMarketplaces: [],
  });
}

let charges = 0;
export function fakeCharge(offerId: string, occurredAt: string): void {
  charges += 1;
  fake.promotions.billingEntries.push({
    id: `charge-${charges}`,
    occurredAt,
    type: { id: "FEA", name: "Opłata za wyróżnienie" },
    offer: { id: offerId, name: "x" },
    value: { amount: "-5.90", currency: "PLN" },
  });
}

/** What the panel saves before it asks Allegro for a highlight. */
export async function seedIntent(
  id: string,
  offerId: string,
  extra: Partial<PromotionHighlight> = {},
): Promise<void> {
  const doc: PromotionHighlight = {
    offerId,
    colourId: null,
    size: null,
    state: "intent",
    intentAt: new Date().toISOString(),
    startsAt: null,
    endsAt: null,
    expiryConfirmed: false,
    expiryConfirmedAt: null,
    source: "panel",
    costGrosze: null,
    actionId: id.split("_")[0],
    decidedBy: null,
    ...extra,
  };
  await adminDB.collection("promotionHighlights").doc(id).set(doc);
}

export async function readHighlights(): Promise<
  (PromotionHighlight & { id: string })[]
> {
  const snap = await adminDB.collection("promotionHighlights").get();
  return snap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as PromotionHighlight),
  }));
}
