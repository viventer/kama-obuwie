import "server-only";

import { requestProposal } from "@/server/ai/service";
import type { AiVersionView, RequestProposalResult } from "@/server/ai/types";
import { type Actor, authorize } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import { claimSubjectKey, replySubjectKey } from "../proposalKeys";
import {
  type ClaimChoices,
  CUSTOMER_THREADS_COLLECTION,
  type CustomerThread,
  CustomerThreadSchema,
  type Generation,
  type ReplyOutput,
  ReplyOutputSchema,
  type ReplyTemplateWithId,
  type ThreadAnswer,
} from "../schemas";
import { claimTask } from "../tasks/claim";
import { replyTask } from "../tasks/reply";
import type { TemplateField } from "../templateFields";
import type { CheckedValue, ReplyVersionDetails } from "../types";
import {
  readPageContext,
  readThreadContext,
  type ThreadContext,
} from "./context";
import {
  formatDay,
  type ReplyData,
  replyDataOf,
  variantFields,
} from "./reply-fields";
import { claimInputOf, replyInputOf } from "./reply-input";
import { readTemplates } from "./templates";
import { readThread } from "./threads";
import { planOf, type RuleVariant, type TemplatePlan } from "./variant-rules";

type ThreadProposal = NonNullable<CustomerThread["proposal"]>;

const threadRef = (threadId: string) =>
  adminDB.collection(CUSTOMER_THREADS_COLLECTION).doc(threadId);

const stamp = () => new Date().toISOString();

/** Saves `proposal` of the thread. The text of a proposal never goes here (K21). */
const saveProposal = (threadId: string, proposal: ThreadProposal) =>
  threadRef(threadId).update({ proposal, updatedAt: stamp() });

/** Replaces GENERATING with LIMIT or ERROR, unless the thread has another key or another state by now. */
async function endGenerating(
  threadId: string,
  subjectKey: string,
  status: "LIMIT" | "ERROR",
): Promise<void> {
  const reference = threadRef(threadId);
  await adminDB.runTransaction(async (transaction) => {
    const parsed = CustomerThreadSchema.shape.proposal.safeParse(
      (await transaction.get(reference)).data()?.proposal,
    );
    const proposal = parsed.success ? parsed.data : null;
    if (
      !proposal ||
      proposal.subjectKey !== subjectKey ||
      proposal.status !== "GENERATING"
    )
      return;
    const now = stamp();
    transaction.update(reference, {
      proposal: { ...proposal, status, since: now },
      updatedAt: now,
    });
  });
}

const actorIdOf = (actor: Actor): string =>
  actor.kind === "user" ? actor.userId : "system";

type Chosen = { templateId: string; variantId: string };

/** The choice of a variant that a person made for this message of the buyer, kept by `chooseVariant`. */
function chosenIn(proposal: ThreadProposal | null): Chosen | null {
  return proposal?.variantSource === "HUMAN" &&
    proposal.templateId &&
    proposal.variantId
    ? { templateId: proposal.templateId, variantId: proposal.variantId }
    : null;
}

/**
 * The conversation of the thread, read from Allegro now, when the buyer is the one who has the last word. AppError EXTERNAL
 * when it cannot be read, CONFLICT when somebody has answered since the list was read.
 */
async function conversationOf(actor: Actor, threadId: string) {
  const context = await readThreadContext(actor, threadId);
  const { messages } = context;
  if (!messages)
    throw new AppError(
      "EXTERNAL",
      "Nie udało się pobrać rozmowy z Allegro. Spróbuj ponownie.",
    );
  const last = messages.findLast(({ from }) => from !== "ALLEGRO");
  if (last?.from !== "BUYER")
    throw new AppError(
      "CONFLICT",
      "Na tę wiadomość już odpowiedziano. Odśwież stronę.",
    );
  return { context, messages };
}

/**
 * Asks AI for a reply to the last message of the buyer: builds the input from the data of the thread, saves GENERATING
 * with `replySubjectKey` in `proposal` of the thread and only then calls `requestProposal` of F0. The order matters:
 * `applyReplyResult` looks for the thread by this key, and a quick result would find nothing. Afterwards LIMIT, or ERROR
 * when the call failed, replaces GENERATING, unless the key has changed. A chosen variant and the answers of the
 * administrator stay in the input, also in corrections (K6).
 */
async function startReply(
  actor: Actor,
  threadId: string,
  generation: Generation,
  choice: Chosen | null = null,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const thread = await readThread(threadId);
  if (thread.lastMessageFrom !== "BUYER")
    throw new AppError(
      "CONFLICT",
      "Na tę wiadomość już odpowiedziano. Odśwież stronę.",
    );
  const { context, messages } = await conversationOf(actor, threadId);
  const subjectKey = replySubjectKey(thread, thread.lastMessageId);
  const same =
    thread.proposal?.subjectKey === subjectKey ? thread.proposal : null;
  const chosen = choice ?? chosenIn(same);
  const answers =
    thread.answers?.forMessageId === thread.lastMessageId
      ? thread.answers.items
      : [];

  const input = replyInputOf({
    tab: thread.tab,
    topic: thread.reason,
    messages,
    buyerFirstName: context.buyerFirstName,
    data: replyDataOf(context),
    templates: await readTemplates(thread.tab),
    chosen,
    answers,
    currentText: generation.currentText,
  });

  await saveProposal(threadId, {
    subjectKey,
    forMessageId: thread.lastMessageId,
    status: "GENERATING",
    since: stamp(),
    templateId: input.chosen?.templateId ?? same?.templateId ?? null,
    variantId: input.chosen?.variantId ?? same?.variantId ?? null,
    variantSource: input.chosen ? "HUMAN" : (same?.variantSource ?? null),
  });
  try {
    const result = await requestProposal(
      actor,
      replyTask,
      subjectKey,
      input,
      generation.fix,
    );
    if (result.status === "LIMIT")
      await endGenerating(threadId, subjectKey, "LIMIT");
    return result;
  } catch (error) {
    await endGenerating(threadId, subjectKey, "ERROR");
    throw error;
  }
}

/**
 * Asks AI for a reply to the last message of the buyer. Called by the sync (as "System", with the empty generation) and by
 * the page. AppError CONFLICT when `lastMessageFrom` is not BUYER, EXTERNAL when the conversation cannot be read.
 */
export async function requestReply(
  actor: Actor,
  threadId: string,
  generation: Generation,
): Promise<RequestProposalResult> {
  return startReply(actor, threadId, generation);
}

/** Saves the choice (`variantSource: "HUMAN"`) and asks for the text of this variant. Only an offered variant (K20). */
export async function chooseVariant(
  actor: Actor,
  threadId: string,
  variantId: string,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const thread = await readThread(threadId);
  const { proposal } = thread;
  if (
    thread.lastMessageFrom !== "BUYER" ||
    proposal?.status !== "VARIANT_CHOICE" ||
    proposal.templateId === null ||
    proposal.subjectKey !== replySubjectKey(thread, thread.lastMessageId)
  )
    throw new AppError(
      "CONFLICT",
      "Nie ma teraz wyboru wariantu. Odśwież stronę.",
    );
  const { templateId } = proposal;
  const context = await readThreadContext(actor, threadId);
  const template = (await readTemplates(thread.tab)).find(
    ({ id }) => id === templateId,
  );
  if (!template)
    throw new AppError("NOT_FOUND", "Nie znaleziono szablonu. Odśwież stronę.");
  const plan = planOf(template, replyDataOf(context));
  if (
    plan.kind !== "CHOICE" ||
    !plan.options.some(({ id }) => id === variantId)
  )
    throw new AppError("INVALID", "Tego wariantu nie można teraz wybrać.");
  return startReply(
    actor,
    threadId,
    { currentText: null },
    { templateId, variantId },
  );
}

/** Saves the answers in the thread and asks for the text. */
export async function answerQuestions(
  actor: Actor,
  threadId: string,
  answers: ThreadAnswer[],
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const thread = await readThread(threadId);
  if (thread.lastMessageFrom !== "BUYER")
    throw new AppError(
      "CONFLICT",
      "Na tę wiadomość już odpowiedziano. Odśwież stronę.",
    );
  await threadRef(threadId).update({
    answers: {
      forMessageId: thread.lastMessageId,
      items: answers,
      by: actorIdOf(actor),
      at: stamp(),
    },
    updatedAt: stamp(),
  });
  return startReply(actor, threadId, { currentText: null });
}

/** The message in "Uznaj reklamację", under `claimSubjectKey`. Does not change `proposal` of the thread. */
export async function requestClaimMessage(
  actor: Actor,
  threadId: string,
  choices: ClaimChoices,
  generation: Generation,
): Promise<RequestProposalResult> {
  authorize(actor, "panel.access");
  const thread = await readThread(threadId);
  if (thread.tab !== "CLAIMS")
    throw new AppError("INVALID", "To nie jest reklamacja.");
  const context = await readThreadContext(actor, threadId);
  if (!context.messages || !context.claim)
    throw new AppError(
      "EXTERNAL",
      "Nie udało się pobrać reklamacji z Allegro. Spróbuj ponownie.",
    );
  const template = (await readTemplates("CLAIMS")).find(
    ({ id }) => id === choices.template,
  );
  if (!template)
    throw new AppError(
      "NOT_FOUND",
      `Nie ma szablonu ${choices.template}. Dodaj go w „Szablonach odpowiedzi”.`,
    );

  const input = claimInputOf({
    topic: thread.reason,
    messages: context.messages,
    buyerFirstName: context.buyerFirstName,
    data: replyDataOf(context, choices),
    template,
    choices,
    currentText: generation.currentText,
  });
  if (!input)
    throw new AppError(
      "NOT_FOUND",
      `Szablon ${template.id} nie ma wariantu dla tych wyborów.`,
    );
  // A value that data cannot give would only come back as an error that was paid for.
  const { missing } = variantFields(
    input.variant,
    input.data,
    input.data.claim?.itemSize ?? null,
  );
  if (missing.length)
    throw new AppError(
      "INVALID",
      `Nie da się ustalić wartości: ${missing.map((field) => `{${field}}`).join(", ")}. Sprawdź reklamację w Allegro.`,
    );
  return requestProposal(
    actor,
    claimTask,
    claimSubjectKey(thread, choices),
    input,
    generation.fix,
  );
}

// ---------- What the page shows around a version ----------

const SOURCES: Record<
  TemplateField,
  (variant: RuleVariant, data: ReplyData, size: string | null) => string
> = {
  rozmiar: (variant, data) =>
    variant.rule === "PARTIAL_REFUND" ||
    variant.rule === "CANCELLED_ITEM_REFUNDED"
      ? "rozmiar ze zwrotu wpłaty w Allegro"
      : data.claim
        ? "rozmiar reklamowanej pary"
        : "z wiadomości kupującego",
  rozmiar_docelowy: () => "z wiadomości kupującego",
  stan_rozmiaru: (_variant, data, size) => {
    const stock = data.sizes.find((entry) => entry.size === size)?.stock;
    return `oferta, rozmiar ${size}: ${stock} szt.`;
  },
  dlugosc_wkladki: () => "tabela rozmiarów oferty",
  model: () => "nazwa oferty",
  kwota_zwrotu: (_variant, data) =>
    data.claim ? "wartość reklamowanych par" : "zwrot wpłaty w Allegro",
  data_zwrotu: () => "ten sam zwrot",
  kwota_do_zwrotu: (_variant, _data, size) =>
    size
      ? `cena pozycji w zamówieniu, rozmiar ${size}`
      : "wartość zamówienia bez dotychczasowych zwrotów",
  kwota_czesciowa: () => "wybrana w oknie uznania",
  numer_przesylki: () => "przesyłka w zamówieniu",
  sposob_odeslania: () => "wybrany w oknie uznania",
  termin_decyzji: () => "reklamacja w Allegro: termin decyzji",
};

const shortDay = (day: string) => formatDay(day).replace(/\s\d{4}$/, "");

/** "z danych: pełny zwrot 189,99 zł z 3 grudnia": why the data chose the variant, in words. */
function dataBasis(
  variant: RuleVariant,
  data: ReplyData,
  size: string | null,
  values: Partial<Record<TemplateField, string>>,
): string {
  const refund = [
    values.kwota_zwrotu,
    data.refunds?.[0] ? `z ${shortDay(data.refunds[0].day)}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const stock = data.sizes.find((entry) => entry.size === size)?.stock;
  switch (variant.rule) {
    case "FULL_REFUND":
      return `z danych: pełny zwrot ${refund}`;
    case "NO_REFUND":
      return "z danych: brak zwrotu w Allegro dla tego zamówienia";
    case "PARTIAL_REFUND":
      return `z danych: zwrot części zamówienia ${refund}, rozmiar ${values.rozmiar}`;
    case "CANCELLED_ITEM_REFUNDED":
      return `z danych: zwrot ${refund} za rozmiar ${values.rozmiar}`;
    case "SIZE_IN_STOCK":
    case "SIZE_OUT_OF_STOCK":
      return `z danych: rozmiar ${size} w tej ofercie, stan ${stock} szt.`;
    case "TARGET_SIZE_IN_STOCK":
    case "TARGET_SIZE_OUT_OF_STOCK":
      return `z danych: rozmiar docelowy ${size} w tej ofercie, stan ${stock} szt.`;
    case null:
      return "";
  }
}

function checkedValues(
  variant: RuleVariant | null,
  text: string,
  data: ReplyData,
  size: string | null,
): { values: CheckedValue[]; found: Partial<Record<TemplateField, string>> } {
  if (variant) {
    const { values } = variantFields(variant, data, size);
    return {
      found: values,
      values: Object.entries(values).map(([field, value]) => ({
        field: field as TemplateField,
        value,
        source: SOURCES[field as TemplateField](variant, data, size),
      })),
    };
  }
  // No template: show the facts that the text quotes.
  const quoted = variantFields(
    {
      rule: null,
      text: "{termin_decyzji} {numer_przesylki} {kwota_zwrotu} {data_zwrotu}",
    },
    data,
    null,
  ).values;
  const values = Object.entries(quoted)
    .filter(([, value]) => value && text.includes(value))
    .map(([field, value]) => ({
      field: field as TemplateField,
      value,
      source: SOURCES[field as TemplateField](
        { id: "", name: "", text: "", selection: "HUMAN", rule: null },
        data,
        size,
      ),
    }));
  return { values, found: quoted };
}

function detailsOf(
  n: number,
  answer: ReplyOutput["answer"],
  templates: ReplyTemplateWithId[],
  data: ReplyData,
): ReplyVersionDetails {
  const base = {
    n,
    output: answer,
    template: null,
    variant: null,
    variantSource: null,
    basis: answer.note,
    variantOptions: [],
    values: [],
  } satisfies ReplyVersionDetails;
  if (answer.kind === "QUESTIONS") return base;

  const template = templates.find(({ id }) => id === answer.templateId);
  if (answer.kind === "VARIANT_CHOICE") {
    const plan = template && planOf(template, data);
    return {
      ...base,
      template: template ? { id: template.id, name: template.name } : null,
      variantOptions:
        plan?.kind === "CHOICE"
          ? plan.options
          : (template?.variants.map(({ id, name }) => ({ id, name })) ?? []),
    };
  }

  const variant = template?.variants.find(({ id }) => id === answer.variantId);
  const { values, found } = checkedValues(
    variant ?? null,
    answer.text,
    data,
    answer.size,
  );
  if (!template || !variant) return { ...base, template: null, values };
  const plan: TemplatePlan = planOf(template, data);
  const fromData = plan.kind !== "CHOICE" && variant.selection === "DATA";
  return {
    ...base,
    template: { id: template.id, name: template.name },
    variant: { id: variant.id, name: variant.name },
    variantSource: fromData ? "DATA" : "HUMAN",
    basis: fromData
      ? dataBasis(variant, data, answer.size, found) || answer.note
      : answer.note,
    values,
  };
}

/**
 * What the page shows around the versions of a reply. `versions` come from `getProposals`. A version whose output does not
 * fit `ReplyOutputSchema` (an older task) is left out. The values are read now with `readPageContext`, not when it was
 * written; when Allegro does not answer, every version still comes back, with `values: []`.
 */
export async function getReplyVersions(
  actor: Actor,
  threadId: string,
  versions: Pick<AiVersionView, "n" | "output">[],
): Promise<ReplyVersionDetails[]> {
  authorize(actor, "panel.access");
  // Rendered with the thread: one reading of Allegro for both.
  const context: ThreadContext = await readPageContext(threadId);
  const [templates, data] = [
    await readTemplates(context.thread.tab),
    replyDataOf(context),
  ];
  return versions.flatMap(({ n, output }) => {
    const parsed = ReplyOutputSchema.safeParse(output);
    return parsed.success
      ? [detailsOf(n, parsed.data.answer, templates, data)]
      : [];
  });
}
