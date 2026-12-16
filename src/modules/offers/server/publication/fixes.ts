import "server-only";

import {
  AllegroError,
  type AllegroErrorItem,
} from "@/integrations/allegro/client";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { DataError, RetryableError } from "@/server/background-actions/errors";
import type { ItemFix } from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { getDocumentFromAdminDB } from "@/server/firestore";

type Place =
  | "images"
  | "parameters"
  | "producer"
  | "description"
  | "title"
  | "offer"
  | "sizingTable";

const PANEL = "/admin-panel";
const PRODUCTS = `${PANEL}/products`;
const PARAMETERS = {
  label: "Popraw parametry",
  path: `${PRODUCTS}/parameters`,
};
const OFFER = { label: "Popraw ofertę", path: `${PANEL}/offers` };
const SCREENS: Record<Place, { label: string; path: string }> = {
  images: { label: "Popraw zdjęcia", path: `${PRODUCTS}/images` },
  parameters: PARAMETERS,
  producer: PARAMETERS,
  description: { label: "Popraw opis", path: `${PRODUCTS}/description` },
  title: OFFER,
  offer: OFFER,
  sizingTable: {
    label: "Popraw tabelę rozmiarów",
    path: `${PANEL}/sizing-tables`,
  },
};

/**
 * Where the card of a draft opens: `stage` and the field of `FixScope`. `of: "color"` is a field of one color: the page
 * of the card reads our offer id in it, because offers do not know the ids of the draft.
 */
const CARD: Record<
  Place,
  { label: string; stage: string; field: string; of: "color" | "model" }
> = {
  images: {
    label: "Popraw zdjęcia",
    stage: "photos",
    field: "photos",
    of: "color",
  },
  title: {
    label: "Popraw tytuł",
    stage: "titles",
    field: "title",
    of: "color",
  },
  // Opens the parameters of the category too.
  parameters: {
    label: "Popraw parametry",
    stage: "parameters",
    field: "categoryId",
    of: "model",
  },
  producer: {
    label: "Popraw producenta",
    stage: "parameters",
    field: "responsibleProducer",
    of: "model",
  },
  description: {
    label: "Popraw opis",
    stage: "description",
    field: "description",
    of: "model",
  },
  sizingTable: {
    label: "Popraw tabelę rozmiarów",
    stage: "basics",
    field: "sizingTableId",
    of: "model",
  },
  // Nobody knows which field it is.
  offer: {
    label: "Popraw dane",
    stage: "publish",
    field: "all",
    of: "model",
  },
};
/** A draft with new colors of a model does not own these: they are changed in the product. */
const OF_MODEL: Place[] = [
  "parameters",
  "producer",
  "description",
  "sizingTable",
];

type Model = {
  offerId: string;
  productId: string;
  draftId?: string;
  colors?: string[];
};

/** The only place that makes the address of "Popraw". Items with the same key are fixed once, e.g. all the colors. */
async function fixAt(place: Place, model: Model): Promise<ItemFix> {
  const { offerId, productId, draftId, colors } = model;
  if (draftId && !(colors && OF_MODEL.includes(place))) {
    const { label, stage, field, of } = CARD[place];
    const fix = of === "color" ? `${field}:${offerId}` : field;
    return {
      key: `${place}:${of === "color" ? offerId : draftId}`,
      label,
      href: `${PANEL}/drafts/${draftId}?${new URLSearchParams({ stage, fix })}`,
    };
  }
  let id = SCREENS[place] === OFFER ? offerId : productId;
  if (place === "sizingTable") {
    const { data } = await getDocumentFromAdminDB<ProductWithId>(
      "products",
      productId,
    );
    if (!data?.sizingTableId) return fixAt("parameters", model);
    id = data.sizingTableId;
  }
  const { label, path } = SCREENS[place];
  return { key: `${place}:${id}`, label, href: `${path}/${id}` };
}

export const dataError = async (reason: string, place: Place, model: Model) =>
  new DataError(reason, await fixAt(place, model));

/** The beginning of `errors[].path`, the first match wins. Prices, delivery and returns are in the offer, like the rest. */
const PLACES: [path: string, place: Place][] = [
  ["productSet[0].product.name", "title"],
  ["productSet[0].product.images", "images"],
  ["productSet[0].product", "parameters"],
  ["productSet[0].responsibleProducer", "producer"],
  ["name", "title"],
  ["images", "images"],
  ["aiCoCreatedContent", "images"],
  ["description", "description"],
  ["sizeTable", "sizingTable"],
];

function placeOf({ path, message, userMessage }: AllegroErrorItem): Place {
  if (path?.startsWith("productSet[0].product.parameters")) {
    // Allegro reports a wrong title here too.
    if (message?.startsWith("Product name")) return "title";
    // Both come from the sizing table and not from the form of the parameters.
    if (/rozmiar|długość wkładki/i.test(userMessage ?? "")) {
      return "sizingTable";
    }
  }
  return PLACES.find(([start]) => path?.startsWith(start))?.[1] ?? "offer";
}

/**
 * What a failed `createMissingSizeOffer` means for the engine: a `DataError` with the place to fix it, a
 * `RetryableError`, or the same error when the outcome is unknown.
 */
export async function toItemError(
  error: unknown,
  model: Model,
): Promise<unknown> {
  if (error instanceof AllegroError) {
    const { status, allegroErrors } = error;
    if (status === 429 || status === 401) {
      return new RetryableError(error.message);
    }
    if (status < 400 || status >= 500 || status === 408) return error;
    const reasons = allegroErrors.flatMap(({ userMessage }) =>
      userMessage ? [userMessage] : [],
    );
    return dataError(
      [...new Set(reasons)].join(" ") || error.message,
      allegroErrors[0] ? placeOf(allegroErrors[0]) : "offer",
      model,
    );
  }
  // What our checks before the start do not cover: the category and the responsible producer.
  if (error instanceof AppError && error.code !== "EXTERNAL") {
    return dataError(error.message, "parameters", model);
  }
  return error;
}
