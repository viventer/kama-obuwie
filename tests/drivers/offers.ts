import { z } from "zod";
import { POST as backgroundJob } from "@/app/api/jobs/background-actions/route";
import { GET as publicOffer } from "@/app/api/offers/[id]/route";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import { requireProduct } from "@/modules/catalog/server/queries";
import {
  changePricesAction,
  setAvailabilityAction,
} from "@/modules/offers/actions";
import type {
  Offer,
  OfferWithId,
  PostOfferFormValues,
} from "@/modules/offers/schemas";
import {
  prepareModelOffers,
  startModelPublication,
} from "@/modules/offers/server/service";
import { syncAllegroOffers } from "@/modules/offers/server/sync/syncOffers";
import { updateOfferInDB } from "@/modules/offers/server/sync/syncOffersHelpers";
import { createAction } from "@/server/action";
import { requireUser } from "@/server/auth/guards";
import { readItems } from "@/server/background-actions/store";
import { adminDB } from "@/server/firebase";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { signedQstashRequest } from "../support/qstash";
import {
  callRoute,
  callRouteWithRequest,
  type RouteHandler,
  type RouteResult,
} from "../support/route";
import { asRole } from "../support/session";

export type StoredOffer = {
  id: string;
  productId: string | null;
  allegroOffersIds?: Offer["allegroOffersIds"];
  sellingPrices: Offer["sellingPrices"];
};

/** AL1 write from the offer sync path (`updateOfferInDB`). */
export async function saveAl1OfferSize(
  offerId: string,
  update: {
    allegroId: string;
    size: string;
    SKU?: string;
    availability?: string;
  },
): Promise<void> {
  await asRole("ADMIN", async () => {
    const { data } = await getDocumentFromAdminDB<OfferWithId>(
      "offers",
      offerId,
    );
    if (!data)
      throw new Error(`Offer ${offerId} does not exist before the AL1 write`);
    await updateOfferInDB(data, update);
  });
}

export async function readOffer(id: string): Promise<StoredOffer | null> {
  const { data } = await getDocumentFromAdminDB<OfferWithId>("offers", id);
  if (!data) return null;
  return {
    id: data.id,
    productId: data.productId,
    allegroOffersIds: data.allegroOffersIds,
    sellingPrices: data.sellingPrices,
  };
}

type Input<T extends (input: never) => unknown> = Parameters<T>[0];

export const setAvailabilityAsVerified = (
  input: Input<typeof setAvailabilityAction>,
) => asRole("VERIFIED", () => setAvailabilityAction(input));

export const changePricesAsAdmin = (input: Input<typeof changePricesAction>) =>
  asRole("ADMIN", () => changePricesAction(input));

/**
 * The two steps that put a model on sale: the offers of all the colors are saved, then the publication starts. Every
 * color gets the same stock. Wrapped in an action, so a test reads a refusal as the panel does.
 */
const publishModelAction = createAction(
  "test.publishModel",
  z.custom<{
    actionId: string;
    productId: string;
    values: PostOfferFormValues;
  }>(),
  async (actor, { actionId, productId, values }) => {
    const { colorVariants = [] } = await requireProduct(actor, productId);
    const availability = Object.fromEntries(
      colorVariants.map((color) => [
        getColorVariantName(color),
        values.availability,
      ]),
    );
    await prepareModelOffers(actor, {
      productId,
      values: { ...values, availability },
    });
    return startModelPublication(actor, { actionId, productId });
  },
);

export const publishModelAsAdmin = (input: Input<typeof publishModelAction>) =>
  asRole("ADMIN", () => publishModelAction(input));

/**
 * One attempt at each item of a publication, in the order of the action, as QStash delivers them. Nothing else runs
 * them: the tests have no QStash. `keys` are item keys.
 */
export async function runPublication(
  actionId: string,
  keys?: string[],
): Promise<void> {
  for (const key of keys ?? (await readItems(actionId)).map((i) => i.key)) {
    const message = { kind: "item", actionId, type: "offers.publish", key };
    const { status } = await callRouteWithRequest(
      backgroundJob,
      signedQstashRequest(
        "http://localhost:3000/api/jobs/background-actions",
        message,
      ),
    );
    if (status !== 200) throw new Error(`The job answered ${status}`);
  }
}

export async function readStored<T>(
  collection: "offers" | "products",
  id: string,
): Promise<T | null> {
  return (await getDocumentFromAdminDB<T>(collection, id)).data;
}

/** The offer as the shop gets it, without a session. */
export const getPublicOffer = (id: string): Promise<RouteResult> =>
  callRoute(publicOffer as RouteHandler, {
    method: "GET",
    path: `/api/offers/${id}`,
    params: { id },
  });

/** One full run of the offer sync, batch after batch, as the worker does it. */
export const syncAllOffersAsAdmin = () =>
  asRole("ADMIN", async () => {
    const actor = await requireUser();
    for (let batch = 0, hasMore = true; hasMore; batch += 1) {
      ({ hasMore } = await syncAllegroOffers(actor, "AL1", batch));
    }
  });

export const deleteStoredOffer = (id: string) =>
  adminDB.collection("offers").doc(id).delete();
