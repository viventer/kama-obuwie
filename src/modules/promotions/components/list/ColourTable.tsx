import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OfferStates } from "../contract";
import type { Choices } from "../selection";
import ColourRow, { type RowHandlers } from "./ColourRow";
import type { ColourModel, Sort, SortField } from "./model";

/** What every row of a table needs besides its own colour. */
export type RowContext = {
  choices: Choices;
  statesByColour: ReadonlyMap<string, OfferStates>;
  minimum: number;
  sortField: SortField;
  /** Colour id → the size proposed for it. */
  proposedSizes: ReadonlyMap<string, string>;
  markProposed: boolean;
  expandedId: string | null;
  date: string;
  /** The most sizes in one colour: the column of the grid is as wide as that many sizes need. */
  maxSizes: number;
  handlers: RowHandlers;
};

export type Group = {
  key: string;
  title: string | null;
  models: ColourModel[];
};

/** Rows of one group or of the whole table. */
function Rows({
  models,
  context,
}: {
  models: ColourModel[];
  context: RowContext;
}) {
  return models.map((model) => (
    <ColourRow
      key={model.colour.id}
      model={model}
      choice={context.choices.get(model.colour.id)}
      states={context.statesByColour.get(model.colour.id)}
      minimum={context.minimum}
      sortField={context.sortField}
      proposed={context.proposedSizes.has(model.colour.id)}
      proposedSize={context.proposedSizes.get(model.colour.id)}
      markProposed={context.markProposed}
      expanded={context.expandedId === model.colour.id}
      date={context.date}
      handlers={context.handlers}
    />
  ));
}

function SortButton({
  field,
  label,
  name,
  sort,
  onSort,
}: {
  field: SortField;
  label: string;
  /** The name read aloud when it differs from the visible one. */
  name?: string;
  sort: Sort;
  onSort: (field: SortField) => void;
}) {
  const active = sort.field === field;
  const direction = active ? (sort.ascending ? ", rosnąco" : ", malejąco") : "";
  return (
    <span>
      <button
        type="button"
        aria-label={`Sortuj: ${name ?? label}${direction}`}
        onClick={() => onSort(field)}
        className={cn(
          "inline-flex items-center gap-px whitespace-nowrap rounded-xs text-inherit outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50",
          active && "font-bold text-foreground",
        )}
      >
        {label}
        {active && (
          <ChevronDown
            aria-hidden="true"
            className={cn("size-3", sort.ascending && "rotate-180")}
          />
        )}
      </button>
    </span>
  );
}

const th =
  "sticky top-[var(--bar-h)] z-10 border-b bg-background px-2 py-1.5 text-left align-bottom text-xs leading-4 font-medium";
const blockName = "mb-1 text-sm";

function Head({
  sort,
  onSort,
}: {
  sort?: Sort;
  onSort?: (field: SortField) => void;
}) {
  const field = (id: SortField, label: string, name?: string) =>
    sort && onSort ? (
      <SortButton
        field={id}
        label={label}
        name={name}
        sort={sort}
        onSort={onSort}
      />
    ) : (
      <span>{label}</span>
    );
  return (
    <thead>
      <tr>
        <th className={th}>
          <span className="sr-only">Wybór</span>
        </th>
        <th className={th}>{sort ? field("date", "Data dodania") : "Kolor"}</th>
        <th className={cn(th, "border-l")}>
          <div className={blockName}>Wybrana oferta, 30 dni</div>
          <div className="grid grid-cols-[56px_84px_46px_58px_64px_58px] items-center text-muted-foreground [&>:not(:first-child)]:pr-2 [&>:not(:first-child)]:text-right">
            <span>Rozmiar</span>
            {field("orders", "Zamówienia")}
            {field("pairs", "Pary")}
            {field("visits", "Wizyty")}
            {field("watchers", "Ulubione")}
            {field("score", "Ocena")}
          </div>
        </th>
        <th className={cn(th, "border-l")}>
          <div className={blockName}>Cały kolor, 30 dni</div>
          <div className="grid grid-cols-[78px_68px_1fr] items-center text-muted-foreground [&>:not(:last-child)]:pr-2 [&>:not(:last-child)]:text-right [&>:last-child]:pl-2">
            {field("colourOrders", "Zamówienia", "Zamówienia koloru")}
            {field("conversion", "Konwersja")}
            {field("highlight", "Wyróżnienie")}
          </div>
        </th>
        <th className={cn(th, "border-l")}>
          <div className={blockName}>Rozmiary koloru</div>
          <div className="text-muted-foreground">
            Kliknij rozmiar, żeby go wybrać
          </div>
        </th>
      </tr>
    </thead>
  );
}

/** A button that gets the focus backwards must not stop under the sticky bar and the sticky header. */
const rows = "[&_button]:scroll-mt-[calc(var(--bar-h)+5rem)]";

const table =
  "w-full table-fixed border-separate border-spacing-0 text-sm leading-5";

/** Width of one size in the grid; the labels and the padding of the cell come on top. */
const SIZE_PX = 26;
/** More sizes than this scroll inside the cell of the grid, so the name keeps its width (about 180 px at 1366 px). */
const MAX_SIZES_IN_VIEW = 10;

function Columns({ maxSizes }: { maxSizes: number }) {
  // The mockup's 23.6% holds up to 7 sizes at 1366 px. More need a fixed width: a fixed table ignores max() with a percent.
  const width =
    maxSizes <= 7
      ? "23.6%"
      : `${69 + 16 + Math.min(maxSizes, MAX_SIZES_IN_VIEW) * SIZE_PX}px`;
  return (
    <colgroup>
      <col className="w-[34px]" />
      <col />
      <col className="w-[382px]" />
      <col className="w-[268px]" />
      <col style={{ width }} />
    </colgroup>
  );
}

/** Groups of colours under their own titles ("Nowe", "Sprawdzone", "Wybrane"). Without sorting. */
export function GroupedTable({
  label,
  groups,
  context,
}: {
  label: string;
  groups: Group[];
  context: RowContext;
}) {
  return (
    <table aria-label={label} className={table}>
      <Columns maxSizes={context.maxSizes} />
      <Head />
      {groups.map((group) => (
        <tbody key={group.key} className={rows}>
          {group.title && (
            <tr>
              <th
                colSpan={5}
                scope="rowgroup"
                className="border-b px-2 pt-5 pb-2 text-left text-lg leading-6 font-medium"
              >
                {group.title}
              </th>
            </tr>
          )}
          <Rows models={group.models} context={context} />
        </tbody>
      ))}
    </table>
  );
}

/** One list with sortable headers. */
export function SortableTable({
  label,
  models,
  sort,
  onSort,
  context,
}: {
  label: string;
  models: ColourModel[];
  sort: Sort;
  onSort: (field: SortField) => void;
  context: RowContext;
}) {
  return (
    <table aria-label={label} className={table}>
      <Columns maxSizes={context.maxSizes} />
      <Head sort={sort} onSort={onSort} />
      <tbody className={rows}>
        <Rows models={models} context={context} />
      </tbody>
    </table>
  );
}
