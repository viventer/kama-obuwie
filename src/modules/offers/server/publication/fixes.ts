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

type Place = "images" | "parameters" | "description" | "offer" | "sizingTable";

const PANEL = "/admin-panel";
const SCREENS: Record<Place, { label: string; path: string }> = {
  images: { label: "Popraw zdjęcia", path: `${PANEL}/products/images` },
  parameters: {
    label: "Popraw parametry",
    path: `${PANEL}/products/parameters`,
  },
  description: {
    label: "Popraw opis",
    path: `${PANEL}/products/description`,
  },
  offer: { label: "Popraw ofertę", path: `${PANEL}/offers` },
  sizingTable: {
    label: "Popraw tabelę rozmiarów",
    path: `${PANEL}/sizing-tables`,
  },
};

type Model = { offerId: string; productId: string };

/** The only place that makes the address of "Popraw". Items with the same key are fixed once, e.g. all the colors. */
async function fixAt(place: Place, model: Model): Promise<ItemFix> {
  let id = place === "offer" ? model.offerId : model.productId;
  if (place === "sizingTable") {
    const { data } = await getDocumentFromAdminDB<ProductWithId>(
      "products",
      model.productId,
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
  ["productSet[0].product.name", "offer"],
  ["productSet[0].product.images", "images"],
  ["productSet[0].product", "parameters"],
  ["productSet[0].responsibleProducer", "parameters"],
  ["images", "images"],
  ["aiCoCreatedContent", "images"],
  ["description", "description"],
  ["sizeTable", "sizingTable"],
];

function placeOf({ path, message, userMessage }: AllegroErrorItem): Place {
  if (path?.startsWith("productSet[0].product.parameters")) {
    // Allegro reports a wrong title here too.
    if (message?.startsWith("Product name")) return "offer";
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
