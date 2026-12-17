import "server-only";

import { z } from "zod";
import { AllegroError, allegroRequest } from "./client";

// Reads for the highlights page (F7). Every list is read whole or the call throws: a short list would be taken for the
// truth by the page. The responses are parsed down to the fields we use, so nothing else (buyers in the orders) is kept.

const DAY_MS = 86_400_000;
const REQUEST_TIMEOUT_MS = 30_000;
const PARALLEL_PAGES = 3;
const ORDER_WINDOW_DAYS = 10;
const BILLING_WINDOW_DAYS = 30;
/** `offset + limit` of orders and billing entries is limited to 10 000 by Allegro. */
const MAX_RESULT_WINDOW = 10_000;

/** Counts the requests of one refresh, so the caller can log and measure them. */
export type CallCounter = { calls: number };

const Iso = z.iso.datetime({ offset: true });
const Count = z.number().min(0);

async function get(
  counter: CallCounter,
  path: string,
  query: Record<string, string | number>,
  errorMessage: string,
  signal?: AbortSignal,
): Promise<unknown> {
  counter.calls += 1;
  return allegroRequest<unknown>({
    path,
    query,
    errorMessage,
    timeoutMs: REQUEST_TIMEOUT_MS,
    signal,
  });
}

/** Runs `fn` over `items`, `limit` at a time. The first failure stops starting new items and is thrown. */
async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const index = next++;
      try {
        results[index] = await fn(items[index]);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}

class ListChangedError extends Error {}

/** A listing can change while it is read (an offer ends): then it is read once more, then it fails. */
async function readWhole<T>(read: () => Promise<T>, what: string): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof ListChangedError)) throw error;
  }
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof ListChangedError)) throw error;
    throw new AllegroError(
      `Lista ${what} z Allegro zmieniła się w trakcie pobierania`,
      0,
    );
  }
}

// ---------- Active offers ----------

const OffersPageSchema = z.object({
  offers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      external: z.object({ id: z.string() }).nullish(),
      // One offer without it must not fail the list of the highlights page, which does not use it.
      category: z.object({ id: z.string() }).nullish().catch(null),
      stock: z.object({ available: Count }).nullish(),
      stats: z.object({ visitsCount: Count, watchersCount: Count }).nullish(),
    }),
  ),
  totalCount: z.number().int().min(0),
});

export type AllegroActiveOffer = {
  id: string;
  name: string;
  externalId: string | null;
  /** The Allegro category. Null when Allegro gave none: a caller that needs it has to refuse such a list. */
  categoryId: string | null;
  pairs: number;
  /** Unique visitors of the last 30 days. */
  visits: number;
  /** The current number, not from 30 days. */
  watchers: number;
};

/** Every `ACTIVE` offer. Throws when the number read differs from `totalCount`. */
export async function fetchActiveOffers(
  counter: CallCounter,
  signal?: AbortSignal,
): Promise<AllegroActiveOffer[]> {
  const limit = 1000;
  const readPage = async (offset: number) =>
    OffersPageSchema.parse(
      await get(
        counter,
        "/sale/offers",
        { "publication.status": "ACTIVE", limit, offset },
        "Błąd podczas pobierania aktywnych ofert",
        signal,
      ),
    );

  return readWhole(async () => {
    const first = await readPage(0);
    const offsets: number[] = [];
    for (let offset = limit; offset < first.totalCount; offset += limit) {
      offsets.push(offset);
    }
    const rest = await mapLimit(offsets, PARALLEL_PAGES, readPage);
    const read = [first, ...rest].flatMap((page) => page.offers);
    const unique = new Map(read.map((offer) => [offer.id, offer]));
    if (
      unique.size !== read.length ||
      read.length !== first.totalCount ||
      rest.some((page) => page.totalCount !== first.totalCount)
    ) {
      throw new ListChangedError();
    }
    return [...unique.values()].map((offer) => ({
      id: offer.id,
      name: offer.name,
      externalId: offer.external?.id ?? null,
      categoryId: offer.category?.id ?? null,
      pairs: offer.stock?.available ?? 0,
      visits: offer.stats?.visitsCount ?? 0,
      watchers: offer.stats?.watchersCount ?? 0,
    }));
  }, "ofert");
}

// ---------- Promotion options ----------

const PromoOptionsPageSchema = z.object({
  promoOptions: z.array(
    z.object({
      offerId: z.string(),
      basePackage: z
        .object({
          id: z.string(),
          // One malformed start must not fail the whole list: the package still runs, only its start is unknown.
          validFrom: Iso.nullish().catch(null),
          validTo: Iso.nullish(),
          nextCycleDate: Iso.nullish(),
        })
        .nullish(),
      pendingChanges: z.unknown().optional(),
    }),
  ),
  totalCount: z.number().int().min(0),
});

/** A package that waits for the end of the running one: `pendingChanges.basePackage`. */
const PendingChangesSchema = z.object({
  basePackage: z.object({ id: z.string() }).nullish(),
});

export type AllegroPromoOption = {
  offerId: string;
  /** Null: no base package now. An offer that had one is on the list with null, one that never had is not there. */
  basePackage: {
    id: string;
    /** Null when Allegro did not give a valid one. */
    validFrom: string | null;
    /** Null while the package renews. */
    validTo: string | null;
    /** The next paid cycle. Null after the renewal is switched off. */
    nextCycleDate: string | null;
  } | null;
  hasPendingChanges: boolean;
  /** The base package that starts after the running one, which Allegro charges for. Null: none. */
  pendingBasePackageId: string | null;
};

/** The promotion options of every offer that ever had one, also ended and archived offers. */
export async function fetchPromoOptions(
  counter: CallCounter,
): Promise<AllegroPromoOption[]> {
  const limit = 5000;
  const readPage = async (offset: number) =>
    PromoOptionsPageSchema.parse(
      await get(
        counter,
        "/sale/offers/promo-options",
        { limit, offset },
        "Błąd podczas pobierania opcji promowania",
      ),
    );

  return readWhole(async () => {
    const first = await readPage(0);
    const offsets: number[] = [];
    for (let offset = limit; offset < first.totalCount; offset += limit) {
      offsets.push(offset);
    }
    const rest = await mapLimit(offsets, PARALLEL_PAGES, readPage);
    const read = [first, ...rest].flatMap((page) => page.promoOptions);
    const unique = new Map(read.map((option) => [option.offerId, option]));
    if (unique.size !== read.length || read.length !== first.totalCount) {
      throw new ListChangedError();
    }
    return [...unique.values()].map((option) => ({
      offerId: option.offerId,
      basePackage: option.basePackage
        ? {
            id: option.basePackage.id,
            validFrom: option.basePackage.validFrom ?? null,
            validTo: option.basePackage.validTo ?? null,
            nextCycleDate: option.basePackage.nextCycleDate ?? null,
          }
        : null,
      hasPendingChanges: option.pendingChanges != null,
      pendingBasePackageId:
        PendingChangesSchema.safeParse(option.pendingChanges).data?.basePackage
          ?.id ?? null,
    }));
  }, "opcji promowania");
}

// ---------- Orders ----------

/** Paid orders and every cancelled one count (spec F7 §11). `BOUGHT` and `FILLED_IN` are not paid yet. */
const COUNTED_ORDER_STATUSES = new Set(["READY_FOR_PROCESSING", "CANCELLED"]);

const OrdersPageSchema = z.object({
  checkoutForms: z.array(
    z.object({
      id: z.string(),
      status: z.string(),
      lineItems: z.array(
        z.object({
          offer: z.object({
            id: z.string(),
            external: z.object({ id: z.string() }).nullish(),
          }),
          boughtAt: Iso,
        }),
      ),
    }),
  ),
  totalCount: z.number().int().min(0),
});

/** One offer in one order. Quantity and the buyer are not read: we count orders. */
export type AllegroOrderLine = {
  orderId: string;
  offerId: string;
  /** The signature of the offer when it was bought: it places an order of an offer that has ended. */
  externalId: string | null;
  boughtAt: string;
};

/**
 * The orders with a line bought between `from` and `to`, in windows of 10 days (the date filter is the date of the
 * purchase, not of the payment). An offer counts once per order, with the earliest purchase date of its lines.
 */
export async function fetchOrderLines(
  counter: CallCounter,
  from: Date,
  to: Date,
): Promise<AllegroOrderLine[]> {
  const limit = 100;
  const windows = splitWindows(from, to, ORDER_WINDOW_DAYS);

  const readWindow = async ([start, end]: [Date, Date]) => {
    const lines: AllegroOrderLine[] = [];
    let expected = 0;
    let read = 0;
    for (let offset = 0; ; offset += limit) {
      if (offset + limit > MAX_RESULT_WINDOW) {
        throw new AllegroError(
          "Zbyt wiele zamówień w jednym oknie czasu, żeby je pobrać",
          0,
        );
      }
      const page = OrdersPageSchema.parse(
        await get(
          counter,
          "/order/checkout-forms",
          {
            "lineItems.boughtAt.gte": start.toISOString(),
            "lineItems.boughtAt.lte": end.toISOString(),
            sort: "lineItems.boughtAt",
            limit,
            offset,
          },
          "Błąd podczas pobierania zamówień",
        ),
      );
      expected = page.totalCount;
      read += page.checkoutForms.length;
      for (const order of page.checkoutForms) {
        if (!COUNTED_ORDER_STATUSES.has(order.status)) continue;
        for (const line of order.lineItems) {
          lines.push({
            orderId: order.id,
            offerId: line.offer.id,
            externalId: line.offer.external?.id ?? null,
            boughtAt: line.boughtAt,
          });
        }
      }
      if (page.checkoutForms.length < limit || read >= expected) break;
    }
    if (read !== expected) {
      throw new AllegroError(
        "Lista zamówień z Allegro zmieniła się w trakcie pobierania",
        0,
      );
    }
    return lines;
  };

  const all = (await mapLimit(windows, PARALLEL_PAGES, readWindow)).flat();
  const earliest = new Map<string, AllegroOrderLine>();
  for (const line of all) {
    const key = `${line.orderId}:${line.offerId}`;
    const known = earliest.get(key);
    if (!known || line.boughtAt < known.boughtAt) earliest.set(key, line);
  }
  return [...earliest.values()];
}

// ---------- Billing ----------

const BillingPageSchema = z.object({
  billingEntries: z.array(
    z.object({
      id: z.string(),
      occurredAt: Iso,
      type: z.object({ id: z.string() }),
      offer: z.object({ id: z.string() }).nullish(),
      value: z.object({ amount: z.string() }),
    }),
  ),
});

/** `FEA` is the 10-day highlight, `FE1` the flexible one (1 day). */
export type AllegroHighlightCharge = {
  type: "FEA" | "FE1";
  offerId: string;
  occurredAt: string;
  amountGrosze: number;
};

/**
 * The highlight charges between `from` and `to`, in windows of 30 days. Null when the account may not read the billing
 * (403): the page then works without the history before the panel.
 */
export async function fetchHighlightCharges(
  counter: CallCounter,
  from: Date,
  to: Date,
): Promise<AllegroHighlightCharge[] | null> {
  const limit = 100;
  const windows = splitWindows(from, to, BILLING_WINDOW_DAYS);

  const readWindow = async ([start, end]: [Date, Date]) => {
    const entries: z.infer<typeof BillingPageSchema>["billingEntries"] = [];
    for (let offset = 0; ; offset += limit) {
      if (offset + limit > MAX_RESULT_WINDOW) {
        throw new AllegroError(
          "Zbyt wiele opłat w jednym oknie czasu, żeby je pobrać",
          0,
        );
      }
      const page = BillingPageSchema.parse(
        await get(
          counter,
          "/billing/billing-entries",
          {
            "type.id": "FEA,FE1",
            "occurredAt.gte": start.toISOString(),
            "occurredAt.lte": end.toISOString(),
            limit,
            offset,
          },
          "Błąd podczas pobierania rozliczeń",
        ),
      );
      entries.push(...page.billingEntries);
      if (page.billingEntries.length < limit) return entries;
    }
  };

  try {
    const all = (await mapLimit(windows, 2, readWindow)).flat();
    const byId = new Map(all.map((entry) => [entry.id, entry]));
    const charges: AllegroHighlightCharge[] = [];
    for (const entry of byId.values()) {
      if (!entry.offer) continue;
      if (entry.type.id !== "FEA" && entry.type.id !== "FE1") continue;
      charges.push({
        type: entry.type.id,
        offerId: entry.offer.id,
        occurredAt: entry.occurredAt,
        amountGrosze: Math.round(Math.abs(Number(entry.value.amount)) * 100),
      });
    }
    return charges;
  } catch (error) {
    if (error instanceof AllegroError && error.status === 403) return null;
    throw error;
  }
}

/** Consecutive windows from `from` to `to`; the end of one is the start of the next. */
function splitWindows(from: Date, to: Date, days: number): [Date, Date][] {
  const windows: [Date, Date][] = [];
  for (
    let start = from.getTime();
    start < to.getTime();
    start += days * DAY_MS
  ) {
    windows.push([
      new Date(start),
      new Date(Math.min(start + days * DAY_MS, to.getTime())),
    ]);
  }
  return windows;
}
