import "server-only";

import { FieldPath, type Transaction } from "firebase-admin/firestore";
import type { SalesChannel } from "@/lib/constants";
import { publicEnv } from "@/lib/public-env";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import type { Offer } from "../schemas";
import { getAllegroOffer, patchAllegroOffer } from "./allegro/offers";
import { reportFailure } from "./failure";
import { syncGmcSizeAvailability } from "./gmc/sync";
import { revalidateProductPage } from "./store";

/** Sold or returned items, e.g. `lineItems` of an order. */
export type StockItem = {
  quantity: string | number;
  offer: {
    id?: string | null;
    SKU?: string | null;
    size?: string | null;
    /** Id of the Allegro offer the item was bought from. */
    allegroId?: string | null;
  };
};

type SoldStock = {
  offerId: string;
  offer: Offer;
  size: string;
  quantity: number;
  /** Pairs left after the sale. */
  available: number;
};

/**
 * Takes the sold pairs off the stock in the transaction that saves the order. It reads first, so call it before any
 * write. `refuseShortage` refuses the whole order when a pair is missing; without it the stock stops at zero, because
 * a pair sold on Allegro is already sold. Call `publishSoldStock` with the result after the commit. No access check:
 * guests buy too.
 */
export async function takeStock(
  transaction: Transaction,
  items: StockItem[],
  { refuseShortage }: { refuseShortage: boolean },
): Promise<SoldStock[]> {
  // One offer and size can be in several lines.
  const sold = new Map<
    string,
    { offerId: string; size: string; quantity: number }
  >();
  for (const { offer, quantity } of items) {
    if (!offer.id || !offer.size) {
      console.warn(
        "A line item without an offer or size does not change stock",
      );
      continue;
    }
    const key = `${offer.id}:${offer.size}`;
    const previous = sold.get(key)?.quantity ?? 0;
    sold.set(key, {
      offerId: offer.id,
      size: offer.size,
      quantity: previous + Number(quantity),
    });
  }
  if (sold.size === 0) return [];

  const ids = [...new Set([...sold.values()].map(({ offerId }) => offerId))];
  const docs = await transaction.getAll(
    ...ids.map((id) => adminDB.collection("offers").doc(id)),
  );
  const offers = new Map(
    docs.map((doc) => [doc.id, doc.data() as Offer | undefined]),
  );

  const taken: SoldStock[] = [];
  for (const { offerId, size, quantity } of sold.values()) {
    const offer = offers.get(offerId);
    const current = offer?.availability?.[size];
    const left = Number.parseInt(current?.value ?? "0", 10) - quantity;
    if (refuseShortage && !(left >= 0)) {
      throw new AppError(
        "CONFLICT",
        "Niektóre produkty są już niedostępne. Usuń je z koszyka przed złożeniem zamówienia.",
      );
    }
    if (!offer || !current) {
      console.warn(`No offer ${offerId} with size ${size}`);
      continue;
    }
    const available = Math.max(0, left || 0);
    transaction.update(
      adminDB.collection("offers").doc(offerId),
      new FieldPath("availability", size, "value"),
      String(available),
    );
    taken.push({ offerId, offer, size, quantity, available });
  }
  return taken;
}

/** Passes the sale to the shop pages, Google and Allegro. It never throws: the order is already saved. */
export async function publishSoldStock(
  sold: SoldStock[],
  salesChannel: SalesChannel,
): Promise<void> {
  for (const { offerId, offer, size, quantity, available } of sold) {
    const label = `${offer.SKU}, rozmiar ${size}`;
    const report = (error: unknown) => {
      reportFailure("offers.publishSoldStock", error, label);
    };
    try {
      revalidateProductPage(offerId, offer.productId);
    } catch (error) {
      report(error);
    }
    await updateGoogle(offer, size, available).catch(report);

    // Allegro already lowered the stock of an offer sold there.
    const allegroOfferId = offer.allegroOffersIds?.AL1?.[size];
    if (salesChannel !== "AL1" && allegroOfferId) {
      await lowerAllegroStock(allegroOfferId, quantity).catch(report);
    }
  }
}

/**
 * Subtracts the pairs instead of sending our stock: Allegro may have sold some since the last import of its orders. It
 * never activates an offer.
 */
async function lowerAllegroStock(id: string, quantity: number): Promise<void> {
  const { stock, publication } = await getAllegroOffer(id);
  if (stock.available === 0) return;
  const available = Math.max(0, stock.available - quantity);
  await patchAllegroOffer(id, {
    stock: { available, unit: stock.unit },
    ...(available === 0 &&
      publication?.status === "ACTIVE" && {
        publication: { status: "ENDED" },
      }),
  });
}

async function updateGoogle(
  offer: Offer,
  size: string,
  available: number,
): Promise<void> {
  if (!offer.SKU || !offer.isAddedToMerchantCenter) return;
  if (publicEnv.nodeEnv !== "production") return;
  await syncGmcSizeAvailability(offer.SKU, size, String(available));
}

/**
 * What happened to OUR stock of one returned item, whatever Google and Allegro did:
 * - SAVED: the pairs are back,
 * - MISSING: there is no such offer or size, so there is nothing to raise and a repeat does not help,
 * - FAILED: nothing was saved, a repeat is safe,
 * - UNKNOWN: the save broke off and may have happened, so a repeat could add the pairs twice.
 */
export type ReturnedStock = "SAVED" | "MISSING" | "FAILED" | "UNKNOWN";

/**
 * Puts returned items back on stock and passes it to Google and to Allegro. One failed item or side effect does not
 * stop the others: it is logged and returned as a warning. `stock` has one entry per item, in the order of `items`. The
 * caller authorizes.
 */
export async function returnStock(
  items: StockItem[],
  salesChannel: SalesChannel,
): Promise<{ warnings: string[]; stock: ReturnedStock[] }> {
  const warnings: string[] = [];
  const stock: ReturnedStock[] = [];
  for (const item of items) {
    const { SKU, size } = item.offer;
    if (!SKU || !size) {
      console.warn("A line item without SKU or size does not change stock");
      stock.push("MISSING");
      continue;
    }
    const label = `${SKU}, rozmiar ${size}`;
    const warn = (target: string) => (error: unknown) => {
      const reason = reportFailure("offers.changeAvailability", error, label);
      warnings.push(`${label} (${target}): ${reason}`);
    };

    let result: ReturnedStock = "FAILED";
    const report = (known: ReturnedStock) => {
      result = known;
    };
    await returnItem(item, SKU, size, salesChannel, warn, report).catch(
      warn("baza danych"),
    );
    stock.push(result);
  }
  return { warnings, stock };
}

async function returnItem(
  item: StockItem,
  SKU: string,
  size: string,
  salesChannel: SalesChannel,
  warn: (target: string) => (error: unknown) => void,
  report: (known: ReturnedStock) => void,
): Promise<void> {
  const saved = await addStock(SKU, size, Number(item.quantity), () =>
    report("UNKNOWN"),
  );
  report(saved ? "SAVED" : "MISSING");
  if (!saved) return;
  const { offerId, offer, available } = saved;
  revalidateProductPage(offerId, offer.productId);
  await updateGoogle(offer, size, available).catch(
    warn("Google Merchant Center"),
  );

  // Allegro does not raise the stock after a return.
  // The AL2 account is closed, so an old AL2 order changes only the AL1 offer.
  const allegroOfferId =
    salesChannel === "AL1"
      ? item.offer.allegroId
      : offer.allegroOffersIds?.AL1?.[size];
  if (!allegroOfferId) return;
  await patchAllegroOffer(allegroOfferId, getStockPatch(available)).catch(
    warn("Allegro"),
  );
}

/** An offer without stock is ended on Allegro and activated again when the stock is back. */
export function getStockPatch(available: number) {
  return {
    stock: { available, unit: "PAIR" as const },
    publication: {
      status: available > 0 ? ("ACTIVE" as const) : ("ENDED" as const),
    },
  };
}

/**
 * Returns null when there is no offer with this SKU or the offer does not have the size. Calls `onCommit` just before
 * the commit: an error after it does not prove that nothing was saved.
 */
async function addStock(
  SKU: string,
  size: string,
  quantity: number,
  onCommit: () => void,
) {
  const query = adminDB.collection("offers").where("SKU", "==", SKU).limit(1);

  // A sale at the same moment must not read the same stock.
  return adminDB.runTransaction(async (transaction) => {
    const doc = (await transaction.get(query)).docs[0];
    const offer = doc?.data() as Offer | undefined;
    const current = offer?.availability?.[size];
    if (!offer || !current) {
      console.warn(`No offer with SKU ${SKU} and size ${size}`);
      return null;
    }
    const available = Math.max(0, parseInt(current.value, 10) + quantity);
    transaction.update(
      doc.ref,
      new FieldPath("availability", size, "value"),
      String(available),
    );
    onCommit();
    return { offerId: doc.id, offer, available };
  });
}
