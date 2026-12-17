import type {
  AiLimitScope,
  AiLimits,
  AiProposalState,
  AiProposalView,
  AiVersionView,
} from "@/server/ai/types";

/**
 * What the hook shows, worked out from what the server said and from what the person did since. Pure, so the hook and
 * the static preview of the test page draw the same states.
 */

/** A refusal by a limit that the hook keeps until `resetsAt` or `refresh()` (see `AiProposalControls.limits`). */
export type Refusal = { scope: AiLimitScope; resetsAt: string };

/** A generation that this page started and the server has not confirmed yet: it shows the field as generating. */
export type LocalGeneration = { instruction: string | null };

export type ProposalSnapshot = {
  state: AiProposalState;
  versions: AiVersionView[];
  selected: AiVersionView | null;
  accepted: AiProposalView["accepted"];
  instruction: string | null;
  limits: AiLimits;
};

/** What a field makes. Only images have the threshold of images (F5). */
export type AiMedia = "text" | "image";

/** The limit that stops the buttons. The company budget wins, then the one of images: they block for longer. */
export function activeLimit(
  limits: AiLimits,
  media: AiMedia = "text",
): AiLimitScope | null {
  if (limits.company === "LIMIT") return "COMPANY";
  if (media === "image" && limits.images === "LIMIT") return "IMAGES";
  if (limits.user === "LIMIT") return "USER";
  return null;
}

/** When the limit `scope` starts again. IMAGES belongs to the monthly budget. */
export const resetsAtOf = (limits: AiLimits, scope: AiLimitScope): string =>
  scope === "USER" ? limits.resetsAt.user : limits.resetsAt.company;

export const isGenerating = (state: AiProposalState): boolean =>
  state === "GENERATING" || state === "FIXING";

/** The number of the newest version, to notice that a new one has arrived. */
export const newestVersion = (view: AiProposalView): number =>
  view.versions.reduce((newest, version) => Math.max(newest, version.n), 0);

function withRefusal(limits: AiLimits, refusal: Refusal | null): AiLimits {
  if (!refusal) return limits;
  if (refusal.scope === "IMAGES")
    return {
      ...limits,
      images: "LIMIT",
      resetsAt: { ...limits.resetsAt, company: refusal.resetsAt },
    };
  const field = refusal.scope === "USER" ? "user" : "company";
  return {
    ...limits,
    [field]: "LIMIT",
    resetsAt: { ...limits.resetsAt, [field]: refusal.resetsAt },
  };
}

export function snapshotOf({
  proposal,
  limits,
  userSelected,
  generation,
  refusal,
}: {
  proposal: AiProposalView;
  limits: AiLimits;
  /** The version chosen with the arrows, null until the person picks one. */
  userSelected: number | null;
  generation: LocalGeneration | null;
  refusal: Refusal | null;
}): ProposalSnapshot {
  const { versions } = proposal;
  const selected =
    versions.find((version) => version.n === userSelected) ??
    versions.find((version) => version.n === proposal.current) ??
    versions.at(-1) ??
    null;

  let state = proposal.state;
  if (generation) {
    state = generation.instruction ? "FIXING" : "GENERATING";
  } else if (state === "PROPOSAL" || state === "ACCEPTED") {
    // The server says about the version it considers current. The person may look at another one.
    state = !selected
      ? "NONE"
      : proposal.accepted?.n === selected.n
        ? "ACCEPTED"
        : "PROPOSAL";
  }

  return {
    state,
    versions,
    selected,
    accepted: proposal.accepted,
    instruction: generation
      ? generation.instruction
      : state === "FIXING"
        ? proposal.instruction
        : null,
    limits: withRefusal(limits, refusal),
  };
}
