import "server-only";

import { adminDB } from "@/server/firebase";
import { REPLY_TEMPLATES_COLLECTION, ReplyTemplateSchema } from "../schemas";
import { SEED_TEMPLATES } from "./reply-texts";

/** The author of the seed in `updatedBy`. */
export const SEED_AUTHOR = "system";

/**
 * Writes the templates of spec §8 to an empty `replyTemplates`, once, by hand (`scripts/seed-reply-templates.ts`). Nothing
 * is overwritten: a collection that has any document stops it, so a template changed in the panel can never be lost.
 * Returns the ids written. The texts are in `reply-texts.ts`.
 */
export async function seedReplyTemplates(
  now: Date = new Date(),
): Promise<string[]> {
  const collection = adminDB.collection(REPLY_TEMPLATES_COLLECTION);
  if (!(await collection.limit(1).get()).empty)
    throw new Error(
      `${REPLY_TEMPLATES_COLLECTION} is not empty: the seed writes only to an empty collection.`,
    );

  const at = now.toISOString();
  const batch = adminDB.batch();
  for (const { id, variants, ...template } of SEED_TEMPLATES)
    batch.create(
      collection.doc(id),
      ReplyTemplateSchema.parse({
        ...template,
        variants: variants.map((variant) => ({
          ...variant,
          updatedBy: SEED_AUTHOR,
          updatedAt: at,
        })),
        updatedBy: SEED_AUTHOR,
        updatedAt: at,
      }),
    );
  await batch.commit();
  return SEED_TEMPLATES.map(({ id }) => id);
}
