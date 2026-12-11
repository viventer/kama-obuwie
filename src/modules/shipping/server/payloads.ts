import "server-only";

import type { NewInpostShipment } from "@/integrations/inpost/types";
import { pln, toGrosze } from "@/lib/money";
import type { StoredOrder } from "@/modules/orders/schemas";
import { AppError } from "@/server/errors";
import type {
  CreateAllegroShipmentInput,
  CreateInpostShipmentInput,
  DeliveryService,
} from "../schemas";

const SENDER = {
  company: "Anna Kamińska KAM-A",
  street: "Hala Targowa Gazaris boks nr 39",
  city: "Bochnia",
  postalCode: "32-700",
  countryCode: "PL",
  email: "biuro@kama-obuwie.pl",
  // Allegro refuses a number without the country prefix; the numbers in its orders already have one.
  phone: "+48664097737",
};

/** Cash on delivery collected by carriers that ask for an account number goes here. */
const COD_IBAN = "PL66 1140 2004 0000 3302 8572 0482";

/** What the goods in the parcel are worth: the order without delivery and without what was already refunded. */
const goodsGrosze = ({ summary, delivery, refund }: StoredOrder): number =>
  toGrosze(summary.totalToPay.amount) -
  toGrosze(delivery?.cost?.amount ?? "0") -
  toGrosze(refund?.amount?.amount ?? "0");

const missing = (what: string) =>
  new AppError("INVALID", `Zamówienie nie ma ${what}.`);

/** The ShipX request for an order from the store. */
export function buildInpostShipment(
  order: StoredOrder,
  input: CreateInpostShipmentInput,
): NewInpostShipment {
  const { buyer, delivery, paymentType, summary } = order;
  if (!delivery) throw missing("danych dostawy");
  if (!buyer.phoneNumber) throw missing("numeru telefonu odbiorcy");

  const { receiver, size } = input;
  const person = {
    company_name: receiver.company,
    first_name: receiver.firstName,
    last_name: receiver.lastName,
    email: buyer.email,
    phone: buyer.phoneNumber,
  };
  const money = (grosze: number) => ({
    amount: grosze / 100,
    currency: "PLN" as const,
  });
  // InPost requires the insurance of a cash-on-delivery parcel to equal the collected amount.
  const total = money(toGrosze(summary.totalToPay.amount));
  const common = {
    reference: input.reference,
    ...(paymentType === "COD"
      ? { insurance: total, cod: total }
      : { insurance: money(goodsGrosze(order)) }),
  };

  if (delivery.method === "parcelLocker") {
    if (!delivery.pickupPoint) throw missing("wybranego paczkomatu");
    return {
      ...common,
      service: "inpost_locker_standard",
      receiver: person,
      parcels: [{ template: input.lockerSize }],
      custom_attributes: {
        sending_method: "dispatch_order",
        target_point: delivery.pickupPoint.name,
      },
    };
  }
  return {
    ...common,
    service: "inpost_courier_standard",
    receiver: {
      ...person,
      address: {
        street: receiver.street,
        building_number: receiver.buildingNumber,
        city: receiver.city,
        post_code: receiver.postalCode,
        country_code: "PL",
      },
    },
    parcels: [
      {
        dimensions: {
          length: size.lengthCm * 10,
          width: size.widthCm * 10,
          height: size.heightCm * 10,
          unit: "mm",
        },
        weight: { amount: size.weightKg, unit: "kg" },
      },
    ],
    custom_attributes: { sending_method: "dispatch_order" },
  };
}

/** The Allegro Wysyłam request for an order from Allegro. */
export function buildAllegroShipment(
  order: StoredOrder,
  service: DeliveryService,
  input: CreateAllegroShipmentInput,
) {
  const { allegroPayment, buyer, delivery, summary } = order;
  if (!delivery?.address || !delivery.allegroMethod) {
    throw missing("danych dostawy");
  }
  const { countryCode, phoneNumber } = delivery.address;
  if (!phoneNumber) throw missing("numeru telefonu odbiorcy");

  const { size } = input;
  const centimeters = (value: number) => ({ value, unit: "CENTIMETER" });
  const requireIban = service.cashOnDelivery?.forceRequireIban;
  return {
    deliveryMethodId: delivery.allegroMethod.id,
    credentialsId: service.id?.credentialsId ?? undefined,
    sender: SENDER,
    receiver: {
      ...input.receiver,
      countryCode,
      email: buyer.email,
      phone: phoneNumber,
      point: delivery.pickupPoint?.id,
    },
    referenceNumber: input.reference || undefined,
    packages: [
      {
        type: "PACKAGE",
        length: centimeters(size.lengthCm),
        width: centimeters(size.widthCm),
        height: centimeters(size.heightCm),
        weight: { value: size.weightKg, unit: "KILOGRAMS" },
        textOnLabel: input.textOnLabel || undefined,
      },
    ],
    insurance: pln(goodsGrosze(order)),
    labelFormat: "PDF",
    ...(service.carrierId === "INPOST" &&
      input.inpostSendingMethod && {
        additionalProperties: {
          "inpost#sendingMethod": input.inpostSendingMethod,
        },
      }),
    ...(allegroPayment?.type === "CASH_ON_DELIVERY" &&
      requireIban !== undefined && {
        cashOnDelivery: {
          ...pln(toGrosze(summary.totalToPay.amount)),
          ...(requireIban && { iban: COD_IBAN }),
        },
      }),
  };
}
