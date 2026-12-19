import type { z } from "zod";
import { pln, toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { OrderSchema } from "@/modules/orders/schemas";
import { withStoreRefund } from "@/modules/orders/store-refund";
import {
  allegroReturnSchema,
  type CustomerReason,
  type ReturnParcel,
  type ReturnWithOrder,
  type StoredStoreReturn,
  StoreReturnSchema,
} from "@/modules/returns/schemas";
import { parseFixture } from "./build";
import { buildOrder, type OrderOverrides } from "./order";

// The orders and returns of the F8 mockups (klient-d.html, panel-a.html), plus the states the mockups make by clicking.
// People, addresses and accounts are invented. Dates are days before `now`; "today" in the mockups is 11.12.2026.

const DAY_MS = 24 * 60 * 60 * 1000;

/** The result of the one attempt, for a refund in each status. */
const ATTEMPT_RESULTS = {
  PENDING: "SENT",
  UNKNOWN: "SENT",
  REFUSED: "REJECTED",
  DONE: "DONE",
} as const;

type Item = {
  id: string;
  name: string;
  size: string;
  price: string;
  quantity?: number;
};
type Person = { name: string; email: string; phone: string };

const person = (name: string, email: string, phone: string): Person => ({
  name,
  email: `${email}@example.com`,
  phone,
});
const KATE = person("Katarzyna Nowicka", "Katarzyna.Nowicka", "600100201");

type OrderInput = {
  number: string;
  customer: Person;
  items: Item[];
  cashOnDelivery?: boolean;
  delivery?: string;
  /** Days ago. Missing: the parcel is not sent yet. */
  delivered?: number;
  cancelled?: boolean;
};

type StoreReturnInput = {
  number: string;
  /** Days ago. */
  filed: number;
  sent?: number;
  arrived?: number;
  /** When the status changed, if not with the above. */
  since?: number;
  code?: string;
  reason?: CustomerReason;
  /** Line id to quantity. Missing: the whole order. */
  declared?: Record<string, number>;
  /** More than one return of an order needs different ids. */
  suffix?: string;
  fields: Pick<StoredStoreReturn, "status"> & Partial<StoredStoreReturn>;
};

export function buildMockupReturns(now = new Date()): {
  orders: StoredOrder[];
  returns: StoredStoreReturn[];
} {
  const ago = (days: number) =>
    new Date(now.getTime() - days * DAY_MS).toISOString();

  const orders = new Map<string, StoredOrder>();
  const returns: StoredStoreReturn[] = [];

  function addOrder({
    number,
    customer,
    items,
    cashOnDelivery = false,
    delivery = "0.00",
    delivered,
    cancelled = false,
  }: OrderInput) {
    const [firstName = "", lastName = ""] = customer.name.split(" ");
    const template = buildOrder("COD");
    const total = items.reduce(
      (sum, { price, quantity = 1 }) => sum + toGrosze(price) * quantity,
      toGrosze(delivery),
    );
    const sent = delivered !== undefined;
    const sessionId = `demo-session-${number}`;
    const overrides: OrderOverrides = {
      number,
      buyer: {
        ...template.buyer,
        email: customer.email,
        firstName,
        lastName,
        phoneNumber: customer.phone,
      },
      buyerEmailLower: customer.email.toLowerCase(),
      paymentType: cashOnDelivery ? "COD" : "P24",
      fulfillment: {
        status: cancelled ? "CANCELLED" : sent ? "SENT" : "PROCESSING",
      },
      delivery: { ...template.delivery!, cost: pln(toGrosze(delivery)) },
      lineItems: items.map(({ id, name, size, price, quantity = 1 }) => ({
        id,
        offer: {
          thumbnail: "https://example.com/shoe.jpg",
          id: `demo-offer-${id}`,
          allegroId: null,
          name,
          signature: name,
          size,
          SKU: null,
        },
        quantity,
        price: pln(toGrosze(price)),
        reconcilation: null,
        discount: null,
      })),
      summary: { totalToPay: pln(total) },
      createdAt: ago((delivered ?? 1) + 3),
      ...(!cashOnDelivery && {
        P24Transactions: [{ sessionId, amount: total, status: "COMPLETED" }],
        P24SessionIds: [sessionId],
      }),
      ...(sent && {
        statusChangedAt: ago(delivered + 1),
        deliveredAt: ago(delivered),
        shipment: {
          isCreated: true,
          isPickupOrdered: false,
          isPickupAvailable: false,
          parcelNumbers: [`demo-parcel-${number}`],
          shipmentIds: {},
          createdAt: ago(delivered + 1),
        },
      }),
    };
    const id = `demo-order-${number}`;
    orders.set(number, {
      ...parseFixture("mockup order", OrderSchema, {
        ...template,
        ...overrides,
      }),
      id,
    });
  }

  const parcel = (
    number: string,
    code: string,
    created: number,
    dates: Partial<ReturnParcel> = {},
  ): ReturnParcel => ({
    shipmentId: `demo-shipment-${number}-${code}`,
    code,
    trackingNumber: `demo-tracking-${code}`,
    createdAt: ago(created),
    expiresAt: ago(created - 14),
    ...dates,
  });

  function addReturn({
    number,
    filed,
    sent,
    arrived,
    since,
    code,
    reason = "TOO_SMALL",
    declared,
    suffix = "",
    fields,
  }: StoreReturnInput) {
    const order = orders.get(number)!;
    const id = `demo-return-${number}${suffix}`;
    const items = order.lineItems.flatMap((line) => {
      const quantity = declared ? (declared[line.id] ?? 0) : line.quantity;
      return quantity > 0 ? [{ lineItemId: line.id, quantity, reason }] : [];
    });
    const changed = since ?? arrived ?? sent ?? filed;
    const storeReturn = {
      ...parseFixture("mockup return", StoreReturnSchema, {
        orderId: order.id,
        orderNumber: number,
        customer: {
          email: order.buyer.email.toLowerCase(),
          name: `${order.buyer.firstName} ${order.buyer.lastName}`,
          phoneNumber: order.buyer.phoneNumber,
        },
        items,
        problem: null,
        createdAt: ago(filed),
        statusChangedAt: ago(changed),
        history: [
          {
            at: ago(filed),
            by: { kind: "CUSTOMER" },
            status: code ? "CREATED" : "NEEDS_CHECK",
            text: "Zwrot zgłoszony",
          },
        ],
        inpost: code
          ? [
              parcel(number, code, filed, {
                ...(sent !== undefined && { sentAt: ago(sent) }),
                ...(arrived !== undefined && { deliveredAt: ago(arrived) }),
              }),
            ]
          : [],
        ...fields,
      } satisfies z.input<typeof StoreReturnSchema>),
      id,
    };
    returns.push(storeReturn);
    const { refund } = storeReturn;
    if (refund) {
      if (storeReturn.stockRestoredAt) {
        storeReturn.stockRestoredLineIds = refund.lines
          .filter(({ restock }) => restock > 0)
          .map(({ lineItemId }) => lineItemId);
      }
      order.refund = withStoreRefund(order, id, {
        status: refund.status,
        amount: refund.amount,
        delivery: refund.delivery,
        lines: refund.lines.map(({ lineItemId, quantity }) => ({
          id: lineItemId,
          quantity,
        })),
      });
    }
  }

  /** A refund of the whole order, sent through P24 and confirmed. */
  const refundOf = (
    number: string,
    days: number,
    overrides: Partial<NonNullable<StoredStoreReturn["refund"]>> = {},
  ): NonNullable<StoredStoreReturn["refund"]> => {
    const order = orders.get(number)!;
    const delivery = toGrosze(order.delivery?.cost?.amount ?? "0");
    const products = toGrosze(order.summary.totalToPay.amount) - delivery;
    const uuid = `demo-refund-${number}`;
    return {
      method: "P24",
      amount: products + delivery,
      products,
      delivery,
      lines: order.lineItems.map(({ id, quantity }) => ({
        lineItemId: id,
        quantity,
        restock: quantity,
      })),
      status: "DONE",
      attempts: [
        {
          requestId: uuid,
          refundsUuid: uuid,
          startedAt: ago(days),
          result: ATTEMPT_RESULTS[overrides.status ?? "DONE"],
        },
      ],
      refundsUuids: [uuid],
      refundedAt: ago(days),
      ...overrides,
    };
  };
  const finished = (number: string, days: number) => ({
    stockRestoreStartedAt: ago(days),
    stockRestoredAt: ago(days),
    refundDocument: { filePath: `refund-documents/demo-${number}.pdf` },
    refundEmailSentAt: ago(days),
  });
  /** While the money is not confirmed the stock is back, and the document and the e-mail wait. */
  const onlyStock = (days: number) => ({
    stockRestoreStartedAt: ago(days),
    stockRestoredAt: ago(days),
  });

  // --- Orders without a return: the customer's form.
  addOrder({
    number: "W6JYL44", // not sent yet
    customer: KATE,
    items: [
      { id: "w1", name: "Kozaki damskie Lavora", size: "38", price: "249.99" },
    ],
  });
  addOrder({
    number: "V5NDK74", // over 60 days
    customer: person("Adam Sowa", "adam.sowa", "600100214"),
    items: [
      { id: "v1", name: "Trapery męskie Badoxx", size: "43", price: "199.99" },
    ],
    delivered: 70,
  });
  addOrder({
    number: "X7CAN33",
    customer: KATE,
    items: [
      { id: "c1", name: "Klapki damskie Inblu", size: "38", price: "64.99" },
    ],
    cancelled: true,
  });
  addOrder({
    number: "E3MUL78", // two products, one in two pairs, nothing reported
    customer: KATE,
    items: [
      {
        id: "e1",
        name: "Sneakersy damskie Lavora",
        size: "38",
        price: "129.99",
      },
      {
        id: "e2",
        name: "Kapcie domowe Befado",
        size: "38",
        price: "44.99",
        quantity: 2,
      },
    ],
    delivered: 7,
  });
  addOrder({
    number: "Y4CQD89", // cash on delivery, with a paid delivery
    customer: person("Tomasz Zieliński", "tomasz.zielinski", "600100202"),
    items: [
      { id: "y1", name: "Kapcie domowe Befado", size: "43", price: "44.99" },
    ],
    cashOnDelivery: true,
    delivery: "9.99",
    delivered: 10,
  });
  addOrder({
    number: "N2LAT56", // 31 to 60 days: accepted without a word
    customer: person("Anna Wójcik", "anna.wojcik", "600100203"),
    items: [
      { id: "n1", name: "Botki damskie Filippo", size: "39", price: "169.99" },
    ],
    delivered: 39,
  });

  // --- Returns from the panel mockup.
  addOrder({
    number: "K7MPX24",
    customer: KATE,
    items: [
      {
        id: "k1",
        name: "Sneakersy damskie Lavora",
        size: "38",
        price: "129.99",
      },
      { id: "k2", name: "Botki damskie Lavora", size: "38", price: "179.99" },
    ],
    delivered: 7,
  });
  addReturn({
    number: "K7MPX24",
    declared: { k2: 1 },
    filed: 3,
    sent: 2,
    arrived: 1,
    code: "4821903476",
    fields: { status: "DELIVERED" },
  });
  addOrder({
    number: "B4TRW94",
    customer: KATE,
    items: [
      { id: "b1", name: "Kapcie domowe Befado", size: "38", price: "44.99" },
    ],
    delivery: "9.99",
    delivered: 14,
  });
  addReturn({
    number: "B4TRW94",
    filed: 3,
    sent: 2,
    arrived: 0,
    code: "5530118264",
    reason: "DONT_LIKE_IT",
    fields: {
      status: "DELIVERED",
      description: "Kolor jest inny niż na zdjęciu.",
    },
  });
  addOrder({
    number: "H9DQS64",
    customer: person("Tomasz Zieliński", "tomasz.zielinski", "600100202"),
    items: [
      {
        id: "h1",
        name: "Trampki męskie Big Star",
        size: "43",
        price: "89.99",
        quantity: 2,
      },
    ],
    cashOnDelivery: true,
    delivered: 10,
  });
  addReturn({
    number: "H9DQS64",
    filed: 4,
    sent: 2,
    arrived: 0,
    code: "7719402653",
    reason: "TOO_LARGE",
    fields: {
      status: "DELIVERED",
      bankAccount: {
        number: "46999900000000123456789012",
        owner: "Tomasz Zieliński",
      },
    },
  });

  /** One pair and P24, like most rows of the mockup. */
  const single = (
    number: string,
    customer: Person,
    item: Omit<Item, "id">,
    delivered = 9,
    cashOnDelivery = false,
  ) =>
    addOrder({
      number,
      customer,
      items: [{ id: `${number}-1`, ...item }],
      delivered,
      cashOnDelivery,
    });

  single("T5GBN36", person("Marek Wrona", "marek.wrona", "600100206"), {
    name: "Półbuty męskie Badoxx",
    size: "44",
    price: "139.99",
  });
  addReturn({
    number: "T5GBN36",
    filed: 7,
    sent: 4,
    arrived: 2,
    since: 1,
    code: "6047731985",
    fields: {
      status: "NEEDS_CHECK",
      problem: "REFUND_UNKNOWN",
      refund: refundOf("T5GBN36", 1, {
        status: "UNKNOWN",
        refundedAt: undefined,
      }),
      ...onlyStock(1),
    },
  });
  single("J4SNE17", person("Ewelina Duda", "ewelina.duda", "600100209"), {
    name: "Klapki damskie Inblu",
    size: "39",
    price: "64.99",
  });
  addReturn({
    number: "J4SNE17",
    filed: 0,
    fields: { status: "NEEDS_CHECK", problem: "NO_CODE" },
  });
  single(
    "R3VNC84",
    person("Anna Wójcik", "anna.wojcik", "600100203"),
    { name: "Półbuty dziecięce Kornecki", size: "31", price: "119.99" },
    39,
  );
  addReturn({
    number: "R3VNC84",
    filed: 0,
    code: "2086447159",
    fields: { status: "CREATED" },
  });
  single("M2KHT53", person("Paweł Lis", "pawel.lis", "600100204"), {
    name: "Sneakersy męskie Big Star",
    size: "42",
    price: "159.99",
  });
  addReturn({
    number: "M2KHT53",
    filed: 2,
    sent: 1,
    code: "3360958127",
    fields: { status: "SENT" },
  });
  single(
    "D8WQA71",
    person("Ewa Kaczmarek", "ewa.kaczmarek", "600100205"),
    { name: "Botki dziecięce Kornecki", size: "29", price: "109.99" },
    9,
    true,
  );
  addReturn({
    number: "D8WQA71",
    filed: 1,
    code: "9184027736",
    fields: {
      status: "CREATED",
      bankAccount: {
        number: "97999900000000432143214321",
        owner: "Ewa Kaczmarek",
      },
    },
  });
  single("C9RLY20", person("Joanna Sikora", "joanna.sikora", "600100207"), {
    name: "Czółenka damskie Vinceza",
    size: "37",
    price: "119.99",
  });
  addReturn({
    number: "C9RLY20",
    filed: 5,
    sent: 3,
    arrived: 1,
    since: 0,
    code: "2275610493",
    fields: {
      status: "REFUND_PENDING",
      refund: refundOf("C9RLY20", 0, {
        status: "PENDING",
        refundedAt: undefined,
      }),
      ...onlyStock(0),
    },
  });
  single("F6XPU88", person("Piotr Maj", "piotr.maj", "600100208"), {
    name: "Trapery męskie Badoxx",
    size: "45",
    price: "199.99",
  });
  addReturn({
    number: "F6XPU88", // paid back, but the save of our stock failed: "Ponów"
    filed: 8,
    sent: 7,
    arrived: 4,
    since: 1,
    code: "8052946617",
    fields: {
      status: "DONE",
      refund: refundOf("F6XPU88", 1),
      ...finished("F6XPU88", 1),
      stockRestoredAt: undefined,
      stockFailedLineIds: ["F6XPU88-1"],
    },
  });
  single("A9HUF35", person("Lena Mazur", "lena.mazur", "600100210"), {
    name: "Sneakersy damskie Lavora",
    size: "37",
    price: "129.99",
  });
  addReturn({
    number: "A9HUF35",
    filed: 8,
    sent: 7,
    arrived: 4,
    code: "4418250937",
    fields: {
      status: "DONE",
      refund: refundOf("A9HUF35", 4),
      ...finished("A9HUF35", 4),
    },
  });
  single(
    "P3ZKD71",
    person("Igor Baran", "igor.baran", "600100211"),
    { name: "Trampki męskie Big Star", size: "41", price: "89.99" },
    52,
  );
  addReturn({
    number: "P3ZKD71",
    filed: 23,
    sent: 21,
    arrived: 18,
    code: "3902715846",
    fields: {
      status: "REJECTED",
      rejection: {
        reason: "EMPTY_PARCEL",
        message: "Paczka, która do nas dotarła, była pusta.",
        at: ago(18),
      },
    },
  });
  single(
    "G7TVA28",
    person("Zofia Kot", "zofia.kot", "600100212"),
    { name: "Kapcie domowe Befado", size: "37", price: "44.99" },
    21,
  );
  addReturn({
    number: "G7TVA28",
    filed: 17,
    since: 3,
    code: "6632097451",
    fields: { status: "EXPIRED" },
  });
  single("N6CFB94", person("Beata Wolska", "beata.wolska", "600100213"), {
    name: "Botki damskie Filippo",
    size: "39",
    price: "169.99",
  });
  addReturn({
    number: "N6CFB94",
    filed: 6,
    sent: 4,
    arrived: 2,
    since: 1,
    code: "7102846395",
    fields: {
      status: "HELD",
      hold: {
        text: "W paczce znaleźliśmy inne buty niż w zgłoszeniu.",
        at: ago(1),
      },
    },
  });

  // --- States that the mockup reaches by clicking.
  single("L5REF23", person("Karol Sroka", "karol.sroka", "600100215"), {
    name: "Półbuty męskie Badoxx",
    size: "42",
    price: "139.99",
  });
  addReturn({
    number: "L5REF23", // P24 refused
    filed: 6,
    sent: 5,
    arrived: 2,
    since: 0,
    code: "5093317742",
    reason: "DIFFERENT",
    fields: {
      status: "NEEDS_CHECK",
      problem: "REFUND_REFUSED",
      refund: refundOf("L5REF23", 0, {
        status: "REFUSED",
        refusal: "Za mało środków na koncie Przelewy24.",
        refundedAt: undefined,
      }),
      ...onlyStock(0),
    },
  });
  single(
    "Q8NEW45",
    person("Magda Zając", "magda.zajac", "600100216"),
    { name: "Klapki damskie Inblu", size: "37", price: "64.99" },
    24,
  );
  addReturn({
    number: "Q8NEW45", // the code expired, a new one was sent
    filed: 18,
    since: 0,
    fields: {
      status: "CREATED",
      inpost: [
        parcel("Q8NEW45", "7730425518", 18),
        parcel("Q8NEW45", "1649305528", 0),
      ],
    },
  });
  addOrder({
    number: "S7PAR56",
    customer: person("Olga Wilk", "olga.wilk", "600100217"),
    items: [
      { id: "s1", name: "Kapcie domowe Befado", size: "39", price: "24.99" },
      { id: "s2", name: "Klapki damskie Inblu", size: "39", price: "19.99" },
    ],
    delivery: "9.99",
    delivered: 12,
  });
  addReturn({
    number: "S7PAR56", // a part was paid back, the rest arrived: now with the delivery
    suffix: "-1",
    declared: { s1: 1 },
    filed: 10,
    sent: 9,
    arrived: 7,
    code: "3187740625",
    fields: {
      status: "DONE",
      refund: refundOf("S7PAR56", 7, {
        amount: 2499,
        products: 2499,
        delivery: 0,
        lines: [{ lineItemId: "s1", quantity: 1, restock: 1 }],
      }),
      ...finished("S7PAR56", 7),
    },
  });
  addReturn({
    number: "S7PAR56",
    suffix: "-2",
    declared: { s2: 1 },
    filed: 4,
    sent: 3,
    arrived: 1,
    code: "8841206937",
    fields: { status: "DELIVERED" },
  });
  single(
    "U2LDW67",
    person("Jan Bielak", "jan.bielak", "600100218"),
    { name: "Trapery męskie Badoxx", size: "44", price: "199.99" },
    20,
    true,
  );
  addReturn({
    number: "U2LDW67", // cash on delivery, a lower amount, the shoes do not go back on stock
    filed: 15,
    sent: 14,
    arrived: 12,
    code: "6205518349",
    fields: {
      status: "DONE",
      bankAccount: {
        number: "18999900000000555566667777",
        owner: "Jan Bielak",
      },
      refund: refundOf("U2LDW67", 12, {
        method: "TRANSFER",
        amount: 15000,
        changeReason: "Buty mają ślady noszenia na podeszwie.",
        lines: [{ lineItemId: "U2LDW67-1", quantity: 1, restock: 0 }],
        attempts: [],
        refundsUuids: [],
      }),
      refundDocument: { filePath: "refund-documents/demo-U2LDW67.pdf" },
      refundEmailSentAt: ago(12),
    },
  });

  return { orders: [...orders.values()], returns };
}

/** The Allegro rows of the panel mockup, as `addOrdersToReturns` gives them. */
export function buildMockupAllegroReturns(now = new Date()): ReturnWithOrder[] {
  const ago = (days: number) =>
    new Date(now.getTime() - days * DAY_MS).toISOString();
  const build = (
    id: string,
    referenceNumber: string,
    login: string,
    buyerName: string,
    item: { name: string; size: string; price: string; reason: string },
    filed: number,
    sent: number,
    status: ReturnWithOrder["status"],
    refundMethod: NonNullable<ReturnWithOrder["order"]>["refundMethod"],
    account?: string,
  ): ReturnWithOrder => ({
    ...parseFixture("mockup Allegro return", allegroReturnSchema, {
      id,
      createdAt: ago(filed),
      referenceNumber,
      orderId: `allegro-${id}`,
      buyer: { email: `${login}@example.com`, login },
      items: [
        {
          offerId: `offer-${id}`,
          quantity: 1,
          name: item.name,
          price: { amount: item.price, currency: "PLN" },
          reason: { type: item.reason },
        },
      ],
      ...(account && {
        refund: {
          bankAccount: {
            owner: buyerName,
            accountNumber: account,
            iban: `PL${account}`,
            swift: "",
            address: { street: "", city: "", postCode: "", countryCode: "PL" },
          },
        },
      }),
      parcels: [
        {
          createdAt: ago(sent),
          waybill: `waybill-${id}`,
          transportingWaybill: null,
          carrierId: "INPOST",
          transportingCarrierId: null,
          sender: { phoneNumber: "600100300" },
        },
      ],
      marketplaceId: "allegro-pl",
      status,
    }),
    order: {
      id: `demo-allegro-order-${id}`,
      buyerName,
      refundMethod,
      offers: [
        {
          allegroId: `offer-${id}`,
          size: item.size,
          thumbnail: "https://example.com/shoe.jpg",
          signature: item.name,
        },
      ],
    },
  });
  return [
    build(
      "AL-COD",
      "QX4T/2026",
      "marta_buty77",
      "Marta Zych",
      {
        name: "Kozaki damskie Lavora",
        size: "40",
        price: "249.99",
        reason: "DONT_LIKE_IT",
      },
      6,
      4,
      "DELIVERED",
      "TRANSFER",
      "18999900000000555566667777",
    ),
    build(
      "AL-1",
      "RM7K/2026",
      "jan_k_88",
      "Jan Król",
      {
        name: "Trampki męskie Big Star",
        size: "44",
        price: "89.99",
        reason: "MISTAKE",
      },
      4,
      3,
      "DELIVERED",
      "ALLEGRO",
    ),
    build(
      "AL-2",
      "SB2W/2026",
      "olaolka",
      "Aleksandra Pik",
      {
        name: "Kapcie domowe Befado",
        size: "36",
        price: "44.99",
        reason: "DONT_LIKE_IT",
      },
      2,
      1,
      "IN_TRANSIT",
      "ALLEGRO",
    ),
    build(
      "AL-3",
      "PK9D/2026",
      "robert-nowy",
      "Robert Gil",
      {
        name: "Półbuty męskie Badoxx",
        size: "43",
        price: "139.99",
        reason: "NOT_AS_DESCRIBED",
      },
      13,
      11,
      "COMMISSION_REFUNDED",
      "REFUNDED",
    ),
  ];
}
