/**
 * The data of the accepted mockup D (docs/new-version/features/F10-wiadomosci-allegro/mockup/f10.js and obsluga-d.js) in the
 * shape of the contract, one scene for every state of its switcher. All people, orders and conversations are made up.
 * For tests and for building the pages only: nothing in the application may import it.
 */
import type { AiLimits, AiProposalView } from "@/server/ai/types";
import { claimSubjectKey, replySubjectKey, threadIdOf } from "./proposalKeys";
import type {
  ClaimChoices,
  ClaimSort,
  CustomerThread,
  ListFilter,
  ReplyOutput,
  ThreadTab,
  VariantRule,
} from "./schemas";
import type {
  AcceptClaimResult,
  AllegroRefund,
  CheckedValue,
  ClaimView,
  IndicatorItem,
  IndicatorView,
  OfferContext,
  OrderContext,
  ReplyTemplateView,
  ReplyVariantView,
  ReplyVersionDetails,
  Salutation,
  SendMessageResult,
  SyncView,
  ThreadListView,
  ThreadMessage,
  ThreadRow,
  ThreadView,
} from "./types";

/** Polish winter time, as the mockup writes it. */
const at = (local: string) => new Date(`${local}:00+01:00`).toISOString();

/** "Now" of every scene: Monday, 10:20. */
export const FIXTURES_NOW = at("2026-12-14T10:20");
const TODAY = "2026-12-14";
const SENT_AT = at("2026-12-14T10:21");

const YOU = { id: "user-you", name: "Ty" };
const ANNA = { id: "user-anna", name: "Anna" };
const SYSTEM = { id: "system", name: "System" };
const SIGNATURE = "\n\nPozdrawiamy\nKama Obuwie";
const letter = (text: string) => `Dzień dobry,\n\n${text}${SIGNATURE}`;

// ---------- Offers and orders ----------

/** `sizes`: size, stock, insole in cm. */
const offer = (
  allegroId: string,
  brand: string,
  producerCode: string,
  sku: string,
  name: string,
  price: number,
  sizes: [string, number, number][],
): OfferContext => ({
  allegroId,
  name,
  imageUrl: null,
  price,
  brand,
  producerCode,
  sku,
  sizes: sizes.map(([size, stock, insoleCm]) => ({ size, stock, insoleCm })),
});

const sneakers = offer(
  "17845521093",
  "Venezia",
  "VNZ-SNK-2041",
  "VEN-SNK2041-BIA",
  "Sneakersy damskie skórzane białe na grubej podeszwie Venezia",
  24999,
  [
    ["36", 1, 23.5],
    ["37", 3, 24],
    ["38", 2, 24.5],
    ["39", 0, 25.5],
    ["40", 1, 26],
    ["41", 0, 26.5],
  ],
);
const boots = offer(
  "17845530218",
  "Lasso",
  "LS-TRZ-7730",
  "LAS-TRZ7730-BRA",
  "Trzewiki męskie skórzane ocieplane brązowe Lasso",
  31900,
  [
    ["41", 2, 27],
    ["42", 1, 27.5],
    ["43", 1, 28.5],
    ["44", 0, 29],
    ["45", 1, 30],
    ["46", 0, 30.5],
  ],
);
const kidsBoots = offer(
  "17845544870",
  "Bartek",
  "BRT-11782",
  "BAR-11782-GRA",
  "Kozaki dziecięce zimowe ocieplane granatowe z odblaskiem",
  15999,
  [
    ["27", 2, 17.5],
    ["28", 1, 18],
    ["29", 3, 18.5],
    ["30", 0, 19.5],
    ["31", 2, 20],
    ["32", 1, 20.5],
  ],
);
const ankleBoots = offer(
  "17845561102",
  "Sergio Leone",
  "SL-BT-552",
  "SER-BT552-CZA",
  "Botki damskie na słupku zamszowe czarne z suwakiem",
  18999,
  [
    ["36", 0, 23.5],
    ["37", 1, 24],
    ["38", 0, 24.5],
    ["39", 2, 25.5],
    ["40", 0, 26],
    ["41", 0, 26.5],
  ],
);
const kidsShoes = offer(
  "17845579934",
  "Lasocki Kids",
  "CI12-2655-01",
  "LAK-26550-SZA",
  "Półbuty dziecięce sznurowane skórzane szare",
  11999,
  [
    ["25", 1, 16.5],
    ["26", 0, 17],
    ["27", 2, 17.5],
    ["28", 1, 18],
  ],
);
const highBoots = offer(
  "17845582240",
  "Venezia",
  "VNZ-KOZ-0918",
  "VEN-KOZ0918-CZA",
  "Kozaki damskie skórzane za kolano czarne na płaskiej podeszwie",
  35900,
  [
    ["37", 1, 24],
    ["38", 2, 24.5],
    ["39", 1, 25.5],
    ["40", 0, 26],
  ],
);

const item = (
  { name, price }: OfferContext,
  size: string,
  status = "wysłane",
): OrderContext["items"][number] => ({
  name,
  size,
  quantity: 1,
  price: price ?? 0,
  status,
});

const delivered = (
  carrier: string,
  number: string,
  day: string,
): OrderContext["shipment"] => ({
  carrier,
  number,
  status: "doręczona",
  at: at(`${day}T12:00`),
  deliveredAt: at(`${day}T12:00`),
});

const order = (
  number: string,
  day: string,
  isSmart: boolean,
  items: OrderContext["items"],
  shipment: OrderContext["shipment"],
  refunds: AllegroRefund[] = [],
): OrderContext => {
  const total = items.reduce(
    (sum, { price, quantity }) => sum + price * quantity,
    0,
  );
  const refunded = refunds.reduce((sum, { amount }) => sum + amount, 0);
  return {
    id: `order-${number}`,
    number,
    orderedAt: at(`${day}T12:00`),
    total,
    isSmart,
    items,
    shipment,
    refunds,
    refundState:
      refunded === 0 ? "NONE" : refunded >= total ? "FULL" : "PARTIAL",
  };
};

const INPOST = "InPost Paczkomat";
const orders = {
  aleksandra: order(
    "7f3c2a91",
    "2026-12-09",
    true,
    [item(sneakers, "37")],
    delivered(INPOST, "620133489201774412337761", "2026-12-11"),
  ),
  marta: order(
    "b81e04c7",
    "2026-11-28",
    true,
    [item(ankleBoots, "38", "anulowane")],
    null,
    [
      {
        amount: 18999,
        day: "2026-12-03",
        sizes: ["38"],
        scope: "całe zamówienie (brak rozmiaru)",
      },
    ],
  ),
  joanna: order(
    "c0d9551e",
    "2026-12-05",
    true,
    [item(kidsShoes, "26", "anulowane, brak na stanie"), item(kidsShoes, "27")],
    delivered(INPOST, "620133489201774412339902", "2026-12-09"),
    [
      {
        amount: 11999,
        day: "2026-12-06",
        sizes: ["26"],
        scope: "rozmiar 26 (brak na stanie)",
      },
    ],
  ),
  krzysztof: order("4ae7f012", "2026-11-20", false, [item(boots, "43")], {
    carrier: "DPD",
    number: "1000634988211U",
    status: "w drodze od 8 dni",
    at: at("2026-11-21T12:00"),
    deliveredAt: null,
  }),
  ewaNovember: order(
    "e5b2c38d",
    "2026-11-02",
    true,
    [item(highBoots, "38")],
    delivered(INPOST, "620133489201774412301145", "2026-11-04"),
  ),
  dominika: order(
    "91fd60a4",
    "2026-11-10",
    false,
    [item(ankleBoots, "39")],
    delivered("DPD", "1000634990412U", "2026-11-13"),
  ),
  natalia: order(
    "38c1aa5f",
    "2026-12-04",
    true,
    [item(sneakers, "39")],
    delivered(INPOST, "620133489201774412340018", "2026-12-07"),
  ),
  pawel: order(
    "d7702be3",
    "2026-11-24",
    true,
    [item(boots, "42", "anulowane, brak na stanie"), item(kidsBoots, "31")],
    delivered(INPOST, "620133489201774412322590", "2026-11-27"),
    [
      {
        amount: 31900,
        day: "2026-11-25",
        sizes: ["42"],
        scope: "rozmiar 42 (brak na stanie)",
      },
    ],
  ),
  piotr: order(
    "5c03e9b8",
    "2026-12-12",
    false,
    [item(boots, "45", "do wysłania")],
    null,
  ),
  grzegorz: order(
    "a61b7f20",
    "2026-12-08",
    false,
    [item(boots, "44")],
    delivered("DPD", "1000635001877U", "2026-12-10"),
  ),
  ewaDecember: order(
    "f20c6d14",
    "2026-12-09",
    true,
    [item(highBoots, "38")],
    delivered(INPOST, "620133489201774412344471", "2026-12-11"),
  ),
};

// ---------- Threads ----------

const message = (
  from: ThreadMessage["from"],
  local: string,
  text: string,
  files: string[] = [],
): ThreadMessage => ({
  id: `message-${local}-${from.toLowerCase()}`.replace(/[^a-zA-Z0-9-]/g, "-"),
  from,
  at: at(local),
  text,
  attachments: files.map((name) => ({
    id: `file-${name.replace(/\W/g, "-")}`,
    name,
    kind: name.endsWith(".pdf") ? "PDF" : "IMAGE",
  })),
});

const FROM_DEFAULT: Salutation = {
  form: "PANSTWO",
  source: "DEFAULT",
  explanation: "brak formy w treści i brak zamówienia",
};
const fromText = (form: "PANI" | "PAN", word: string): Salutation => ({
  form,
  source: "TEXT",
  explanation: `z treści: „${word}”`,
});
const fromName = (form: "PANI" | "PAN", name: string): Salutation => ({
  form,
  source: "ORDER_NAME",
  explanation: `z imienia w zamówieniu: ${name} (właściciel konta)`,
});

type ThreadSeed = {
  id: string;
  source?: CustomerThread["source"];
  login: string;
  topic: string;
  reason: string;
  allegroStatus?: string;
  offer?: OfferContext;
  order?: OrderContext;
  messages: ThreadMessage[];
  salutation?: Salutation;
  row?: Partial<ThreadRow>;
  view?: Partial<ThreadView>;
};

function thread(tab: ThreadTab, seed: ThreadSeed): ThreadView {
  const source = seed.source ?? "MESSAGING";
  const ref = { source, allegroId: seed.id };
  const newest = seed.messages[seed.messages.length - 1];
  const last =
    seed.messages.findLast(({ from }) => from !== "ALLEGRO") ?? newest;
  const lastMessageFrom =
    last.from === "BUYER" ? "BUYER" : last.from === "US" ? "SELLER" : "OTHER";
  return {
    row: {
      id: threadIdOf(ref),
      tab,
      source,
      buyerLogin: seed.login,
      topic: seed.topic,
      orderNumber: seed.order?.number ?? null,
      offerName: seed.offer?.name ?? null,
      lastMessageAt: last.at,
      lastMessageFrom,
      state: "TO_REPLY",
      reminder: null,
      isPostponed: false,
      isUnmarked: false,
      firstReplyDueAt: null,
      proposal: null,
      openedBy: null,
      claim: null,
      ...seed.row,
    },
    reason: seed.reason,
    allegroStatus: seed.allegroStatus ?? "Otwarty",
    note: null,
    conversation: {
      status: "OK",
      messages: seed.messages,
      lastMessageId: newest.id,
    },
    offer: seed.offer ?? null,
    order: seed.order ?? null,
    claim: null,
    replySubjectKey:
      last.from === "BUYER" ? replySubjectKey(ref, last.id) : null,
    answers: null,
    salutation: seed.salutation ?? FROM_DEFAULT,
    canRequestEnd: false,
    canSend: true,
    ...seed.view,
  };
}

const READY = { status: "READY", hasTemplate: true } as const;
const READY_WITHOUT_TEMPLATE = { status: "READY", hasTemplate: false } as const;
const reminderOn = (day: string): Partial<ThreadRow> => ({
  state: "REMINDER",
  reminder: { day, isDue: day <= TODAY },
  isPostponed: day > TODAY,
});

const w1 = thread("MESSAGES", {
  id: "w1",
  login: "ola_biega",
  topic: "Rozmiar 38",
  reason: "Pytanie o rozmiar",
  offer: sneakers,
  order: orders.aleksandra,
  messages: [
    message(
      "BUYER",
      "2026-12-14T09:42",
      "Dzien dobry, kupilam u Panstwa te sneakersy w 37 ale jednak sa troche za male w palcach. Czy jest jeszcze 38? Jak tak to chcialabym jeszcze jedna pare zamowic albo wymienic jak sie da. Pozdrawiam",
    ),
  ],
  salutation: fromText("PANI", "kupilam"),
  row: { proposal: READY },
});
const w2 = thread("MESSAGES", {
  id: "w2",
  login: "tomek.k88",
  topic: "44?",
  reason: "Pytanie o rozmiar",
  offer: boots,
  messages: [
    message(
      "BUYER",
      "2026-12-14T08:05",
      "czy bedzie 44? w ofercie nie ma a potrzebuje na prezent przed swietami",
    ),
  ],
  row: { proposal: READY },
});
const w3 = thread("MESSAGES", {
  id: "w3",
  login: "mama_jasia",
  topic: "Wymiana kozaków",
  reason: "Wymiana rozmiaru",
  offer: kidsBoots,
  order: orders.pawel,
  messages: [
    message(
      "BUYER",
      "2026-12-13T19:31",
      "Dzień dobry, kozaki dla synka w rozmiarze 31 są za duże, czy mogę je wymienić na 30? Buty nie były noszone, tylko przymierzone w domu.",
      ["kozaki.jpg"],
    ),
  ],
  salutation: fromName("PAN", "Paweł"),
  row: { proposal: READY, openedBy: "Anna" },
});
const w4 = thread("MESSAGES", {
  id: "w4",
  login: "kasia_zak",
  topic: "kiedy 41?",
  reason: "Pytanie o dostawę",
  offer: sneakers,
  messages: [
    message(
      "BUYER",
      "2026-12-14T07:58",
      "Hej, kiedy bedzie 41 w tych bialych? Czekam juz 2 tygodnie i ciagle nie ma :(",
    ),
  ],
  row: { proposal: { status: "QUESTIONS", hasTemplate: false } },
});
const w5 = thread("MESSAGES", {
  id: "w5",
  login: "user_7731",
  topic: "Re: zamówienie",
  reason: "Podziękowanie",
  order: orders.grzegorz,
  messages: [
    message(
      "US",
      "2026-12-11T12:02",
      "Dzień dobry, paczka została nadana, numer przesyłki DPD: 1000635001877U. Pozdrawiamy, Kama Obuwie",
    ),
    message("BUYER", "2026-12-12T16:10", "Dziękuję, dotarło wszystko ok"),
  ],
  salutation: fromName("PAN", "Grzegorz"),
  row: { proposal: READY_WITHOUT_TEMPLATE },
});
const w6 = thread("MESSAGES", {
  id: "w6",
  login: "pmajewski",
  topic: "Faktura VAT",
  reason: "Faktura",
  offer: boots,
  order: orders.piotr,
  messages: [
    message(
      "BUYER",
      "2026-12-14T10:02",
      "Witam, zapomniałem zaznaczyć fakturę przy zakupie. Czy mogę prosić o fakturę VAT na firmę? NIP podam w kolejnej wiadomości.",
    ),
  ],
  salutation: fromText("PAN", "zapomniałem"),
  row: { proposal: READY_WITHOUT_TEMPLATE },
});
const w7 = thread("MESSAGES", {
  id: "w7",
  login: "zuza_k",
  topic: "Długość wkładki",
  reason: "Pytanie o rozmiar",
  offer: highBoots,
  messages: [
    message("BUYER", "2026-12-12T10:44", "Jaka jest długość wkładki w 39?"),
    message(
      "US",
      "2026-12-12T11:20",
      "Dzień dobry, długość wkładki w rozmiarze 39 to 25,5 cm. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  row: { state: "RESOLVED" },
});
const w8 = thread("MESSAGES", {
  id: "w8",
  login: "bart_nowak",
  topic: "Kolor na żywo",
  reason: "Pytanie o produkt",
  offer: ankleBoots,
  messages: [
    message(
      "BUYER",
      "2026-12-11T14:30",
      "Czy ta czerń to bardziej grafit? Na zdjęciu wygląda na szary.",
    ),
    message(
      "US",
      "2026-12-11T15:04",
      "Dzień dobry, sprawdzimy i prześlemy zdjęcie przy dziennym świetle. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  row: reminderOn(TODAY),
  view: {
    note: {
      text: "Zrobić zdjęcie botek przy dziennym świetle i odesłać",
      by: ANNA,
      at: at("2026-12-11T15:05"),
    },
  },
});
const w9 = thread("MESSAGES", {
  id: "w9",
  login: "lena_m",
  topic: "Rozmiar 31 przed świętami",
  reason: "Pytanie o produkt",
  offer: kidsBoots,
  messages: [
    message(
      "BUYER",
      "2026-12-12T10:48",
      "Dzień dobry, czy będzie jeszcze rozmiar 31 przed świętami? Chciałabym kupić na prezent.",
    ),
    message(
      "US",
      "2026-12-12T11:20",
      "Dzień dobry, dostawę od producenta mamy w czwartek. Wtedy sprawdzimy rozmiar 31 i od razu napiszemy. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  salutation: fromText("PANI", "Chciałabym"),
  row: reminderOn("2026-12-17"),
  view: {
    note: {
      text: "Dostawa od producenta w czwartek. Sprawdzić rozmiar 31 i odpisać.",
      by: ANNA,
      at: at("2026-12-12T11:22"),
    },
  },
});

const d1 = thread("DISPUTES", {
  id: "d1",
  login: "marta_lisowska",
  topic: "Brak zwrotu pieniędzy",
  reason: "Brak zwrotu wpłaty",
  offer: ankleBoots,
  order: orders.marta,
  messages: [
    message(
      "ALLEGRO",
      "2026-12-14T09:15",
      "Kupujący zgłosił problem z zakupem: Brak zwrotu pieniędzy po anulowaniu zamówienia.",
    ),
    message(
      "BUYER",
      "2026-12-14T09:15",
      "Zamówienie zostało anulowane 2 tygodnie temu i dalej nie mam pieniędzy na koncie!!! Dostałam tylko smsa że nie ma rozmiaru. Proszę o pilny zwrot 189,99 zł bo inaczej zgłoszę sprawę dalej.",
    ),
  ],
  salutation: fromText("PANI", "Dostałam"),
  row: { proposal: READY, firstReplyDueAt: at("2026-12-15T09:15") },
});
const d2 = thread("DISPUTES", {
  id: "d2",
  login: "joanna.w",
  topic: "Brak produktu w przesyłce",
  reason: "Brak produktu w przesyłce",
  offer: kidsShoes,
  order: orders.joanna,
  messages: [
    message(
      "ALLEGRO",
      "2026-12-12T17:40",
      "Kupujący zgłosił problem z zakupem: Brak produktu w przesyłce.",
    ),
    message(
      "BUYER",
      "2026-12-12T17:40",
      "Otrzymałam tylko jedne buty w rozmiarze 27, brak butów w rozmiarze 26. Proszę o zwrot wpłaty albo dosłanie.",
      ["paczka.jpg"],
    ),
  ],
  salutation: fromText("PANI", "Otrzymałam"),
  row: {
    proposal: { status: "VARIANT_CHOICE", hasTemplate: true },
    firstReplyDueAt: at("2026-12-14T17:40"),
  },
});
const d3 = thread("DISPUTES", {
  id: "d3",
  source: "ISSUES",
  login: "krzysiek_m",
  topic: "Nie otrzymałem przedmiotu",
  reason: "Nie otrzymałem przedmiotu",
  allegroStatus: "Trwa",
  offer: boots,
  order: orders.krzysztof,
  messages: [
    message(
      "BUYER",
      "2026-11-29T18:02",
      "Paczka od tygodnia stoi w DPD, nikt nic nie wie.",
    ),
    message(
      "US",
      "2026-11-30T09:11",
      "Dzień dobry, zgłosiliśmy reklamację przesyłki w DPD, damy znać, jak tylko odpowiedzą. Pozdrawiamy, Kama Obuwie",
    ),
    message("BUYER", "2026-12-09T20:45", "I co z ta paczka?"),
    message(
      "US",
      "2026-12-10T13:20",
      "Dzień dobry, DPD nadal szuka paczki. Jeśli nie znajdzie jej do środy, zwrócimy pieniądze. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  salutation: fromName("PAN", "Krzysztof"),
  row: reminderOn(TODAY),
  view: {
    canRequestEnd: true,
    note: {
      text: "DPD prowadzi reklamację przesyłki. Sprawdzić status, jeśli dalej w drodze, zaproponować zwrot.",
      by: YOU,
      at: at("2026-12-10T13:22"),
    },
  },
});
const d4 = thread("DISPUTES", {
  id: "d4",
  login: "pawel_r",
  topic: "Paczka uszkodzona",
  reason: "Paczka uszkodzona",
  allegroStatus: "Zamknięty",
  offer: kidsBoots,
  order: orders.pawel,
  messages: [
    message("BUYER", "2026-11-28T08:12", "Karton był rozdarty, ale buty całe."),
    message(
      "US",
      "2026-11-28T09:40",
      "Dzień dobry, przepraszamy, dziękujemy za informację. Pozdrawiamy, Kama Obuwie",
    ),
    message(
      "ALLEGRO",
      "2026-12-01T10:00",
      "Problem zamknięty automatycznie: przesyłka doręczona, brak dalszej rozmowy.",
    ),
  ],
  salutation: fromName("PAN", "Paweł"),
  row: { state: "CLOSED" },
  view: { canSend: false },
});

type ClaimSeed = Omit<ThreadSeed, "source" | "offer" | "order"> & {
  offer: OfferContext;
  order: OrderContext;
  filedOn: string;
  dueOn: string;
  claim: Partial<ClaimView> &
    Pick<ClaimView, "itemValue" | "itemSize" | "daysFromDelivery">;
};

const DUE_TIME = "T23:59";
function claim(seed: ClaimSeed): ThreadView {
  const filedAt = seed.messages[0].at;
  const decisionDueAt = at(`${seed.dueOn}${DUE_TIME}`);
  const view: ClaimView = {
    filedAt,
    decisionDueAt,
    expectation: "Zwrot pieniędzy",
    basis: "Rękojmia (niezgodność z umową)",
    isFreeReturnAvailable: true,
    returnRequest: null,
    decision: null,
    unfinished: null,
    returnReminderDay: null,
    isReturnTooLate: false,
    refund: { status: "NOT_YET" },
    ...seed.claim,
  };
  return thread("CLAIMS", {
    ...seed,
    source: "ISSUES",
    allegroStatus: seed.allegroStatus ?? "Zgłoszona",
    row: {
      claim: {
        filedAt,
        decisionDueAt,
        decision: view.decision?.status ?? "NONE",
        decidedAt: view.decision?.decidedAt ?? null,
        isUrgent: false,
        isUnfinished: view.unfinished !== null,
      },
      ...seed.row,
    },
    view: { claim: view, ...seed.view },
  });
}

const DEFECT = "Wada wykryta podczas użytkowania";
const refundForm = ({ id }: OrderContext) =>
  `/admin-panel/orders/allegro/send-refund/${id}`;
const SALES_CENTER = "https://salescenter.allegro.com/orders";

const r1 = claim({
  id: "r1",
  login: "natalia_k",
  topic: "Odkleja się podeszwa",
  reason: DEFECT,
  offer: sneakers,
  order: orders.natalia,
  filedOn: "2026-12-08",
  dueOn: "2026-12-22",
  messages: [
    message(
      "BUYER",
      "2026-12-08T21:14",
      "Po 4 dniach noszenia w prawym bucie odkleja się podeszwa przy palcach. Buty noszone tylko do pracy, nie po śniegu. W załączniku zdjęcia. Proszę o zwrot pieniędzy.",
      ["podeszwa1.jpg", "podeszwa2.jpg"],
    ),
  ],
  salutation: fromName("PANI", "Natalia"),
  claim: {
    itemValue: 24999,
    itemSize: "39",
    daysFromDelivery: 1,
    returnReminderDay: "2026-12-18",
  },
  row: { proposal: READY_WITHOUT_TEMPLATE },
});
const r2 = claim({
  id: "r2",
  login: "dominika_88",
  topic: "Pęknięty zamek",
  reason: DEFECT,
  offer: ankleBoots,
  order: orders.dominika,
  filedOn: "2026-12-02",
  dueOn: "2026-12-16",
  messages: [
    message(
      "BUYER",
      "2026-12-02T12:30",
      "Zamek w lewej botce się rozszedł i nie da się go zapiąć. Proszę o naprawę.",
      ["zamek.jpg"],
    ),
  ],
  salutation: fromName("PANI", "Dominika"),
  claim: {
    expectation: "Naprawa",
    isFreeReturnAvailable: false,
    itemValue: 18999,
    itemSize: "39",
    daysFromDelivery: 19,
    returnReminderDay: TODAY,
    isReturnTooLate: true,
  },
  row: {
    proposal: READY_WITHOUT_TEMPLATE,
    claim: {
      filedAt: at("2026-12-02T12:30"),
      decisionDueAt: at(`2026-12-16${DUE_TIME}`),
      decision: "NONE",
      decidedAt: null,
      isUrgent: true,
      isUnfinished: false,
    },
  },
});
const r3 = claim({
  id: "r3",
  login: "ewa_t",
  topic: "Przetarcie na cholewce",
  reason: "Towar niezgodny z ofertą",
  offer: highBoots,
  order: orders.ewaDecember,
  filedOn: "2026-12-14",
  dueOn: "2026-12-28",
  messages: [
    message(
      "BUYER",
      "2026-12-14T08:50",
      "Buty przyszły z przetarciem na cholewce, zauważyłam dopiero teraz przy przymierzaniu. Nie były noszone, mają metki. Zakup 9 grudnia.",
      ["przetarcie.jpg"],
    ),
  ],
  salutation: fromText("PANI", "zauważyłam"),
  claim: {
    itemValue: 35900,
    itemSize: "38",
    daysFromDelivery: 3,
    returnReminderDay: "2026-12-22",
  },
  row: { proposal: READY_WITHOUT_TEMPLATE },
});
const DECIDED = at("2026-12-14T10:05");
const r4 = claim({
  id: "r4",
  login: "pawel_r",
  topic: "Odbarwienie skóry",
  reason: DEFECT,
  allegroStatus: "Uznana",
  offer: kidsBoots,
  order: orders.pawel,
  filedOn: "2026-12-05",
  dueOn: "2026-12-19",
  messages: [
    message(
      "BUYER",
      "2026-12-05T15:40",
      "Kozaki syna odbarwiły się po pierwszym deszczu, skóra zrobiła się biała w plamy.",
    ),
    message(
      "US",
      "2026-12-14T10:05",
      "Dzień dobry, przepraszamy za wadę. Uznajemy reklamację i zwrócimy 159,99 zł. Butów nie trzeba odsyłać. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  salutation: fromName("PAN", "Paweł"),
  claim: {
    itemValue: 15999,
    itemSize: "31",
    daysFromDelivery: 8,
    returnReminderDay: "2026-12-17",
    returnRequest: {
      isRequired: false,
      method: "RETURN_NOT_REQUIRED",
      sentAt: DECIDED,
    },
    decision: {
      status: "ACCEPTED",
      resolution: "REFUND",
      amount: 15999,
      decidedAt: DECIDED,
    },
    refund: {
      status: "IN_SALES_CENTER",
      amount: 15999,
      href: SALES_CENTER,
    },
  },
  row: { isUnmarked: true },
});
const r5 = claim({
  id: "r5",
  login: "grzegorz_s",
  topic: "Pęknięta podeszwa",
  reason: DEFECT,
  offer: boots,
  order: orders.grzegorz,
  filedOn: "2026-12-10",
  dueOn: "2026-12-24",
  messages: [
    message(
      "BUYER",
      "2026-12-10T19:02",
      "Podeszwa pękła w poprzek po tygodniu. Proszę o wymianę na nowe.",
    ),
    message(
      "US",
      "2026-12-11T09:00",
      "Dzień dobry, przepraszamy za wadę butów. Uznajemy reklamację i wyślemy nową parę w rozmiarze 44. Wadliwej pary nie trzeba odsyłać. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  salutation: fromName("PAN", "Grzegorz"),
  claim: {
    expectation: "Wymiana",
    isFreeReturnAvailable: false,
    itemValue: 31900,
    itemSize: "44",
    daysFromDelivery: 0,
    returnReminderDay: "2026-12-22",
    returnRequest: {
      isRequired: false,
      method: "RETURN_NOT_REQUIRED",
      sentAt: at("2026-12-11T09:00"),
    },
    unfinished: {
      resolution: "EXCHANGE",
      partialAmount: null,
    },
  },
  row: { isUnmarked: true },
  view: {
    note: {
      text: "Wiadomość poszła, decyzja nie przeszła (błąd Allegro). Dokończyć.",
      by: YOU,
      at: at("2026-12-11T09:01"),
    },
  },
});
const r6 = claim({
  id: "r6",
  login: "ewa_t",
  topic: "Rozklejony nosek",
  reason: DEFECT,
  allegroStatus: "Uznana, zakończona",
  offer: highBoots,
  order: orders.ewaNovember,
  filedOn: "2026-11-14",
  dueOn: "2026-11-28",
  messages: [
    message("BUYER", "2026-11-14T17:30", "Nosek się rozkleił."),
    message(
      "US",
      "2026-11-15T10:12",
      "Dzień dobry, przepraszamy, uznajemy reklamację i zwracamy 359,00 zł. Butów nie trzeba odsyłać. Pozdrawiamy, Kama Obuwie",
    ),
  ],
  salutation: fromName("PANI", "Ewa"),
  claim: {
    isFreeReturnAvailable: false,
    itemValue: 35900,
    itemSize: "38",
    daysFromDelivery: 10,
    returnRequest: {
      isRequired: false,
      method: "RETURN_NOT_REQUIRED",
      sentAt: at("2026-11-15T10:12"),
    },
    decision: {
      status: "ACCEPTED",
      resolution: "REFUND",
      amount: 35900,
      decidedAt: at("2026-11-15T10:12"),
    },
    refund: { status: "DONE", amount: 35900, at: null },
  },
  row: { state: "CLOSED" },
  view: { canSend: false },
});
const r7 = claim({
  id: "r7",
  login: "kuba_w",
  topic: "Puszcza szew w cholewce",
  reason: DEFECT,
  offer: boots,
  order: orders.pawel,
  filedOn: "2026-12-11",
  dueOn: "2026-12-25",
  messages: [
    message(
      "BUYER",
      "2026-12-11T15:02",
      "W lewym bucie puszcza szew przy cholewce, po dwóch tygodniach. Proszę o naprawę.",
    ),
    message(
      "US",
      "2026-12-11T16:40",
      letter(
        "bardzo przepraszamy za wadę butów. Prosimy o odesłanie butów darmową przesyłką Allegro: etykietę wygeneruje Pan w szczegółach reklamacji w Allegro. Po otrzymaniu butów sprawdzimy szew i przekażemy decyzję.",
      ),
    ),
  ],
  salutation: fromName("PAN", "Paweł"),
  claim: {
    expectation: "Naprawa",
    itemValue: 31900,
    itemSize: "42",
    daysFromDelivery: 14,
    returnReminderDay: "2026-12-22",
    returnRequest: {
      isRequired: true,
      method: "RETURN_ALLEGRO_FREE_RETURN",
      sentAt: at("2026-12-11T16:40"),
    },
  },
  row: reminderOn("2026-12-23"),
  view: {
    note: {
      text: "Decyzja po otrzymaniu butów, termin 25.12.",
      by: ANNA,
      at: at("2026-12-11T16:40"),
    },
  },
});

// ---------- Proposals ----------

const limits = (company: "OK" | "LIMIT" = "OK"): AiLimits => ({
  user: "OK",
  company,
  remainingUsd: null,
  images: "OK",
  imagesRemainingUsd: null,
  resetsAt: {
    user: at("2026-12-15T00:00"),
    company: at("2027-01-01T00:00"),
  },
});

const emptyProposal = (
  subjectKey: string,
  state: AiProposalView["state"] = "NONE",
): AiProposalView => ({
  subjectKey,
  state,
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
});

const proposalOf = (
  subjectKey: string,
  outputs: { output: unknown; instruction?: string }[],
): AiProposalView => ({
  ...emptyProposal(subjectKey, "PROPOSAL"),
  versions: outputs.map(({ output, instruction }, index) => ({
    n: index + 1,
    output,
    imageUrl: null,
    instruction: instruction ?? null,
    by: instruction ? YOU : SYSTEM,
    createdAt: at(`2026-12-14T10:${15 + index}`),
  })),
  current: outputs.length,
});

type Reply = Extract<ReplyOutput["answer"], { kind: "REPLY" }>;
const reply = (
  text: string,
  note: string,
  variant: [templateId: string, variantId: string] | null = null,
  size: string | null = null,
): Reply => ({
  kind: "REPLY",
  templateId: variant?.[0] ?? null,
  variantId: variant?.[1] ?? null,
  size,
  text,
  note,
});

type Prepared = {
  proposal: AiProposalView;
  versions: ReplyVersionDetails[];
};

function prepared(
  view: ThreadView,
  details: (Omit<ReplyVersionDetails, "n"> & { instruction?: string })[],
): Prepared {
  return {
    proposal: proposalOf(
      view.replySubjectKey ?? "",
      details.map(({ output, instruction }) => ({
        output: { answer: output } satisfies ReplyOutput,
        instruction,
      })),
    ),
    versions: details.map(({ instruction: _, ...version }, index) => ({
      n: index + 1,
      ...version,
    })),
  };
}

const value = (
  field: CheckedValue["field"],
  text: string,
  source: string,
): CheckedValue => ({ field, value: text, source });

const SIZES = { id: "E", name: "Dostępność rozmiaru" };
const w1Details = (text: string): Omit<ReplyVersionDetails, "n"> => ({
  output: reply(text, "pytanie o rozmiar 38", ["E", "E1"], "38"),
  template: SIZES,
  variant: { id: "E1", name: "Rozmiar dostępny" },
  variantSource: "DATA",
  basis: "z danych: rozmiar 38 w tej ofercie, stan 2 szt.",
  variantOptions: [],
  values: [
    value("rozmiar", "38", "z wiadomości kupującej"),
    value("stan_rozmiaru", "dostępny", "oferta, rozmiar 38: 2 szt."),
  ],
});
const w1Text = letter(
  "dziękujemy za wiadomość. Rozmiar 38 tych sneakersów jest obecnie dostępny, więc może Pani złożyć kolejne zamówienie bezpośrednio w ofercie.\n\nJeśli woli Pani wymianę obecnej pary, prosimy o zwrot butów w rozmiarze 37 przez formularz zwrotu Allegro i zakup rozmiaru 38. Wpłatę za zwróconą parę oddamy zaraz po jej otrzymaniu.",
);
const w1Shorter = letter(
  "rozmiar 38 jest dostępny. Najszybciej będzie złożyć nowe zamówienie w tej samej ofercie, a parę w rozmiarze 37 odesłać przez formularz zwrotu Allegro. Pieniądze za nią zwrócimy od razu po otrzymaniu paczki.",
);

const withoutTemplate = (
  text: string,
  basis: string,
  values: CheckedValue[] = [],
): Omit<ReplyVersionDetails, "n"> => ({
  output: reply(text, basis),
  template: null,
  variant: null,
  variantSource: null,
  basis,
  variantOptions: [],
  values,
});

/** The ordinary reply in a claim: the decision has its own message in "Uznaj reklamację". */
const claimReply = (what: string, day: string, shortDay: string) =>
  withoutTemplate(
    letter(
      `dziękujemy za ${what}. Sprawdzamy reklamację, a decyzję przekażemy najpóźniej ${day}.`,
    ),
    `zwykła odpowiedź bez decyzji, z danych reklamacji: termin decyzji ${shortDay}`,
    [value("termin_decyzji", day, "reklamacja w Allegro: termin decyzji")],
  );

const QUESTIONS_NOTE =
  "brak danych o dostawie rozmiaru 41 w ofercie, zasadach i szablonach";
const w4Questions: Omit<ReplyVersionDetails, "n"> = {
  output: {
    kind: "QUESTIONS",
    questions: [
      {
        question: "Czy rozmiar 41 tych sneakersów będzie jeszcze dostępny?",
        example: "tak, zamówiony u producenta",
      },
      {
        question: "Jeśli tak, kiedy mniej więcej?",
        example: "około 20 grudnia",
      },
    ],
    note: QUESTIONS_NOTE,
  },
  template: null,
  variant: null,
  variantSource: null,
  basis: QUESTIONS_NOTE,
  variantOptions: [],
  values: [],
};

const replies = {
  w1: prepared(w1, [w1Details(w1Text)]),
  w2: prepared(w2, [
    {
      output: reply(
        letter(
          "dziękujemy za zainteresowanie. Rozmiar 44 tych trzewików jest obecnie niedostępny. Nie mamy jeszcze terminu kolejnej dostawy, więc nie możemy obiecać, że zdąży przed świętami.",
        ),
        "pytanie o rozmiar 44",
        ["E", "E2"],
        "44",
      ),
      template: SIZES,
      variant: { id: "E2", name: "Rozmiar niedostępny" },
      variantSource: "DATA",
      basis: "z danych: rozmiar 44 w tej ofercie, stan 0 szt.",
      variantOptions: [],
      values: [
        value("rozmiar", "44", "z wiadomości kupującego"),
        value("stan_rozmiaru", "niedostępny", "oferta, rozmiar 44: 0 szt."),
      ],
    },
  ]),
  w3: prepared(w3, [
    {
      output: reply(
        letter(
          "dziękujemy za wiadomość. Wymiany robimy przez zwrot i nowy zakup, ale rozmiar 30 tych kozaków jest teraz niedostępny.\n\nMoże Pan zwrócić buty przez formularz zwrotu Allegro w ciągu 30 dni od otrzymania. Wpłatę oddamy zaraz po otrzymaniu paczki.",
        ),
        "wymiana 31 na 30",
        ["F", "F2"],
        "30",
      ),
      template: { id: "F", name: "Wymiana na inny rozmiar" },
      variant: { id: "F2", name: "Rozmiar docelowy niedostępny" },
      variantSource: "DATA",
      basis: "z danych: rozmiar 30 w tej ofercie, stan 0 szt. Zasada „Wymiana”",
      variantOptions: [],
      values: [
        value("rozmiar_docelowy", "30", "z wiadomości"),
        value("stan_rozmiaru", "niedostępny", "oferta, rozmiar 30: 0 szt."),
      ],
    },
  ]),
  w4: prepared(w4, [w4Questions]),
  w5: prepared(w5, [
    withoutTemplate(
      letter("dziękujemy za informację i życzymy wygodnego noszenia!"),
      "wiadomość nie zawiera pytania. Można oznaczyć „Nie wymaga odpowiedzi”",
    ),
  ]),
  w6: prepared(w6, [
    withoutTemplate(
      letter(
        "oczywiście, wystawimy fakturę VAT na firmę. Prosimy o podanie w odpowiedzi nazwy firmy, adresu i numeru NIP. Fakturę wyślemy w tej rozmowie w ciągu 2 dni roboczych.",
      ),
      "bez szablonu, na podstawie zasady „Faktura”",
    ),
  ]),
  d1: prepared(d1, [
    {
      output: reply(
        letter(
          "przepraszamy za kłopot. Zwrot wpłaty w kwocie 189,99 zł wykonaliśmy 3 grudnia 2026 przez Allegro. Pieniądze wracają tą samą drogą, którą była opłacona transakcja, więc mogą być widoczne na koncie albo w Allegro Pay z opóźnieniem zależnym od banku.\n\nJeśli środków nadal nie ma, prosimy o informację, sprawdzimy to z Allegro.",
        ),
        "brak zwrotu po anulowaniu zamówienia",
        ["A", "A1"],
      ),
      template: { id: "A", name: "Brak zwrotu wpłaty" },
      variant: { id: "A1", name: "Zwrot był, informacja nie dotarła" },
      variantSource: "DATA",
      basis: "z danych: pełny zwrot 189,99 zł z 3 grudnia",
      variantOptions: [],
      values: [
        value(
          "kwota_zwrotu",
          "189,99 zł",
          "zwrot wpłaty w Allegro, całe zamówienie",
        ),
        value("data_zwrotu", "3 grudnia 2026", "ten sam zwrot"),
      ],
    },
  ]),
  d2: prepared(d2, [
    {
      output: {
        kind: "VARIANT_CHOICE",
        templateId: "B",
        note: "w zamówieniu jest zwrot 119,99 zł z 6 grudnia za rozmiar 26, ale kupująca prosi też o dosłanie",
      },
      template: { id: "B", name: "Brak części zamówienia" },
      variant: null,
      variantSource: null,
      basis:
        "w zamówieniu jest zwrot 119,99 zł z 6 grudnia za rozmiar 26, ale kupująca prosi też o dosłanie",
      variantOptions: [
        { id: "B1", name: "Rozmiar niedostępny, zwrot był" },
        { id: "B2", name: "Nasz błąd, zwrotu nie było" },
      ],
      values: [
        value(
          "kwota_zwrotu",
          "119,99 zł",
          "zwrot wpłaty w Allegro za rozmiar 26",
        ),
        value("data_zwrotu", "6 grudnia 2026", "ten sam zwrot"),
        value("rozmiar", "26", "pozycja anulowana, brak na stanie"),
      ],
    },
  ]),
  r1: prepared(r1, [
    claimReply("zgłoszenie i zdjęcia", "22 grudnia 2026", "22.12"),
  ]),
  r2: prepared(r2, [
    claimReply("zgłoszenie i zdjęcie zamka", "16 grudnia 2026", "16.12"),
  ]),
  r3: prepared(r3, [
    claimReply("zgłoszenie i zdjęcie", "28 grudnia 2026", "28.12"),
  ]),
} satisfies Record<string, Prepared>;

// ---------- The list ----------

const FRESH: SyncView = {
  lastSuccessAt: at("2026-12-14T10:15"),
  isStale: false,
};
const STALE: SyncView = {
  lastSuccessAt: at("2026-12-14T09:15"),
  isStale: true,
};

const all = [w1, w2, w3, w4, w5, w6, w7, w8, w9]
  .concat([d1, d2, d3, d4])
  .concat([r1, r2, r3, r4, r5, r6, r7]);

/** The order of the list: postponed threads at the bottom of "W toku". */
const ORDER: Record<ThreadTab, Record<ListFilter, ThreadView[]>> = {
  MESSAGES: {
    open: [w5, w3, w8, w4, w2, w1, w6, w9],
    closed: [w7],
    all: [w6, w1, w2, w4, w3, w5, w9, w7, w8],
  },
  DISPUTES: {
    open: [d2, d1, d3],
    closed: [d4],
    all: [d1, d2, d3, d4],
  },
  CLAIMS: {
    open: [r3, r5, r1, r4, r2, r7],
    closed: [r6],
    all: [r3, r7, r5, r1, r4, r2, r6],
  },
};
const CLAIMS_BY_DUE = [r2, r1, r5, r3, r4, r7];

const COUNTS: ThreadListView["counts"] = {
  MESSAGES: { count: 7, isUrgent: false },
  DISPUTES: { count: 3, isUrgent: false },
  CLAIMS: { count: 5, isUrgent: true },
};

// ---------- Scenes of the page ----------

/** What the page keeps to itself or gets from an action, for the states that do not come from the server. */
type SceneUi = {
  isLoading?: true;
  /** The answer of `sendMessageAction`, or its error. */
  sendResult?: SendMessageResult;
  sendError?: string;
  acceptResult?: AcceptClaimResult;
  /** "Poproś o zakończenie" was clicked: the text to start from. */
  endRequestText?: string;
  /** "Nie wymaga odpowiedzi" was just clicked: the confirmation has "Cofnij". */
  justMarkedNoReply?: true;
  showsWholeConversation?: true;
  /** "Przypomnij" is open with the calendar and this day. */
  reminderDay?: string;
  /** "Uznaj reklamację" is open. `choices` null: nothing is chosen yet. */
  claimDialog?: {
    withReturn: boolean;
    returnMethod: ClaimChoices["returnMethod"];
    choices: ClaimChoices | null;
    proposal: AiProposalView | null;
    labelName: string | null;
  };
};

export type PageScene = {
  tab: ThreadTab;
  filter: ListFilter;
  sort: ClaimSort;
  list: ThreadListView;
  thread: ThreadView | null;
  /** `initial` of `useAiProposal`. Null with `replySubjectKey: null`. */
  proposal: AiProposalView | null;
  limits: AiLimits;
  versions: ReplyVersionDetails[];
  ui: SceneUi;
};

type SceneOptions = {
  filter?: ListFilter;
  sort?: ClaimSort;
  list?: Partial<ThreadListView>;
  prepared?: Prepared;
  limits?: AiLimits;
  ui?: SceneUi;
};

function scene(view: ThreadView, options: SceneOptions = {}): PageScene {
  const { tab, id } = view.row;
  const { filter = "open", sort = "filed" } = options;
  const order = sort === "due" ? CLAIMS_BY_DUE : ORDER[tab][filter];
  const next = ORDER[tab].open.find(({ row }) => row.id !== id)?.row;
  const key = view.replySubjectKey;
  return {
    tab,
    filter,
    sort,
    list: {
      access: "OK",
      sync: FRESH,
      counts: COUNTS,
      rows: order.map(({ row }) => (row.id === id ? view.row : row)),
      selectedId: id,
      nextOpen: next
        ? { id: next.id, buyerLogin: next.buyerLogin, topic: next.topic }
        : null,
      ...options.list,
    },
    thread: view,
    proposal: options.prepared?.proposal ?? (key ? emptyProposal(key) : null),
    limits: options.limits ?? limits(),
    versions: options.prepared?.versions ?? [],
    ui: options.ui ?? {},
  };
}

const withRow = (view: ThreadView, row: Partial<ThreadRow>): ThreadView => ({
  ...view,
  row: { ...view.row, ...row },
});

/** The thread after our message: nothing to propose any more. */
function answered(
  view: ThreadView,
  text: string,
  change: Partial<ThreadView> = {},
  row: Partial<ThreadRow> = {},
  files: string[] = [],
  local = "2026-12-14T10:21",
): ThreadView {
  const sent = message("US", local, text, files);
  const before =
    view.conversation.status === "OK" ? view.conversation.messages : [];
  return {
    ...view,
    conversation: {
      status: "OK",
      messages: [...before, sent],
      lastMessageId: sent.id,
    },
    replySubjectKey: null,
    ...change,
    row: {
      ...view.row,
      lastMessageAt: sent.at,
      lastMessageFrom: "SELLER",
      proposal: null,
      firstReplyDueAt: null,
      isUnmarked: view.row.tab !== "MESSAGES",
      ...row,
    },
  };
}

const textOf = ({ versions }: Prepared): string => {
  const output = versions[0].output;
  return output.kind === "REPLY" ? output.text : "";
};

const inClaim = (
  view: ThreadView,
  claimChange: Partial<ClaimView>,
  rowChange: Partial<NonNullable<ThreadRow["claim"]>> = {},
): { claim: ClaimView | null; row: ThreadRow["claim"] } => ({
  claim: view.claim && { ...view.claim, ...claimChange },
  row: view.row.claim && { ...view.row.claim, ...rowChange },
});

const claimDialog = (
  view: ThreadView,
  choices: ClaimChoices,
  text: string,
  labelName: string | null = null,
): SceneUi => ({
  claimDialog: {
    withReturn: choices.returnMethod !== "RETURN_NOT_REQUIRED",
    returnMethod: choices.returnMethod,
    choices,
    proposal: proposalOf(
      claimSubjectKey({ source: "ISSUES", allegroId: view.row.id }, choices),
      [{ output: { text } }],
    ),
    labelName,
  },
});

const w1Sent = answered(w1, w1Text, {}, { state: "RESOLVED" });
const sentResult: SendMessageResult = {
  status: "SENT",
  sentAt: SENT_AT,
  warnings: [],
};
const newMessage = message(
  "BUYER",
  "2026-12-14T10:19",
  "a i jeszcze jedno, czy moge odeslac te 37 paczkomatem? bo mam blisko",
);

const r1Accepted = inClaim(
  r1,
  {
    returnRequest: {
      isRequired: false,
      method: "RETURN_NOT_REQUIRED",
      sentAt: SENT_AT,
    },
    decision: {
      status: "ACCEPTED",
      resolution: "REFUND",
      amount: 24999,
      decidedAt: SENT_AT,
    },
    refund: {
      status: "TO_DO",
      amount: 24999,
      href: refundForm(orders.natalia),
    },
  },
  { decision: "ACCEPTED", decidedAt: SENT_AT },
);
const r2ReturnText = letter(
  "przepraszamy za wadę butów. Prosimy o odesłanie butów z etykietą, którą dołączamy do tej wiadomości. Przesyłka jest na nasz koszt. Po otrzymaniu butów sprawdzimy je i przekażemy decyzję.",
);
const LABEL = "etykieta-zwrotna-dpd.pdf";
const r2Returning = inClaim(r2, {
  returnRequest: {
    isRequired: true,
    method: "RETURN_REQUIRED_SELLER_LABEL",
    sentAt: SENT_AT,
  },
});

/** In the order of the switcher of mockup D, whose name of the state is in the comment. */
export const pageScenes = {
  // "propozycja gotowa (E1: rozmiar dostępny; Pani z treści)"
  readyProposal: scene(w1, { prepared: replies.w1 }),
  // "ładowanie"
  loading: scene(w1, { ui: { isLoading: true } }),
  // "generowanie"
  generating: scene(
    withRow(w1, { proposal: { status: "GENERATING", hasTemplate: false } }),
    {
      prepared: {
        proposal: emptyProposal(w1.replySubjectKey ?? "", "GENERATING"),
        versions: [],
      },
    },
  ),
  // "pytania AI"
  questions: scene(w4, { prepared: replies.w4 }),
  // "pytania wypełnione → propozycja"
  questionsAnswered: scene(
    {
      ...withRow(w4, { proposal: READY_WITHOUT_TEMPLATE }),
      answers: [
        {
          question: "Czy rozmiar 41 tych sneakersów będzie jeszcze dostępny?",
          answer: "tak, zamówiony u producenta",
        },
        {
          question: "Jeśli tak, kiedy mniej więcej?",
          answer: "około 20 grudnia",
        },
      ],
    },
    {
      prepared: prepared(w4, [
        w4Questions,
        withoutTemplate(
          letter(
            "dziękujemy za cierpliwość. Rozmiar 41 tych sneakersów jest zamówiony u producenta i spodziewamy się go około 20 grudnia. Po dostawie pojawi się w ofercie.",
          ),
          "z odpowiedzi administratora",
        ),
      ]),
    },
  ),
  // "bez szablonu"
  withoutTemplate: scene(w6, { prepared: replies.w6 }),
  // "druga wersja po poprawce"
  secondVersion: scene(w1, {
    prepared: prepared(w1, [
      w1Details(w1Text),
      { ...w1Details(w1Shorter), instruction: "krócej" },
    ]),
  }),
  // "błąd AI"
  proposalError: scene(
    withRow(w2, { proposal: { status: "ERROR", hasTemplate: false } }),
    {
      prepared: {
        proposal: emptyProposal(w2.replySubjectKey ?? "", "ERROR"),
        versions: [],
      },
    },
  ),
  // "limit AI"
  proposalLimit: scene(
    withRow(w6, { proposal: { status: "LIMIT", hasTemplate: false } }),
    { limits: limits("LIMIT") },
  ),
  // "nic do zrobienia"
  nothingToDo: {
    ...scene(w1),
    list: {
      ...scene(w1).list,
      counts: { ...COUNTS, MESSAGES: { count: 0, isUrgent: false } },
      rows: [],
      selectedId: null,
      nextOpen: null,
    },
    thread: null,
    proposal: null,
  },
  // "wszystkie (90 dni)"
  allThreads: scene(w7, { filter: "all" }),
  // "ktoś inny w wątku"
  openedBySomeone: scene(w3, { prepared: replies.w3 }),
  // "nowa wiadomość w międzyczasie"
  newMessageMeanwhile: scene(w1, {
    prepared: replies.w1,
    ui: { sendResult: { status: "NEW_MESSAGE", messages: [newMessage] } },
  }),
  // "błąd wysyłki"
  sendError: scene(w1, {
    prepared: replies.w1,
    ui: {
      sendError: "Błąd podczas wysyłania wiadomości: brak odpowiedzi Allegro",
    },
  }),
  // "po wysłaniu"
  sent: scene(w1Sent, { ui: { sendResult: sentResult } }),
  // "nie wymaga odpowiedzi: cofnij"
  noReplyNeeded: scene(
    withRow(w5, { state: "NO_REPLY_NEEDED", proposal: null }),
    { ui: { justMarkedNoReply: true } },
  ),
  // "Allegro nie odpowiada"
  allegroUnavailable: scene(
    { ...w1, conversation: { status: "UNAVAILABLE" }, canSend: false },
    { prepared: replies.w1 },
  ),
  // "brak uprawnień Allegro"
  noScope: {
    ...scene(w1),
    list: {
      access: "NO_SCOPE",
      sync: STALE,
      counts: {
        MESSAGES: { count: 0, isUrgent: false },
        DISPUTES: { count: 0, isUrgent: false },
        CLAIMS: { count: 0, isUrgent: false },
      },
      rows: [],
      selectedId: null,
      nextOpen: null,
    },
    thread: null,
    proposal: null,
  },

  // "brak zwrotu: wariant z danych (A1)"
  variantFromData: scene(d1, { prepared: replies.d1 }),
  // "wybór wariantu przez człowieka (B)"
  variantChoice: scene(d2, { prepared: replies.d2 }),
  // "po wysłaniu: wybór Rozwiązane/Przypomnij"
  sentInDispute: scene(answered(d1, textOf(replies.d1)), {
    ui: { sendResult: sentResult },
  }),
  // "przypomnienie z notatką na dziś"
  reminderToday: scene(d3),
  // "starsza dyskusja z „Poproś o zakończenie”"
  endRequest: scene(d3, {
    ui: {
      showsWholeConversation: true,
      endRequestText: letter(
        "czy sprawa jest już wyjaśniona? Jeśli tak, prosimy o zakończenie dyskusji w Allegro.",
      ),
    },
  }),
  // "zakończona w Allegro"
  closedInAllegro: scene(d4, { filter: "all" }),

  // "lista (sortowanie i filtry)"
  claimsByDueDate: scene(r2, { sort: "due", prepared: replies.r2 }),
  // "termin za 2 dni"
  claimDueSoon: scene(r2, { prepared: replies.r2 }),
  // "wątek z wadą"
  claim: scene(r1, { prepared: replies.r1 }),
  // "okno uznania bez odesłania"
  acceptWithoutChoices: scene(r1, {
    prepared: replies.r1,
    ui: {
      claimDialog: {
        withReturn: false,
        returnMethod: "RETURN_NOT_REQUIRED",
        choices: null,
        proposal: null,
        labelName: null,
      },
    },
  }),
  // "okno z odesłaniem (darmowy zwrot dostępny)"
  acceptWithFreeReturn: scene(r1, {
    prepared: replies.r1,
    ui: claimDialog(
      r1,
      {
        resolution: "REFUND",
        partialAmount: null,
        returnMethod: "RETURN_ALLEGRO_FREE_RETURN",
        template: "C",
      },
      letter(
        "przepraszamy za wadę butów. Prosimy o odesłanie butów darmową przesyłką Allegro, etykietę można wygenerować w szczegółach reklamacji. Po otrzymaniu butów sprawdzimy je i przekażemy decyzję.",
      ),
    ),
  }),
  // "darmowy zwrot niedostępny"
  acceptFreeReturnUnavailable: scene(r2, {
    prepared: replies.r2,
    ui: {
      claimDialog: {
        withReturn: true,
        returnMethod: "RETURN_REQUIRED_SELLER_LABEL",
        choices: null,
        proposal: null,
        labelName: null,
      },
    },
  }),
  // "okno z odesłaniem (nasza etykieta)"
  acceptWithOurLabel: scene(r2, {
    prepared: replies.r2,
    ui: claimDialog(
      r2,
      {
        resolution: "REFUND",
        partialAmount: null,
        returnMethod: "RETURN_REQUIRED_SELLER_LABEL",
        template: "C",
      },
      r2ReturnText,
      LABEL,
    ),
  }),
  // "okno: jak zwrot w 30 dni"
  acceptLikeReturn: scene(r3, {
    prepared: replies.r3,
    ui: claimDialog(
      r3,
      {
        resolution: "REFUND",
        partialAmount: null,
        returnMethod: "RETURN_ALLEGRO_FREE_RETURN",
        template: "D",
      },
      letter(
        "przepraszamy za uszkodzenie. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni: w Allegro wygeneruje Pani darmową etykietę zwrotną. Po otrzymaniu butów zwrócimy całą kwotę 359,00 zł.",
      ),
    ),
  }),
  // "przypomnienie po terminie decyzji"
  reminderAfterDueDate: scene(r2, {
    prepared: replies.r2,
    ui: { reminderDay: "2026-12-18" },
  }),
  // "przypomnienie wypada dziś"
  returnRequestedTooLate: scene(
    answered(
      r2,
      r2ReturnText,
      {
        claim: r2Returning.claim,
        note: {
          text: "Decyzja po otrzymaniu butów, termin 16.12.",
          by: YOU,
          at: SENT_AT,
        },
      },
      { ...reminderOn(TODAY), isUnmarked: false },
      [LABEL],
    ),
    {
      ui: {
        acceptResult: {
          status: "RETURN_REQUESTED",
          sentAt: SENT_AT,
          reminderDay: TODAY,
          isTooLate: true,
          warnings: [],
        },
      },
    },
  ),
  // "po uznaniu: „Zwróć wpłatę”"
  accepted: scene(
    answered(
      r1,
      letter(
        "bardzo przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę 249,99 zł. Butów nie trzeba odsyłać.",
      ),
      { claim: r1Accepted.claim, allegroStatus: "Uznana" },
      { claim: r1Accepted.row },
    ),
    {
      ui: {
        acceptResult: {
          status: "ACCEPTED",
          sentAt: SENT_AT,
          refund: r1Accepted.claim?.refund ?? { status: "NOT_YET" },
          warnings: [],
        },
      },
    },
  ),
  // "zamówienie ma już zwrot (Sales Center)"
  refundInSalesCenter: scene(r4),
  // "częściowa porażka „Dokończ”"
  unfinished: scene(r5),
  // Not in the mockup: accepted in Sales Center, so the solution and the amount are unknown
  decidedInSalesCenter: scene({
    ...r4,
    claim: r4.claim && {
      ...r4.claim,
      returnRequest: { isRequired: false, method: null, sentAt: null },
      decision: {
        status: "ACCEPTED",
        resolution: null,
        amount: null,
        decidedAt: null,
      },
      refund: { status: "UNKNOWN", href: SALES_CENTER },
    },
    row: {
      ...r4.row,
      claim: r4.row.claim && { ...r4.row.claim, decidedAt: null },
    },
  }),
  // "rozwiązana bez decyzji z ostrzeżeniem": in D a reminder set after the due date
  urgentWithLaterReminder: scene(
    answered(
      r2,
      "Dzień dobry, sprawdzamy u producenta, czy zamek da się wymienić, i wrócimy z decyzją. Pozdrawiamy, Kama Obuwie",
      {
        note: {
          text: "Czekamy na producenta w sprawie zamka.",
          by: ANNA,
          at: at("2026-12-03T11:40"),
        },
      },
      {
        ...reminderOn("2026-12-18"),
        isPostponed: false,
        isUnmarked: false,
      },
      [],
      "2026-12-03T11:38",
    ),
  ),
  // "rozwiązane niedostępne bez decyzji"
  resolveUnavailable: scene(answered(r1, textOf(replies.r1)), {
    ui: { sendResult: sentResult },
  }),
} satisfies Record<string, PageScene>;

// ---------- The indicator ----------

const indicatorItem = (
  { row }: ThreadView,
  why: IndicatorItem["why"],
): IndicatorItem => ({
  threadId: row.id,
  tab: row.tab,
  topic: row.topic,
  buyerLogin: row.buyerLogin,
  why,
});
const waiting = (view: ThreadView) =>
  indicatorItem(view, { kind: "WAITING", since: view.row.lastMessageAt });
const firstReply = (view: ThreadView) =>
  indicatorItem(view, {
    kind: "FIRST_REPLY",
    dueAt: view.row.firstReplyDueAt ?? "",
  });

const urgentIndicator: IndicatorView = {
  total: 15,
  urgentClaims: 1,
  preview: [
    indicatorItem(r2, {
      kind: "CLAIM_DUE",
      dueAt: at(`2026-12-16${DUE_TIME}`),
      hasLaterReminder: false,
    }),
    firstReply(d2),
    firstReply(d1),
    waiting(r1),
    indicatorItem(r5, { kind: "UNFINISHED" }),
    waiting(w5),
  ],
  sync: FRESH,
};

export const indicatorScenes = {
  // "nic nie czeka"
  nothing: { total: 0, urgentClaims: 0, preview: [], sync: FRESH },
  // "kilka spraw"
  several: {
    ...urgentIndicator,
    urgentClaims: 0,
    preview: [
      firstReply(d2),
      firstReply(d1),
      waiting(r2),
      waiting(r1),
      indicatorItem(r5, { kind: "UNFINISHED" }),
      waiting(w5),
    ],
  },
  // "pilna reklamacja" and "rozwinięty podgląd"
  urgentClaim: urgentIndicator,
  // A due reminder, which the mockup shows only when older threads are gone.
  reminder: {
    ...urgentIndicator,
    total: 2,
    urgentClaims: 0,
    preview: [
      indicatorItem(d3, { kind: "REMINDER" }),
      indicatorItem(w8, { kind: "REMINDER" }),
    ],
  },
  // "brak aktualnych danych z Allegro"
  stale: { ...urgentIndicator, sync: STALE },
} satisfies Record<string, IndicatorView>;

// ---------- "Szablony odpowiedzi" ----------

type VariantSeed = [
  id: string,
  name: string,
  rule: VariantRule | null,
  text: string,
  statistics: [unchanged: number, edited: number, manual: number],
  claim?: ReplyVariantView["claim"],
];

const template = (
  id: string,
  name: string,
  tabs: ThreadTab[],
  description: string,
  changed: ReplyTemplateView["changed"],
  variants: VariantSeed[],
): ReplyTemplateView => ({
  id,
  name,
  tabs,
  description,
  changed,
  variants: variants.map(
    ([
      variantId,
      variantName,
      rule,
      text,
      [unchanged, edited, manual],
      claim = null,
    ]) => ({
      id: variantId,
      name: variantName,
      text: `Dzień dobry,\n\n${text}`,
      selection: rule ? "DATA" : "HUMAN",
      rule,
      claim,
      changed,
      statistics: {
        sent: unchanged + edited + manual,
        unchanged,
        edited,
        manual,
      },
    }),
  ),
});

const templates: ReplyTemplateView[] = [
  template(
    "A",
    "Brak zwrotu wpłaty",
    ["DISPUTES", "MESSAGES"],
    "Kupujący pisze, że nie dostał zwrotu pieniędzy po anulowaniu albo zwrocie.",
    { by: YOU, at: at("2026-12-10T14:00") },
    [
      [
        "A1",
        "Zwrot był, informacja nie dotarła",
        "FULL_REFUND",
        "przepraszamy za kłopot. Zwrot wpłaty w kwocie {kwota_zwrotu} wykonaliśmy {data_zwrotu} przez Allegro. …",
        [5, 1, 0],
      ],
      [
        "A2",
        "Zwrotu nie było",
        "NO_REFUND",
        "bardzo przepraszamy, zwrot rzeczywiście nie został wykonany. Zwrócimy {kwota_do_zwrotu} jeszcze dziś. …",
        [0, 1, 0],
      ],
      [
        "A3",
        "Zwrot częściowy, jednego rozmiaru zabrakło",
        "PARTIAL_REFUND",
        "rozmiaru {rozmiar} zabrakło w magazynie, dlatego za niego zwróciliśmy {kwota_zwrotu} {data_zwrotu}. Informację wysłaliśmy SMS-em, ale widocznie nie dotarła. …",
        [2, 1, 0],
      ],
    ],
  ),
  template(
    "B",
    "Brak części zamówienia",
    ["DISPUTES", "MESSAGES"],
    "W paczce brakuje jednej z zamówionych par.",
    { by: ANNA, at: at("2026-12-09T10:30") },
    [
      [
        "B1",
        "Rozmiar niedostępny, zwrot był",
        "CANCELLED_ITEM_REFUNDED",
        "przepraszamy za zamieszanie. Rozmiaru {rozmiar} zabrakło w magazynie, dlatego za niego zwróciliśmy {kwota_zwrotu} {data_zwrotu}. …",
        [3, 1, 0],
      ],
      [
        "B2",
        "Nasz błąd, zwrotu nie było",
        null,
        "bardzo przepraszamy, to nasza pomyłka przy pakowaniu. Wpłatę za brakujący rozmiar {rozmiar} zwrócimy dzisiaj. …",
        [0, 0, 1],
      ],
    ],
  ),
  template(
    "C",
    "Wada towaru: uznanie",
    ["CLAIMS"],
    "Reklamacja wady (rozklejenie, pęknięcie, zamek). Tekst składa się z rozwiązania i sposobu odesłania wybranych w oknie uznania.",
    { by: YOU, at: at("2026-12-10T14:20") },
    [
      [
        "C-zwrot-bez-odeslania",
        "Zwrot wpłaty, bez odsyłania",
        null,
        "bardzo przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę {kwota_zwrotu}. Butów nie trzeba odsyłać. …",
        [8, 1, 0],
        { resolution: "REFUND", stage: "NO_RETURN" },
      ],
      [
        "C-odeslanie",
        "Prośba o odesłanie, każde rozwiązanie",
        null,
        "przepraszamy za wadę butów. {sposob_odeslania} Po otrzymaniu butów sprawdzimy je i przekażemy decyzję.",
        [1, 1, 0],
        { resolution: null, stage: "RETURN_REQUEST" },
      ],
      [
        "C-wymiana",
        "Wymiana na nową parę",
        null,
        "przepraszamy za wadę. Wymienimy buty na nową parę w rozmiarze {rozmiar}. …",
        [1, 0, 0],
        { resolution: "EXCHANGE", stage: "NO_RETURN" },
      ],
      [
        "C-czesciowy",
        "Częściowy zwrot",
        null,
        "przepraszamy za drobną wadę. Proponujemy częściowy zwrot {kwota_czesciowa}, buty zostają u Państwa. …",
        [0, 1, 0],
        { resolution: "PARTIAL_REFUND", stage: "NO_RETURN" },
      ],
    ],
  ),
  template(
    "D",
    "Wada do 30 dni, buty nieużywane",
    ["CLAIMS"],
    "Wada zgłoszona do 30 dni od zakupu, buty bez śladów użytkowania: zwrot jak w ciągu 30 dni.",
    { by: YOU, at: at("2026-12-10T14:25") },
    [
      [
        "D1",
        "Odesłanie jak zwrot, potem zwrot wpłaty",
        null,
        "przepraszamy za uszkodzenie. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni. {sposob_odeslania} Po otrzymaniu butów zwrócimy {kwota_zwrotu}. …",
        [2, 0, 0],
        { resolution: "REFUND", stage: "RETURN_REQUEST" },
      ],
    ],
  ),
  template(
    "E",
    "Dostępność rozmiaru",
    ["MESSAGES"],
    "Pytanie, czy jest dany rozmiar w ofercie, której dotyczy wiadomość. Inny kolor albo model: bez szablonu.",
    { by: YOU, at: at("2026-12-08T09:00") },
    [
      [
        "E1",
        "Rozmiar dostępny",
        "SIZE_IN_STOCK",
        "dziękujemy za wiadomość. Rozmiar {rozmiar} jest obecnie dostępny. …",
        [18, 2, 0],
      ],
      [
        "E2",
        "Rozmiar niedostępny",
        "SIZE_OUT_OF_STOCK",
        "dziękujemy za zainteresowanie. Rozmiar {rozmiar} jest obecnie niedostępny. …",
        [7, 3, 1],
      ],
    ],
  ),
  template(
    "F",
    "Wymiana na inny rozmiar",
    ["MESSAGES", "DISPUTES"],
    "Kupujący chce wymienić buty na inny rozmiar. Odpowiedź według zasady „Wymiana”.",
    { by: ANNA, at: at("2026-12-09T10:40") },
    [
      [
        "F1",
        "Rozmiar docelowy dostępny",
        "TARGET_SIZE_IN_STOCK",
        "wymiany robimy przez zwrot i nowy zakup. Rozmiar {rozmiar_docelowy} jest dostępny. …",
        [3, 2, 0],
      ],
      [
        "F2",
        "Rozmiar docelowy niedostępny",
        "TARGET_SIZE_OUT_OF_STOCK",
        "wymiany robimy przez zwrot i nowy zakup, ale rozmiar {rozmiar_docelowy} jest teraz niedostępny. …",
        [1, 1, 0],
      ],
    ],
  ),
];

const changeE1 = (text: string): ReplyTemplateView[] => {
  const changed = { by: YOU, at: SENT_AT };
  return templates.map((entry) =>
    entry.id === "E"
      ? {
          ...entry,
          changed,
          variants: entry.variants.map((variant) =>
            variant.id === "E1"
              ? {
                  ...variant,
                  text,
                  changed,
                  statistics: { sent: 0, unchanged: 0, edited: 0, manual: 0 },
                }
              : variant,
          ),
        }
      : entry,
  );
};
const E1 = { templateId: "E", variantId: "E1" };
const E1_TEXT =
  "Dzień dobry,\n\ndziękujemy za wiadomość. Rozmiar {rozmiar} jest obecnie dostępny.";

export type TemplatesScene = {
  templates: ReplyTemplateView[];
  /** The open editor. `text`: what is typed in it. */
  editing: { templateId: string; variantId: string; text: string } | null;
  saved: { templateId: string; variantId: string } | null;
};

export const templatesScenes = {
  // "lista szablonów ze statystyką"
  list: { templates, editing: null, saved: null },
  // "edycja wariantu"
  editing: {
    templates,
    editing: { ...E1, text: `${E1_TEXT} …` },
    saved: null,
  },
  // "nieznane pole danych": the error is `variantTextProblem` of this text
  unknownField: {
    templates,
    editing: { ...E1, text: `${E1_TEXT} Kolejna dostawa: {dostepny_od}. …` },
    saved: null,
  },
  // "zmiana zapisana"
  saved: {
    templates: changeE1(
      `${E1_TEXT} Zamówienia opłacone do 13:00 wysyłamy tego samego dnia. …`,
    ),
    editing: null,
    saved: E1,
  },
} satisfies Record<string, TemplatesScene>;

/** Every thread of the mockup, e.g. to fill a test database. */
export const allThreadViews: ThreadView[] = all;
