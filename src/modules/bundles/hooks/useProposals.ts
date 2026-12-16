"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ActionResult } from "@/server/action";
import { updateProposalAction } from "../actions";
import type { BundlesView, Proposal, UpdateProposalInput } from "../schemas";

const NO_ANSWER = "Brak odpowiedzi serwera. Sprawdź, czy zmiana się zapisała.";

export type SaveResult = { proposal: Proposal } | { error: string };

/**
 * The proposals of the page with the changes saved here that the data of the page does not show yet, so the next change
 * always sends the newest version. One change of a proposal at a time.
 */
export function useProposals(view: BundlesView) {
  const router = useRouter();
  const checkId = view.check?.id;
  const [saved, setSaved] = useState<ReadonlyMap<string, Proposal>>(new Map());
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  // Read at once: a second click in the same moment is ignored.
  const inFlight = useRef(new Set<string>());

  const proposals = view.proposals.map((proposal) => {
    const mine = saved.get(`${checkId}:${proposal.key}`);
    return mine && mine.version > proposal.version ? mine : proposal;
  });

  /** Null: a change of this proposal is on its way already, nothing was sent. */
  const save = async (
    proposal: Proposal,
    slots: UpdateProposalInput["slots"],
  ): Promise<SaveResult | null> => {
    if (!checkId || inFlight.current.has(proposal.key)) return null;
    inFlight.current.add(proposal.key);
    setSaving(new Set(inFlight.current));
    const result: ActionResult<Proposal> | null = await updateProposalAction({
      checkId,
      key: proposal.key,
      version: proposal.version,
      slots,
    }).catch(() => null);
    inFlight.current.delete(proposal.key);
    setSaving(new Set(inFlight.current));
    if (result?.ok) {
      setSaved((now) =>
        new Map(now).set(`${checkId}:${proposal.key}`, result.data),
      );
      return { proposal: result.data };
    }
    // Somebody else changed it, or the answer was lost: show what the server has now.
    router.refresh();
    return { error: result ? result.error.message : NO_ANSWER };
  };

  return { proposals, saving, save };
}
