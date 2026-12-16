"use client";

import { useState } from "react";
import { isReady } from "../components/model";
import type { Proposal } from "../schemas";

/**
 * The chosen proposals. By default those of the tab "Nowe". What the person chose stays through changes of the data:
 * nothing they unchecked comes back. One that was sent to publishing, or whose last publishing failed, is not chosen
 * again by itself, and only proposals that are on the list and can be published count.
 */
export function useSelection(
  checkId: string | undefined,
  proposals: Proposal[],
  busy: ReadonlySet<string>,
  failed: ReadonlySet<string>,
) {
  const [choices, setChoices] = useState<ReadonlyMap<string, boolean>>(
    new Map(),
  );
  /** Sent to publishing, by check: a new check makes new proposals. */
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const sentKey = (key: string) => `${checkId}:${key}`;

  const markSent = (keys: string[]) => {
    setSent((now) => new Set([...now, ...keys.map(sentKey)]));
    setChoices((now) => {
      const next = new Map(now);
      for (const key of keys) if (next.get(key)) next.delete(key);
      return next;
    });
  };
  // Also one sent by somebody else.
  const newlyBusy = [...busy].filter((key) => !sent.has(sentKey(key)));
  if (newlyBusy.length > 0) markSent(newlyBusy);

  const isChecked = (proposal: Proposal): boolean =>
    !busy.has(proposal.key) &&
    isReady(proposal) &&
    (choices.get(proposal.key) ??
      (proposal.list === "new" &&
        !failed.has(proposal.key) &&
        !sent.has(sentKey(proposal.key))));

  return {
    selected: proposals.filter(isChecked),
    isChecked,
    markSent,
    setChecked: (key: string, checked: boolean) =>
      setChoices((now) => new Map(now).set(key, checked)),
  };
}
