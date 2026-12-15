import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PromotionColour } from "@/modules/promotions/schemas";
import { type RowOffer, reasons } from "./model";

const LABELS = ["Rozmiar", "Zamówienia", "Pary", "Wizyty", "Ulubione", "Ocena"];

/** Why a size cannot be chosen or what is wrong with it, short; also the title of the cell. */
function note(
  offer: RowOffer | undefined,
  pairs: number,
  proposed: boolean,
): string {
  if (!offer) return pairs === 0 ? "brak par" : "brak aktywnej oferty";
  if (offer.mark === "highlighted") return "już wyróżniona";
  if (offer.mark === "busy") {
    return offer.state === "needs_check"
      ? "wymaga sprawdzenia"
      : "włączanie w tle";
  }
  return reasons(offer, proposed).join(". ");
}

/** Every size of the colour with its numbers. A click chooses the size. */
export default function SizeGrid({
  colour,
  all,
  shown,
  chosen,
  proposed,
  onSize,
}: {
  colour: PromotionColour;
  all: RowOffer[];
  shown: RowOffer[];
  chosen: ReadonlySet<string>;
  proposed: boolean;
  onSize: (colour: PromotionColour, size: string) => void;
}) {
  const bySize = new Map(all.map((o) => [o.offer.size, o]));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a reset in every row; the group only names the buttons
    <div
      role="group"
      aria-label={`Rozmiary: ${colour.model}, ${colour.colour}`}
      className="flex overflow-x-auto text-[0.8125rem] leading-4 tabular-nums"
    >
      <div
        aria-hidden="true"
        className="grid shrink-0 basis-[69px] grid-rows-[1.25rem_repeat(5,1rem)] items-center py-0.5 text-xs text-muted-foreground"
      >
        {LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {colour.sizes.map((size) => {
        const offer = bySize.get(size.size);
        const mark = offer?.mark;
        const isChosen = !!offer && chosen.has(offer.offer.offerId);
        const isShown =
          !!offer && shown.some((s) => s.offer.offerId === offer.offer.offerId);
        const text = note(offer, size.pairs, proposed);
        const warning =
          !!offer && mark === "free" && reasons(offer, proposed).length > 0;
        const label = `Rozmiar ${size.size}, zamówienia ${size.orders}, pary ${size.pairs}, wizyty ${size.visits}, ulubione ${size.watchers}${offer ? `, ocena ${offer.score.score}` : ""}${text ? `, ${text}` : ""}`;
        return (
          <button
            key={size.size}
            type="button"
            aria-pressed={isChosen}
            aria-label={label}
            title={text || undefined}
            disabled={!offer || mark !== "free"}
            onClick={() => onSize(colour, size.size)}
            className={cn(
              "relative grid min-w-[1.625rem] max-w-[58px] flex-1 grid-rows-[1.25rem_repeat(5,1rem)] items-center rounded-xs border border-transparent px-0 py-px text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset enabled:cursor-pointer enabled:hover:border-brand",
              isChosen && "border-brand bg-brand/30",
              isShown &&
                !isChosen &&
                mark === "free" &&
                "border-dashed border-secondary",
              "disabled:cursor-not-allowed",
              // A highlighted or busy size is disabled, but its text keeps the full colour inside the green frame.
              mark === "highlighted" &&
                "border-success bg-success/30 text-foreground disabled:text-foreground",
              mark === "busy" &&
                "border-dashed border-success text-foreground disabled:text-foreground",
              (!offer || mark === "free") && "disabled:text-muted-foreground",
            )}
          >
            {warning && (
              <TriangleAlert
                aria-hidden="true"
                className="absolute top-px right-px size-2.5 text-accent"
              />
            )}
            <b
              className={cn(
                "whitespace-nowrap font-bold",
                !offer && "font-normal line-through",
                !offer && "text-muted-foreground",
              )}
            >
              {size.size}
            </b>
            <span
              className={cn(
                size.orders > 0 ? "font-bold" : "text-muted-foreground",
              )}
            >
              {size.orders}
            </span>
            <span>{size.pairs}</span>
            <span>{size.visits}</span>
            <span>{size.watchers}</span>
            <span className={cn(!isChosen && "text-muted-foreground")}>
              {offer ? offer.score.score : "–"}
            </span>
          </button>
        );
      })}
    </div>
  );
}
