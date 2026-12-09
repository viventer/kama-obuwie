import { AssertionError } from "node:assert";
import { it } from "vitest";
import { knownBug as supportKnownBug } from "../../support/known-bug";

/**
 * `knownBug` z supportu przyjmuje tylko `NEW-1.<cyfra>-<n>` (krok 1.3a i 1.3b dzielą „1.3”).
 * ID z briefu tego kroku to `NEW-1.3b-<n>`. Semantyka i prefiks tytułu `[BUG …]` są te same,
 * więc reporter known-bugs zbiera wpis. B2/B11/B15/B18 idą w helper z supportu.
 */
const STEP_BUG_ID = /^NEW-1\.3b-\d+$/;

function isAssertionFailure(error: unknown): boolean {
  return error instanceof AssertionError || (error instanceof Error && error.name === "AssertionError");
}

export function knownBug(id: string, description: string, body: () => void | Promise<void>, timeout?: number): void {
  if (!STEP_BUG_ID.test(id)) {
    supportKnownBug(id, description, body, timeout);
    return;
  }
  it(
    `[BUG ${id}] ${description}`,
    async () => {
      try {
        await body();
      } catch (error) {
        if (isAssertionFailure(error)) return;
        throw new Error(`${id}: test znanego błędu nie działa (rzucił błąd inny niż asercja): ${String(error)}`, {
          cause: error,
        });
      }
      throw new Error(`${id} już nie występuje: usuń oznaczenie knownBug i zamień na zwykły test (TEST-CHANGE).`);
    },
    timeout,
  );
}
