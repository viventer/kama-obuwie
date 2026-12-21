import "server-only";

import {
  createGateway,
  generateText,
  NoImageGeneratedError,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
  RetryError,
  generateImage as sdkGenerateImage,
} from "ai";
import { z } from "zod";
import { getAiEnv } from "@/server/env";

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
  call: ModelCall & {
    system: string;
    schema: Schema;
    maxOutputTokens: number;
    /** Omitted: the default of the provider. */
    reasoning?: "low" | "medium";
  },
): Promise<ObjectResult<z.output<Schema>>> {
  call = { ...call, ...devTextModel() };
  let usage = callUsage(call.model, undefined);
  try {
    const result = await generateText({
      model: gateway()(call.model),
      instructions: call.system,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: call.prompt },
            ...call.images.map((data) => ({
              type: "file" as const,
              data,
              mediaType: "image",
            })),
          ],
        },
      ],
      output: Output.object({ schema: call.schema }),
      maxOutputTokens: call.maxOutputTokens,
      ...(call.reasoning ? { reasoning: call.reasoning } : {}),
      maxRetries: 1,
      abortSignal: call.signal,
      providerOptions: { gateway: gatewayOptions(call) },
      // The only place with the cost of an answer that does not fit the schema: the error thrown for it has none.
      onStepEnd: (step) => {
        usage = callUsage(call.model, step.providerMetadata, step.usage);
      },
    });
    // Reading the output of an empty answer throws, so it stays inside this try.
    return {
      status: "ok",
      output: result.output as z.output<Schema>,
      usage,
    };
  } catch (error) {
    if (
      NoObjectGeneratedError.isInstance(error) ||
      NoOutputGeneratedError.isInstance(error)
    )
      return { status: "invalid", usage };
    throw callError(error, call.signal);
  }
}

/**
 * One image, with `maxRetries: 0`: the SDK repeats and pays again for an answer without an image (spec D17). Such an
 * answer is `invalid`. Throws `GatewayCallError` when there is no answer.
 */
export async function generateImage(
  call: ModelCall & {
    system: string;
    /** "1280x1280". */
    size: `${number}x${number}`;
    quality: "low" | "medium" | "high";
  },
): Promise<
  | {
      status: "ok";
      image: { bytes: Uint8Array; mediaType: string };
      usage: CallUsage;
    }
  | { status: "invalid"; usage: CallUsage }
> {
  const text = `${call.system}\n\n${call.prompt}`;
  try {
    const { image, calls } = await sdkGenerateImage({
      model: gateway().imageModel(call.model),
      prompt: call.images.length > 0 ? { text, images: call.images } : text,
      n: 1,
      size: call.size,
      maxRetries: 0,
      abortSignal: call.signal,
      providerOptions: {
        gateway: gatewayOptions(call),
        // Names of the AI SDK OpenAI provider, which the gateway passes on. A model that ignores `outputFormat` sends PNG,
        // and the engine keeps the type it got (F5 tech-notes.md).
        openai: { quality: call.quality, outputFormat: "jpeg" },
      },
    });
    return {
      status: "ok",
      image: { bytes: image.uint8Array, mediaType: image.mediaType },
      usage: callUsage(call.model, calls[0]?.providerMetadata, calls[0]?.usage),
    };
  } catch (error) {
    if (NoImageGeneratedError.isInstance(error)) {
      const answer = error.calls?.[0];
      return {
        status: "invalid",
        usage: callUsage(call.model, answer?.providerMetadata, answer?.usage),
      };
    }
    throw callError(error, call.signal);
  }
}

/**
 * No answer from the model. `budget`: 402, the budget of the key or the credits are used up, so our own counter is
 * wrong. Holds no request or response body: both carry the prompt.
 */
export class GatewayCallError extends Error {
  constructor(
    readonly reason: "timeout" | "budget" | "failed",
    /** After a repeated call: the status of the attempt that may have cost money, if there was one. */
    readonly statusCode: number | null,
  ) {
    super(`AI Gateway call: ${reason} ${statusCode ?? ""}`.trim());
    this.name = "GatewayCallError";
  }

  /** The model was refused before it ran. 408 and 424 do not say so: the provider may have worked. */
  get free(): boolean {
    return isRefusal(this.statusCode);
  }
}

const isRefusal = (status: number | null): boolean =>
  status !== null &&
  status >= 400 &&
  status < 500 &&
  status !== 408 &&
  status !== 424;

/**
 * Only in development (`AI_TEXT_MODEL`, never set on production): every text task goes to this one model, without
 * fallbacks, because the free credits of the dev key refuse the models of the tasks. The reservation keeps the prices of
 * the task's own model; the cost comes from the answer.
 *
 * The free credits refuse zero data retention too, so it is left out, and dev may hold only made-up conversations (owner,
 * 2026-12-21). On production it always stays, also when somebody sets the variable there.
 */
function devTextModel(): Partial<ModelCall> | undefined {
  const { AI_TEXT_MODEL } = getAiEnv();
  if (!AI_TEXT_MODEL) return undefined;
  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_NODE_ENV === "production";
  return {
    model: AI_TEXT_MODEL,
    fallbacks: [],
    ...(isProduction ? {} : { zeroDataRetention: false }),
  };
}

function gateway() {
  const { AI_GATEWAY_API_KEY, AI_GATEWAY_BASE_URL } = getAiEnv();
  return createGateway({
    apiKey: AI_GATEWAY_API_KEY,
    baseURL: AI_GATEWAY_BASE_URL,
  });
}

const gatewayOptions = (call: ModelCall) => ({
  disallowPromptTraining: true,
  ...(call.zeroDataRetention ? { zeroDataRetention: true } : {}),
  ...(call.fallbacks.length > 0 ? { models: call.fallbacks } : {}),
});

/** `cost` is a decimal string. Anything else than expected reads as "not said", never as an error: the call is paid. */
const GatewayMetadataSchema = z.object({
  cost: z
    .union([z.number(), z.string().trim().min(1).transform(Number)])
    .pipe(z.number().nonnegative())
    .nullable()
    .catch(null),
  generationId: z.string().nullable().catch(null),
  routing: z
    .object({
      canonicalSlug: z.string().optional().catch(undefined),
      modelAttempts: z
        .array(
          z.object({
            canonicalSlug: z.string().optional(),
            success: z.boolean().optional(),
          }),
        )
        .catch([]),
    })
    .nullable()
    .catch(null),
});

function callUsage(
  asked: string,
  providerMetadata: Record<string, unknown> | undefined,
  tokens?: { inputTokens?: number; outputTokens?: number },
): CallUsage {
  const { data } = GatewayMetadataSchema.safeParse(providerMetadata?.gateway);
  const routing = data?.routing;
  return {
    model:
      routing?.modelAttempts.find((attempt) => attempt.success)
        ?.canonicalSlug ??
      routing?.canonicalSlug ??
      asked,
    generationId: data?.generationId ?? null,
    costUsd: data?.cost ?? null,
    tokensIn: tokens?.inputTokens ?? null,
    tokensOut: tokens?.outputTokens ?? null,
  };
}

/** Keeps only the reason and the status: the error of the SDK holds the request with the prompt. */
function callError(error: unknown, signal: AbortSignal): GatewayCallError {
  const statuses = (RetryError.isInstance(error) ? error.errors : [error]).map(
    statusOf,
  );
  const charged = statuses.find((status) => !isRefusal(status));
  const status = charged === undefined ? (statuses.at(-1) ?? null) : charged;
  // The name of the error differs between a timeout of the call and one of the pause before a repeat.
  if (signal.aborted) return new GatewayCallError("timeout", null);
  return new GatewayCallError(
    statuses.includes(402) ? "budget" : "failed",
    status,
  );
}

function statusOf(error: unknown): number | null {
  return error instanceof Error &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
    ? error.statusCode
    : null;
}
