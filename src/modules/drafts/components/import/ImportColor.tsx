"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { AllegroShoeColors } from "@/modules/catalog/schemas";
import { variantName } from "@/modules/drafts/colors";
import { setGroupColor } from "@/modules/drafts/photoGroups";
import type { ImportGroup } from "@/modules/drafts/schemas";
import ColorSelect from "./ColorSelect";
import PhotoTile, { type TileActions } from "./PhotoTile";
import { photosText, shotTime } from "./text";
import type { ImportState } from "./useImport";

export const colorLabel = (group: ImportGroup): string =>
  [group.color, group.shade, group.additionalColor].filter(Boolean).join(", ");

/** One color of a model: its photos and the three fields. Photos can be dropped on it. */
export default function ImportColor({
  state,
  group,
  colors,
  selected,
  isPicked,
  onPick,
  isOver,
  tileActions,
  onDragStart,
  dropProps,
}: {
  state: ImportState;
  group: ImportGroup;
  colors: AllegroShoeColors;
  selected: ReadonlySet<string>;
  isPicked: boolean;
  onPick: () => void;
  isOver: boolean;
  tileActions: TileActions & { retryable(photoId: string): boolean };
  onDragStart: (event: React.DragEvent) => void;
  dropProps: React.HTMLAttributes<HTMLDivElement>;
}) {
  const disabled = state.isReadOnly;
  const shades =
    colors.colorsWithShades.find(({ color }) => color === group.color)
      ?.shades ?? [];
  const setColor = (change: Partial<ImportGroup>) => {
    const { color, shade, additionalColor } = { ...group, ...change };
    state.change((cards) =>
      setGroupColor(cards, group.id, { color, shade, additionalColor }),
    );
  };
  const times = group.photoIds
    .map((id) => shotTime(state.takenAt(id)))
    .filter(Boolean)
    .sort();
  const name = variantName(group) ? colorLabel(group) : "Kolor do wybrania";

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dragging is one of two ways; the other is the checkbox and the buttons of the bar
    <div
      draggable={!disabled}
      onDragStart={onDragStart}
      {...dropProps}
      className={cn(
        "rounded-xs border-2 border-transparent bg-background p-2",
        !disabled && "cursor-grab",
        (isPicked || isOver) && "border-ring",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <label
          htmlFor={`pick-${group.id}`}
          className="flex items-center gap-2 font-bold"
        >
          <Checkbox
            id={`pick-${group.id}`}
            checked={isPicked}
            disabled={disabled}
            onCheckedChange={onPick}
            aria-label={`Zaznacz kolor: ${name}`}
          />
          {name}
        </label>
        <span className="text-xs text-muted-foreground">
          {photosText(group.photoIds.length)}
          {times.length > 0 && `, ${times[0]}–${times.at(-1)}`}
        </span>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex min-w-0 flex-1 flex-wrap content-start gap-1.5">
          {group.photoIds.map((id) => {
            const upload = state.uploads.get(id);
            const photo = state.photos.get(id);
            return (
              <PhotoTile
                key={id}
                id={id}
                name={photo?.fileName ?? upload?.file.name ?? id}
                time={shotTime(state.takenAt(id))}
                url={photo?.thumbUrl}
                file={upload?.file}
                status={state.statusOf(id).kind}
                isSelected={selected.has(id)}
                disabled={disabled}
                actions={tileActions}
              />
            );
          })}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5 sm:w-38">
          <ColorSelect
            label="Kolor"
            value={group.color}
            options={colors.colors}
            disabled={disabled}
            // A shade belongs to its color.
            onChange={(color) =>
              setColor(
                color === group.color ? { color } : { color, shade: undefined },
              )
            }
          />
          <ColorSelect
            label="Odcień"
            value={group.shade ?? ""}
            options={shades}
            isOptional
            disabled={disabled || shades.length === 0}
            onChange={(shade) => setColor({ shade: shade || undefined })}
          />
          <ColorSelect
            label="Kolor dodatkowy"
            value={group.additionalColor ?? ""}
            options={colors.additionalColors}
            isOptional
            disabled={disabled}
            onChange={(color) =>
              setColor({ additionalColor: color || undefined })
            }
          />
        </div>
      </div>
    </div>
  );
}
