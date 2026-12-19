import "server-only";

import { z } from "zod";
import { inpostGlobalRequest } from "./global-client";

// The same keys and token as `returns.ts`.
// Source: https://developers.inpost-group.com/tracking-events. Stage has no parcel movement, so the codes of a real
// return are not confirmed, nor that this API knows parcels made in ShipX (our outbound ones).

export const MAX_TRACKING_NUMBERS = 10;

/**
 * The only place that says which events mean what. A return is a parcel that the customer puts into a parcel locker and
 * that comes to our address. Taken from the official list of events, not confirmed on a real return:
 * - FMD.1001 "Ready for courier collection" is listed for LOCKER_POINT, so it is what the locker reports when the parcel
 *   is put in. FMD.1002 "Collected by courier" follows it, and counts when the first one is missing.
 * - EOL.1001 "Delivered" is listed for ADDRESS and LOGISTIC_CENTER, so it is the delivery to us. EOL.1002 to 1008 are
 *   other forms of delivery (collected, safe place, neighbour, verified recipient, other address, third party,
 *   letterbox). Which of them our return address gets is unknown.
 * - Not delivery: EOL.1009 (handover to another carrier, the journey goes on), EOL.9001 to 9004 (missing, damaged,
 *   destroyed, cancelled: nothing arrived) and LMD.* (a parcel that waits in a locker for its recipient).
 * An answer without any of these leaves the return as it was: an employee can still take the parcel with "Mam tę paczkę
 * u siebie".
 */
const SENT_EVENT_CODES: ReadonlySet<string> = new Set(["FMD.1001", "FMD.1002"]);
const DELIVERED_EVENT_CODES: ReadonlySet<string> = new Set(
  [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `EOL.${1000 + n}`),
);

/** What we take from the events of one parcel, UTC ISO. */
export type ParcelDates = {
  /** The first FMD.1001 (put into a locker) or FMD.1002 (taken by the courier). */
  sentAt: string | null;
  /**
   * The first EOL.1001 to EOL.1008. Not every EOL: 1009 is a handover and 9001 to 9004 mean missing, damaged, destroyed
   * or cancelled.
   */
  deliveredAt: string | null;
};

const TrackingAnswerSchema = z.object({
  parcels: z.array(
    z.object({
      trackingNumber: z.string(),
      events: z
        .array(z.object({ eventCode: z.string(), eventTimestamp: z.string() }))
        .nullish(),
    }),
  ),
});

/**
 * GET /tracking/v1/parcels?trackingNumbers=…&trackingNumbers=… for at most 10 numbers. No version of events is asked
 * for, so InPost sends the latest one, which holds the codes of every version.
 * InPost answers `{ parcels: [{ trackingNumber, events: [{ eventCode, eventTimestamp }] }] }`. The keys of the result are
 * tracking numbers. A number that is missing has no events yet: a code that was not used gives 200 with an empty list.
 * `timeoutMs` covers the whole call with the token: a guest who waits for a page passes a short one. Throws InpostError
 * when InPost cannot be read in time.
 */
export async function getParcelDates(
  trackingNumbers: string[],
  { timeoutMs }: { timeoutMs?: number } = {},
): Promise<Map<string, ParcelDates>> {
  if (trackingNumbers.length === 0) return new Map();
  if (trackingNumbers.length > MAX_TRACKING_NUMBERS) {
    throw new Error(
      `At most ${MAX_TRACKING_NUMBERS} tracking numbers per request.`,
    );
  }
  const { parcels } = await inpostGlobalRequest({
    path: "/tracking/v1/parcels",
    query: new URLSearchParams(
      trackingNumbers.map((number) => ["trackingNumbers", number]),
    ),
    schema: TrackingAnswerSchema,
    errorMessage: "Nie udało się odczytać statusów paczek z InPost",
    timeoutMs,
  });

  const dates = new Map<string, ParcelDates>();
  for (const { trackingNumber, events } of parcels) {
    const found = dates.get(trackingNumber) ?? {
      sentAt: null,
      deliveredAt: null,
    };
    for (const { eventCode, eventTimestamp } of events ?? []) {
      const at = Date.parse(eventTimestamp);
      if (Number.isNaN(at)) continue;
      const iso = new Date(at).toISOString();
      // Event order does not matter: the first of each kind counts.
      if (SENT_EVENT_CODES.has(eventCode) && isEarlier(iso, found.sentAt)) {
        found.sentAt = iso;
      }
      if (
        DELIVERED_EVENT_CODES.has(eventCode) &&
        isEarlier(iso, found.deliveredAt)
      ) {
        found.deliveredAt = iso;
      }
    }
    dates.set(trackingNumber, found);
  }
  return dates;
}

const isEarlier = (iso: string, than: string | null): boolean =>
  than === null || iso < than;
