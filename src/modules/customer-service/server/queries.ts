import "server-only";

import type { Actor } from "@/server/auth/permissions";
import type { PageQuery, ReadAttachment, ThreadTab } from "../schemas";
import type {
  AttachmentFile,
  IndicatorView,
  ThreadListView,
  ThreadView,
} from "../types";

export { getReplyVersions } from "./proposals";
export { getReplyTemplates } from "./templates";

/** Owner: S1. Only from our data, so it works also when Allegro does not answer. */
export async function getThreadList(
  _actor: Actor,
  _tab: ThreadTab,
  _query: PageQuery,
): Promise<ThreadListView> {
  throw new Error("not implemented");
}

/**
 * Owner: S1. The open thread with the conversation read from Allegro now. Allegro that does not answer is
 * `conversation.status: "UNAVAILABLE"`, not an error. The page then reads `getProposals` with `replySubjectKey` and
 * `getReplyVersions` with the versions.
 */
export async function getThread(
  _actor: Actor,
  _threadId: string,
): Promise<ThreadView> {
  throw new Error("not implemented");
}

/** Owner: S1. For the tile on every page of the panel: one read of Redis. */
export async function getIndicator(_actor: Actor): Promise<IndicatorView> {
  throw new Error("not implemented");
}

/** Owner: S1. A photo or a PDF of the conversation. Refuses an id that is not in the conversation of this thread. */
export async function readAttachment(
  _actor: Actor,
  _input: ReadAttachment,
): Promise<AttachmentFile> {
  throw new Error("not implemented");
}
