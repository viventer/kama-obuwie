import { vi } from "vitest";
import type { StoredStoreReturn } from "@/modules/returns/schemas";
import type { Actor } from "@/server/auth/permissions";
import { fake } from "../../drivers/fakeServices";
import { buildMockupReturns } from "../../fixtures/returns";
import { seedOrder, seedStoreReturn } from "../../fixtures/seed";

// Shared by the tests of the InPost codes, the tracking of parcels and the job (F8 Z3).

export const panelUser = {
  kind: "user",
  userId: "u1",
  role: "VERIFIED",
} as const;
export const system: Actor = { kind: "system", name: "qstash" };

const DAY_MS = 24 * 60 * 60 * 1000;
export const daysAgo = (days: number): string =>
  new Date(Date.now() - days * DAY_MS).toISOString();

type ParcelInput = {
  /** The number InPost knows the parcel by. */
  trackingNumber: string;
  /** Days ago. The default is a code made 3 days ago, valid for 14. */
  expiresIn?: number;
  sentAt?: string;
};

/**
 * The orders of the mockups, and one return of an order of them as the base of other returns. `seedReturn` gives it
 * another id, status and parcels. A return without `parcels` keeps the ones of the mockup.
 */
export async function seedReturn(
  number: string,
  fields: Partial<Omit<StoredStoreReturn, "inpost">> & {
    parcels?: ParcelInput[];
  } = {},
): Promise<StoredStoreReturn> {
  const { orders, returns } = buildMockupReturns();
  const order = orders.find((candidate) => candidate.number === number);
  const base = returns.find((candidate) => candidate.orderNumber === number);
  if (!order || !base) throw new Error(`No mockup return for ${number}`);
  const { parcels, ...rest } = fields;
  const storeReturn: StoredStoreReturn = JSON.parse(
    JSON.stringify({
      ...base,
      ...rest,
      ...(parcels && {
        inpost: parcels.map(
          ({ trackingNumber, expiresIn = 11, sentAt }, i) => ({
            shipmentId: `shipment-${trackingNumber}`,
            code: `91000000${String(i).padStart(2, "0")}`,
            trackingNumber,
            createdAt: daysAgo(14 - expiresIn),
            expiresAt: daysAgo(-expiresIn),
            ...(sentAt && { sentAt }),
          }),
        ),
      }),
    }),
  );
  await Promise.all([
    seedOrder(order as Parameters<typeof seedOrder>[0]),
    seedStoreReturn(storeReturn),
  ]);
  return storeReturn;
}

/** What InPost reports for a parcel. Several events in the order given. */
export function setEvents(
  trackingNumber: string,
  ...events: [eventCode: string, daysAgo: number][]
): void {
  fake.inpostGlobal.events.set(
    trackingNumber,
    events.map(([eventCode, days]) => ({
      eventCode,
      eventTimestamp: daysAgo(days),
    })),
  );
}

/** Everything the code wrote to the console, to check that private data stayed out of it. */
export function spyOnLogs(): () => string {
  const spies = (["error", "warn", "log"] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => {}),
  );
  return () => JSON.stringify(spies.map((spy) => spy.mock.calls));
}
