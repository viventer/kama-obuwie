"use client";

import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Trash2,
  Upload as UploadIcon,
} from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PHOTO_TYPES } from "@/modules/drafts/action-schemas";
import type { DraftPhotoView } from "@/modules/drafts/types";
import PhotoProcessing from "./PhotoProcessing";
import { Picture, pictureOf } from "./PhotoTile";

/** One photo large: the raw file next to the version in use, and what can be done with it. */
export default function PhotoDialog({
  photo,
  colorName,
  number,
  total,
  targets,
  onClose,
  onStep,
  onReplace,
  onMakeThumb,
  onMove,
  onRemove,
  overlay,
}: {
  photo: DraftPhotoView;
  colorName: string;
  number: number;
  total: number;
  /** The other colors that can take the photo. */
  targets: Array<{ id: string; name: string }>;
  onClose: () => void;
  onStep: (by: -1 | 1) => void;
  onReplace: (file: File) => void;
  onMakeThumb: () => void;
  onMove: (colorId: string) => void;
  onRemove: () => void;
  overlay?: React.ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const title = `${colorName}, zdjęcie ${number} z ${total}`;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="max-h-[90svh]! overflow-y-auto md:max-w-3xl"
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") onStep(-1);
          if (event.key === "ArrowRight") onStep(1);
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Surowe zdjęcie i wersja używana w ofercie.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {photo.ai ? (
            <p className="flex aspect-[8/7] items-center justify-center rounded-xs border p-4 text-center text-sm text-muted-foreground">
              Zdjęcie AI nie ma surowej wersji
            </p>
          ) : (
            <figure className="flex flex-col gap-1">
              <figcaption className="text-sm text-muted-foreground">
                Surowe
              </figcaption>
              <div className="aspect-[8/7] rounded-xs border">
                <Picture url={photo.thumbUrl} alt={`Surowe: ${title}`} />
              </div>
            </figure>
          )}
          <figure className="flex flex-col gap-1">
            <figcaption className="text-sm text-muted-foreground">
              Po obróbce
            </figcaption>
            <div className="relative aspect-[8/7] rounded-xs border">
              <Picture url={photo.url ?? pictureOf(photo)} alt={title} />
              {overlay}
            </div>
            <PhotoProcessing photo={photo} place="dialog" disabled={false} />
          </figure>
        </div>
        <div className="flex flex-wrap gap-2">
          {!photo.ai && (
            <>
              <Button onClick={() => input.current?.click()}>
                <UploadIcon aria-hidden /> Podmień plikiem
              </Button>
              <input
                ref={input}
                type="file"
                hidden
                accept={PHOTO_TYPES.join()}
                onChange={(event) => {
                  const [file] = event.target.files ?? [];
                  event.target.value = "";
                  if (file) onReplace(file);
                }}
              />
            </>
          )}
          <Button disabled={number === 1} onClick={onMakeThumb}>
            <ImageIcon aria-hidden /> Ustaw jako miniaturę
          </Button>
          <Button variant="ghost" onClick={onRemove}>
            <Trash2 aria-hidden /> Usuń zdjęcie
          </Button>
        </div>
        {targets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Przenieś do koloru:</span>
            {targets.map(({ id, name }) => (
              <Button
                key={id}
                size="sm"
                variant="outline"
                onClick={() => onMove(id)}
              >
                {name}
              </Button>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onStep(-1)}>
            <ChevronLeft aria-hidden /> Poprzednie
          </Button>
          <Button variant="outline" onClick={() => onStep(1)}>
            <ChevronRight aria-hidden /> Następne
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
