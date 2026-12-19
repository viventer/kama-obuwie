import type { IncomingHttpHeaders } from "node:http";

/**
 * The stand-in for the Returns and Tracking API of InPost (F8), another API than ShipX. It repeats what the stage
 * environment did on 2026-12-19 (F8 progress.md) where that differs from the specification.
 */
type Reply = { status: number; body: object } | "lost" | "ignored";

const TOKEN = "fake-inpost-global-token";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** The only organization the fake login has a relation to. */
export const INPOST_GLOBAL_ORGANIZATION_ID =
  "00000000-0000-4000-8000-0000000000aa";

type FakeReturn = {
  id: string;
  code: string;
  trackingNumber: string;
  /** One hour less than requested, as on stage. */
  expirationDate: string;
  /** The body of the request. */
  request: Record<string, unknown>;
};

export const initialInpostGlobal = () => ({
  mode: {
    token: "ok" as "ok" | "down",
    /** lost creates the return and drops the response; reject answers 400; down answers 500. Both create nothing. */
    create: "ok" as "ok" | "lost" | "reject" | "down",
    read: "ok" as "ok" | "down",
    /** ignored never answers. */
    tracking: "ok" as "ok" | "reject" | "down" | "ignored",
  },
  /** In the order of creation: ids ...0001, codes 4000000001, tracking numbers RETURN1, and so on. */
  returns: [] as FakeReturn[],
  /** Events by tracking number, also of parcels this fake did not create. Without an entry: no events. */
  events: new Map<string, { eventCode: string; eventTimestamp: string }[]>(),
});

/** Null: the request is not for this API. */
export function answerInpostGlobal(
  state: ReturnType<typeof initialInpostGlobal>,
  request: {
    method: string;
    url: URL;
    headers: IncomingHttpHeaders;
    body: Record<string, unknown>;
  },
): Reply | null {
  const { method, url, headers, body } = request;
  const { pathname } = url;
  const down: Reply = { status: 500, body: { status: 500, error: "down" } };

  if (method === "POST" && pathname === "/oauth2/token") {
    if (state.mode.token === "down") return down;
    return {
      status: 200,
      body: { access_token: TOKEN, token_type: "Bearer", expires_in: 599 },
    };
  }
  const shipments =
    /^\/returns\/v1\/organizations\/([^/]+)\/shipments(?:\/([^/]+))?$/.exec(
      pathname,
    );
  const tracking = method === "GET" && pathname === "/tracking/v1/parcels";
  if (!shipments && !tracking) return null;
  if (headers.authorization !== `Bearer ${TOKEN}`)
    return { status: 401, body: { status: 401, error: "unauthorized" } };

  if (!shipments) return answerTracking(state, url) ?? down;
  const [, organizationId, shipmentId] = shipments;
  if (organizationId !== INPOST_GLOBAL_ORGANIZATION_ID)
    return {
      status: 403,
      body: {
        status: 403,
        error: "forbidden",
        message: "No relation: returns_api to organization",
      },
    };
  if (method === "POST" && !shipmentId)
    return createReturn(state, body) ?? down;
  if (method !== "GET" || !shipmentId) return null;
  if (state.mode.read === "down") return down;
  const found = state.returns.find(({ id }) => id === shipmentId);
  return found
    ? { status: 200, body: toAnswer(found) }
    : { status: 404, body: { status: 404, error: "resource_not_found" } };
}

function createReturn(
  state: ReturnType<typeof initialInpostGlobal>,
  body: Record<string, unknown>,
): Reply | null {
  if (state.mode.create === "down") return null;
  const { sender, origin, expirationDate } = body as {
    sender?: { email?: string; phone?: string };
    origin?: { countryCode?: string };
    expirationDate?: string;
  };
  const now = Date.now();
  const expires = expirationDate
    ? Date.parse(expirationDate)
    : now + 14 * DAY_MS;
  if (
    state.mode.create === "reject" ||
    !sender?.email ||
    !/^\+\d{9,15}$/.test(sender.phone ?? "") ||
    origin?.countryCode !== "PL" ||
    // A minute for the way of the request.
    !(expires >= now + 7 * DAY_MS - 60_000)
  )
    return { status: 400, body: { status: 400, error: "validation_failed" } };

  // The same order number can have many returns.
  const n = state.returns.length + 1;
  const created: FakeReturn = {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    code: String(4_000_000_000 + n),
    trackingNumber: `RETURN${n}`,
    expirationDate: new Date(expires - HOUR_MS).toISOString(),
    request: body,
  };
  state.returns.push(created);
  if (state.mode.create === "lost") return "lost";
  return { status: 200, body: toAnswer(created) };
}

/** The same for creating and reading: a return has no status, only tracking knows it. */
const toAnswer = ({
  id,
  code,
  trackingNumber,
  expirationDate,
}: FakeReturn) => ({
  id,
  expirationDate,
  parcels: [
    {
      id,
      trackingNumber,
      parcelNumbers: [
        { carrier: "INPOST", id: "STANDARD", value: trackingNumber },
      ],
      dropOffCode: code,
    },
  ],
});

function answerTracking(
  state: ReturnType<typeof initialInpostGlobal>,
  url: URL,
): Reply | null {
  if (state.mode.tracking === "down") return null;
  if (state.mode.tracking === "ignored") return "ignored";
  const numbers = url.searchParams
    .getAll("trackingNumbers")
    .flatMap((value) => value.split(","));
  if (
    state.mode.tracking === "reject" ||
    numbers.length === 0 ||
    numbers.length > 10
  )
    return { status: 400, body: { status: 400, title: "Bad Request" } };
  const parcels = numbers.flatMap((trackingNumber) => {
    const events = state.events.get(trackingNumber);
    return events ? [{ trackingNumber, events, status: null }] : [];
  });
  return { status: 200, body: { parcels } };
}
