import type { FieldValues, UseFormReturn } from "react-hook-form";
import { validateAvailability } from "@/modules/offers/availability";
import { OfferWithId } from "@/modules/offers/schemas";

export const validateOfferForm = async <T extends FieldValues>(
  typedForm: UseFormReturn<T>,
  mode: "edit" | "create",
): Promise<{ message: string; isValid: boolean }> => {
  // The offer forms share these fields, but not the type of the form.
  const form = typedForm as unknown as UseFormReturn;
  // Sprawdź walidację pól formularza
  const isValid = await form.trigger();

  if (!isValid) {
    const errors = form.formState.errors;

    // Znajdź pierwszy błąd i zwróć jego komunikat
    const firstError = Object.values(errors).find((error) => error?.message);
    const message = firstError?.message || "Formularz zawiera błędy";

    return { message: String(message), isValid: false };
  }

  // Dodatkowa walidacja dostępności
  if (mode === "create") {
    const availabilityCheck = validateAvailability(
      form.getValues("availability") as OfferWithId["availability"],
    );
    if (availabilityCheck && !availabilityCheck.isValid) {
      return availabilityCheck;
    }
  }

  // Walidacja cen sprzedaży
  const sellingPrices = form.getValues(
    "sellingPrices",
  ) as OfferWithId["sellingPrices"];

  if (!sellingPrices || Object.keys(sellingPrices).length === 0) {
    return {
      message: "Brak cen sprzedaży",
      isValid: false,
    };
  }

  // AL1 jest jedynym aktywnym kontem: jego wartość musi istnieć (AL2 pomijamy).
  if (!("AL1" in sellingPrices)) {
    return {
      message: "Brak ceny sprzedaży dla kanału AL1",
      isValid: false,
    };
  }

  for (const [channel, price] of Object.entries(sellingPrices)) {
    // AL2 jest zamknięte; historyczna (np. pusta) wartość nie blokuje zapisu
    if (channel === "AL2") continue;
    if (!price || price === "") {
      return {
        message: `Brak ceny sprzedaży dla kanału ${channel}`,
        isValid: false,
      };
    }
  }

  // Walidacja stawek wysyłki
  const shippingRates = form.getValues(
    "shippingRates",
  ) as OfferWithId["shippingRates"];

  if (!shippingRates || Object.keys(shippingRates).length === 0) {
    return {
      message: "Brak stawek wysyłki",
      isValid: false,
    };
  }

  // AL1 jest jedynym aktywnym kontem: jego wartość musi istnieć (AL2 pomijamy).
  if (!("AL1" in shippingRates)) {
    return {
      message: "Brak stawek wysyłki dla kanału AL1",
      isValid: false,
    };
  }

  for (const [channel, rates] of Object.entries(shippingRates)) {
    // AL2 jest zamknięte; historyczna (np. pusta) wartość nie blokuje zapisu
    if (channel === "AL2") continue;
    if (!rates?.allegroId) {
      return {
        message: `Brak stawek wysyłki dla kanału ${channel}`,
        isValid: false,
      };
    }
  }

  // Walidacja polityki zwrotów
  const returnPolicy = form.getValues(
    "returnPolicy",
  ) as OfferWithId["returnPolicy"];

  if (!returnPolicy || Object.keys(returnPolicy).length === 0) {
    return {
      message: "Brak polityki zwrotów",
      isValid: false,
    };
  }

  // AL1 jest jedynym aktywnym kontem: jego wartość musi istnieć (AL2 pomijamy).
  if (!("AL1" in returnPolicy)) {
    return {
      message: "Brak polityki zwrotów dla kanału AL1",
      isValid: false,
    };
  }

  for (const [channel, policy] of Object.entries(returnPolicy)) {
    // AL2 jest zamknięte; historyczna (np. pusta) wartość nie blokuje zapisu
    if (channel === "AL2") continue;
    if (!policy || policy === "") {
      return {
        message: `Brak polityki zwrotów dla kanału ${channel}`,
        isValid: false,
      };
    }
  }

  // Walidacja warunków reklamacji
  const impliedWarranty = form.getValues(
    "impliedWarranty",
  ) as OfferWithId["impliedWarranty"];

  if (!impliedWarranty || Object.keys(impliedWarranty).length === 0) {
    return {
      message: "Brak warunków reklamacji",
      isValid: false,
    };
  }

  // AL1 jest jedynym aktywnym kontem: jego wartość musi istnieć (AL2 pomijamy).
  if (!("AL1" in impliedWarranty)) {
    return {
      message: "Brak warunków reklamacji dla kanału AL1",
      isValid: false,
    };
  }

  for (const [channel, warranty] of Object.entries(impliedWarranty)) {
    // AL2 jest zamknięte; historyczna (np. pusta) wartość nie blokuje zapisu
    if (channel === "AL2") continue;
    if (!warranty || warranty === "") {
      return {
        message: `Brak warunków reklamacji dla kanału ${channel}`,
        isValid: false,
      };
    }
  }

  return { message: "Formularz jest poprawny", isValid: true };
};

export const isValidUrl = (value: unknown): value is string => {
  if (typeof value !== "string") return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
};
