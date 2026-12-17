import "server-only";

import { z } from "zod";
import { AllegroError } from "@/integrations/allegro/client";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { RetryableError } from "@/server/background-actions/errors";
import { getActiveItems } from "@/server/background-actions/service";
import type {
  BackgroundOperation,
  PerformResult,
} from "@/server/background-actions/types";
import { getAllegroEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { getDocumentFromAdminDB } from "@/server/firestore";
import { getAllegroOffer } from "../allegro/offers";
import {
  connectSizeOffer,
  createMissingSizeOffer,
  findSizeOffer,
  readExternalId,
} from "../allegro/sizeOffers";
import { addOfferToGmc } from "../gmc/sync";
import { requireOffer } from "../queries";
import { dataError, toItemError } from "./fixes";
import {
  hasAllegroOffers,
  onlyColors,
  PUBLICATION_TYPE,
  parseItemKey,
  pickColorOffers,
  publishModel,
  readModelOffers,
} from "./model";

const PublicationSettingsSchema = z.object({
  productId: z.string().min(1),
  /** The draft of the new listing process (K2). Decides where "Popraw" leads. */
  draftId: z.string().min(1).optional(),
  /** Only these colors (variant names), new ones of a model that is in the shop. */
  colors: z.array(z.string()).optional(),
});

/** Allegro lists a new offer with a delay: about 1–2.4 s in the sandbox, the rest is a margin. */
const LISTING_DELAY_MS = 30_000;

type ModelPublication = BackgroundOperation<typeof PublicationSettingsSchema>;

/**
 * Publishes a model in the background: one item is the Allegro offer of one size (`{offerId}:{size}`) or the Merchant
 * Center entry of one color (`{offerId}:gmc`, all its sizes).
 *
 * - After every created or found offer `publishModel` puts the model in the shop. Only the first call changes it.
 * - `verify` of a size connects the offer also when its id is saved or its stock is 0: the attempt may have ended
 *   between the id and the stock. It does not know when that attempt was, so one empty search proves nothing.
 * - Merchant Center waits for the model in the shop. When no Allegro offer of the model exists and no size is still on
 *   its way, the model will not get there, so the entry fails at once as a data error instead of retrying.
 * - `verify` of Merchant Center always answers "not done", because adding again only replaces the entry. Even a marked
 *   offer may miss the stock sold while it was being added. An attempt cut off by the signal is still "unknown" for the engine, so `confirm` gets such items too and refuses them.
 * - A repeat after an unknown outcome can put a second offer on sale, so a person decides (`repeatRisk`).
 */
export const modelPublication: ModelPublication &
  Required<
    Pick<ModelPublication, "repeatRisk" | "confirmManually" | "resolveWarning">
  > = {
  type: PUBLICATION_TYPE,
  label: "Wystawianie",
  itemNoun: ["oferta", "oferty", "ofert"],
  settings: PublicationSettingsSchema,
  parallelism: 4,
  repeatRisk: {
    text: "Jeśli oferta już istnieje, na Allegro powstanie druga.",
    serviceLabel: "Sprawdź w Allegro",
    serviceIn: "w Allegro",
    serviceFrom: "z Allegro",
    serviceHref(item) {
      if (parseItemKey(item.key).size === null) {
        return "https://merchants.google.com/";
      }
      const isSandbox =
        getAllegroEnv().NEXT_PUBLIC_ALLEGRO_BASE_URL.includes("allegrosandbox");
      return `https://salescenter.allegro.com${isSandbox ? ".allegrosandbox.pl" : ""}/my-assortment`;
    },
  },

  async perform(item, { actionId, settings, signal }) {
    const { offerId, size } = parseItemKey(item.key);
    if (size === null) return addColorToGmc(offerId, settings, signal);

    let created: Awaited<ReturnType<typeof createMissingSizeOffer>>;
    try {
      created = await createMissingSizeOffer(offerId, size, {
        signal,
        lockOwner: `${actionId}:${item.key}`,
      });
    } catch (error) {
      throw await toItemError(error, { offerId, ...settings });
    }
    const { allegroId, warning } = created;
    if (!allegroId) return { text: "Bez oferty, stan 0" };
    await publishModel(settings, offerId);
    return describe(allegroId, warning);
  },

  async verify(item, { settings, signal }) {
    const { offerId, size } = parseItemKey(item.key);
    if (size === null) return { status: "not_done" };
    let allegroId = await findSizeOffer(offerId, size, signal);
    if (!allegroId) {
      await wait(LISTING_DELAY_MS, signal);
      allegroId = await findSizeOffer(offerId, size, signal);
    }
    if (!allegroId) return { status: "not_done" };
    const { warning } = await connectSizeOffer(offerId, size, allegroId, {
      signal,
    });
    await publishModel(settings, offerId);
    return { status: "done", result: describe(allegroId, warning) };
  },

  confirmManually: {
    field: {
      label: "Numer oferty",
      format: "10–11 cyfr",
      pattern: "^\\d{10,11}$",
      hint: "Bez numeru nie połączymy oferty z naszym stanem i ceną.",
    },
    async confirm(item, number, { settings, signal }) {
      const { offerId, size } = parseItemKey(item.key);
      const refuse = (reason: string) =>
        dataError(reason, "offer", { offerId, ...settings });
      if (size === null) {
        throw await refuse(
          "Wpis w Merchant Center nie ma numeru oferty. Wybierz „Nie wykonało się, ponów”: ponowne dodanie tylko go zastąpi.",
        );
      }
      const expected = await readExternalId(await requireOffer(offerId), size);
      let offer: Awaited<ReturnType<typeof getAllegroOffer>> & {
        publication?: { status?: string };
      };
      try {
        offer = await getAllegroOffer(number, signal);
      } catch (error) {
        const isUnknown =
          error instanceof AllegroError && [403, 404].includes(error.status);
        if (!isUnknown) throw error;
        throw await refuse("Na koncie Allegro nie ma oferty o tym numerze.");
      }
      if (!expected || offer.external?.id !== expected) {
        throw await refuse("Ten numer należy do innej oferty.");
      }
      if (offer.publication?.status === "ENDED") {
        throw await refuse("Oferta o tym numerze jest zakończona.");
      }
      const { warning } = await connectSizeOffer(offerId, size, number, {
        signal,
      });
      await publishModel(settings, offerId);
      return describe(number, warning);
    },
  },

  /** "Wyślij ponownie": only the stock and the price are missing on Allegro. */
  async resolveWarning(item, { signal }) {
    const { offerId, size } = parseItemKey(item.key);
    if (size === null) return;
    const allegroId = await findSizeOffer(offerId, size, signal);
    if (!allegroId) {
      throw new AppError("CONFLICT", "Tej oferty nie ma już na Allegro.");
    }
    const { warning } = await connectSizeOffer(offerId, size, allegroId, {
      signal,
    });
    if (warning) throw new AppError("EXTERNAL", warning);
  },
};

const GMC_RESULT: PerformResult = { text: "Dodano do Merchant Center" };

const describe = (allegroId: string, warning?: string): PerformResult => ({
  text: `Oferta ${allegroId}`,
  ...(warning
    ? { warning: { text: warning, buttonLabel: "Wyślij ponownie" } }
    : {}),
});

const NO_OFFER =
  "Nie powstała żadna oferta Allegro, więc modelu nie ma w sklepie.";

/** The entry leads to the page of the product, so the model has to be in the shop first. */
async function addColorToGmc(
  offerId: string,
  settings: z.infer<typeof PublicationSettingsSchema>,
  signal: AbortSignal,
): Promise<PerformResult> {
  const offer = await requireOffer(offerId);
  const { data: product } = await getDocumentFromAdminDB<ProductWithId>(
    "products",
    settings.productId,
  );
  const isInShop =
    product?.creationStage === "done" &&
    product.offersIds?.[offer.colorVariantName ?? ""] === offerId;
  if (!isInShop) {
    if (!product || (await mayReachShop(product, settings))) {
      throw new RetryableError("Modelu nie ma jeszcze w sklepie.");
    }
    // "Ponów" of this entry after the fix of the offers adds it.
    throw await dataError(NO_OFFER, "offer", { offerId, ...settings });
  }
  try {
    await addOfferToGmc(offer, signal);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    // Google refused or did not answer. Adding again only replaces the entry.
    if (error.code === "EXTERNAL") throw new RetryableError(error.message);
    throw await dataError(error.message, "parameters", {
      offerId,
      ...settings,
    });
  }
  return GMC_RESULT;
}

/**
 * Whether an Allegro offer of the model exists or a size of its colors is still on its way (waits, runs, retries or
 * waits for a check, in any action). The engine saves the offer id before it releases the size, so the locks are read
 * before the offers: a size that ends in between is then seen in its offer.
 */
async function mayReachShop(
  product: ProductWithId,
  { productId, colors }: z.infer<typeof PublicationSettingsSchema>,
): Promise<boolean> {
  const active = Object.keys(await getActiveItems(PUBLICATION_TYPE));
  const offers = [
    ...pickColorOffers(
      onlyColors(product, colors),
      await readModelOffers(productId),
    ).values(),
  ];
  const ids = new Set(offers.map(({ id }) => id));
  return (
    offers.some(hasAllegroOffers) ||
    active.some((key) => {
      const { offerId, size } = parseItemKey(key);
      return size !== null && ids.has(offerId);
    })
  );
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
