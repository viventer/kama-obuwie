"use client";

import { useSortable } from "@dnd-kit/sortable";
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DraftPhotoView } from "@/modules/drafts/types";
import PhotoProcessing from "./PhotoProcessing";
import type { Upload } from "./uploadStore";

export const TILE =
  "relative aspect-[8/7] w-32 shrink-0 overflow-hidden rounded-xs border bg-card";

/** The version in use. The thumbnail is always of the uploaded file, so a changed photo is seen only in `url`. */
export const pictureOf = (photo: DraftPhotoView): string | null =>
  photo.versionId ? photo.url : (photo.thumbUrl ?? photo.url);

export const isReplaced = ({ versions, versionId }: DraftPhotoView) =>
  versions.some(({ id, kind }) => id === versionId && kind === "replaced");

export function Picture({
  url,
  alt,
}: {
  url: string | null | undefined;
  alt: string;
}) {
  return url ? (
    // biome-ignore lint/performance/noImgElement: a signed address that changes every hour
    <img
      src={url}
      alt={alt}
      draggable={false}
      className="size-full object-contain"
    />
  ) : (
    <span className="flex size-full items-center justify-center text-xs text-muted-foreground">
      Brak pliku
    </span>
  );
}

/** What happens to a file, over its tile. */
export function UploadOverlay({
  upload: { state, file, replaces },
  onRetry,
  onDrop,
}: {
  upload: Upload;
  onRetry: () => void;
  onDrop: () => void;
}) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1 bg-background/85 p-1 text-center text-xs">
      {state.kind === "failed" ? (
        <>
          <CircleAlert aria-hidden className="size-4 text-destructive" />
          <span role="alert" className="line-clamp-3">
            {state.message}
          </span>
          <div className="flex gap-1">
            <Button size="sm" className="h-6 px-2 text-xs" onClick={onRetry}>
              Ponów
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-xs"
              onClick={onDrop}
            >
              Usuń
            </Button>
          </div>
        </>
      ) : (
        <>
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          <span>
            {replaces
              ? "Wgrywam plik"
              : state.kind === "sending"
                ? `Wysyłam ${Math.round(state.progress * 100)}%`
                : state.kind === "waiting"
                  ? "Czeka"
                  : "Zapisuję"}
          </span>
          <span className="w-full truncate text-muted-foreground">
            {file.name}
          </span>
        </>
      )}
    </div>
  );
}

export default function PhotoTile({
  photo,
  colorName,
  number,
  isLast,
  locked,
  onOpen,
  onRemove,
  onShift,
  overlay,
}: {
  photo: DraftPhotoView;
  colorName: string;
  number: number;
  isLast: boolean;
  locked: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onShift: (by: -1 | 1) => void;
  /** A replacement on its way. */
  overlay?: React.ReactNode;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } =
    useSortable({ id: photo.id, disabled: locked });
  const name = `zdjęcie ${number}, ${colorName}`;
  const picture = <Picture url={pictureOf(photo)} alt="" />;
  // Translucent until hovered, then opaque with a coloured icon, so the
  // button stays visible on the photo in both themes.
  const corner =
    "absolute z-20 size-7 bg-background/70 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-background dark:hover:bg-background";

  return (
    <li
      ref={setNodeRef}
      data-photo={photo.id}
      {...listeners}
      style={{
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
          : undefined,
        transition,
      }}
      className={`group ${TILE} ${isDragging ? "z-30 opacity-70" : ""}`}
    >
      {locked ? (
        // A link and not a button: the buttons of a read-only card are disabled, and its photos still open.
        <a
          href={photo.url ?? undefined}
          target="_blank"
          rel="noreferrer"
          aria-label={`Zobacz ${name}`}
          className="block size-full"
          data-stays
          onClick={(event) => {
            // With a modifier it still opens the file in a new tab.
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            event.preventDefault();
            onOpen();
          }}
        >
          {picture}
        </a>
      ) : (
        <button
          type="button"
          aria-label={`Otwórz ${name}`}
          className="block size-full cursor-pointer"
          data-stays
          onClick={onOpen}
        >
          {picture}
        </button>
      )}
      {!overlay && (
        <PhotoProcessing
          photo={photo}
          name={name}
          place="tile"
          disabled={locked}
        />
      )}
      <span className="pointer-events-none absolute inset-x-1 bottom-1 flex flex-wrap gap-1">
        {number === 1 && <Badge>Miniatura</Badge>}
        {isReplaced(photo) && <Badge variant="secondary">Podmienione</Badge>}
        {photo.ai && (
          <Badge variant="secondary">
            <Sparkles aria-hidden /> AI
          </Badge>
        )}
      </span>
      {number > 1 && (
        <span className="pointer-events-none absolute top-1 right-1 min-w-5 rounded-xs bg-black/60 px-1 text-center text-xs leading-5 text-white">
          {number}
        </span>
      )}
      {overlay}
      {!locked && (
        <>
          <Button
            size="icon"
            variant="ghost"
            className={`${corner} top-1 left-1 hover:text-destructive`}
            aria-label={`Usuń ${name}`}
            title="Usuń zdjęcie"
            onClick={onRemove}
          >
            <Trash2 aria-hidden />
          </Button>
          {number > 1 && (
            <Button
              size="icon"
              variant="ghost"
              className={`${corner} top-1/2 left-1 -translate-y-1/2 hover:text-accent`}
              aria-label={`Przesuń wcześniej ${name}`}
              onClick={() => onShift(-1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
          )}
          {!isLast && (
            <Button
              size="icon"
              variant="ghost"
              className={`${corner} top-1/2 right-1 -translate-y-1/2 hover:text-accent`}
              aria-label={`Przesuń dalej ${name}`}
              onClick={() => onShift(1)}
            >
              <ChevronRight aria-hidden />
            </Button>
          )}
        </>
      )}
    </li>
  );
}
