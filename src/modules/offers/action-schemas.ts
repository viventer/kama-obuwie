import { z } from "zod";
import {
  DescriptionSchema,
  EditedPhotoSchema,
  ProductPartialSchema,
  RawPhotoSchema,
} from "@/modules/catalog/schemas";
import { type Offer, OfferSchema, PostOfferFormSchema } from "./schemas";

// Inputs of the actions. `warnings` in a result are in Polish and name the size or offer that failed after our save.

export type SavedWithWarnings = { warnings: string[] };

const id = z.string().min(1);

/** The message for the first sale term that is missing, or null. The offer forms and their actions share this rule. */
export function findMissingSaleTerm(
  terms: Pick<
    Offer,
    "sellingPrices" | "shippingRates" | "returnPolicy" | "impliedWarranty"
  >,
): string | null {
  const termsByChannel = {
    "ceny sprzedaży": terms.sellingPrices,
    "stawek wysyłki": terms.shippingRates,
    "polityki zwrotów": terms.returnPolicy,
    "warunków reklamacji": terms.impliedWarranty,
  };
  for (const [term, byChannel] of Object.entries(termsByChannel)) {
    // AL1 has to be there. The other channels cannot be left empty, except for AL2, which is closed.
    const values = Object.entries({ ...byChannel, AL1: byChannel?.AL1 });
    for (const [channel, value] of values) {
      if (channel === "AL2") continue;
      const isSet = typeof value === "string" ? value : value?.allegroId;
      if (!isSet) return `Brak ${term} dla kanału ${channel}`;
    }
  }
  return null;
}

function requireSaleTerms(
  terms: Parameters<typeof findMissingSaleTerm>[0],
  ctx: z.RefinementCtx,
): void {
  const message = findMissingSaleTerm(terms);
  if (message) ctx.addIssue({ code: "custom", message });
}

export const EditOfferSchema = OfferSchema.pick({
  title: true,
  sellingPrices: true,
  shippingRates: true,
  returnPolicy: true,
  warranty: true,
  impliedWarranty: true,
})
  .extend({ offerId: id })
  .superRefine(requireSaleTerms);
export type EditOffer = z.infer<typeof EditOfferSchema>;

const price = z.string().optional();
export const ChangePricesSchema = z.object({
  offerId: id,
  DTC: price,
  AL1: price,
  POS: price,
  /** Allegro prices by size. */
  sizePrices: z.record(z.string(), z.object({ value: price })),
});
export type ChangePrices = z.infer<typeof ChangePricesSchema>;

export const SetAvailabilitySchema = OfferSchema.pick({
  availability: true,
}).extend({ offerId: id });
export type SetAvailability = z.infer<typeof SetAvailabilitySchema>;

export const RetrySizeOfferSchema = z.object({
  offerId: id,
  size: z.string().min(1),
});
export type RetrySizeOffer = z.infer<typeof RetrySizeOfferSchema>;

export const ConnectOffersSchema = z.object({
  offerId: id,
  otherOfferId: id,
});
export type ConnectOffers = z.infer<typeof ConnectOffersSchema>;

export const AddOfferToGmcSchema = z.object({
  offerId: id,
  title: OfferSchema.shape.merchantCenterData.unwrap().shape.title,
});
export type AddOfferToGmc = z.infer<typeof AddOfferToGmcSchema>;

export const CreateOfferDraftSchema = z.object({ productId: id });

export const PostOfferSchema = z.object({
  /** Of the background action. Made by the browser once per opened form. */
  actionId: z.uuid(),
  offerId: id,
  values: PostOfferFormSchema.superRefine(requireSaleTerms),
});
export type PostOffer = z.infer<typeof PostOfferSchema>;

export const SaveProductPhotosSchema = z.discriminatedUnion("kind", [
  z.object({
    productId: id,
    kind: z.literal("raw-photos"),
    photos: z.array(RawPhotoSchema),
  }),
  z.object({
    productId: id,
    kind: z.literal("edited-photos"),
    photos: z.array(EditedPhotoSchema),
  }),
]);
export type SaveProductPhotos = z.infer<typeof SaveProductPhotosSchema>;

export const SaveProductDescriptionSchema = z.object({
  productId: id,
  description: DescriptionSchema,
  photos: z.array(EditedPhotoSchema),
});
export type SaveProductDescription = z.infer<
  typeof SaveProductDescriptionSchema
>;

export const SaveProductParametersSchema = z.object({
  productId: id,
  product: ProductPartialSchema,
});
export type SaveProductParameters = z.infer<typeof SaveProductParametersSchema>;
