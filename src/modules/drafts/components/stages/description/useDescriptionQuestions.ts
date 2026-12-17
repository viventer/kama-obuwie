"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useRunAction } from "@/hooks/useRunAction";
import { isGenerating } from "@/modules/ai/hooks/proposalState";
import { useAiProposal } from "@/modules/ai/hooks/useAiProposal";
import { useFirstRead } from "@/modules/ai/hooks/useFirstRead";
import { runDescriptionAutoAction } from "@/modules/drafts/actions";
import {
  autoSections,
  canRunAuto,
  type DescriptionAutoInput,
  DescriptionQuestionsVersionSchema,
  descriptionQuestionsSubjectKey,
  descriptionSubjectKey,
  unansweredQuestions,
  withAnswers,
} from "@/modules/drafts/descriptionProposal";
import type { AnsweredFact } from "@/modules/drafts/schemas";
import type { StageProps } from "../types";
import { hasDescriptionAi, type SectionReport } from "./proposalAccept";
import {
  changedHere,
  emptyProposal,
  markStarted,
  NO_LIMITS,
} from "./useSectionProposal";

/**
 * The automat of Opis and its questions before writing (F4 spec §3). The server repeats every check, so a call too many
 * pays nothing.
 */
export function useDescriptionQuestions(
  stage: StageProps<"description">,
  /** By section id, only of the sections with AI. */
  reports: Record<string, SectionReport>,
) {
  const { draft, ai, save, flush, disabled } = stage;
  const subjectKey = descriptionQuestionsSubjectKey(draft.id);
  const run = useRunAction();
  const proposal = useAiProposal({
    subjectKey,
    initial: {
      proposal: ai?.proposals[subjectKey] ?? emptyProposal(subjectKey),
      limits: ai?.limits ?? NO_LIMITS,
    },
    // Never offered to the person: only the automat asks for questions.
    generate: async () => ({
      ok: false,
      error: { code: "INVALID", message: "Pytania powstają same." },
    }),
  });
  const isReading = useFirstRead(proposal, () => changedHere.has(subjectKey));

  const parsed = DescriptionQuestionsVersionSchema.safeParse(
    proposal.selected?.output,
  );
  const questions = !isReading && parsed.success ? parsed.data.questions : null;
  const hasFailed = !isReading && !questions && proposal.state === "ERROR";
  const unanswered = questions
    ? unansweredQuestions(questions, draft.descriptionFacts ?? [])
    : [];
  const isResolved =
    hasFailed || (questions !== null && unanswered.length === 0);

  /** The advantages and the sales text that have no text of their own. */
  const emptyTexts = autoSections(draft, "texts", new Set());
  // One of them has no proposal either, so the answers still have something to change. A read only card has no reports.
  const isAwaited = emptyTexts.some(({ sectionId }) => {
    const report = reports[sectionId];
    return disabled || (report && !report.isProposed && !report.isBusy);
  });

  // Read after the action, when the sections may have reported something newer.
  const newest = useRef({ reports, proposal });
  newest.current = { reports, proposal };

  async function runAutomat(phase: DescriptionAutoInput["phase"]) {
    const result = await run(
      runDescriptionAutoAction({ draftId: draft.id, phase }),
    );
    // Without an answer the server may have started something, so every field is read.
    const started = result?.data.started;
    for (const key of started ?? []) markStarted(key);
    const wasStarted = (key: string) => !started || started.includes(key);
    if (wasStarted(subjectKey)) newest.current.proposal.refresh();
    for (const { sectionId, handle } of Object.values(newest.current.reports))
      if (wasStarted(descriptionSubjectKey(draft.id, sectionId)))
        handle.current.refresh();
  }

  /** The server reads the saved draft. */
  async function saveAndRun(phase: DescriptionAutoInput["phase"]) {
    if (await flush()) await runAutomat(phase);
  }

  const isStartSent = useRef(false);
  const start = useEffectEvent(() => {
    if (isStartSent.current || !hasDescriptionAi(stage) || !canRunAuto(draft))
      return;
    const asked = new Set(
      Object.values(ai?.proposals ?? {})
        .filter(
          ({ state, versions }) => state !== "NONE" || versions.length > 0,
        )
        .map((known) => known.subjectKey),
    );
    if (
      asked.has(subjectKey) &&
      autoSections(draft, "start", asked).length === 0
    )
      return;
    isStartSent.current = true;
    void saveAndRun("start");
  });
  useEffect(() => start(), []);

  const isTextsSent = useRef(false);
  const isDue =
    isResolved && isAwaited && hasDescriptionAi(stage) && canRunAuto(draft);
  const writeTexts = useEffectEvent(() => {
    if (isTextsSent.current) return;
    isTextsSent.current = true;
    void saveAndRun("texts");
  });
  useEffect(() => {
    if (isDue) writeTexts();
  }, [isDue]);

  async function answer(answers: AnsweredFact[]) {
    // Before the answers show, or the automat would ask for the texts while they are not saved.
    isTextsSent.current = true;
    const saving = save((current) => ({
      ...current,
      descriptionFacts: withAnswers(current.descriptionFacts ?? [], answers),
    }));
    void flush();
    if (await saving) await runAutomat("texts");
  }

  return {
    isGenerating: isGenerating(proposal.state),
    hasFailed: hasFailed && emptyTexts.length > 0,
    questions: isAwaited ? unanswered : [],
    /** Parametry lost "Gotowe" after the questions: the answers are saved, and the texts wait for a click. */
    writesTexts: canRunAuto(draft),
    answer,
  };
}
