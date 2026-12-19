"use client";

import { Check, CircleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { sharedColorName } from "@/modules/drafts/photoGroups";
import type { ImportCard } from "@/modules/drafts/schemas";
import ImportColor from "./ImportColor";
import type { TileActions } from "./PhotoTile";
import type { ImportState } from "./useImport";

/** One model of the import: the big rectangle, with its colors in it. */
export default function ImportModel({
  state,
  position,
  card,
  colors,
  selected,
  picked,
  onPick,
  over,
  tileActions,
  onColorDragStart,
  dropProps,
}: {
  state: ImportState;
  /** The place of the model in the import, from 1. */
  position: number;
  card: ImportCard;
  colors: AllegroShoeColors;
  selected: ReadonlySet<string>;
  picked: ReadonlySet<string>;
  onPick: (groupId: string) => void;
  /** The drop target under the pointer, see `dropProps`. */
  over: string | null;
  tileActions: TileActions & { retryable(photoId: string): boolean };
  onColorDragStart: (groupId: string, event: React.DragEvent) => void;
  dropProps: (target: {
    kind: "model" | "group";
    id: string;
  }) => React.HTMLAttributes<HTMLElement>;
}) {
  const missing = [
    ...new Set(state.problemsOf(card).map(({ message }) => message)),
  ];
  const shared = sharedColorName(card.groups);
  const isOver = over === `model:${card.id}`;

  return (
    <article
      {...dropProps({ kind: "model", id: card.id })}
      aria-label={`Model ${position}`}
      className={cn(
        "relative rounded-xs border-2 bg-card",
        card.groups.length > 1 && "lg:col-span-2",
        isOver && "border-ring",
      )}
    >
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <h2 className="text-sm font-medium">Model {position}</h2>
        {missing.length > 0 ? (
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            Brakuje: {missing.join(", ")}
          </p>
        ) : (
          <p className="flex flex-1 items-center gap-2 text-sm text-success">
            <Check aria-hidden className="size-4" /> Komplet
          </p>
        )}
      </div>
      {shared && (
        <div className="px-2 pt-2">
          <Alert variant="destructive">
            <CircleAlert aria-hidden />
            <span>
              Dwa kolory tego modelu miałyby w ofertach tę samą nazwę „
              {shared.replace("-", ", ")}”. Zmień odcień albo kolor dodatkowy
              jednego z nich.
            </span>
          </Alert>
        </div>
      )}
      <div
        className={cn(
          "grid gap-2 p-2",
          card.groups.length > 1 && "lg:grid-cols-2",
        )}
      >
        {card.groups.map((group) => (
          <ImportColor
            key={group.id}
            state={state}
            group={group}
            colors={colors}
            selected={selected}
            isPicked={picked.has(group.id)}
            onPick={() => onPick(group.id)}
            isOver={over === `group:${group.id}`}
            tileActions={tileActions}
            onDragStart={(event) => onColorDragStart(group.id, event)}
            dropProps={dropProps({ kind: "group", id: group.id })}
          />
        ))}
      </div>
      {isOver && (
        <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xs bg-primary/70 font-medium text-white">
          Połącz w jeden model
        </span>
      )}
    </article>
  );
}
