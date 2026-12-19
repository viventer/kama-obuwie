/**
 * "Modele do sprawdzenia" of the automation: its failed parts and warnings, kept only as items of F9. Here is how they
 * are shown and what closes them: the proof that our bundle is displayed in every active offer of the failed part, or a
 * newer attempt with the same offers. Parts are compared by their offers, their numbers change with the colours.
 */
import "server-only";

import { fetchOffersById } from "@/integrations/allegro/bundle-offers";
import { allegroOfferUrl } from "@/integrations/allegro/promo-options";
import type { Actor } from "@/server/auth/permissions";
import {
  getAction,
  getActionItems,
  getActiveItems,
  getFailedActions,
  personOf,
  settleItem,
} from "@/server/background-actions/service";
import type { ActionItem } from "@/server/background-actions/types";
import { isYoungEnough } from "../rules/automation";
import {
  type AutomationIssue,
  automationActionId,
  isAutomationAction,
  type Proposal,
  type ProposalPart,
  PUBLISH_OPERATION_TYPE,
  parsePartItemKey,
} from "../schemas";
import { saysUnconfirmed } from "./publish-checks";
import { readBundles } from "./store";

const SYSTEM: Actor = { kind: "system", name: "qstash" };

type OpenItem = {
  actionId: string;
  /** When its action started: tells a newer attempt from a late "Ponów" of an old one. */
  startedAt: number;
  runId: string;
  modelKey: string;
  item: ActionItem;
  /** Null when the snapshot of the run has expired: then nothing can prove that the problem is gone. */
  proposal: Proposal | null;
  part: ProposalPart | null;
};

/** Unresolved problems, those of the newest run first. Also of an action that works again because of "Ponów" of another part. */
async function readOpenItems(): Promise<OpenItem[]> {
  const working = new Set(
    Object.values(await getActiveItems(PUBLISH_OPERATION_TYPE)).filter(
      isAutomationAction,
    ),
  );
  const [failed, running] = await Promise.all([
    getFailedActions(PUBLISH_OPERATION_TYPE),
    Promise.all([...working].map(getAction)),
  ]);
  const actions = new Map(
    [...failed, ...running]
      .filter((action) => action !== null)
      .filter(({ id }) => isAutomationAction(id))
      .map(({ id, startedAt }) => [id, startedAt]),
  );
  const open = await Promise.all(
    [...actions].map(async ([actionId, startedAt]): Promise<OpenItem[]> => {
      const items = (await getActionItems(actionId)).filter(({ state }) =>
        ["data_error", "transient_error", "warning"].includes(state),
      );
      if (items.length === 0) return [];
      const runId = actionId.slice(automationActionId("").length);
      const stored = await readBundles(runId);
      return items.map((item) => {
        const { key, number } = parsePartItemKey(item.key);
        const proposal = stored?.proposals.get(key) ?? null;
        const part = proposal?.parts.find((p) => p.number === number) ?? null;
        return {
          actionId,
          startedAt,
          runId,
          modelKey: key,
          item,
          proposal,
          part,
        };
      });
    }),
  );
  return open.flat().sort((a, b) => b.startedAt - a.startedAt);
}

// ---------- What closes them ----------

async function settle(
  { actionId, item }: OpenItem,
  text: string,
): Promise<boolean> {
  return settleItem({ id: actionId, type: PUBLISH_OPERATION_TYPE }, item, {
    by: await personOf(SYSTEM),
    text,
  });
}

const PROVEN = "Wasz zestaw wyświetla się już w tych ofertach";
const REPLACED = "Zastąpione nowszą próbą";

export type Evidence = {
  isActive: (offerId: string) => boolean;
  /** Our bundle is displayed in the offer. */
  showsOurs: (offerId: string) => boolean;
  /** When the read started: a later failure is not answered by it. */
  readAt: number;
};

/** An ended offer proves nothing, also when all of them have ended. */
function isProven({ item, part }: OpenItem, evidence: Evidence): boolean {
  const active = part?.offerIds.filter(evidence.isActive) ?? [];
  return (
    item.updatedAt < evidence.readAt &&
    active.length > 0 &&
    active.every(evidence.showsOurs)
  );
}

const offersOf = ({ offerIds }: ProposalPart): string =>
  [...offerIds].sort().join(" ");

type Attempt = Pick<OpenItem, "proposal" | "part">;

/** This attempt deleted an automatic bundle of the part and created none: the model may have no bundle at all. */
const leftWithoutBundle = ({ proposal, part }: Attempt): boolean =>
  part?.published === false &&
  proposal?.automaticBundles.some(
    ({ deleted, offerIds }) =>
      deleted && offerIds.some((id) => part.offerIds.includes(id)),
  ) === true;

/** A newer problem with the same offers takes the place of an older one, unless it would hide that the model has no bundle. */
const replaces = (newer: Attempt[], older: Attempt): boolean =>
  newer.length > 0 &&
  (!leftWithoutBundle(older) ||
    newer.some(
      (attempt) => attempt.part?.published || leftWithoutBundle(attempt),
    ));

/** After a full check of Allegro, manual or automatic. */
export async function settleAfterCheck(evidence: Evidence): Promise<void> {
  /** Newer problems that stay, by their offers. */
  const newer = new Map<string, OpenItem[]>();
  for (const open of await readOpenItems()) {
    if (isProven(open, evidence)) await settle(open, PROVEN);
    else if (open.part) {
      const offers = offersOf(open.part);
      const same = newer.get(offers) ?? [];
      if (replaces(same, open)) await settle(open, REPLACED);
      else newer.set(offers, [...same, open]);
    }
  }
}

/** After a bundle was published, by a person or the automation. `displayedIds`: the offers that display it. */
export async function settleAfterPublishing(
  modelKey: string,
  displayedIds: string[],
  signal: AbortSignal,
): Promise<void> {
  const open = (await readOpenItems()).filter(
    (item) => item.modelKey === modelKey && item.part,
  );
  if (open.length === 0) return;
  const readAt = Date.now();
  const offers = await fetchOffersById(
    [...new Set(open.flatMap(({ part }) => part?.offerIds ?? []))],
    signal,
  );
  const displayed = new Set(displayedIds);
  const evidence: Evidence = {
    isActive: (id) => offers.get(id)?.status === "ACTIVE",
    showsOurs: (id) => displayed.has(id),
    readAt,
  };
  for (const item of open)
    if (isProven(item, evidence)) await settle(item, PROVEN);
}

/** A part of a run has just failed, or got a warning: the older problems with the same offers say nothing new. */
export async function replaceOlderIssues(
  actionId: string,
  failed: { proposal: Proposal; part: ProposalPart },
): Promise<void> {
  const own = await getAction(actionId);
  if (!own) return;
  const offers = offersOf(failed.part);
  for (const open of await readOpenItems())
    if (
      open.startedAt < own.startedAt &&
      open.part &&
      offersOf(open.part) === offers &&
      replaces([failed], open)
    )
      await settle(open, REPLACED);
}

// ---------- The view ----------

/** One row per model. `nextNight`: the day of the next 4:00 in Warsaw, `enabled`: whether it will run. */
export async function readIssues({
  enabled,
  nextNight,
  partlyCovered,
}: {
  enabled: boolean;
  nextNight: string;
  /** Models left out of the last run, because some sizes have our bundle. */
  partlyCovered: ReadonlySet<string>;
}): Promise<AutomationIssue[]> {
  const byModel = new Map<string, OpenItem[]>();
  for (const open of await readOpenItems())
    byModel.set(open.modelKey, [...(byModel.get(open.modelKey) ?? []), open]);

  const issues = [...byModel].map(([key, items]): AutomationIssue => {
    const [newest] = items;
    const kinds = items.map(kindOf);
    const kind =
      (["unconfirmed", "failed"] as const).find((k) => kinds.includes(k)) ??
      "warning";
    const { proposal } = newest;
    return {
      key,
      name: proposal?.model.name ?? newest.item.name,
      failedAt: new Date(
        Math.max(...items.map(({ item }) => item.updatedAt)),
      ).toISOString(),
      runId: newest.runId,
      kind,
      reasons: [...new Set(items.map(reasonOf))],
      next: nextOf(),
      href: newest.part
        ? allegroOfferUrl(newest.part.offerIds[0])
        : (newest.item.result?.href ?? null),
    };

    function nextOf(): AutomationIssue["next"] {
      // A model with a bundle in some of its sizes is left to people, so no night will come back to it.
      if (kind === "warning") return "warning";
      if (partlyCovered.has(key) || proposal?.parts.some((p) => p.published))
        return "by_hand";
      // A snapshot outlives the age limit, so without one the model is too old.
      if (!isYoungEnough(proposal?.model.listedOn ?? null, nextNight))
        return "too_old";
      return enabled ? "night" : "off";
    }
  });
  return issues.sort((a, b) => Date.parse(b.failedAt) - Date.parse(a.failedAt));
}

const reasonOf = ({ item }: OpenItem): string =>
  (item.state === "warning" ? item.warning?.text : item.reason) ??
  "Nie udało się opublikować zestawu.";

function kindOf(open: OpenItem): AutomationIssue["kind"] {
  if (open.item.state === "warning") return "warning";
  const mayBeSent = !open.part || open.part.sentOfferIds !== null;
  return mayBeSent && saysUnconfirmed(reasonOf(open))
    ? "unconfirmed"
    : "failed";
}
