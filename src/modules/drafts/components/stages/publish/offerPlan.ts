import { variantName } from "@/modules/drafts/colors";
import { plural } from "@/modules/drafts/components/card/summaries";
import type { DraftColor, ProductDraft } from "@/modules/drafts/schemas";
import { sizesInStock, stockOf } from "@/modules/drafts/stages";

export const colorName = (color: DraftColor): string =>
  variantName(color) || "kolor bez nazwy";

export const offersText = (count: number): string =>
  plural(count, ["oferta", "oferty", "ofert"]);
export const colorsText = (count: number): string =>
  plural(count, ["kolor", "kolory", "kolorów"]);

/** One Allegro offer for every size of a color that has pairs. */
export const countOffers = (draft: ProductDraft, sizes: string[]): number =>
  draft.colors.reduce(
    (sum, color) => sum + sizesInStock(draft, color, sizes).length,
    0,
  );

/** "rozmiar 38 we wszystkich kolorach" or "czarny 38, 41; biały wszystkie rozmiary". Empty when every size gets one. */
export function sizesWithoutOffer(
  draft: ProductDraft,
  sizes: string[],
): string {
  const zeros = draft.colors
    .map((color) => ({
      name: colorName(color),
      sizes: sizes.filter((size) => stockOf(draft, color)[size] === 0),
    }))
    .filter((color) => color.sizes.length > 0);
  if (zeros.length === 0) return "";
  const first = zeros[0].sizes.join(", ");
  const isSame =
    draft.colors.length > 1 &&
    zeros.length === draft.colors.length &&
    zeros.every((color) => color.sizes.join(", ") === first);
  if (isSame)
    return `${zeros[0].sizes.length > 1 ? "rozmiary" : "rozmiar"} ${first} we wszystkich kolorach`;
  return zeros
    .map(
      (color) =>
        `${color.name} ${color.sizes.length === sizes.length ? "wszystkie rozmiary" : color.sizes.join(", ")}`,
    )
    .join("; ");
}
