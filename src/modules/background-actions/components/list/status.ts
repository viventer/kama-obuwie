import {
  CheckCheck,
  CircleAlert,
  CircleCheck,
  CircleStop,
  Clock,
  LoaderCircle,
  type LucideIcon,
  Pencil,
  RefreshCw,
  Search,
  SkipForward,
  TriangleAlert,
} from "lucide-react";
import type {
  ActionItem,
  ActionState,
  ActionSummary,
  ItemState,
} from "@/server/background-actions/types";

// Red and green from the tokens, shifted towards the text colour: the tokens alone lack contrast on the card.
export const BAD =
  "text-[color-mix(in_oklab,var(--destructive)_65%,var(--foreground))]";
export const GOOD =
  "text-[color-mix(in_oklab,var(--success)_75%,var(--foreground))]";
export const SPIN = "animate-spin motion-reduce:animate-none";
export const FOCUS_TARGET =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Nothing short of a failure of the item: needs a person or retries itself. */
export const FAILED_STATES: ItemState[] = [
  "data_error",
  "transient_error",
  "needs_check",
  "warning",
];
const ROW_STATES: ItemState[] = [...FAILED_STATES, "retrying"];

export const isFailed = (item: ActionItem) =>
  FAILED_STATES.includes(item.state);
/** A case: an item that gets its own row instead of a link in the expanded list. */
export const isCase = (item: ActionItem) => ROW_STATES.includes(item.state);
export const isActive = (item: ActionItem) =>
  item.state === "waiting" ||
  item.state === "running" ||
  item.state === "retrying";

export const fullName = ({ name, group }: ActionItem) =>
  group ? `${name}, ${group}` : name;

/** The kind of a case: its name, icon and the place in the action (the last one is settled by one button). */
export const CASES: Record<
  ItemState,
  { label: string; icon: LucideIcon; order: number }
> = {
  data_error: { label: "Do poprawy", icon: Pencil, order: 0 },
  needs_check: { label: "Wymaga sprawdzenia", icon: Search, order: 1 },
  warning: {
    label: "Udane, ale zostało coś do zrobienia",
    icon: TriangleAlert,
    order: 2,
  },
  transient_error: { label: "Do ponowienia", icon: RefreshCw, order: 3 },
  retrying: { label: "Ponowi się samo", icon: Clock, order: 4 },
  waiting: { label: "Czeka na ponowienie", icon: Clock, order: 5 },
  running: { label: "Ponawianie", icon: LoaderCircle, order: 5 },
  succeeded: { label: "Udane", icon: CircleCheck, order: 5 },
  skipped: { label: "Pominięte", icon: SkipForward, order: 5 },
};

export const ACTION_ICONS: Record<
  ActionState,
  { icon: LucideIcon; className: string }
> = {
  failed: { icon: CircleAlert, className: BAD },
  running: { icon: LoaderCircle, className: SPIN },
  succeeded: { icon: CircleCheck, className: GOOD },
  stopped: { icon: CircleStop, className: "text-muted-foreground" },
  resolved: { icon: CheckCheck, className: "text-muted-foreground" },
};

/** The numbers the band and the dialogs talk about, read from the counters of the summary. */
export function tally({ counts, total }: ActionSummary) {
  return {
    total,
    /** Has a result, whatever it is. */
    done: total - counts.waiting - counts.running - counts.retrying,
    succeeded: counts.succeeded + counts.warning,
    /** An error, "needs check" or a warning: what a person has to look at. */
    failed:
      counts.data_error +
      counts.transient_error +
      counts.needs_check +
      counts.warning,
    transient: counts.transient_error,
    skipped: counts.skipped,
    /** Items a stop would skip. */
    waiting: counts.waiting + counts.retrying,
    running: counts.running,
  };
}

/** Only warnings are left: everything ran, but something has to be finished by hand. */
export const onlyWarnings = (action: ActionSummary) =>
  action.state === "failed" &&
  action.counts.data_error +
    action.counts.transient_error +
    action.counts.needs_check ===
    0;

export type Section = "failed" | "running" | "finished";

export const SECTIONS: Array<{ id: Section; title: string }> = [
  { id: "failed", title: "Nieudane" },
  { id: "running", title: "Trwające" },
  { id: "finished", title: "Zakończone, ostatnie 7 dni" },
];

export const sectionOf = ({ state }: ActionSummary): Section =>
  state === "failed" ? "failed" : state === "running" ? "running" : "finished";

/** Titles of these kinds are only the name of a model or an import, so the tab says what happened. */
const PREFIXED_TYPES = ["listing", "background-removal"];

export const actionTitle = (
  { type, title }: ActionSummary,
  labels: Record<string, string>,
) =>
  PREFIXED_TYPES.includes(type) && labels[type]
    ? `${labels[type]}: ${title}`
    : title;
