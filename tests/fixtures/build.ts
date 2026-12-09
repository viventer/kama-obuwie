import type { z } from "zod";

/**
 * Buduje dokument i PARSUJE go schematem Zod aplikacji. Fixture nie może się rozjechać z prawdziwym kształtem:
 * niepoprawne pole (albo zmiana schematu) kończy się głośnym błędem z nazwą buildera, nie cichym zielonym testem.
 * Zwraca wartość po parsowaniu (z domyślnymi wartościami schematu).
 */
export function parseFixture<S extends z.ZodTypeAny>(name: string, schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
    throw new Error(`Fixture ${name} niezgodny ze schematem aplikacji: ${issues}`);
  }
  return result.data;
}

let counter = 0;
/** Unikalny, czytelny identyfikator w obrębie procesu (np. "product-3"). */
export function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}
