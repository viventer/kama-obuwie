import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  getActiveItems,
  startBackgroundAction,
} from "@/server/background-actions/service";
import type { ActionSummary } from "@/server/background-actions/types";
import { AppError } from "@/server/errors";
import { chosenSlots, listOf } from "../rules/pick";
import {
  CHECK_ITEM_KEY,
  CHECK_OPERATION_TYPE,
  type Proposal,
  PUBLISH_OPERATION_TYPE,
  parsePartItemKey,
  type StartCheckInput,
  type UpdateProposalInput,
} from "../schemas";
import { checkOperation } from "./check";
import { readBundles, saveProposal } from "./store";

export { checkOperation } from "./check";
export { publishOperation } from "./publish";
export { startPublish } from "./start-publish";

const STALE =
  "Te propozycje są już nieaktualne. Odśwież stronę i popraw propozycję jeszcze raz.";
const CHANGED =
  "Ktoś zmienił tę propozycję. Odśwież stronę i popraw ją jeszcze raz.";

/** Starts `bundle-check`. Refuses while another check works or anything is being published. */
export async function startCheck(
  actor: Actor,
  { id, season }: StartCheckInput,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");

  const [publishing, checking] = await Promise.all([
    getActiveItems(PUBLISH_OPERATION_TYPE),
    getActiveItems(CHECK_OPERATION_TYPE),
  ]);
  if (Object.keys(publishing).length > 0)
    throw new AppError(
      "CONFLICT",
      "Trwa publikacja zestawów. Przygotuj nowe propozycje, gdy się skończy.",
    );
  // The same id again is a double click: `startBackgroundAction` returns its action.
  const running = checking[CHECK_ITEM_KEY];
  if (running && running !== id)
    throw new AppError(
      "CONFLICT",
      "Propozycje są już przygotowywane. Poczekaj na koniec.",
    );

  const previousCheckId = (await readBundles())?.check.id ?? null;
  return startBackgroundAction(actor, checkOperation, {
    id,
    title: "Propozycje zestawów",
    items: [
      {
        key: CHECK_ITEM_KEY,
        name: "Sprawdzenie ofert i zestawów",
        href: "/admin-panel/offers/bundles",
      },
    ],
    settings: { season, previousCheckId },
  });
}

/**
 * Replaces the slots of a proposal and returns it with its new version. Refuses models that are not candidates of the
 * check, slots against spec §3.3, a version other than the current one, a proposal that is being published, and any change
 * while a check works, because the check would drop it.
 */
export async function updateProposal(
  actor: Actor,
  { checkId, key, version, slots }: UpdateProposalInput,
): Promise<Proposal> {
  authorize(actor, "panel.access");

  const [checking, publishing] = await Promise.all([
    getActiveItems(CHECK_OPERATION_TYPE),
    getActiveItems(PUBLISH_OPERATION_TYPE),
  ]);
  if (checking[CHECK_ITEM_KEY])
    throw new AppError(
      "CONFLICT",
      "Trwa przygotowywanie nowych propozycji, więc tej poprawki nie zapisaliśmy. Poczekaj na koniec.",
    );
  if (
    Object.keys(publishing).some(
      (itemKey) => parsePartItemKey(itemKey).key === key,
    )
  )
    throw new AppError(
      "CONFLICT",
      "Ta propozycja jest właśnie publikowana. Poczekaj na koniec publikacji.",
    );

  const stored = await readBundles();
  const proposal = stored?.proposals.get(key);
  if (
    !stored ||
    stored.check.id !== checkId ||
    !proposal ||
    proposal.parts.every((part) => part.published)
  )
    throw new AppError("CONFLICT", STALE);
  if (proposal.version !== version) throw new AppError("CONFLICT", CHANGED);

  const chosen = chosenSlots(
    slots.map((slot) => slot.modelKeys),
    stored.candidates,
    proposal.model,
  );
  if (typeof chosen === "string") throw new AppError("INVALID", chosen);

  const changed = { ...proposal, slots: chosen };
  changed.list = listOf(
    changed,
    getPolandDateString(new Date(stored.check.finishedAt)),
  );
  const saved = await saveProposal(checkId, version, changed);
  if (saved.status === "stale") throw new AppError("CONFLICT", STALE);
  if (saved.status === "conflict") throw new AppError("CONFLICT", CHANGED);
  return { ...changed, version: saved.version, edited: true };
}
