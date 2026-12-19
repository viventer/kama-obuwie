import {
  type AutomationRun,
  MAX_SKIPPED_MODELS,
  MIN_CATEGORIES,
  type Proposal,
  type SkipReason,
} from "../schemas";
import { listOf } from "./pick";

// Which models the nightly automation may publish (automat/spec.md).

/** Two categories of the panel with the same category of Allegro count as one. */
export const allegroCategoryCount = ({
  model,
  slots,
}: Pick<Proposal, "model" | "slots">): number =>
  new Set([model, ...slots].map(({ category }) => category.allegroCategoryId))
    .size;

/** The age alone, by the rule of the tab "Nowe": the day 30 days before `day` still counts, no date does not. */
export const isYoungEnough = (listedOn: string | null, day: string): boolean =>
  listOf(
    {
      model: { listedOn },
      slots: Array(MIN_CATEGORIES - 1),
      coveredOffers: [],
    },
    day,
  ) === "new";

/** What was left out of a run: the fields of `AutomationRun`. */
export type Skipped = {
  skipped: NonNullable<AutomationRun["skipped"]>;
  skippedModels: AutomationRun["skippedModels"];
};

/** Counts one more model. */
export function addSkipped(
  before: Skipped,
  model: AutomationRun["skippedModels"][number],
): Skipped {
  const { reason } = model;
  return {
    skipped: { ...before.skipped, [reason]: before.skipped[reason] + 1 },
    skippedModels: [...before.skippedModels, model].slice(
      0,
      MAX_SKIPPED_MODELS,
    ),
  };
}

/** The models with a correction that waits on the list of the panel. The automation leaves them to people. */
export const editedKeys = (onPanelList: Iterable<Proposal>): Set<string> =>
  new Set(
    [...onPanelList]
      .filter(
        ({ edited, parts }) => edited && parts.some((part) => !part.published),
      )
      .map(({ key }) => key),
  );

/**
 * The proposals of a fresh check that the automation may publish: of the list "new" only. Models too old for it are not
 * counted as skipped.
 */
export function chooseProposals(
  proposals: Proposal[],
  {
    today,
    edited,
    active,
  }: {
    /** The day of the check in Warsaw. */
    today: string;
    edited: ReadonlySet<string>;
    /** Models with a part in another background action. */
    active: ReadonlySet<string>;
  },
): { chosen: Proposal[] } & Skipped {
  const chosen: Proposal[] = [];
  let left: Skipped = {
    skipped: { edited: 0, partial: 0, categories: 0, active: 0 },
    skippedModels: [],
  };
  for (const proposal of proposals) {
    if (!isYoungEnough(proposal.model.listedOn, today)) continue;
    const reason = reasonToSkip(proposal);
    if (reason)
      left = addSkipped(left, {
        key: proposal.key,
        name: proposal.model.name,
        reason,
      });
    else if (proposal.list === "new") chosen.push(proposal);
  }
  return { chosen, ...left };

  function reasonToSkip(proposal: Proposal): SkipReason | null {
    if (edited.has(proposal.key)) return "edited";
    if (proposal.coveredOffers.length > 0) return "partial";
    if (allegroCategoryCount(proposal) < MIN_CATEGORIES) return "categories";
    if (active.has(proposal.key)) return "active";
    return null;
  }
}
