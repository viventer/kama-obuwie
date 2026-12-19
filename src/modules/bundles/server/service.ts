import "server-only";

import { getPolandDateString } from "@/lib/datetime";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  getActiveItems,
  getFailedActions,
  personOf,
  resolveReplacedAction,
  startBackgroundAction,
} from "@/server/background-actions/service";
import type { ActionSummary } from "@/server/background-actions/types";
import { AppError, logError } from "@/server/errors";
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
import { readBundles, readCheckId, saveProposal } from "./store";
import { refuseDuringRun } from "./work";

export {
  BUSY,
  cancelAutomationRun,
  confirmAutomationRun,
  RUN_RETRIES,
  RunBusyError,
  runBundleAutomation,
  setBundleAutomation,
  startAutomationRun,
} from "./automation";
export { checkOperation } from "./check";
export { publishOperation } from "./publish";
export { startPublish } from "./start-publish";

const STALE =
  "Te propozycje są już nieaktualne. Sprawdź listę i spróbuj ponownie.";
const CHANGED = "Ktoś zmienił tę propozycję. Sprawdź listę i spróbuj ponownie.";

/**
 * Starts `bundle-check`. Refuses while another check or a run of the automation works or anything is being published, and when it would drop a
 * correction that the person has not seen (`discardedEdits`). Closes the checks that failed before.
 */
export async function startCheck(
  actor: Actor,
  { id, season, discardedEdits }: StartCheckInput,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  await refuseDuringRun();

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

  await requireSeenEdits(discardedEdits);

  const action = await startBackgroundAction(actor, checkOperation, {
    id,
    title: "Propozycje zestawów",
    items: [
      {
        key: CHECK_ITEM_KEY,
        name: "Sprawdzenie ofert i zestawów",
        href: "/admin-panel/offers/bundles",
      },
    ],
    settings: { season, previousCheckId: await readCheckId() },
  });
  // The new check has started: a failure here only leaves an old entry on the list.
  await resolveEarlierChecks(actor, id).catch((error) =>
    logError("bundles.resolveReplacedAction", error),
  );
  return action;
}

/** A saved check that cannot be read has no correction that could be shown, so nothing to agree to. */
async function requireSeenEdits(
  discardedEdits: StartCheckInput["discardedEdits"],
): Promise<void> {
  const seen = new Set(
    discardedEdits.map(({ key, version }) => `${key} ${version}`),
  );
  const unseen = [...((await readBundles())?.proposals.values() ?? [])].filter(
    ({ key, version, edited, parts }) =>
      edited &&
      parts.some((part) => !part.published) &&
      !seen.has(`${key} ${version}`),
  );
  if (unseen.length === 0) return;
  throw new AppError(
    "CONFLICT",
    `Ktoś poprawił w międzyczasie: ${unseen.map(({ model }) => model.name).join(", ")}. Sprawdź listę i przygotuj propozycje jeszcze raz.`,
  );
}

/** A new check does the work of the failed ones, so they stop counting in "Akcje w tle". */
async function resolveEarlierChecks(actor: Actor, id: string): Promise<void> {
  const by = await personOf(actor);
  for (const failed of await getFailedActions(CHECK_OPERATION_TYPE))
    if (failed.id !== id) await resolveReplacedAction(failed.id, by);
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
