"use client";

import { Pencil } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { useDraftCard } from "@/modules/drafts/hooks/useDraftCard";
import { identityScope } from "@/modules/drafts/importRules";
import type { CardStage, DraftStage } from "@/modules/drafts/schemas";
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
  DraftListItem,
} from "@/modules/drafts/types";
import CutoutProvider from "../cutout/CutoutProvider";
import BasicsStage from "../stages/BasicsStage";
import DescriptionStage from "../stages/DescriptionStage";
import ParametersStage from "../stages/ParametersStage";
import PhotosStage from "../stages/PhotosStage";
import PublishStage from "../stages/PublishStage";
import TitlesStage from "../stages/TitlesStage";
import type { StageProps } from "../stages/types";
import IdentityDialog from "./IdentityDialog";
import OpenModels from "./OpenModels";
import SaveState from "./SaveState";
import StageBanners from "./StageBanners";
import StageFooter from "./StageFooter";
import { modelName } from "./summaries";

/** A second click on "Gotowe" must not confirm the next stage, whose button appears in the same place. */
const DOUBLE_CLICK_MS = 500;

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
  models,
  colors = null,
}: {
  data: DraftCardData;
  actions: DraftCardActions;
  ai: AiState | null;
  initialStage: CardStage;
  only?: FixScope | null;
  /** All drafts, for the column of open models. */
  models?: DraftListItem[];
  /** For "Zmień". Null when Allegro did not answer. */
  colors?: AllegroShoeColors | null;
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

  const [isRenaming, setIsRenaming] = useState(false);
  const newestStage = useRef(stage);
  newestStage.current = stage;
  const doneAt = useRef(0);
  const isShown = useRef(true);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const openStage = (next: CardStage) => {
    setStage(next);
    // Keeps the stage after a refresh without reading the page again.
    const url = new URL(window.location.href);
    url.searchParams.set("stage", next);
    window.history.replaceState(null, "", url);
  };

  const undoDone = async (done: DraftStage) => {
    // A toast outlives the card, but the card is what saves.
    if (!isShown.current)
      return showToast("Otwórz model, żeby cofnąć „Gotowe”.", "error");
    const refusal = await card.setStageDone(done, false);
    if (refusal) return showToast(refusal, "error");
    openStage(done);
  };

  const setDone = async (current: DraftStage, done: boolean) => {
    if (done && Date.now() - doneAt.current < DOUBLE_CLICK_MS) return;
    // With a change that cannot be saved there is nothing to confirm; the card says why.
    if (!(await card.flush())) return;
    const refusal = await card.setStageDone(current, done);
    if (refusal) return showToast(refusal, "error");
    if (!done || !isShown.current) return;
    doneAt.current = Date.now();
    showToast(`„${STAGE_LABELS[current]}” gotowe.`, "success", 6000, {
      label: "Cofnij",
      onClick: () => void undoDone(current),
    });
    if (newestStage.current === current) openStage(nextStage(draft, current));
  };

  const thumbId = draft.colors[0]?.photoIds[0];
  const thumb = card.photos.find(({ id }) => id === thumbId);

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
    <div className="grid gap-6 lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <OpenModels
        models={models}
        current={{
          draft,
          publication: data.publication,
          thumbUrl:
            (thumb?.versionId ? thumb.url : (thumb?.thumbUrl ?? thumb?.url)) ??
            null,
        }}
        stage={stage}
        problemsOf={card.problemsOf}
        onOpenStage={openStage}
      />
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-medium">
              {STAGE_LABELS[stage]}{" "}
              <span className="text-base text-muted-foreground">
                {modelName(draft)}
              </span>
            </h1>
            {!only &&
              !isConflict &&
              card.readOnly === null &&
              identityScope(draft) !== "none" && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Zmień markę, kod i kolory"
                  onClick={() => setIsRenaming(true)}
                >
                  <Pencil aria-hidden /> Zmień
                </Button>
              )}
          </div>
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
          <CutoutProvider
            draftId={draft.id}
            photos={card.photos}
            updatePhotos={card.updatePhotos}
            watches={!only}
          >
            {renderStage(stage)}
          </CutoutProvider>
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
            onSetDone={(done) => setDone(stage, done)}
          />
        )}
      </div>
      {isRenaming && (
        <IdentityDialog
          draft={draft}
          colors={colors}
          run={card.run}
          changeIdentity={actions.changeIdentity}
          onClose={() => setIsRenaming(false)}
        />
      )}
    </div>
  );
}
