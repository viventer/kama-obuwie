import { z } from "zod";
import { SalesChannelSchema } from "@/lib/other-schemas";
import {
  DescriptionSchema,
  EditedPhotoSchema,
  ProductPartialSchema,
  RawPhotoSchema,
} from "@/modules/catalog/schemas";
import { OfferSchema, PostOfferFormSchema } from "./schemas";

// Inputs of the actions. `warnings` in a result are in Polish and name the size or offer that failed after our save.

export type SavedWithWarnings = { warnings: string[] };

const id = z.string().min(1);

export const EditOfferSchema = OfferSchema.pick({
  title: true,
  sellingPrices: true,
  shippingRates: true,
  returnPolicy: true,
  warranty: true,
  impliedWarranty: true,
}).extend({ offerId: id });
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
  offerId: id,
  values: PostOfferFormSchema,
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

export const ChangeAvailabilitySchema = z.object({
  items: z.array(
    z.object({
      quantity: z.union([z.string(), z.number()]),
      offer: z.object({
        SKU: z.string().nullish(),
        size: z.string().nullish(),
        allegroId: z.string().nullish(),
      }),
    }),
  ),
  salesChannel: SalesChannelSchema,
  eventType: z.enum(["order", "return"]),
});
