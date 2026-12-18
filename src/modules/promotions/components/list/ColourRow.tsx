import {
  Check,
  ChevronDown,
  CircleAlert,
  Copy,
  ImageOff,
  LoaderCircle,
  TriangleAlert,
} from "lucide-react";
import { Fragment, memo } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/useToast";
import { getImageUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";
import { addDays, daysBetween } from "@/modules/promotions/rules/dates";
import {
  HIGHLIGHT_DAYS,
  type PromotionColour,
} from "@/modules/promotions/schemas";
import type { OfferStates } from "../contract";
import type { Choice } from "../selection";
import { conversionLabel, dayLabel, daysLabel } from "./format";
import {
  bestOffer,
  type ColourModel,
  type RowOffer,
  reasons,
  rowView,
  type SortField,
} from "./model";
import ScoreBreakdown from "./ScoreBreakdown";
import SizeGrid from "./SizeGrid";

/** Stable functions of the page, so that a click in one row does not render the others. */
export type RowHandlers = {
  toggleColour(colour: PromotionColour, fallbackSize: string | undefined): void;
  clickSize(colour: PromotionColour, size: string): void;
  setMultiple(
    colour: PromotionColour,
    multiple: boolean,
    rank: (size: string) => number,
  ): void;
  toggleScore(colourId: string, collapse: boolean): void;
};

export type ColourRowProps = {
  model: ColourModel;
  choice: Choice | undefined;
  /** States of this colour's offers in background actions. Undefined when none. */
  states: OfferStates | undefined;
  minimum: number;
  sortField: SortField;
  /** The colour has a proposal. */
  proposed: boolean;
  /** The size proposed for the colour: the row shows it until the person picks another. */
  proposedSize: string | undefined;
  /** Marks proposed colours: shown when the list starts with the chosen ones. */
  markProposed: boolean;
  expanded: boolean;
  /** `PromotionView.date`. */
  date: string;
  handlers: RowHandlers;
};

export const scoreButtonId = (colourId: string) => `score-${colourId}`;
export const rowId = (colourId: string) => `row-${colourId}`;

const number = (value: number, className: string) => (
  <span
    className={cn(
      className,
      value === 0 && "font-normal text-muted-foreground",
    )}
  >
    {value}
  </span>
);

function VariantSku({ sku }: { sku?: string }) {
  const { showToast } = useToast();
  if (!sku) return <div className="text-xs text-muted-foreground">—</div>;

  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      <span className="truncate" title={sku}>
        {sku}
      </span>
      <button
        type="button"
        aria-label={`Kopiuj SKU ${sku}`}
        title="Kopiuj SKU"
        className="grid size-6 shrink-0 cursor-pointer place-items-center rounded hover:bg-muted hover:text-foreground"
        onClick={async (event) => {
          event.stopPropagation();
          try {
            await navigator.clipboard.writeText(sku);
            showToast("Skopiowano SKU", "success", 1500);
          } catch {
            showToast(
              "Nie udało się skopiować SKU. Zaznacz kod i skopiuj go ręcznie.",
              "error",
            );
          }
        }}
      >
        <Copy aria-hidden="true" className="size-3.5" />
      </button>
    </div>
  );
}

function Photo({ url }: { url: string | null }) {
  return (
    <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xs bg-card text-muted-foreground">
      {url ? (
        // biome-ignore lint/performance/noImgElement: a small thumbnail from our own storage, hundreds on one page
        <img
          src={getImageUrl(url)}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full bg-white object-cover"
        />
      ) : (
        <ImageOff aria-hidden="true" className="size-5" />
      )}
    </div>
  );
}

/** The last highlight of the colour, or the one switched on from this page. */
function HighlightCell({
  model,
  all,
  date,
}: {
  model: ColourModel;
  all: RowOffer[];
  date: string;
}) {
  const { highlight } = model.colour;
  const switchedOn = all.filter(
    (o) =>
      !o.offer.highlighted &&
      (o.state === "succeeded" || o.state === "warning"),
  );
  if (switchedOn.length > 0 && highlight?.state !== "running") {
    return (
      <>
        <div>
          <b>trwa</b>
        </div>
        <div className="text-xs">
          rozmiar {switchedOn.map((o) => o.offer.size).join(", ")}
        </div>
        <div className="text-xs text-muted-foreground">
          do {dayLabel(addDays(date, HIGHLIGHT_DAYS))}
        </div>
      </>
    );
  }
  if (!highlight)
    return <span className="text-muted-foreground">nie było</span>;
  const sales = highlight.sales === null ? "–" : String(highlight.sales);
  if (highlight.state === "running") {
    const sizes = all
      .filter((o) => o.offer.highlighted)
      .map((o) => o.offer.size);
    return (
      <>
        <div>
          sprzedaż: <b>{sales}</b>
        </div>
        <div className="text-xs">
          <b>trwa</b>
          {sizes.length > 0 && `, rozmiar ${sizes.join(", ")}`}
        </div>
        {highlight.endsOn && (
          <div className="text-xs text-muted-foreground">
            jeszcze{" "}
            {daysLabel(Math.max(0, daysBetween(date, highlight.endsOn)))}
          </div>
        )}
      </>
    );
  }
  return (
    <>
      <div>
        sprzedaż: <b>{sales}</b>
      </div>
      {highlight.endedOn && (
        <>
          <div className="text-xs text-muted-foreground">
            do {dayLabel(highlight.endedOn)}
          </div>
          <div className="text-xs text-muted-foreground">
            {daysLabel(Math.max(0, daysBetween(highlight.endedOn, date)))} temu
          </div>
        </>
      )}
    </>
  );
}

function ColourRowView({
  model,
  choice,
  states,
  minimum,
  sortField,
  proposed,
  proposedSize,
  markProposed,
  expanded,
  date,
  handlers,
}: ColourRowProps) {
  const { colour } = model;
  const view = rowView(
    model,
    choice,
    states,
    () => bestOffer(model, states, minimum, sortField),
    proposedSize,
  );
  const { shown, all } = view;
  const checked = view.chosen.size > 0;
  const name = `${colour.model}, ${colour.colour}, rozmiar ${shown.map((o) => o.offer.size).join(" i ")}`;
  const busy = shown.some((o) => o.mark === "busy");
  const failed =
    !checked &&
    shown.some(
      (o) =>
        o.mark === "free" &&
        (o.state === "data_error" || o.state === "transient_error"),
    );
  const untouched = all.every((o) => o.mark === "free");
  const reasonTexts = [...new Set(shown.flatMap(reasons))];
  const freeCount = all.filter((o) => o.mark === "free").length;
  const multiple = choice?.multiple ?? false;
  const rank = (size: string) =>
    model.scored.find((s) => s.offer.size === size)?.score.score ?? 0;
  const clickable = !view.blocked;
  const toggle = () => handlers.toggleColour(colour, view.fallbackSize);
  const pick = (event: React.MouseEvent) => {
    // A drag over the name selects text to copy: it must not change the choice.
    if (clickable && window.getSelection()?.isCollapsed !== false) toggle();
    event.stopPropagation();
  };
  const cellClick = clickable ? "pick cursor-pointer" : "";
  const detailsId = `details-${colour.id}`;
  const switchId = `multiple-${colour.id}`;

  return (
    <Fragment>
      <tr
        id={rowId(colour.id)}
        className={cn(
          "scroll-mt-[calc(var(--bar-h)+5rem)] [&:has(.pick:hover)>.pick]:bg-brand/20",
          checked && "bg-brand/10",
        )}
      >
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the checkbox in this cell is the keyboard way to the same action */}
        <td
          className={cn(
            "border-b p-0 align-top",
            expanded && "border-b-transparent",
            checked && "shadow-[inset_3px_0_0_var(--brand)]",
            cellClick,
          )}
          onClick={pick}
        >
          <div className="flex justify-center py-3.5">
            <Checkbox
              checked={checked}
              disabled={view.blocked}
              aria-label={name}
              onClick={(event) => event.stopPropagation()}
              onCheckedChange={toggle}
            />
          </div>
        </td>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the checkbox of the row is the keyboard way to the same action */}
        <td
          className={cn(
            "border-b px-2 py-1.5 align-top",
            expanded && "border-b-transparent",
            cellClick,
          )}
          onClick={pick}
        >
          <div className="flex min-w-0 gap-2">
            <Photo url={colour.imageUrl} />
            <div className="min-w-0 wrap-anywhere">
              <div className="font-medium">{colour.model}</div>
              <div>{colour.colour}</div>
              <VariantSku sku={colour.sku} />
              {colour.createdOn && (
                <div className="text-xs text-muted-foreground">
                  dodano {dayLabel(colour.createdOn)}
                </div>
              )}
            </div>
          </div>
        </td>
        <td
          className={cn(
            "border-b border-l px-2 py-1.5 align-top",
            expanded && "border-b-transparent",
          )}
        >
          {shown.map((o, index) => (
            <div
              key={o.offer.offerId}
              className="grid min-h-8 grid-cols-[56px_84px_46px_58px_64px_58px] items-center tabular-nums [&>:not(:first-child)]:pr-2 [&>:not(:first-child)]:text-right"
            >
              <span className="whitespace-nowrap text-lg font-bold">
                {o.offer.size}
              </span>
              {number(o.offer.orders, "text-xl font-bold")}
              {number(o.offer.pairs, "text-lg font-medium")}
              {number(o.offer.visits, "text-lg font-medium")}
              {number(o.offer.watchers, "text-lg font-medium")}
              <span>
                <button
                  type="button"
                  id={index === 0 ? scoreButtonId(colour.id) : undefined}
                  aria-expanded={expanded}
                  aria-controls={expanded ? detailsId : undefined}
                  aria-label={`Ocena ${o.score.score}, pokaż punkty`}
                  onClick={() => handlers.toggleScore(colour.id, false)}
                  className="inline-flex items-center gap-0.5 rounded-xs px-1 py-0.5 text-muted-foreground outline-none hover:bg-foreground/15 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {o.score.score}
                  <ChevronDown
                    aria-hidden="true"
                    className={cn("size-4", expanded && "rotate-180")}
                  />
                </button>
              </span>
            </div>
          ))}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {view.blocked &&
              (busy ? (
                <span className="flex items-center gap-2 text-sm">
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 animate-spin motion-reduce:animate-none"
                  />
                  {shown.some((o) => o.state === "needs_check")
                    ? "wymaga sprawdzenia"
                    : "włączanie w tle"}
                </span>
              ) : (
                <span className="flex items-center gap-2 text-sm text-success">
                  <Check aria-hidden="true" className="size-4" />
                  wyróżniona
                </span>
              ))}
            {failed && (
              <span className="flex items-center gap-2 text-sm">
                <CircleAlert
                  aria-hidden="true"
                  className="size-4 text-destructive"
                />
                nie włączono
              </span>
            )}
            {markProposed && proposed && (
              <Badge variant="outline">proponowany kolor</Badge>
            )}
            {shown.some((o) => o.offer.orders > 0) && (
              <Badge variant="secondary">ma zamówienie</Badge>
            )}
            {model.isNew && untouched && (
              <Badge variant="outline">nowy, bez wyróżnień</Badge>
            )}
            {reasonTexts.map((text) => (
              <span
                key={text}
                className="flex gap-1.5 text-[0.8125rem] leading-[1.125rem]"
              >
                <TriangleAlert
                  aria-hidden="true"
                  className="mt-0.5 size-3.5 shrink-0 text-accent"
                />
                <span>{text}</span>
              </span>
            ))}
          </div>
        </td>
        <td
          className={cn(
            "border-b border-l px-2 py-1.5 align-top",
            expanded && "border-b-transparent",
          )}
        >
          <div className="grid min-h-8 grid-cols-[78px_68px_1fr] items-start tabular-nums">
            <span className="pr-2 text-right leading-8">
              {number(colour.orders, "text-lg font-medium")}
            </span>
            <span className="pr-2 text-right leading-8">
              <span
                className={cn(
                  "text-lg font-medium",
                  colour.orders === 0 && "font-normal text-muted-foreground",
                )}
              >
                {conversionLabel(colour.orders, colour.visits)}
              </span>
            </span>
            <div className="pt-1.5 pl-2 text-sm leading-5">
              <HighlightCell model={model} all={all} date={date} />
            </div>
          </div>
        </td>
        <td
          className={cn(
            "border-b border-l px-2 py-1.5 align-top",
            expanded && "border-b-transparent",
          )}
        >
          <SizeGrid
            colour={colour}
            all={all}
            shown={shown}
            chosen={view.chosen}
            onSize={handlers.clickSize}
          />
          {checked && freeCount > 1 && (
            <label
              htmlFor={switchId}
              className="mt-1.5 inline-flex cursor-pointer items-center gap-2 text-[0.8125rem]"
            >
              <Switch
                id={switchId}
                checked={multiple}
                onCheckedChange={(next) =>
                  handlers.setMultiple(colour, next, rank)
                }
              />
              Kilka rozmiarów
            </label>
          )}
        </td>
      </tr>
      {expanded && (
        <ScoreBreakdown
          id={detailsId}
          model={model}
          shown={shown}
          onCollapse={() => handlers.toggleScore(colour.id, true)}
        />
      )}
    </Fragment>
  );
}

/** One colour: the chosen offer with its numbers, the whole colour and the sizes. Renders again only when its own data changes. */
export default memo(ColourRowView);
