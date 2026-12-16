"use client";

import { useState } from "react";
import { isReady } from "../components/model";
import type { Proposal } from "../schemas";

/**
 * The chosen proposals. By default those of the tab "Nowe". What the person chose stays through changes of the data:
 * nothing they unchecked comes back. One that was sent to publishing, whose publishing failed, or that was seen outside
 * "Nowe" and got there by a change, is not chosen by itself. Only proposals that are on the list and can be published
 * count.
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
  // Both never choose a proposal by itself again, by check: a new check makes new proposals.
  /** Sent to publishing. */
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  /** Failed, or seen outside "Nowe": also after the reason is gone, and after it comes back to "Nowe". */
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const inCheck = (key: string) => `${checkId}:${key}`;

  const markSent = (keys: string[]) => {
    setSent((now) => new Set([...now, ...keys.map(inCheck)]));
    setChoices((now) => {
      const next = new Map(now);
      for (const key of keys) if (next.get(key)) next.delete(key);
      return next;
    });
  };
  // Also one sent by somebody else. Its tick goes too.
  const newlyBusy = [...busy].filter((key) => !sent.has(inCheck(key)));
  if (newlyBusy.length > 0) markSent(newlyBusy);
  const newlyHeld = [
    ...failed,
    ...proposals.filter(({ list }) => list !== "new").map(({ key }) => key),
  ].filter((key) => !held.has(inCheck(key)));
  if (newlyHeld.length > 0)
    setHeld((now) => new Set([...now, ...newlyHeld.map(inCheck)]));

  // The sets have the new keys from the next render, which follows at once.
  const isChecked = (proposal: Proposal): boolean =>
    !busy.has(proposal.key) &&
    isReady(proposal) &&
    (choices.get(proposal.key) ??
      (proposal.list === "new" &&
        !sent.has(inCheck(proposal.key)) &&
        !held.has(inCheck(proposal.key))));

  return {
    selected: proposals.filter(isChecked),
    isChecked,
    markSent,
    setChecked: (key: string, checked: boolean) =>
      setChoices((now) => new Map(now).set(key, checked)),
  };
}
