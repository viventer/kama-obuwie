"use client";

import { useCallback, useState } from "react";
import { useToast } from "@/hooks/useToast";
import { useDraftCard } from "@/modules/drafts/hooks/useDraftCard";
import { CARD_STAGES, type CardStage } from "@/modules/drafts/schemas";
import {
  type FixScope,
  isInheritedStage,
  nextStage,
  STAGE_LABELS,
} from "@/modules/drafts/stages";
import type {
  AiState,
  DraftCardActions,
  DraftCardData,
} from "@/modules/drafts/types";
import BasicsStage from "../stages/BasicsStage";
import DescriptionStage from "../stages/DescriptionStage";
import ParametersStage from "../stages/ParametersStage";
import PhotosStage from "../stages/PhotosStage";
import PublishStage from "../stages/PublishStage";
import TitlesStage from "../stages/TitlesStage";
import type { StageProps } from "../stages/types";
import SaveState from "./SaveState";
import StageBanners from "./StageBanners";
import StageFooter from "./StageFooter";

const STAGES: { [S in CardStage]: (props: StageProps<S>) => React.ReactNode } =
  {
    photos: PhotosStage,
    basics: BasicsStage,
    parameters: ParametersStage,
    titles: TitlesStage,
    description: DescriptionStage,
    publish: PublishStage,
  };

/**
 * One model, one stage at a time. `actions` has to be the same object for the life of the card: `LiveDraftCard` gives
 * the real ones, the test page its own.
 */
export default function DraftCard({
  data,
  actions,
  ai,
  initialStage,
  only = null,
}: {
  data: DraftCardData;
  actions: DraftCardActions;
  ai: AiState | null;
  initialStage: CardStage;
  only?: FixScope | null;
}) {
  const card = useDraftCard(data, actions, only);
  const [stage, setStage] = useState(initialStage);
  const { showToast } = useToast();
  const { draft } = card;
  const problems = card.problemsOf(stage);
  const isConflict = card.status.kind === "conflict";
  // A correction is made exactly when offers exist or may exist. Everything else locks it as well.
  const isOpenToFix =
    only !== null &&
    (card.readOnly === "published" || card.readOnly === "uncertain");
  const isReadOnly =
    isConflict ||
    isInheritedStage(draft, stage) ||
    (card.readOnly !== null && !isOpenToFix);

  // Remembered with its stage, so the hint of the previous one never shows.
  const [hint, setHint] = useState<{ stage: CardStage; text: string | null }>();
  const setStageHint = useCallback(
    (text: string | null) => setHint({ stage, text }),
    [stage],
  );

  const openStage = (next: CardStage) => {
    setStage(next);
    // Keeps the stage after a refresh without reading the page again.
    const url = new URL(window.location.href);
    url.searchParams.set("stage", next);
    window.history.replaceState(null, "", url);
  };

  function renderStage<S extends CardStage>(current: S) {
    const Stage = STAGES[current] as (props: StageProps<S>) => React.ReactNode;
    return (
      <Stage
        key={current}
        draft={draft}
        photos={Object.fromEntries(
          card.photos.map((photo) => [photo.id, photo]),
        )}
        context={card.context}
        lists={data.lists}
        parameters={card.parameters}
        reloadParameters={card.reloadParameters}
        save={(update) => card.save(current, update)}
        flush={card.flush}
        run={card.run}
        actions={actions}
        updatePhotos={card.updatePhotos}
        setHint={setStageHint}
        disabled={isReadOnly}
        only={only}
        problems={problems}
        ai={ai}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Etapy" className="flex flex-wrap gap-2 text-sm">
        {CARD_STAGES.map((other) => (
          <button
            key={other}
            type="button"
            aria-current={other === stage ? "step" : undefined}
            className="cursor-pointer rounded-xs px-2 py-1 hover:bg-foreground/15 aria-[current=step]:bg-foreground/15"
            onClick={() => openStage(other)}
          >
            {STAGE_LABELS[other]}
          </button>
        ))}
      </nav>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-medium">
          {STAGE_LABELS[stage]}{" "}
          <span className="text-base text-muted-foreground">
            {draft.brand} {draft.manufacturerCode}
          </span>
        </h1>
        {!only && (
          <SaveState
            status={card.status}
            isReadOnly={card.readOnly !== null}
            onRetry={card.retry}
          />
        )}
      </div>
      <StageBanners
        draft={draft}
        stage={stage}
        status={card.status}
        readOnly={card.readOnly}
        lock={card.lock}
        publication={data.publication}
        isFixing={only !== null}
      />
      <fieldset
        disabled={isReadOnly}
        aria-label={STAGE_LABELS[stage]}
        className="flex min-w-0 flex-col gap-4"
      >
        {renderStage(stage)}
      </fieldset>
      {stage !== "publish" && !only && (
        <StageFooter
          key={stage}
          stage={stage}
          next={nextStage(draft, stage)}
          isDone={draft.doneStages.includes(stage)}
          isReadOnly={isReadOnly}
          problems={problems}
          hint={hint?.stage === stage ? hint.text : null}
          onOpenStage={openStage}
          onSetDone={async (done) => {
            const refusal = await card.setStageDone(stage, done);
            if (refusal) showToast(refusal, "error");
          }}
        />
      )}
    </div>
  );
}
