import "server-only";

// F8 Z3 writes the body. The same keys and token as `returns.ts`.
// Source: https://developers.inpost-group.com/tracking-events. Stage has no parcel movement, so the codes of a real
// return are not confirmed, nor that this API knows parcels made in ShipX (our outbound ones).

export const MAX_TRACKING_NUMBERS = 10;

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

/**
 * GET /tracking/v1/parcels?trackingNumbers=…&trackingNumbers=… (header `x-inpost-event-version`) for at most 10 numbers.
 * InPost answers `{ parcels: [{ trackingNumber, events: [{ eventCode, eventTimestamp }] }] }`. The keys of the result are
 * tracking numbers. A number that is missing has no events yet: a code that was not used gives 200 with an empty list.
 * `timeoutMs` covers the whole call with the token: a guest who waits for a page passes a short one. Throws InpostError
 * when InPost cannot be read in time.
 */
export async function getParcelDates(
  _trackingNumbers: string[],
  _options: { timeoutMs?: number } = {},
): Promise<Map<string, ParcelDates>> {
  throw new Error("Not implemented: inpost.getParcelDates");
}
