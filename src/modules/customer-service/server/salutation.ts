import type { Salutation } from "../types";

/**
 * Owner: AI1. How to address the buyer (spec §7, K7): (1) from the way they write about themselves, (2) from the first
 * name in the order, when it is in data/names.ts, (3) "Państwo". Pure. Never from the login.
 */
export function salutationOf(
  _buyerMessages: string[],
  _buyerFirstName: string | null,
): Salutation {
  throw new Error("not implemented");
}
