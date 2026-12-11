import { AssertionError } from "node:assert";
import { it } from "vitest";

const BUG_ID = /^B\d+$/;

function isAssertionFailure(error: unknown): boolean {
  return (
    error instanceof AssertionError ||
    (error instanceof Error && error.name === "AssertionError")
  );
}

/**
 * Test of a known bug: the body asserts the CORRECT behavior.
 * - body fails an assertion: green, the bug still exists,
 * - body throws anything else (TypeError, network, broken fixture): RED, the test does not check what it should,
 * - body passes: RED, the bug is fixed; replace `knownBug` with a plain `it`.
 *
 * Not the Vitest `fails` modifier: it accepts any exception, so a broken fixture would give a green test.
 */
export function knownBug(
  id: string,
  description: string,
  body: () => void | Promise<void>,
): void {
  if (!BUG_ID.test(id))
    throw new Error(`knownBug: ID "${id}" does not match ${BUG_ID}`);
  it(`[BUG ${id}] ${description}`, async () => {
    try {
      await body();
    } catch (error) {
      if (isAssertionFailure(error)) return;
      throw new Error(
        `${id}: the known-bug test is broken (threw a non-assertion error): ${String(error)}`,
        { cause: error },
      );
    }
    throw new Error(
      `${id} no longer reproduces: replace knownBug with a plain it().`,
    );
  });
}
