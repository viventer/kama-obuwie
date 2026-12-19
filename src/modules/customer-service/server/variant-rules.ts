import type {
  ClaimChoices,
  ReplyTemplateWithId,
  ReplyVariant,
} from "../schemas";
import type { ThreadContext } from "./context";

/**
 * Owner: AI1. The variants that the data allow (K4). `size` is the one read from the message; null leaves out the rules
 * that need it. Variants with `selection: "HUMAN"` are always in the result. Pure.
 */
export function allowedVariants(
  _template: ReplyTemplateWithId,
  _context: ThreadContext,
  _size: string | null,
): ReplyVariant[] {
  throw new Error("not implemented");
}

/** Owner: AI1. The variant of template C or D for the choices in "Uznaj reklamację" (`ReplyVariant.claim`). Pure. */
export function claimVariant(
  _template: ReplyTemplateWithId,
  _choices: ClaimChoices,
): ReplyVariant | null {
  throw new Error("not implemented");
}
