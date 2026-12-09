import { AssertionError } from "node:assert";
import { it } from "vitest";

const BUG_ID = /^(B\d+|NEW-1\.\d-\d+)$/;
const GAP_ID = /^GAP-[A-Z0-9-]+$/;

/** Prefiksy w tytule testu: reporter (reporters/known-bugs.ts) rozpoznaje po nich wpisy (meta nie przechodzi przez workery). */
export const KNOWN_BUG_PREFIX = "[BUG ";
export const SANDBOX_GAP_PREFIX = "[GAP ";

/** Błąd asercji (expect/chai albo node:assert), nie TypeError, timeout czy błąd sieci. */
function isAssertionFailure(error: unknown): boolean {
  return error instanceof AssertionError || (error instanceof Error && error.name === "AssertionError");
}

/**
 * Test znanego błędu: ciało zawiera asercje POPRAWNEGO zachowania.
 * - ciało rzuca błąd asercji: test zielony, wpis "potwierdzony" w raporcie,
 * - ciało rzuca inny błąd (TypeError, sieć, zepsuty fixture, timeout): CZERWONY, test nie sprawdza tego, co miał,
 * - ciało przechodzi: CZERWONY, błąd naprawiony; usuń oznaczenie i zostaw zwykły `it` (zmiana TEST-CHANGE).
 *
 * Celowo nie `it.fails`: ono przepuszcza dowolny wyjątek, więc zepsuty fixture dawałby zielony test.
 */
export function knownBug(id: string, description: string, body: () => void | Promise<void>, timeout?: number): void {
  if (!BUG_ID.test(id)) throw new Error(`knownBug: ID "${id}" nie pasuje do ${BUG_ID}`);
  it(
    `${KNOWN_BUG_PREFIX}${id}] ${description}`,
    async () => {
      try {
        await body();
      } catch (error) {
        if (isAssertionFailure(error)) return; // oczekiwany objaw błędu
        throw new Error(`${id}: test znanego błędu nie działa (rzucił błąd inny niż asercja): ${String(error)}`, {
          cause: error,
        });
      }
      throw new Error(`${id} już nie występuje: usuń oznaczenie knownBug i zamień na zwykły test (TEST-CHANGE).`);
    },
    timeout,
  );
}

/**
 * Luka sandboksa: operacja, której sandbox nie potrafi (np. brak klucza konta testowego). Test jest pomijany Z ID,
 * a reporter wypisuje go w sekcji "Luki". Wywołuj ZAMIAST `it`.
 */
export function sandboxGap(id: string, reason: string): void {
  if (!GAP_ID.test(id)) throw new Error(`sandboxGap: ID "${id}" nie pasuje do ${GAP_ID}`);
  it(`${SANDBOX_GAP_PREFIX}${id}] ${reason}`, (ctx) => ctx.skip(reason));
}
