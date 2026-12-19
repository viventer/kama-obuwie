import "server-only";

import { AllegroError } from "@/integrations/allegro/client";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { ColorVariant, ProductWithId } from "@/modules/catalog/schemas";
import { type Actor, authorize } from "@/server/auth/permissions";
import { getActiveItems } from "@/server/background-actions/service";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  getDocumentFromAdminDB,
  getDocumentsFromAdminDB,
} from "@/server/firestore";
import {
  ALLEGRO_SYNC_KEY,
  type AllegroSyncResults,
  getSyncJobState,
  parseSyncJobResults,
} from "@/server/jobs/syncJobState";
import { readDocument } from "@/server/read-document";
import {
  type OfferOption,
  type OfferOptions,
  OfferSchema,
  type OfferWithId,
  type PublicOffer,
} from "../schemas";
import { getOfferOptions } from "./allegro/offerOptions";
import { getResponsibleProducers } from "./allegro/responsibleProducers";
import { PUBLICATION_TYPE } from "./publication/model";

export { getAllegroOffer } from "./allegro/offers";

export async function getOffer(
  actor: Actor,
  id: string,
): Promise<OfferWithId | null> {
  authorize(actor, "panel.access");
  return readOffer(id);
}

/** All offers, without any order. */
export async function getOffers(actor: Actor): Promise<OfferWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<OfferWithId>("offers");
}

/** Item keys `{offerId}:{size}` of the sizes that a publication still works on or waits for a check. */
export async function getSizesInPublication(actor: Actor): Promise<string[]> {
  authorize(actor, "panel.access");
  return Object.keys(await getActiveItems(PUBLICATION_TYPE));
}

/** Offers synced from Allegro, which have no product. Only they can be connected as variants. */
export async function getLegacyOffers(actor: Actor): Promise<OfferWithId[]> {
  authorize(actor, "panel.access");
  return getDocumentsFromAdminDB<OfferWithId>("offers", (ref) =>
    ref.where("legacyProductId", ">", ""),
  );
}

/** What the shop and the cart need to refresh: stock and prices. Public, so it returns nothing else. */
export async function getPublicOffer(id: string): Promise<PublicOffer | null> {
  const { data } = await getDocumentFromAdminDB<OfferWithId>("offers", id);
  if (!data) return null;
  const { SKU, signature, availability, sellingPrices } = data;
  return { id: data.id, SKU, signature, availability, sellingPrices };
}

/** For the services of this module: the caller authorizes. */
export async function readOffer(id: string): Promise<OfferWithId | null> {
  return readDocument<OfferWithId>("offers", id, OfferSchema.partial());
}

export async function requireOffer(id: string): Promise<OfferWithId> {
  const offer = await readOffer(id);
  if (!offer) throw new AppError("NOT_FOUND", "Oferta nie istnieje.");
  return offer;
}

/** Price lists and after-sales conditions for the offer forms. Throws when the Allegro account is not connected. */
export async function getAllegroOfferOptions(
  actor: Actor,
): Promise<OfferOptions> {
  authorize(actor, "panel.access");
  return getOfferOptions();
}

/** Empty when Allegro refuses the request. Throws when the Allegro account is not connected. */
export async function getAllegroResponsibleProducers(
  actor: Actor,
): Promise<OfferOption[]> {
  authorize(actor, "panel.access");
  try {
    const producers = await getResponsibleProducers();
    return producers.map(({ id, name }) => ({ id, name }));
  } catch (error) {
    if (!(error instanceof AllegroError)) throw error;
    logError("offers.responsibleProducers", error);
    return [];
  }
}

export async function getAllegroSyncStatus(actor: Actor) {
  authorize(actor, "panel.access");
  const { status, started, completed, queued, error, results } =
    await getSyncJobState(ALLEGRO_SYNC_KEY);
  return {
    status: status || "idle",
    started,
    completed,
    queued,
    error,
    results: parseSyncJobResults<AllegroSyncResults>(results),
  };
}

export type SimilarProduct = {
  title: string;
  /** The texts of the description without HTML, one per element. */
  description: string[];
};

const SIMILAR_LIMIT = 5;
/** With fewer products of the brand, other products of the category fill the list. */
const ENOUGH_OF_BRAND = 3;

/**
 * Examples of our own texts for AI prompts (F0 spec §7.2, D18): the newest offered products of the category and the
 * brand. Only the needed fields are read, so prices, stock and Allegro ids cannot get into a prompt.
 *
 * A product has neither a title nor a date: the title comes from the offer of its first color, and its age is the time
 * Firestore created the document.
 */
export async function findSimilarProducts(
  actor: Actor,
  { categoryId, brand }: { categoryId: string; brand?: string },
): Promise<SimilarProduct[]> {
  authorize(actor, "panel.access");
  const snapshot = await adminDB
    .collection("products")
    .where("categoryId", "==", categoryId)
    .select("brand", "description", "offersIds")
    .get();
  const products = snapshot.docs
    .map((doc) => {
      const data = doc.data() as Partial<ProductWithId>;
      return {
        brand: brandKey(data.brand),
        // Old products may hold something else than an id, e.g. an array under AL1 (docs/NOTES.md).
        offerId:
          Object.values(data.offersIds ?? {}).find(
            (id: unknown): id is string =>
              typeof id === "string" && id.trim() !== "",
          ) ?? "",
        description: data.description,
        createdAt: doc.createTime.toMillis(),
      };
    })
    .filter((product) => product.offerId)
    .sort((a, b) => b.createdAt - a.createdAt);

  const wanted = brandKey(brand);
  const isOfBrand = (product: Candidate & { brand: string }) =>
    wanted !== "" && product.brand === wanted;
  const ofBrand = await firstWithTitle(
    products.filter(isOfBrand),
    SIMILAR_LIMIT,
  );
  if (ofBrand.length >= ENOUGH_OF_BRAND) return ofBrand;
  const others = await firstWithTitle(
    products.filter((product) => !isOfBrand(product)),
    SIMILAR_LIMIT - ofBrand.length,
  );
  return [...ofBrand, ...others];
}

/** An offered model of a category, with what the title suggestions of a new model compare (F3). */
export type CategoryModel = {
  productId: string;
  title: string;
  brand: string;
  parameters: ProductWithId["parameters"];
  features: string[];
  colors: ColorVariant[];
};

/**
 * Every model of the category that has an offer with a title, the newest first. The title is the one of the first
 * color that has one. Only the needed fields are read.
 */
export async function getCategoryModels(
  actor: Actor,
  categoryId: string,
): Promise<CategoryModel[]> {
  authorize(actor, "panel.access");
  const snapshot = await adminDB
    .collection("products")
    .where("categoryId", "==", categoryId)
    .select("brand", "parameters", "features", "colorVariants", "offersIds")
    .get();
  const products = snapshot.docs
    .sort((a, b) => b.createTime.toMillis() - a.createTime.toMillis())
    .map((doc) => {
      const data = doc.data() as Partial<ProductWithId>;
      const colors = colorsOf(data.colorVariants);
      const offersIds: Record<string, unknown> =
        data.offersIds && typeof data.offersIds === "object"
          ? data.offersIds
          : {};
      // The map has no order of its own, the colors of the product have. Old products may hold something else.
      const ids = [
        ...colors.map((color) => offersIds[getColorVariantName(color)]),
        ...Object.values(offersIds),
      ].filter(
        (id): id is string => typeof id === "string" && id.trim() !== "",
      );
      return { doc, data, colors, offerIds: [...new Set(ids)] };
    })
    .filter(({ offerIds }) => offerIds.length > 0);

  const allIds = [...new Set(products.flatMap(({ offerIds }) => offerIds))];
  const titles = new Map<string, string>();
  for (let start = 0; start < allIds.length; start += OFFERS_PER_READ) {
    const offers = await adminDB.getAll(
      ...allIds
        .slice(start, start + OFFERS_PER_READ)
        .map((id) => adminDB.collection("offers").doc(id)),
      { fieldMask: ["title"] },
    );
    for (const offer of offers) {
      const title: unknown = offer.data()?.title;
      if (typeof title === "string" && title.trim())
        titles.set(offer.id, title.trim());
    }
  }

  return products.flatMap(({ doc, data, colors, offerIds }) => {
    const title = offerIds.map((id) => titles.get(id)).find(Boolean);
    if (!title) return [];
    return {
      productId: doc.id,
      title,
      brand: typeof data.brand === "string" ? data.brand : "",
      parameters: {
        required: data.parameters?.required ?? {},
        optional: data.parameters?.optional ?? {},
      },
      features: Array.isArray(data.features)
        ? data.features.filter((item) => typeof item === "string")
        : [],
      colors,
    };
  });
}

const OFFERS_PER_READ = 100;

/** Only the color fields, and only of colors that have one: an old product may hold anything there. */
export function colorsOf(value: unknown): ColorVariant[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const { color, shade, additionalColor } = item as Record<string, unknown>;
    if (typeof color !== "string" || !color) return [];
    return {
      color,
      ...(typeof shade === "string" ? { shade } : {}),
      ...(typeof additionalColor === "string" ? { additionalColor } : {}),
    };
  });
}

type Candidate = {
  offerId: string;
  description: ProductWithId["description"];
};

/** Reads offers a few at a time, because an offer may be gone and then the next product takes its place. */
async function firstWithTitle(
  candidates: Candidate[],
  limit: number,
): Promise<SimilarProduct[]> {
  const found: SimilarProduct[] = [];
  for (let start = 0; start < candidates.length; start += SIMILAR_LIMIT) {
    const part = candidates.slice(start, start + SIMILAR_LIMIT);
    const offers = await adminDB.getAll(
      ...part.map(({ offerId }) => adminDB.collection("offers").doc(offerId)),
      { fieldMask: ["title"] },
    );
    for (const [index, { description }] of part.entries()) {
      const title: unknown = offers[index].data()?.title;
      if (typeof title !== "string" || !title.trim()) continue;
      found.push({ title, description: descriptionTexts(description) });
      if (found.length === limit) return found;
    }
  }
  return found;
}

const brandKey = (brand: string | undefined) =>
  brand?.trim().toLocaleLowerCase("pl") ?? "";

/** Old documents do not fit the schema, e.g. a row without elements. */
function descriptionTexts(description: ProductWithId["description"]): string[] {
  if (!Array.isArray(description)) return [];
  return description
    .flatMap((row) => row?.elements ?? [])
    .map((element) =>
      (typeof element?.content === "string" ? element.content : "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;|\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
}
