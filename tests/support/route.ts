import { NextRequest } from "next/server";
import {
  createRequestContext,
  getRequestContext,
  withRequest,
  type RequestContext,
} from "./shims/next/request-context";

type RouteParams = Record<string, string | string[]>;
export type RouteHandler = (
  req: NextRequest,
  ctx: { params: Promise<RouteParams> },
) => Response | Promise<Response>;

export interface CallRouteOptions {
  method?: string;
  /** Path with query, e.g. "/api/orders?x=1". */
  path?: string;
  params?: RouteParams;
  /** Objects are sent as JSON; string, FormData and Blob are passed through. */
  body?: unknown;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
}

export interface RouteResult {
  response: Response;
  status: number;
  json<T = unknown>(): Promise<T>;
  text(): Promise<string>;
  /** Request context after the call (`setCookies`). */
  context: RequestContext;
}

/** Builds a real `NextRequest`. Cookies from the surrounding context (`asRole`) are merged with `options.cookies`. */
export function buildRequest(
  options: Pick<
    CallRouteOptions,
    "method" | "path" | "body" | "headers" | "cookies"
  > = {},
): NextRequest {
  const headers = new Headers(options.headers);
  const cookies = {
    ...Object.fromEntries(getRequestContext()?.cookies ?? []),
    ...options.cookies,
  };
  const cookieHeader = Object.entries(cookies)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("; ");
  if (cookieHeader && !headers.has("cookie"))
    headers.set("cookie", cookieHeader);

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (
      typeof options.body === "string" ||
      options.body instanceof FormData ||
      options.body instanceof Blob
    ) {
      body = options.body;
    } else {
      body = JSON.stringify(options.body);
      if (!headers.has("content-type"))
        headers.set("content-type", "application/json");
    }
  }
  return new NextRequest(
    new URL(options.path ?? "/", "http://localhost:3000"),
    {
      method: options.method ?? (body === undefined ? "GET" : "POST"),
      headers,
      body,
    },
  );
}

/** Calls a route handler in-process (no Next routing), inside a request context carrying the request's cookies. */
export function callRoute(
  handler: RouteHandler,
  options: CallRouteOptions = {},
): Promise<RouteResult> {
  return callRouteWithRequest(handler, buildRequest(options), options.params);
}

/** Like `callRoute`, with a prepared request (e.g. from `signedQstashRequest`). */
export async function callRouteWithRequest(
  handler: RouteHandler,
  request: NextRequest,
  params: RouteParams = {},
): Promise<RouteResult> {
  const cookies = Object.fromEntries(
    request.cookies.getAll().map(({ name, value }) => [name, value]),
  );
  const context = createRequestContext({ cookies });
  const response = await withRequest(context, () =>
    handler(request, { params: Promise.resolve(params) }),
  );
  return {
    response,
    status: response.status,
    json: <T = unknown>() => response.clone().json() as Promise<T>,
    text: () => response.clone().text(),
    context,
  };
}
