"use server";

import axios from "axios";
import { getAllegroUserAccessToken } from "./auth";
import { getSingleAllegroHeaders } from "./global";
import { redis } from "@/upstash/redis";
import {
  AllegroOrder,
  OrderDeliveryData,
  AllegroDeliveryData,
  Order,
} from "@/firebase/schemas/ordersSchemas";
import { createOrder, updateOrder } from "@/server-actions/orders/orders";
import { getDocumentsFromAdminDB } from "@/firebase/getters";
import { Offer } from "@/firebase/schemas/offersSchemas";
import { AllegroSalesChannel } from "@/lib/constants";
import { getAllegroOffer } from "./offers";
import { handleAllegroApiError } from "../errorHandlers";
import { parseExternalId } from "@/helpers/externalId";
import { generateOrderNumber } from "../helpers";
import { getCurrentDateTimeInPoland } from "@/helpers/datetime";

const ALLEGRO_API_BASE_URL = process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL!;

// Guard D-AL2-1: konto AL2 jest zamknięte, zamówienie AL2 nigdy nie trafia do API Allegro.
function assertAllegroAccountAL1(account: string): asserts account is "AL1" {
  if (account === "AL2") {
    throw new Error("Konto Allegro AL2 jest zamknięte");
  }
  if (account !== "AL1") {
    throw new Error("Nieprawidłowe konto Allegro.");
  }
}

export type lastEventId = {
  AL1?: string;
  AL2?: string;
};

export async function updateAllegroOrderStatus(
  orderId: string,
  status: string,
  account: "AL1"
): Promise<void> {
  assertAllegroAccountAL1(account);
  const accessToken = await getAllegroUserAccessToken(account);
  const headers = getSingleAllegroHeaders(accessToken);

  const url = `${ALLEGRO_API_BASE_URL}/order/checkout-forms/${orderId}/fulfillment`;

  await axios.put(url, { status }, { headers });
}

type AllegroOrderEvent = {
  id?: string;
  occurredAt: string;
  order?: { checkoutForm?: { id?: string } };
  salesChannel: "AL1";
};

export async function getAllegroOrderEvents(): Promise<{
  AL1: AllegroOrderEvent[];
}> {
  const AL1AccessToken = await getAllegroUserAccessToken("AL1");
  const headers = getSingleAllegroHeaders(AL1AccessToken);
  let url = `${ALLEGRO_API_BASE_URL}/order/events?type=READY_FOR_PROCESSING&type=BUYER_CANCELLED&type=AUTO_CANCELLED&limit=500`;
  const lastEventId: lastEventId | null = await redis.hgetall(
    "allegro:lastEventId"
  );
  if (lastEventId?.AL1) {
    url += `&from=${lastEventId.AL1}`;
  }

  try {
    const response = await axios.get<{
      events?: Omit<AllegroOrderEvent, "salesChannel">[];
    }>(url, { headers });

    const AL1Events: AllegroOrderEvent[] = (response.data.events || [])
      .map((event) => ({
        ...event,
        salesChannel: "AL1" as const,
      }))
      .sort(
        (a, b) =>
          new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
      );

    // Aktualizuj lastEventId tylko jeśli mamy eventy i są prawidłowe
    if (AL1Events.length > 0 && AL1Events[AL1Events.length - 1].id) {
      await redis.hset("allegro:lastEventId", {
        AL1: AL1Events[AL1Events.length - 1].id,
      });
      console.log(
        `Updated AL1 lastEventId to: ${AL1Events[AL1Events.length - 1].id}`
      );
    }

    return {
      AL1: AL1Events,
    };
  } catch (error) {
    console.error("Error fetching Allegro order events:", error);
    handleAllegroApiError(error, "Błąd podczas pobierania zdarzeń z Allegro");
    // Zwróć pustą strukturę w przypadku błędu, aby nie przerywać synchronizacji
    return {
      AL1: [],
    };
  }
}

export async function getAllegroOrderDetails(
  checkoutFormId: string,
  account: "AL1"
): Promise<AllegroOrder | undefined> {
  assertAllegroAccountAL1(account);
  const accessToken = await getAllegroUserAccessToken(account);
  const headers = getSingleAllegroHeaders(accessToken);
  const url = `${ALLEGRO_API_BASE_URL}/order/checkout-forms/${checkoutFormId}`;

  try {
    const response = await axios.get(url, { headers: headers });
    return response.data;
  } catch (err) {
    handleAllegroApiError(
      err,
      "Błąd podczas pobierania szczegółów zamówienia z Allegro"
    );
  }
}

export async function syncAllegroOrders() {
  try {
    // 1. Pobierz nowe zdarzenia
    const events = await getAllegroOrderEvents();
    if (!events) return;

    const allEvents = events.AL1 || [];

    // 2. Wyciągnij unikalne checkoutFormId z eventów
    const checkoutFormIds = Array.from(
      new Set(
        allEvents
          .map((event) => event.order?.checkoutForm?.id)
          .filter((id): id is string => Boolean(id))
      )
    );

    if (checkoutFormIds.length === 0) return;

    // 3. Sprawdź jednym zapytaniem które zamówienia już istnieją w Firestore
    const existingOrders = await getExistingOrdersByAllegroIds(checkoutFormIds);
    const existingAllegroIds = new Set(
      existingOrders?.map((order) => order.allegroId).filter(Boolean) || []
    );

    // 4. Podziel na nowe i istniejące
    const newEvents = allEvents.filter(
      (event) =>
        event.order?.checkoutForm?.id &&
        !existingAllegroIds.has(event.order.checkoutForm.id)
    );
    const existingEvents = allEvents.filter(
      (event) =>
        event.order?.checkoutForm?.id &&
        existingAllegroIds.has(event.order.checkoutForm.id)
    );

    if (!existingOrders) {
      console.warn(
        "No existing orders found, all events will be processed as new."
      );
      await processNewOrders(newEvents);
      return;
    }

    await Promise.all([
      processNewOrders(newEvents),
      processExistingOrders(existingEvents, existingOrders!),
    ]);

    console.log(
      `Processed ${newEvents.length} new orders and ${existingEvents.length} existing orders`
    );
  } catch (error) {
    console.error("Error syncing Allegro orders:", error);
    throw error;
  }
}

async function getExistingOrdersByAllegroIds(
  allegroIds: string[]
): Promise<Order[] | null> {
  // Firestore ma limit 10 elementów w zapytaniu "in", więc dzielimy na batche
  const batches = [];
  for (let i = 0; i < allegroIds.length; i += 10) {
    const batch = allegroIds.slice(i, i + 10);
    batches.push(
      getDocumentsFromAdminDB<Order>("orders", (colRef) => {
        return colRef.where("allegroId", "in", batch);
      })
    );
  }

  const results = await Promise.all(batches);
  const flatResults = results.reduce<Order[]>((acc, batch) => {
    if (batch) {
      acc.push(...batch);
    }
    return acc;
  }, []);

  return flatResults.length > 0 ? flatResults : null;
}

async function processNewOrders(events: AllegroOrderEvent[]) {
  const promises = events.map((event) =>
    createNewOrder(event.order!.checkoutForm!.id!, event.salesChannel)
  );

  // Wykonaj równolegle, ale ogranicz liczbę jednoczesnych requestów do API
  await executeInBatches(promises, 5);
}

async function processExistingOrders(
  events: AllegroOrderEvent[],
  existingOrders: Order[]
) {
  const orderMap = new Map(
    existingOrders.map((order) => [order.allegroId, order])
  );

  const promises = events
    .map((event) => {
      const checkoutFormId = event.order!.checkoutForm!.id!;
      const existingOrder = orderMap.get(checkoutFormId);
      if (existingOrder?.id) {
        return updateExistingOrder(
          checkoutFormId,
          existingOrder.id,
          event.salesChannel,
          existingOrder
        );
      }
      return Promise.resolve();
    })
    .filter(Boolean);

  await executeInBatches(promises, 5);
}

async function createNewOrder(
  checkoutFormId: string,
  salesChannel: "AL1"
) {
  try {
    const allegroOrderData = await getAllegroOrderDetails(
      checkoutFormId,
      salesChannel
    );
    if (!allegroOrderData) {
      console.warn(`No Allegro order data found for ${checkoutFormId}`);
      return;
    }

    // Przekształć dane z Allegro na format Order
    const orderData = await transformAllegroToOrder(
      allegroOrderData,
      salesChannel
    );

    await createOrder(orderData);
    console.log(`Created new order for checkoutFormId: ${checkoutFormId}`);
  } catch (error) {
    console.error(`Error creating order for ${checkoutFormId}:`, error);
    // Nie przerywaj przetwarzania innych zamówień
  }
}

async function updateExistingOrder(
  checkoutFormId: string,
  orderId: string,
  salesChannel: "AL1",
  existingOrder: Order
) {
  try {
    const allegroOrderData = await getAllegroOrderDetails(
      checkoutFormId,
      salesChannel
    );
    if (!allegroOrderData) return;

    // Przekształć dane z Allegro na format aktualizacji Order
    const updateData = transformAllegroToOrderUpdate(
      allegroOrderData,
      existingOrder
    );

    await updateOrder(orderId, updateData);
    console.log(
      `Updated order ${orderId} for checkoutFormId: ${checkoutFormId}`
    );
  } catch (error) {
    console.error(`Error updating order ${orderId}:`, error);
  }
}

async function executeInBatches<T>(
  promises: Promise<T>[],
  batchSize: number
): Promise<T[]> {
  const results: T[] = [];

  for (let i = 0; i < promises.length; i += batchSize) {
    const batch = promises.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch);
    results.push(...batchResults);
  }

  return results;
}

/**
 * Konwertuje dane dostawy z Allegro na format Order, przekształcając adres
 * @param allegroDelivery - Dane dostawy z Allegro
 * @returns Dane dostawy w formacie Order lub null
 */
function convertAllegroDeliveryToOrderDelivery(
  allegroDelivery: AllegroDeliveryData | null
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
    allegroDelivery.address.street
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
    /^(.+?)\s+(\d+[A-Za-z]?)(?:\s*\/\s*(\d+[A-Za-z]?))?$/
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
  salesChannel: "AL1"
): Promise<Order> {
  // Pobierz wszystkie oferty równolegle
  const lineItemsPromises = allegroOrder.lineItems.map(async (item) => {
    const allegroOffer = await getAllegroOffer(item.offer.id, salesChannel);
    if (
      !allegroOffer ||
      !allegroOffer.images ||
      allegroOffer.images.length === 0
    ) {
      throw new Error(`Offer not found for ID: ${item.offer.id}`);
    }
    const offerThumbnail = allegroOffer?.images[0];
    const { signature, size, SKU } = parseExternalId(
      item.offer.external?.id || ""
    );
    const offerResp = await getDocumentsFromAdminDB<Offer>("offers", (ref) =>
      ref.where("SKU", "==", SKU)
    );
    if (!offerResp) {
      console.log(`Offer not found for SKU: ${SKU}`);
    }
    const offer = offerResp?.[0];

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
  existingOrder: Order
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
    fulfillment: {
      status:
        allegroOrder.status === "CANCELLED"
          ? "CANCELLED"
          : existingOrder.fulfillment?.status || "NEW",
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
        (existingItem) => existingItem.id === item.id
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
