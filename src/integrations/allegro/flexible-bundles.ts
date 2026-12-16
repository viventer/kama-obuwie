import "server-only";

import { z } from "zod";
import { logError } from "@/server/errors";
import { AllegroError, type AllegroRequest, allegroRequest } from "./client";

// Flexible bundles of Allegro (F6). How they behave was checked on the sandbox:
// docs/new-version/features/F6-zestawy-obuwia/api-notes.md. Every call takes the signal of its background action: a
// request that goes on after the abort could delete or create a bundle during the next attempt.
//
// A failed call throws `AllegroError`. Status 0 (no answer, or one that cannot be read) and 5xx mean for a change that
// its outcome is unknown. Any other status means that nothing was changed.

const PATH = "/sale/flexible-bundles";
const TIMEOUT_MS = 30_000;
const PAGE_LIMIT = 1000;
/** Where the shop sells. A bundle says for every marketplace whether an offer can be bought in it. */
const MARKETPLACE_ID = "allegro-pl";

const SummarySchema = z.object({
  id: z.string().min(1),
  /** `USER`: made by the seller, in the panel of Allegro or through the API. `ALLEGRO`: an automatic one. */
  createdBy: z.enum(["USER", "ALLEGRO"]),
  createdAt: z.iso.datetime({ offset: true }),
});

const PageSchema = z.object({
  bundles: z.array(SummarySchema),
  nextPage: z.object({ id: z.string().min(1) }).nullish(),
});

const BundleSchema = SummarySchema.extend({
  slots: z.array(
    z.object({
      id: z.string().min(1),
      order: z.number().int(),
      entryPoint: z.boolean(),
      requiredQuantity: z.number().int(),
      offers: z.array(
        z
          .object({
            id: z.string(),
            excludedFromDiscount: z.boolean(),
            entryPoint: z.boolean(),
            marketplaces: z.array(
              z.object({
                id: z.string(),
                availability: z.object({ available: z.boolean() }),
              }),
            ),
          })
          .transform(({ marketplaces, ...offer }) => ({
            ...offer,
            /** False for an offer that is sold out or has ended. It stays in the bundle and comes back by itself. */
            available: marketplaces.some(
              ({ id, availability }) =>
                id === MARKETPLACE_ID && availability.available,
            ),
          })),
      ),
    }),
  ),
  // Kept as it came: `resaveBundle` has to send it back, or a discount added on Allegro would be lost.
  discount: z.unknown(),
});

export type AllegroBundleSummary = z.output<typeof SummarySchema>;
/**
 * `slots[].offers[].entryPoint`: the bundle is displayed in this offer. `slots[].entryPoint` only says that it should
 * be: another, older bundle may be displayed there.
 */
export type AllegroBundle = z.output<typeof BundleSchema>;

/** One reason of a refusal (422). Known codes: api-notes.md, "Odmowy (422)". */
export type BundleRefusal = {
  /** Empty when Allegro gave none. */
  code: string;
  /** The message of Allegro for the user. */
  message: string;
};

/** What Allegro did with a bundle that was sent: refused ones were not saved. */
export type SavedBundle =
  | { ok: true; bundle: AllegroBundle }
  | { ok: false; refusals: BundleRefusal[] };

async function request<S extends z.ZodType>(
  schema: S,
  options: AllegroRequest & { signal: AbortSignal },
): Promise<z.output<S>> {
  try {
    return schema.parse(
      await allegroRequest<unknown>({ timeoutMs: TIMEOUT_MS, ...options }),
    );
  } catch (error) {
    if (!(error instanceof z.ZodError || error instanceof SyntaxError))
      throw error;
    logError("allegro.flexibleBundles", error);
    throw new AllegroError(
      `${options.errorMessage}: nieczytelna odpowiedź Allegro`,
      0,
    );
  }
}

/**
 * Every bundle of the account, or every one with this offer in any slot. Whole or an error, never a shorter list: a
 * bundle that is missing here would make its shoes look like shoes without a bundle.
 */
export async function fetchBundles(
  signal: AbortSignal,
  offerId?: string,
): Promise<AllegroBundleSummary[]> {
  const bundles = new Map<string, AllegroBundleSummary>();
  const pages = new Set<string>();
  let pageId: string | undefined;
  do {
    const page = await request(PageSchema, {
      path: PATH,
      query: { limit: PAGE_LIMIT, "offer.id": offerId, "page.id": pageId },
      errorMessage: "Błąd podczas pobierania zestawów",
      signal,
    });
    for (const bundle of page.bundles) {
      if (bundles.has(bundle.id)) throw incompleteList();
      bundles.set(bundle.id, bundle);
    }
    // Allegro gives no total: the list ends with a page without the next one, or with an empty page.
    pageId = page.bundles.length ? page.nextPage?.id : undefined;
    if (pageId) {
      if (pages.has(pageId)) throw incompleteList();
      pages.add(pageId);
    }
  } while (pageId);
  return [...bundles.values()];
}

const incompleteList = () =>
  new AllegroError("Nie udało się pobrać wszystkich zestawów z Allegro", 0);

/** Null when there is no such bundle (404), e.g. it was deleted after the list was read. */
export async function fetchBundle(
  id: string,
  signal: AbortSignal,
): Promise<AllegroBundle | null> {
  try {
    return await request(BundleSchema, {
      path: pathOf(id),
      errorMessage: "Błąd podczas pobierania zestawu",
      signal,
    });
  } catch (error) {
    if (error instanceof AllegroError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Creates a bundle without a discount, one item from every slot. `slots` are offer ids in the order shown; the bundle
 * is displayed only in the offers of the first one.
 */
export async function createBundle(
  slots: string[][],
  signal: AbortSignal,
): Promise<SavedBundle> {
  return save({
    method: "POST",
    path: PATH,
    body: {
      slots: slots.map((offerIds, order) => ({
        order,
        entryPoint: order === 0,
        requiredQuantity: 1,
        offers: offerIds.map((id) => ({ id, excludedFromDiscount: false })),
      })),
      discount: null,
    },
    errorMessage: "Błąd podczas tworzenia zestawu",
    signal,
  });
}

/**
 * Saves a bundle again without changes. Only this makes Allegro count again in which offers it is displayed. Pass a
 * bundle read just before, so that a change made on Allegro in the meantime is not undone.
 */
export async function resaveBundle(
  bundle: AllegroBundle,
  signal: AbortSignal,
): Promise<SavedBundle> {
  return save({
    method: "PUT",
    path: pathOf(bundle.id),
    body: {
      slots: bundle.slots.map(({ offers, ...slot }) => ({
        ...slot,
        offers: offers.map(({ id, excludedFromDiscount }) => ({
          id,
          excludedFromDiscount,
        })),
      })),
      discount: bundle.discount ?? null,
    },
    errorMessage: "Błąd podczas zapisywania zestawu",
    signal,
  });
}

/** A bundle that no longer exists is deleted too. */
export async function deleteBundle(
  id: string,
  signal: AbortSignal,
): Promise<void> {
  try {
    await allegroRequest<void>({
      method: "DELETE",
      path: pathOf(id),
      errorMessage: "Błąd podczas usuwania zestawu",
      timeoutMs: TIMEOUT_MS,
      signal,
    });
  } catch (error) {
    if (error instanceof AllegroError && error.status === 404) return;
    throw error;
  }
}

const pathOf = (id: string) => `${PATH}/${encodeURIComponent(id)}`;

async function save(
  options: AllegroRequest & { signal: AbortSignal },
): Promise<SavedBundle> {
  try {
    return { ok: true, bundle: await request(BundleSchema, options) };
  } catch (error) {
    if (!(error instanceof AllegroError) || error.status !== 422) throw error;
    return {
      ok: false,
      refusals: error.allegroErrors.length
        ? error.allegroErrors.map(({ code, message, userMessage }) => ({
            code: code ?? "",
            message: userMessage || message || error.message,
          }))
        : [{ code: "", message: error.message }],
    };
  }
}
