import "server-only";

import { cache } from "react";
import { type AllegroIssue, fetchIssue } from "@/integrations/allegro/issues";
import { requireUser } from "@/server/auth/guards";
import type { Actor } from "@/server/auth/permissions";
import { AppError } from "@/server/errors";
import type { CustomerThread } from "../schemas";
import type {
  ClaimView,
  OfferContext,
  OrderContext,
  ThreadMessage,
} from "../types";
import { toClaimView } from "./claim-context";
import {
  readIssueConversation,
  readMessagingConversation,
} from "./conversation";
import { readOfferContext } from "./offer-context";
import { readOrderData, toOrderContext } from "./order-context";
import { readThread } from "./threads";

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
 * Never throws because of Allegro: what cannot be read is null (`messages`, `claim`, `order.refunds` with `refundState`,
 * the status of the parcel), so the page still shows the rest. AppError NOT_FOUND without the thread. Nothing of the
 * conversation is saved or logged.
 *
 * For an action or the sync, where React `cache` does not work. Before a sending read the last messages again, straight
 * from the client.
 */
export const readThreadContext = (
  actor: Actor,
  threadId: string,
): Promise<ThreadContext> => readContext(actor, threadId);

/**
 * One read for one page: `getThread` and `getReplyVersions` share it through `cache`, whose key is the id. With what only
 * the page needs: whether Allegro takes messages in this issue now.
 */
export const readPageContext = cache(
  async (threadId: string): Promise<PageContext> =>
    readContext(await requireUser(), threadId),
);

type PageContext = ThreadContext & { takesMessages: boolean };

async function readContext(
  actor: Actor,
  threadId: string,
): Promise<PageContext> {
  const thread = await readThread(threadId);
  const [{ issue, messages }, orderData] = await Promise.all([
    readFromAllegro(thread),
    readOrderData(actor, thread.allegroOrderId),
  ]);
  const line = orderData?.stored.lineItems.find(
    ({ offer }) => offer.allegroId === thread.allegroOfferId,
  );
  const [offer, order] = await Promise.all([
    thread.allegroOfferId
      ? readOfferContext(actor, thread.allegroOfferId, line?.offer.id ?? null)
      : null,
    orderData && toOrderContext(orderData),
  ]);
  return {
    thread,
    messages,
    offer,
    order,
    claim:
      issue && thread.tab === "CLAIMS"
        ? readableClaim({
            thread,
            issue,
            messages,
            order: orderData,
            deliveredAt: order?.shipment?.deliveredAt ?? null,
            now: new Date(),
          })
        : null,
    buyerFirstName: orderData?.stored.buyer.firstName ?? null,
    takesMessages: issue?.currentState.chatActive !== false,
  };
}

/** Null when a date of Allegro cannot be read. */
function readableClaim(
  input: Parameters<typeof toClaimView>[0],
): ClaimView | null {
  try {
    return toClaimView(input);
  } catch (error) {
    if (error instanceof AppError) return null;
    throw error;
  }
}

/** Null for what Allegro did not give. An empty conversation counts as not read: every thread has a message. */
async function readFromAllegro(thread: CustomerThread): Promise<{
  issue: AllegroIssue | null;
  messages: ThreadMessage[] | null;
}> {
  const nonEmpty = ({ messages }: { messages: ThreadMessage[] }) =>
    messages.length > 0 ? messages : null;
  if (thread.source === "MESSAGING")
    return {
      issue: null,
      messages: await readMessagingConversation(thread.allegroId)
        .then(nonEmpty)
        .catch(() => null),
    };
  const issue = await fetchIssue(thread.allegroId).catch(() => null);
  return {
    issue,
    messages:
      issue &&
      (await readIssueConversation(issue)
        .then(nonEmpty)
        .catch(() => null)),
  };
}
