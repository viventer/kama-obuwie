import "server-only";

import {
  insertGmcProduct,
  patchGmcAvailability,
} from "@/integrations/gmc/client";
import { MerchantCenterFootwearProductSchema } from "@/integrations/gmc/schemas";
import { mapWithConcurrency } from "@/modules/offers/concurrency";
import type { Offer, OfferWithId } from "@/modules/offers/schemas";
import { AppError } from "@/server/errors";
import { requireOffer } from "../queries";
import { patchOffer } from "../store";
import { getGmcSizeAvailability } from "./footwearProduct";
import { buildGmcProducts } from "./offerProducts";

const CONCURRENCY = 10;

/**
 * Adds every size of the offer, then marks the offer as added. A sale changes the stock in Google only when the mark is
 * there, so the stock that changed before it is sent here. Calling it again is safe and sends everything again.
 */
export async function addOfferToGmc(
  offer: OfferWithId,
  signal?: AbortSignal,
): Promise<void> {
  const products = await buildGmcProducts(offer);
  if (products.length === 0) {
    throw new AppError(
      "CONFLICT",
      `Oferta (ID: ${offer.id}) nie wygenerowała żadnych produktów Merchant Center.`,
    );
  }
  // All sizes are checked before the first one is sent.
  for (const product of products) {
    const parsed = MerchantCenterFootwearProductSchema.safeParse(product);
    if (parsed.success) continue;
    const issues = parsed.error.issues.map(
      (issue) => `${issue.path.join(".") || "payload"}: ${issue.message}`,
    );
    throw new AppError(
      "CONFLICT",
      `Nieprawidłowy payload produktu Merchant Center (offerId: ${product.offerId}): ${issues.join("; ")}`,
    );
  }
  await mapWithConcurrency(products, CONCURRENCY, (product) =>
    insertGmcProduct(product, signal),
  );
  await patchOffer(offer.id, { isAddedToMerchantCenter: true });

  const { SKU, availability } = await requireOffer(offer.id);
  if (!SKU) return;
  const changed = Object.entries(availability).filter(
    ([size, { value }]) => value !== offer.availability[size]?.value,
  );
  await syncGmcAvailability(SKU, Object.fromEntries(changed), signal);
}

export async function syncGmcAvailability(
  SKU: string,
  availability: Offer["availability"] | undefined,
  signal?: AbortSignal,
): Promise<void> {
  await mapWithConcurrency(
    Object.entries(availability ?? {}),
    CONCURRENCY,
    ([size, { value }]) => syncGmcSizeAvailability(SKU, size, value, signal),
  );
}

export async function syncGmcSizeAvailability(
  SKU: string,
  size: string,
  value: string,
  signal?: AbortSignal,
): Promise<void> {
  await patchGmcAvailability(
    `${SKU}r${size}`,
    getGmcSizeAvailability(value),
    signal,
  );
}
