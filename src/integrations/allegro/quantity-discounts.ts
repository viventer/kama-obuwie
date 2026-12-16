import "server-only";

import { z } from "zod";
import { AllegroError, allegroRequest } from "./client";
import { type AllegroActiveOffer, fetchActiveOffers } from "./promotions";

// Quantity discounts of Allegro (F11): "−15% on the second item" for a list of offers. How Allegro behaves was checked on
// the sandbox: docs/new-version/features/F11-rabaty-ilosciowe/api-notes.md. A discount cannot be changed, only deleted
// and created again.

const PATH = "/sale/loyalty/promotions";
const READ_TIMEOUT_MS = 30_000;
const WRITE_TIMEOUT_MS = 15_000;
const PAGE_LIMIT = 5000;

export type AllegroQuantityDiscount = {
  id: string;
  /** `cross`: any two offers of the list. `single`: two items of one offer, the type Allegro ends on 2027-01-12. */
  kind: "cross" | "single";
  percentage: number;
  /** 2: the discount is on the second item. */
  forEachQuantity: number;
  /** In the order they were sent. An offer that has ended is not here, and comes back when it is resumed. */
  offerIds: string[];
  /** Null when Allegro gave none. */
  createdAt: string | null;
  /** Fewer than two active offers are left. The discount still holds its offers. */
  suspended: boolean;
};

const DiscountSchema = z.object({
  id: z.string(),
  status: z.string(),
  createdAt: z.iso.datetime({ offset: true }).nullish(),
  benefits: z.tuple([
    z.object({
      specification: z.object({
        configuration: z.object({
          // Sent as a number, comes back as text.
          percentage: z
            .union([z.string(), z.number()])
            .transform(Number)
            .pipe(z.number().positive()),
        }),
        trigger: z.object({ forEachQuantity: z.number() }),
      }),
    }),
  ]),
  offerCriteria: z.array(
    z.object({ offers: z.array(z.object({ id: z.string() })) }),
  ),
});

const PageSchema = z.object({
  promotions: z.array(DiscountSchema),
  totalCount: z.number().int().min(0),
});

const toDiscount = (
  kind: AllegroQuantityDiscount["kind"],
  discount: z.output<typeof DiscountSchema>,
): AllegroQuantityDiscount => {
  const { configuration, trigger } = discount.benefits[0].specification;
  return {
    id: discount.id,
    kind,
    percentage: configuration.percentage,
    forEachQuantity: trigger.forEachQuantity,
    offerIds: discount.offerCriteria.flatMap(({ offers }) =>
      offers.map(({ id }) => id),
    ),
    createdAt: discount.createdAt ?? null,
    suspended: discount.status !== "ACTIVE",
  };
};

/** Every quantity discount of the account, whoever created it. Throws when any page fails or the number does not fit. */
export async function fetchQuantityDiscounts(): Promise<
  AllegroQuantityDiscount[]
> {
  const [cross, single] = await Promise.all([
    fetchAll("CROSS_MULTIPACK", "cross"),
    fetchAll("MULTIPACK", "single"),
  ]);
  return [...cross, ...single];
}

async function fetchAll(
  promotionType: "CROSS_MULTIPACK" | "MULTIPACK",
  kind: AllegroQuantityDiscount["kind"],
): Promise<AllegroQuantityDiscount[]> {
  const read = new Map<string, AllegroQuantityDiscount>();
  for (let offset = 0; ; offset += PAGE_LIMIT) {
    let page: z.output<typeof PageSchema>;
    try {
      page = PageSchema.parse(
        await allegroRequest<unknown>({
          path: PATH,
          query: { promotionType, limit: PAGE_LIMIT, offset },
          errorMessage: "Błąd podczas pobierania rabatów ilościowych",
          timeoutMs: READ_TIMEOUT_MS,
        }),
      );
    } catch (error) {
      // After 2027-01-12 Allegro refuses this filter: there are no such discounts any more.
      if (
        promotionType === "MULTIPACK" &&
        offset === 0 &&
        error instanceof AllegroError &&
        (error.status === 400 || error.status === 422)
      )
        return [];
      throw error;
    }
    for (const discount of page.promotions)
      read.set(discount.id, toDiscount(kind, discount));

    if (offset + PAGE_LIMIT < page.totalCount) continue;
    if (read.size !== page.totalCount)
      throw new AllegroError(
        "Lista rabatów z Allegro zmieniła się w trakcie pobierania",
        0,
      );
    return [...read.values()];
  }
}

/**
 * Creates a discount on the second item. Needs at least two offers: with one Allegro creates the `single` kind. Status 0
 * or 5xx of the `AllegroError` means that the outcome is unknown: the discount may exist.
 */
export async function createQuantityDiscount(input: {
  offerIds: string[];
  percentage: number;
}): Promise<AllegroQuantityDiscount> {
  return knownOutcome("Błąd podczas tworzenia rabatu", async (errorMessage) =>
    toDiscount(
      "cross",
      DiscountSchema.parse(
        await allegroRequest<unknown>({
          method: "POST",
          path: PATH,
          body: {
            benefits: [
              {
                specification: {
                  type: "UNIT_PERCENTAGE_DISCOUNT",
                  configuration: { percentage: input.percentage },
                  trigger: { forEachQuantity: 2, discountedNumber: 1 },
                },
              },
            ],
            offerCriteria: [
              {
                type: "CONTAINS_OFFERS",
                offers: input.offerIds.map((id) => ({ id })),
              },
            ],
          },
          errorMessage,
          timeoutMs: WRITE_TIMEOUT_MS,
        }),
      ),
    ),
  );
}

/** A discount that no longer exists is deleted too. Status 0 or 5xx means that the outcome is unknown. */
export async function deleteQuantityDiscount(id: string): Promise<void> {
  try {
    await knownOutcome("Błąd podczas usuwania rabatu", (errorMessage) =>
      allegroRequest<void>({
        method: "DELETE",
        path: `${PATH}/${encodeURIComponent(id)}`,
        errorMessage,
        timeoutMs: WRITE_TIMEOUT_MS,
      }),
    );
  } catch (error) {
    if (error instanceof AllegroError && error.status === 404) return;
    throw error;
  }
}

/** An answer that breaks off or cannot be read comes after the change was made: it counts as no answer. */
async function knownOutcome<T>(
  errorMessage: string,
  send: (errorMessage: string) => Promise<T>,
): Promise<T> {
  try {
    return await send(errorMessage);
  } catch (error) {
    if (error instanceof AllegroError) throw error;
    throw new AllegroError(`${errorMessage}: nieczytelna odpowiedź Allegro`, 0);
  }
}

/** Codes of the refusals that the caller handles in its own way. */
export const REFUSAL = {
  /** An offer of the list is not active. Allegro does not say which one. */
  inactiveOffer: "InactiveOfferException",
  /** An offer of the list is in another discount. */
  offerTaken: "MultipackAlreadyDefinedException",
} as const;

export function isRefusal(
  error: unknown,
  refusal: keyof typeof REFUSAL,
): boolean {
  return (
    error instanceof AllegroError &&
    error.allegroErrors.some(({ code }) => code === REFUSAL[refusal])
  );
}

/** The change may have been carried out: Allegro did not answer, or answered with an error of its own. */
export const isUnknownOutcome = (error: unknown): boolean =>
  error instanceof AllegroError && (error.status === 0 || error.status >= 500);

/** The account cannot work now, whatever the list: no answer, too many requests or a refused token. */
export const isServiceFailure = (error: unknown): boolean =>
  isUnknownOutcome(error) ||
  (error instanceof AllegroError && [401, 403, 429].includes(error.status));

/**
 * The offers of the sent list that a refusal names, with the words of Allegro for a person (null: it gave none). Other
 * numbers in the text are not ours to judge. A refusal that only repeats the whole list names none.
 */
export function refusedOffers(
  error: AllegroError,
  sent: readonly string[],
): Map<string, string | null> {
  const refused = new Map<string, string | null>();
  for (const item of error.allegroErrors) {
    const text = [item.message, item.details, item.userMessage].join(" ");
    const named = new Set(text.match(/\d+/g));
    for (const id of sent)
      if (named.has(id)) refused.set(id, item.userMessage || null);
  }
  if (refused.size === sent.length) refused.clear();
  return refused;
}

export type AllegroCategorisedOffer = AllegroActiveOffer & {
  categoryId: string;
};

/**
 * Every active offer with its category. Throws when Allegro gave none for any of them: left out, the offer would lose
 * its discount without a word.
 */
export async function fetchCategorisedOffers(): Promise<
  AllegroCategorisedOffer[]
> {
  const offers = await fetchActiveOffers({ calls: 0 });
  const categorised = offers.flatMap(({ categoryId, ...offer }) =>
    categoryId === null ? [] : [{ ...offer, categoryId }],
  );
  if (categorised.length !== offers.length)
    throw new AllegroError(
      `Allegro nie podało kategorii części ofert (${offers.length - categorised.length})`,
      0,
    );
  return categorised;
}
