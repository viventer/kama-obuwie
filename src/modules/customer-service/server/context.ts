import "server-only";

import type { CustomerThread } from "../schemas";
import type {
  ClaimView,
  OfferContext,
  OrderContext,
  ThreadMessage,
} from "../types";

/** Everything known about a thread, read now: for the page and for the input of AI. */
export type ThreadContext = {
  thread: CustomerThread;
  /** The whole conversation from Allegro, oldest first. */
  messages: ThreadMessage[];
  offer: OfferContext | null;
  order: OrderContext | null;
  claim: ClaimView | null;
  /** From the order. It belongs to the owner of the account, and somebody else may be writing. */
  buyerFirstName: string | null;
};

/**
 * Owner: S1. Throws an `AllegroError` when the conversation or the claim cannot be read. Refunds that cannot be read are
 * `order.refunds: null`. Nothing of the conversation is saved or logged.
 */
export async function readThreadContext(
  _thread: CustomerThread,
): Promise<ThreadContext> {
  throw new Error("not implemented");
}
