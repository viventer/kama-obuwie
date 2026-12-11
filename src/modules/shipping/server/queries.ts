import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import { type Actor, authorize } from "@/server/auth/permissions";
import type { DeliveryService, PickupProposal } from "../schemas";

/** The Allegro Wysyłam delivery service behind a delivery method of an order, null when there is none. */
export async function getAllegroDeliveryService(
  actor: Actor,
  deliveryMethodId: string,
): Promise<DeliveryService | null> {
  authorize(actor, "panel.access");
  const { services } = await allegroRequest<{ services?: DeliveryService[] }>({
    path: "/shipment-management/delivery-services",
    errorMessage: "Błąd podczas pobierania usług przewoźników",
  });
  return (
    services?.find(
      (service) => service.id?.deliveryMethodId === deliveryMethodId,
    ) ?? null
  );
}

/** The pickup dates Allegro offers for a shipment. */
export async function getPickupProposals(
  actor: Actor,
  shipmentId: string,
): Promise<PickupProposal[]> {
  authorize(actor, "panel.access");
  const response = await allegroRequest<
    { proposals?: { proposalItems?: PickupProposal[] }[] }[]
  >({
    method: "POST",
    path: "/shipment-management/pickup-proposals",
    body: { shipmentIds: [shipmentId] },
    errorMessage: "Błąd podczas pobierania propozycji odbioru",
  });
  return response[0]?.proposals?.[0]?.proposalItems ?? [];
}
