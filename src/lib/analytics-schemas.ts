import { z } from "zod";

export const ItemSchema = z.object({
  item_id: z.string().optional(), // sku
  item_name: z.string().optional(), // signature
  item_category: z.string().optional(), // category name
  item_brand: z.string().optional(),
  price: z.number().min(0),
  size: z.string().optional(),
  quantity: z.number().min(1),
  item_variant: z.string().optional(), // colorVariantName
});

// User-provided data for GA4 enhanced conversions.
// Unhashed values — Google normalizes and hashes them. Phone must be E.164.
export const UserDataAddressSchema = z.object({
  first_name: z.string(),
  last_name: z.string(),
  street: z.string().optional(),
  city: z.string().optional(),
  postal_code: z.string().optional(),
  country: z.string().length(2),
});

export const UserDataSchema = z.object({
  email: z.string(),
  phone_number: z.string(),
  address: UserDataAddressSchema,
});

export type ItemType = z.infer<typeof ItemSchema>;
export type UserDataType = z.infer<typeof UserDataSchema>;
export type UserDataAddressType = z.infer<typeof UserDataAddressSchema>;
