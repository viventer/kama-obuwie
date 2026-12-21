import type {
  ClaimResolution,
  ReturnMethod,
} from "@/modules/customer-service/schemas";

/** The names of the ways to send the shoes back, as the window of a claim and the progress bar say them. */
export const RETURN_LABELS: Record<ReturnMethod, string> = {
  RETURN_NOT_REQUIRED: "Nie prosimy o odesłanie",
  RETURN_ALLEGRO_FREE_RETURN: "Darmowy zwrot Allegro",
  RETURN_REQUIRED_SELLER_LABEL: "Nasza etykieta",
  RETURN_REQUIRED_CUSTOM: "Odesłanie na własną rękę",
};

export const RESOLUTION_LABELS: Record<ClaimResolution, string> = {
  REFUND: "Zwrot wpłaty",
  EXCHANGE: "Wymiana",
  PARTIAL_REFUND: "Częściowy zwrot",
};

export const lowerFirst = (text: string): string =>
  text.charAt(0).toLowerCase() + text.slice(1);
