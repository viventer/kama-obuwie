import { CUSTOMER_REASON_LABELS } from "./schemas";

/**
 * The names of Allegro return reasons in the panel (`reason.type` of a return item). A reason that means the same as a
 * reason of the store form has the same name (`CUSTOMER_REASON_LABELS`), so a table of both sources reads alike.
 * All values of Allegro's documentation are here; a missing one would show its English code.
 */
export const reasonTranslations: Record<string, string> = {
  ...CUSTOMER_REASON_LABELS,
  // The store form says "Nie chcę podawać" to the customer; the panel says what we know.
  NONE: "Nie podano",
  TRANSPORT: "Uszkodzenie w transporcie",
  NOT_AS_DESCRIBED: "Niezgodne z opisem",
  INCOMPLETE: "Niekompletne",
  HIDDEN_FLAW: "Ukryta wada",
  OTHER_FLAW: "Inna wada",
  COUNTERFEIT: "Podróbka",
  NOT_NEW: "Towar nie jest nowy",
  // Tyres and vehicle parts, for completeness of the list.
  NOT_COMPATIBLE_WITH_VEHICLE: "Nie pasuje do pojazdu",
  UNEXPECTED_DOT_DATE: "Nieoczekiwana data DOT",
  WRONG_TIRE_SIZE: "Zły rozmiar opony",
  WRONG_LOAD_OR_SPEED_INDEX: "Zły indeks nośności lub prędkości",
  DIFFERENT_TREAD_PATTERN: "Inny bieżnik",
};
