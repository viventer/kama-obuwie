import { getPolandDateString } from "@/lib/datetime";
import { getImageUrl } from "@/lib/image-url";
import { isShoeRootCategory } from "@/modules/catalog/schemas";
import type { OfferWithId } from "@/modules/offers/schemas";
import type { LinkedOffers } from "@/modules/offers/server/service";
import type { BundleCategory, BundleModel } from "../schemas";

/** An active offer of one size of one colour. */
export type ShopOffer = {
  offerId: string;
  size: string;
  pairs: number;
  /** The Allegro category. */
  categoryId: string | null;
  /** Other active offers of the same colour and size. They never go to a bundle. */
  duplicateIds: string[];
};

/** A model with every active offer we could place, also the sold out ones, before the bundles are looked at. */
export type ShopModel = Omit<BundleModel, "category" | "colours"> & {
  /** Null: no shoe category in the panel, so the model is in no proposal and no choice. */
  category: BundleCategory | null;
  colours: { name: string; offers: ShopOffer[] }[];
};

/**
 * The models of the linked offers. Colours and offers are in a stable order: the colour listed first, then by size.
 * `offers` are all of our offers: the first colour of a model counts also when it has no active offer now.
 */
export function toShopModels(
  linked: LinkedOffers,
  offers: OfferWithId[],
): ShopModel[] {
  const dayOf = (iso: string | undefined): string | null => {
    const time = iso ? Date.parse(iso) : Number.NaN;
    return Number.isNaN(time) ? null : getPolandDateString(new Date(time));
  };
  const earliest = (days: (string | null)[]): string | null =>
    days.filter((day) => day !== null).sort()[0] ?? null;

  const productOf = (offer: OfferWithId) =>
    offer.productId ?? offer.legacyProductId ?? null;
  const listedByProduct = new Map<string, string | null>();
  for (const offer of offers) {
    const product = productOf(offer);
    if (product)
      listedByProduct.set(
        product,
        earliest([
          listedByProduct.get(product) ?? null,
          dayOf(offer.createdAt),
        ]),
      );
  }

  const duplicates = new Map<string, string[]>();
  for (const [offerId, { colourId, size }] of linked.duplicates) {
    const slot = `${colourId}\n${size}`;
    duplicates.set(slot, [...(duplicates.get(slot) ?? []), offerId].sort());
  }

  const byListing = [...linked.colours].sort(
    (a, b) =>
      (a.offer.createdAt ?? "").localeCompare(b.offer.createdAt ?? "") ||
      a.offer.id.localeCompare(b.offer.id),
  );
  const models = new Map<string, ShopModel>();
  for (const colour of byListing) {
    const { offer, category } = colour;
    let model = models.get(colour.modelKey);
    if (!model) {
      model = {
        key: colour.modelKey,
        name: colour.model,
        category:
          category && isShoeRootCategory(category.rootCategory)
            ? {
                id: category.id,
                name: category.name,
                rootCategory: category.rootCategory,
                allegroCategoryId: category.allegroCategoryId,
                seasons: category.seasons ?? [],
              }
            : null,
        imageUrl: null,
        sizes: colour.sizeRun,
        colours: [],
        listedOn: null,
      };
      models.set(colour.modelKey, model);
    }
    model.imageUrl ??= offer.thumbnail ? getImageUrl(offer.thumbnail) : null;
    const product = productOf(offer);
    model.listedOn = earliest([
      model.listedOn,
      dayOf(offer.createdAt),
      product ? (listedByProduct.get(product) ?? null) : null,
    ]);
    model.colours.push({
      name: colour.colour,
      offers: colour.sizeRun.flatMap((size) => {
        const active = colour.active.get(size);
        return active
          ? [
              {
                offerId: active.id,
                size,
                pairs: active.pairs,
                categoryId: active.categoryId,
                duplicateIds: duplicates.get(`${offer.id}\n${size}`) ?? [],
              },
            ]
          : [];
      }),
    });
  }
  return [...models.values()];
}

/** Every active offer of the model, also the second offers of a size. */
export const activeOfferIds = (model: ShopModel): string[] =>
  model.colours.flatMap((colour) =>
    colour.offers.flatMap((o) => [o.offerId, ...o.duplicateIds]),
  );

/** The model with only the offers that can be in a bundle (with pairs) and pass `keep`. Colours left empty go. */
export function withOffers(
  model: ShopModel & { category: BundleCategory },
  keep: (offer: ShopOffer) => boolean = () => true,
): BundleModel {
  return {
    key: model.key,
    name: model.name,
    category: model.category,
    imageUrl: model.imageUrl,
    sizes: model.sizes,
    listedOn: model.listedOn,
    colours: model.colours.flatMap(({ name, offers }) => {
      const kept = offers
        .filter((offer) => offer.pairs > 0 && keep(offer))
        .map(({ offerId, size, pairs }) => ({ offerId, size, pairs }));
      return kept.length > 0 ? [{ name, offers: kept }] : [];
    }),
  };
}
