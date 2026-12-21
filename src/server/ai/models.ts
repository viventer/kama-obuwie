import "server-only";

import { z } from "zod";
import { buildTaskMessage, rulesAtLimit } from "./task";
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
  | {
      kind: "image";
      /** `providerOptions.openai.quality` of the call. */
      quality: "low" | "medium" | "high";
      /** The highest cost of one image, for the reservation. */
      perImage: number;
      /** The usual cost, shown next to the button (F5 spec §4). */
      typicalPerImage: number;
    }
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
  // F2, accepted by the owner on 2026-12-15.
  parameters: {
    kind: "text",
    model: "openai/gpt-6-luna",
    fallbacks: ["anthropic/claude-haiku-5.5"],
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
  },
  // F3. Both models cost the same (prices of 2026-12-15).
  titles: {
    kind: "text",
    model: "openai/gpt-6-luna",
    fallbacks: ["anthropic/claude-haiku-5.5"],
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
  },
  // F4, accepted by the owner on 2026-12-16. Both models cost the same.
  descriptions: {
    kind: "text",
    model: "openai/gpt-6.2-sol",
    fallbacks: ["anthropic/claude-sonnet-5.5"],
    inputPerMTok: 2,
    outputPerMTok: 10,
  },
  specification: {
    kind: "text",
    model: "openai/gpt-6-luna",
    fallbacks: ["anthropic/claude-haiku-5.5"],
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
  },
  // F4 questions before writing, accepted by the owner on 2026-12-17.
  descriptionQuestions: {
    kind: "text",
    model: "openai/gpt-6-luna",
    fallbacks: ["anthropic/claude-haiku-5.5"],
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
  },
  // F10, accepted by the owner on 2026-12-15. Both models cost the same and have providers with Zero Data Retention.
  replies: {
    kind: "text",
    model: "openai/gpt-6.2-sol",
    fallbacks: ["anthropic/claude-sonnet-5.5"],
    inputPerMTok: 2,
    outputPerMTok: 10,
  },
  // F5, accepted by the owner on 2026-12-16. Prices of the gateway (2026-12-17): input 5 USD, output 30 USD per 1M
  // tokens. Not measured yet (no paid credits on dev): see F5 tech-notes.md, "Do sprawdzenia przy pierwszej próbie".
  // perImage: a portrait 1280 × 1920 (about 3200 output tokens) with 6 input images of at most 2000 tokens and the
  // prompt, plus 20%. typicalPerImage: the price the owner accepted for a square with 3 photos.
  photos: {
    kind: "image",
    model: "openai/gpt-image-2.6-sunburst",
    fallbacks: [],
    quality: "high",
    perImage: 0.2,
    typicalPerImage: 0.11,
  },
  // F5, the scenes of a photo in use. Both models cost the same (prices of 2026-12-15).
  photoScenes: {
    kind: "text",
    model: "openai/gpt-6-luna",
    fallbacks: ["anthropic/claude-haiku-5.5"],
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
  },
} as const satisfies Record<string, AiModelConfig>;

export type AiModelKey = keyof typeof AI_MODELS;

export const modelOf = (task: Pick<AiTask, "model">): AiModelConfig =>
  AI_MODELS[task.model];

/** The price next to the button of an image task (F5 spec §4). */
export function typicalImageCost(task: Pick<AiTask, "id" | "model">): number {
  const config = modelOf(task);
  if (config.kind !== "image")
    throw new Error(`AI task ${task.id} has no image model`);
  return config.typicalPerImage;
}

/**
 * The highest cost of one call in USD (spec §5.3): for the reservation, and for the price next to a button (F5). A
 * correction costs more, because it also sends the previous version.
 */
export function estimateCost<Input>(
  task: AiTask<Input>,
  input: Input,
  correction?: AiCorrection,
): number {
  const config = modelOf(task);
  if (config.kind === "image" && task.kind === "image") return config.perImage;
  if (config.kind === "image" || task.kind === "image")
    throw new Error(`AI task ${task.id} has a model of another kind`);

  // The rules of the panel are read only by the worker: the estimate counts every field at its limit.
  const message = buildTaskMessage(task, input, correction, rulesAtLimit(task));
  // The AI SDK sends this schema with the prompt, in the same form.
  const schema = z.toJSONSchema(task.output(input), {
    target: "draft-7",
    io: "input",
  });
  const characters =
    message.system.length +
    message.prompt.length +
    JSON.stringify(schema).length;
  return tokensCost(config, {
    tokensIn:
      Math.ceil(characters / CHARACTERS_PER_TOKEN) +
      (message.images?.length ?? 0) * TOKENS_PER_INPUT_IMAGE,
    tokensOut: task.maxOutputTokens,
  });
}

const CHARACTERS_PER_TOKEN = 3;
/** More than the models take for a photo of usual size. */
const TOKENS_PER_INPUT_IMAGE = 2000;

/** In USD, with the prices of the configuration. */
export function tokensCost(
  config: Extract<AiModelConfig, { kind: "text" }>,
  { tokensIn, tokensOut }: { tokensIn: number; tokensOut: number },
): number {
  return (
    (tokensIn * config.inputPerMTok + tokensOut * config.outputPerMTok) /
    1_000_000
  );
}

/**
 * Micro-dollars, rounded up. The counters and their restoration from the log use it for every single cost, so both give
 * the same sum. The inner rounding drops only the noise of floating point (0.1 * 1e6 = 100000.00000000001).
 */
export const toMicroUsd = (usd: number): number =>
  Math.ceil(Number((usd * 1_000_000).toFixed(6)));
