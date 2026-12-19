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

/** The proposal for one message of the buyer: the next message starts a new history (spec §5, K22). */
export const replySubjectKey = (
  thread: ThreadRef,
  buyerMessageId: string,
): string =>
  SubjectKeySchema.parse(
    `thread_${threadIdOf(thread)}_${encodeId(buyerMessageId)}_reply`,
  );

/** The message in "Uznaj reklamację": other choices are another proposal (K23). */
export const claimSubjectKey = (
  thread: ThreadRef,
  { resolution, partialAmount, returnMethod, template }: ClaimChoices,
): string =>
  SubjectKeySchema.parse(
    [
      "thread",
      threadIdOf(thread),
      "claim",
      resolution,
      returnMethod ?? "AFTER_RETURN",
      template,
      ...(partialAmount === null ? [] : [partialAmount]),
    ].join("_"),
  );
