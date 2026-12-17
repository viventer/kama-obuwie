import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import { getCurrentDateTimeInPoland } from "@/lib/datetime";
import { parseExternalId } from "@/modules/offers/externalId";
import { Offer } from "@/modules/offers/schemas";
import { getAllegroOffer } from "@/modules/offers/server/queries";
import { type Actor, authorize } from "@/server/auth/permissions";
import { logError } from "@/server/errors";
import { getDocumentsFromAdminDB } from "@/server/firestore";
import { redis } from "@/server/redis";
import { generateOrderNumber } from "../orderNumber";
import {
  AllegroDeliveryData,
  AllegroOrder,
  Order,
  OrderDeliveryData,
  StoredOrder,
} from "../schemas";
import { createOrder } from "./createOrder";
import { getOrdersByAllegroIds } from "./queries";
import { updateOrder } from "./updateOrder";

type AllegroOrderEvent = {
  id?: string;
  type?: string;
  occurredAt: string;
  order?: { checkoutForm?: { id?: string } };
};

// FULFILLMENT_STATUS_CHANGED brings the status set in Allegro Sales Center, also the echo of a status the panel sent.
const EVENTS_PATH =
  "/order/events?type=READY_FOR_PROCESSING&type=BUYER_CANCELLED&type=AUTO_CANCELLED&type=FULFILLMENT_STATUS_CHANGED&limit=500";

/** The events since the last call, oldest first. It moves the cursor, so each event is returned once. */
async function takeAllegroOrderEvents(): Promise<AllegroOrderEvent[]> {
  const cursor = await redis.hgetall<{ AL1?: string }>("allegro:lastEventId");
  const { events = [] } = await allegroRequest<{
    events?: AllegroOrderEvent[];
  }>({
    path: EVENTS_PATH,
    query: { from: cursor?.AL1 },
    errorMessage: "Błąd podczas pobierania zdarzeń z Allegro",
  });

  events.sort(
    (a, b) =>
      new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime(),
  );

  const lastId = events.at(-1)?.id;
  if (lastId) {
    await redis.hset("allegro:lastEventId", { AL1: lastId });
    console.log(`Updated AL1 lastEventId to: ${lastId}`);
  }
  return events;
}

function getAllegroOrderDetails(checkoutFormId: string): Promise<AllegroOrder> {
  return allegroRequest<AllegroOrder>({
    path: `/order/checkout-forms/${checkoutFormId}`,
    errorMessage: "Błąd podczas pobierania szczegółów zamówienia z Allegro",
  });
}

export async function syncAllegroOrders(actor: Actor): Promise<void> {
  // Before the first step: errors of single orders are only logged, after the event cursor has already moved.
  authorize(actor, "panel.access");

  const events = await takeAllegroOrderEvents();
  // One order can have several events, e.g. paid and then cancelled. It must be imported once.
  const allegroIds = [
    ...new Set(
      events
        .map((event) => event.order?.checkoutForm?.id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  // A status change alone never imports an order: it may be one sold before the app, and an import takes stock.
  const importable = new Set(
    events
      .filter((event) => event.type !== "FULFILLMENT_STATUS_CHANGED")
      .map((event) => event.order?.checkoutForm?.id),
  );
  if (allegroIds.length === 0) return;

  const existingOrders = new Map(
    (await getOrdersByAllegroIds(actor, allegroIds)).map((order) => [
      order.allegroId,
      order,
    ]),
  );

  // At most 5 orders at once, to spare the Allegro API.
  for (let i = 0; i < allegroIds.length; i += 5) {
    await Promise.all(
      allegroIds.slice(i, i + 5).map((allegroId) => {
        const existing = existingOrders.get(allegroId);
        if (existing) return updateExistingOrder(actor, allegroId, existing);
        return importable.has(allegroId) ? createNewOrder(allegroId) : null;
      }),
    );
  }

  console.log(
    `Processed ${allegroIds.filter((id) => !existingOrders.has(id) && importable.has(id)).length} new orders and ${existingOrders.size} existing orders`,
  );
}

async function createNewOrder(checkoutFormId: string) {
  try {
    // The cron and an open "new orders" page can take the same event at the same moment.
    const isFirst = await redis.set(
      `allegro:orderImport:${checkoutFormId}`,
      1,
      {
        nx: true,
        ex: 300,
      },
    );
    if (!isFirst) return;

    const allegroOrder = await getAllegroOrderDetails(checkoutFormId);
    await createOrder(await transformAllegroToOrder(allegroOrder, "AL1"));
    console.log(`Created new order for checkoutFormId: ${checkoutFormId}`);
  } catch (error) {
    // Nie przerywaj przetwarzania innych zamówień
    logError("orders.importAllegroOrder", error, checkoutFormId);
  }
}

async function updateExistingOrder(
  actor: Actor,
  checkoutFormId: string,
  existingOrder: StoredOrder,
) {
  try {
    const allegroOrder = await getAllegroOrderDetails(checkoutFormId);
    await updateOrder(
      actor,
      existingOrder.id,
      transformAllegroToOrderUpdate(allegroOrder, existingOrder),
    );
    console.log(
      `Updated order ${existingOrder.id} for checkoutFormId: ${checkoutFormId}`,
    );
  } catch (error) {
    logError("orders.updateAllegroOrder", error, existingOrder.id);
  }
}

/**
 * Konwertuje dane dostawy z Allegro na format Order, przekształcając adres
 * @param allegroDelivery - Dane dostawy z Allegro
 * @returns Dane dostawy w formacie Order lub null
 */
function convertAllegroDeliveryToOrderDelivery(
  allegroDelivery: AllegroDeliveryData | null,
): OrderDeliveryData | null {
  if (!allegroDelivery) return null;

  const method = allegroDelivery.pickupPoint?.name ? "parcelLocker" : "courier";

  if (!allegroDelivery.address) {
    return {
      ...allegroDelivery,
      method,
    } as OrderDeliveryData;
  }

  const { street, buildingNumber, apartmentNumber } = parseAllegroStreet(
    allegroDelivery.address.street,
  );

  const address: OrderDeliveryData["address"] = {
    ...allegroDelivery.address,
    street,
    buildingNumber,
  };

  if (apartmentNumber) {
    address.apartmentNumber = apartmentNumber;
  }

  return {
    ...allegroDelivery,
    method,
    allegroMethod: allegroDelivery.method,
    address,
  };
}

/**
 * Parsuje adres z Allegro, wyodrębniając nazwę ulicy, numer budynku i numer mieszkania
 * @param streetWithNumber - Pełna nazwa ulicy z numerem z Allegro (np. "Kwiatowa 14" lub "Kwiatowa 14B / 39")
 * @returns Obiekt z wyodrębnionymi danymi: street, buildingNumber, apartmentNumber
 */
function parseAllegroStreet(streetWithNumber: string): {
  street: string;
  buildingNumber: string;
  apartmentNumber?: string;
} {
  // Usuń nadmiarowe białe znaki
  const normalized = streetWithNumber.trim().replace(/\s+/g, " ");

  // Wzorzec: nazwa ulicy, następnie numer budynku (może zawierać litery), opcjonalnie / numer mieszkania
  // Przykłady: "Kwiatowa 14", "Kwiatowa 14B", "Kwiatowa 14 / 39", "Kwiatowa 14B / 39"
  const match = normalized.match(
    /^(.+?)\s+(\d+[A-Za-z]?)(?:\s*\/\s*(\d+[A-Za-z]?))?$/,
  );

  if (match) {
    const [, street, buildingNumber, apartmentNumber] = match;
    return {
      street: street.trim(),
      buildingNumber: buildingNumber.trim(),
      apartmentNumber: apartmentNumber?.trim(),
    };
  }

  // Jeśli nie udało się sparsować, zwróć całą wartość jako nazwę ulicy
  // (na wypadek nietypowych formatów)
  return {
    street: normalized,
    buildingNumber: "",
    apartmentNumber: undefined,
  };
}

async function transformAllegroToOrder(
  allegroOrder: AllegroOrder,
  salesChannel: "AL1",
): Promise<Order> {
  // Pobierz wszystkie oferty równolegle
  const lineItemsPromises = allegroOrder.lineItems.map(async (item) => {
    const allegroOffer = await getAllegroOffer(item.offer.id);
    if (!allegroOffer?.images || allegroOffer.images.length === 0) {
      throw new Error(`Offer not found for ID: ${item.offer.id}`);
    }
    const offerThumbnail = allegroOffer?.images[0];
    const { signature, size, SKU } = parseExternalId(
      item.offer.external?.id || "",
    );
    const offerResp = await getDocumentsFromAdminDB<Offer>("offers", (ref) =>
      ref.where("SKU", "==", SKU),
    );
    const offer = offerResp[0];
    if (!offer) {
      console.log(`Offer not found for SKU: ${SKU}`);
    }

    return {
      id: item.id,
      offer: {
        thumbnail: offerThumbnail,
        id: offer?.id || null,
        signature,
        name: item.offer.name,
        allegroId: item.offer.id,
        SKU: SKU || null,
        size: size || null,
      },
      quantity: item.quantity,
      originalPrice: item.originalPrice,
      price: item.price,
      reconcilation: item.reconcilation || null,
      discount: item.discount || null,
    };
  });

  const lineItems = await Promise.all(lineItemsPromises);

  // Przekształć adres Allegro na format Order
  const delivery = convertAllegroDeliveryToOrderDelivery(allegroOrder.delivery);

  return {
    allegroId: allegroOrder.id,
    messageToSeller: {
      content: allegroOrder.messageToSeller,
      isRead: false,
    },
    buyer: allegroOrder.buyer,
    allegroPayment: allegroOrder.payment,
    paymentType:
      allegroOrder?.payment?.type === "CASH_ON_DELIVERY"
        ? "COD"
        : "ALLEGRO_ONLINE",
    allegroStatus: allegroOrder.status,
    fulfillment: allegroOrder.fulfillment,
    delivery: delivery,
    invoice: allegroOrder.invoice?.required
      ? {
          ...allegroOrder.invoice,
          isAdded: false,
          sendingMethod: "inBox",
        }
      : null,
    lineItems: lineItems,
    allegroSurcharges: allegroOrder.surcharges,
    summary: allegroOrder.summary,
    createdAt: allegroOrder.updatedAt || getCurrentDateTimeInPoland(),
    updatedAt: allegroOrder.updatedAt,
    salesChannel: salesChannel,
    number: generateOrderNumber(salesChannel),
  };
}

function transformAllegroToOrderUpdate(
  allegroOrder: AllegroOrder,
  existingOrder: StoredOrder,
): Partial<Order> {
  // Przekształć adres Allegro na format Order
  const delivery = convertAllegroDeliveryToOrderDelivery(allegroOrder.delivery);

  return {
    messageToSeller: {
      content: allegroOrder.messageToSeller,
      isRead: existingOrder.messageToSeller?.isRead || false,
    },
    allegroPayment: allegroOrder.payment,
    allegroStatus: allegroOrder.status,
    // The panel sends every status change to Allegro, so the Allegro status is the newest one, also when it was
    // set in Allegro Sales Center.
    fulfillment: {
      status:
        allegroOrder.status === "CANCELLED"
          ? "CANCELLED"
          : allegroOrder.fulfillment?.status ||
            existingOrder.fulfillment?.status ||
            "NEW",
    },
    delivery: delivery,
    invoice: allegroOrder.invoice?.required
      ? {
          ...allegroOrder.invoice,
          isAdded: existingOrder.invoice?.isAdded || false,
          sendingMethod: existingOrder.invoice?.sendingMethod || "inBox",
        }
      : null,
    lineItems: allegroOrder.lineItems.map((item) => {
      const existingLineItem = existingOrder.lineItems.find(
        (existingItem) => existingItem.id === item.id,
      );
      const { signature } = parseExternalId(item.offer.external?.id || "");

      return {
        id: item.id,
        offer: {
          thumbnail: existingLineItem?.offer?.thumbnail || "", // Zachowaj istniejącą miniaturkę
          id: existingLineItem?.offer?.id || "",
          SKU: existingLineItem?.offer?.SKU || null,
          size: existingLineItem?.offer?.size || null,
          signature,
          name: item.offer.name,
          allegroId: item.offer.id,
        },
        quantity: item.quantity,
        originalPrice: item.originalPrice,
        price: item.price,
        reconcilation: item.reconcilation || null,
        discount: item.discount || null,
      };
    }),
    allegroSurcharges: allegroOrder.surcharges,
    summary: allegroOrder.summary,
    updatedAt: getCurrentDateTimeInPoland(),
  };
}
