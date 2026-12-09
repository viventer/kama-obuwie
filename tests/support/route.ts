import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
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

export interface ServedRoutes {
  url: string;
  close(): Promise<void>;
}

function headerMap(headers: IncomingMessage["headers"]): Record<string, string> {
  const mapped: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) mapped[name] = Array.isArray(value) ? value.join(", ") : value;
  }
  return mapped;
}

async function readBody(req: IncomingMessage): Promise<string | undefined> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks);
  return raw.length > 0 ? raw.toString("utf8") : undefined;
}

async function writeResponse(res: ServerResponse, result: RouteResult): Promise<void> {
  const headers: Record<string, string> = {};
  result.response.headers.forEach((value, name) => {
    headers[name] = value;
  });
  res.writeHead(result.status, headers);
  res.end(Buffer.from(await result.response.arrayBuffer()));
}

/**
 * Efemeryczny serwer HTTP w procesie testu. Klucz mapy: `METHOD /ścieżka`.
 * `qstash dev` (profil `qstash`) woła go przez `host.docker.internal`.
 * Nie zmienia `callRoute`: każde żądanie przechodzi przez ten sam helper.
 */
export function serveRoutes(routes: Record<string, RouteHandler>): Promise<ServedRoutes> {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "127.0.0.1"}`);
      const method = req.method ?? "GET";
      const handler = routes[`${method} ${url.pathname}`];
      if (!handler) {
        res.writeHead(404);
        res.end();
        return;
      }
      const result = await callRoute(handler, {
        method,
        path: `${url.pathname}${url.search}`,
        headers: headerMap(req.headers),
        body: await readBody(req),
      });
      await writeResponse(res, result);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("serveRoutes: brak portu"));
        return;
      }
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () => new Promise((done, stop) => server.close((error) => (error ? stop(error) : done()))),
      });
    });
  });
}
