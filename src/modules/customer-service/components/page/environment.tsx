"use client";

import { createContext, type ReactNode, useContext, useMemo } from "react";
import {
  type AiProposalControls,
  type UseAiProposalOptions,
  useAiProposal,
} from "@/modules/ai/hooks/useAiProposal";
import {
  acceptClaimAction,
  answerQuestionsAction,
  chooseVariantAction,
  finishClaimAction,
  markNoReplyNeededAction,
  markThreadOpenedAction,
  readAttachmentAction,
  requestClaimMessageAction,
  requestReplyAction,
  resolveThreadAction,
  sendMessageAction,
  setReminderAction,
  undoNoReplyNeededAction,
} from "@/modules/customer-service/actions";
import type { ThreadTab } from "@/modules/customer-service/schemas";
import { PAGE_PATH, pageHref } from "./href";

/** The actions of the page: the real ones, or in the preview of the states stand-ins that change nothing. */
export type PageActions = {
  sendMessage: typeof sendMessageAction;
  acceptClaim: typeof acceptClaimAction;
  finishClaim: typeof finishClaimAction;
  resolveThread: typeof resolveThreadAction;
  markNoReplyNeeded: typeof markNoReplyNeededAction;
  undoNoReplyNeeded: typeof undoNoReplyNeededAction;
  setReminder: typeof setReminderAction;
  markThreadOpened: typeof markThreadOpenedAction;
  readAttachment: typeof readAttachmentAction;
  requestReply: typeof requestReplyAction;
  chooseVariant: typeof chooseVariantAction;
  answerQuestions: typeof answerQuestionsAction;
  requestClaimMessage: typeof requestClaimMessageAction;
};

export type PageEnvironment = {
  actions: PageActions;
  /** `useAiProposal`, or in the preview a static copy of it: a poll would replace the fixture with an empty state. */
  useProposal: (options: UseAiProposalOptions) => AiProposalControls;
  /** The address of a tab, so that the preview keeps its own. */
  tabHref: (tab: ThreadTab, thread?: string) => string;
  /** Where a thread of the list is opened. */
  threadHref: (tab: ThreadTab, threadId: string) => string;
  /** The instant that "today" and "jutro" are counted from. */
  now: string;
  /** The preview: no polling, the actions answer at once. */
  isPreview: boolean;
};

const realActions: PageActions = {
  sendMessage: sendMessageAction,
  acceptClaim: acceptClaimAction,
  finishClaim: finishClaimAction,
  resolveThread: resolveThreadAction,
  markNoReplyNeeded: markNoReplyNeededAction,
  undoNoReplyNeeded: undoNoReplyNeededAction,
  setReminder: setReminderAction,
  markThreadOpened: markThreadOpenedAction,
  readAttachment: readAttachmentAction,
  requestReply: requestReplyAction,
  chooseVariant: chooseVariantAction,
  answerQuestions: answerQuestionsAction,
  requestClaimMessage: requestClaimMessageAction,
};

const Context = createContext<PageEnvironment | null>(null);

export function usePageEnvironment(): PageEnvironment {
  const environment = useContext(Context);
  if (!environment)
    throw new Error("The page of customer service has no environment");
  return environment;
}

export function EnvironmentProvider({
  value,
  children,
}: {
  value: PageEnvironment;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The real page: the actions of the module and the hook of F0. */
export function LiveEnvironment({
  now,
  children,
}: {
  now: string;
  children: ReactNode;
}) {
  const value = useMemo<PageEnvironment>(
    () => ({
      actions: realActions,
      useProposal: useAiProposal,
      tabHref: (tab, thread) => pageHref(tab, { thread }, PAGE_PATH),
      threadHref: (tab, threadId) =>
        pageHref(tab, { thread: threadId }, PAGE_PATH),
      now,
      isPreview: false,
    }),
    [now],
  );
  return <EnvironmentProvider value={value}>{children}</EnvironmentProvider>;
}
