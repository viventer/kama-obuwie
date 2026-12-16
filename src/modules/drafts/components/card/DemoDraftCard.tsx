"use client";

import { useState } from "react";
import type {
  ProductDraft,
  ProductDraftWithId,
} from "@/modules/drafts/schemas";
import { stageContextOf } from "@/modules/drafts/stages";
import { changeStage, markStage } from "@/modules/drafts/transitions";
import type {
  AiState,
  DraftCardActions,
  DraftCardData,
} from "@/modules/drafts/types";
import DraftCard from "./DraftCard";

const ANSWER_MS = 400;

/** The card on fixed data: saves stay in the browser and go through the same functions as on the server. */
export default function DemoDraftCard({
  data,
  ai,
  ...props
}: Omit<Parameters<typeof DraftCard>[0], "actions" | "ai"> & {
  ai: AiState | null;
}) {
  const [actions] = useState(() => demoActions(data));
  return <DraftCard {...props} data={data} ai={ai} actions={actions} />;
}

function demoActions(data: DraftCardData): DraftCardActions {
  let draft = data.draft;
  const save = async (change: (draft: ProductDraftWithId) => object) => {
    await new Promise((resolve) => setTimeout(resolve, ANSWER_MS));
    draft = { ...draft, ...change(draft), revision: draft.revision + 1 };
    return { ok: true as const, data: { ...draft, warnings: [] } };
  };
  const { photos, lists, parameters } = data;
  const contextOf = (current: ProductDraft) =>
    stageContextOf(current, {
      photos,
      sizingTables: lists.sizingTables,
      parameters,
    });
  // These change more than the card holds, e.g. they make another draft.
  const notHere = async () => ({
    ok: false as const,
    error: {
      code: "INVALID" as const,
      message: "Na stronie testowej to nie działa.",
    },
  });
  return {
    saveStage: ({ change }) =>
      save((current) => changeStage(current, change, contextOf)),
    saveFix: ({ changes }) =>
      save((current) =>
        changes.reduce(
          (next, change) => changeStage(next, change, contextOf),
          current,
        ),
      ),
    postponeColor: notHere,
    changeIdentity: notHere,
    publishDraft: notHere,
    setStageDone: ({ stage, done }) =>
      save((current) => markStage(current, stage, done)),
    lock: async () => ({ ok: true, data: data.lock ?? { kind: "own" } }),
    unlock: async () => ({ ok: true, data: undefined }),
    loadParameters: async ({ categoryId }) => ({
      ok: true,
      data: { categoryId, parameters: data.parameters?.parameters ?? null },
    }),
  };
}
