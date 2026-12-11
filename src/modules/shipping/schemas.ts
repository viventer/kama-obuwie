import { z } from "zod";
export const INPOST_SENDING_METHODS = [
  { value: "parcel_locker", name: "Paczkomat" },
  { value: "dispatch_order", name: "Podjazd kuriera" },
  { value: "pop", name: "Paczkopunkt" },
  { value: "any_point", name: "Dowolny punkt" },
];

export const LOCKER_SIZES = [
  { value: "small", label: "A: 64x38x8cm" },
  { value: "medium", label: "B: 64x38x19cm" },
  { value: "large", label: "C: 64x38x41cm" },
];

/** The fields of an Allegro Wysyłam delivery service that the app reads. */
export type DeliveryService = {
  id?: { deliveryMethodId?: string; credentialsId?: string | null };
  /** E.g. `INPOST`. */
  carrierId?: string;
  cashOnDelivery?: { forceRequireIban?: boolean };
};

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

export type PickupProposal = z.infer<typeof PickupProposalSchema>;

// The form inputs hand back text once the user edits them.
const FormNumberSchema = z.coerce.number<number | string>();

const ParcelSizeSchema = z.object({
  lengthCm: FormNumberSchema,
  widthCm: FormNumberSchema,
  heightCm: FormNumberSchema,
  weightKg: FormNumberSchema,
});

/** The carton for one pair of shoes. */
export const DEFAULT_PARCEL_SIZE = {
  lengthCm: 64,
  widthCm: 38,
  heightCm: 19,
  weightKg: 1,
};

/** What the user decides about a shipment. The server takes the rest from the order: amounts, sender, contact data. */
export const CreateInpostShipmentInputSchema = z.object({
  orderId: z.string().min(1),
  reference: z.string().min(3).max(100).or(z.literal("")),
  receiver: z.object({
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    company: z.string().optional(),
    street: z.string(),
    buildingNumber: z.string(),
    city: z.string(),
    postalCode: z.string(),
  }),
  /** Used for a parcel locker. */
  lockerSize: z.enum(["small", "medium", "large"]),
  /** Used for a courier. */
  size: ParcelSizeSchema,
});
export type CreateInpostShipmentForm = z.input<
  typeof CreateInpostShipmentInputSchema
>;
export type CreateInpostShipmentInput = z.output<
  typeof CreateInpostShipmentInputSchema
>;

export const CreateAllegroShipmentInputSchema = z.object({
  orderId: z.string().min(1),
  reference: z.string(),
  textOnLabel: z.string(),
  receiver: z.object({
    name: z.string().optional(),
    company: z.string().optional(),
    street: z.string(),
    city: z.string(),
    postalCode: z.string(),
  }),
  size: ParcelSizeSchema,
  /** Used when the carrier is InPost. */
  inpostSendingMethod: z.string().optional(),
});
export type CreateAllegroShipmentForm = z.input<
  typeof CreateAllegroShipmentInputSchema
>;
export type CreateAllegroShipmentInput = z.output<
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

export type ShipmentResult = {
  shipmentId: string;
  parcelNumber: string;
  /** Link to the PDF, null when the label could not be fetched or stored. */
  labelUrl: string | null;
  labelPath: string | null;
  isPickupAvailable: boolean;
  /** False when the shipment exists, but was not saved on the order. */
  isSaved: boolean;
  /** In Polish: what failed after the shipment was created and paid for. */
  warnings: string[];
};

export type RequestPickupResult = {
  /** In Polish: the pickup is not confirmed by Allegro yet, or was not saved on the order. */
  warnings: string[];
};
