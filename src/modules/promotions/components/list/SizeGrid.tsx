import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PromotionColour } from "@/modules/promotions/schemas";
import { type ColourModel, type RowOffer, reasons } from "./model";

const LABELS = ["Rozmiar", "Zamówienia", "Pary", "Wizyty", "Ulubione", "Ocena"];

/** Estimate the widest row once, including sizes without an offer. CSS enforces the actual text width. */
export function sizeColumnWidth(models: ColourModel[]): number {
  let widest = 0;
  for (const { colour, scored } of models) {
    const warnings = new Set(
      scored
        .filter(({ score }) => score.unmet.length || score.waiting)
        .map(({ offer }) => offer.size),
    );
    // Labels, cell padding and left border.
    let width = 69 + 16 + 1;
    for (const { size, orders, pairs, visits, watchers } of colour.sizes) {
      const label = size.length * 8 + (warnings.has(size) ? 12 : 0);
      const digits = String(Math.max(orders, pairs, visits, watchers)).length;
      // At least two digits, plus button padding and borders.
      width += Math.max(label, digits * 8, 16) + 10;
    }
    widest = Math.max(widest, width);
  }
  return widest;
}

/** Why a size cannot be chosen or what is wrong with it, short; also the title of the cell. */
function note(offer: RowOffer | undefined, pairs: number): string {
  if (!offer) return pairs === 0 ? "brak par" : "brak aktywnej oferty";
  if (offer.mark === "highlighted") return "już wyróżniona";
  if (offer.mark === "busy") {
    return offer.state === "needs_check"
      ? "wymaga sprawdzenia"
      : "włączanie w tle";
  }
  return reasons(offer).join(". ");
}

/** Every size of the colour with its numbers. A click chooses the size. */
export default function SizeGrid({
  colour,
  all,
  shown,
  chosen,
  onSize,
}: {
  colour: PromotionColour;
  all: RowOffer[];
  shown: RowOffer[];
  chosen: ReadonlySet<string>;
  onSize: (colour: PromotionColour, size: string) => void;
}) {
  const bySize = new Map(all.map((o) => [o.offer.size, o]));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would need a reset in every row; the group only names the buttons
    <div
      role="group"
      aria-label={`Rozmiary: ${colour.model}, ${colour.colour}`}
      className="flex text-[0.8125rem] leading-4 tabular-nums"
    >
      <div
        aria-hidden="true"
        className="grid shrink-0 basis-[69px] grid-rows-[1.25rem_repeat(5,1rem)] items-center py-0.5 text-xs text-muted-foreground"
      >
        {LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 overflow-x-auto">
        {colour.sizes.map((size) => {
          const offer = bySize.get(size.size);
          const mark = offer?.mark;
          const isChosen = !!offer && chosen.has(offer.offer.offerId);
          const isShown =
            !!offer &&
            shown.some((s) => s.offer.offerId === offer.offer.offerId);
          const text = note(offer, size.pairs);
          const warning =
            !!offer && mark === "free" && reasons(offer).length > 0;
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
                "grid min-w-max max-w-[58px] flex-1 grid-rows-[1.25rem_repeat(5,1rem)] items-center rounded-xs border border-transparent px-1 py-px text-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset enabled:cursor-pointer enabled:hover:border-brand",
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
              <b
                className={cn(
                  "flex items-center justify-center gap-0.5 whitespace-nowrap font-bold",
                  !offer && "font-normal line-through",
                  !offer && "text-muted-foreground",
                )}
              >
                {size.size}
                {warning && (
                  <TriangleAlert
                    aria-hidden="true"
                    className="size-2.5 shrink-0 text-accent"
                  />
                )}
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
    </div>
  );
}
