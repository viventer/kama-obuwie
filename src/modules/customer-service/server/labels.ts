import "server-only";

import { orderStatusTranslations } from "@/modules/orders/constants";
import type { CustomerThread } from "../schemas";

// Polish names of the values of Allegro. A value that is not here yet gives a general name, never the raw code.

const ALLEGRO_STATUSES: Record<string, string> = {
  OPEN: "Otwarty",
  CLOSED: "Zamknięty",
  DISPUTE_ONGOING: "Trwa",
  DISPUTE_UNRESOLVED: "Nierozwiązana",
  DISPUTE_CLOSED: "Zakończona",
  CLAIM_SUBMITTED: "Zgłoszona",
  CLAIM_ACCEPTED: "Uznana",
  CLAIM_REJECTED: "Odrzucona",
};
export const allegroStatusLabel = (status: string): string =>
  ALLEGRO_STATUSES[status] ?? "Nieznany";

/** `subType` of a purchase problem and `reason.type` of a claim or an older discussion. */
const REASONS: Record<string, string> = {
  PRODUCT_INCONSISTENT_WITH_THE_OFFER: "Towar niezgodny z ofertą",
  NOT_AS_DESCRIBED: "Towar niezgodny z ofertą",
  RECEIVED_ITEMS_NOT_MATCHING_DESCRIPTION: "Towar niezgodny z ofertą",
  PRODUCT_ARRIVED_DAMAGED: "Produkt uszkodzony",
  ITEM_IS_DAMAGED: "Produkt uszkodzony",
  PRODUCT_DAMAGED_PARCEL_INTACT: "Produkt uszkodzony, paczka cała",
  PRODUCT_AND_PARCEL_DAMAGED_IN_TRANSIT: "Produkt i paczka uszkodzone",
  DEFECT_DETECTED_DURING_USE: "Wada wykryta podczas użytkowania",
  DEFECT_FOUND_DURING_USE: "Wada wykryta podczas użytkowania",
  NO_PRODUCT_IN_THE_SHIPMENT: "Brak produktu w przesyłce",
  NO_PRODUCT_IN_PARCEL: "Brak produktu w przesyłce",
  MISSING_PRODUCT_ELEMENTS: "Brak elementów produktu",
  MISSING_PRODUCT_ELEMENT: "Brak elementów produktu",
  RECEIVED_INCOMPLETE_ORDER: "Niekompletne zamówienie",
  PACKAGE_DELAYED: "Paczka opóźniona",
  PACKAGE_DAMAGED: "Paczka uszkodzona",
  PACKAGE_LOST: "Paczka zaginęła",
  NO_PRODUCT_RECEIVED: "Nie otrzymałem przedmiotu",
  DID_NOT_RECEIVE_GOODS_AFTER_PAYMENT: "Nie otrzymałem przedmiotu",
  NO_REFUND: "Brak zwrotu pieniędzy",
  NO_REFUND_AFTER_RETURNING_PRODUCT: "Brak zwrotu pieniędzy po odesłaniu",
  NO_REFUND_AFTER_CANCELING_ORDER: "Brak zwrotu pieniędzy po anulowaniu",
  SELLER_DOES_NOT_WANT_TO_ACCEPT_RETURN: "Sprzedawca nie przyjmuje zwrotu",
  PROBLEM_WITH_SENDING_PRODUCT_BACK: "Problem z odesłaniem",
  PROBLEM_WITH_GOODS_RETURN_CANCELLATION_OF_PURCHASE: "Problem z odesłaniem",
  PROBLEM_WITH_WITHDRAWAL_CANCELLATION_OF_PURCHASE:
    "Problem z odstąpieniem od zakupu",
  NO_DOCUMENTATIONS: "Brak dokumentów",
  NO_PROOF_OF_PURCHASE_MANUAL_OR_WARRANTY: "Brak dokumentów",
  OTHER: "Inny powód",
};

/** The name of a code, or the subject as the buyer wrote it. */
export const reasonLabel = (reason: string | null): string | null =>
  reason && (REASONS[reason] ?? (isCode(reason) ? "Inny powód" : reason));

const isCode = (text: string): boolean => /^[A-Z]+(_[A-Z]+)+$/.test(text);

export const topicOf = ({ tab, reason }: CustomerThread): string =>
  reasonLabel(reason) ??
  { MESSAGES: "Wiadomość", DISPUTES: "Dyskusja", CLAIMS: "Reklamacja" }[tab];

const EXPECTATIONS: Record<string, string> = {
  REFUND: "Zwrot pieniędzy",
  PARTIAL_REFUND: "Częściowy zwrot pieniędzy",
  EXCHANGE: "Wymiana",
  REPAIR: "Naprawa",
};
export const expectationLabel = (
  name: string | null | undefined,
): string | null => EXPECTATIONS[name ?? ""] ?? null;

const BASES: Record<string, string> = {
  COMPLAINT: "Rękojmia (niezgodność z umową)",
  WARRANTY: "Gwarancja",
};
export const basisLabel = (right: string | null | undefined): string | null =>
  BASES[right ?? ""] ?? null;

const WAITING_TO_SEND = [
  "NEW",
  "PROCESSING",
  "READY_FOR_SHIPMENT",
  "READY_FOR_PICKUP",
];
export const itemStatusLabel = (status: string | undefined): string =>
  !status
    ? "nieznany"
    : WAITING_TO_SEND.includes(status)
      ? "do wysłania"
      : (orderStatusTranslations[status] ?? "nieznany");

const PARCEL_STATUSES: Record<string, string> = {
  PENDING: "przygotowana",
  IN_TRANSIT: "w drodze",
  RELEASED_FOR_DELIVERY: "wydana do doręczenia",
  AVAILABLE_FOR_PICKUP: "czeka na odbiór",
  NOTICE_LEFT: "awizowana",
  ISSUE: "problem z doręczeniem",
  DELIVERED: "doręczona",
  RETURNED: "zwrócona do nadawcy",
};
export const parcelStatusLabel = (code: string | undefined): string =>
  PARCEL_STATUSES[code ?? ""] ?? "nieznany";
