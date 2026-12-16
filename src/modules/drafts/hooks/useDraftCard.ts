"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { answerOf, createSaveQueue, type SaveStatus } from "../saveQueue";
import type {
  CardStage,
  DraftStage,
  ProductDraftWithId,
  StageChange,
  StageData,
} from "../schemas";
import {
  findStageProblems,
  type StageContext,
  type StageField,
  stageContextOf,
} from "../stages";
import { changeStage, stageDataOf } from "../transitions";
import type {
  DraftCardActions,
  DraftCardData,
  DraftPhotoView,
  SavedDraft,
} from "../types";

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

export type ReadOnlyReason = "locked" | "publishing" | "published";

/**
 * The state of one opened model: the draft with unsaved changes, its autosave, its lock and what the rules of the
 * stages need. A change shows at once; a failed save never takes it back (K8). With `fix`, the correction of one field
 * after a publication, nothing is saved until `saveFix`.
 */
export function useDraftCard(
  data: DraftCardData,
  actions: DraftCardActions,
  fix: StageField | null,
) {
  const router = useRouter();
  const [draft, setDraft] = useState(data.draft);
  const [status, setStatus] = useState<SaveStatus>({ kind: "saved" });
  const [lock, setLock] = useState(data.lock);
  const [added, setAdded] = useState<DraftPhotoView[]>([]);
  const [parameters, setParameters] = useState(data.parameters);
  // Changes come faster than renders, so the newest values live outside of the state too.
  const newestDraft = useRef(data.draft);
  const newestContext = useRef<StageContext>(null);
  const hasSaved = useRef(false);

  const show = useCallback((next: ProductDraftWithId) => {
    newestDraft.current = next;
    setDraft(next);
  }, []);

  const [queue] = useState(() =>
    createSaveQueue<StageChange, SavedDraft>({
      revision: data.draft.revision,
      delayMs: SAVE_DELAY_MS,
      send: (change, revision) =>
        answerOf(
          actions.saveStage({ draftId: data.draft.id, revision, change }),
        ),
      onStatus: setStatus,
      onSaved: (saved, isLast) => {
        hasSaved.current = true;
        const { revision, doneStages, colorsToCheck, descriptionBasis } = saved;
        show({
          ...newestDraft.current,
          revision,
          // Newer changes may already have taken a "Gotowe" back here.
          ...(isLast ? { doneStages, colorsToCheck, descriptionBasis } : {}),
        });
      },
    }),
  );

  const photos = useMemo(() => {
    const known = new Set(data.photos.map(({ id }) => id));
    return [...data.photos, ...added.filter(({ id }) => !known.has(id))];
  }, [data.photos, added]);

  const { sizingTables } = data.lists;
  const context = useMemo(
    () => stageContextOf(draft, { photos, sizingTables, parameters }),
    [draft, photos, sizingTables, parameters],
  );
  newestContext.current = context;

  // The page read the draft again, e.g. after a color joined it or after another action.
  useEffect(() => {
    if (queue.reset(data.draft.revision)) show(data.draft);
  }, [data.draft, queue, show]);

  const { id } = data.draft;
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    actions
      .lock({ id })
      .then((result) => {
        if (isOpen.current && result.ok) setLock(result.data);
      })
      // The first save takes the lock as well, or says who has it.
      .catch(() => {});
    return () => {
      isOpen.current = false;
      void queue.flush().then(async () => {
        // Opened again meanwhile, e.g. by the strict mode of React.
        if (isOpen.current) return;
        await actions.unlock({ id }).catch(() => {});
        // "Wstecz" would show the draft as it was before the saves.
        if (hasSaved.current) router.refresh();
      });
    };
  }, [id, actions, queue, router]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (queue.hasUnsaved() && status.kind !== "conflict")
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
    if (newestContext.current)
      show(changeStage(current, change, newestContext.current));
    return fix ? true : queue.save(stage, change);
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
    flush: queue.flush,
    retry: queue.retry,
    /** The message of a refusal, or null when it worked or when the changes before it could not be saved. */
    async setStageDone(stage: DraftStage, done: boolean) {
      const answer = await queue.run((revision) =>
        answerOf(actions.setStageDone({ draftId: id, revision, stage, done })),
      );
      return answer && !answer.ok ? answer.message : null;
    },
    /** Saves the correction of `fix`, made in the given stage. Returns the message of a refusal, or null. */
    async saveFix(stage: CardStage) {
      if (!fix) return null;
      const change = {
        stage,
        data: stageDataOf(newestDraft.current, stage),
      } as StageChange;
      const answer = await queue.run((revision) =>
        answerOf(
          actions.saveFix({ draftId: id, revision, field: fix, change }),
        ),
      );
      return answer && !answer.ok ? answer.message : null;
    },
    /** Photos uploaded in this window. The next read of the page brings them with the others. */
    addPhotos: (views: DraftPhotoView[]) =>
      setAdded((before) => {
        const ids = new Set(views.map((view) => view.id));
        return [...before.filter((photo) => !ids.has(photo.id)), ...views];
      }),
    /** "Spróbuj ponownie" when Allegro did not give the parameters. */
    reloadParameters: () =>
      draft.categoryId ? loadParameters(draft.categoryId) : undefined,
  };
}

function readOnlyReason(
  { publication }: DraftCardData,
  lock: DraftCardData["lock"],
): ReadOnlyReason | null {
  if (lock?.kind === "other") return "locked";
  if (publication?.action?.state === "running") return "publishing";
  return publication && publication.publishedOffers > 0 ? "published" : null;
}
