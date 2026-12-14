import { Check, Clock, LoaderCircle, SkipForward } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type {
  ActionItem,
  ActionSummary,
  ItemState,
} from "@/server/background-actions/types";
import { GOOD, SPIN } from "./status";

const LINES: Array<{
  state: ItemState;
  label: string;
  icon: (className: string) => ReactNode;
  className?: string;
}> = [
  {
    state: "succeeded",
    label: "Udane",
    icon: (c) => <Check className={c} aria-hidden />,
    className: GOOD,
  },
  {
    state: "running",
    label: "W toku",
    icon: (c) => <LoaderCircle className={c} aria-hidden />,
    className: SPIN,
  },
  {
    state: "waiting",
    label: "Czeka",
    icon: (c) => <Clock className={c} aria-hidden />,
  },
  {
    state: "skipped",
    label: "Pominięte",
    icon: (c) => <SkipForward className={c} aria-hidden />,
  },
];

const ItemLink = ({
  item,
  grouped,
}: {
  item: ActionItem;
  grouped: boolean;
}) => {
  const text =
    !grouped && item.description
      ? `${item.name}, ${item.description}`
      : item.name;
  return item.href ? (
    <Link
      href={item.href}
      className="underline underline-offset-3 decoration-current/45 hover:decoration-current"
    >
      {text}
    </Link>
  ) : (
    <span>{text}</span>
  );
};

/** Items without a problem: a short list of links per state. */
function Lines({ items, grouped }: { items: ActionItem[]; grouped: boolean }) {
  const wide = items.some((item) => item.description) && !grouped;
  return LINES.map(({ state, label, icon, className }) => {
    const these = items.filter((item) => item.state === state);
    if (!these.length) return null;
    return (
      <div
        key={state}
        className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-2 py-1"
      >
        <p className="flex items-center gap-1.5 self-start whitespace-nowrap">
          {icon(`size-4 ${className ?? "text-muted-foreground"}`)}
          {label} ({these.length})
        </p>
        <ul
          className={
            wide
              ? "grid grid-cols-[repeat(auto-fill,minmax(19.5rem,1fr))] gap-x-4 gap-y-1"
              : "flex flex-wrap gap-x-4 gap-y-1"
          }
        >
          {these.map((item) => (
            <li key={item.key}>
              <ItemLink item={item} grouped={grouped} />
            </li>
          ))}
        </ul>
      </div>
    );
  });
}

/**
 * The expanded part of a block: what went well, what runs, waits or was skipped. With groups (the colours of a model)
 * every group has its own part and the count of what succeeded in it.
 */
export function ActionDetails({
  id,
  action,
  items,
  all,
}: {
  id: string;
  action: ActionSummary;
  /** Items to show: those without a row of their own. */
  items: ActionItem[];
  /** Every item of the action, for the counts of a group. Missing in a search. */
  all?: ActionItem[];
}) {
  const names = action.groups ?? [];
  const hasGroups = names.length > 0;
  const parts = hasGroups
    ? [
        ...names,
        ...(items.some((item) => !item.group || !names.includes(item.group))
          ? [undefined]
          : []),
      ]
    : [undefined];
  return (
    <div id={id} className="border-t py-1 pr-3.5 pl-12">
      {parts.map((name) => {
        const these = hasGroups
          ? items.filter((item) =>
              name === undefined
                ? !item.group || !names.includes(item.group)
                : item.group === name,
            )
          : items;
        if (hasGroups && !these.length) return null;
        if (!hasGroups)
          return <Lines key="all" items={these} grouped={false} />;
        const whole = (all ?? items).filter((item) =>
          name === undefined ? !item.group : item.group === name,
        );
        const done = whole.filter((item) => item.state === "succeeded").length;
        const photo = whole.find((item) => item.imageUrl)?.imageUrl;
        return (
          <div
            key={name ?? "other"}
            className="grid grid-cols-[16rem_minmax(0,1fr)] gap-x-3.5 py-2 not-first:border-t"
          >
            <div className="flex items-center gap-2 self-start">
              {photo && (
                // biome-ignore lint/performance/noImgElement: a small thumbnail from the feature's own storage
                <img
                  src={photo}
                  alt=""
                  className="w-9 shrink-0 rounded-xs border bg-white object-cover"
                />
              )}
              <div>
                <p className="font-medium first-letter:uppercase">
                  {name ?? "Pozostałe"}
                </p>
                <p className="text-xs text-muted-foreground">
                  udane {done} z {whole.length}
                </p>
              </div>
            </div>
            <div>
              <Lines items={these} grouped />
            </div>
          </div>
        );
      })}
    </div>
  );
}
