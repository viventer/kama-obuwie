import "server-only";

import type { z } from "zod";

/**
 * AI Gateway through the AI SDK. The only caller is the engine in `src/server/ai`, which guards the money: a call from
 * anywhere else would not be counted. Protocol, errors and option names: docs/new-version/features/F0-fundament-ai/tech-notes.md.
 */

type ModelCall = {
  /** `provider/model` */
  model: string;
  fallbacks: string[];
  prompt: string;
  images: Uint8Array[];
  zeroDataRetention: boolean;
  signal: AbortSignal;
};

/** What a call used. Null when the gateway did not say; the engine then estimates. */
export type CallUsage = {
  /** The model that answered. */
  model: string;
  generationId: string | null;
  costUsd: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
};

/** `invalid`: the model answered and it costs money, but the answer does not fit the schema. */
export type ObjectResult<T> =
  | { status: "ok"; output: T; usage: CallUsage }
  | { status: "invalid"; usage: CallUsage };

/** `generateText` with `Output.object`. Throws `GatewayCallError` when there is no answer. */
export async function generateObject<Schema extends z.ZodType>(
  _call: ModelCall & {
    system: string;
    schema: Schema;
    maxOutputTokens: number;
  },
): Promise<ObjectResult<z.output<Schema>>> {
  throw new Error("not implemented");
}

/**
 * One image, with `maxRetries: 0`: the SDK repeats and pays again for an answer without an image (spec D17). Such an
 * answer is `invalid`. Throws `GatewayCallError` when there is no answer.
 */
export async function generateImage(
  _call: ModelCall & { system: string },
): Promise<
  | {
      status: "ok";
      image: { bytes: Uint8Array; mediaType: string };
      usage: CallUsage;
    }
  | { status: "invalid"; usage: CallUsage }
> {
  throw new Error("not implemented");
}

/**
 * No answer from the model. `budget`: 402, the budget of the key or the credits are used up, so our own counter is
 * wrong. Holds no request or response body: both carry the prompt.
 */
export class GatewayCallError extends Error {
  constructor(
    readonly reason: "timeout" | "budget" | "failed",
    readonly statusCode: number | null,
  ) {
    super(`AI Gateway call: ${reason} ${statusCode ?? ""}`.trim());
    this.name = "GatewayCallError";
  }
}
