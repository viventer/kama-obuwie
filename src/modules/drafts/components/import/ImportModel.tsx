"use client";

import { Check, CircleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { isSameColor } from "@/modules/drafts/colors";
import { setCardNames, sharedColorName } from "@/modules/drafts/photoGroups";
import type { ImportCard } from "@/modules/drafts/schemas";
import ImportColor from "./ImportColor";
import MatchNotice from "./MatchNotice";
import type { TileActions } from "./PhotoTile";
import type { ImportState } from "./useImport";

/** The colors of the model that the card joins, without the ones the card has too. */
function joinedColors(state: ImportState, card: ImportCard) {
  const lookup = state.lookupOf(card);
  const { decision } = card;
  if (lookup.kind !== "found" || decision?.kind !== "join") return [];
  const model = lookup.models.find(({ id }) => id === decision.id);
  return (model?.colors ?? []).filter(
    (color) => !card.groups.some((group) => isSameColor(group, color)),
  );
}

/** One model of the import: the big rectangle, with its colors in it. */
export default function ImportModel({
  state,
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
  const shared = sharedColorName(card.groups, joinedColors(state, card));
  const disabled = state.isReadOnly;
  const setName = (field: "brand" | "manufacturerCode", value: string) =>
    state.change(
      (cards) => setCardNames(cards, card.id, { [field]: value }),
      `${field}:${card.id}`,
    );
  const isOver = over === `model:${card.id}`;

  return (
    <article
      {...dropProps({ kind: "model", id: card.id })}
      aria-label={
        card.brand || card.manufacturerCode
          ? `Model ${card.brand} ${card.manufacturerCode}`
          : "Model bez nazwy"
      }
      className={cn(
        "relative rounded-sm border-2 bg-card",
        card.groups.length > 1 && "lg:col-span-2",
        isOver && "border-ring",
      )}
    >
      <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
        <Input
          value={card.brand}
          onChange={(event) => setName("brand", event.target.value)}
          disabled={disabled}
          maxLength={32}
          placeholder="Marka"
          aria-label="Marka"
          autoComplete="off"
          className="w-40"
        />
        <Input
          value={card.manufacturerCode}
          onChange={(event) => setName("manufacturerCode", event.target.value)}
          disabled={disabled}
          maxLength={32}
          placeholder="Kod producenta"
          aria-label="Kod producenta"
          autoComplete="off"
          className="w-40"
        />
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
      <div className="flex flex-col gap-2 px-2 pt-2 empty:hidden">
        <MatchNotice state={state} card={card} />
        {shared && (
          <Alert variant="destructive">
            <CircleAlert aria-hidden />
            <span>
              Dwa kolory tego modelu miałyby w ofertach tę samą nazwę „
              {shared.replace("-", ", ")}”. Zmień odcień albo kolor dodatkowy
              jednego z nich.
            </span>
          </Alert>
        )}
      </div>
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
        <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-sm bg-primary/70 font-medium text-white">
          Połącz w jeden model
        </span>
      )}
    </article>
  );
}
