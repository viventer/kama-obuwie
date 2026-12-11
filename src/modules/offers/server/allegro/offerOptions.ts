import "server-only";

import { allegroRequest } from "@/integrations/allegro/client";
import type { OfferOption, OfferOptions } from "../../schemas";

// Price lists and after-sales conditions of the AL1 account.

export async function getShippingRates(): Promise<{
  shippingRates: OfferOption[];
}> {
  return allegroRequest({
    path: "/sale/shipping-rates",
    errorMessage: "Błąd podczas pobierania stawek dostawy z Allegro",
  });
}

export async function getOfferOptions(): Promise<OfferOptions> {
  const conditions = "/after-sales-service-conditions";
  const [rates, policies, implied, warranties] = await Promise.all([
    getShippingRates(),
    allegroRequest<{ returnPolicies: OfferOption[] }>({
      path: `${conditions}/return-policies`,
      errorMessage: "Błąd podczas pobierania polityk zwrotów z Allegro",
    }),
    allegroRequest<{ impliedWarranties: OfferOption[] }>({
      path: `${conditions}/implied-warranties`,
      errorMessage: "Błąd podczas pobierania warunków reklamacji z Allegro",
    }),
    allegroRequest<{ warranties: OfferOption[] }>({
      path: `${conditions}/warranties`,
      errorMessage: "Błąd podczas pobierania warunków gwarancji z Allegro",
    }),
  ]);
  return {
    shippingRates: pickOptions(rates.shippingRates),
    returnPolicies: pickOptions(policies.returnPolicies),
    impliedWarranties: pickOptions(implied.impliedWarranties),
    warranties: pickOptions(warranties.warranties),
  };
}

function pickOptions(options: OfferOption[] | undefined): OfferOption[] {
  return (options ?? []).map(({ id, name }) => ({ id, name }));
}
