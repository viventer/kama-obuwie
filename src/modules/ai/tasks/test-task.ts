import "server-only";

import { defineAiTask } from "@/server/ai/task";
import { untrusted } from "@/server/ai/untrusted";
import { DemoOutputSchema } from "../schemas";

/**
 * A task for tests and the page `/admin-panel/dev/ai`, registered outside production only. Also the pattern for the
 * tasks of features: the prompt is here, and its text is guarded by `tests/fixtures/ai`.
 */
export const testTask = defineAiTask({
  id: "DEMO.title",
  feature: "DEMO",
  version: 1,
  model: "demo",
  kind: "text",
  zeroDataRetention: false,
  timeoutMs: 60_000,
  maxOutputTokens: 300,
  system:
    "Piszesz po polsku krótkie tytuły ofert sklepu z butami. Korzystasz tylko z podanych danych, niczego nie dopisujesz.",
  build: (input: { product: string }) => ({
    prompt: [
      "Zaproponuj jeden tytuł oferty, najwyżej 75 znaków, bez ceny.",
      untrusted("Opis produktu", input.product),
    ].join("\n\n"),
  }),
  output: () => DemoOutputSchema,
  check: ({ text }) =>
    /\d\s*(zł|pln)/i.test(text) ? `Tytuł zawiera cenę: ${text}` : null,
});

export const TEST_TASK_INPUT = {
  product:
    "Sandały damskie na słupku, kolor złoty, zapięcie na kostce, obcas 7 cm, skóra ekologiczna.",
};
