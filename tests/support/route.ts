import { NextRequest } from "next/server";
import { createRequestContext, getRequestContext, withRequest, type RequestContext } from "./shims/next/request-context";

type RouteParams = Record<string, string | string[]>;
export type RouteHandler = (req: NextRequest, ctx: { params: Promise<RouteParams> }) => Response | Promise<Response>;

export interface CallRouteOptions {
  method?: string;
  /** Ścieżka z query, np. "/api/orders?x=1". */
  path?: string;
  params?: RouteParams;
  /** Obiekt -> JSON (Content-Type ustawiany automatycznie); string/FormData/Blob przekazywane bez zmian. */
  body?: unknown;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
}

export interface RouteResult {
  response: Response;
  status: number;
  json<T = unknown>(): Promise<T>;
  text(): Promise<string>;
  /** Kontekst żądania po wykonaniu: `setCookies`, `revalidations`. */
  context: RequestContext;
}

/** Ciasteczka wejściowe: te z bieżącego kontekstu (np. z `asRole`) plus `extra`. */
function inheritedCookies(extra?: Record<string, string>): Record<string, string> {
  return { ...Object.fromEntries(getRequestContext()?.cookies ?? []), ...extra };
}

/** Buduje prawdziwy `NextRequest` (używane też przez `signedQstashRequest`). */
export function buildRequest(
  options: Pick<CallRouteOptions, "method" | "path" | "body" | "headers" | "cookies"> = {},
): NextRequest {
  const headers = new Headers(options.headers);
  const cookies = inheritedCookies(options.cookies);
  const cookieHeader = Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
  if (cookieHeader && !headers.has("cookie")) headers.set("cookie", cookieHeader);

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (typeof options.body === "string" || options.body instanceof FormData || options.body instanceof Blob) {
      body = options.body;
    } else {
      body = JSON.stringify(options.body);
      if (!headers.has("content-type")) headers.set("content-type", "application/json");
    }
  }
  return new NextRequest(new URL(options.path ?? "/", "http://localhost:3000"), {
    method: options.method ?? (body === undefined ? "GET" : "POST"),
    headers,
    body,
  });
}

/** Woła handler trasy w procesie (bez routingu Next) wewnątrz kontekstu żądania. */
export async function callRoute(handler: RouteHandler, options: CallRouteOptions = {}): Promise<RouteResult> {
  return callRouteWithRequest(handler, buildRequest(options), options.params);
}

/** Jak `callRoute`, ale z gotowym żądaniem (np. podpisanym przez `signedQstashRequest`). */
export async function callRouteWithRequest(
  handler: RouteHandler,
  request: NextRequest,
  params: RouteParams = {},
): Promise<RouteResult> {
  const cookies = inheritedCookies();
  const context = createRequestContext({ cookies, headers: request.headers });
  const response = await withRequest(context, () => handler(request, { params: Promise.resolve(params) }));
  return {
    response,
    status: response.status,
    json: <T = unknown>() => response.clone().json() as Promise<T>,
    text: () => response.clone().text(),
    context,
  };
}
