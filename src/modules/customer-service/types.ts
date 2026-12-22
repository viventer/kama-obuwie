/**
 * What the page, the settings and the indicator show. Types only: the panel imports this file with `import type`.
 * Times are ISO strings, days are `YYYY-MM-DD` in Polish time, amounts are in grosze. A text said to be "ready" is Polish
 * and shown as it is; everything else the page words itself, with the texts of mockup D.
 */
import type {
  ClaimResolution,
  CustomerThread,
  ReplyOutput,
  ReplyVariant,
  ReturnMethod,
  ThreadProposalStatus,
  ThreadState,
  ThreadTab,
  VariantRule,
  VariantSource,
} from "./schemas";
import type { TemplateField } from "./templateFields";

/** Who did something. `name` is ready: "Ty" for the person who looks. */
export type Person = { id: string; name: string };

export type ThreadNote = { text: string; by: Person; at: string };

// ---------- The list ----------

/** What only a claim has. */
export type ClaimRow = {
  filedAt: string;
  /** Null when Allegro gave none. */
  decisionDueAt: string | null;
  decision: "NONE" | "ACCEPTED" | "REJECTED";
  /** When we sent it. Null: unknown, e.g. it was made in Sales Center. The page then shows "Uznana" without a day. */
  decidedAt: string | null;
  /** No decision and the due date in 3 days or less: red, counted also with a later reminder (K13). */
  isUrgent: boolean;
  /** "Uznanie niedokończone": the first of two calls got through. */
  isUnfinished: boolean;
};

export type ThreadRow = {
  /** The id in the address and in every action. */
  id: string;
  tab: ThreadTab;
  /** DISPUTES with ISSUES is "Starsza dyskusja", with MESSAGING "Problem z zakupem". */
  source: CustomerThread["source"];
  buyerLogin: string;
  /** Ready: the subject of the message or the name of the reason. */
  topic: string;
  /** The first 8 characters of the Allegro order, as the mockup shows it. */
  orderNumber: string | null;
  /** The whole name of the offer; the list shortens it. Null when we do not have the offer. */
  offerName: string | null;
  /** The last message of the buyer or ours, as in `CustomerThread`. */
  lastMessageAt: string;
  lastMessageFrom: CustomerThread["lastMessageFrom"];
  state: ThreadState;
  reminder: {
    day: string;
    /** Today or earlier: the thread is back in the queue. */
    isDue: boolean;
  } | null;
  /** Reminder on a later day and not urgent: at the bottom of "W toku", grey, not counted. */
  isPostponed: boolean;
  /** A discussion or a claim we have answered and nobody marked: "Bez oznaczenia". */
  isUnmarked: boolean;
  /** A discussion while `hasOurReply` is false: 24 hours of working days. */
  firstReplyDueAt: string | null;
  /** The badge. Null when `lastMessageFrom` is not BUYER or nothing is prepared. */
  proposal: {
    status: ThreadProposalStatus;
    /** Only READY: "Propozycja" or "Propozycja bez szablonu". */
    hasTemplate: boolean;
  } | null;
  /** The first name of someone else who has the thread open. */
  openedBy: string | null;
  claim: ClaimRow | null;
};

export type TabCount = {
  count: number;
  /** There is an urgent claim in the tab. */
  isUrgent: boolean;
};

/** When Allegro was last read. */
export type SyncView = {
  lastSuccessAt: string | null;
  /** The last success in working hours was over 45 minutes ago: "Brak aktualnych danych z Allegro". */
  isStale: boolean;
};

/** Everything of the page but the open thread. */
export type ThreadListView = {
  /** NO_SCOPE: "Połączenie z Allegro nie obejmuje wiadomości. Połącz konto ponownie." The list is then empty. */
  access: "OK" | "NO_SCOPE";
  sync: SyncView;
  counts: Record<ThreadTab, TabCount>;
  /** In the order of the list, after the filter, the search and the sorting. */
  rows: ThreadRow[];
  /** The open thread: the one of the address, also when the filter hides it, or the first row. */
  selectedId: string | null;
  /** The next thread of "W toku" in this tab, for "Następna" after sending. Null: it was the last one. */
  nextOpen: { id: string; buyerLogin: string; topic: string } | null;
};

// ---------- The open thread ----------

export type ThreadAttachment = {
  /** For `readAttachmentAction`. Null: the file cannot be read (checked by Allegro now, unsafe or older than 6 months). */
  id: string | null;
  name: string;
  kind: "IMAGE" | "PDF" | "OTHER";
};

export type ThreadMessage = {
  id: string;
  /** ALLEGRO: an adviser, a bot or a system entry. */
  from: "BUYER" | "US" | "ALLEGRO";
  at: string;
  text: string;
  attachments: ThreadAttachment[];
};

export type Conversation =
  | {
      status: "OK";
      /** Oldest first, at least one. */
      messages: ThreadMessage[];
      /** The newest one, also of Allegro. Goes back with every sending. */
      lastMessageId: string;
    }
  /** "Nie udało się pobrać rozmowy z Allegro." Nothing can be sent, the list and the data still work. */
  | { status: "UNAVAILABLE" };

export type OfferContext = {
  /** For `allegro.pl/oferta/{id}`. */
  allegroId: string;
  name: string;
  imageUrl: string | null;
  price: number | null;
  brand: string | null;
  producerCode: string | null;
  sku: string | null;
  /** Ascending. `insoleCm` only when the sizing table has it. */
  sizes: { size: string; stock: number; insoleCm: number | null }[];
};

export type AllegroRefund = {
  amount: number;
  /** The day it was made. */
  day: string;
  /** The sizes it covers, from its line items. Empty: only the delivery, or items without a size. */
  sizes: string[];
  /** Ready, e.g. "całe zamówienie" or "rozmiar 26 (brak na stanie)". */
  scope: string;
};

export type OrderContext = {
  /** Our document id. */
  id: string;
  number: string;
  orderedAt: string;
  /** What the buyer paid, with the delivery. */
  total: number;
  isSmart: boolean;
  items: {
    name: string;
    size: string | null;
    quantity: number;
    /** Of one piece. */
    price: number;
    /** Ready, e.g. "wysłane" or "anulowane, brak na stanie". */
    status: string;
  }[];
  shipment: {
    carrier: string;
    number: string;
    /** Ready, e.g. "doręczona". */
    status: string;
    at: string | null;
    /** Only what the carrier reported. Null: not delivered or unknown, never guessed. "Jak zwrot w 30 dni" counts from it. */
    deliveredAt: string | null;
  } | null;
  /** `GET /payments/refunds`. Null: Allegro did not answer, so it is unknown and not "brak zwrotów". */
  refunds: AllegroRefund[] | null;
  /** NONE: no refund, FULL: they reach `total`, PARTIAL: anything between. Null exactly when `refunds` is null. */
  refundState: "NONE" | "PARTIAL" | "FULL" | null;
};

/** "Zwrot wpłaty" in a claim. The money goes out only after the refund form is confirmed. */
export type ClaimRefund =
  /** No decision yet, or an exchange. */
  | { status: "NOT_YET" | "NOT_NEEDED" }
  /** "Zwróć wpłatę {amount}". `href` is the existing refund form; it does not take the amount yet (tech-notes.md). */
  | { status: "TO_DO"; amount: number; href: string }
  /** `at` null: unknown. */
  | { status: "DONE"; amount: number; at: string | null }
  /** The order already has a refund: "Zwrot w Sales Center". */
  | {
      status: "IN_SALES_CENTER";
      amount: number;
      href: string;
    }
  /**
   * Cash on delivery: the money goes back by a bank transfer outside Allegro, which the panel does not know about. Text
   * only, no button.
   */
  | { status: "BY_TRANSFER"; amount: number }
  /** Accepted outside the panel, so nobody knows the solution or the amount. `href` leads to Sales Center. */
  | { status: "UNKNOWN"; href: string };

/** The claim of the open thread: the bar Odesłanie → Decyzja → Zwrot wpłaty and "Uznaj reklamację". */
export type ClaimView = {
  filedAt: string;
  decisionDueAt: string | null;
  /** Ready: "Zwrot pieniędzy", "Naprawa"… Null when Allegro gave none. */
  expectation: string | null;
  /** Ready: "Rękojmia (niezgodność z umową)". */
  basis: string | null;
  isFreeReturnAvailable: boolean;
  /** What we asked for. `method` null: Allegro knows that we have decided, but not how (e.g. in Sales Center). */
  returnRequest: {
    isRequired: boolean;
    method: ReturnMethod | null;
    sentAt: string | null;
  } | null;
  decision: {
    status: "ACCEPTED" | "REJECTED";
    /** Null: unknown, it was made in Sales Center. */
    resolution: ClaimResolution | null;
    amount: number | null;
    decidedAt: string | null;
  } | null;
  /**
   * "Dokończ": the message got through (`returnRequest.sentAt`) and the decision did not. What was chosen then is sent.
   */
  unfinished: {
    resolution: ClaimResolution;
    partialAmount: number | null;
  } | null;
  /**
   * The value of the claimed pieces (`offer.quantity` of the claim, not of the whole order): the amount of a full refund
   * and the most of a partial one (K12). Null when the number of pieces or the price is unknown.
   */
  itemValue: number | null;
  /** For the text of an exchange. */
  itemSize: string | null;
  /** 2 working days before the due date, today at the earliest. Null without a due date. */
  returnReminderDay: string | null;
  /** The reminder would be today: the shoes may not arrive in time. */
  isReturnTooLate: boolean;
  /** Days from the delivery to the filing. "Jak zwrot w 30 dni" shows up from 0 to 30. Null: not delivered or unknown. */
  daysFromDelivery: number | null;
  refund: ClaimRefund;
};

export type ThreadView = {
  row: ThreadRow;
  /** Ready: the reason, e.g. "Wada wykryta podczas użytkowania". */
  reason: string | null;
  /** Ready: "Otwarty", "Zgłoszona"… */
  allegroStatus: string;
  note: ThreadNote | null;
  conversation: Conversation;
  offer: OfferContext | null;
  order: OrderContext | null;
  /** Null in other tabs, and when Allegro did not answer. */
  claim: ClaimView | null;
  /** The key of the proposal for the last message of the buyer. Null: `lastMessageFrom` is not BUYER. */
  replySubjectKey: string | null;
  /** The answers already given to the questions of AI, for "Zmień odpowiedzi". */
  answers: { question: string; answer: string }[] | null;
  /** "Zwracanie się", from code and never from the model. */
  salutation: Salutation;
  /** "Poproś o zakończenie". */
  canRequestEnd: boolean;
  /** False: closed in Allegro, or the state takes no messages. */
  canSend: boolean;
};

// ---------- "Do sprawdzenia" ----------

export type SalutationForm = "PANI" | "PAN" | "PANSTWO";

export type Salutation = {
  form: SalutationForm;
  /** TEXT: how the buyer writes. ORDER_NAME: the first name in the order. Both always come with a warning (K7). */
  source: "TEXT" | "ORDER_NAME" | "DEFAULT";
  /** Ready, e.g. `z treści: „kupilam”` or "z imienia w zamówieniu: Paweł (właściciel konta)". */
  explanation: string;
};

/** One value that code put in the text, or could have. The page itself checks whether the text holds `value`. */
export type CheckedValue = {
  field: TemplateField;
  /** As in the text: "189,99 zł", "3 grudnia 2026", "dostępny". */
  value: string;
  /** Ready, e.g. "zwrot wpłaty w Allegro, całe zamówienie". */
  source: string;
};

/** What the page shows around one version of a reply, besides its text. */
export type ReplyVersionDetails = {
  n: number;
  output: ReplyOutput["answer"];
  template: { id: string; name: string } | null;
  /** Only with a text. Null: "Bez szablonu". */
  variant: { id: string; name: string } | null;
  variantSource: VariantSource | null;
  /** Ready: "z danych: rozmiar 38 w tej ofercie, stan 2 szt.". Without a data rule the `note` of the output. */
  basis: string;
  /** Only VARIANT_CHOICE: the names. No text exists before a choice (K20). */
  variantOptions: { id: string; name: string }[];
  values: CheckedValue[];
};

// ---------- Results of actions ----------

/** An expected refusal, also "Allegro nie odpowiedziało", is the error of the action: the text and the files stay. */
export type SendMessageResult =
  | { status: "SENT"; sentAt: string; warnings: string[] }
  /** Nothing was sent: "Od otwarcia wątku pojawiła się nowa wiadomość". The new ones, oldest first. */
  | { status: "NEW_MESSAGE"; messages: ThreadMessage[] }
  | UnknownOutcome;

/**
 * Allegro did not say whether it took the message or the decision, and reading it back did not tell either. Nothing may
 * be offered a second time: the person checks at `checkHref` (Sales Center) first (spec §10).
 */
export type UnknownOutcome = { status: "UNKNOWN_OUTCOME"; checkHref: string };

export type AcceptClaimResult =
  /** The decision is made. `refund` says whether "Zwróć wpłatę" follows. */
  | {
      status: "ACCEPTED";
      sentAt: string;
      refund: ClaimRefund;
      warnings: string[];
    }
  /** Only the request for a return. `isTooLate`: the reminder is today. */
  | {
      status: "RETURN_REQUESTED";
      sentAt: string;
      reminderDay: string;
      isTooLate: boolean;
      warnings: string[];
    }
  /** The message got through and the decision did not. */
  | { status: "UNFINISHED"; reason: string }
  | { status: "NEW_MESSAGE"; messages: ThreadMessage[] }
  | UnknownOutcome;

export type AttachmentFile = {
  name: string;
  mimeType: string;
  content: Uint8Array<ArrayBuffer>;
};

// ---------- The indicator ----------

export type IndicatorItem = {
  threadId: string;
  tab: ThreadTab;
  topic: string;
  buyerLogin: string;
  /** Why it waits, in this order. */
  why:
    | { kind: "CLAIM_DUE"; dueAt: string; hasLaterReminder: boolean }
    | { kind: "UNFINISHED" }
    | { kind: "FIRST_REPLY"; dueAt: string }
    | { kind: "REMINDER" }
    | { kind: "WAITING"; since: string };
};

/** Redis `customerService:summary`. Written after every sync and every change of a state. */
export type CustomerServiceSummary = {
  total: number;
  urgentClaims: number;
  tabs: Record<ThreadTab, TabCount>;
  /** At most 6, in the order of spec §3.2. */
  preview: IndicatorItem[];
  updatedAt: string;
};

export type IndicatorView = Omit<
  CustomerServiceSummary,
  "tabs" | "updatedAt"
> & {
  sync: SyncView;
};

// ---------- Settings ----------

/** Messages sent since the last change of the variant. `sent` is the sum of the other three. */
export type VariantStatistics = {
  sent: number;
  unchanged: number;
  edited: number;
  /** "Od nowa": the proposal was there and the administrator wrote their own text. */
  manual: number;
};

export type ReplyVariantView = {
  id: string;
  name: string;
  text: string;
  selection: VariantSource;
  /** Null: the editor has only "Wybiera człowiek". The name is in `VARIANT_RULES`. */
  rule: VariantRule | null;
  /** Templates C and D: which choices of "Uznaj reklamację" the variant serves. */
  claim: ReplyVariant["claim"];
  changed: { by: Person; at: string };
  statistics: VariantStatistics;
};

export type ReplyTemplateView = {
  id: string;
  name: string;
  tabs: ThreadTab[];
  description: string;
  changed: { by: Person; at: string };
  variants: ReplyVariantView[];
};
