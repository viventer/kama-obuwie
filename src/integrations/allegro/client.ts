import "server-only";

import { getAllegroEnv } from "@/server/env";
import { AppError } from "@/server/errors";
import { getAllegroUserAccessToken } from "./auth";
import { type AllegroErrorItem, formatAllegroError } from "./errorHandlers";
import { getSingleAllegroHeaders } from "./global";
import { invalidateAllegroTokenCacheInternal } from "./tokenCache";

export type { AllegroErrorItem };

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
  /** An array repeats the parameter: `status=A&status=B`. */
  query?: Record<
    string,
    string | number | boolean | readonly string[] | undefined
  >;
  /** Sent as JSON. A `Uint8Array` is sent as it is (attachments): pass its `Content-Type` in `headers`. */
  body?: unknown;
  /** Overrides, e.g. a beta `Accept` or `Content-Type`. */
  headers?: Record<string, string>;
  /** What failed, in Polish: "Błąd podczas pobierania oferty". The Allegro messages follow it. */
  errorMessage: string;
  timeoutMs?: number;
  /** Cancels the request. It fails like one that Allegro did not answer, and it is never sent after the abort. */
  signal?: AbortSignal;
}

/** The only way to call the Allegro REST API. It does not check the panel session: the calling service authorizes. */
export async function allegroRequest<T>(request: AllegroRequest): Promise<T> {
  const response = await send(request);
  const text = await response.text().catch(() => {
    throw noAnswer(request.errorMessage);
  });
  return (text ? JSON.parse(text) : undefined) as T;
}

/** For binary answers, e.g. labels: pass `headers: { Accept: "application/octet-stream" }`. */
export async function allegroRequestFile(
  request: AllegroRequest,
): Promise<Buffer> {
  const response = await send(request);
  const content = await response.arrayBuffer().catch(() => {
    throw noAnswer(request.errorMessage);
  });
  return Buffer.from(content);
}

const noAnswer = (errorMessage: string) =>
  new AllegroError(`${errorMessage}: brak odpowiedzi Allegro`, 0);

async function send({
  method = "GET",
  path,
  query = {},
  body,
  headers,
  errorMessage,
  timeoutMs = 60_000,
  signal,
}: AllegroRequest): Promise<Response> {
  const url = new URL(
    `${getAllegroEnv().NEXT_PUBLIC_ALLEGRO_API_BASE_URL}${path}`,
  );
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value])
      url.searchParams.append(key, String(item));
  }
  const token = await getAllegroUserAccessToken();
  // A token refresh takes no signal, because an interrupted one could lose the refresh token.
  if (signal?.aborted) throw noAnswer(errorMessage);

  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { ...getSingleAllegroHeaders(token), ...headers },
      body:
        body === undefined
          ? undefined
          : body instanceof Uint8Array
            ? new Uint8Array(body)
            : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      cache: "no-store",
    });
  } catch {
    throw noAnswer(errorMessage);
  }
  if (response.ok) return response;

  if (response.status === 401) invalidateAllegroTokenCacheInternal();
  const errors = readErrors(await response.json().catch(() => null));
  if (signal?.aborted) throw noAnswer(errorMessage);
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
