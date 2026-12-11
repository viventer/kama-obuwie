import type { z } from "zod";

/** Parses a fixture with the app's Zod schema, so it cannot drift from the real shape: a bad field fails loudly with the builder name. */
export function parseFixture<S extends z.ZodTypeAny>(
  name: string,
  schema: S,
  data: unknown,
): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(`Fixture ${name} does not match the app schema: ${issues}`);
  }
  return result.data;
}

let counter = 0;
/** Process-unique readable id (e.g. "product-3"). */
export function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}
