import type {
  ClaimStage,
  ReplyTemplateWithId,
  ThreadAnswer,
  ThreadTab,
} from "../schemas";
import { type ClaimChoices, claimStageOf } from "../schemas";
import type { SalutationForm, ThreadMessage } from "../types";
import {
  formatAmount,
  formatDay,
  type ReplyData,
  variantFields,
} from "./reply-fields";
import { salutationOf } from "./salutation";
import {
  claimVariant,
  planOf,
  type RuleVariant,
  type TemplatePlan,
} from "./variant-rules";

/**
 * The input of `F10.reply` and `F10.claim`, built on the server (never in the browser). It waits in Redis as JSON for at
 * most 10 minutes, so it holds only plain data. The conversation is in it, nowhere else is it kept (K21).
 */

/** The last messages that the model reads, and the longest one. */
export const CONVERSATION_MESSAGES = 20;
const MESSAGE_LENGTH = 2000;

export type InputMessage = {
  from: ThreadMessage["from"];
  at: string;
  text: string;
};

export type ReplyInputTemplate = {
  id: string;
  name: string;
  description: string;
  plan: TemplatePlan;
};

export type ReplyInput = {
  tab: ThreadTab;
  /** The subject or the reason of the thread: the buyer may have written it. */
  topic: string | null;
  address: SalutationForm;
  conversation: InputMessage[];
  /** The texts of every buyer's message of the conversation: `check` looks for the size here. */
  buyerTexts: string[];
  data: ReplyData;
  templates: ReplyInputTemplate[];
  /** The person's choice of a variant (K20): only that template is in `templates`, as FIXED. */
  chosen: { templateId: string; variantId: string } | null;
  answers: ThreadAnswer[];
  /** The text in the field of the answer, when a correction starts from it. */
  currentText: string | null;
};

export type ClaimInput = {
  address: SalutationForm;
  topic: string | null;
  conversation: InputMessage[];
  /** Only the claim, the offer and what was chosen. A request to send the shoes back (C) has no amounts in it. */
  data: ReplyData;
  stage: ClaimStage;
  template: { id: string; name: string };
  variant: RuleVariant;
  currentText: string | null;
};

export const conversationOf = (messages: ThreadMessage[]): InputMessage[] =>
  messages.slice(-CONVERSATION_MESSAGES).map(({ from, at, text }) => ({
    from,
    at,
    text: text.slice(0, MESSAGE_LENGTH),
  }));

const buyerTextsOf = (messages: ThreadMessage[]): string[] =>
  messages.filter(({ from }) => from === "BUYER").map(({ text }) => text);

/** The templates of replies: those that belong to the window "Uznaj reklamację" (C and D) have their own task. */
const isClaimTemplate = ({ variants }: ReplyTemplateWithId): boolean =>
  variants.some(({ claim }) => claim !== null);

const toRuleVariant = ({
  id,
  name,
  text,
  selection,
  rule,
}: RuleVariant): RuleVariant => ({ id, name, text, selection, rule });

export function replyInputOf(args: {
  tab: ThreadTab;
  topic: string | null;
  messages: ThreadMessage[];
  buyerFirstName: string | null;
  data: ReplyData;
  templates: ReplyTemplateWithId[];
  chosen: { templateId: string; variantId: string } | null;
  answers: ThreadAnswer[];
  currentText: string | null;
}): ReplyInput {
  const { data, messages } = args;
  const candidates = args.templates.filter(
    (template) => !isClaimTemplate(template),
  );
  const chosenTemplate = args.chosen
    ? candidates.find(({ id }) => id === args.chosen?.templateId)
    : undefined;
  const chosenVariant = chosenTemplate?.variants.find(
    ({ id }) => id === args.chosen?.variantId,
  );
  const chosen =
    args.chosen && chosenTemplate && chosenVariant ? args.chosen : null;

  const templates: ReplyInputTemplate[] =
    chosen && chosenTemplate && chosenVariant
      ? [
          {
            id: chosenTemplate.id,
            name: chosenTemplate.name,
            description: chosenTemplate.description,
            plan: {
              kind: "FIXED",
              source: "HUMAN",
              variant: toRuleVariant(chosenVariant),
            },
          },
        ]
      : candidates.map((template) => ({
          id: template.id,
          name: template.name,
          description: template.description,
          plan: planOf(template, data),
        }));

  return {
    tab: args.tab,
    topic: args.topic,
    address: salutationOf(buyerTextsOf(messages), args.buyerFirstName).form,
    conversation: conversationOf(messages),
    buyerTexts: buyerTextsOf(messages),
    data,
    templates,
    chosen,
    answers: args.answers,
    currentText: args.currentText,
  };
}

/**
 * The input of the message of a claim. A request to send the shoes back (template C, stage RETURN_REQUEST) promises only a
 * decision after the inspection (owner, 2026-12-19): the model gets neither the solution nor an amount, so the variant is
 * the same for every solution and its data have none. Template D keeps its amount.
 */
export function claimInputOf(args: {
  topic: string | null;
  messages: ThreadMessage[];
  buyerFirstName: string | null;
  data: ReplyData;
  template: ReplyTemplateWithId;
  choices: ClaimChoices;
  currentText: string | null;
}): ClaimInput | null {
  const variant = claimVariant(args.template, args.choices);
  if (!variant) return null;
  const stage = claimStageOf(args.choices);
  const hidesAmounts = args.template.id === "C" && stage === "RETURN_REQUEST";
  const claim = args.data.claim;
  return {
    address: salutationOf(buyerTextsOf(args.messages), args.buyerFirstName)
      .form,
    topic: args.topic,
    conversation: conversationOf(args.messages),
    data: {
      model: args.data.model,
      sizes: [],
      items: [],
      total: null,
      refunds: null,
      refundState: null,
      trackingNumber: null,
      claim: claim && {
        ...claim,
        itemValue: hidesAmounts ? null : claim.itemValue,
        partialAmount: hidesAmounts ? null : claim.partialAmount,
      },
    },
    stage,
    template: { id: args.template.id, name: args.template.name },
    variant: toRuleVariant(variant),
    currentText: args.currentText,
  };
}

/**
 * What the model may quote besides the values of the variant: the facts of the order, the offer and the claim as lines of
 * text. `check` reads the amounts and dates of these lines as the only ones allowed in a text (K5).
 */
export function factsOf(data: ReplyData): string[] {
  const facts: string[] = [];
  if (data.model) facts.push(`Oferta: ${data.model}`);
  if (data.total !== null)
    facts.push(`Wartość zamówienia: ${formatAmount(data.total)}`);
  for (const { size, price } of data.items)
    facts.push(
      `Pozycja zamówienia: ${size ? `rozmiar ${size}, ` : ""}${formatAmount(price)} za parę`,
    );
  if (data.refundState === null && !data.claim)
    facts.push("Zwroty wpłat: nie wiadomo");
  else if (data.refundState === "NONE")
    facts.push("Zwroty wpłat: brak zwrotów w Allegro dla tego zamówienia");
  for (const { amount, day, sizes } of data.refunds ?? [])
    facts.push(
      `Zwrot wpłaty: ${formatAmount(amount)}, ${formatDay(day)}${sizes.length ? `, rozmiar ${sizes.join(", ")}` : ""}`,
    );
  if (data.trackingNumber)
    facts.push(`Numer przesyłki: ${data.trackingNumber}`);
  for (const { size, stock, insoleCm } of data.sizes)
    facts.push(
      `Rozmiar ${size} w ofercie: ${stock > 0 ? "dostępny" : "niedostępny"}${insoleCm === null ? "" : `, wkładka ${String(insoleCm).replace(".", ",")} cm`}`,
    );
  if (data.claim?.decisionDay)
    facts.push(
      `Termin decyzji w reklamacji: ${formatDay(data.claim.decisionDay)}`,
    );
  if (data.claim?.itemSize)
    facts.push(`Rozmiar reklamowanej pary: ${data.claim.itemSize}`);
  if (data.claim?.itemValue != null)
    facts.push(
      `Wartość reklamowanych par: ${formatAmount(data.claim.itemValue)}`,
    );
  if (data.claim?.partialAmount != null)
    facts.push(
      `Kwota częściowego zwrotu: ${formatAmount(data.claim.partialAmount)}`,
    );
  return facts;
}

/** The values of a variant for each size of the offer that has a different value, for the prompt. */
export function sizeTable(variant: RuleVariant, data: ReplyData): string[] {
  const lines: string[] = [];
  for (const { size } of data.sizes) {
    const { values } = variantFields(variant, data, size);
    const parts = Object.entries(values)
      .filter(([field]) =>
        ["stan_rozmiaru", "dlugosc_wkladki", "kwota_do_zwrotu"].includes(field),
      )
      .map(([field, value]) => `{${field}} = ${value}`);
    if (parts.length) lines.push(`Rozmiar ${size}: ${parts.join("; ")}`);
  }
  return lines;
}
