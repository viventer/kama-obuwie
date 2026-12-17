"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { useToast } from "@/hooks/useToast";
import { MIN_FETCH_GAP_MS } from "@/modules/background-actions/components/indicator/logic";
import {
  BackgroundActionsContext,
  useActionsPageOpen,
} from "@/modules/background-actions/hooks/useBackgroundActions";
import type { CutoutPhoto } from "@/modules/drafts/action-schemas";
import {
  restoreCutoutAction,
  retryCutoutAction,
} from "@/modules/drafts/actions";
import {
  CUTOUT_ACTION_TYPE,
  type CutoutDisplayState,
  cutoutActionId,
  cutoutDisplayState,
} from "@/modules/drafts/cutoutState";
import type { DraftPhotoView } from "@/modules/drafts/types";
import type { ActionResult } from "@/server/action";

/** The poll reads within its gap after it is asked. Only then does a missing item of a photo mean something. */
const ITEM_WAIT_MS = MIN_FETCH_GAP_MS + 5_000;

/** After this long the poll has surely shown the item of an upload or a retry, so a missing one needs no waiting. */
const SETTLED_MS = 60_000;

/** True on the page of fixed data: no action is called, and a processing photo stays processing. */
export const CutoutDemoContext = createContext(false);

type Cutouts = {
  stateOf(photo: DraftPhotoView): CutoutDisplayState;
  /** Photos whose "Ponów" or "Przywróć" is on its way. */
  busy: ReadonlySet<string>;
  /** `beforeShow` runs before the new state is drawn, while the clicked button still exists, to move the focus. */
  retry(photoId: string, beforeShow: () => void): void;
  restore(photoId: string, beforeShow: () => void): void;
};

const CutoutContext = createContext<Cutouts | null>(null);

export function useCutouts(): Cutouts {
  const cutouts = useContext(CutoutContext);
  if (!cutouts) throw new Error("useCutouts needs CutoutProvider above it");
  return cutouts;
}

/** A page that shows the result of these actions itself gets no message when they end. */
export function useCutoutPageOpen(actionIds: string[]): void {
  useActionsPageOpen({
    shows: ({ type, id }) =>
      type === CUTOUT_ACTION_TYPE && actionIds.includes(id),
  });
}

const NOT_HERE = async (): Promise<ActionResult<DraftPhotoView>> => ({
  ok: false,
  error: { code: "INVALID", message: "Na stronie testowej to nie działa." },
});

/**
 * The state of the cutout of the photos of one opened model, for every stage of its card. It takes the running items
 * from the poll of the panel and reads the page again when one of its photos has a result.
 */
export default function CutoutProvider({
  draftId,
  photos,
  updatePhotos,
  children,
}: {
  draftId: string;
  photos: DraftPhotoView[];
  updatePhotos(photos: DraftPhotoView[]): void;
  children: React.ReactNode;
}) {
  const isDemo = useContext(CutoutDemoContext);
  const actions = useContext(BackgroundActionsContext);
  const { showToast } = useToast();
  useCutoutPageOpen([
    cutoutActionId({ draftId }),
    ...photos.map(cutoutActionId),
  ]);
  const activeItems = useActiveItems(photos, !isDemo);

  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  // A double click comes before the state is drawn.
  const running = useRef(new Set<string>());
  const act = async (
    action: (input: CutoutPhoto) => Promise<ActionResult<DraftPhotoView>>,
    photoId: string,
    beforeShow: () => void,
  ) => {
    if (running.current.has(photoId)) return;
    running.current.add(photoId);
    setBusy(new Set(running.current));
    const result = await (isDemo ? NOT_HERE() : action({ photoId })).catch(
      () => null,
    );
    running.current.delete(photoId);
    setBusy(new Set(running.current));
    if (!result?.ok)
      return showToast(
        result?.error.message ?? "Brak połączenia z serwerem.",
        "error",
      );
    beforeShow();
    updatePhotos([result.data]);
    actions?.refresh();
  };

  return (
    <CutoutContext
      value={{
        stateOf: (photo) => cutoutDisplayState(photo, activeItems),
        busy,
        retry: (photoId, beforeShow) =>
          void act(retryCutoutAction, photoId, beforeShow),
        restore: (photoId, beforeShow) =>
          void act(restoreCutoutAction, photoId, beforeShow),
      }}
    >
      {children}
    </CutoutContext>
  );
}

const ACTIVE_STATES = new Set(["waiting", "running", "retrying"]);

/**
 * Photo id → action, for `cutoutDisplayState`. Besides the items that the poll shows, it holds the photos whose state is
 * not known yet: just uploaded or retried, so the poll has not shown their item, or finished while the card still has
 * the old document. An error shows only when the page, read again, and the poll agree.
 */
function useActiveItems(
  photos: DraftPhotoView[],
  watches: boolean,
): Record<string, string> {
  const actions = useContext(BackgroundActionsContext);
  const router = useRouter();
  const [isReading, startReading] = useTransition();
  /** Versions of photos whose item was seen running. */
  const seen = useRef(new Set<string>());
  /** Versions of photos that the page was read for. */
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(new Set());
  const asked = useRef<string[]>([]);

  const active: Record<string, string> = {};
  for (const action of actions?.data?.actions ?? []) {
    if (action.type !== CUTOUT_ACTION_TYPE) continue;
    for (const item of actions?.data?.items?.[action.id] ?? [])
      if (ACTIVE_STATES.has(item.state)) active[item.key] = action.id;
  }

  const running: string[] = [];
  const finished: string[] = [];
  const unseen: string[] = [];
  for (const photo of photos) {
    // A replaced photo is ready, and its cutout still brings "Przywróć".
    if (
      photo.ai ||
      photo.state === "uploading" ||
      photo.versions.some(({ kind }) => kind === "cutout")
    )
      continue;
    // A retry or a result writes the photo again, so it starts anew.
    const version = `${photo.id} ${photo.updatedAt}`;
    if (active[photo.id]) {
      running.push(version);
      continue;
    }
    if (confirmed.has(version)) continue;
    if (seen.current.has(version)) finished.push(version);
    else if (photo.state === "processing") unseen.push(version);
    else continue;
    active[photo.id] = cutoutActionId(photo);
  }

  const runningList = running.join();
  const finishedList = finished.join();
  const unseenList = unseen.join();
  // Not while the read fails or before the first one that has the items. With nothing running or failed it has none.
  const isKnown =
    !actions?.error &&
    actions?.data !== undefined &&
    (actions.data.items !== undefined ||
      !actions.data.actions.some(
        ({ state }) => state === "running" || state === "failed",
      ));
  useEffect(() => {
    for (const version of running) seen.current.add(version);
    // It runs again, e.g. started in "Akcje w tle", so its end needs a new read.
    if (running.some((version) => confirmed.has(version)))
      setConfirmed(
        (before) =>
          new Set([...before].filter((version) => !running.includes(version))),
      );
    if (isReading) return;
    if (asked.current.length > 0) {
      // The page was read for these: what it shows now is their state.
      const answered = asked.current;
      asked.current = [];
      for (const version of answered) seen.current.delete(version);
      setConfirmed((before) => new Set([...before, ...answered]));
      return;
    }
    if (!watches || !isKnown) return;
    const read = (versions: string[]) => {
      asked.current = versions;
      startReading(() => router.refresh());
    };
    if (finished.length > 0) return read(finished);
    if (unseen.length === 0) return;
    // E.g. skipped by "Zatrzymaj" before this card was opened.
    const settled = photos
      .filter(
        ({ updatedAt }) => Date.now() - Date.parse(updatedAt) > SETTLED_MS,
      )
      .map(({ id, updatedAt }) => `${id} ${updatedAt}`)
      .filter((version) => unseen.includes(version));
    if (settled.length > 0) return read(settled);
    actions?.refresh();
    // Also the end of an item that started and finished between two reads of the poll.
    const timer = setTimeout(() => read(unseen), ITEM_WAIT_MS);
    return () => clearTimeout(timer);
  }, [
    runningList,
    finishedList,
    unseenList,
    confirmed,
    isReading,
    isKnown,
    watches,
  ]);

  return active;
}
