import "server-only";

import { FieldPath } from "firebase-admin/firestore";
import type { SalesChannel } from "@/lib/constants";
import { publicEnv } from "@/lib/public-env";
import { adminDB } from "@/server/firebase";
import type { Offer } from "../schemas";
import { patchAllegroOffer } from "./allegro/offers";
import { reportFailure } from "./failure";
import { syncGmcSizeAvailability } from "./gmc/sync";
import { revalidateProductPage } from "./store";

/** Sold or returned items, e.g. `lineItems` of an order. */
export type StockItem = {
  quantity: string | number;
  offer: {
    SKU?: string | null;
    size?: string | null;
    /** Id of the Allegro offer the item was bought from. */
    allegroId?: string | null;
  };
};

/**
 * Changes the stock of the items and passes it to Google and to Allegro. One failed item or side effect does not stop
 * the others: it is logged and returned as a warning. No access check: a guest order changes stock too. Panel code
 * uses `changeAvailability` from the service.
 */
export async function syncOffersAvailabilityInternal(
  items: StockItem[],
  salesChannel: SalesChannel,
  eventType: "order" | "return",
): Promise<{ warnings: string[] }> {
  const warnings: string[] = [];
  for (const item of items) {
    const { SKU, size } = item.offer;
    if (!SKU || !size) {
      console.warn("A line item without SKU or size does not change stock");
      continue;
    }
    const label = `${SKU}, rozmiar ${size}`;
    const warn = (target: string) => (error: unknown) => {
      const reason = reportFailure("offers.changeAvailability", error, label);
      warnings.push(`${label} (${target}): ${reason}`);
    };

    await changeItemStock(item, SKU, size, salesChannel, eventType, warn).catch(
      warn("baza danych"),
    );
  }
  return { warnings };
}

async function changeItemStock(
  item: StockItem,
  SKU: string,
  size: string,
  salesChannel: SalesChannel,
  eventType: "order" | "return",
  warn: (target: string) => (error: unknown) => void,
): Promise<void> {
  const saved = await saveStock(
    SKU,
    size,
    Number(item.quantity) * (eventType === "order" ? -1 : 1),
  );
  if (!saved) return;
  const { offerId, offer, available } = saved;
  revalidateProductPage(offerId, offer.productId);

  if (offer.isAddedToMerchantCenter && publicEnv.nodeEnv === "production") {
    await syncGmcSizeAvailability(SKU, size, String(available)).catch(
      warn("Google Merchant Center"),
    );
  }

  // Allegro already lowered the stock of an offer sold there, but it does not raise it after a return.
  // The AL2 account is closed, so an old AL2 order changes only the AL1 offer.
  const allegroOfferId =
    salesChannel !== "AL1"
      ? offer.allegroOffersIds?.AL1?.[size]
      : eventType === "return"
        ? item.offer.allegroId
        : undefined;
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

/** Returns null when there is no offer with this SKU or the offer does not have the size. */
async function saveStock(SKU: string, size: string, change: number) {
  const query = adminDB.collection("offers").where("SKU", "==", SKU).limit(1);

  // Two orders at once must not read the same stock.
  return adminDB.runTransaction(async (transaction) => {
    const doc = (await transaction.get(query)).docs[0];
    const offer = doc?.data() as Offer | undefined;
    const current = offer?.availability?.[size];
    if (!offer || !current) {
      console.warn(`No offer with SKU ${SKU} and size ${size}`);
      return null;
    }
    const available = Math.max(0, parseInt(current.value, 10) + change);
    transaction.update(
      doc.ref,
      new FieldPath("availability", size, "value"),
      String(available),
    );
    return { offerId: doc.id, offer, available };
  });
}
