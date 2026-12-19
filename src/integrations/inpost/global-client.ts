import "server-only";

import type { z } from "zod";
import { getInpostGlobalEnv } from "@/server/env";
import { InpostError } from "./client";

// The Returns and Tracking API of InPost Global (F8). Another API than ShipX (`client.ts`): own keys and an OAuth token
// from POST /oauth2/token. It does not check the panel session: the calling service authorizes. The messages of its
// errors hold no token, no raw response and nothing from the request, so they can be logged and shown.

const SCOPE = "api:returns:read api:returns:write api:tracking:read";

/** The token lives 599 s. It is dropped a minute earlier, so a request never leaves with one that is about to expire. */
const TOKEN_MARGIN_MS = 60_000;

/** Of one request with its token. A guest who waits for a page passes a shorter one. */
const DEFAULT_TIMEOUT_MS = 20_000;

/** Of the login alone. It does not depend on the caller: the answer is shared with the ones that wait for the token. */
const LOGIN_TIMEOUT_MS = 10_000;

type CachedToken = { key: string; value: string; validUntil: number };

// One token per server instance. A request that needs it while another one asks for it waits for that answer.
let cached: CachedToken | null = null;
let pending: { key: string; token: Promise<string> } | null = null;

type GlobalRequest<T extends z.ZodType> = {
  method?: "GET" | "POST";
  /** With a leading slash, e.g. `/tracking/v1/parcels`. */
  path: string;
  query?: URLSearchParams;
  body?: unknown;
  /** The shape InPost answers with. Anything else is an error, because the caller could take wrong data for a result. */
  schema: T;
  /** What failed, in Polish: "Nie udało się utworzyć kodu zwrotu w InPost". */
  errorMessage: string;
  /** For the whole call, the token included. */
  timeoutMs?: number;
};

/**
 * Calls the API and returns the parsed answer. An answer without a status 2xx, without an answer at all or in another
 * shape is an `InpostError`: `status` 0 means that nothing came back (the result is not known), 401 is repeated once
 * with a new token, the rest is never repeated here.
 */
export async function inpostGlobalRequest<T extends z.ZodType>({
  method = "GET",
  path,
  query,
  body,
  schema,
  errorMessage,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: GlobalRequest<T>): Promise<z.output<T>> {
  const { INPOST_GLOBAL_BASE_URL } = getInpostGlobalEnv();
  const signal = AbortSignal.timeout(timeoutMs);
  const url = `${INPOST_GLOBAL_BASE_URL}${path}${query ? `?${query}` : ""}`;

  const send = async (): Promise<Response> => {
    const token = await getToken(signal, errorMessage);
    try {
      return await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          ...(body !== undefined && { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
        cache: "no-store",
      });
    } catch {
      throw new InpostError(`${errorMessage}: brak odpowiedzi InPost`, 0);
    }
  };

  let response = await send();
  if (response.status === 401) {
    // A token that InPost does not know any more (a restart on its side). Nothing was done, so asking again is safe.
    cached = null;
    response = await send();
  }
  if (!response.ok) {
    throw new InpostError(
      `${errorMessage} (InPost: ${response.status})`,
      response.status,
    );
  }
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) {
    throw new InpostError(
      `${errorMessage}: InPost odpowiedział w nieoczekiwanym formacie`,
      response.status,
    );
  }
  return parsed.data;
}

async function getToken(
  signal: AbortSignal,
  errorMessage: string,
): Promise<string> {
  const { INPOST_GLOBAL_BASE_URL, INPOST_GLOBAL_CLIENT_ID } =
    getInpostGlobalEnv();
  const key = `${INPOST_GLOBAL_BASE_URL} ${INPOST_GLOBAL_CLIENT_ID}`;
  if (cached?.key === key && cached.validUntil > Date.now()) {
    return cached.value;
  }
  if (pending?.key !== key) {
    const token = requestToken(key, errorMessage).finally(() => {
      pending = null;
    });
    pending = { key, token };
  }
  const { token } = pending;
  // The caller's time is over while the login goes on: the login is not cancelled, the next call may use its answer.
  return new Promise<string>((resolve, reject) => {
    const giveUp = () =>
      reject(new InpostError(`${errorMessage}: brak odpowiedzi InPost`, 0));
    if (signal.aborted) return giveUp();
    signal.addEventListener("abort", giveUp, { once: true });
    token.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", giveUp);
    });
  });
}

async function requestToken(
  key: string,
  errorMessage: string,
): Promise<string> {
  const env = getInpostGlobalEnv();
  let response: Response;
  try {
    response = await fetch(`${env.INPOST_GLOBAL_BASE_URL}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        scope: SCOPE,
        client_id: env.INPOST_GLOBAL_CLIENT_ID,
        client_secret: env.INPOST_GLOBAL_CLIENT_SECRET,
      }),
      signal: AbortSignal.timeout(LOGIN_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new InpostError(`${errorMessage}: brak odpowiedzi InPost`, 0);
  }
  if (!response.ok) {
    throw new InpostError(
      `${errorMessage}: logowanie do InPost nie powiodło się (InPost: ${response.status})`,
      response.status,
    );
  }
  const body = (await response.json().catch(() => null)) as {
    access_token?: unknown;
    expires_in?: unknown;
  } | null;
  if (typeof body?.access_token !== "string" || !body.access_token) {
    throw new InpostError(
      `${errorMessage}: logowanie do InPost nie powiodło się`,
      response.status,
    );
  }
  const lifeMs =
    typeof body.expires_in === "number" && body.expires_in > 0
      ? body.expires_in * 1000
      : 599_000;
  cached = {
    key,
    value: body.access_token,
    validUntil: Date.now() + Math.max(0, lifeMs - TOKEN_MARGIN_MS),
  };
  return body.access_token;
}
