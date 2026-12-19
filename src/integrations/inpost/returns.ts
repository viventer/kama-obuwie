import "server-only";

import { z } from "zod";
import { getInpostGlobalEnv } from "@/server/env";
import { InpostError } from "./client";
import { inpostGlobalRequest } from "./global-client";

// A separate API from ShipX (`client.ts`): own keys (`getInpostGlobalEnv`) and an OAuth token valid for 599 s, see
// `global-client.ts`. Sources: https://developers.inpost-group.com/returns, and calls on the stage environment on
// 2026-12-19.

export type InpostReturnRequest = {
  sender: {
    email: string;
    /** E.164, e.g. +48600100200. Required by InPost. */
    phone: string;
    firstName?: string;
    lastName?: string;
  };
  orderNumber: string;
  /** UTC ISO, at least 7 days ahead. */
  expiresAt: string;
};

export type InpostReturn = {
  shipmentId: string;
  /** `dropOffCode`, 10 digits. */
  code: string;
  trackingNumber: string;
  /** Save this one: stage answered with one hour less than requested. */
  expiresAt: string;
};

/**
 * POST /returns/v1/organizations/{organizationId}/shipments with `origin.countryCode` "PL" (400 without it). Success is
 * HTTP 200, not the documented 201. InPost has no protection against creating a return twice, so never repeat a request
 * without an answer. Throws InpostError; `status` 0 or 5xx means that the result is not known.
 */
export async function createInpostReturn(
  request: InpostReturnRequest,
): Promise<InpostReturn> {
  const { INPOST_GLOBAL_ORGANIZATION_ID } = getInpostGlobalEnv();
  const { sender, orderNumber, expiresAt } = request;
  return toReturn(
    await inpostGlobalRequest({
      method: "POST",
      path: `/returns/v1/organizations/${encodeURIComponent(INPOST_GLOBAL_ORGANIZATION_ID)}/shipments`,
      body: {
        sender,
        // The return address, the size and the rest come from the settings of the account.
        origin: { countryCode: "PL" },
        references: { orderNumber },
        enableDropOffCode: true,
        expirationDate: expiresAt,
      },
      schema: ShipmentSchema,
      errorMessage: "Nie udało się utworzyć kodu zwrotu w InPost",
    }),
  );
}

/** GET /returns/v1/organizations/{organizationId}/shipments/{shipmentId}. The same fields as creating it, no status. */
export async function getInpostReturn(
  shipmentId: string,
): Promise<InpostReturn> {
  const { INPOST_GLOBAL_ORGANIZATION_ID } = getInpostGlobalEnv();
  return toReturn(
    await inpostGlobalRequest({
      path: `/returns/v1/organizations/${encodeURIComponent(INPOST_GLOBAL_ORGANIZATION_ID)}/shipments/${encodeURIComponent(shipmentId)}`,
      schema: ShipmentSchema,
      errorMessage: "Nie udało się odczytać zwrotu z InPost",
    }),
  );
}

/** The answer of both operations. A code needs the first parcel with its drop-off code. */
const ShipmentSchema = z.object({
  id: z.string().min(1),
  expirationDate: z.string().min(1),
  parcels: z
    .array(
      z.object({
        trackingNumber: z.string().min(1),
        dropOffCode: z.string().min(1),
      }),
    )
    .min(1),
});

function toReturn({
  id,
  expirationDate,
  parcels: [parcel],
}: z.output<typeof ShipmentSchema>): InpostReturn {
  const expires = new Date(expirationDate);
  if (Number.isNaN(expires.getTime())) {
    throw new InpostError(
      "Nie udało się odczytać kodu zwrotu z InPost: InPost odpowiedział w nieoczekiwanym formacie",
      200,
    );
  }
  return {
    shipmentId: id,
    code: parcel.dropOffCode,
    trackingNumber: parcel.trackingNumber,
    expiresAt: expires.toISOString(),
  };
}
