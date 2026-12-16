import "server-only";

import type { ProductWithId } from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getActiveItems } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { hasAllegroOffers, PUBLICATION_TYPE, parseItemKey } from "./model";

/**
 * Deletes the offers that `prepareModelOffers` saved for a publication which made nothing. Refuses, and deletes none of
 * them, when one is in the shop, has an Allegro offer, is being published or waits for a check. Repeatable.
 */
export async function discardModelOffers(
  actor: Actor,
  { productId, offerIds }: { productId: string; offerIds: string[] },
): Promise<void> {
  authorize(actor, "panel.access");
  if (offerIds.length === 0) return;
  await adminDB.runTransaction(async (transaction) => {
    const [product, ...docs] = await transaction.getAll(
      adminDB.collection("products").doc(productId),
      ...offerIds.map((id) => adminDB.collection("offers").doc(id)),
    );
    const inShop = Object.values(
      (product.data() as ProductWithId | undefined)?.offersIds ?? {},
    );
    const active = Object.keys(await getActiveItems(PUBLICATION_TYPE)).map(
      (key) => parseItemKey(key).offerId,
    );
    const saved = docs.filter((doc) => doc.exists);
    const isUsed = saved.some(
      (doc) =>
        hasAllegroOffers(doc.data() as OfferWithId) ||
        inShop.includes(doc.id) ||
        active.includes(doc.id),
    );
    if (isUsed)
      throw new AppError(
        "CONFLICT",
        "Oferta tego modelu już powstała albo właśnie powstaje.",
      );
    for (const doc of saved) transaction.delete(doc.ref);
  });
}
