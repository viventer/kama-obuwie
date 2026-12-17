"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ImportCard } from "@/modules/drafts/schemas";
import { colorLabel } from "./ImportColor";
import PhotoImage from "./PhotoImage";
import { modelsText, shotTime } from "./text";
import type { ImportState } from "./useImport";

/** What approving does with a card that found a model with its brand and code. */
function outcome(state: ImportState, card: ImportCard): string | null {
  if (card.decision?.kind === "join")
    return card.decision.target === "draft"
      ? "Dołączy do wersji roboczej."
      : "Nowy kolor wystawionego modelu.";
  if (card.decision?.kind !== "separate") return null;
  const lookup = state.lookupOf(card);
  return lookup.kind === "found" && lookup.models.length > 0
    ? "Osobny model, choć taki sam już istnieje."
    : "Osobny model.";
}

export function ApproveDialog({
  state,
  onClose,
}: {
  state: ImportState;
  onClose: () => void;
}) {
  const [left, setLeft] = useState<string[]>([]);
  const complete = state.cards.filter(
    (card) => state.problemsOf(card).length === 0,
  );
  const chosen = complete.filter(({ id }) => !left.includes(id));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="md:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Sprawdź przed zatwierdzeniem</DialogTitle>
          <DialogDescription>
            Każdy wiersz powinien pokazywać jeden kolor jednego buta. Po
            zatwierdzeniu grup nie zmienisz.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex min-h-0 flex-col divide-y overflow-y-auto">
          {complete.map((card) => (
            <li key={card.id} className="flex flex-col gap-2 py-3">
              <label
                htmlFor={`approve-${card.id}`}
                className="flex items-center gap-2 text-sm font-medium"
              >
                <Checkbox
                  id={`approve-${card.id}`}
                  checked={!left.includes(card.id)}
                  onCheckedChange={(checked) =>
                    setLeft((before) =>
                      checked
                        ? before.filter((id) => id !== card.id)
                        : [...before, card.id],
                    )
                  }
                />
                {card.brand} {card.manufacturerCode}
              </label>
              {outcome(state, card) && (
                <p className="text-sm text-muted-foreground">
                  {outcome(state, card)}
                </p>
              )}
              {card.groups.map((group) => (
                <div key={group.id} className="flex items-start gap-3">
                  <span className="w-32 shrink-0 text-sm">
                    {colorLabel(group)}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {group.photoIds.map((id) => (
                      <span
                        key={id}
                        className="size-12 overflow-hidden rounded-xs"
                      >
                        <PhotoImage
                          url={state.photos.get(id)?.thumbUrl}
                          file={state.uploads.get(id)?.file}
                        />
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Anuluj
          </Button>
          <Button
            variant="important"
            disabled={chosen.length === 0}
            onClick={() => {
              onClose();
              void state.approve(chosen.map(({ id }) => id));
            }}
          >
            Zatwierdź {modelsText(chosen.length)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One photo in full size, with the arrows going through all photos of the import. */
export function ZoomDialog({
  state,
  photoId,
  order,
  onChange,
}: {
  state: ImportState;
  photoId: string;
  order: string[];
  onChange: (photoId: string | null) => void;
}) {
  const photo = state.photos.get(photoId);
  const upload = state.uploads.get(photoId);
  const step = (by: number) =>
    onChange(
      order[(order.indexOf(photoId) + by + order.length) % order.length] ??
        null,
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onChange(null)}>
      <DialogContent
        className="md:max-w-3xl"
        // To the photo seen last, also when the arrows left the one that was opened.
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          document
            .querySelector<HTMLElement>(`[data-photo="${CSS.escape(photoId)}"]`)
            ?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") step(-1);
          if (event.key === "ArrowRight") step(1);
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {photo?.fileName ?? upload?.file.name},{" "}
            {shotTime(state.takenAt(photoId))}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Powiększone zdjęcie
          </DialogDescription>
        </DialogHeader>
        <div className="h-[70svh] min-h-0">
          <PhotoImage
            key={photoId}
            url={photo?.url}
            file={upload?.file}
            isFull
          />
        </div>
        <DialogFooter>
          <Button onClick={() => step(-1)}>
            <ChevronLeft aria-hidden />
            Poprzednie
          </Button>
          <Button onClick={() => step(1)}>
            <ChevronRight aria-hidden />
            Następne
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
