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
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/hooks/useToast";
import { variantName } from "@/modules/drafts/colors";
import { missingPhotoNumbers } from "@/modules/drafts/description";
import { useFileDragging } from "@/modules/drafts/hooks/useFileDragging";
import type { AiPhoto } from "@/modules/drafts/schemas";
import { isFieldDisabled } from "@/modules/drafts/stages";
import { keepFocus } from "../card/focusField";
import ColorCard from "./photos/ColorCard";
import {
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
  isOnItsWay,
  send,
  type Upload,
  useUploads,
} from "./photos/uploadStore";
import { usePhotoChanges } from "./photos/usePhotoChanges";
import { UNDO_MS } from "./photos/usePlaceUploads";
import PhotoAi from "./photos-ai/PhotoAi";
import { useAiPhotos } from "./photos-ai/useAiPhotos";
import type { StageProps } from "./types";

/** A photo under the pointer wins over its color, so it can be dropped between two photos. */
const collision: CollisionDetection = (args) => {
  const within = pointerWithin(args);
  if (within.length === 0) return closestCenter(args);
  const photos = within.filter(({ id }) => !String(id).startsWith("color:"));
  return photos.length > 0 ? photos : within;
};

export default function PhotosStage(props: StageProps<"photos">) {
  const { draft, photos, save, setHint } = props;
  const { showToast } = useToast();
  const uploads = useUploads(draft.id);
  const [openId, setOpenId] = useState<string>();
  const { change, undo } = usePhotoChanges(save);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const isLocked = (colorId: string) =>
    isFieldDisabled(props, `photos:${colorId}`);
  const nameOf = (colorId: string) => {
    const color = draft.colors.find(({ id }) => id === colorId);
    return (color && variantName(color)) || "kolor bez nazwy";
  };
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

  const add = (colorId: string, files: File[], ai?: Pick<AiPhoto, "kind">) => {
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

  const aiPhotos = useAiPhotos(props, noteAbout, setOpenId);
  const isFileDragging = useFileDragging();

  const sending = uploads.filter(isOnItsWay).length;
  // The hint of the stage has one place: the uploads come before the AI proposals.
  useEffect(() => {
    setHint(sending ? `Wgrywam zdjęcia: ${sending}.` : aiPhotos.hint);
  }, [sending, aiPhotos.hint, setHint]);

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
    const neighbour = color.photoIds[index + 1] ?? color.photoIds[index - 1];
    keepFocus(`[data-photo="${neighbour}"] [data-stays]`);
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
    // At the end of the row the button that was clicked goes away.
    keepFocus(`[data-photo="${photoId}"] [data-stays]`);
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

  /** A new file of the photo is on its way. */
  const isArriving = (photoId: string) => {
    const kind = replacing(photoId)?.state.kind;
    return kind !== undefined && kind !== "failed";
  };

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
          Miniaturkę ma {withAiThumb.length} z {draft.colors.length} kolorów. Te
          same numery w opisie będą pokazywać różne ujęcia.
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
              isFileDragging={isFileDragging}
              colorId={color.id}
              name={name}
              photoIds={color.photoIds}
              isNew={draft.colorsToCheck.photos?.includes(color.id) ?? false}
              locked={locked}
              onAdd={(files) => add(color.id, files)}
              onAddReady={(file, kind) => add(color.id, [file], { kind })}
              aiSlot={<PhotoAi {...props} color={color} shared={aiPhotos} />}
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
                    onOpen={() => {
                      // An accepted proposal opens its window of F5.
                      if (!aiPhotos.openPhoto(color.id, id)) setOpenId(id);
                    }}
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
          disabled={isLocked(shown.colorId) || isArriving(shown.photoId)}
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
