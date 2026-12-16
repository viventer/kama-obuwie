"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ACTIONS_PAGE } from "@/modules/background-actions/components/indicator/logic";
import ActionBlock from "@/modules/background-actions/components/list/ActionBlock";
import { StaleBanner } from "@/modules/background-actions/components/list/PageStates";
import {
  useActionsPageOpen,
  useBackgroundActions,
} from "@/modules/background-actions/hooks/useBackgroundActions";
import type { RenewalWarning } from "@/modules/promotions/schemas";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import { actionCount } from "./format";
import {
  chooseShown,
  isHighlightAction,
  lastResult,
  STATUS_ID,
} from "./highlight-actions";
import RenewalWarnings from "./RenewalWarnings";

/** Changes of an action that make its loaded items old. */
const signatureOf = (action: ActionSummary) =>
  `${action.state}:${action.progressAt}:${Object.values(action.counts).join(",")}`;

/** States of an item that F9 shows with its own buttons: the page does not repeat them as a renewal warning. */
const OWN_BLOCK_STATES = new Set([
  "waiting",
  "running",
  "retrying",
  "needs_check",
  "warning",
]);

/**
 * Above the list: the background actions of highlights (the shared block of F9, with its details, retries and
 * warnings) and the highlights that will renew for money. The panel polls once for everything; this page only tells
 * that it shows these actions.
 */
export default function HighlightStatus({
  renewals,
}: {
  renewals: RenewalWarning[];
}) {
  const { data, error, refresh, loadAction } = useBackgroundActions();
  useActionsPageOpen({ shows: isHighlightAction });

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState<
    Record<string, { signature: string; items: ActionItem[] }>
  >({});
  const loading = useRef(new Set<string>());

  // The actions that are shown while the page is open, also after they end: the ones that ran when it was opened or
  // started later, and the newest one that ended in the last day, so whoever left the page comes back to the result.
  // The others that were already finished at the first read stay in the tab.
  const [openedHere, setOpenedHere] = useState<ReadonlySet<string>>(new Set());
  const finishedAtOpen = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const actions = data.actions.filter(isHighlightAction);
    finishedAtOpen.current ??= new Set(
      actions
        .filter((a) => a.state !== "running" && a !== lastResult(actions))
        .map((a) => a.id),
    );
    const fresh = actions
      .filter((a) => !finishedAtOpen.current?.has(a.id))
      .map((a) => a.id);
    setOpenedHere((now) =>
      fresh.every((id) => now.has(id)) ? now : new Set([...now, ...fresh]),
    );
  }, [data]);

  const actions = data?.actions.filter(isHighlightAction) ?? [];
  const { shown, hidden } = chooseShown(actions, openedHere);

  const itemsOf = (action: ActionSummary): ActionItem[] | undefined => {
    const polled = data?.items?.[action.id];
    if (polled && polled.length >= action.total) return polled;
    return loaded[action.id]?.items ?? polled;
  };

  // The poll carries the items of running and failed actions only. The details of any other are read when opened, and
  // again when the action changes.
  useEffect(() => {
    for (const action of shown) {
      const polled = data?.items?.[action.id];
      if (!expanded.has(action.id) || (polled && polled.length >= action.total))
        continue;
      const signature = signatureOf(action);
      if (
        loaded[action.id]?.signature === signature ||
        loading.current.has(action.id)
      )
        continue;
      loading.current.add(action.id);
      loadAction(action.id)
        .then((items) =>
          setLoaded((now) => ({ ...now, [action.id]: { signature, items } })),
        )
        .catch(() => undefined)
        .finally(() => loading.current.delete(action.id));
    }
  }, [expanded, data, loaded]);

  const toggle = (id: string, open: boolean) =>
    setExpanded((now) => {
      const next = new Set(now);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });

  const handled = new Set(
    shown.flatMap(
      (action) =>
        itemsOf(action)
          ?.filter((item) => OWN_BLOCK_STATES.has(item.state))
          .map((item) => item.key) ?? [],
    ),
  );

  return (
    <>
      <RenewalWarnings
        renewals={renewals.filter(({ offerId }) => !handled.has(offerId))}
      />
      <section
        id={STATUS_ID}
        tabIndex={-1}
        aria-label="Akcje wyróżnień"
        className="outline-none not-empty:mb-4 focus-visible:outline-2 focus-visible:outline-ring"
      >
        {error && <StaleBanner onRetry={() => refresh({ now: true })} />}
        {shown.length > 0 && (
          <ul className="m-0 list-none space-y-3 p-0">
            {shown.map((action) => (
              <ActionBlock
                key={action.id}
                action={action}
                items={itemsOf(action)}
                viewerId={data?.viewerId ?? ""}
                itemNoun={data?.nouns[action.type]}
                title={action.title}
                headingLevel="h2"
                expanded={expanded.has(action.id)}
                onExpandedChange={(open) => toggle(action.id, open)}
                onChanged={refresh}
              />
            ))}
          </ul>
        )}
        {hidden > 0 && (
          <p className="mt-3 text-sm text-muted-foreground">
            Jeszcze {actionCount(hidden)} wyróżnień do załatwienia:{" "}
            <Link href={ACTIONS_PAGE} className="underline">
              Akcje w tle
            </Link>
          </p>
        )}
      </section>
    </>
  );
}
