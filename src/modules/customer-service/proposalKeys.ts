import { SubjectKeySchema } from "@/server/ai/schemas";
import type { ClaimChoices, CustomerThread } from "./schemas";

type ThreadRef = Pick<CustomerThread, "source" | "allegroId">;

/** Ids of Allegro in a key of F0: other characters than letters, digits and "-" become `_{hex}_`, so ids never mix. */
const encodeId = (id: string): string =>
  id.replace(
    /[^A-Za-z0-9-]/gu,
    (character) => `_${character.codePointAt(0)?.toString(16)}_`,
  );

/** The document id of `customerThreads`. */
export const threadIdOf = ({ source, allegroId }: ThreadRef): string =>
  `${source === "MESSAGING" ? "msg" : "issue"}_${encodeId(allegroId)}`;

/**
 * The source and the Allegro id of a thread from its document id. `threadIdOf` writes every character other than
 * letters, digits and "-" as `_{hex}_`, so the underscores of an id always come in such pairs and this undoes it exactly.
 * The browser needs it for `claimSubjectKey`, which takes the reference and not the id.
 */
export function threadRefOf(threadId: string): ThreadRef {
  const separator = threadId.indexOf("_");
  const source =
    threadId.slice(0, separator) === "msg" ? "MESSAGING" : "ISSUES";
  const allegroId = threadId
    .slice(separator + 1)
    .replace(/_([0-9a-f]+)_/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    );
  return { source, allegroId };
}

// In a key `_m_` and `_claim_` end the id of the thread: neither can be a part of an encoded id, whose underscores only
// surround a hexadecimal code. So the key of one thread never looks like the key of another.
const replyPrefix = (thread: ThreadRef) => `thread_${threadIdOf(thread)}_m_`;
const claimPrefix = (thread: ThreadRef) =>
  `thread_${threadIdOf(thread)}_claim_`;

/** The proposal for one message of the buyer: the next message starts a new history (spec §5, K22). */
export const replySubjectKey = (
  thread: ThreadRef,
  buyerMessageId: string,
): string =>
  SubjectKeySchema.parse(
    `${replyPrefix(thread)}${encodeId(buyerMessageId)}_reply`,
  );

/** The message in "Uznaj reklamację": other choices are another proposal (K23). */
export const claimSubjectKey = (
  thread: ThreadRef,
  { resolution, partialAmount, returnMethod, template }: ClaimChoices,
): string =>
  SubjectKeySchema.parse(
    claimPrefix(thread) +
      [
        resolution,
        returnMethod ?? "AFTER_RETURN",
        template,
        ...(partialAmount === null ? [] : [partialAmount]),
      ].join("_"),
  );

/**
 * Whether a proposal sent back by the browser is one of this thread. The proposal for an older message counts too: a
 * person may send a text that was prepared before the buyer wrote again.
 */
export const isSubjectKeyOf = (
  thread: ThreadRef,
  subjectKey: string,
): boolean =>
  subjectKey.startsWith(replyPrefix(thread)) ||
  subjectKey.startsWith(claimPrefix(thread));
