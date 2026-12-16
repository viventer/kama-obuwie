/**
 * Flexible bundles of Allegro with the rules checked on the sandbox (F6 api-notes.md, rules 1-5, 8 and 9). `fakeServices.ts`
 * passes it every request to `/sale/flexible-bundles`. The offers are those of `promotions.offers`.
 */
type FakeOffer = { id: string; categoryId: string | null; active: boolean };

export type FakeBundle = {
  id: string;
  createdBy: "USER" | "ALLEGRO";
  createdAt: string;
  slots: {
    id: string;
    order: number;
    entryPoint: boolean;
    requiredQuantity: number;
    offers: { id: string; excludedFromDiscount: boolean }[];
  }[];
  discount: unknown;
};

export type BundleRequest = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** Null for the list and for a new bundle. */
  id: string | null;
  /** The offers of the entry slots that were sent. Empty for GET and DELETE. */
  entryOfferIds: string[];
};

/** What happens to one request. Without it Allegro carries it out and answers. */
export type BundleFault = {
  carriedOut: boolean;
  /** "lost" drops the connection. */
  reply: "lost" | { status: number; code: string; userMessage?: string };
  /** The answer waits for it. What was carried out is already done. */
  after?: Promise<void>;
};

/** Rule 3: how long an offer stays taken after its bundle was deleted. Never zero, or the most important error hides. */
const RELEASE_MS = 400;
/** Rule 5: a second POST that comes before the first one is done creates a second bundle. */
const CREATE_MS = 30;

export function initialBundles() {
  return {
    /** Every bundle, in the order of creation. Add one with `addBundle`. */
    all: new Map<string, FakeBundle>(),
    created: 0,
    /** Offer id -> the bundle displayed in it. An offer displays at most one, the older one (rule 1). */
    displayed: new Map<string, string>(),
    /** Offer id -> when the delete of its bundle frees it. `Infinity`: never. */
    releasedAt: new Map<string, number>(),
    releaseMs: RELEASE_MS,
    /** Offer id -> product of the catalogue. Two offers of one product are refused. */
    products: new Map<string, string>(),
    /** Offers that Allegro does not display the next new bundle in. One save again displays it. */
    hiddenOnce: new Set<string>(),
    pageSize: 1000,
    fault: (
      _request: BundleRequest,
    ): BundleFault | undefined | Promise<BundleFault | undefined> => undefined,
  };
}

export type FakeBundles = ReturnType<typeof initialBundles>;

type SentSlot = {
  id?: string;
  order: number;
  entryPoint: boolean;
  requiredQuantity: number;
  offers: { id: string; excludedFromDiscount?: boolean }[];
};

const isFree = (state: FakeBundles, offerId: string) =>
  !state.displayed.has(offerId) &&
  (state.releasedAt.get(offerId) ?? 0) <= Date.now();

/** Displays the bundle in every free offer of its entry slots. Only a save does it, never a delete of another (rule 2). */
function display(
  state: FakeBundles,
  bundle: FakeBundle,
  free = (offerId: string) => isFree(state, offerId),
): void {
  for (const slot of bundle.slots)
    if (slot.entryPoint)
      for (const { id } of slot.offers)
        if (free(id)) state.displayed.set(id, bundle.id);
}

/** A bundle that was on Allegro before the test. The first slot is the entry, unless `entrySlots` says otherwise. */
export function addBundle(
  state: FakeBundles,
  createdBy: FakeBundle["createdBy"],
  slots: string[][],
  entrySlots: number[] = [0],
): FakeBundle {
  const bundle = insert(
    state,
    createdBy,
    slots.map((offers, order) => ({
      order,
      entryPoint: entrySlots.includes(order),
      requiredQuantity: 1,
      offers: offers.map((id) => ({ id })),
    })),
  );
  display(state, bundle);
  return bundle;
}

function insert(
  state: FakeBundles,
  createdBy: FakeBundle["createdBy"],
  slots: SentSlot[],
  discount: unknown = null,
): FakeBundle {
  state.created += 1;
  const id = `bundle-${state.created}`;
  const bundle: FakeBundle = {
    id,
    createdBy,
    createdAt: new Date(Date.now()).toISOString(),
    slots: toSlots(id, slots),
    discount,
  };
  state.all.set(id, bundle);
  return bundle;
}

const toSlots = (id: string, slots: SentSlot[]): FakeBundle["slots"] =>
  slots.map((slot) => ({
    ...slot,
    id: slot.id ?? `${id}-slot-${slot.order}`,
    offers: slot.offers.map((offer) => ({
      id: offer.id,
      excludedFromDiscount: offer.excludedFromDiscount ?? false,
    })),
  }));

type Reply = { status: number; body: object };
const refuse = (status: number, code: string, message = code): Reply => ({
  status,
  body: { errors: [{ code, message, userMessage: message }] },
});

export async function answerBundles(
  state: FakeBundles,
  /** Read after the fault, which can change them. */
  readOffers: () => FakeOffer[],
  request: { method: string; url: URL; body: Record<string, unknown> },
): Promise<Reply | "lost"> {
  const method = request.method as BundleRequest["method"];
  const id = request.url.pathname.split("/")[3] ?? null;
  const slots = (request.body.slots ?? []) as SentSlot[];
  const fault = await state.fault({
    method,
    id,
    entryOfferIds: slots.flatMap((slot) =>
      slot.entryPoint ? slot.offers.map((offer) => offer.id) : [],
    ),
  });
  const carryOut = () =>
    answer(state, readOffers(), {
      method,
      id,
      query: request.url.searchParams,
      slots,
      discount: request.body.discount,
    });
  if (!fault) return carryOut();
  if (fault.carriedOut) await carryOut();
  await fault.after;
  if (fault.reply === "lost") return "lost";
  return refuse(fault.reply.status, fault.reply.code, fault.reply.userMessage);
}

async function answer(
  state: FakeBundles,
  offers: FakeOffer[],
  request: {
    method: BundleRequest["method"];
    id: string | null;
    query: URLSearchParams;
    slots: SentSlot[];
    discount: unknown;
  },
): Promise<Reply> {
  const { method, id, query, slots, discount } = request;
  const known = new Map(offers.map((offer) => [offer.id, offer]));
  const toAnswer = (bundle: FakeBundle) => ({
    ...bundle,
    slots: bundle.slots.map((slot) => ({
      ...slot,
      offers: slot.offers.map((offer) => ({
        ...offer,
        entryPoint: state.displayed.get(offer.id) === bundle.id,
        marketplaces: [
          {
            id: "allegro-pl",
            availability: {
              available: known.get(offer.id)?.active ?? false,
              reasons: [],
            },
          },
        ],
      })),
    })),
  });

  if (method === "GET" && !id) {
    const offerId = query.get("offer.id");
    const all = [...state.all.values()].filter(
      (bundle) =>
        !offerId ||
        bundle.slots.some((slot) => slot.offers.some((o) => o.id === offerId)),
    );
    const from = Number(query.get("page.id") ?? 0);
    const next = from + state.pageSize;
    return {
      status: 200,
      body: {
        bundles: all
          .slice(from, next)
          .map(({ id: bundleId, createdBy, createdAt }) => ({
            id: bundleId,
            createdBy,
            createdAt,
          })),
        nextPage: next < all.length ? { id: String(next) } : null,
      },
    };
  }

  const bundle = id ? state.all.get(id) : undefined;
  if (method !== "POST" && !bundle) return refuse(404, "NotFound");
  if (method === "GET" && bundle)
    return { status: 200, body: toAnswer(bundle) };

  if (method === "DELETE" && bundle) {
    state.all.delete(bundle.id);
    for (const [offerId, shown] of state.displayed)
      if (shown === bundle.id) {
        state.displayed.delete(offerId);
        state.releasedAt.set(offerId, Date.now() + state.releaseMs);
      }
    return { status: 204, body: {} };
  }

  // Rule 4: a bundle displayed in every entry offer is refused before the data are looked at.
  const entries = slots.flatMap((slot) =>
    slot.entryPoint ? slot.offers.map((offer) => offer.id) : [],
  );
  if (method === "POST" && entries.every((offer) => !isFree(state, offer)))
    return refuse(422, "NoEntryPointsException");
  const sent = slots.flatMap((slot) => slot.offers.map((offer) => offer.id));
  if (
    slots.length < 2 ||
    slots.length > 6 ||
    slots.some(({ offers: o }) => o.length < 1 || o.length > 30) ||
    new Set(sent).size !== sent.length
  )
    return refuse(422, "VALIDATION_ERROR");
  if (method === "POST" && sent.some((offer) => !known.get(offer)?.active))
    return refuse(422, "OfferDetailsFetchException", "Spróbuj ponownie");
  if (
    slots.some(
      (slot) =>
        new Set(slot.offers.map((o) => known.get(o.id)?.categoryId)).size > 1,
    )
  )
    return refuse(422, "OffersInSlotFromDifferentCategoriesException");
  const products = sent.map((offer) => state.products.get(offer) ?? offer);
  if (new Set(products).size !== products.length)
    return refuse(422, "OffersRelatedToOneProductException");

  if (bundle) {
    bundle.slots = toSlots(bundle.id, slots);
    bundle.discount = discount;
    display(state, bundle);
    return { status: 200, body: toAnswer(bundle) };
  }
  const free = new Set(entries.filter((offer) => isFree(state, offer)));
  await new Promise((resolve) => setTimeout(resolve, CREATE_MS));
  const created = insert(state, "USER", slots, discount);
  display(state, created, (offerId) => free.has(offerId));
  for (const offerId of state.hiddenOnce)
    if (state.displayed.get(offerId) === created.id)
      state.displayed.delete(offerId);
  state.hiddenOnce.clear();
  return { status: 201, body: toAnswer(created) };
}
