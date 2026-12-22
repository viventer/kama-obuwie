"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AiProposalControls } from "@/modules/ai/hooks/useAiProposal";
import { usePageEnvironment } from "@/modules/customer-service/components/page/environment";
import type { AiLimits, AiProposalView } from "@/server/ai/types";
import {
  type ReplyOutput,
  ReplyOutputSchema,
  type SentProposal,
  type ThreadAnswer,
} from "../schemas";
import type { ReplyVersionDetails, ThreadView } from "../types";

export type ReplyAnswer = ReplyOutput["answer"];

/** What the version says, or null for a version of an older task that does not fit. */
export function answerOf(output: unknown): ReplyAnswer | null {
  const parsed = ReplyOutputSchema.safeParse(output);
  return parsed.success ? parsed.data.answer : null;
}

/** The text that a version puts in the field, or null: questions and the choice of a variant have none (K20). */
const textOf = (answer: ReplyAnswer | null): string | null =>
  answer?.kind === "REPLY" ? answer.text : null;

type Baseline = { key: string; n: number; text: string };
type Draft = {
  text: string;
  /** The version the text in the field comes from, with its text: what "edited" is measured against. */
  baseline: Baseline | null;
  /** A version that arrived while the person had changed the text: it waits for "Wstaw propozycję". */
  pending: { n: number; text: string } | null;
};

type Intent =
  | { kind: "variant"; variantId: string }
  | { kind: "answers"; answers: ThreadAnswer[] };

export type ReplyDraft = {
  threadId: string;
  /** Null: the last message is not the buyer's, so there is nothing to propose. */
  subjectKey: string | null;
  control: AiProposalControls;
  text: string;
  setText(text: string): void;
  /** The text of the version that fills the field, null when the field was filled by hand. */
  proposalText: string | null;
  pending: Draft["pending"];
  insertPending(): void;
  /** What the shown version says. */
  answer: ReplyAnswer | null;
  /** The names and values around the shown version; null until the page is read again. */
  details: ReplyVersionDetails | null;
  /** For `sendMessageAction`: the version that was in the field and whether it was changed. Null: written by hand. */
  proposalForSend(): SentProposal;
  chooseVariant(variantId: string): void;
  answerQuestions(answers: ThreadAnswer[]): void;
  /** "Zmień wariant" and "Zmień odpowiedzi": back to that step, with an empty field (K20: no text of the old variant). */
  goBackTo(kind: "VARIANT_CHOICE" | "QUESTIONS"): boolean;
  /** Empties the field and forgets the version, after a message was sent. */
  reset(): void;
};

const emptyView = (subjectKey: string): AiProposalView => ({
  subjectKey,
  state: "NONE",
  versions: [],
  current: null,
  accepted: null,
  instruction: null,
});

/**
 * The reply of one thread: the proposal of F0 and the text in the field. A text changed by hand is never replaced
 * without "Wstaw propozycję". Only a correction ("Popraw"), which starts from the text in the field, replaces it.
 */
export function useReplyDraft({
  thread,
  proposal,
  limits,
  versions,
}: {
  thread: ThreadView;
  proposal: AiProposalView | null;
  limits: AiLimits;
  versions: ReplyVersionDetails[];
}): ReplyDraft {
  const { actions, useProposal, isPreview } = usePageEnvironment();
  const router = useRouter();
  const threadId = thread.row.id;
  const subjectKey = thread.replySubjectKey;
  // Without a message to answer the hook still needs a key; it never generates, so nothing asks the server about it.
  const key = subjectKey ?? `none_${threadId}`;

  const draftRef = useRef<Draft>({ text: "", baseline: null, pending: null });
  const intent = useRef<Intent | null>(null);

  const control = useProposal({
    subjectKey: key,
    initial: { proposal: proposal ?? emptyView(key), limits },
    async generate(fix) {
      const chosen = intent.current;
      intent.current = null;
      if (chosen?.kind === "variant")
        return actions.chooseVariant({ threadId, variantId: chosen.variantId });
      if (chosen?.kind === "answers")
        return actions.answerQuestions({ threadId, answers: chosen.answers });
      const { text, baseline } = draftRef.current;
      const edited =
        text.trim() !== "" && text.trim() !== baseline?.text.trim();
      return actions.requestReply({
        threadId,
        fix,
        currentText: edited ? text : null,
      });
    },
  });

  const selected = control.selected;
  const answer = answerOf(selected?.output);
  const proposalText = textOf(answer);

  const [draft, setDraft] = useState<Draft>(() =>
    proposalText !== null && selected
      ? {
          text: proposalText,
          baseline: { key, n: selected.n, text: proposalText },
          pending: null,
        }
      : { text: "", baseline: null, pending: null },
  );
  draftRef.current = draft;

  const newest = control.versions.at(-1)?.n ?? null;
  const lastNewest = useRef(newest);
  useEffect(() => {
    const arrived = newest !== lastNewest.current;
    lastNewest.current = newest;
    if (!selected || proposalText === null) return;
    const current = draftRef.current;
    if (current.baseline?.key === key && current.baseline.n === selected.n) {
      if (current.pending) setDraft({ ...current, pending: null });
      return;
    }
    const isEdited =
      current.text.trim() !== "" &&
      current.text.trim() !== current.baseline?.text.trim();
    // A correction starts from the text in the field, so its result takes the place of that text.
    const isCorrection =
      arrived && selected.n === newest && selected.instruction !== null;
    if (!isEdited || isCorrection)
      setDraft({
        text: proposalText,
        baseline: { key, n: selected.n, text: proposalText },
        pending: null,
      });
    else
      setDraft({ ...current, pending: { n: selected.n, text: proposalText } });
  }, [selected?.n, proposalText, key, newest]);

  // The details of a version that arrived after the page was read come with the next read.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (isPreview || !selected || subjectKey === null) return;
    if (versions.some((version) => version.n === selected.n)) return;
    const id = `${key}:${selected.n}`;
    if (asked.current.has(id)) return;
    asked.current.add(id);
    router.refresh();
  }, [selected?.n, key]);

  return {
    threadId,
    subjectKey,
    control,
    text: draft.text,
    setText: (text) => setDraft((current) => ({ ...current, text })),
    proposalText: draft.baseline?.text ?? null,
    pending: draft.pending,
    insertPending() {
      const { pending } = draftRef.current;
      if (!pending) return;
      setDraft({
        text: pending.text,
        baseline: { key, n: pending.n, text: pending.text },
        pending: null,
      });
    },
    answer,
    details: versions.find((version) => version.n === selected?.n) ?? null,
    proposalForSend() {
      const { baseline, text } = draftRef.current;
      return baseline
        ? {
            subjectKey: baseline.key,
            n: baseline.n,
            edited: text.trim() !== baseline.text.trim(),
          }
        : null;
    },
    chooseVariant(variantId) {
      intent.current = { kind: "variant", variantId };
      control.regenerate();
    },
    answerQuestions(answers) {
      intent.current = { kind: "answers", answers };
      control.regenerate();
    },
    goBackTo(kind) {
      const version = control.versions.findLast(
        (candidate) => answerOf(candidate.output)?.kind === kind,
      );
      if (!version) return false;
      control.select(version.n);
      setDraft({ text: "", baseline: null, pending: null });
      return true;
    },
    reset: () => setDraft({ text: "", baseline: null, pending: null }),
  };
}
