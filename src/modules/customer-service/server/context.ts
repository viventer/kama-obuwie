import "server-only";

import { cache } from "react";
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
  /**
   * The whole conversation from Allegro, oldest first; in a claim with its `initialMessage` and files, once. Null: Allegro
   * did not answer or the answer cannot be read.
   */
  messages: ThreadMessage[] | null;
  offer: OfferContext | null;
  order: OrderContext | null;
  /** Null in other tabs, and when Allegro did not answer. */
  claim: ClaimView | null;
  /** From the order. It belongs to the owner of the account, and somebody else may be writing. */
  buyerFirstName: string | null;
};

/**
 * Owner: S1. Never throws because of Allegro: what cannot be read is null (`messages`, `claim`, `order.refunds` with
 * `refundState`, the status of the parcel), so the page still shows the rest. AppError NOT_FOUND without the thread.
 * Nothing of the conversation is saved or logged.
 *
 * One read for one page: `getThread` and `getReplyVersions` share it through `cache`, whose key is the id. Before a sending
 * read the last messages again, straight from the client.
 */
export const readThreadContext = cache(
  async (_threadId: string): Promise<ThreadContext> => {
    throw new Error("not implemented");
  },
);
