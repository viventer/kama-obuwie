"use client";

import { Check, Clock, LoaderCircle, Pencil, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  clock,
  countLabel,
  inMinutes,
  pluralForm,
} from "@/modules/background-actions/format";
import type { SharedReasonGroup } from "@/modules/background-actions/group-reasons";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import type { BlockDialog } from "./ActionBlock";
import { ServiceLink } from "./dialogs";
import {
  BAD,
  CASES,
  FAILED_STATES,
  FOCUS_TARGET,
  fullName,
  GOOD,
  isActive,
  SPIN,
} from "./status";
import type { BlockOperations } from "./useBlockOperations";

/** What a row needs from its block. */
export type RowContext = {
  action: ActionSummary;
  viewerId: string;
  ops: BlockOperations;
  now: number;
  /** Opens a window; `opener` gets the focus back when the window is cancelled. */
  openDialog: (dialog: BlockDialog, opener: HTMLElement) => void;
  /** Moves the focus to the buttons of a row: the button that was clicked is gone after the change. */
  focusSteps: (rowKey: string) => void;
  /** More than one item waits for "Ponów": the buttons of the single ones are the main step. */
  manyTransient: boolean;
  announce: (message: string) => void;
  /** The noun of one item of this kind of action. */
  itemNoun: readonly [one: string, few: string, many: string];
};

export const stepsId = (actionId: string, rowKey: string) =>
  `steps-${actionId}-${rowKey}`;

const RowShell = ({ children }: { children: ReactNode }) => (
  <li className="grid min-h-14 grid-cols-[1.25rem_16rem_minmax(0,1fr)_auto] items-center gap-x-3.5 border-t px-3.5 py-2">
    {children}
  </li>
);

const Photo = ({ url }: { url?: string }) =>
  url ? (
    // biome-ignore lint/performance/noImgElement: a small thumbnail from the feature's own storage
    <img
      src={url}
      alt=""
      className="w-9 shrink-0 rounded-xs border bg-white object-cover"
    />
  ) : null;

const Steps = ({ id, children }: { id: string; children: ReactNode }) => (
  <div
    id={id}
    tabIndex={-1}
    className={`flex min-h-8 min-w-24 items-center justify-end gap-2 ${FOCUS_TARGET}`}
  >
    {children}
  </div>
);

const Status = ({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
    {icon}
    {children}
  </span>
);

/** The reason line of an item: what the service said, the attempts or the trace of what a person did. */
function reasonText(item: ActionItem, now: number): string {
  switch (item.state) {
    case "succeeded": {
      const parts = [
        item.confirmedBy &&
          item.confirmedAt &&
          `Oznaczone jako wykonane: ${item.confirmedBy.name}, ${clock(item.confirmedAt)}.`,
        item.result?.text,
        !item.confirmedBy &&
          item.retriedBy &&
          item.retriedAt &&
          `Ponowione o ${clock(item.retriedAt)}`,
      ];
      return parts.filter(Boolean).join(" ");
    }
    case "warning":
      return item.warning?.text ?? item.reason ?? "";
    case "skipped":
      return "zatrzymane przed rozpoczęciem";
    case "transient_error": {
      const attempts = `${item.attempts} ${pluralForm(item.attempts, ["próba", "próby", "prób"])}`;
      return `${(item.reason ?? "").replace(/\.$/, "")}. ${attempts}`;
    }
    case "retrying":
      return `${(item.reason ?? "Brak odpowiedzi").replace(/\.$/, "")}. Następna próba ${item.nextAttemptAt ? inMinutes(item.nextAttemptAt, now) : "wkrótce"}`;
    default:
      return item.reason ?? "";
  }
}

/** One item that needs a look: what it is, what happened, what to do. */
export function ItemRow({ item, ctx }: { item: ActionItem; ctx: RowContext }) {
  const { action, viewerId, ops, now } = ctx;
  // The call went through but no read shows its result yet: the row shows what is coming, not the old state.
  const coming = ops.awaiting.get(item.key);
  const shownState = coming ?? item.state;
  const kind = CASES[shownState];
  const Icon = kind.icon;
  const failed = !coming && FAILED_STATES.includes(item.state);
  const busy = ops.pending.has(item.key);
  const name = fullName(item);
  const label = (text: string) => `${text}: ${name}`;
  // Only a retry by a person counts: an item that ran for the first time after "Uruchom pominięte" was not retried.
  const repeated =
    item.retriedBy !== undefined &&
    item.retriedAt !== undefined &&
    failed &&
    item.updatedAt > item.retriedAt &&
    item.state !== "warning"
      ? `, ponowione o ${clock(item.retriedAt)}, wynik ten sam`
      : "";

  const retry = async () => {
    await ops.retry([item.key]);
    ctx.focusSteps(item.key);
  };
  const settle = async (done: () => Promise<unknown>, message: string) => {
    await done();
    ctx.announce(message);
    ctx.focusSteps(item.key);
  };

  const steps = () => {
    if (coming === "waiting")
      return (
        <Status icon={<Clock className="size-4" aria-hidden />}>czeka</Status>
      );
    if (coming === "succeeded")
      return (
        <Status icon={<Check className={`size-4 ${GOOD}`} aria-hidden />}>
          udane
        </Status>
      );
    const other =
      isActive(item) && item.retriedBy && item.retriedBy.id !== viewerId
        ? item.retriedBy
        : undefined;
    if (other)
      return (
        <Status
          icon={<LoaderCircle className={`size-4 ${SPIN}`} aria-hidden />}
        >
          {other.name} już to ponawia
        </Status>
      );
    switch (item.state) {
      case "data_error":
        return (
          <>
            {item.fix && (
              <Button asChild size="sm" variant="important">
                <Link href={item.fix.href} aria-label={label(item.fix.label)}>
                  <Pencil aria-hidden />
                  {item.fix.label}
                </Link>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={label("Ponów")}
              onClick={retry}
            >
              <RefreshCw aria-hidden />
              Ponów
            </Button>
          </>
        );
      case "transient_error":
        return (
          <Button
            type="button"
            size="sm"
            variant={ctx.manyTransient ? "outline" : "important"}
            disabled={busy}
            aria-label={label("Ponów")}
            onClick={retry}
          >
            <RefreshCw aria-hidden />
            Ponów
          </Button>
        );
      case "needs_check": {
        const { check } = item;
        return (
          <>
            {check && (
              <ServiceLink check={check} item={item} variant="important" />
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={label("Wykonało się")}
              onClick={(event) =>
                check?.number
                  ? ctx.openDialog(
                      { kind: "number", key: item.key },
                      event.currentTarget,
                    )
                  : settle(
                      () => ops.confirm(item.key),
                      `${name}: oznaczone jako wykonane`,
                    )
              }
            >
              Wykonało się
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={label("Nie wykonało się, ponów")}
              onClick={(event) =>
                ctx.openDialog(
                  { kind: "risk", key: item.key },
                  event.currentTarget,
                )
              }
            >
              Nie wykonało się, ponów
            </Button>
          </>
        );
      }
      case "warning":
        return item.warning ? (
          <Button
            type="button"
            size="sm"
            variant="important"
            disabled={busy}
            aria-label={label(item.warning.buttonLabel)}
            onClick={() =>
              settle(() => ops.resolveWarning(item.key), `${name}: wykonane`)
            }
          >
            <RefreshCw aria-hidden />
            {item.warning.buttonLabel}
          </Button>
        ) : null;
      case "running":
        return (
          <Status
            icon={<LoaderCircle className={`size-4 ${SPIN}`} aria-hidden />}
          >
            w toku
          </Status>
        );
      case "waiting":
        return (
          <Status icon={<Clock className="size-4" aria-hidden />}>czeka</Status>
        );
      case "succeeded":
        return (
          <Status icon={<Check className={`size-4 ${GOOD}`} aria-hidden />}>
            udane
          </Status>
        );
      default:
        return null;
    }
  };

  const text = coming ? "" : reasonText(item, now);
  const quiet = ["waiting", "running", "succeeded"].includes(shownState);
  const iconClass =
    shownState === "succeeded"
      ? GOOD
      : shownState === "running"
        ? SPIN
        : failed
          ? BAD
          : "text-muted-foreground";

  return (
    <RowShell>
      <Icon className={`size-5 justify-self-center ${iconClass}`} aria-hidden />
      <div className="flex min-w-0 items-center gap-2">
        <Photo url={item.imageUrl} />
        <div className="min-w-0">
          {item.href ? (
            <Link
              href={item.href}
              className="font-medium underline underline-offset-3 decoration-current/45 hover:decoration-current"
            >
              {item.name}
            </Link>
          ) : (
            <span className="font-medium">{item.name}</span>
          )}
          <p className="text-xs text-muted-foreground">
            {[item.group, item.description].filter(Boolean).join(", ")}
          </p>
        </div>
      </div>
      <div className="min-w-0">
        <p className="font-medium">
          {kind.label}
          {repeated && (
            <span className="text-muted-foreground">{repeated}</span>
          )}
        </p>
        {text && (
          <p className={quiet ? "text-muted-foreground" : undefined}>{text}</p>
        )}
        {!coming && item.state === "needs_check" && item.check && (
          <p>{item.check.repeatRisk}</p>
        )}
      </div>
      <Steps id={stepsId(action.id, item.key)}>{steps()}</Steps>
    </RowShell>
  );
}

const SIZE_FORMS = ["rozmiar", "rozmiary", "rozmiarów"] as const;

/** Items with the same reason in the same place: one row, one fix, one retry (spec §3.3). */
export function SharedReasonRow({
  group,
  items,
  ctx,
}: {
  group: SharedReasonGroup;
  items: ActionItem[];
  ctx: RowContext;
}) {
  const { action, ops } = ctx;
  const failed = items.filter((item) => item.state === "data_error");
  const active = items.filter(isActive);
  // After a retry the row shows those that are still wrong, so it cannot grow back to the old size.
  const shown = !active.length && failed.length ? failed : items;
  const first = shown[0];
  if (!first) return null;
  const sizes = shown.every((item) => item.name.startsWith("Rozmiar "));
  const heading = sizes
    ? `${shown.length} ${pluralForm(shown.length, SIZE_FORMS)}`
    : countLabel(shown.length, ctx.itemNoun);
  const groups = [...new Set(shown.map((item) => item.group))];
  const lines = groups.map((name) => {
    const names = shown
      .filter((item) => item.group === name)
      .map((item) => item.name.replace("Rozmiar ", ""));
    return `${name ? `${name}: ` : ""}${names.join(", ")}`;
  });
  const busy = failed.some((item) => ops.pending.has(item.key));
  const label = (text: string) => `${text}: ${heading}`;
  const id = stepsId(action.id, `shared:${group.fixKey}`);
  // "Ponów poprawione" went through, but no read shows the items running yet: the row says they wait.
  const queued = !active.length && failed.some((i) => ops.awaiting.has(i.key));
  const stillWrong = failed.length > 0 && !active.length && !queued;
  const retried = failed.find(
    (item) => item.retriedBy !== undefined && item.retriedAt !== undefined,
  );
  const repeated =
    stillWrong && retried?.retriedAt && retried.updatedAt > retried.retriedAt
      ? `, ponowione o ${clock(retried.retriedAt)}, wynik ten sam`
      : "";

  const retry = async () => {
    await ops.retry(failed.map((item) => item.key));
    document.getElementById(id)?.focus({ preventScroll: true });
  };

  const Icon = queued
    ? Clock
    : active.length
      ? LoaderCircle
      : stillWrong
        ? Pencil
        : Check;
  const iconClass = queued
    ? "text-muted-foreground"
    : active.length
      ? SPIN
      : stillWrong
        ? BAD
        : GOOD;
  return (
    <RowShell>
      <Icon className={`size-5 justify-self-center ${iconClass}`} aria-hidden />
      <div className="flex min-w-0 items-center gap-2">
        <Photo url={first.imageUrl} />
        <div className="min-w-0">
          <p className="font-medium">{heading}</p>
          {lines.map((line) => (
            <p key={line} className="text-xs text-muted-foreground">
              {line}
            </p>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        <p className="font-medium">
          {queued
            ? "Czeka na ponowienie"
            : active.length
              ? "Ponawianie"
              : stillWrong
                ? "Do poprawy"
                : "Udane"}
          {repeated && (
            <span className="text-muted-foreground">{repeated}</span>
          )}
        </p>
        <p className={stillWrong ? undefined : "text-muted-foreground"}>
          {active.length
            ? `gotowe ${items.length - active.length} z ${items.length}`
            : stillWrong
              ? group.reason
              : ""}
        </p>
        {stillWrong && (
          <p className="text-muted-foreground">
            Jedna poprawka dotyczy wszystkich.
          </p>
        )}
      </div>
      <Steps id={id}>
        {queued ? (
          <Status icon={<Clock className="size-4" aria-hidden />}>czeka</Status>
        ) : active.length ? (
          <Status
            icon={<LoaderCircle className={`size-4 ${SPIN}`} aria-hidden />}
          >
            w toku
          </Status>
        ) : stillWrong ? (
          <>
            <Button asChild size="sm" variant="important">
              <Link href={group.fix.href} aria-label={label(group.fix.label)}>
                <Pencil aria-hidden />
                {group.fix.label}
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              aria-label={label(`Ponów poprawione (${failed.length})`)}
              onClick={retry}
            >
              <RefreshCw aria-hidden />
              Ponów poprawione ({failed.length})
            </Button>
          </>
        ) : (
          <Status icon={<Check className={`size-4 ${GOOD}`} aria-hidden />}>
            udane
          </Status>
        )}
      </Steps>
    </RowShell>
  );
}
