import "server-only";

import { getCategoryDisplayName } from "@/modules/catalog/categories";
import { type Actor, authorize } from "@/server/auth/permissions";
import {
  getAction,
  getActiveItems,
  startBackgroundAction,
} from "@/server/background-actions/service";
import type { ActionSummary, NewItem } from "@/server/background-actions/types";
import { AppError, logError } from "@/server/errors";
import { allegroCategoryCount } from "../rules/automation";
import {
  CHECK_OPERATION_TYPE,
  MIN_CATEGORIES,
  type Proposal,
  partItemKey,
  proposalHref,
  type StartPublishInput,
} from "../schemas";
import { expirePreview } from "./automation-store";
import { publishOperation } from "./publish";
import { readBundles } from "./store";
import { refuseDuringRun } from "./work";

/**
 * Starts `bundle-publish` with one item for every part that is not published yet. Refuses a proposal of another check,
 * in another version or with too few categories, and any publishing while a check or a run of the automation works.
 */
export async function startPublish(
  actor: Actor,
  { id, checkId, proposals: chosen }: StartPublishInput,
): Promise<ActionSummary> {
  authorize(actor, "panel.access");
  // The same confirmation sent again: its action may have published everything by now.
  const started = await getAction(id);
  if (started) return started;

  await refuseDuringRun();
  if (Object.keys(await getActiveItems(CHECK_OPERATION_TYPE)).length > 0)
    throw new AppError(
      "CONFLICT",
      "Trwa przygotowywanie nowych propozycji. Poczekaj na nie i wybierz modele jeszcze raz.",
    );
  const stored = await readBundles();
  if (stored?.check.id !== checkId)
    throw new AppError(
      "CONFLICT",
      "Tych propozycji już nie ma: ktoś przygotował nowe albo minęły 24 godziny. Sprawdź listę i spróbuj ponownie.",
    );

  const items = chosen.flatMap(({ key, version }) => {
    const proposal = stored.proposals.get(key);
    if (!proposal)
      throw new AppError(
        "CONFLICT",
        "Jednej z wybranych propozycji już nie ma. Sprawdź listę i spróbuj ponownie.",
      );
    if (proposal.version !== version)
      throw new AppError(
        "CONFLICT",
        `Ktoś zmienił tę propozycję: „${proposal.model.name}”. Sprawdź listę i spróbuj ponownie.`,
      );
    requireCategories(proposal);
    return itemsOf(proposal);
  });
  if (items.length === 0)
    throw new AppError(
      "CONFLICT",
      "Wybrane zestawy są już opublikowane. Sprawdź listę i spróbuj ponownie z innymi.",
    );

  const action = await startBackgroundAction(actor, publishOperation, {
    id,
    title: "Publikacja zestawów",
    items,
    settings: {
      checkId,
      versions: Object.fromEntries(
        chosen.map(({ key, version }) => [key, version]),
      ),
      withAutomatic: chosen
        .map(({ key }) => key)
        .filter((key) => stored.proposals.get(key)?.automaticBundles.length),
    },
  });
  // Every part does it again before its first change.
  await expirePreview().catch((error) =>
    logError("bundles.expirePreview", error),
  );
  return action;
}

function requireCategories(proposal: Proposal): void {
  const { model } = proposal;
  const count = allegroCategoryCount(proposal);
  if (count < MIN_CATEGORIES)
    throw new AppError(
      "INVALID",
      `Za mało kategorii w zestawie „${model.name}”: ${count} z ${MIN_CATEGORIES}. Dodaj kategorię.`,
    );
}

/** One item for every part that is not published yet. */
export function itemsOf({ key, model, parts }: Proposal): NewItem[] {
  const category = getCategoryDisplayName(model.category);
  return parts
    .filter((part) => !part.published)
    .map(({ number }) => ({
      key: partItemKey(key, number),
      name:
        parts.length > 1
          ? `${model.name}, zestaw ${number} z ${parts.length}`
          : model.name,
      // The names of categories are in small letters in the database.
      description: category.charAt(0).toUpperCase() + category.slice(1),
      imageUrl: model.imageUrl ?? undefined,
      href: proposalHref(key),
    }));
}
