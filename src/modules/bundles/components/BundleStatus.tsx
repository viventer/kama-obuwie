"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ACTIONS_PAGE } from "@/modules/background-actions/components/indicator/logic";
import ActionBlock from "@/modules/background-actions/components/list/ActionBlock";
import { StaleBanner } from "@/modules/background-actions/components/list/PageStates";
import type { BackgroundActionsState } from "@/modules/background-actions/hooks/useBackgroundActions";
// Pure rules of the block above a list, nothing of highlights in them: the same actions stand here.
import {
  chooseShown,
  lastResult,
} from "@/modules/promotions/components/action/highlight-actions";
import type {
  ActionItem,
  ActionSummary,
} from "@/server/background-actions/types";
import { isManualPublishAction } from "../hooks/useBundleActions";
import { pluralForm } from "./format";

/** The focus goes here when the confirmation closes after the start of an action. */
export const STATUS_ID = "bundle-status";

const signatureOf = (action: ActionSummary) =>
  `${action.state}:${action.progressAt}:${Object.values(action.counts).join(",")}`;

/**
 * Above the list: the actions of publishing with the shared block of F9. The same rules as above the list of highlights:
 * an action stays while the page is open, also after it ends.
 */
export default function BundleStatus({
  source: { data, error, refresh, loadAction },
}: {
  source: BackgroundActionsState;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState<
    Record<string, { signature: string; items: ActionItem[] }>
  >({});
  const loading = useRef(new Set<string>());

  const [openedHere, setOpenedHere] = useState<ReadonlySet<string>>(new Set());
  const finishedAtOpen = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const actions = data.actions.filter(isManualPublishAction);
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

  const actions = data?.actions.filter(isManualPublishAction) ?? [];
  const { shown, hidden } = chooseShown(actions, openedHere);

  const itemsOf = (action: ActionSummary): ActionItem[] | undefined => {
    const polled = data?.items?.[action.id];
    if (polled && polled.length >= action.total) return polled;
    return loaded[action.id]?.items ?? polled;
  };

  // The poll carries the items of running and failed actions only.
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

  return (
    <section
      id={STATUS_ID}
      tabIndex={-1}
      aria-label="Akcje zestawów"
      // The margin takes back the gap of the page while there is nothing here.
      className="outline-none empty:-mt-4 focus-visible:outline-2 focus-visible:outline-ring"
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
          Jeszcze {hidden} {pluralForm(hidden, ["akcja", "akcje", "akcji"])}{" "}
          publikacji do załatwienia:{" "}
          <Link href={ACTIONS_PAGE} className="underline">
            Akcje w tle
          </Link>
        </p>
      )}
    </section>
  );
}
