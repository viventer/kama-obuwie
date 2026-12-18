"use client";

import { useState } from "react";
import type {
  ProductDraft,
  ProductDraftWithId,
} from "@/modules/drafts/schemas";
import type { SimilarTitle } from "@/modules/drafts/similarTitles";
import { stageContextOf } from "@/modules/drafts/stages";
import { changeStage, markStage } from "@/modules/drafts/transitions";
import type {
  AiState,
  DraftCardActions,
  DraftCardData,
} from "@/modules/drafts/types";
import { CutoutDemoContext } from "../cutout/CutoutProvider";
import { type CardServices, CardServicesContext } from "./cardServices";
import DraftCard from "./DraftCard";

const ANSWER_MS = 400;

/** Titles of the pattern of our offers (F3 wzory-tytulow.md), with what marks their words. */
const DEMO_SIMILAR_TITLES: SimilarTitle[] = [
  {
    title:
      "BOTKI DAMSKIE Ocieplane Eleganckie Wysokie Na Obcasie Klocku Czarne",
    brand: "",
    colors: [{ color: "czarny" }],
  },
  {
    title:
      "BOTKI DAMSKIE Skórzane Na Płaskiej Podeszwie Wygodne Lavora Brązowe",
    brand: "Lavora",
    colors: [{ color: "brązowy" }],
  },
];

const NOT_HERE = async () => ({
  ok: false as const,
  error: {
    code: "INVALID" as const,
    message: "Na stronie testowej to nie działa.",
  },
});

const SERVICES: CardServices = {
  findExisting: async () => ({ ok: true, data: [] }),
  putSizingTable: NOT_HERE,
};

/** The card on fixed data: saves stay in the browser and go through the same functions as on the server. */
export default function DemoDraftCard({
  data,
  ai,
  ...props
}: Omit<Parameters<typeof DraftCard>[0], "actions" | "ai"> & {
  ai: AiState | null;
}) {
  const [actions] = useState(() => demoActions(data));
  return (
    <CardServicesContext value={SERVICES}>
      <CutoutDemoContext value>
        <DraftCard {...props} data={data} ai={ai} actions={actions} />
      </CutoutDemoContext>
    </CardServicesContext>
  );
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
    discardFix: async () => ({ ok: true, data: undefined }),
    // These change more than the card holds, e.g. they make another draft.
    postponeColor: NOT_HERE,
    changeIdentity: NOT_HERE,
    joinModel: NOT_HERE,
    findExistingModels: async () => ({ ok: true, data: [] }),
    publishDraft: NOT_HERE,
    setStageDone: ({ stage, done }) =>
      save((current) => markStage(current, stage, done)),
    lock: async () => ({ ok: true, data: data.lock ?? { kind: "own" } }),
    unlock: async () => ({ ok: true, data: undefined }),
    loadParameters: async ({ categoryId }) => ({
      ok: true,
      data: { categoryId, parameters: data.parameters?.parameters ?? null },
    }),
    findSimilarTitles: async () => ({
      ok: true,
      data: {
        categoryChosen: true,
        modelTitle: null,
        similar: DEMO_SIMILAR_TITLES,
      },
    }),
  };
}
