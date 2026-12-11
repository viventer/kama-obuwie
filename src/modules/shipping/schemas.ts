import { z } from "zod";
import { CreateInpostShipmentDataSchema } from "@/integrations/inpost/schemas";

export interface AllegroAuthError {
  error: string;
  error_description: string;
}

export const availableInpostSendingMethods = [
  "parcel_locker",
  "dispatch_order",
  "pop",
  "any_point",
];

export const inpostSendingMethodsTranslation: Record<string, string> = {
  parcel_locker: "Paczkomat",
  dispatch_order: "Podjazd kuriera",
  pop: "Paczkopunkt",
  any_point: "Dowolny punkt",
};

export type InpostSendingMethod =
  | "parcel_locker"
  | "dispatch_order"
  | "pop"
  | "any_point";

export const InpostSendingMethodSchema = z.enum([
  "parcel_locker",
  "dispatch_order",
  "pop",
  "any_point",
]);

const AdditionalServiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
});

const AdditionalPropertySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  required: z.boolean(),
  readOnly: z.boolean(),
});

const CashOnDeliveryLimitSchema = z.object({
  limit: z.number().optional(),
  currency: z.enum(["PLN", "CZK"]).optional(),
  paymentType: z.enum(["MONEY_TRANSFER", "WALLET_TRANSFER"]).optional(),
  forceRequireIban: z.boolean().optional(),
});

const LimitWithCurrencySchema = z.object({
  limit: z.number().optional(),
  currency: z.string().optional(),
});

export const DeliveryServiceSchema = z.object({
  id: z
    .object({
      deliveryMethodId: z.string().optional(),
      credentialsId: z.string().optional(),
    })
    .optional(),
  name: z.string().optional(),
  carrierId: z.string().optional(),
  additionalServices: z.array(AdditionalServiceSchema).optional(),
  additionalProperties: z.array(AdditionalPropertySchema).optional(),
  owner: z.enum(["ALLEGRO", "CLIENT"]).optional(),
  marketplaces: z.array(z.string()).optional(),
  packageTypes: z
    .array(z.enum(["DOX", "PACKAGE", "PALLET", "OTHER"]))
    .optional(),
  cashOnDelivery: CashOnDeliveryLimitSchema.optional(),
  insurance: LimitWithCurrencySchema.optional(),
  features: z.record(z.string(), z.string()).optional(),
});

// The form inputs hand back text once the user edits them.
const DimensionValueSchema = z.object({
  value: z.coerce.number(),
  unit: z.literal("CENTIMETER").nullable(),
});

const WeightValueSchema = z.object({
  value: z.coerce.number(),
  unit: z.literal("KILOGRAMS").nullable(),
});

const InsuranceSchema = z.object({
  amount: z.string().regex(/\d+[.,]\d{1,2}/),
  currency: z
    .string()
    .length(3)
    .regex(/[A-Z]{3}/),
});

const CashOnDeliverySchema = z.object({
  amount: z.string().regex(/\d+[.,]\d{1,2}/),
  currency: z
    .string()
    .length(3)
    .regex(/[A-Z]{3}/),
  ownerName: z.string().optional(),
  iban: z.string().optional(),
});

const PackageRequestSchema = z.object({
  type: z.enum(["DOX", "PACKAGE", "PALLET", "OTHER"]),
  length: DimensionValueSchema,
  width: DimensionValueSchema,
  height: DimensionValueSchema,
  weight: WeightValueSchema,
  textOnLabel: z.string().optional(),
});

const SenderAddressSchema = z.object({
  name: z.string().optional(),
  company: z.string().optional(),
  street: z.string(),
  postalCode: z.string(),
  city: z.string(),
  state: z.string().optional(),
  countryCode: z
    .string()
    .regex(/[A-Z]{2}/)
    .default("PL"),
  email: z.email(),
  phone: z.string(),
  point: z.string().optional(),
});

const ReceiverAddressSchema = z.object({
  name: z.string().optional(),
  company: z.string().optional(),
  street: z.string(),
  postalCode: z.string(),
  city: z.string(),
  state: z.string().optional(),
  countryCode: z
    .string()
    .regex(/[A-Z]{2}/)
    .default("PL"),
  email: z.email(),
  phone: z.string(),
  point: z.string().optional(),
});

export const CreateShipmentDataSchema = z.object({
  deliveryMethodId: z.string(),
  credentialsId: z.string().optional(),
  sender: SenderAddressSchema,
  receiver: ReceiverAddressSchema,
  referenceNumber: z.string().optional(),
  packages: z.array(PackageRequestSchema),
  insurance: InsuranceSchema.optional(),
  cashOnDelivery: CashOnDeliverySchema.optional(),
  labelFormat: z.enum(["PDF", "ZPL"]).optional(),
  additionalServices: z.array(z.string()).optional(),
  additionalProperties: z.record(z.string(), z.string()).optional(),
});

export type ShipmentCreationCommandStatus = {
  commandId: string;
  status: "IN_PROGRESS" | "SUCCESS" | "ERROR";
  errors: Array<{
    code: string;
    message: string;
    details: string;
    path: string;
    userMessage: string;
  }>;
  shipmentId: string;
};

export type PickupCreationCommandStatus = {
  commandId: string;
  status: "IN_PROGRESS" | "SUCCESS" | "ERROR";
  errors: Array<{
    code: string;
    message: string;
    details: string;
    path: string;
    userMessage: string;
  }>;
  pickupId: string;
  carrierPickupId: string;
};

// Schema dla metadanych zapisanych etykiet
export const LabelMetadataSchema = z.object({
  orderNumber: z.string(),
  shipmentId: z.string(),
  filename: z.string(),
  storagePath: z.string(),
  downloadUrl: z.string(),
  createdAt: z.string(),
  account: z.enum(["AL1", "AL2"]),
});

/** The fields of a created Allegro shipment that the order needs. */
export const CreatedShipmentSchema = z.object({
  id: z.string().min(1),
  packages: z.array(z.object({ waybill: z.string().min(1) })).min(1),
  pickupAvailable: z.boolean().optional(),
});

export type CreatedShipment = z.infer<typeof CreatedShipmentSchema>;

export const PickupProposalSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
});

export type CreateShipmentData = z.infer<typeof CreateShipmentDataSchema>;
export type DeliveryService = z.infer<typeof DeliveryServiceSchema>;
export type PackageData = z.infer<typeof PackageRequestSchema>;
export type LabelMetadata = z.infer<typeof LabelMetadataSchema>;
export type PickupProposal = z.infer<typeof PickupProposalSchema>;

export const CreateInpostShipmentInputSchema = z.object({
  orderId: z.string().min(1),
  data: CreateInpostShipmentDataSchema,
});
export type CreateInpostShipmentInput = z.infer<
  typeof CreateInpostShipmentInputSchema
>;

export const CreateAllegroShipmentInputSchema = z.object({
  orderId: z.string().min(1),
  /** Allegro `carrierId` of the delivery service, e.g. `INPOST`. */
  carrierId: z.string().optional(),
  data: CreateShipmentDataSchema,
});
export type CreateAllegroShipmentInput = z.infer<
  typeof CreateAllegroShipmentInputSchema
>;

export const RequestPickupInputSchema = z.object({
  orderId: z.string().min(1),
  shipmentId: z.string().min(1),
  pickupDateProposalId: z.string().min(1),
  /** The name of the chosen proposal, saved on the order. */
  pickupDate: z.string().optional(),
});
export type RequestPickupInput = z.infer<typeof RequestPickupInputSchema>;

export const GetLabelUrlSchema = z.object({ orderId: z.string().min(1) });

export type ShipmentWarning = "label" | "order";

export type ShipmentResult = {
  shipmentId: string;
  parcelNumber: string;
  /** Link to the PDF, null when the label could not be fetched or stored. */
  labelUrl: string | null;
  labelPath: string | null;
  isPickupAvailable: boolean;
  /** Steps that failed after the shipment was created and paid for. */
  warnings: ShipmentWarning[];
};

export type RequestPickupResult = {
  /** `pending`: Allegro had not confirmed the pickup yet. `order`: the pickup was not saved on the order. */
  warnings: ("pending" | "order")[];
};
