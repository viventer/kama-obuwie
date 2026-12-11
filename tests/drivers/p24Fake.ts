import { createServer, type IncomingMessage } from "node:http";
import type { AllegroOrder } from "@/modules/orders/schemas";

/**
 * Local stand-in for P24, Resend, InPost shipments and the Allegro orders and refunds, the one approved exception to the no-mocks rule.
 * It keeps a small model of P24: the status of the sessions a test puts in `sessions` (0 none, 1 advance,
 * 2 verified). Like the real sandbox, it answers 404 to a lookup of a session nobody has opened.
 * Resend reads RESEND_BASE_URL when its module loads, so start it before the app is imported
 * (inside vi.hoisted).
 */
export interface P24Fake {
  url: string;
  calls: { verify: number; lookup: number; register: number; emails: number };
  /** Every request the fake received, in order. */
  requests: { method: string; url: string; body: Record<string, unknown> }[];
  /** Subjects of the e-mails sent. */
  subjects: string[];
  /** HTML of the e-mails sent, in the same order. */
  emailBodies: string[];
  /** Order statuses Allegro accepted, by its order id. */
  allegroStatuses: Map<string, string>;
  /** InPost shipments created: ids 1001, 1002, ... with parcel numbers TRACK1001, TRACK1002, ... */
  inpostShipments: number;
  /** How many status reads of each InPost shipment still answer "offers_prepared" without a parcel number. */
  inpostPendingReads: number;
  /** Allegro orders by id. Each call for the order events returns two events for every one of them. */
  allegroOrders: Map<string, AllegroOrder>;
  /** Allegro offers by id, with every PATCH merged in. A PATCH of another id gets 404. */
  allegroOffers: Map<string, Record<string, unknown>>;
  /** Ids (PATCH) and product names (POST) that Allegro refuses with 422. */
  refusedOffers: Set<string>;
  /** Refund requests Allegro carried out, by `commandId`. Like Allegro, it runs one command once. */
  allegroRefunds: Map<string, Record<string, unknown>>;
  sessions: Map<string, { status: 0 | 1 | 2; amount: number; orderId: number }>;
  mode: {
    /** ok verifies; lost verifies at P24 and drops the response; reject, unexpected and down fail. */
    verify: "ok" | "lost" | "reject" | "unexpected" | "down";
    lookup: "ok" | "down";
    emails: "ok" | "down";
    allegro: "ok" | "down";
    /** ok refunds; lost refunds and drops the response; reject refuses. */
    allegroRefund: "ok" | "lost" | "reject";
    inpostLabel: "ok" | "down";
  };
  /** When set, /transaction/register answers only after the gate resolves. */
  registerGate: Promise<void> | null;
  reset(): void;
  close(): Promise<void>;
}

async function readJson(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  // The OAuth token request is a form.
  return text.startsWith("{")
    ? (JSON.parse(text) as Record<string, unknown>)
    : {};
}

export async function startP24Fake(): Promise<P24Fake> {
  const fake: P24Fake = {
    url: "",
    calls: { verify: 0, lookup: 0, register: 0, emails: 0 },
    requests: [],
    subjects: [],
    emailBodies: [],
    allegroStatuses: new Map(),
    inpostShipments: 0,
    inpostPendingReads: 0,
    allegroOrders: new Map(),
    allegroOffers: new Map(),
    refusedOffers: new Set(),
    allegroRefunds: new Map(),
    sessions: new Map(),
    mode: {
      verify: "ok",
      lookup: "ok",
      emails: "ok",
      allegro: "ok",
      allegroRefund: "ok",
      inpostLabel: "ok",
    },
    registerGate: null,
    reset() {
      fake.calls = { verify: 0, lookup: 0, register: 0, emails: 0 };
      fake.requests = [];
      fake.subjects = [];
      fake.emailBodies = [];
      fake.allegroStatuses.clear();
      fake.inpostShipments = 0;
      fake.inpostPendingReads = 0;
      statusReads.clear();
      fake.allegroOrders.clear();
      fake.allegroOffers.clear();
      fake.refusedOffers.clear();
      fake.allegroRefunds.clear();
      fake.sessions.clear();
      fake.mode = {
        verify: "ok",
        lookup: "ok",
        emails: "ok",
        allegro: "ok",
        allegroRefund: "ok",
        inpostLabel: "ok",
      };
      fake.registerGate = null;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };

  const statusReads = new Map<string, number>();

  const server = createServer(async (req, res) => {
    const body = await readJson(req);
    const send = (status: number, payload: object) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(payload));
    };
    const url = req.url ?? "";
    fake.requests.push({ method: req.method ?? "", url, body });
    const lookupPrefix = "/transaction/by/sessionId/";

    if (req.method === "PUT" && url === "/transaction/verify") {
      fake.calls.verify += 1;
      const sessionId = String(body.sessionId);
      const session = fake.sessions.get(sessionId);
      if (fake.mode.verify === "down") return send(500, {});
      if (fake.mode.verify === "reject")
        return send(400, {
          error: "Transaction already verified",
          code: "err",
        });
      if (fake.mode.verify === "unexpected")
        return send(200, { data: { status: "failed" } });
      if (session) session.status = 2;
      if (fake.mode.verify === "lost") return void req.socket.destroy();
      return send(200, { data: { status: "success" } });
    }
    if (req.method === "GET" && url.startsWith(lookupPrefix)) {
      fake.calls.lookup += 1;
      if (fake.mode.lookup === "down") return send(500, {});
      const sessionId = decodeURIComponent(url.slice(lookupPrefix.length));
      const session = fake.sessions.get(sessionId);
      if (!session)
        return send(404, { error: "Transaction not found", responseCode: 0 });
      return send(200, {
        data: { sessionId, currency: "PLN", ...session },
        responseCode: 0,
      });
    }
    if (req.method === "POST" && url === "/transaction/register") {
      fake.calls.register += 1;
      await fake.registerGate;
      return send(200, { data: { token: `token-${String(body.sessionId)}` } });
    }
    if (req.method === "POST" && url === "/emails") {
      fake.calls.emails += 1;
      if (fake.mode.emails === "down")
        return send(500, { name: "application_error", message: "down" });
      fake.subjects.push(String(body.subject));
      fake.emailBodies.push(String(body.html));
      return send(200, { id: "email-1" });
    }
    const allegroOrder = /^\/order\/checkout-forms\/([^/]+)\/fulfillment$/.exec(
      url,
    );
    if (req.method === "PUT" && allegroOrder) {
      if (fake.mode.allegro === "down")
        return send(500, {
          errors: [{ message: "down", details: "allegro-response-body" }],
        });
      fake.allegroStatuses.set(allegroOrder[1], String(body.status));
      return send(204, {});
    }
    if (req.method === "GET" && url.startsWith("/order/events?")) {
      const events = [...fake.allegroOrders.keys()].flatMap((id, index) =>
        [0, 1].map((n) => ({
          id: `event-${index}-${n}`,
          occurredAt: `2026-01-01T00:0${n}:00.000Z`,
          order: { checkoutForm: { id } },
        })),
      );
      return send(200, { events });
    }
    if (req.method === "GET" && url.startsWith("/order/checkout-forms/")) {
      const order = fake.allegroOrders.get(url.split("/")[3]);
      return order ? send(200, order) : send(404, {});
    }
    const refused = {
      errors: [{ code: "REFUSED", message: "refused", userMessage: "Odmowa" }],
    };
    if (req.method === "PATCH" && url.startsWith("/sale/product-offers/")) {
      const id = url.split("/")[3];
      const offer = fake.allegroOffers.get(id);
      if (fake.refusedOffers.has(id)) return send(422, refused);
      if (!offer) return send(404, {});
      fake.allegroOffers.set(id, { ...offer, ...body });
      return send(200, { id });
    }
    if (req.method === "POST" && url === "/sale/product-offers") {
      const [{ product }] = body.productSet as { product: { name: string } }[];
      if (fake.refusedOffers.has(product.name)) return send(422, refused);
      const id = `new ${product.name}`.replaceAll(" ", "-");
      fake.allegroOffers.set(id, body);
      return send(201, { id });
    }
    if (req.method === "POST" && url.startsWith("/auth/oauth/token"))
      return send(200, { access_token: "client-token", expires_in: 3600 });
    if (url.endsWith("/product-parameters"))
      return send(200, { parameters: [{ name: "Marka" }] });
    if (url === "/sale/responsible-producers")
      return send(200, {
        responsibleProducers: [{ id: "p-1", name: "Producent" }],
      });
    if (req.method === "GET" && url.startsWith("/sale/product-offers/"))
      return send(200, { images: ["https://example.invalid/allegro.jpg"] });
    if (req.method === "POST" && url === "/payments/refunds") {
      if (fake.mode.allegroRefund === "reject")
        return send(422, { errors: [{ code: "ERROR", message: "refused" }] });
      fake.allegroRefunds.set(String(body.commandId), body);
      if (fake.mode.allegroRefund === "lost") return void req.socket.destroy();
      return send(200, { id: "refund-1", status: "IN_PROGRESS" });
    }
    if (req.method === "GET" && url.startsWith("/payments/refunds?"))
      return send(200, { refunds: [] });
    if (
      req.method === "POST" &&
      /^\/v1\/organizations\/[^/]+\/shipments$/.test(url)
    ) {
      fake.inpostShipments += 1;
      return send(201, {
        id: 1000 + fake.inpostShipments,
        status: "created",
        tracking_number: null,
      });
    }
    const inpostShipment = /^\/v1\/shipments\/(\d+)(\/label)?$/.exec(url);
    if (req.method === "GET" && inpostShipment) {
      const [, id, label] = inpostShipment;
      if (!label) {
        const reads = (statusReads.get(id) ?? 0) + 1;
        statusReads.set(id, reads);
        if (reads <= fake.inpostPendingReads)
          return send(200, {
            id: Number(id),
            status: "offers_prepared",
            tracking_number: null,
          });
        return send(200, {
          id: Number(id),
          status: "confirmed",
          tracking_number: `TRACK${id}`,
        });
      }
      if (fake.mode.inpostLabel === "down")
        return send(500, {
          status: 500,
          error: "label_generation_failed",
          description: "inpost-response-body",
        });
      res.setHeader("content-type", "application/pdf");
      return void res.end("%PDF-1.4 fake label");
    }
    return send(404, {});
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("fake P24: no port");
  fake.url = `http://127.0.0.1:${address.port}`;
  process.env.RESEND_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_P24_API_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_ALLEGRO_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_INPOST_API_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_INPOST_ORGANIZATION_ID = "1";
  process.env.INPOST_API_SHIPX = "fixture-inpost-token";
  process.env.INPOST_GEOWIDGET = "fixture-geowidget";
  return fake;
}
