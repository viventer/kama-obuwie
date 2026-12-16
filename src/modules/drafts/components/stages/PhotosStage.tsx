"use client";

import {
  type CollisionDetection,
  closestCenter,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { variantName } from "@/modules/drafts/colors";
import { missingPhotoNumbers } from "@/modules/drafts/description";
import type { AiPhoto, StageData } from "@/modules/drafts/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import { openModel } from "../card/openModels";
import ColorCard from "./photos/ColorCard";
import {
  addInBatchOrder,
  colorOf,
  type PhotoColors,
  placePhoto,
  removePhoto,
  usesNumbersAfter,
} from "./photos/order";
import PhotoDialog from "./photos/PhotoDialog";
import PhotoTile, { TILE, UploadOverlay } from "./photos/PhotoTile";
import {
  dropUpload,
  send,
  setPlacer,
  type Upload,
  useUploads,
} from "./photos/uploadStore";
import PhotoAi from "./photos-ai/PhotoAi";
import type { StageProps } from "./types";

const UNDO_MS = 6000;

/** A photo under the pointer wins over its color, so it can be dropped between two photos. */
const collision: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  if (within.length === 0) return closestCenter(args);
  const photos = within.filter(({ id }) => !String(id).startsWith("color:"));
  return photos.length > 0 ? photos : within;
};

const formatOf = async (file: File): Promise<AiPhoto["format"]> => {
  const image = await createImageBitmap(file).catch(() => null);
  // A file that is not a picture is refused by the upload.
  if (!image) return "square";
  const format = image.height > image.width ? "portrait" : "square";
  image.close();
  return format;
};

export default function PhotosStage(props: StageProps<"photos">) {
  const {
    draft,
    photos,
    disabled,
    only,
    save,
    updatePhotos,
    setHint,
    run,
    actions,
  } = props;
  const { showToast } = useToast();
  const { showDialog } = useConfirmDialog();
  const uploads = useUploads(draft.id);
  const [openId, setOpenId] = useState<string>();
  /** Uploads that are being put into the draft right now. */
  const placing = useRef(new Set<string>());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const isLocked = (colorId: string) =>
    isFieldDisabled(props, `photos:${colorId}`);
  const nameOf = (colorId: string) => {
    const color = draft.colors.find(({ id }) => id === colorId);
    return (color && variantName(color)) || "kolor bez nazwy";
  };
  const change = (next: (colors: PhotoColors) => PhotoColors) =>
    save((current: StageData<"photos">) => ({ colors: next(current.colors) }));
  /** An undo can come after the card was closed, so say when nothing was saved. */
  const undo = (next: (colors: PhotoColors) => PhotoColors) => ({
    label: "Cofnij",
    onClick: () =>
      void change(next).then((isSaved) => {
        if (!isSaved)
          showToast(
            "Nie zapisano cofnięcia. Otwórz model i sprawdź zdjęcia.",
            "error",
          );
      }),
  });

  // An arrived file joins the draft. The card saves also while another stage is shown.
  const place = async (upload: Upload) => {
    const { id, photoId, colorId, batch, ai, replaces, state } = upload;
    if (state.kind !== "done" || placing.current.has(id)) return;
    placing.current.add(id);
    updatePhotos([state.photo]);
    let replaced: Array<{ photoId: string; index: number }> = [];
    let isSaved = true;
    if (replaces) {
      // A correction after a publication sends the stages that changed.
      if (only) isSaved = await save((current) => current);
    } else {
      isSaved = await change((colors) => {
        if (colorOf(colors, photoId)) return colors;
        if (!ai) return addInBatchOrder(colors, photoId, colorId, batch);
        // A ready AI photo takes the place of the earlier one of its kind.
        const before =
          colors.find((color) => color.id === colorId)?.photoIds ?? [];
        replaced = before.flatMap((other, index) =>
          photos[other]?.ai?.kind === ai.kind
            ? [{ photoId: other, index }]
            : [],
        );
        const without = replaced.reduce(
          (next, other) => removePhoto(next, other.photoId),
          colors,
        );
        return placePhoto(
          without,
          photoId,
          colorId,
          ai.kind === "thumb" ? 0 : before.length,
        );
      });
    }
    placing.current.delete(id);
    if (isSaved) dropUpload(draft.id, id);
    if (replaced.length > 0)
      showToast(
        "Zastąpiono poprzednie zdjęcie AI.",
        "default",
        UNDO_MS,
        undo((colors) =>
          replaced.reduce(
            (next, other) =>
              placePhoto(next, other.photoId, colorId, other.index),
            removePhoto(colors, photoId),
          ),
        ),
      );
  };

  const newest = useRef({ place, uploads });
  newest.current = { place, uploads };
  useEffect(() => {
    const placer = (upload: Upload) => void newest.current.place(upload);
    setPlacer(draft.id, placer);
    // Those that arrived when nothing could place them.
    for (const upload of newest.current.uploads) placer(upload);
  }, [draft.id]);

  // A file dropped beside a color must not open in place of the panel.
  useEffect(() => {
    const keep = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files")) event.preventDefault();
    };
    window.addEventListener("dragover", keep);
    window.addEventListener("drop", keep);
    return () => {
      window.removeEventListener("dragover", keep);
      window.removeEventListener("drop", keep);
    };
  }, []);

  const sending = uploads.filter(
    ({ state }) => state.kind !== "done" && state.kind !== "failed",
  ).length;
  useEffect(() => {
    setHint(sending ? `Wgrywam zdjęcia: ${sending}.` : null);
  }, [sending, setHint]);

  const add = (colorId: string, files: File[], ai?: AiPhoto) => {
    const batch = files.map(() => crypto.randomUUID());
    send(
      draft.id,
      files.map((file, index) => ({
        id: batch[index],
        photoId: batch[index],
        replaces: false,
        colorId,
        file,
        ai,
        batch,
      })),
    );
  };

  const replace = (colorId: string, photoId: string, file: File) =>
    send(draft.id, [
      {
        id: crypto.randomUUID(),
        photoId,
        replaces: true,
        colorId,
        file,
        batch: [],
      },
    ]);

  /** What the move of photos does to the description, which points at them by number. */
  const noteAbout = (next: PhotoColors, from: number) => {
    const lacks = draft.colors.some((color) => {
      const after =
        next.find(({ id }) => id === color.id)?.photoIds.length ?? 0;
      return (
        missingPhotoNumbers(draft.description, after).length >
        missingPhotoNumbers(draft.description, color.photoIds.length).length
      );
    });
    if (lacks) return " Opis wymaga poprawki, bo brakuje w nim zdjęcia.";
    return usesNumbersAfter(draft, from)
      ? " Sprawdź opis, bo numery zdjęć się przesunęły."
      : "";
  };

  const drop = (colorId: string, photoId: string, to?: string) => {
    const color = draft.colors.find(({ id }) => id === colorId);
    if (!color) return;
    const index = color.photoIds.indexOf(photoId);
    const move = (colors: PhotoColors) =>
      to
        ? placePhoto(colors, photoId, to, Number.MAX_SAFE_INTEGER)
        : removePhoto(colors, photoId);
    const note = noteAbout(move(draft.colors), index);
    setOpenId(undefined);
    for (const upload of uploads.filter((other) => other.photoId === photoId))
      dropUpload(draft.id, upload.id);
    void change(move);
    showToast(
      (to
        ? `Przeniesiono zdjęcie do koloru ${nameOf(to)}.`
        : "Usunięto zdjęcie.") + note,
      "default",
      UNDO_MS,
      undo((colors) => placePhoto(colors, photoId, colorId, index)),
    );
  };

  const reorder = (colorId: string, photoId: string, index: number) => {
    void change((colors) => placePhoto(colors, photoId, colorId, index));
    const color = draft.colors.find(({ id }) => id === colorId);
    const first = Math.min(color?.photoIds.indexOf(photoId) ?? 0, index);
    if (usesNumbersAfter(draft, first))
      showToast("Opis używa numerów zdjęć. Sprawdź, czy w opisie są właściwe.");
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || over.id === active.id) return;
    const photoId = String(active.id);
    const from = colorOf(draft.colors, photoId);
    const overId = String(over.id);
    const to = overId.startsWith("color:")
      ? draft.colors.find(({ id }) => `color:${id}` === overId)
      : colorOf(draft.colors, overId);
    if (!from || !to || isLocked(from.id) || isLocked(to.id)) return;
    const index = overId.startsWith("color:")
      ? to.photoIds.length
      : to.photoIds.indexOf(overId);
    if (from.id === to.id)
      return reorder(to.id, photoId, Math.min(index, to.photoIds.length - 1));
    const move = (colors: PhotoColors) =>
      placePhoto(colors, photoId, to.id, index);
    const fromIndex = from.photoIds.indexOf(photoId);
    const note = noteAbout(move(draft.colors), Math.min(fromIndex, index));
    void change(move);
    showToast(
      `Przeniesiono zdjęcie do koloru ${nameOf(to.id)}.${note}`,
      "default",
      UNDO_MS,
      undo((colors) => placePhoto(colors, photoId, from.id, fromIndex)),
    );
  };

  const postpone = (colorId: string) =>
    showDialog({
      message: `Odłożyć kolor ${nameOf(colorId)}?`,
      description:
        "Trafi do osobnej wersji roboczej razem ze zdjęciami. Wystawisz go dopiero po wystawieniu tego modelu.",
      confirmText: "Odłóż kolor",
      cancelText: "Anuluj",
      onConfirm: async () => {
        const answer = await run(`postpone:${colorId}`, (basis) =>
          actions.postponeColor({ ...basis, draftId: draft.id, colorId }),
        );
        // Without an answer the card already says why.
        if (!answer) return;
        if (!answer.ok) return showToast(answer.message, "error");
        openModel(answer.data.newDraftId);
        showToast(`Odłożono kolor ${nameOf(colorId)}.`, "success", UNDO_MS, {
          label: "Otwórz",
          onClick: () =>
            window.location.assign(
              `/admin-panel/drafts/${answer.data.newDraftId}`,
            ),
        });
      },
    });

  const flat = draft.colors.flatMap((color) =>
    color.photoIds.map((photoId) => ({ colorId: color.id, photoId })),
  );
  const at = flat.findIndex(({ photoId }) => photoId === openId);
  const shown = at === -1 ? undefined : flat[at];
  const shownColor = draft.colors.find(({ id }) => id === shown?.colorId);

  const overlayOf = (upload: Upload | undefined) =>
    upload && (
      <UploadOverlay
        upload={upload}
        onRetry={() => send(draft.id, [upload])}
        onDrop={() => dropUpload(draft.id, upload.id)}
      />
    );
  const replacing = (photoId: string) =>
    uploads.findLast(
      (upload) =>
        upload.replaces &&
        upload.photoId === photoId &&
        upload.state.kind !== "done",
    );

  const withAiThumb = draft.colors.filter((color) =>
    color.photoIds.some((id) => photos[id]?.ai?.kind === "thumb"),
  );

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Pierwsze zdjęcie to miniatura. Kliknij zdjęcie, żeby sprawdzić wycięcie.
        Przeciągnij, żeby zmienić kolejność
        {draft.colors.length > 1 ? " albo kolor" : ""}.
      </p>
      {withAiThumb.length > 0 && withAiThumb.length < draft.colors.length && (
        <Alert>
          <TriangleAlert aria-hidden />
          Miniaturkę AI ma tylko: {withAiThumb.map(variantName).join(", ")}.
          Numery zdjęć w opisie oznaczą przez to inne ujęcia w różnych kolorach.
        </Alert>
      )}
      <DndContext
        id="draft-photos"
        sensors={sensors}
        collisionDetection={collision}
        onDragEnd={onDragEnd}
      >
        {draft.colors.map((color) => {
          const locked = isLocked(color.id);
          const name = nameOf(color.id);
          const arriving = uploads.filter(
            (upload) =>
              !upload.replaces &&
              upload.colorId === color.id &&
              !color.photoIds.includes(upload.photoId),
          );
          return (
            <ColorCard
              key={color.id}
              colorId={color.id}
              name={name}
              photoIds={color.photoIds}
              isNew={draft.colorsToCheck.photos?.includes(color.id) ?? false}
              locked={locked}
              postpone={
                draft.colors.length > 1 &&
                !only &&
                !disabled && (
                  <Button
                    size="sm"
                    variant="ghost"
                    // Its files would arrive in a draft that no longer has the color.
                    disabled={arriving.length > 0}
                    title={`Odłóż ${name} do osobnej wersji roboczej`}
                    onClick={() => postpone(color.id)}
                  >
                    Odłóż kolor
                  </Button>
                )
              }
              onAdd={(files) => add(color.id, files)}
              onAddReady={async (file, kind) =>
                add(color.id, [file], { kind, format: await formatOf(file) })
              }
              aiSlot={<PhotoAi {...props} color={color} />}
            >
              {color.photoIds.map((id, index) =>
                photos[id] ? (
                  <PhotoTile
                    key={id}
                    photo={photos[id]}
                    colorName={name}
                    number={index + 1}
                    isLast={index === color.photoIds.length - 1}
                    locked={locked}
                    onOpen={() => setOpenId(id)}
                    onRemove={() => drop(color.id, id)}
                    onShift={(by) => reorder(color.id, id, index + by)}
                    overlay={overlayOf(replacing(id))}
                  />
                ) : null,
              )}
              {arriving.map((upload) => (
                <li key={upload.id} className={TILE}>
                  {overlayOf(upload)}
                </li>
              ))}
            </ColorCard>
          );
        })}
      </DndContext>
      {shown && shownColor && photos[shown.photoId] && (
        <PhotoDialog
          photo={photos[shown.photoId]}
          colorName={nameOf(shown.colorId)}
          number={shownColor.photoIds.indexOf(shown.photoId) + 1}
          total={shownColor.photoIds.length}
          targets={draft.colors
            .filter(({ id }) => id !== shown.colorId && !isLocked(id))
            .map(({ id }) => ({ id, name: nameOf(id) }))}
          onClose={() => setOpenId(undefined)}
          onStep={(by) =>
            setOpenId(flat[(at + by + flat.length) % flat.length].photoId)
          }
          onReplace={(file) => replace(shown.colorId, shown.photoId, file)}
          onMakeThumb={() => reorder(shown.colorId, shown.photoId, 0)}
          onMove={(to) => drop(shown.colorId, shown.photoId, to)}
          onRemove={() => drop(shown.colorId, shown.photoId)}
          overlay={overlayOf(replacing(shown.photoId))}
        />
      )}
    </>
  );
}
