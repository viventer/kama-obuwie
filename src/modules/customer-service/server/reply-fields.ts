import { formatZloty } from "@/lib/money";
import type { ReturnMethod, VariantRule } from "../schemas";
import type { TemplateField } from "../templateFields";
import type { ThreadContext } from "./context";
import { RETURN_SENTENCES } from "./reply-texts";

/**
 * What code knows about a thread when it fills in the fields of a template: plain data, because it waits in Redis as a part
 * of the input of the task and `check` computes the same values again from it. Amounts are in grosze, days `YYYY-MM-DD`.
 */
export type ReplyData = {
  /** The name of the offer. */
  model: string | null;
  sizes: { size: string; stock: number; insoleCm: number | null }[];
  /** Of one piece. */
  items: { size: string | null; price: number }[];
  total: number | null;
  /** Null: Allegro did not answer, so it is unknown and not "brak zwrotów". */
  refunds: { amount: number; day: string; sizes: string[] }[] | null;
  refundState: "NONE" | "PARTIAL" | "FULL" | null;
  trackingNumber: string | null;
  /** Claims: the facts of the claim and what was chosen in "Uznaj reklamację". */
  claim: ClaimData | null;
};

export type ClaimData = {
  decisionDay: string | null;
  /** The value of the claimed pieces: the amount of a full refund. */
  itemValue: number | null;
  itemSize: string | null;
  partialAmount: number | null;
  returnMethod: ReturnMethod | null;
};

const warsawDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Warsaw",
});

/** `YYYY-MM-DD` in Polish time. */
export const dayOf = (iso: string): string => warsawDay.format(new Date(iso));

export function replyDataOf(
  { offer, order, claim }: Pick<ThreadContext, "offer" | "order" | "claim">,
  chosen: Pick<ClaimData, "partialAmount" | "returnMethod"> = {
    partialAmount: null,
    returnMethod: null,
  },
): ReplyData {
  return {
    model: offer?.name ?? null,
    sizes: (offer?.sizes ?? []).map(({ size, stock, insoleCm }) => ({
      size,
      stock,
      insoleCm,
    })),
    items: (order?.items ?? []).map(({ size, price }) => ({ size, price })),
    total: order?.total ?? null,
    refunds: order?.refunds
      ? order.refunds.map(({ amount, day, sizes }) => ({ amount, day, sizes }))
      : null,
    refundState: order?.refundState ?? null,
    trackingNumber: order?.shipment?.number ?? null,
    claim: claim
      ? {
          decisionDay: claim.decisionDueAt ? dayOf(claim.decisionDueAt) : null,
          itemValue: claim.itemValue,
          itemSize: claim.itemSize,
          ...chosen,
        }
      : null,
  };
}

// ---------- Formats ----------

/** "189,99 zł". */
export const formatAmount = (grosze: number): string =>
  formatZloty(grosze / 100);

const dayFormat = new Intl.DateTimeFormat("pl-PL", {
  timeZone: "UTC",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "3 grudnia 2026", of `YYYY-MM-DD`. */
export const formatDay = (day: string): string =>
  dayFormat.format(new Date(`${day}T12:00:00Z`));

// ---------- Fields ----------

export const fieldsOf = (text: string): TemplateField[] =>
  [
    ...new Set([...text.matchAll(/\{([a-z_]+)\}/g)].map(([, field]) => field)),
  ] as TemplateField[];

const sum = (numbers: number[]): number =>
  numbers.reduce((total, value) => total + value, 0);

/** The refunds are of a size: the refund rules use it, and the text speaks of the refunded size. */
const isRefundOfSize = (rule: VariantRule | null): boolean =>
  rule === "PARTIAL_REFUND" || rule === "CANCELLED_ITEM_REFUNDED";

/** The one size that the refunds cover. Null: none or several, so the text cannot name it. */
function refundedSize(data: ReplyData): string | null {
  const sizes = new Set(data.refunds?.flatMap(({ sizes }) => sizes) ?? []);
  return sizes.size === 1 ? ([...sizes][0] ?? null) : null;
}

/** The refunds a text speaks of: those of the refunded size, or all. Null when they cannot be named. */
function refundsOf(data: ReplyData, rule: VariantRule | null) {
  if (!data.refunds || data.refunds.length === 0) return null;
  if (!isRefundOfSize(rule)) return data.refunds;
  const size = refundedSize(data);
  if (size === null) return null;
  return data.refunds.filter(({ sizes }) => sizes.includes(size));
}

export type FieldValues = {
  /** Every field of the text that is known now. */
  values: Partial<Record<TemplateField, string>>;
  /** Waits for the size from the message. */
  pending: TemplateField[];
  /** Data do not say it, whatever the size. */
  missing: TemplateField[];
};

/**
 * The values of the fields that the text uses (spec §7). `size` is the one read from the message, null before it is read:
 * the fields that need it are `pending`. In a claim the size of the claimed pair is known, so nothing waits. A field that
 * data cannot give is `missing`, never guessed.
 */
export function variantFields(
  variant: { text: string; rule: VariantRule | null },
  data: ReplyData,
  size: string | null,
): FieldValues {
  const used = fieldsOf(variant.text);
  const values: FieldValues["values"] = {};
  const pending: TemplateField[] = [];
  const missing: TemplateField[] = [];
  const refundBased = isRefundOfSize(variant.rule);
  const knownSize = data.claim ? data.claim.itemSize : size;
  const waitsForSize = !data.claim && size === null;
  const sizeInText = used.some(
    (field) => field === "rozmiar" || field === "rozmiar_docelowy",
  );
  const stockOf = (wanted: string | null) =>
    data.sizes.find(({ size: known }) => known === wanted);

  for (const field of used) {
    const set = (value: string | null | undefined) => {
      if (value === null || value === undefined) missing.push(field);
      else values[field] = value;
    };
    const needsSize = () => {
      if (!waitsForSize) return false;
      pending.push(field);
      return true;
    };

    switch (field) {
      case "rozmiar":
      case "rozmiar_docelowy":
        if (refundBased && field === "rozmiar") set(refundedSize(data));
        else if (!needsSize()) set(knownSize);
        break;
      case "stan_rozmiaru": {
        if (needsSize()) break;
        const entry = stockOf(knownSize);
        set(entry && (entry.stock > 0 ? "dostępny" : "niedostępny"));
        break;
      }
      case "dlugosc_wkladki": {
        if (needsSize()) break;
        const insole = stockOf(knownSize)?.insoleCm;
        set(
          insole === null || insole === undefined
            ? null
            : `${String(insole).replace(".", ",")} cm`,
        );
        break;
      }
      case "model":
        set(data.model);
        break;
      case "kwota_zwrotu": {
        if (data.claim) {
          set(
            data.claim.itemValue === null
              ? null
              : formatAmount(data.claim.itemValue),
          );
          break;
        }
        const refunds = refundsOf(data, variant.rule);
        set(refunds && formatAmount(sum(refunds.map(({ amount }) => amount))));
        break;
      }
      case "data_zwrotu": {
        const days = new Set(
          refundsOf(data, variant.rule)?.map(({ day }) => day),
        );
        set(days.size === 1 ? formatDay([...days][0] ?? "") : null);
        break;
      }
      case "kwota_do_zwrotu": {
        // A text about one missing size speaks of the price of that pair; otherwise of what is left of the order.
        if (sizeInText && !refundBased && !data.claim) {
          if (needsSize()) break;
          const item = data.items.find(({ size: known }) => known === size);
          set(item && formatAmount(item.price));
          break;
        }
        const left =
          data.total === null || data.refunds === null
            ? null
            : data.total - sum(data.refunds.map(({ amount }) => amount));
        set(left !== null && left > 0 ? formatAmount(left) : null);
        break;
      }
      case "kwota_czesciowa":
        set(
          data.claim?.partialAmount === null ||
            data.claim?.partialAmount === undefined
            ? null
            : formatAmount(data.claim.partialAmount),
        );
        break;
      case "numer_przesylki":
        set(data.trackingNumber);
        break;
      case "sposob_odeslania": {
        const method = data.claim?.returnMethod ?? null;
        set(
          method === null || method === "RETURN_NOT_REQUIRED"
            ? null
            : RETURN_SENTENCES[method],
        );
        break;
      }
      case "termin_decyzji":
        set(data.claim?.decisionDay ? formatDay(data.claim.decisionDay) : null);
        break;
    }
  }
  return { values, pending, missing };
}

/** The text with the known values put in. A field that is not known stays as `{field}`. */
export const fillFields = (
  text: string,
  values: FieldValues["values"],
): string =>
  text.replace(/\{([a-z_]+)\}/g, (whole, field: string) =>
    Object.hasOwn(values, field)
      ? (values[field as TemplateField] ?? whole)
      : whole,
  );
