"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRunAction } from "@/hooks/useRunAction";
import { useToast } from "@/hooks/useToast";
import {
  approveImportAction,
  confirmUploadsAction,
  deleteImportAction,
  findExistingModelsAction,
  lockDraftAction,
  saveImportAction,
  unlockDraftAction,
} from "@/modules/drafts/actions";
import { takenAtOf } from "@/modules/drafts/client/exif";
import { cancelUploads, typeOf } from "@/modules/drafts/client/uploads";
import {
  type ExistingModel,
  findImportProblems,
  type ImportProblem,
} from "@/modules/drafts/importRules";
import { modelKey } from "@/modules/drafts/modelKey";
import { addPhotos, removePhotos } from "@/modules/drafts/photoGroups";
import {
  answerOf,
  createSaveQueue,
  type SaveStatus,
} from "@/modules/drafts/saveQueue";
import type { ImportCard } from "@/modules/drafts/schemas";
import type { DraftPhotoView, ImportData } from "@/modules/drafts/types";
import { modelsText, photosText } from "./text";
import {
  dropSession,
  handOver,
  isUploading,
  keepUnsaved,
  NO_PHOTOS,
  type SessionPhotos,
  sendPhotos,
  sessionPhotos,
  subscribe,
  takeHandedOver,
  unsavedOf,
} from "./uploadSession";

/** The pause in typing that starts a save, and the one that asks whether the typed model exists. */
const SAVE_DELAY_MS = 600;
const LOOKUP_DELAY_MS = 500;
const CONFIRM_LIMIT = 100;
const UNDO_STEPS = 100;
const LIST = "/admin-panel/drafts";

/** ready: in Storage. busy: on its way. failed: can be sent again, unless the window has lost the file. */
export type PhotoStatus =
  | { kind: "ready" }
  | { kind: "busy" }
  | { kind: "failed"; message: string; canRetry: boolean };

/** What is known about models with the brand and code of a card. */
export type Lookup =
  | { kind: "loading" }
  | { kind: "failed" }
  | { kind: "found"; models: ExistingModel[] };

export const newId = () => crypto.randomUUID();

/** What the server can take: photos without a document are left out until they have one. */
function savable(
  cards: ImportCard[],
  uploads: SessionPhotos,
): { cards: ImportCard[]; isAll: boolean } {
  const waiting = cards
    .flatMap(({ groups }) => groups.flatMap(({ photoIds }) => photoIds))
    .filter((id) => uploads.get(id)?.isRegistered === false);
  return waiting.length === 0
    ? { cards, isAll: true }
    : { cards: removePhotos(cards, waiting), isAll: false };
}

/**
 * The state of one import: the cards with unsaved changes and their undo, the autosave, the lock, the uploads and what
 * the rules need. A change shows at once; a failed save never takes it back.
 */
export function useImport(data: ImportData) {
  const { id: importId } = data.import;
  const router = useRouter();
  const run = useRunAction();
  const { showToast } = useToast();
  const newestToast = useRef(showToast);
  newestToast.current = showToast;

  const [windowId] = useState(newId);
  const [start] = useState(() => {
    const kept = unsavedOf(importId);
    return kept && kept.revision >= data.import.revision ? kept : data.import;
  });
  const [cards, setCards] = useState(start.cards);
  const [status, setStatus] = useState<SaveStatus>({ kind: "saved" });
  const [lock, setLock] = useState(data.lock);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [approvedCount, setApprovedCount] = useState(0);
  const [isApproving, setApproving] = useState(false);
  const [confirmed, setConfirmed] = useState<DraftPhotoView[]>([]);
  const [isConfirming, setConfirming] = useState(true);
  const [existing, setExisting] = useState<
    Record<string, ExistingModel[] | "failed">
  >({});
  const uploads = useSyncExternalStore(
    subscribe,
    () => sessionPhotos(importId),
    () => NO_PHOTOS,
  );

  // Changes come faster than renders, so the newest values live outside of the state too.
  const newestCards = useRef(start.cards);
  const revision = useRef(start.revision);
  const history = useRef<ImportCard[][]>([]);
  const typing = useRef("");
  const queued = useRef(JSON.stringify(data.import.cards));
  const newestStatus = useRef<SaveStatus["kind"]>("saved");
  const hasSaved = useRef(false);
  const isOpen = useRef(false);

  const [queue] = useState(() =>
    createSaveQueue<ImportCard[], { revision: number }>({
      revision: start.revision,
      windowId,
      delayMs: SAVE_DELAY_MS,
      send: (change, basis) =>
        answerOf(saveImportAction({ ...basis, importId, cards: change })),
      onStatus: (next) => {
        newestStatus.current = next.kind;
        setStatus(next);
      },
      onSaved: (saved) => {
        hasSaved.current = true;
        revision.current = saved.revision;
        const kept = unsavedOf(importId);
        if (kept) keepUnsaved(importId, { ...kept, revision: saved.revision });
      },
    }),
  );

  const isViewOnly = lock?.kind === "other" || status.kind === "conflict";
  // A change made while the server approves would be saved over its answer.
  const isReadOnly = isViewOnly || isApproving;
  const newestReadOnly = useRef(isReadOnly);
  newestReadOnly.current = isReadOnly;

  const show = (next: ImportCard[]) => {
    newestCards.current = next;
    setCards(next);
  };

  /** A change that can be undone. Changes with the same `key`, e.g. typing in one field, are one step. */
  const change = (
    update: (current: ImportCard[]) => ImportCard[],
    key = "",
  ) => {
    if (newestReadOnly.current) return;
    const before = newestCards.current;
    if (!key || key !== typing.current)
      history.current = [...history.current.slice(1 - UNDO_STEPS), before];
    typing.current = key;
    show(update(before));
  };

  const undo = () => {
    const previous = history.current.at(-1);
    if (!previous || newestReadOnly.current) return;
    history.current = history.current.slice(0, -1);
    typing.current = "";
    show(previous);
  };

  useEffect(() => {
    if (newestReadOnly.current) return;
    const next = savable(cards, uploads);
    keepUnsaved(
      importId,
      next.isAll ? null : { revision: revision.current, cards },
    );
    const json = JSON.stringify(next.cards);
    if (json === queued.current) return;
    queued.current = json;
    void queue.save("cards", next.cards);
  }, [cards, uploads, importId, queue]);

  // The page read a newer import, e.g. after "Wstecz".
  useEffect(() => {
    if (data.import.revision <= revision.current) return;
    if (!queue.reset(data.import.revision)) return;
    revision.current = data.import.revision;
    queued.current = JSON.stringify(data.import.cards);
    history.current = [];
    newestCards.current = data.import.cards;
    setCards(data.import.cards);
  }, [data.import, queue]);

  useEffect(() => {
    isOpen.current = true;
    lockDraftAction({ id: importId, windowId })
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
        // Uploads still need the lock, and after a failure the person comes back. It ends by itself.
        if (isSaved && !isUploading(importId))
          await unlockDraftAction({ id: importId, windowId }).catch(() => {});
        else if (newestStatus.current === "failed")
          newestToast.current(
            "Nie zapisano ostatniej zmiany w imporcie. Otwórz go i sprawdź dane.",
            "error",
          );
        if (hasSaved.current) router.refresh();
      });
    };
  }, [importId, windowId, queue, router]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (queue.hasUnsaved() && status.kind !== "conflict")
        event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [queue, status.kind]);

  // A confirmation can get lost, e.g. with a reload. What has its files is ready; the rest was not sent.
  useEffect(() => {
    if (data.lock?.kind === "other") return;
    const unconfirmed = data.photos
      .filter(
        ({ id, state }) =>
          state === "uploading" && !sessionPhotos(importId).has(id),
      )
      .map(({ id }) => id);
    const confirm = async () => {
      for (let at = 0; at < unconfirmed.length; at += CONFIRM_LIMIT) {
        const result = await confirmUploadsAction({
          photoIds: unconfirmed.slice(at, at + CONFIRM_LIMIT),
        }).catch(() => null);
        if (result?.ok)
          setConfirmed((before) => [...before, ...result.data.photos]);
      }
      setConfirming(false);
    };
    void confirm();
  }, []);

  const addFiles = async (files: File[]) => {
    if (newestReadOnly.current) return;
    const accepted = files.filter((file) => typeof typeOf(file) === "string");
    const refused = files.filter((file) => !accepted.includes(file));
    if (refused.length > 0)
      setSkipped((before) => [...before, ...refused.map(({ name }) => name)]);
    if (accepted.length === 0) return;
    const shots = await Promise.all(
      // Shots of the same second stay in the order of their names.
      accepted
        .sort((a, b) => a.name.localeCompare(b.name, "pl", { numeric: true }))
        .map(async (file) => ({
          id: newId(),
          file,
          takenAt: await takenAtOf(file),
        })),
    );
    // Left meanwhile: the next screen of this import takes them.
    if (!isOpen.current) return handOver(importId, accepted);
    sendPhotos(importId, shots);
    change((current) => addPhotos(current, shots, newId));
  };

  useEffect(() => {
    const files = takeHandedOver(importId);
    if (files.length > 0) void addFiles(files);
  }, [importId]);

  const photos = useMemo(() => {
    const byId = new Map(data.photos.map((photo) => [photo.id, photo]));
    const newer = [...confirmed];
    for (const { state } of uploads.values())
      if (state?.kind === "done") newer.push(state.photo);
    for (const photo of newer) {
      const known = byId.get(photo.id);
      if (!known || photo.updatedAt >= known.updatedAt)
        byId.set(photo.id, photo);
    }
    return byId;
  }, [data.photos, confirmed, uploads]);

  const statusOf = (photoId: string): PhotoStatus => {
    const photo = photos.get(photoId);
    if (photo && photo.state !== "uploading") return { kind: "ready" };
    const upload = uploads.get(photoId);
    if (upload?.state?.kind === "failed")
      return {
        kind: "failed",
        message: upload.state.message,
        canRetry: true,
      };
    // Not sent by this window: asked about after opening, or somebody else is sending it now.
    if (upload || (photo && (isConfirming || lock?.kind === "other")))
      return { kind: "busy" };
    return {
      kind: "failed",
      message: "Usuń zdjęcie i dodaj plik jeszcze raz.",
      canRetry: false,
    };
  };

  const takenAt = (photoId: string): string | undefined =>
    photos.get(photoId)?.takenAt ?? uploads.get(photoId)?.takenAt;

  /** The order of the shots, for photos that come together in one color. */
  const rank = (photoId: string): number =>
    Date.parse(takenAt(photoId) ?? "") || 0;

  const retry = (photoId: string) => {
    const upload = uploads.get(photoId);
    if (upload && !newestReadOnly.current) sendPhotos(importId, [upload]);
  };

  const remove = (photoIds: string[]) => {
    change((current) => removePhotos(current, photoIds));
    const step = history.current;
    showToast(
      `Usunięto ${photosText(photoIds.length)}.`,
      "default",
      undefined,
      {
        label: "Cofnij",
        // The toast outlives the step: later it would take back something else.
        onClick: () =>
          isOpen.current && history.current === step
            ? undo()
            : showToast(
                "Nie cofnięto usunięcia, bo import zmienił się później albo został zamknięty.",
                "error",
              ),
      },
    );
  };

  // ---------- Existing models ----------

  const keyOf = (card: ImportCard) =>
    modelKey(card.brand, card.manufacturerCode);
  const unknown = cards.filter((card) => {
    const key = keyOf(card);
    return key !== null && !existing[key];
  });
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const card of unknown) {
        const key = keyOf(card);
        if (!key || asked.current.has(key)) continue;
        asked.current.add(key);
        void findExistingModelsAction({
          brand: card.brand,
          manufacturerCode: card.manufacturerCode,
        })
          .catch(() => null)
          .then((result) => {
            asked.current.delete(key);
            setExisting((before) => ({
              ...before,
              [key]: result?.ok ? result.data : "failed",
            }));
          });
      }
    }, LOOKUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [unknown.map(keyOf).join("\n")]);

  const lookupOf = (card: ImportCard): Lookup => {
    const key = keyOf(card);
    if (key === null) return { kind: "found", models: [] };
    const models = existing[key];
    if (!models) return { kind: "loading" };
    return models === "failed" ? { kind: "failed" } : { kind: "found", models };
  };

  const retryLookup = (card: ImportCard) =>
    setExisting(({ [keyOf(card) ?? ""]: _, ...rest }) => rest);

  /** What stops the card from being approved, in the words of the window. */
  const problemsOf = (card: ImportCard): ImportProblem[] => {
    const lookup = lookupOf(card);
    const problems = findImportProblems(card, {
      photos: Object.fromEntries(photos),
      existing: lookup.kind === "found" ? lookup.models : [],
      cards,
    });
    const hasFailedPhoto = card.groups.some(({ photoIds }) =>
      photoIds.some((id) => statusOf(id).kind === "failed"),
    );
    const shown = problems.map((problem) => {
      const index = card.groups.findIndex(({ id }) => id === problem.groupId);
      if (problem.message === "kolor" && card.groups.length > 1)
        return { ...problem, message: `kolor w prostokącie ${index + 1}` };
      if (hasFailedPhoto && problem.message === "zdjęcia się wgrywają")
        return { ...problem, message: "niewgrane zdjęcie" };
      return problem;
    });
    if (lookup.kind === "found") return shown;
    // Until the answer is here nobody knows whether a decision is needed.
    return [
      ...shown.filter(({ field }) => field !== "decision"),
      {
        field: "decision",
        message:
          lookup.kind === "loading"
            ? "sprawdzam, czy model już istnieje"
            : "nie udało się sprawdzić, czy model istnieje",
      },
    ];
  };

  // ---------- Approving and deleting ----------

  const approve = async (cardIds: string[]) => {
    setApproving(true);
    const answer = await queue.run(
      `approve:${cardIds.join()}`,
      async (basis) => {
        const result = await answerOf(
          approveImportAction({ ...basis, importId, cardIds }),
        );
        if (!result.ok) return result;
        return {
          ok: true,
          data: {
            ...result.data,
            // Without an import there is nothing to save any more.
            revision: result.data.import?.revision ?? basis.revision,
          },
        };
      },
    );
    setApproving(false);
    // Null: the changes before could not be saved, and the screen says so.
    if (!answer) return;
    if (!answer.ok) {
      showToast(answer.message, "error");
      // A model may have appeared meanwhile.
      setExisting({});
      return;
    }
    const rest = newestCards.current.filter(({ id }) => !cardIds.includes(id));
    history.current = [];
    typing.current = "";
    queued.current = JSON.stringify(savable(rest, uploads).cards);
    show(rest);
    // The approved models exist now, so what was found for the others is old.
    setExisting({});
    if (answer.data.import) {
      setApprovedCount((count) => count + cardIds.length);
      return;
    }
    dropSession(importId);
    showToast(
      `Zatwierdzono ${modelsText(cardIds.length)}. Import jest zakończony.`,
      "success",
    );
    router.replace(LIST);
  };

  const deleteImport = async () => {
    cancelUploads([...uploads.keys()]);
    // Nothing may be on its way when the import goes.
    await queue.flush();
    if (!(await run(deleteImportAction({ importId })))) return;
    dropSession(importId);
    router.replace(LIST);
  };

  return {
    cards,
    photos,
    uploads,
    status,
    lock,
    isViewOnly,
    isReadOnly,
    skipped,
    approvedCount,
    isApproving,
    canUndo: history.current.length > 0,
    change,
    undo,
    rank,
    takenAt,
    statusOf,
    retry,
    remove,
    addFiles,
    hideSkipped: () => setSkipped([]),
    retrySave: queue.retry,
    lookupOf,
    retryLookup,
    problemsOf,
    approve,
    deleteImport,
  };
}

export type ImportState = ReturnType<typeof useImport>;
