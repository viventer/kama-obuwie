import { z } from "zod";

export const InpostAddressSchema = z.object({
  id: z.string().optional(),
  street: z.string(),
  building_number: z.string(),
  city: z.string(),
  post_code: z.string(),
  country_code: z.literal("PL"),
});

export const PeerSchema = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  company_name: z.string().optional(),
  first_name: z.string().optional(),
  last_name: z.string().optional(),
  email: z.string(),
  phone: z.string(),
  address: InpostAddressSchema.optional(),
});

export const ServiceNameSchema = z.enum([
  "inpost_locker_standard",
  "inpost_courier_standard",
]);

export const parcelSizeTemplateSchema = z.enum([
  "small",
  "medium",
  "large",
  "xlarge",
]);

export const availableParcelSizeTemplates = [
  { value: "small", label: "A: 64x38x8cm" },
  { value: "medium", label: "B: 64x38x19cm" },
  { value: "large", label: "C: 64x38x41cm" },
];

export const InpostParcelSchema = z.object({
  id: z.string().optional(),

  template: parcelSizeTemplateSchema.optional(),

  dimensions: z
    .object({
      length: z.number(),
      width: z.number(),
      height: z.number(),
      unit: z.literal("mm"),
    })
    .optional(),

  weight: z
    .object({
      amount: z.number(),
      unit: z.literal("kg"),
    })
    .optional(),

  tracking_number: z.string().optional(),

  is_non_standard: z.boolean().optional(),
});

export const MoneyDataSchema = z.object({
  amount: z.number(),
  currency: z.string(),
});

export const CustomAttributesSchema = z.object({
  target_point: z.string().optional(),
  sending_method: z.string().optional(),
  dropoff_point: z.string().optional(),
  dispatch_order_id: z.number().int().optional(),
});

export const CreateInpostShipmentDataSchema = z.object({
  receiver: PeerSchema,
  sender: PeerSchema.optional(),
  parcels: z.array(InpostParcelSchema).min(1).max(99),
  custom_attributes: CustomAttributesSchema.optional(),
  cod: MoneyDataSchema.optional(),
  insurance: MoneyDataSchema.optional(),
  reference: z.string().min(3).max(100).optional().or(z.literal("")),
  is_return: z.boolean().optional(),
  service: ServiceNameSchema,
  additional_services: z.array(z.enum(["sms", "email", "saturday"])).optional(),
  external_customer_id: z.string().optional(),
  only_choice_of_offer: z.boolean().optional(),
  mpk: z.string().max(255).optional().or(z.literal("")),
  comments: z.string().min(3).max(100).optional().or(z.literal("")),
});

/** The fields of a shipment that the app reads. */
export type InpostShipment = {
  id: number;
  status: string;
  /** Missing until InPost confirms the shipment, and for a moment after. */
  tracking_number?: string | null;
};
export type InpostServiceName = z.infer<typeof ServiceNameSchema>;

export type CreateInpostShipmentData = z.infer<
  typeof CreateInpostShipmentDataSchema
>;
