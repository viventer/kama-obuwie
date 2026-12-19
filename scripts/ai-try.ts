/**
 * Próba polecenia AI na prawdziwym modelu (F12 §7.4). To nie test: płaci kluczem dev i działa tylko lokalnie. Niczego nie
 * zapisuje w Firestore ani Redis i nie woła `onResult`.
 *
 *   npm run ai-try -- F3.titles [--model openai/gpt-6.2-sol] [--photos <folder>] [--examples <plik.json>]
 *     [--rules <plik.json>]
 *
 * Wejścia: `tests/fixtures/ai/examples/<zadanie>.json`, czyli `[{ "name": "…", "input": { … } }]`. `--examples` podaje
 * inny plik, np. z danymi, które nie mogą trafić do publicznego repozytorium. `--photos`: folder, w którym leżą pliki
 * o ścieżkach z wejścia. Bez niego próba idzie bez zdjęć. `--model` wyłącza modele zapasowe.
 *
 * `--rules`: nowa treść pól „Zasad AI” obszaru zadania, `{ "<pole>": "treść" }` (F12 §7.4), np. `{ "titles": "…" }`.
 * Pola spoza pliku mają wartości początkowe z kodu. Skrypt nigdy nie czyta zasad z Firestore, więc bez `--rules` próba
 * idzie na wartościach początkowych, a nie na treści z panelu. Plik trzymaj poza repozytorium.
 */
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs, parseEnv } from "node:util";
import { z } from "zod";
// biome-ignore lint/style/noRestrictedImports: the only caller outside the engine (F12 §7.4), local and with the dev key.
import { GatewayCallError, generateObject } from "@/integrations/ai/client";
import { publicEnv } from "@/lib/public-env";
import { rulesArea } from "@/modules/ai/server/rulesAreas";
import { findTask } from "@/modules/ai/server/tasks";
import { modelOf } from "@/server/ai/models";
import { AI_RULES_FIELD_MAX } from "@/server/ai/schemas";
import { buildTaskMessage } from "@/server/ai/task";
import type { AiTask } from "@/server/ai/types";

const ExamplesSchema = z
  .array(z.object({ name: z.string(), input: z.unknown() }))
  .min(1);

function refuseProduction(): void {
  if (publicEnv.nodeEnv === "production" || process.env.K_SERVICE)
    throw new Error("Refusing: ai-try works only locally, with the dev key.");
  // A key of the shell wins over the file.
  const file = z
    .object({ AI_GATEWAY_API_KEY: z.string() })
    .parse(parseEnv(readFileSync(".env.local", "utf8")));
  if (process.env.AI_GATEWAY_API_KEY !== file.AI_GATEWAY_API_KEY)
    throw new Error("Refusing: the key is not the one of .env.local.");
}

async function main() {
  refuseProduction();
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      model: { type: "string" },
      photos: { type: "string" },
      examples: { type: "string" },
      rules: { type: "string" },
    },
  });
  const taskId = positionals[0] ?? "";
  const task = findTask(taskId);
  if (task?.kind !== "text") throw new Error(`No text task "${taskId}"`);
  const config = modelOf(task);
  const path = values.examples ?? `tests/fixtures/ai/examples/${task.id}.json`;
  const examples = ExamplesSchema.parse(
    JSON.parse(await readFile(path, "utf8")),
  );
  if (!values.photos) console.log("Bez zdjęć (brak --photos).");
  const rules = values.rules ? await readRules(task, values.rules) : undefined;
  console.log(
    rules ? `Zasady z ${values.rules}.` : "Zasady: wartości początkowe z kodu.",
  );

  let total = 0;
  for (const { name, input } of examples) {
    const message = buildTaskMessage(task, input, undefined, rules);
    const images = values.photos
      ? await Promise.all(
          (message.images ?? []).map((file) =>
            readFile(join(values.photos as string, file)),
          ),
        )
      : [];
    const schema = task.output(input);
    const startedAt = Date.now();
    console.log(`\n== ${name} (zdjęcia: ${images.length})`);
    try {
      const result = await generateObject({
        model: values.model ?? config.model,
        fallbacks: values.model ? [] : config.fallbacks,
        system: message.system,
        prompt: message.prompt,
        images,
        zeroDataRetention: task.zeroDataRetention,
        signal: AbortSignal.timeout(task.timeoutMs),
        // Without the transformation of the task, to show also what it drops. The model gets the same schema.
        schema: schema instanceof z.ZodPipe ? (schema.in as z.ZodType) : schema,
        maxOutputTokens: task.maxOutputTokens,
        reasoning: task.reasoning,
      });
      const { usage } = result;
      total += usage.costUsd ?? 0;
      if (result.status === "invalid") {
        console.log("Odrzucone: odpowiedź nie pasuje do schematu.");
      } else {
        console.log("Odpowiedź modelu:", show(result.output));
        const parsed = schema.safeParse(result.output);
        if (parsed.success) {
          console.log("Wynik po schemacie:", show(parsed.data));
          const refusal = task.check?.(parsed.data, input) ?? null;
          if (refusal) console.log(`Odrzucone przez check: ${refusal}`);
        } else console.log("Odrzucone przez schemat:", parsed.error.message);
      }
      console.log(
        `${usage.model}, ${((Date.now() - startedAt) / 1000).toFixed(1)} s, tokeny ${usage.tokensIn ?? "?"} + ${usage.tokensOut ?? "?"}, koszt ${usage.costUsd === null ? "nieznany" : `${usage.costUsd} USD`}`,
      );
    } catch (error) {
      if (!(error instanceof GatewayCallError)) throw error;
      console.log(`Brak odpowiedzi: ${error.reason} ${error.statusCode ?? ""}`);
    }
  }
  console.log(`\nRazem: ${total.toFixed(5)} USD`);
}

/** The fields of the file must belong to the area of the task, so a typo in a key is not a silent default. */
async function readRules(
  task: AiTask,
  path: string,
): Promise<Record<string, string>> {
  if (!task.rules) throw new Error(`${task.id} has no rules`);
  const known = rulesArea(task.rules.area)?.fields.map(({ key }) => key) ?? [];
  const rules = z
    .record(z.string(), z.string().max(AI_RULES_FIELD_MAX))
    .parse(JSON.parse(await readFile(path, "utf8")));
  const unknown = Object.keys(rules).filter((key) => !known.includes(key));
  if (unknown.length > 0)
    throw new Error(
      `Unknown fields of ${task.rules.area}: ${unknown.join(", ")}. Known: ${known.join(", ")}`,
    );
  return rules;
}

const show = (value: unknown): string => JSON.stringify(value, null, 2);

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
