import { createServer, type IncomingMessage } from "node:http";
import type { AllegroOrder } from "@/modules/orders/schemas";
import { answerBundles, initialBundles } from "./fakeBundles";
import { answerInpostGlobal, initialInpostGlobal } from "./fakeInpostGlobal";
import { answerP24Refund, initialP24Refunds } from "./fakeP24Refunds";

/**
 * Local stand-in for P24, Resend, InPost shipments, AI Gateway, the cutout service, QStash and the Allegro orders, offers
 * and refunds, the one approved exception to the no-mocks rule. The int setup file starts it before the app is imported (Resend reads
 * RESEND_BASE_URL when its module loads) and resets it before every test.
 * It keeps a small model of P24: the status of the sessions a test puts in `sessions` (0 none, 1 advance,
 * 2 verified). Like the real sandbox, it answers 404 to a lookup of a session nobody has opened.
 */
interface Mode {
  /** ok verifies; lost verifies at P24 and drops the response; reject, unexpected and down fail. */
  verify: "ok" | "lost" | "reject" | "unexpected" | "down";
  lookup: "ok" | "down";
  emails: "ok" | "down";
  allegro: "ok" | "down";
  /** ok creates an offer; stalled creates it too, but its answer breaks off in the middle and never ends. */
  allegroCreate: "ok" | "stalled";
  /** ignored never answers a PATCH of an offer and changes nothing. */
  allegroPatch: "ok" | "ignored";
  /** reject refuses a new sizing table; lost creates it and drops the response. */
  allegroSizingTable: "ok" | "lost" | "reject";
  /** The offer list, searched by `external.id`. */
  allegroSearch: "ok" | "down";
  /** The order events read by the orders import. */
  allegroEvents: "ok" | "down";
  /** ok refunds; lost refunds and drops the response; reject refuses. */
  allegroRefund: "ok" | "lost" | "reject";
  inpostLabel: "ok" | "down";
  /**
   * ok saves the result under `target`; lost saves it and drops the response; busy answers 429; no_subject refuses
   * the photo.
   */
  cutout: "ok" | "lost" | "busy" | "no_subject";
  /** down answers 500, which the AI SDK repeats once after 2 s. budget answers 402, which it does not repeat. */
  ai: "ok" | "down" | "budget";
  /**
   * down, the default, drops the connection like a closed port: tests deliver the messages themselves. ok accepts a
   * message. lost accepts it, delivers it with `deliverQstash` and drops the response.
   */
  qstash: "ok" | "down" | "lost";
}

type PromoPackage = {
  id: string;
  validFrom: string;
  validTo: string | null;
  nextCycleDate: string | null;
};
export type PromoRequest = "CHANGE" | "REMOVE_WITH_END_OF_CYCLE" | "GET";
/** What happens to one request about the highlight of an offer. Without it Allegro carries it out and answers. */
export type PromoFault = {
  carriedOut: boolean;
  /** "ok" answers with the state at the arrival, "lost" drops the connection, a number refuses. */
  reply: "ok" | "lost" | number;
  /** Answers only after this resolves. */
  after?: Promise<void>;
};

export type FakeDiscount = {
  id: string;
  percentage: number;
  offerIds: string[];
  createdAt: string;
};
export type DiscountRequest = {
  method: "GET" | "POST" | "DELETE";
  /** Of the list sent (POST) or of the discount (DELETE). */
  offerIds: string[];
};
/** What happens to one request about a quantity discount. Without it Allegro carries it out and answers. */
export type DiscountFault = {
  carriedOut: boolean;
  /** "lost" drops the connection. */
  reply: "lost" | { status: number; code: string; userMessage?: string };
};

/** A 1 x 1 PNG. */
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/** What a test can read and set; `reset` brings it back to this. */
function initialState() {
  return {
    calls: { verify: 0, lookup: 0, register: 0, emails: 0 },
    /** Every request the fake received, in order. */
    requests: [] as {
      method: string;
      url: string;
      body: Record<string, unknown>;
    }[],
    /** Subjects of the e-mails sent. */
    subjects: [] as string[],
    /** HTML of the e-mails sent, in the same order. */
    emailBodies: [] as string[],
    /** Order statuses Allegro accepted, by its order id. */
    allegroStatuses: new Map<string, string>(),
    /** InPost shipments created: ids 1001, 1002, ... with parcel numbers TRACK1001, TRACK1002, ... */
    inpostShipments: 0,
    /** How many status reads of each InPost shipment still answer "offers_prepared" without a parcel number. */
    inpostPendingReads: 0,
    inpostStatusReads: new Map<string, number>(),
    /** Allegro orders by id. Each call for the order events returns two events for every one of them. */
    allegroOrders: new Map<string, AllegroOrder>(),
    /** Allegro offers by id, with every PATCH merged in. A PATCH of another id gets 404. */
    allegroOffers: new Map<string, Record<string, unknown>>(),
    /** Ids (PATCH) and product names (POST) that Allegro refuses with 422. */
    refusedOffers: new Set<string>(),
    /** Runs when a request for a new offer arrives, before the offer exists. */
    beforeAllegroCreate: null as (() => Promise<void>) | null,
    /** Refund requests Allegro carried out, by `commandId`. Like Allegro, it runs one command once. */
    allegroRefunds: new Map<string, Record<string, unknown>>(),
    /** Sizing tables Allegro holds, as they were sent, by their id. */
    sizingTables: new Map<string, Record<string, unknown>>(),
    /** Highlights (`promo-options`) by Allegro offer id, and the one thing that costs money: a started cycle. */
    promo: {
      offers: new Map<
        string,
        { active: boolean; base: PromoPackage | null; pending?: PromoPackage }
      >(),
      /** Offer ids, one for every paid cycle. */
      charges: [] as string[],
      fault: (
        _request: PromoRequest,
        _offerId: string,
      ): PromoFault | undefined => undefined,
    },
    /**
     * Quantity discounts with the rules of the real Allegro (F11 api-notes.md): an offer in one discount only, active
     * offers only (those in `promotions.offers`), no change of a discount.
     */
    quantityDiscounts: {
      all: new Map<string, FakeDiscount>(),
      created: 0,
      fault: (
        _request: DiscountRequest,
      ): DiscountFault | undefined | Promise<DiscountFault | undefined> =>
        undefined,
    },
    /** Shoe bundles (F6): `addBundle` and the rules are in fakeBundles.ts. */
    bundles: initialBundles(),
    /** P24 refunds and the InPost Returns and Tracking API (F8), with their own modes: see the two files. */
    p24Refunds: initialP24Refunds(),
    inpostGlobal: initialInpostGlobal(),
    sessions: new Map<
      string,
      { status: 0 | 1 | 2; amount: number; orderId: number }
    >(),
    mode: {
      verify: "ok",
      lookup: "ok",
      emails: "ok",
      allegro: "ok",
      allegroCreate: "ok",
      allegroPatch: "ok",
      allegroSizingTable: "ok",
      allegroSearch: "ok",
      allegroEvents: "ok",
      allegroRefund: "ok",
      inpostLabel: "ok",
      cutout: "ok",
      ai: "ok",
      qstash: "down",
    } as Mode,
    /** `parameters` of the answer to `/product-parameters` of every category. */
    productParameters: [{ name: "Marka" }] as Record<string, unknown>[],
    /** Bodies of the single messages QStash accepted (`publishJSON`), in order. A repeated send is there once. */
    qstashMessages: [] as Record<string, unknown>[],
    qstashIds: new Set<string>(),
    /** Messages of the batches it accepted (`batchJSON`), in order, also repeated ones. */
    qstashBatched: [] as {
      deduplicationId: string;
      body: Record<string, unknown>;
    }[],
    /** For `lost`: hands a message to the worker. The fake does not know the app, which starts after it. */
    deliverQstash: null as
      | ((body: Record<string, unknown>) => Promise<unknown>)
      | null,
    /** What the text model answers, sent as JSON. A value that does not fit the schema of the task is an invalid result. */
    aiOutput: { text: "Propozycja AI" } as unknown,
    /** `providerMetadata.gateway.cost`, a decimal string like in the real answer. Null: the answer has no cost. */
    aiCostUsd: "0.000002297" as string | null,
    /** Calls of AI Gateway in order, also refused ones. Without headers, so without the key. */
    aiRequests: [] as {
      kind: "text" | "image";
      model: string;
      body: Record<string, unknown>;
    }[],
    /** When set, AI Gateway answers only after the gate resolves, e.g. never for a timeout. */
    aiGate: null as Promise<void> | null,
    /** Runs when a photo arrives at the cutout service, before the result is saved. */
    beforeCutout: null as (() => Promise<void>) | null,
    /** When set, /transaction/register answers only after the gate resolves. */
    registerGate: null as Promise<void> | null,
    /** Highlights: the reads of the page. */
    promotions: {
      /** `GET /sale/offers`, as Allegro answers it. ACTIVE, unless an offer has another `publication.status`. */
      offers: [] as Record<string, unknown>[],
      /** `GET /sale/offers/promo-options`. */
      promoOptions: [] as Record<string, unknown>[],
      /** `GET /order/checkout-forms`: the buyer is in them, as at Allegro. */
      checkoutForms: [] as Record<string, unknown>[],
      /** `GET /billing/billing-entries`. */
      billingEntries: [] as Record<string, unknown>[],
      /** The billing answers 403, as for an account without the permission. */
      billingDenied: false,
      /** Added to `totalCount` of `/sale/offers`: a list that does not add up. */
      offersTotalExtra: 0,
      /** Paths (without the query) that answer 500. */
      failPaths: new Set<string>(),
      /** A request to the path waits for the promise first. */
      gates: new Map<string, Promise<void>>(),
    },
  };
}

export type FakeServices = ReturnType<typeof initialState> & {
  url: string;
  reset(): void;
  close(): Promise<void>;
};

async function readJson(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  // The OAuth token request is a form.
  return text.startsWith("{") || text.startsWith("[")
    ? (JSON.parse(text) as Record<string, unknown>)
    : {};
}

const isActive = (offer: Record<string, unknown>): boolean => {
  const { status } = (offer.publication ?? {}) as { status?: string };
  return status === undefined || status === "ACTIVE";
};

const promoOptionsOf = (id: string) => ({
  offerId: id,
  marketplaceId: "allegro-pl",
  basePackage: fake.promo.offers.get(id)?.base ?? null,
  pendingChanges: fake.promo.offers.get(id)?.pending
    ? { basePackage: fake.promo.offers.get(id)?.pending }
    : null,
});

async function startFakeServices(): Promise<FakeServices> {
  const fake: FakeServices = {
    ...initialState(),
    url: "",
    reset: () => Object.assign(fake, initialState()),
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };

  const server = createServer(async (req, res) => {
    const body = await readJson(req);
    const send = (status: number, payload: object) => {
      res.statusCode = status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(payload));
    };
    const url = req.url ?? "";

    // Not in `requests`: what the app sends to QStash is no call of a business service.
    if (url.startsWith("/v2/")) {
      const { qstash } = fake.mode;
      if (qstash === "down") return void req.socket.destroy();
      if (url === "/v2/batch") {
        const batch = body as unknown as {
          headers: Record<string, string>;
          body: string;
        }[];
        for (const message of batch)
          fake.qstashBatched.push({
            deduplicationId: message.headers["upstash-deduplication-id"],
            body: JSON.parse(message.body) as Record<string, unknown>,
          });
        return send(
          200,
          batch.map((_, index) => ({ messageId: `batch-${index}` })),
        );
      }
      const id = String(req.headers["upstash-deduplication-id"] ?? "");
      if (!id || !fake.qstashIds.has(id)) {
        fake.qstashIds.add(id);
        fake.qstashMessages.push(body);
        if (qstash === "lost") await fake.deliverQstash?.(body);
      }
      if (qstash === "lost") return void req.socket.destroy();
      return send(200, { messageId: `msg-${fake.qstashMessages.length}` });
    }

    fake.requests.push({ method: req.method ?? "", url, body });
    const lookupPrefix = "/transaction/by/sessionId/";

    const aiCall = /^\/v4\/ai\/(language|image)-model$/.exec(url);
    if (req.method === "POST" && aiCall) {
      const kind = aiCall[1] === "image" ? "image" : "text";
      const model = String(
        req.headers[kind === "image" ? "ai-model-id" : "ai-language-model-id"],
      );
      fake.aiRequests.push({ kind, model, body });
      await fake.aiGate;
      if (fake.mode.ai === "down")
        return send(500, {
          error: { message: "down", type: "internal_server_error" },
        });
      // The shape comes from the documentation of Vercel: a real 402 was not recorded.
      if (fake.mode.ai === "budget")
        return send(402, {
          error: {
            message: "API key budget exceeded.",
            type: "quota_for_entity_exceeded",
          },
        });
      const providerMetadata = {
        gateway: {
          routing: {
            canonicalSlug: model,
            modelAttempts: [{ canonicalSlug: model, success: true }],
          },
          ...(fake.aiCostUsd === null ? {} : { cost: fake.aiCostUsd }),
          generationId: `gen_${fake.aiRequests.length}`,
        },
      };
      // No real image was recorded (the free credits refuse image models): this is the least the AI SDK accepts.
      if (kind === "image")
        return send(200, { images: [PNG_BASE64], providerMetadata });
      // As in a real answer of 2026-12-15 (F0 tech-notes.md §2).
      return send(200, {
        content: [{ type: "text", text: JSON.stringify(fake.aiOutput) }],
        finishReason: { unified: "stop", raw: "stop" },
        usage: {
          inputTokens: { total: 43, noCache: 43, cacheRead: 0 },
          outputTokens: { total: 35, text: 35, reasoning: 0 },
        },
        providerMetadata,
        warnings: [],
      });
    }

    if (req.method === "POST" && url === "/cutout") {
      await fake.beforeCutout?.();
      if (fake.mode.cutout === "busy") return send(429, {});
      if (fake.mode.cutout === "no_subject")
        return send(422, { status: "rejected", reason: "no_subject" });
      const photo = await fetch(String(body.source));
      if (!photo.ok) return send(500, {});
      // The Storage emulator refuses a PUT on a signed address (501), so the result goes in through its upload API,
      // under the bucket and the path of `target`.
      const { origin, pathname } = new URL(String(body.target));
      const [, bucket, ...path] = pathname.split("/");
      const name = encodeURIComponent(decodeURIComponent(path.join("/")));
      const saved = await fetch(
        `${origin}/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${name}`,
        {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: await photo.arrayBuffer(),
        },
      );
      if (!saved.ok) return send(500, {});
      if (fake.mode.cutout === "lost") return void req.socket.destroy();
      return send(200, { status: "done" });
    }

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
    const storeReturns =
      answerP24Refund(fake.p24Refunds, fake.sessions, {
        method: req.method ?? "",
        url,
        body,
      }) ??
      answerInpostGlobal(fake.inpostGlobal, {
        method: req.method ?? "",
        url: new URL(url, fake.url),
        headers: req.headers,
        body,
      });
    if (storeReturns === "lost") return void req.socket.destroy();
    if (storeReturns === "ignored") return;
    if (storeReturns) return send(storeReturns.status, storeReturns.body);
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
      if (fake.mode.allegroEvents === "down")
        return send(503, { errors: [{ message: "Service unavailable" }] });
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
    if (url.startsWith("/sale/offers?offer.id=")) {
      const offers = new URL(url, fake.url).searchParams
        .getAll("offer.id")
        .flatMap((id): Record<string, unknown>[] => {
          const highlighted = fake.promo.offers.get(id);
          if (highlighted) return highlighted.active ? [{ id }] : [];
          // In any status, as at Allegro.
          return fake.promotions.offers
            .filter((offer) => offer.id === id)
            .map((offer) => ({
              publication: { status: "ACTIVE" },
              ...offer,
            }));
        });
      return send(200, {
        offers,
        count: offers.length,
        totalCount: offers.length + fake.promotions.offersTotalExtra,
      });
    }
    if (url.startsWith("/sale/flexible-bundles")) {
      const readOffers = () =>
        fake.promotions.offers.map((offer) => ({
          id: String(offer.id),
          categoryId:
            (offer.category as { id: string } | undefined)?.id ?? null,
          active:
            isActive(offer) &&
            (offer.stock as { available: number } | undefined)?.available !== 0,
        }));
      const reply = await answerBundles(fake.bundles, readOffers, {
        method: req.method ?? "",
        url: new URL(url, fake.url),
        body,
      });
      if (reply === "lost") return void req.socket.destroy();
      return send(reply.status, reply.body);
    }
    // One offer: `promo-options` and `promo-options-modification`. The lists are in the reads of the highlights page.
    if (/^\/sale\/offers\/\d+\/promo-options/.test(url)) {
      const { offers, charges, fault } = fake.promo;
      const { pathname } = new URL(url, fake.url);
      const id = pathname.split("/")[3];
      const [change] = (body.modifications ?? []) as {
        modificationType: PromoRequest;
        packageId: string;
      }[];
      const planned = fault(change?.modificationType ?? "GET", id);
      const offer = offers.get(id);
      if (change && offer && planned?.carriedOut !== false) {
        const day = 24 * 60 * 60_000;
        if (change.modificationType === "CHANGE") {
          // Like the sandbox: a repeated CHANGE starts no cycle, but brings the paid renewal back.
          if (!offer.base) charges.push(id);
          const from = offer.base?.validFrom ?? new Date().toISOString();
          const next = new Date(Date.parse(from) + 10 * day).toISOString();
          offer.base = {
            id: change.packageId,
            validFrom: from,
            validTo: null,
            nextCycleDate: next,
          };
        } else if (offer.base?.nextCycleDate) {
          offer.base = {
            ...offer.base,
            validTo: offer.base.nextCycleDate,
            nextCycleDate: null,
          };
        }
      }
      const answer = promoOptionsOf(id);
      await planned?.after;
      if (planned?.reply === "lost") return void req.socket.destroy();
      if (typeof planned?.reply === "number")
        return send(planned.reply, {
          errors: [{ code: "E", message: "e", userMessage: "Odmowa" }],
        });
      return send(200, answer);
    }
    const refused = {
      errors: [{ code: "REFUSED", message: "refused", userMessage: "Odmowa" }],
    };
    if (req.method === "PATCH" && url.startsWith("/sale/product-offers/")) {
      if (fake.mode.allegroPatch === "ignored") return;
      const id = decodeURIComponent(url.split("/")[3]);
      const offer = fake.allegroOffers.get(id);
      if (fake.refusedOffers.has(id)) return send(422, refused);
      if (!offer) return send(404, {});
      fake.allegroOffers.set(id, { ...offer, ...body });
      return send(200, { id });
    }
    if (req.method === "POST" && url === "/sale/product-offers") {
      const [{ product }] = body.productSet as { product: { name: string } }[];
      if (fake.refusedOffers.has(product.name)) return send(422, refused);
      await fake.beforeAllegroCreate?.();
      const id = `new ${product.name}`.replaceAll(" ", "-");
      fake.allegroOffers.set(id, body);
      if (fake.mode.allegroCreate === "stalled") {
        res.writeHead(201, { "content-type": "application/json" });
        return void res.write('{"id":');
      }
      return send(201, { id });
    }
    if (url.startsWith("/sale/offers?external.id=")) {
      if (fake.mode.allegroSearch === "down")
        return send(503, { errors: [{ message: "Service unavailable" }] });
      const externalId = new URL(url, fake.url).searchParams.get("external.id");
      const offers = [...fake.allegroOffers].map(([id, offer]) => ({
        id,
        external: null,
        publication: { status: "ACTIVE" },
        ...offer,
      })) as { external: { id: string } | null }[];
      return send(200, {
        offers: offers.filter(({ external }) => external?.id === externalId),
      });
    }
    if (req.method === "POST" && url.startsWith("/auth/oauth/token"))
      return send(200, { access_token: "client-token", expires_in: 3600 });
    if (url.endsWith("/product-parameters"))
      return send(200, { parameters: fake.productParameters });
    if (url === "/sale/responsible-producers")
      return send(200, {
        responsibleProducers: [{ id: "p-1", name: "Producent" }],
      });
    if (req.method === "GET" && url.startsWith("/sale/product-offers/"))
      return send(200, {
        images: ["https://example.invalid/allegro.jpg"],
        ...fake.allegroOffers.get(decodeURIComponent(url.split("/")[3])),
      });
    if (url === "/sale/size-tables-templates")
      return send(200, {
        templates: [{ id: "shoes", name: "Obuwie - wkładka" }],
      });
    if (req.method === "GET" && url === "/sale/size-tables")
      return send(200, {
        tables: [...fake.sizingTables].map(([id, table]) => ({ id, ...table })),
      });
    if (req.method === "POST" && url === "/sale/size-tables") {
      if (fake.mode.allegroSizingTable === "reject") return send(422, refused);
      const id = `table-${fake.sizingTables.size + 1}`;
      fake.sizingTables.set(id, body);
      if (fake.mode.allegroSizingTable === "lost")
        return void req.socket.destroy();
      return send(201, { id });
    }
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
        const reads = (fake.inpostStatusReads.get(id) ?? 0) + 1;
        fake.inpostStatusReads.set(id, reads);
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
    if (url.startsWith("/sale/loyalty/promotions")) {
      const { quantityDiscounts: state } = fake;
      const { pathname, searchParams } = new URL(url, fake.url);
      const active = new Set(fake.promotions.offers.map(({ id }) => id));
      const toAnswer = ({
        id,
        percentage,
        offerIds,
        createdAt,
      }: FakeDiscount) => {
        const offers = offerIds
          .filter((o) => active.has(o))
          .map((o) => ({ id: o }));
        return {
          id,
          createdAt,
          status: offers.length < 2 ? "SUSPENDED" : "ACTIVE",
          benefits: [
            {
              specification: {
                configuration: { percentage: String(percentage) },
                trigger: { forEachQuantity: 2, discountedNumber: 1 },
              },
            },
          ],
          offerCriteria: [{ type: "CONTAINS_OFFERS", offers }],
        };
      };
      const refuse = (status: number, code: string, message = code) =>
        send(status, { errors: [{ code, message, userMessage: message }] });

      const method = req.method ?? "";
      if (method !== "GET" && method !== "POST" && method !== "DELETE")
        return refuse(422, "CannotChangeBenefitOfType");
      const id = pathname.split("/")[4] ?? "";
      const [criterion] = (body.offerCriteria ?? []) as {
        offers: { id: string }[];
      }[];
      const sent = criterion?.offers.map((offer) => offer.id) ?? [];
      const fault = await state.fault({
        method,
        offerIds:
          method === "DELETE" ? (state.all.get(id)?.offerIds ?? []) : sent,
      });
      let answer = () => send(204, {});
      if (fault?.carriedOut !== false) {
        if (method === "GET") {
          // A discount on one offer is the other type.
          const cross = searchParams.get("promotionType") === "CROSS_MULTIPACK";
          const promotions = [...state.all.values()]
            .filter(({ offerIds }) => offerIds.length > 1 === cross)
            .map(toAnswer);
          answer = () =>
            send(200, { promotions, totalCount: promotions.length });
        } else if (method === "DELETE") {
          if (!state.all.delete(id)) answer = () => refuse(404, "NotFound");
        } else {
          const taken = sent.filter((offerId) =>
            [...state.all.values()].some((d) => d.offerIds.includes(offerId)),
          );
          if (taken.length > 0)
            return refuse(
              412,
              "MultipackAlreadyDefinedException",
              `Offers in another discount: ${taken.join(", ")}`,
            );
          if (sent.some((offerId) => !active.has(offerId)))
            return refuse(412, "InactiveOfferException");
          const [benefit] = body.benefits as {
            specification: { configuration: { percentage: number } };
          }[];
          state.created += 1;
          const discount: FakeDiscount = {
            id: `discount-${state.created}`,
            percentage: benefit.specification.configuration.percentage,
            offerIds: sent,
            createdAt: new Date().toISOString(),
          };
          state.all.set(discount.id, discount);
          answer = () => send(201, toAnswer(discount));
        }
      }
      if (!fault) return answer();
      if (fault.reply === "lost") return void req.socket.destroy();
      const { status, code, userMessage } = fault.reply;
      return refuse(status, code, userMessage);
    }
    // The reads of the highlights page.
    const [path, search = ""] = url.split("?");
    const promo = fake.promotions;
    const promoPaths = [
      "/sale/offers",
      "/sale/offers/promo-options",
      "/order/checkout-forms",
      "/billing/billing-entries",
    ];
    if (req.method === "GET" && promoPaths.includes(path)) {
      await promo.gates.get(path);
      if (promo.failPaths.has(path))
        return send(500, { errors: [{ message: "down" }] });
      const query = new URLSearchParams(search);
      const limit = Number(query.get("limit") ?? 100);
      const offset = Number(query.get("offset") ?? 0);
      const page = (items: Record<string, unknown>[]) =>
        items.slice(offset, offset + limit);
      const within = (time: unknown, from: string | null, to: string | null) =>
        (!from || String(time) >= from) && (!to || String(time) <= to);
      if (path === "/sale/offers") {
        const active = promo.offers.filter(isActive);
        const offers = page(active);
        return send(200, {
          offers,
          count: offers.length,
          totalCount: active.length + promo.offersTotalExtra,
        });
      }
      if (path === "/sale/offers/promo-options") {
        const all = [
          ...promo.promoOptions,
          ...[...fake.promo.offers.keys()].map(promoOptionsOf),
        ];
        const promoOptions = page(all);
        return send(200, {
          promoOptions,
          count: promoOptions.length,
          totalCount: all.length,
        });
      }
      if (path === "/order/checkout-forms") {
        const [from, to] = [
          query.get("lineItems.boughtAt.gte"),
          query.get("lineItems.boughtAt.lte"),
        ];
        // The filter matches an order when any of its lines was bought in the window.
        const matching = promo.checkoutForms.filter((order) =>
          (order.lineItems as { boughtAt: string }[]).some((line) =>
            within(line.boughtAt, from, to),
          ),
        );
        const checkoutForms = page(matching);
        return send(200, {
          checkoutForms,
          count: checkoutForms.length,
          totalCount: matching.length,
        });
      }
      if (promo.billingDenied)
        return send(403, {
          errors: [{ code: "AccessDenied", message: "Access denied" }],
        });
      const types = (query.get("type.id") ?? "").split(",");
      const matching = promo.billingEntries.filter(
        (entry) =>
          types.includes((entry.type as { id: string }).id) &&
          within(
            entry.occurredAt,
            query.get("occurredAt.gte"),
            query.get("occurredAt.lte"),
          ),
      );
      return send(200, { billingEntries: page(matching) });
    }

    return send(404, {});
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("fake services: no port");
  fake.url = `http://127.0.0.1:${address.port}`;
  process.env.RESEND_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_P24_API_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_ALLEGRO_API_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_ALLEGRO_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_INPOST_API_BASE_URL = fake.url;
  process.env.NEXT_PUBLIC_INPOST_ORGANIZATION_ID = "1";
  process.env.QSTASH_URL = fake.url;
  process.env.AI_GATEWAY_BASE_URL = `${fake.url}/v4/ai`;
  process.env.CUTOUT_SERVICE_URL = fake.url;
  process.env.INPOST_API_SHIPX = "fixture-inpost-token";
  process.env.INPOST_GEOWIDGET = "fixture-geowidget";
  return fake;
}

export const fake = await startFakeServices();
