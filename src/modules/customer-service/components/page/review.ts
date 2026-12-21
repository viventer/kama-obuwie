import { TEMPLATE_FIELDS } from "@/modules/customer-service/templateFields";
import type {
  CheckedValue,
  ReplyVersionDetails,
  Salutation,
  SalutationForm,
} from "@/modules/customer-service/types";

/** The form of address that a text uses, as the mockup finds it, or null when it uses none. */
export function formUsedIn(text: string): SalutationForm | null {
  if (/\bPani(ą|e)?\b/.test(text)) return "PANI";
  if (/\bPan(a|u|em)?\b/.test(text)) return "PAN";
  if (/\bPaństw(o|a|u|em)\b/.test(text)) return "PANSTWO";
  return null;
}

export const FORM_NAMES: Record<SalutationForm, string> = {
  PANI: "Pani",
  PAN: "Pan",
  PANSTWO: "Państwo",
};

/** How a row of "Do sprawdzenia" stands, from the text in the field. */
export type ReviewState =
  /** Before the choice of a variant: nothing is in the text yet. */
  | "AFTER_CHOICE"
  /** The value is in the text. */
  | "IN_TEXT"
  /** The proposal had it and it was removed: a warning, sending works. */
  | "MISSING"
  /** The value belongs to another variant. */
  | "NOT_USED";

export type ReviewValueRow = {
  field: CheckedValue["field"];
  name: string;
  value: string;
  source: string;
  state: ReviewState;
};

/**
 * `proposalText` is the text the field was filled from, `text` the one in it now. A value of the proposal that is missing
 * from `text` is only a warning (spec §7): the person may have written it differently on purpose.
 */
export function reviewValues(
  values: readonly CheckedValue[],
  proposalText: string | null,
  text: string,
  isChoice: boolean,
): ReviewValueRow[] {
  return values.map(({ field, value, source }) => {
    const wasInProposal = isChoice || (proposalText ?? "").includes(value);
    const state: ReviewState = isChoice
      ? "AFTER_CHOICE"
      : !wasInProposal
        ? "NOT_USED"
        : text.includes(value)
          ? "IN_TEXT"
          : "MISSING";
    return { field, name: TEMPLATE_FIELDS[field], value, source, state };
  });
}

export type SalutationRow = {
  form: SalutationForm;
  /** The form that the text uses, null: none. */
  used: SalutationForm | null;
  /** "Sprawdź", "inna niż Pani", "forma domyślna", "nie użyto". */
  state: "NOT_USED" | "OTHER" | "CHECK" | "DEFAULT";
  explanation: string;
};

/** Cases 1 and 2 of the rule (from the text, from the name) always come with a warning (K7). */
export function reviewSalutation(
  salutation: Salutation,
  text: string,
): SalutationRow {
  const used = formUsedIn(text);
  const state: SalutationRow["state"] =
    used === null
      ? "NOT_USED"
      : used !== salutation.form
        ? "OTHER"
        : salutation.source === "DEFAULT"
          ? "DEFAULT"
          : "CHECK";
  const explanation =
    used === null
      ? `Gdyby tekst się zwracał: ${FORM_NAMES[salutation.form]} (${salutation.explanation})`
      : salutation.source === "DEFAULT"
        ? salutation.explanation
        : `${salutation.explanation}. Pisać może ktoś inny niż właściciel konta.`;
  return { form: salutation.form, used, state, explanation };
}

/** The details that go with the version that is shown, or null before they come with the next render of the page. */
export const detailsOf = (
  versions: readonly ReplyVersionDetails[],
  n: number | undefined,
): ReplyVersionDetails | null =>
  versions.find((version) => version.n === n) ?? null;
