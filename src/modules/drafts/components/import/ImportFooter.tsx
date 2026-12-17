"use client";

import { Check, ChevronsUpDown, Images, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/admin/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/admin/ui/popover";
import { cn } from "@/lib/utils";
import {
  mergeColors,
  moveColors,
  movePhotos,
  splitColors,
} from "@/modules/drafts/photoGroups";
import { colorLabel } from "./ImportColor";
import PhotoImage from "./PhotoImage";
import { colorsText, modelsText, photosText } from "./text";
import { type ImportState, newId } from "./useImport";

/**
 * The bar under the models: what can be done with the selected photos or colors, else the approval. Everything that
 * dragging does can be done here without it (K3). While something is dragged it is the target "a new model".
 */
export default function ImportFooter({
  state,
  selected,
  picked,
  onClear,
  dragging,
  isOver,
  dropProps,
  onApprove,
}: {
  state: ImportState;
  /** Ids of photos. */
  selected: string[];
  /** Ids of colors. */
  picked: string[];
  onClear: () => void;
  dragging: "photos" | "color" | null;
  isOver: boolean;
  dropProps: React.HTMLAttributes<HTMLElement>;
  onApprove: () => void;
}) {
  const complete = state.cards.filter(
    (card) => state.problemsOf(card).length === 0,
  ).length;

  return (
    <div className="sticky bottom-4 z-30 mt-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xs border border-primary bg-card px-4 py-3 shadow-lg">
        {picked.length > 0 ? (
          <PickedBar state={state} picked={picked} onClear={onClear} />
        ) : selected.length > 0 ? (
          <SelectionBar state={state} selected={selected} onClear={onClear} />
        ) : (
          <>
            <p className="text-sm">
              <b>
                Komplet danych: {complete} z {state.cards.length}.
              </b>{" "}
              {complete < state.cards.length && (
                <span className="text-muted-foreground">
                  Reszta zostanie w imporcie.
                </span>
              )}
            </p>
            <Button
              variant="important"
              disabled={!complete || state.isReadOnly || state.isApproving}
              onClick={onApprove}
            >
              <Check aria-hidden />
              {complete ? `Zatwierdź ${modelsText(complete)}` : "Zatwierdź"}
            </Button>
          </>
        )}
      </div>
      {dragging && (
        <div
          {...dropProps}
          className={cn(
            "absolute inset-0 flex items-center justify-center gap-2 rounded-xs border-2 border-dashed border-ring bg-card text-sm",
            isOver && "bg-primary text-white",
          )}
        >
          <Plus aria-hidden className="size-4" />
          {dragging === "color"
            ? "Upuść tutaj, żeby zrobić z tego koloru osobny model"
            : "Upuść tutaj, żeby zrobić z tych zdjęć nowy kolor w osobnym modelu"}
        </div>
      )}
    </div>
  );
}

function PickedBar({
  state,
  picked,
  onClear,
}: {
  state: ImportState;
  picked: string[];
  onClear: () => void;
}) {
  const owners = state.cards.filter(({ groups }) =>
    groups.some(({ id }) => picked.includes(id)),
  );
  const canSplit = owners.some(({ groups }) => groups.length > 1);
  const apply = (update: Parameters<ImportState["change"]>[0]) => {
    state.change(update);
    onClear();
  };

  return (
    <>
      <p className="font-medium">Zaznaczono: {colorsText(picked.length)}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="important"
          disabled={picked.length < 2}
          title="Scal zaznaczone grupy w jeden kolor"
          onClick={() =>
            apply((cards) => mergeColors(cards, picked, state.rank))
          }
        >
          <Images aria-hidden />
          To ten sam kolor
        </Button>
        <Button
          disabled={owners.length < 2}
          onClick={() =>
            apply((cards) => moveColors(cards, picked, owners[0]?.id ?? ""))
          }
        >
          Połącz w jeden model
        </Button>
        <Button
          disabled={!canSplit}
          onClick={() => apply((cards) => splitColors(cards, picked, newId))}
        >
          Wydziel jako osobny model
        </Button>
        <Button variant="ghost" onClick={onClear}>
          <X aria-hidden />
          Odznacz
        </Button>
      </div>
    </>
  );
}

function SelectionBar({
  state,
  selected,
  onClear,
}: {
  state: ImportState;
  selected: string[];
  onClear: () => void;
}) {
  const [isMoving, setMoving] = useState(false);
  const move = (target: Parameters<typeof movePhotos>[2]) => {
    state.change((cards) =>
      movePhotos(cards, selected, target, state.rank, newId),
    );
    setMoving(false);
    onClear();
  };
  const colors = state.cards.flatMap((card) =>
    card.groups.map((group) => ({ card, group })),
  );

  return (
    <>
      <p className="font-medium">Zaznaczono: {photosText(selected.length)}</p>
      <div className="flex flex-wrap gap-2">
        <Popover open={isMoving} onOpenChange={setMoving}>
          <PopoverTrigger asChild>
            <Button>
              <ChevronsUpDown aria-hidden />
              Przenieś do…
            </Button>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            className="max-h-80 w-72 overflow-y-auto p-1"
          >
            {colors.map(({ card, group }, index) => (
              <button
                key={group.id}
                type="button"
                onClick={() => move({ kind: "group", groupId: group.id })}
                className="flex w-full cursor-pointer items-center gap-2 rounded-xs p-2 text-left text-sm hover:bg-foreground/15"
              >
                <span className="size-10 shrink-0 overflow-hidden rounded-xs">
                  <PhotoImage
                    url={state.photos.get(group.photoIds[0] ?? "")?.thumbUrl}
                    file={state.uploads.get(group.photoIds[0] ?? "")?.file}
                  />
                </span>
                <span>
                  {card.manufacturerCode
                    ? `${card.brand} ${card.manufacturerCode}`
                    : `Grupa ${index + 1}`}
                  <br />
                  <span className="text-xs text-muted-foreground">
                    {colorLabel(group) || "bez koloru"},{" "}
                    {photosText(group.photoIds.length)}
                  </span>
                </span>
              </button>
            ))}
          </PopoverContent>
        </Popover>
        <Button onClick={() => move({ kind: "newColor" })}>
          <Plus aria-hidden />
          Wydziel jako nowy kolor
        </Button>
        <Button
          onClick={() => {
            state.remove(selected);
            onClear();
          }}
        >
          <Trash2 aria-hidden />
          Usuń
        </Button>
        <Button variant="ghost" onClick={onClear}>
          <X aria-hidden />
          Odznacz
        </Button>
      </div>
    </>
  );
}
