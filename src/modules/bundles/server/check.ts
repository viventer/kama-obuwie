import "server-only";

import { z } from "zod";
import { fetchOffersById } from "@/integrations/allegro/bundle-offers";
import { AllegroError } from "@/integrations/allegro/client";
import {
  type AllegroBundle,
  fetchBundle,
  fetchBundles,
} from "@/integrations/allegro/flexible-bundles";
import { allegroOfferUrl } from "@/integrations/allegro/promo-options";
import {
  type AllegroActiveOffer,
  fetchActiveOffers,
} from "@/integrations/allegro/promotions";
import { getPolandDateString } from "@/lib/datetime";
import { isShoeRootCategory } from "@/modules/catalog/schemas";
import {
  listCategories,
  listLegacyProducts,
  listProducts,
} from "@/modules/catalog/server/queries";
import { getOffers } from "@/modules/offers/server/queries";
import { linkAllegroOffers } from "@/modules/offers/server/service";
import type { Actor } from "@/server/auth/permissions";
import { DataError, RetryableError } from "@/server/background-actions/errors";
import { getActiveItems } from "@/server/background-actions/service";
import type { BackgroundOperation } from "@/server/background-actions/types";
import { AppError, logError } from "@/server/errors";
import { activeOfferIds, toShopModels } from "../rules/models";
import { makeProposals } from "../rules/proposals";
import { brokenBundles, type OfferInfo } from "../rules/relations";
import {
  CHECK_OPERATION_TYPE,
  CheckSettingsSchema,
  type CheckSummary,
  PUBLISH_OPERATION_TYPE,
} from "../schemas";
import { refusalOfAccount } from "./allegro-refusals";
import { readBundles, replaceBundles } from "./store";

const PARALLEL_DETAILS = 10;
const PAGE_HREF = "/admin-panel/offers/bundles";
/** A job has no session: the person who started the check is in the context of the action. */
const SYSTEM: Actor = { kind: "system", name: "qstash" };

const FETCH_FAILED = "Nie udało się pobrać wszystkich zestawów z Allegro";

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

/** A failed read changes nothing, so it is safe to try again, with a reason the user understands. */
async function fromAllegro<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error) {
    if (error instanceof AllegroError || error instanceof z.ZodError) {
      logError("bundles.check", error);
      // Not a fault of the download: the account has to be connected again.
      throw new RetryableError(refusalOfAccount(error) ?? FETCH_FAILED);
    }
    // E.g. the Allegro account is not connected.
    if (error instanceof AppError) throw new RetryableError(error.message);
    throw error;
  }
}

/** Every bundle with its details. The list gives neither `entryPoint` nor availability. */
async function readAllBundles(signal: AbortSignal): Promise<AllegroBundle[]> {
  const list = await fetchBundles(signal);
  const bundles: AllegroBundle[] = [];
  for (let from = 0; from < list.length; from += PARALLEL_DETAILS) {
    const read = await Promise.all(
      list
        .slice(from, from + PARALLEL_DETAILS)
        .map(({ id }) => fetchBundle(id, signal)),
    );
    // Null: deleted after the list was read.
    bundles.push(...read.filter((bundle) => bundle !== null));
  }
  return bundles;
}

/** An offer that is not active, only to find the model it belonged to. */
const endedOffer = (id: string): AllegroActiveOffer => ({
  id,
  name: "",
  externalId: null,
  categoryId: null,
  pairs: 0,
  visits: 0,
  watchers: 0,
});

async function runCheck(
  { id, by }: Pick<CheckSummary, "id" | "by">,
  settings: z.output<typeof CheckSettingsSchema>,
  signal: AbortSignal,
) {
  const started = Date.now();
  const [active, bundles, offers, products, legacyProducts, categories] =
    await Promise.all([
      fromAllegro(fetchActiveOffers({ calls: 0 }, signal)),
      fromAllegro(readAllBundles(signal)),
      getOffers(SYSTEM),
      listProducts(SYSTEM),
      listLegacyProducts(SYSTEM),
      listCategories(SYSTEM),
    ]);
  const catalog = { offers, products, legacyProducts, categories };
  const activeById = new Map(active.map((offer) => [offer.id, offer]));
  const models = toShopModels(
    linkAllegroOffers({ ...catalog, active }),
    offers,
  );
  if (
    models.some((model) =>
      activeOfferIds(model).some(
        (offerId) => activeById.get(offerId)?.categoryId == null,
      ),
    )
  )
    throw new RetryableError(
      "Allegro nie podało kategorii części ofert. Nie przygotowaliśmy propozycji z niepełnych danych.",
    );

  // Offers of bundles that are not active: of an ended colour, or of something the panel does not know.
  const inactiveIds = [
    ...new Set(
      bundles.flatMap((bundle) =>
        bundle.slots.flatMap((slot) => slot.offers.map((offer) => offer.id)),
      ),
    ),
  ].filter((offerId) => !activeById.has(offerId));
  const ended = toShopModels(
    linkAllegroOffers({ ...catalog, active: inactiveIds.map(endedOffer) }),
    offers,
  );
  const panel = new Map<string, OfferInfo>(
    [...ended, ...models].flatMap((model) =>
      activeOfferIds(model).map((offerId) => [
        offerId,
        { name: model.name, modelKey: model.key, category: model.category },
      ]),
    ),
  );
  const unknown = await fromAllegro(
    fetchOffersById(
      inactiveIds.filter((offerId) => !panel.has(offerId)),
      signal,
    ),
  );
  const describe = (offerId: string): OfferInfo =>
    panel.get(offerId) ?? {
      name:
        activeById.get(offerId)?.name ??
        unknown.get(offerId)?.name ??
        `oferta ${offerId}`,
      modelKey: null,
      category: null,
    };

  const now = new Date();
  const { proposals, candidates } = makeProposals({
    models,
    bundles,
    season: settings.season,
    today: getPolandDateString(now),
    describe,
    isActive: (offerId) => activeById.has(offerId),
  });
  const check: CheckSummary = {
    id,
    season: settings.season,
    by,
    finishedAt: now.toISOString(),
    categoriesWithoutSeason: categories
      .flatMap(({ id: categoryId, name, rootCategory, seasons }) =>
        isShoeRootCategory(rootCategory) && !seasons?.length
          ? [{ id: categoryId, name, rootCategory }]
          : [],
      )
      .sort(
        (a, b) =>
          a.rootCategory.localeCompare(b.rootCategory, "pl") ||
          a.name.localeCompare(b.name, "pl"),
      ),
    modelsWithoutCategory: models.filter(
      (model) =>
        !model.category &&
        model.colours.some((colour) => colour.offers.some((o) => o.pairs > 0)),
    ).length,
    brokenBundles: brokenBundles({
      bundles,
      models,
      describe,
      offerUrl: allegroOfferUrl,
    }),
  };

  // A later attempt may have started: it must not be overtaken.
  signal.throwIfAborted();
  const replaced = await replaceBundles({
    check,
    previousCheckId: settings.previousCheckId,
    proposals,
    candidates,
  });
  if (!replaced)
    throw new DataError(
      "Są już nowsze propozycje, więc to sprawdzenie ich nie zastąpiło.",
      { key: "bundles", label: "Przejdź do zestawów", href: PAGE_HREF },
    );

  console.log(
    `[bundles.check] offers=${active.length} bundles=${bundles.length} proposals=${proposals.length} elapsedMs=${Date.now() - started}`,
  );
  return resultOf(proposals.length);
}
