import "server-only";

import type { AiCorrection, AiTask } from "./types";

/**
 * Prices in USD. With fallback models: the highest price of them all, because the reservation must cover every model
 * that may answer.
 */
export type AiModelConfig = {
  /** `provider/model` of AI Gateway. */
  model: string;
  /** Tried in order when the model fails. */
  fallbacks: string[];
} & (
  | { kind: "text"; inputPerMTok: number; outputPerMTok: number }
  | { kind: "image"; perImage: number }
);

/** Features add their models here, after the owner has accepted the cost (spec D10). */
export const AI_MODELS = {
  // The cheapest paid text model with structured output (prices of 2026-12-15, tech-notes.md §4).
  demo: {
    kind: "text",
    model: "mistral/mistral-nemo",
    fallbacks: [],
    inputPerMTok: 0.029,
    outputPerMTok: 0.03,
  },
} as const satisfies Record<string, AiModelConfig>;

export type AiModelKey = keyof typeof AI_MODELS;

/**
 * The highest cost of one call in USD (spec §5.3): for the reservation, and for the price next to a button (F5). A
 * correction costs more, because it also sends the previous version.
 */
export function estimateCost<Input>(
  _task: AiTask<Input>,
  _input: Input,
  _correction?: AiCorrection,
): number {
  throw new Error("not implemented");
}
