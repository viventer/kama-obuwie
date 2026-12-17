"use client";

import { LoaderCircle, Search, Trash2 } from "lucide-react";
import { memo } from "react";
import { cn } from "@/lib/utils";
import PhotoImage from "./PhotoImage";
import type { PhotoStatus } from "./useImport";

export type TileActions = {
  /** With Shift: from the photo clicked before to this one. */
  onSelect(photoId: string, isRange: boolean): void;
  onZoom(photoId: string): void;
  onRetry(photoId: string): void;
  onRemove(photoId: string): void;
  onDragStart(photoId: string, event: React.DragEvent): void;
};

function PhotoTile({
  id,
  name,
  time,
  url,
  file,
  status,
  isSelected,
  disabled,
  actions,
}: {
  id: string;
  name: string;
  time: string;
  url: string | null | undefined;
  file: File | undefined;
  status: PhotoStatus["kind"];
  isSelected: boolean;
  disabled: boolean;
  /** The same object for the life of the screen, so a tile is drawn again only when its photo changes. */
  actions: TileActions & { retryable(photoId: string): boolean };
}) {
  return (
    <div className="group relative aspect-[8/7] w-(--tile) shrink-0">
      <button
        type="button"
        data-photo={id}
        draggable={!disabled}
        // Read only: nothing can be selected, so a click shows the photo.
        onClick={(event) =>
          disabled ? actions.onZoom(id) : actions.onSelect(id, event.shiftKey)
        }
        onKeyDown={(event) => {
          if (event.key !== " ") return;
          event.preventDefault();
          actions.onZoom(id);
        }}
        // A space would also click the button when the key goes up.
        onKeyUp={(event) => {
          if (event.key === " ") event.preventDefault();
        }}
        onDragStart={(event) => actions.onDragStart(id, event)}
        aria-pressed={isSelected}
        aria-label={`Zdjęcie ${name}${time ? `, ${time}` : ""}`}
        title={`${name}${time ? `, ${time}` : ""}`}
        className={cn(
          "size-full cursor-pointer overflow-hidden rounded-xs border-2 border-transparent outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          isSelected && "border-[3px] border-ring",
        )}
      >
        <PhotoImage url={url} file={file} />
        {isSelected && (
          <span className="pointer-events-none absolute inset-0 rounded-xs bg-ring/30" />
        )}
      </button>
      {status === "busy" && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xs bg-black/60 text-white">
          <LoaderCircle aria-hidden className="size-5 animate-spin" />
          <span className="sr-only">Wgrywanie</span>
        </span>
      )}
      {status === "failed" && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-xs bg-black/70 p-1 text-center text-xs text-white">
          Nie wgrano
          <span className="flex flex-wrap justify-center gap-2">
            {actions.retryable(id) && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => actions.onRetry(id)}
                className="cursor-pointer underline"
              >
                Ponów
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={() => actions.onRemove(id)}
              className="cursor-pointer underline"
            >
              Usuń
            </button>
          </span>
        </span>
      )}
      {status === "ready" && !disabled && (
        <button
          type="button"
          onClick={() => actions.onRemove(id)}
          aria-label={`Usuń zdjęcie ${name}`}
          title="Usuń zdjęcie"
          className="absolute top-1 left-1 flex size-6 cursor-pointer items-center justify-center rounded-md bg-black/65 text-white opacity-0 group-hover:opacity-100 hover:bg-destructive focus-visible:opacity-100"
        >
          <Trash2 aria-hidden className="size-3.5" />
        </button>
      )}
      {status === "ready" && (
        <button
          type="button"
          onClick={() => actions.onZoom(id)}
          aria-label={`Powiększ zdjęcie ${name}`}
          title="Powiększ (spacja)"
          className="absolute top-1 right-1 flex size-6 cursor-pointer items-center justify-center rounded-md bg-black/65 text-white opacity-0 group-hover:opacity-100 hover:bg-primary focus-visible:opacity-100"
        >
          <Search aria-hidden className="size-3.5" />
        </button>
      )}
    </div>
  );
}

export default memo(PhotoTile);
