import type {
  ColorVariant,
  Product,
  SizingTable,
} from "@/modules/catalog/schemas";
import type { Offer } from "./schemas";

/** The "Wystaw ofertę" form: one offer per color variant, the same prices and stock for all of them. */
export type PostOfferFormValues = Pick<
  Offer,
  | "sellingPrices"
  | "shippingRates"
  | "availability"
  | "returnPolicy"
  | "warranty"
  | "impliedWarranty"
> & {
  title: Record<string, string>; // { colorVariantName: title }
  EAN?: Record<string, Record<string, string | undefined>>; // { colorVariantName: { size: EAN } }
  addToMerchantCenter: boolean;
  merchantCenterTitle?: Record<string, string>;
};

/** What Allegro needs to create the offers of one color variant. */
export type PostOfferBody = {
  offer: Offer;
  product: Product;
  images: string[];
  allegroCategoryId: string;
  sizingTable: SizingTable;
  colorVariant: ColorVariant;
  SKU: string;
};
