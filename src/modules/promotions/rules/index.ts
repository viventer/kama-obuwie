/**
 * Which offers are worth a highlight (docs/new-version/features/F7-wyroznienia/spec.md §2). Pure functions, the same
 * on the server and in the browser. `date` is always `PromotionView.date`, a calendar day `YYYY-MM-DD`.
 * Points and thresholds: `config.ts`. Scoring: `score.ts`. Proposals: `proposals.ts`. Season: `season.ts`.
 */
export { pickProposals } from "./proposals";
export type { CriterionScore, OfferScore } from "./score";
export { isNewColour, scoreOffer } from "./score";
export { seasonIndex } from "./season";
