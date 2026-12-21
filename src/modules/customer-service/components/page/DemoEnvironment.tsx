"use client";

import { type ReactNode, useMemo, useState } from "react";
import { snapshotOf } from "@/modules/ai/hooks/proposalState";
import type {
  AiProposalControls,
  UseAiProposalOptions,
} from "@/modules/ai/hooks/useAiProposal";
import type { ThreadTab } from "@/modules/customer-service/schemas";
import {
  EnvironmentProvider,
  type PageActions,
  type PageEnvironment,
} from "./environment";
import { pageHref } from "./href";

const nothing = () => {};

/** `useAiProposal` without the server: draws the states of the preview, only the arrows of the switcher work. */
function useStaticProposal({
  initial,
}: UseAiProposalOptions): AiProposalControls {
  const [userSelected, setUserSelected] = useState<number | null>(null);
  return {
    ...snapshotOf({
      proposal: initial.proposal,
      limits: initial.limits,
      userSelected,
      generation: null,
      refusal: null,
    }),
    pending: false,
    select: setUserSelected,
    generate: nothing,
    fix: nothing,
    regenerate: nothing,
    refresh: nothing,
  };
}

const answer = <T,>(data: T) => {
  return async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { ok: true as const, data };
  };
};

/** Stand-ins: they answer what the server answers when everything goes well and change nothing. */
const demoActions: PageActions = {
  sendMessage: answer({
    status: "SENT" as const,
    sentAt: new Date().toISOString(),
    warnings: [],
  }),
  acceptClaim: async () => ({
    ok: false as const,
    error: {
      code: "INVALID" as const,
      message: "To jest podgląd stanów: nic nie wysyłamy.",
    },
  }),
  finishClaim: async () => ({
    ok: false as const,
    error: {
      code: "INVALID" as const,
      message: "To jest podgląd stanów: nic nie wysyłamy.",
    },
  }),
  resolveThread: answer(undefined),
  markNoReplyNeeded: answer(undefined),
  undoNoReplyNeeded: answer(undefined),
  setReminder: answer(undefined),
  markThreadOpened: answer({ openedBy: null }),
  readAttachment: async () => ({
    ok: false as const,
    error: {
      code: "NOT_FOUND" as const,
      message: "To jest podgląd stanów: plików nie ma.",
    },
  }),
  requestReply: answer({ status: "GENERATING" as const, jobId: "preview" }),
  chooseVariant: answer({ status: "GENERATING" as const, jobId: "preview" }),
  answerQuestions: answer({ status: "GENERATING" as const, jobId: "preview" }),
  requestClaimMessage: answer({
    status: "GENERATING" as const,
    jobId: "preview",
  }),
};

/** The environment of `/admin-panel/dev/customer-service`: fixtures, nothing is sent, links stay in the preview. */
export default function DemoEnvironment({
  now,
  previewPath,
  children,
}: {
  now: string;
  /** The address of the preview with the scene, to which a thread link adds `thread`. */
  previewPath: string;
  children: ReactNode;
}) {
  const value = useMemo<PageEnvironment>(
    () => ({
      actions: demoActions,
      useProposal: useStaticProposal,
      tabHref: (tab: ThreadTab, thread?: string) =>
        thread ? `${previewPath}&thread=${thread}` : pageHref(tab, {}, "#"),
      threadHref: (_tab, threadId) => `${previewPath}&thread=${threadId}`,
      now,
      isPreview: true,
    }),
    [now, previewPath],
  );
  return <EnvironmentProvider value={value}>{children}</EnvironmentProvider>;
}
