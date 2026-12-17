"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/hooks/useToast";
import type { ActionResult } from "@/server/action";
import type { JoinModel, SaveBasis } from "../action-schemas";
import { draftName } from "../modelKey";
import { type PublicationState, publicationState } from "../publicationState";
import {
  answerOf,
  createSaveQueue,
  type SaveAnswer,
  type SaveStatus,
} from "../saveQueue";
import type {
  CardStage,
  DraftStage,
  ProductDraftWithId,
  StageChange,
  StageData,
} from "../schemas";
import { type FixScope, findStageProblems, stageContextOf } from "../stages";
import { changeStage, stageDataOf } from "../transitions";
import type {
  DraftCardActions,
  DraftCardData,
  DraftPhotoView,
  SavedDraft,
} from "../types";
import { useExistingModels } from "./useExistingModels";

/** The pause in typing that starts a save. */
const SAVE_DELAY_MS = 600;

/** New data, or a function of the newest data of the stage: use it after an `await`, e.g. when AI answers. */
export type StageUpdate<S extends CardStage> =
  | StageData<S>
  | ((current: StageData<S>) => StageData<S>);

/** True when this or a newer version of the stage is saved. False: the change stays on the screen and can be retried. */
export type SaveStage = <S extends CardStage>(
  stage: S,
  update: StageUpdate<S>,
) => Promise<boolean>;

/**
 * An operation that changes the revision and is not a save of a stage, e.g. "Wystaw". Runs after the waiting changes;
 * null when they could not be saved, and the card already says why. `key` names the operation with everything it sends,
 * see `SaveQueue.run`. Spread `basis` into the input of the action.
 */
export type RunOperation = <T extends SavedDraft>(
  key: string,
  operation: (basis: SaveBasis) => Promise<ActionResult<T>>,
) => Promise<SaveAnswer<T> | null>;

/** Null: the correction did not go out, because the window cannot save any more. */
export type FixAnswer = SaveAnswer<SavedDraft & { warnings: string[] }> | null;

export type ReadOnlyReason = "locked" | PublicationState;

/**
 * The state of one opened model: the draft with unsaved changes, its autosave, its lock and what the rules of the
 * stages need. A change shows at once; a failed save never takes it back (K8). With `fix`, the correction after a
 * publication, nothing is saved until `saveFix`.
 */
export function useDraftCard(
  data: DraftCardData,
  actions: DraftCardActions,
  fix: FixScope | null,
  /** See `StageContext.proposedSections`. */
  proposedSections: ReadonlySet<string>,
) {
  const router = useRouter();
  const { showToast } = useToast();
  const newestToast = useRef(showToast);
  newestToast.current = showToast;
  const [windowId] = useState(() => crypto.randomUUID());
  const [draft, setDraft] = useState(data.draft);
  const [status, setStatus] = useState<SaveStatus>({ kind: "saved" });
  const [lock, setLock] = useState(data.lock);
  const [changedPhotos, setChangedPhotos] = useState<DraftPhotoView[]>([]);
  const [parameters, setParameters] = useState(data.parameters);
  const [runs, setRuns] = useState(0);
  // Changes come faster than renders, so the newest values live outside of the state too.
  const newestDraft = useRef(data.draft);
  const newestStatus = useRef<SaveStatus["kind"]>("saved");
  const hasSaved = useRef(false);
  /** The stages that the correction has changed. */
  const fixedStages = useRef(new Set<CardStage>());

  const show = useCallback((next: ProductDraftWithId) => {
    newestDraft.current = next;
    setDraft(next);
  }, []);

  const [queue] = useState(() =>
    createSaveQueue<StageChange, SavedDraft>({
      revision: data.draft.revision,
      windowId,
      delayMs: SAVE_DELAY_MS,
      send: (change, basis) =>
        answerOf(
          actions.saveStage({ ...basis, draftId: data.draft.id, change }),
        ),
      onStatus: (next) => {
        newestStatus.current = next.kind;
        setStatus(next);
      },
      onSaved: (saved, isLast) => {
        hasSaved.current = true;
        const {
          revision,
          doneStages,
          colorsToCheck,
          descriptionBasis,
          responsibleProducer,
        } = saved;
        const worked = {
          doneStages,
          colorsToCheck,
          descriptionBasis,
          responsibleProducer,
        };
        // Newer changes may already have taken a "Gotowe" back or changed the producer here.
        show({ ...newestDraft.current, revision, ...(isLast ? worked : {}) });
      },
    }),
  );

  const photos = useMemo(
    () => newestPhotos(data.photos, changedPhotos),
    [data.photos, changedPhotos],
  );
  const { sizingTables } = data.lists;
  const sources = { photos, sizingTables, parameters };
  const newestSources = useRef(sources);
  newestSources.current = sources;
  const existing = useExistingModels(draft, actions.findExistingModels);
  const existingModels = existing?.models ?? null;
  const newestExisting = useRef(existing);
  newestExisting.current = existing;
  const context = useMemo(
    () => ({
      ...stageContextOf(draft, {
        photos,
        sizingTables,
        parameters,
        existingModels,
      }),
      proposedSections,
    }),
    [draft, photos, sizingTables, parameters, existingModels, proposedSections],
  );

  // The page read the draft again, e.g. after a color joined it or after another action. While something is being sent
  // the read one waits for the end (`status`, `runs`), and it is taken only once: later it is older than the screen.
  const takenDraft = useRef(data.draft);
  useEffect(() => {
    if (takenDraft.current === data.draft) return;
    // A correction is only here until it is saved or discarded, and the page is also read for a finished photo.
    if (fix && fixedStages.current.size > 0) return;
    if (!queue.reset(data.draft.revision)) return;
    takenDraft.current = data.draft;
    fixedStages.current.clear();
    show(data.draft);
  }, [data.draft, fix, queue, show, status, runs]);

  const { id } = data.draft;
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    actions
      .lock({ id, windowId })
      .then((result) => {
        if (isOpen.current && result.ok) setLock(result.data);
      })
      // The first save takes the lock as well, or says who has it.
      .catch(() => {});
    return () => {
      isOpen.current = false;
      void queue.flush().then(async (isSaved) => {
        // Opened again meanwhile, e.g. by the strict mode of React.
        if (isOpen.current) return;
        queue.close();
        // Left with "Wstecz": the other ways out ask first.
        if (fixedStages.current.size > 0) {
          await actions.discardFix({ id, windowId }).catch(() => {});
          newestToast.current(
            `Nie zapisano poprawki w modelu ${draftName(newestDraft.current)}.`,
            "error",
          );
        }
        // The lock stays after a failure: the person comes back to the model, or it ends by itself.
        if (isSaved) await actions.unlock({ id, windowId }).catch(() => {});
        else if (newestStatus.current === "failed") {
          newestToast.current(
            `Nie zapisano ostatniej zmiany w modelu ${draftName(newestDraft.current)}. Otwórz go i sprawdź dane.`,
            "error",
          );
        }
        // "Wstecz" would show the draft as it was before the saves.
        if (hasSaved.current) router.refresh();
      });
    };
  }, [id, windowId, actions, queue, router]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (
        status.kind !== "conflict" &&
        (queue.hasUnsaved() || fixedStages.current.size > 0)
      )
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [queue, status.kind]);

  const loadParameters = useCallback(
    async (categoryId: string) => {
      const result = await actions
        .loadParameters({ categoryId })
        .catch(() => null);
      setParameters(
        result?.ok ? result.data : { categoryId, parameters: null },
      );
    },
    [actions],
  );
  useEffect(() => {
    if (draft.categoryId && draft.categoryId !== parameters?.categoryId)
      void loadParameters(draft.categoryId);
  }, [draft.categoryId, parameters?.categoryId, loadParameters]);

  const save: SaveStage = async (stage, update) => {
    const current = newestDraft.current;
    const stageData =
      typeof update === "function"
        ? update(stageDataOf(current, stage))
        : update;
    const change = { stage, data: stageData } as StageChange;
    show(
      changeStage(current, change, (changed) =>
        stageContextOf(changed, {
          ...newestSources.current,
          // Models of the key before this change say nothing about the new one.
          existingModels:
            newestExisting.current?.key === changed.modelKey
              ? newestExisting.current.models
              : null,
        }),
      ),
    );
    if (!fix) return queue.save(stage, change);
    fixedStages.current.add(stage);
    return true;
  };

  const run: RunOperation = async (key, operation) => {
    const answer = await queue.run(key, (basis) => answerOf(operation(basis)));
    setRuns((count) => count + 1);
    return answer;
  };

  return {
    draft,
    photos,
    context,
    status,
    lock,
    parameters,
    readOnly: readOnlyReason(data, lock),
    problemsOf: (stage: CardStage) => findStageProblems(draft, stage, context),
    save,
    run,
    flush: queue.flush,
    retry: queue.retry,
    /** The message of a refusal, or null when it worked or when the changes before it could not be saved. */
    async setStageDone(stage: DraftStage, done: boolean) {
      const answer = await run(`done:${stage}:${done}`, (basis) =>
        actions.setStageDone({ ...basis, draftId: id, stage, done }),
      );
      return answer && !answer.ok ? answer.message : null;
    },
    /**
     * "Dołącz jako nowy kolor". The answer has the draft to open: another one, or this one, read again by the page
     * because it became new colors of a product.
     */
    joinModel: (target: JoinModel["target"]) =>
      run(`join:${target.kind}:${target.id}`, (basis) =>
        actions.joinModel({ ...basis, draftId: id, target }),
      ),
    /** "Zapisz poprawkę": every stage changed in this window. The caller shows `warnings` too. */
    async saveFix(): Promise<FixAnswer> {
      const { colors } = newestDraft.current;
      const used = newestSources.current.photos.filter(({ id: photoId }) =>
        colors.some(({ photoIds }) => photoIds.includes(photoId)),
      );
      const stages = new Set(fixedStages.current);
      // A replaced photo is saved at once, so after a refresh only the photo itself still tells about it.
      const hasReplaced = used.some(({ versions, versionId }) =>
        versions.some(
          ({ id: version, kind }) =>
            version === versionId && kind === "replaced",
        ),
      );
      if (fix?.startsWith("photos:") || (fix === "all" && hasReplaced))
        stages.add("photos");
      const changes = [...stages].map(
        (stage) =>
          ({
            stage,
            data: stageDataOf(newestDraft.current, stage),
          }) as StageChange,
      );
      if (!fix || changes.length === 0)
        return {
          ok: false,
          reason: "refused",
          message: "Nic się nie zmieniło.",
        };
      const answer = await run(
        // The photos keep their ids when their files change.
        `fix:${fix}:${JSON.stringify([changes, used.map(({ versionId }) => versionId)])}`,
        (basis) =>
          actions.saveFix({ ...basis, draftId: id, field: fix, changes }),
      );
      if (answer?.ok) fixedStages.current.clear();
      return answer;
    },
    /** Something of the correction is only in this window. */
    hasUnsavedFix: () => fixedStages.current.size > 0,
    /** "Odrzuć zmianę". Without an answer it can be tried again; after a refusal there is nothing more to do here. */
    async discardFix(): Promise<{ isAnswered: boolean; refusal?: string }> {
      const result = await actions
        .discardFix({ id, windowId })
        .catch(() => null);
      if (!result)
        return { isAnswered: false, refusal: "Brak połączenia z serwerem." };
      fixedStages.current.clear();
      return {
        isAnswered: true,
        refusal: result.ok ? undefined : result.error.message,
      };
    },
    /** Photos uploaded, replaced or restored in this window, as the action gave them back. */
    updatePhotos(views: DraftPhotoView[]) {
      // At once, because their place in a color is usually saved right after.
      newestSources.current = {
        ...newestSources.current,
        photos: newestPhotos(newestSources.current.photos, views),
      };
      setChangedPhotos((before) => newestPhotos(before, views));
    },
    /** "Spróbuj ponownie" when Allegro did not give the parameters. */
    reloadParameters: () =>
      draft.categoryId ? loadParameters(draft.categoryId) : undefined,
  };
}

const readOnlyReason = (
  { publication }: DraftCardData,
  lock: DraftCardData["lock"],
): ReadOnlyReason | null =>
  lock?.kind === "other" ? "locked" : publicationState(publication);

/** The later write of each photo, whether the page or an action of this window brought it. */
function newestPhotos(
  photos: DraftPhotoView[],
  others: DraftPhotoView[],
): DraftPhotoView[] {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  for (const other of others) {
    const known = byId.get(other.id);
    if (!known || other.updatedAt > known.updatedAt) byId.set(other.id, other);
  }
  return [...byId.values()];
}
