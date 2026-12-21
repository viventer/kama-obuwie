import "server-only";

import { z } from "zod";
import { readAllegro, readable } from "./customer-service";

const ParcelSchema = z.object({
  waybill: z.string(),
  /** Missing when Allegro knows nothing about the parcel. */
  trackingDetails: z.object({ statuses: z.array(z.unknown()) }).nullish(),
});

const ParcelStatusSchema = z.object({
  /**
   * PENDING, IN_TRANSIT, RELEASED_FOR_DELIVERY, AVAILABLE_FOR_PICKUP, NOTICE_LEFT, ISSUE, DELIVERED, RETURNED
   */
  code: z.string(),
  occurredAt: z.iso.datetime({ offset: true }),
});
export type AllegroParcelStatus = z.output<typeof ParcelStatusSchema>;

export type AllegroParcel = {
  waybill: string;
  /** The newest one. Null: unknown. */
  status: AllegroParcelStatus | null;
  /** Only from the status DELIVERED. Null: not delivered or unknown, which are not told apart. */
  deliveredAt: string | null;
};

/**
 * Where the parcels of one carrier are. `carrierId` is the one of Allegro ("INPOST", "DPD"); an unknown one is an
 * `AllegroError` with status 400. A parcel that Allegro does not know comes back with nulls or not at all.
 */
export async function fetchParcels(
  carrierId: string,
  /** At most 20. */
  waybills: readonly string[],
): Promise<AllegroParcel[]> {
  const answer = await readAllegro(
    z.object({ waybills: z.array(z.unknown()) }),
    {
      path: `/order/carriers/${encodeURIComponent(carrierId)}/tracking`,
      query: { waybill: waybills },
      errorMessage: "Błąd podczas pobierania statusu przesyłki",
      timeoutMs: 30_000,
    },
  );
  return readable(ParcelSchema, answer.waybills).items.map(
    ({ waybill, trackingDetails }) => {
      // The order of the statuses is not documented.
      const statuses = readable(
        ParcelStatusSchema,
        trackingDetails?.statuses ?? [],
      ).items.sort(
        (a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
      );
      return {
        waybill,
        status: statuses[0] ?? null,
        deliveredAt:
          statuses.find(({ code }) => code === "DELIVERED")?.occurredAt ?? null,
      };
    },
  );
}
