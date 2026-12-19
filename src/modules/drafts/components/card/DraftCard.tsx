"use client";

import { Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { useToast } from "@/hooks/useToast";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { descriptionSubjectKey } from "@/modules/drafts/descriptionProposal";
import { useDraftCard } from "@/modules/drafts/hooks/useDraftCard";
import { identityScope } from "@/modules/drafts/importRules";
import { draftName } from "@/modules/drafts/modelKey";
import { publicationState } from "@/modules/drafts/publicationState";
import type { CardStage, DraftStage } from "@/modules/drafts/schemas";
import {
  type FixScope,
  isInheritedStage,
  nextStage,
  STAGE_LABELS,
  type StageField,
} from "@/modules/drafts/stages";
import type {
  AiState,
  DraftCardActions,
  DraftCardData,
  DraftListItem,
} from "@/modules/drafts/types";
import CutoutProvider from "../cutout/CutoutProvider";
import FixFooter from "../result/FixFooter";
import { openScope } from "../result/fixScope";
import PublicationResult from "../result/PublicationResult";
import { useFollowPublication } from "../result/useFollowPublication";
import BasicsStage from "../stages/BasicsStage";
import DescriptionStage from "../stages/DescriptionStage";
import ParametersStage from "../stages/ParametersStage";
import PhotosStage from "../stages/PhotosStage";
import PublishStage from "../stages/PublishStage";
import { pictureOf } from "../stages/photos/PhotoTile";
import RawPhotosButton from "../stages/photos/RawPhotosButton";
import { usePlaceUploads } from "../stages/photos/usePlaceUploads";
import TitlesStage from "../stages/TitlesStage";
import type { StageProps } from "../stages/types";
import { focusField } from "./focusField";
import IdentityDialog from "./IdentityDialog";
import OpenModels from "./OpenModels";
import { nextOpenModel, useOpenModels } from "./openModels";
import SaveState from "./SaveState";
import StageBanners from "./StageBanners";
import StageFooter from "./StageFooter";
import { useLeaveGuard } from "./useLeaveGuard";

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
  only: fix = null,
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
  const router = useRouter();
  const only = openScope(fix, data);
  // Sections whose AI proposal waits for "Akceptuj": as the page read them, then as the description stage last saw them.
  const [proposedHere, setProposedHere] = useState<Record<string, boolean>>({});
  const reportProposed = useCallback(
    (sectionId: string, isProposed: boolean) =>
      setProposedHere((current) =>
        current[sectionId] === isProposed
          ? current
          : { ...current, [sectionId]: isProposed },
      ),
    [],
  );
  const proposedSections = useMemo(() => {
    // A correction shows no proposals.
    if (!ai || only) return new Set<string>();
    const isProposed = (id: string) =>
      proposedHere[id] ??
      ai.proposals[descriptionSubjectKey(data.draft.id, id)]?.state ===
        "PROPOSAL";
    const ids = [
      ...data.draft.description.map(({ id }) => id),
      ...Object.keys(proposedHere),
    ];
    return new Set(ids.filter(isProposed));
  }, [ai, only, data.draft, proposedHere]);
  const card = useDraftCard(data, actions, only, proposedSections);
  const [stage, setStage] = useState(initialStage);
  const { showToast } = useToast();
  const { showDialog } = useConfirmDialog();
  const { draft } = card;
  const problems = card.problemsOf(stage);
  const isConflict = card.status.kind === "conflict";
  // Offers that exist or may exist lock everything but a correction.
  const isOpenToFix =
    only !== null &&
    (card.readOnly === "published" || card.readOnly === "uncertain");
  // After a "Wystaw" that made nothing the first change of the draft takes the failed action back, so there is nothing
  // to repeat any more and the model is published from the stage again.
  const { publication } = data;
  useFollowPublication(publication);
  const hasResult =
    publication !== null &&
    (publicationState(publication) !== null ||
      (publication.action !== null && draft.revision === data.draft.revision));
  const isResult = stage === "publish" && hasResult && !only;
  const isClosed = isConflict || (card.readOnly !== null && !isOpenToFix);
  const isReadOnly = isClosed || isInheritedStage(draft, stage);
  const uploading = usePlaceUploads({
    draftId: draft.id,
    photos: card.photos,
    isClosed,
    isFix: only !== null,
    save: (update) => card.save("photos", update),
    updatePhotos: card.updatePhotos,
  });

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

  /** The field to show when its stage has opened. */
  const awaited = useRef<StageField>(undefined);
  useEffect(() => {
    if (awaited.current) focusField(awaited.current);
    awaited.current = undefined;
  }, [stage]);

  const openStage = (next: CardStage, field?: StageField) => {
    awaited.current = field;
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

  // After "Wystaw" the card opens the next open model, the one of "Następny"; without one it shows the result.
  const openIds = useOpenModels();
  const newestNext = useRef<string | null>(null);
  newestNext.current =
    nextOpenModel(openIds, models, draft.id)?.draft.id ?? null;
  const nextPage = async () => {
    // A change that cannot be saved stays here, and the card says why.
    if (!newestNext.current || !(await card.flush())) return null;
    // The person may have left during the publication, or the column may have changed.
    const next = newestNext.current;
    return isShown.current && next ? `/admin-panel/drafts/${next}` : null;
  };

  /**
   * "Dołącz jako nowy kolor". Another draft that got the colors is opened; a product that this draft joined makes it a
   * draft with new colors in place, so the page is read again and the card takes it (`useDraftCard`).
   */
  const joinModel: StageProps<"basics">["joinModel"] = async (target) => {
    const answer = await card.joinModel(target);
    if (!answer)
      return "Nie zapisano wcześniejszych zmian. Spróbuj ponownie po ich zapisaniu.";
    if (!answer.ok) return answer.message;
    const { draftId } = answer.data;
    if (draftId === draft.id) router.refresh();
    else router.replace(`/admin-panel/drafts/${draftId}?stage=basics`);
    showToast(
      target.kind === "product"
        ? "Wersja robocza jest teraz nowym kolorem modelu."
        : "Kolory i zdjęcia przeszły do wersji roboczej.",
      "success",
    );
    return null;
  };

  /** Reads the model again, so nothing of the correction is left. */
  const leaveFix = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("fix");
    url.searchParams.set("stage", "publish");
    router.push(`${url.pathname}${url.search}`);
    router.refresh();
  };
  /** Before every way out of a correction that does not save it. False: stay, it can be tried again. */
  const discardFix = async () => {
    if (isReadOnly) return true;
    const { isAnswered, refusal } = await card.discardFix();
    if (refusal) showToast(refusal, "error");
    return isAnswered;
  };
  useLeaveGuard(
    () => only !== null && (card.hasUnsavedFix() || uploading > 0),
    (leave) =>
      showDialog({
        message: "Odrzucić poprawkę?",
        description: "Zmiany w tej poprawce nie są jeszcze zapisane.",
        confirmText: "Odrzuć i wyjdź",
        cancelText: "Zostań",
        variant: "error",
        onConfirm: () =>
          void discardFix().then((isDiscarded) => isDiscarded && leave()),
      }),
  );
  const saveFix = async () => {
    const answer = await card.saveFix();
    if (!answer) return;
    if (!answer.ok) {
      // A conflict has its own banner.
      if (answer.reason !== "conflict") showToast(answer.message, "error");
      return;
    }
    for (const warning of answer.data.warnings)
      showToast(warning, "default", 12_000);
    showToast("Zapisano poprawkę. Teraz dokończ wystawianie.", "success");
    leaveFix();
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
        joinModel={joinModel}
        updatePhotos={card.updatePhotos}
        setHint={setStageHint}
        openStage={openStage}
        nextPage={nextPage}
        disabled={isReadOnly}
        only={only}
        problems={problems}
        ai={ai}
        reportProposed={reportProposed}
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
          thumbUrl: thumb ? pictureOf(thumb) : null,
        }}
        stage={stage}
        problemsOf={card.problemsOf}
        onOpenStage={openStage}
      />
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-medium">
              {STAGE_LABELS[stage]}{" "}
              <span className="text-base text-muted-foreground">
                {draftName(draft)}
              </span>
            </h1>
            {!only &&
              !isConflict &&
              card.readOnly === null &&
              identityScope(draft) !== "none" && (
                <Button
                  variant="ghost"
                  aria-label="Zmień kolory"
                  onClick={() => setIsRenaming(true)}
                >
                  <Pencil aria-hidden /> Zmień
                </Button>
              )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {!only && (
              <SaveState
                status={card.status}
                isReadOnly={card.readOnly !== null}
                onRetry={card.retry}
              />
            )}
            {/* Outside of the fieldset: it only reads, so it works in a read-only card too. */}
            {stage === "photos" && <RawPhotosButton draftId={draft.id} />}
          </div>
        </div>
        <StageBanners
          draft={draft}
          stage={stage}
          status={card.status}
          readOnly={card.readOnly}
          lock={card.lock}
          publication={publication}
          only={only}
          isResult={isResult}
          onShowResult={hasResult ? () => openStage("publish") : null}
        />
        {isResult ? (
          <PublicationResult
            draft={draft}
            publication={publication}
            sizingTable={card.context.sizingTable}
            isLocked={isConflict || card.readOnly === "locked"}
            models={models}
            run={card.run}
            publishDraft={actions.publishDraft}
          />
        ) : (
          <fieldset
            disabled={isReadOnly}
            aria-label={STAGE_LABELS[stage]}
            className="flex min-w-0 flex-col gap-4"
          >
            <CutoutProvider
              draftId={draft.id}
              photos={card.photos}
              updatePhotos={(photos) => {
                card.updatePhotos(photos);
                // A correction after a publication sends the stages that changed.
                if (only) void card.save("photos", (current) => current);
              }}
            >
              {renderStage(stage)}
            </CutoutProvider>
          </fieldset>
        )}
        {only && (
          <FixFooter
            isReadOnly={isReadOnly}
            problems={problems}
            onSave={saveFix}
            uploading={uploading}
            onDiscard={async () => {
              if (await discardFix()) leaveFix();
            }}
          />
        )}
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
