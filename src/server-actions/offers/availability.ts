import "server-only";

import { revalidatePath } from "next/cache";
import { adminDB } from "@/firebase/firebaseAdmin";
import { Offer } from "@/firebase/schemas/offersSchemas";
import { Order } from "@/firebase/schemas/ordersSchemas";
import { SalesChannel } from "@/lib/constants";
import { publicEnv } from "@/lib/public-env";
import { editAllegroOfferInternal } from "../allegro/offersInternal";
import { changeIndividualSizeMerchantCenterAvailability } from "../merchantCenter/availabilityInternal";

// Wewnętrzna wersja (bez sprawdzania sesji) - wywoływana m.in. z createOrder
// (checkout/webhook/sync Allegro). Wersja dla klienta: syncOffersAvailability w offers.ts.

export const syncOffersAvailabilityInternal = async (
  orderItems: Order["lineItems"],
  salesChannel: SalesChannel,
  eventType: "order" | "return",
) => {
  // Konto AL2 jest zamknięte: nigdy nie wołamy jego API. Dla AL1 nie ma innych
  // kont do synchronizacji; dla AL2 (historyczne zamówienia) i POS/DTC
  // synchronizujemy tylko AL1.
  const otherChannels: "AL1"[] = salesChannel === "AL1" ? [] : ["AL1"];

  for (const item of orderItems) {
    const { SKU, size, allegroId: mainChannelOfferId } = item.offer;

    if (!SKU || !size) {
      console.warn(`Brak SKU lub rozmiaru dla produktu ${item.offer.id}`);
      continue;
    }

    try {
      // Pobierz ofertę z bazy danych na podstawie SKU
      const offersQuery = await adminDB
        .collection("offers")
        .where("SKU", "==", SKU)
        .limit(1)
        .get();

      if (offersQuery.empty) {
        console.warn(`Nie znaleziono oferty dla SKU: ${SKU}`);
        continue;
      }

      const offerDoc = offersQuery.docs[0];
      const offer = offerDoc.data() as Offer;
      const offerId = offerDoc.id;

      // Sprawdź czy rozmiar istnieje w dostępności
      if (!offer.availability?.[size]) {
        console.warn(`Rozmiar ${size} nie istnieje w ofercie ${SKU}`);
        continue;
      }

      const currentAvailability = parseInt(offer.availability[size].value);
      const newAvailability =
        eventType === "order"
          ? Math.max(0, currentAvailability - Number(item.quantity))
          : currentAvailability + Number(item.quantity);

      // Zaktualizuj dostępność w bazie danych
      await adminDB
        .collection("offers")
        .doc(offerId)
        .update({
          [`availability.${size}.value`]: newAvailability.toString(),
        });

      const productId =
        typeof offer.productId === "string" && offer.productId.trim()
          ? offer.productId
          : null;

      if (productId) {
        revalidatePath(`/product/${productId}`);
      } else {
        revalidatePath(`/product/${offerId}`);
      }

      // Zaktualizuj dostępność w Google Merchant Center
      if (
        offer?.isAddedToMerchantCenter &&
        offer.SKU &&
        publicEnv.nodeEnv === "production"
      ) {
        const isAvailable = newAvailability > 0 ? true : false;
        try {
          await changeIndividualSizeMerchantCenterAvailability(
            offer.SKU,
            size,
            isAvailable,
          );
        } catch (err) {
          console.error(
            `Błąd podczas aktualizacji dostępności w Google Merchant Center dla SKU: ${offer.SKU}, rozmiar: ${size}:`,
            err,
          );
        }
      }

      // Zaktualizuj dostępność na wszystkich przeciwnych kanałach Allegro
      const updateOfferData = {
        stock: {
          available: newAvailability,
          unit: "PAIR" as const,
        },
        publication: {
          status: newAvailability > 0 ? "ACTIVE" : "ENDED",
        },
      };

      for (const channel of otherChannels) {
        const channelOfferId = offer.allegroOffersIds?.[channel]?.[size];

        if (channelOfferId) {
          try {
            await editAllegroOfferInternal(
              channelOfferId,
              channel,
              updateOfferData,
            );
          } catch (error) {
            console.error(
              `Błąd podczas aktualizacji oferty Allegro ${channelOfferId} na kanale ${channel}:`,
              error,
            );
            // Nie przerywamy wykonywania funkcji, tylko logujemy błąd
          }
        } else {
          console.warn(
            `Brak ID oferty Allegro dla SKU: ${SKU}, rozmiar: ${size}, kanał: ${channel}`,
          );
        }
      }

      // W przypadku zwrotu, zaktualizuj również główny kanał (tylko jeśli to kanał Allegro)
      if (
        eventType === "return" &&
        mainChannelOfferId &&
        salesChannel === "AL1"
      ) {
        try {
          await editAllegroOfferInternal(
            mainChannelOfferId,
            salesChannel,
            updateOfferData,
          );
        } catch (error) {
          console.error(
            `Błąd podczas aktualizacji oferty Allegro ${mainChannelOfferId} na głównym kanale ${salesChannel}:`,
            error,
          );
        }
      }
    } catch (error) {
      console.error(`Błąd podczas przetwarzania produktu ${SKU}:`, error);
    }
  }
};
