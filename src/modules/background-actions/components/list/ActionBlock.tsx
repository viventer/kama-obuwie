"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ITEM_FORMS } from "@/modules/background-actions/format";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import { ActionBand } from "./ActionBand";
import { ActionDetails } from "./ActionDetails";
import { ItemRow, type RowContext, SharedReasonRow, stepsId } from "./CaseRows";
import { decisionNotice } from "./dialogNotice";
import { NumberDialog, RepeatRiskDialog, StopDialog } from "./dialogs";
import {
  buildRows,
  EMPTY_LAYOUT,
  extendLayout,
  layoutRows,
  type Row,
  type RowLayout,
  rowId,
  rowItems,
} from "./rows";
import { isCase, isFailed } from "./status";
import { useBlockOperations } from "./useBlockOperations";

/** Failed rows visible before "Pokaż pozostałe": a failure of Allegro on 100 offers must not cover the page. */
const VISIBLE_ROWS = 5;

export type BlockDialog =
  | { kind: "stop" }
  | { kind: "number"; key: string }
  | { kind: "risk"; key: string };

export type ActionBlockProps = {
  action: ActionSummary;
  /**
   * The items the caller has. The rows are made of the failed ones; the expanded list needs all of them
   * (`items.length === action.total`), and says "Wczytywanie" until it has them.
   */
  items: ActionItem[] | undefined;
  /** The viewer, for "Anna już to ponawia". */
  viewerId: string;
  /** The noun of one item in the forms for 1, 2–4 and 5 and more: "zamówienie", "zamówienia", "zamówień". */
  itemNoun?: readonly [one: string, few: string, many: string];
  title: string;
  /** The heading level of the title in the page it stands in. */
  headingLevel?: "h2" | "h3";
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  /** After a change made here: read the state again. */
  onChanged: () => void;
  /**
   * Rows keep their order while the data changes (K18). They are made again when this number changes: the list was laid
   * out again.
   */
  layoutVersion?: number;
  /** `items` are only those that match a search: shown one by one, without a shared-reason row. */
  narrowed?: boolean;
  /** The block was reached from the indicator or a message. */
  highlighted?: boolean;
};

type Layout = { version: number; ready: boolean; rows: RowLayout };

/**
 * One action as a band with its rows (spec §3.3): the failed items with what to do, and the rest after the expansion.
 * The tab lists these; the model card of F1 and the page of F7 use the same block, so nothing here depends on the
 * filters of the tab.
 */
export default function ActionBlock({
  action,
  items,
  viewerId,
  itemNoun = ITEM_FORMS,
  title,
  headingLevel = "h3",
  expanded,
  onExpandedChange,
  onChanged,
  layoutVersion = 0,
  narrowed = false,
  highlighted = false,
}: ActionBlockProps) {
  const [message, setMessage] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [compact, setCompact] = useState(false);
  // The window and the item as it was when the window opened: the window stays whatever the reads bring (K18).
  const [dialog, setDialog] = useState<{
    dialog: BlockDialog;
    opener: HTMLElement;
    item?: ActionItem;
  } | null>(null);
  // Where the focus goes when the window closes: where the person clicked, or the row that changed.
  const closeFocus = useRef<string | null>(null);
  const ops = useBlockOperations(action, {
    onChanged,
    announce: setMessage,
    items,
  });

  const [layout, setLayout] = useState<Layout>({
    version: layoutVersion,
    ready: false,
    rows: EMPTY_LAYOUT,
  });
  let current = layout;
  if (items) {
    const remake =
      !layout.ready ||
      layout.version !== layoutVersion ||
      // After "Ponów nieudane" the finished rows would cover those that are left.
      (compact &&
        action.state !== "running" &&
        !showAll &&
        layout.rows.keys.length > VISIBLE_ROWS &&
        items.some(
          (item) => layout.rows.keys.includes(item.key) && !isCase(item),
        ));
    if (remake) {
      current = {
        version: layoutVersion,
        ready: true,
        rows: layoutRows(items, action.groups),
      };
    } else {
      const rows = extendLayout(layout.rows, items);
      if (rows !== layout.rows) current = { ...layout, rows };
    }
    if (current !== layout) setLayout(current);
    if (compact && action.state !== "running") setCompact(false);
  }

  const known = items ?? [];
  const rows = buildRows(current.rows, known, !narrowed);
  const collapsed = action.state === "resolved" && !expanded && !narrowed;
  const shownRows = collapsed ? [] : rows;
  const visible = narrowed ? shownRows : shownRows.slice(0, VISIBLE_ROWS);
  const rest = narrowed ? [] : shownRows.slice(VISIBLE_ROWS);
  const hiddenFailed = rest.flatMap(rowItems).filter(isFailed).length;
  const failedRows = shownRows.filter((row) =>
    rowItems(row).some(isFailed),
  ).length;

  const rowKeys = new Set(current.rows.keys);
  const calm = known.filter((item) => !isCase(item) && !rowKeys.has(item.key));
  const complete = known.length >= action.total;
  const canExpand =
    !narrowed &&
    (action.total - rowKeys.size > 0 || action.state === "resolved");
  const detailsId = `details-${action.id}`;
  const titleId = `title-${action.id}`;
  const showDetails = (expanded && !narrowed) || (narrowed && calm.length > 0);

  // Announce what a retry came to, for those who do not see the row change.
  const previous = useRef(new Map<string, string>());
  useEffect(() => {
    if (!items) return;
    if (items.length < 20)
      for (const item of items) {
        const was = previous.current.get(item.key);
        if (!item.retriedAt || (was !== "running" && was !== "waiting"))
          continue;
        if (item.state === "succeeded")
          setMessage(
            `${item.name}${item.group ? `, ${item.group}` : ""}: udane`,
          );
        else if (isFailed(item))
          setMessage(
            `${item.name}${item.group ? `, ${item.group}` : ""}: nadal nieudane`,
          );
      }
    previous.current = new Map(items.map((item) => [item.key, item.state]));
  }, [items]);

  const itemOf = (key: string) => known.find((item) => item.key === key);
  const focusById = (id: string) =>
    document.getElementById(id)?.focus({ preventScroll: true });
  const ctx: RowContext = {
    action,
    viewerId,
    ops,
    now: Date.now(),
    openDialog: (next, opener) => {
      closeFocus.current = null;
      setDialog({
        dialog: next,
        opener,
        item: next.kind === "stop" ? undefined : itemOf(next.key),
      });
    },
    focusSteps: (rowKey) => focusById(stepsId(action.id, rowKey)),
    manyTransient: action.counts.transient_error > 1,
    announce: setMessage,
    itemNoun,
  };

  const closeDialog = (focusId?: string) => {
    closeFocus.current = focusId ?? null;
    setDialog(null);
  };
  const onCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    if (closeFocus.current) focusById(closeFocus.current);
    // The button that opened the window may be gone after a change: the buttons of its row take the focus.
    else if (dialog?.opener.isConnected)
      dialog.opener.focus({ preventScroll: true });
    else if (dialog?.dialog.kind !== "stop" && dialog)
      focusById(stepsId(action.id, dialog.dialog.key));
  };
  const open = dialog?.dialog;
  const dialogItem = dialog?.item;
  const notice =
    open && open.kind !== "stop"
      ? decisionNotice(itemOf(open.key), viewerId, items !== undefined)
      : undefined;

  const renderRow = (row: Row) =>
    row.kind === "item" ? (
      <ItemRow key={rowId(row)} item={row.item} ctx={ctx} />
    ) : (
      <SharedReasonRow
        key={rowId(row)}
        group={row.group}
        items={row.items}
        ctx={ctx}
      />
    );

  return (
    <li
      id={`akcja-${action.id}`}
      className={`scroll-m-4 border text-sm leading-5 not-first:border-t-0 ${highlighted ? "relative outline-2 outline-offset-1 outline-ring" : ""}`}
    >
      <ActionBand
        action={action}
        title={title}
        headingLevel={headingLevel}
        titleId={titleId}
        now={ctx.now}
        ops={ops}
        expanded={expanded}
        canExpand={canExpand}
        detailsId={detailsId}
        failedRows={failedRows}
        onToggle={() => onExpandedChange(!expanded)}
        onStop={(opener) => ctx.openDialog({ kind: "stop" }, opener)}
        onRetryFailed={async () => {
          await ops.retryFailed();
          setCompact(true);
          focusById(titleId);
        }}
        onResolve={async () => {
          await ops.markResolved();
          onExpandedChange(false);
          setShowAll(false);
          setMessage(`${title}: załatwione`);
          focusById(titleId);
        }}
        onRunSkipped={async () => {
          await ops.runSkipped();
          focusById(titleId);
        }}
      />
      {!items && (action.state === "failed" || action.state === "running") && (
        <p role="status" className="border-t px-3.5 py-2 text-muted-foreground">
          Wczytywanie elementów…
        </p>
      )}
      {visible.length > 0 && (
        <ul className="m-0 list-none p-0">{visible.map(renderRow)}</ul>
      )}
      {showDetails &&
        (complete || narrowed ? (
          <ActionDetails
            id={detailsId}
            action={action}
            items={calm}
            all={narrowed ? undefined : known}
          />
        ) : (
          <p
            id={detailsId}
            role="status"
            className="border-t px-3.5 py-2 text-muted-foreground"
          >
            Wczytywanie elementów…
          </p>
        ))}
      {narrowed && (
        <p className="border-t px-3.5 py-1.5 pl-10 text-muted-foreground">
          Pokazano tylko pasujące: {known.length} z {action.total}
        </p>
      )}
      {rest.length > 0 && (
        // One button in one place: the focus stays on it when it opens and closes the rest.
        <div className="border-t px-3.5 py-1.5 pl-10">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            <ChevronDown className={showAll ? "rotate-180" : ""} aria-hidden />
            {showAll ? "Ukryj" : "Pokaż"} pozostałe (
            {hiddenFailed || rest.length})
          </Button>
        </div>
      )}
      {showAll && rest.length > 0 && (
        <ul className="m-0 list-none p-0">{rest.map(renderRow)}</ul>
      )}
      <p role="status" className="sr-only">
        {message}
      </p>

      {open?.kind === "stop" && (
        <StopDialog
          action={action}
          title={title}
          itemNoun={itemNoun}
          onCancel={() => closeDialog()}
          onConfirm={async () => {
            const refusal = await ops.stop();
            if (!refusal) closeDialog(titleId);
            return refusal;
          }}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      )}
      {open?.kind === "risk" && dialogItem?.check && (
        <RepeatRiskDialog
          item={dialogItem}
          check={dialogItem.check}
          notice={notice}
          onCancel={() => closeDialog()}
          onConfirm={async () => {
            const refusal = await ops.retryDecided(dialogItem.key);
            if (!refusal) closeDialog(stepsId(action.id, dialogItem.key));
            return refusal;
          }}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      )}
      {open?.kind === "number" && dialogItem?.check && (
        <NumberDialog
          item={dialogItem}
          check={dialogItem.check}
          notice={notice}
          onCancel={() => closeDialog()}
          onSubmit={async (number) => {
            const error = await ops.confirm(dialogItem.key, number);
            if (!error) {
              setMessage(
                `${dialogItem.name}${dialogItem.group ? `, ${dialogItem.group}` : ""}: oznaczone jako wykonane`,
              );
              closeDialog(stepsId(action.id, dialogItem.key));
            }
            return error;
          }}
          onCloseAutoFocus={onCloseAutoFocus}
        />
      )}
    </li>
  );
}
