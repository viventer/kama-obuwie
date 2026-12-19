"use server";

import { refresh } from "next/cache";
import { createAction } from "@/server/action";
import {
  AcceptClaimSchema,
  AnswerQuestionsSchema,
  ChooseVariantSchema,
  FinishClaimSchema,
  ReadAttachmentSchema,
  RequestClaimMessageSchema,
  RequestReplySchema,
  ResolveThreadSchema,
  SaveNoteSchema,
  SaveVariantSchema,
  SendMessageSchema,
  SetReminderSchema,
  ThreadInputSchema,
} from "./schemas";
import { readAttachment } from "./server/queries";
import {
  acceptClaim,
  answerQuestions,
  chooseVariant,
  finishClaim,
  markNoReplyNeeded,
  markThreadOpened,
  requestClaimMessage,
  requestReply,
  resolveThread,
  saveNote,
  saveVariant,
  sendMessage,
  setReminder,
  undoNoReplyNeeded,
} from "./server/service";

// ---------- To the buyer, only after a click ----------

/** Files go as `File`. Also "Wyślij prośbę o zakończenie" (`kind: "END_REQUEST"`). */
export const sendMessageAction = createAction(
  "customerService.sendMessage",
  SendMessageSchema,
  async (actor, input) => {
    const result = await sendMessage(actor, input);
    refresh();
    return result;
  },
);

export const acceptClaimAction = createAction(
  "customerService.acceptClaim",
  AcceptClaimSchema,
  async (actor, input) => {
    const result = await acceptClaim(actor, input);
    refresh();
    return result;
  },
);

/** "Dokończ" */
export const finishClaimAction = createAction(
  "customerService.finishClaim",
  FinishClaimSchema,
  async (actor, input) => {
    const result = await finishClaim(actor, input);
    refresh();
    return result;
  },
);

// ---------- Our state ----------

export const resolveThreadAction = createAction(
  "customerService.resolve",
  ResolveThreadSchema,
  async (actor, input) => {
    await resolveThread(actor, input);
    refresh();
  },
);

export const markNoReplyNeededAction = createAction(
  "customerService.noReplyNeeded",
  ThreadInputSchema,
  async (actor, { threadId }) => {
    await markNoReplyNeeded(actor, threadId);
    refresh();
  },
);

/** "Cofnij" */
export const undoNoReplyNeededAction = createAction(
  "customerService.undoNoReplyNeeded",
  ThreadInputSchema,
  async (actor, { threadId }) => {
    await undoNoReplyNeeded(actor, threadId);
    refresh();
  },
);

export const setReminderAction = createAction(
  "customerService.setReminder",
  SetReminderSchema,
  async (actor, input) => {
    await setReminder(actor, input);
    refresh();
  },
);

export const saveNoteAction = createAction(
  "customerService.saveNote",
  SaveNoteSchema,
  async (actor, input) => {
    await saveNote(actor, input);
    refresh();
  },
);

/** "Anna ma otwarty ten wątek": when a thread is opened and every minute after that. Does not refresh the page. */
export const markThreadOpenedAction = createAction(
  "customerService.threadOpened",
  ThreadInputSchema,
  (actor, { threadId }) => markThreadOpened(actor, threadId),
);

/** A photo or a PDF of the conversation. The address of Allegro needs our token, so the browser cannot open it. */
export const readAttachmentAction = createAction(
  "customerService.readAttachment",
  ReadAttachmentSchema,
  readAttachment,
);

// ---------- Proposals. `useAiProposal` follows the generation, so nothing is refreshed here ----------

export const requestReplyAction = createAction(
  "customerService.requestReply",
  RequestReplySchema,
  (actor, { threadId, ...generation }) =>
    requestReply(actor, threadId, generation),
);

export const chooseVariantAction = createAction(
  "customerService.chooseVariant",
  ChooseVariantSchema,
  (actor, { threadId, variantId }) => chooseVariant(actor, threadId, variantId),
);

export const answerQuestionsAction = createAction(
  "customerService.answerQuestions",
  AnswerQuestionsSchema,
  (actor, { threadId, answers }) => answerQuestions(actor, threadId, answers),
);

export const requestClaimMessageAction = createAction(
  "customerService.requestClaimMessage",
  RequestClaimMessageSchema,
  (actor, { threadId, choices, ...generation }) =>
    requestClaimMessage(actor, threadId, choices, generation),
);

// ---------- "Szablony odpowiedzi" ----------

export const saveVariantAction = createAction(
  "customerService.saveVariant",
  SaveVariantSchema,
  async (actor, input) => {
    await saveVariant(actor, input);
    refresh();
  },
);
