import "server-only";

import type { AllegroOffer, Offer } from "@/modules/offers/schemas";
import { AppError } from "@/server/errors";

/** The invoice and the VAT rate, sent with every new offer. */
export const SALE_TERMS = {
  payments: { invoice: "VAT" },
  taxSettings: { rates: [{ rate: "23.00", countryCode: "PL" }] },
} satisfies Partial<AllegroOffer>;

function refuse(reason: string): never {
  throw new AppError("CONFLICT", reason);
}

/** The price, the delivery and the after-sales services of an Allegro offer, refused when one of them is missing. */
export function buildSaleTerms(
  offer: Pick<
    Offer,
    | "sellingPrices"
    | "shippingRates"
    | "returnPolicy"
    | "impliedWarranty"
    | "warranty"
  >,
): Pick<AllegroOffer, "sellingMode" | "delivery" | "afterSalesServices"> {
  const price = offer.sellingPrices?.AL1;
  const shippingRatesId = offer.shippingRates?.AL1?.allegroId;
  const impliedWarrantyId = offer.impliedWarranty?.AL1;
  const returnPolicyId = offer.returnPolicy?.AL1;
  const warrantyId = offer.warranty?.AL1;
  if (!price) refuse("Brak ceny sprzedaży dla kanału AL1.");
  if (!shippingRatesId) refuse("Brak stawek wysyłki dla kanału AL1.");
  if (!impliedWarrantyId) refuse("Brak warunków reklamacji dla kanału AL1.");
  if (!returnPolicyId) refuse("Brak polityki zwrotów dla kanału AL1.");

  return {
    sellingMode: { price: { amount: price, currency: "PLN" } },
    delivery: { shippingRates: { id: shippingRatesId } },
    afterSalesServices: {
      impliedWarranty: { id: impliedWarrantyId },
      returnPolicy: { id: returnPolicyId },
      ...(warrantyId ? { warranty: { id: warrantyId } } : {}),
    },
  };
}
