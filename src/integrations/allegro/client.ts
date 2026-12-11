import "server-only";

import { getAllegroEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { getAllegroUserAccessToken } from "./auth";
import { formatAllegroError } from "./errorHandlers";
import { getSingleAllegroHeaders } from "./global";
import {
  type AllegroAccount,
  invalidateAllegroTokenCacheInternal,
} from "./tokenCache";

export interface AllegroErrorItem {
  code: string;
  message: string;
  userMessage?: string | null;
  details?: string | null;
  path?: string | null;
}

/** A refused Allegro request. The message is in Polish and ready for the user; it holds no token and no raw response. */
export class AllegroError extends AppError {
  /** 0 when Allegro did not answer. */
  status: number;
  allegroErrors: AllegroErrorItem[];

  constructor(
    message: string,
    status: number,
    allegroErrors: AllegroErrorItem[] = [],
  ) {
    super("EXTERNAL", message);
    this.name = "AllegroError";
    this.status = status;
    this.allegroErrors = allegroErrors;
  }
}

export interface AllegroRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Path with a leading slash, e.g. `/sale/offers/123`. */
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  /** Overrides, e.g. a beta `Accept` or `Content-Type`. */
  headers?: Record<string, string>;
  /** What failed, in Polish: "Błąd podczas pobierania oferty". The Allegro messages follow it. */
  errorMessage: string;
  account?: AllegroAccount;
  timeoutMs?: number;
}

/** The only way to call the Allegro REST API. It does not check the panel session: the calling service authorizes. */
export async function allegroRequest<T>(request: AllegroRequest): Promise<T> {
  const response = await send(request);
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** For binary answers, e.g. labels: pass `headers: { Accept: "application/octet-stream" }`. */
export async function allegroRequestFile(
  request: AllegroRequest,
): Promise<Buffer> {
  return Buffer.from(await (await send(request)).arrayBuffer());
}

async function send({
  method = "GET",
  path,
  query = {},
  body,
  headers,
  errorMessage,
  account = "AL1",
  timeoutMs = 60_000,
}: AllegroRequest): Promise<Response> {
  const url = new URL(
    `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}${path}`,
  );
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  const token = await getAllegroUserAccessToken(account);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { ...getSingleAllegroHeaders(token), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
  } catch {
    throw new AllegroError(`${errorMessage}: brak odpowiedzi Allegro`, 0);
  }
  if (response.ok) return response;

  if (response.status === 401) invalidateAllegroTokenCacheInternal();
  const errors = readErrors(await response.json().catch(() => null));
  throw new AllegroError(
    errors.length
      ? formatAllegroError(errorMessage, errors)
      : `${errorMessage} (Allegro: ${response.status})`,
    response.status,
    errors,
  );
}

function readErrors(body: unknown): AllegroErrorItem[] {
  if (!body || typeof body !== "object") return [];
  if ("errors" in body && Array.isArray(body.errors)) return body.errors;
  if ("error" in body && typeof body.error === "string") {
    return [
      {
        code: body.error,
        message: body.error,
        userMessage: "Błąd autoryzacji. Sprawdź połączenie z Allegro.",
      },
    ];
  }
  return [];
}
