import "server-only";

// F8 Z3 writes the bodies. A separate API from ShipX (`client.ts`): own keys (`getInpostGlobalEnv`) and an OAuth token
// valid for 599 s from POST /oauth2/token (form: grant_type=client_credentials, scope, client_id, client_secret).
// Sources: https://developers.inpost-group.com/returns, and calls on the stage environment on 2026-12-19.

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
  _request: InpostReturnRequest,
): Promise<InpostReturn> {
  throw new Error("Not implemented: inpost.createReturn");
}
