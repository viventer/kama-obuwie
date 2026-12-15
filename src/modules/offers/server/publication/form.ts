import "server-only";

import { getColorVariantName } from "@/modules/catalog/colorVariants";
import { requireProduct } from "@/modules/catalog/server/queries";
import type {
  PostOffer,
  SavedWithWarnings,
} from "@/modules/offers/action-schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getActiveItems } from "@/server/background-actions/service";
import { AppError } from "@/server/errors";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { readOffer } from "../queries";
import { insertOffer } from "../store";
import { PUBLICATION_TYPE } from "./model";
import { prepareModelOffers } from "./prepare";
import { startModelPublication } from "./start";

/** The offer of a product that waits for "Wystaw ofertę". Creates it when there is none. */
export async function createOfferDraft(
  actor: Actor,
  productId: string,
): Promise<{ offerId: string; isNew: boolean }> {
  authorize(actor, "panel.access");
  const existing = await getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
    ref.where("productId", "==", productId).limit(1),
  );
  if (existing.length > 0) return { offerId: existing[0].id, isNew: false };
  return { offerId: await insertOffer({ productId }), isNew: true };
}

/** "Wystaw": saves the offers of all the colors, then publishes them in the background. */
export async function postOffer(
  actor: Actor,
  { actionId, offerId, values }: PostOffer,
): Promise<SavedWithWarnings> {
  authorize(actor, "panel.access");
  const productId = (await readOffer(offerId))?.productId;
  if (!productId) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");

  // The second click of a double one: the action already works on the saved offers.
  const active = await getActiveItems(PUBLICATION_TYPE);
  if (Object.values(active).includes(actionId)) {
    return startModelPublication(actor, { actionId, productId });
  }

  const { colorVariants = [] } = await requireProduct(actor, productId);
  const prepared = await prepareModelOffers(actor, {
    productId,
    values: {
      ...values,
      // The form has one stock for all the colors.
      availability: Object.fromEntries(
        colorVariants.map((color) => [
          getColorVariantName(color),
          values.availability,
        ]),
      ),
    },
  });
  const { warnings } = await startModelPublication(actor, {
    actionId,
    productId,
  });
  const kept = Object.keys(prepared).filter((name) => prepared[name].isKept);
  if (kept.length > 0) {
    warnings.unshift(
      `Te kolory były już wystawione, więc formularz nie zmienił ich stanu, cen ani tytułu: ${kept.join(", ")}. Zmienisz je na liście ofert.`,
    );
  }
  return { warnings };
}
