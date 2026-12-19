import "server-only";

import type { z } from "zod";
import { DataError, RetryableError } from "@/server/background-actions/errors";
import { getActiveItems } from "@/server/background-actions/service";
import type { BackgroundOperation } from "@/server/background-actions/types";
import { logError } from "@/server/errors";
import {
  CHECK_OPERATION_TYPE,
  CheckSettingsSchema,
  type CheckSummary,
  PUBLISH_OPERATION_TYPE,
} from "../schemas";
import { settleAfterCheck } from "./issues";
import { readProposals } from "./read-proposals";
import { readBundles, replaceBundles } from "./store";

const PAGE_HREF = "/admin-panel/offers/bundles";

/**
 * "Przygotuj propozycje": reads the offers and the bundles from Allegro, makes the proposals and replaces the previous
 * ones. Changes nothing on Allegro. One item, `CHECK_ITEM_KEY`.
 */
export const checkOperation: BackgroundOperation<typeof CheckSettingsSchema> = {
  type: CHECK_OPERATION_TYPE,
  label: "Propozycje zestawów",
  itemNoun: ["sprawdzenie", "sprawdzenia", "sprawdzeń"],
  settings: CheckSettingsSchema,
  parallelism: 1,
  async perform(_item, { actionId, author, settings, signal }) {
    if (Object.keys(await getActiveItems(PUBLISH_OPERATION_TYPE)).length > 0)
      throw new RetryableError(
        "Trwa publikacja zestawów. Propozycje przygotujemy po jej zakończeniu.",
      );
    return runCheck({ id: actionId, by: author }, settings, signal);
  },
  async verify(_item, { actionId }) {
    const stored = await readBundles();
    return stored?.check.id === actionId
      ? { status: "done", result: resultOf(stored.proposals.size) }
      : { status: "not_done" };
  },
};

const resultOf = (proposals: number) => ({
  text: `Propozycje: ${proposals}`,
  href: PAGE_HREF,
});

async function runCheck(
  { id, by }: Pick<CheckSummary, "id" | "by">,
  settings: z.output<typeof CheckSettingsSchema>,
  signal: AbortSignal,
) {
  const { check, proposals, candidates, evidence } = await readProposals(
    settings.season,
    signal,
  );

  // A later attempt may have started: it must not be overtaken.
  signal.throwIfAborted();
  const replaced = await replaceBundles({
    check: { ...check, id, by },
    previousCheckId: settings.previousCheckId,
    proposals,
    candidates,
  });
  if (!replaced)
    throw new DataError(
      "Są już nowsze propozycje, więc to sprawdzenie ich nie zastąpiło.",
      { key: "bundles", label: "Przejdź do zestawów", href: PAGE_HREF },
    );
  await settleAfterCheck(evidence).catch((error) =>
    logError("bundles.settleAfterCheck", error),
  );
  return resultOf(proposals.length);
}
