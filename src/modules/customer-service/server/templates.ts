import "server-only";

import { type Actor, authorize } from "@/server/auth/permissions";
import { personOf } from "@/server/background-actions/service";
import { AppError, logError } from "@/server/errors";
import { adminDB } from "@/server/firebase";
import {
  REPLY_LOG_COLLECTION,
  REPLY_TEMPLATES_COLLECTION,
  ReplyLogEntrySchema,
  ReplyTemplateSchema,
  type ReplyTemplateWithId,
  type SaveVariant,
  type ThreadTab,
} from "../schemas";
import { variantTextProblem } from "../templateFields";
import type {
  ReplyTemplateView,
  ReplyVariantView,
  VariantStatistics,
} from "../types";

/** By id, all or only those of a tab. A document that does not fit its schema is left out and logged. */
export async function readTemplates(
  tab?: ThreadTab,
): Promise<ReplyTemplateWithId[]> {
  const snapshot = await adminDB.collection(REPLY_TEMPLATES_COLLECTION).get();
  const templates: ReplyTemplateWithId[] = [];
  for (const document of snapshot.docs) {
    const parsed = ReplyTemplateSchema.safeParse(document.data());
    if (!parsed.success) {
      logError("customerService.template", parsed.error, document.id);
      continue;
    }
    if (!tab || parsed.data.tabs.includes(tab))
      templates.push({ ...parsed.data, id: document.id });
  }
  return templates.sort((a, b) => a.id.localeCompare(b.id));
}

/** For "Szablony odpowiedzi": with the names of people and the statistics from `replyLog`. */
export async function getReplyTemplates(
  actor: Actor,
): Promise<ReplyTemplateView[]> {
  authorize(actor, "panel.access");
  const templates = await readTemplates();
  const people = new Map<string, Promise<{ id: string; name: string }>>();
  const person = (id: string) => {
    const known = people.get(id);
    if (known) return known;
    const read =
      actor.kind === "user" && id === actor.userId
        ? Promise.resolve({ id, name: "Ty" })
        : personOf(
            id === "system"
              ? { kind: "system", name: "qstash" }
              : { kind: "user", userId: id, role: "VERIFIED" },
          );
    people.set(id, read);
    return read;
  };

  return Promise.all(
    templates.map(async (template) => {
      // Only equality, so no composite index: the variant and the day are filtered here.
      const log = (
        await adminDB
          .collection(REPLY_LOG_COLLECTION)
          .where("templateId", "==", template.id)
          .get()
      ).docs.flatMap((document) => {
        const parsed = ReplyLogEntrySchema.safeParse(document.data());
        return parsed.success ? [parsed.data] : [];
      });
      const variants = await Promise.all(
        template.variants.map(async (variant): Promise<ReplyVariantView> => {
          const statistics: VariantStatistics = {
            sent: 0,
            unchanged: 0,
            edited: 0,
            manual: 0,
          };
          for (const entry of log)
            if (
              entry.variantId === variant.id &&
              entry.at >= variant.updatedAt
            ) {
              statistics.sent += 1;
              if (entry.result === "UNCHANGED") statistics.unchanged += 1;
              else if (entry.result === "EDITED") statistics.edited += 1;
              else statistics.manual += 1;
            }
          return {
            id: variant.id,
            name: variant.name,
            text: variant.text,
            selection: variant.selection,
            rule: variant.rule,
            claim: variant.claim,
            changed: {
              by: await person(variant.updatedBy),
              at: variant.updatedAt,
            },
            statistics,
          };
        }),
      );
      return {
        id: template.id,
        name: template.name,
        tabs: template.tabs,
        description: template.description,
        changed: {
          by: await person(template.updatedBy),
          at: template.updatedAt,
        },
        variants,
      };
    }),
  );
}

/**
 * Saves one variant and starts its statistics again (they count from `updatedAt` of the variant). AppError INVALID with
 * the text of `variantTextProblem` for a field that the tabs of the template do not have (K15), and for DATA in a variant
 * without a rule.
 */
export async function saveVariant(
  actor: Actor,
  input: SaveVariant,
): Promise<void> {
  authorize(actor, "panel.access");
  if (actor.kind !== "user")
    throw new AppError(
      "FORBIDDEN",
      "Szablon może zmienić tylko osoba z sesją.",
    );
  const ref = adminDB
    .collection(REPLY_TEMPLATES_COLLECTION)
    .doc(input.templateId);

  await adminDB.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const parsed = ReplyTemplateSchema.safeParse(snapshot.data());
    if (!snapshot.exists)
      throw new AppError(
        "NOT_FOUND",
        "Nie znaleziono szablonu. Odśwież stronę.",
      );
    if (!parsed.success) {
      logError("customerService.template", parsed.error, input.templateId);
      throw new AppError("EXTERNAL", "Nie udało się odczytać szablonu.");
    }
    const template = parsed.data;
    const variant = template.variants.find(({ id }) => id === input.variantId);
    if (!variant)
      throw new AppError(
        "NOT_FOUND",
        "Nie znaleziono wariantu. Odśwież stronę.",
      );

    const problem = variantTextProblem(input.text, template.tabs);
    if (problem) throw new AppError("INVALID", problem);
    if (input.selection === "DATA" && variant.rule === null)
      throw new AppError(
        "INVALID",
        "Ten wariant nie ma reguły z danych, więc wybiera go człowiek.",
      );

    const at = new Date().toISOString();
    transaction.update(ref, {
      variants: template.variants.map((known) =>
        known.id === input.variantId
          ? {
              ...known,
              name: input.name,
              text: input.text,
              selection: input.selection,
              updatedBy: actor.userId,
              updatedAt: at,
            }
          : known,
      ),
      updatedBy: actor.userId,
      updatedAt: at,
    });
  });
}
