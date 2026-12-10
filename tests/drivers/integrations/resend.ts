import type { EmailOrderData } from "@/firebase/schemas/ordersSchemas";

/** Adres-zlew Resend. Poza produkcją szew S2 i tak ignoruje pole `to` i bierze EMAIL_NONPROD_RECIPIENT. */
export const RESEND_SINK = "delivered@resend.dev";

/**
 * Jeden mail szablonem zamówienia. Odbiorca jest wymuszony na zlew testowy,
 * bo loader sandboxu nie wczytuje EMAIL_NONPROD_RECIPIENT, a brak tej zmiennej
 * w S2 oznacza twardy adres gmail.
 */
export async function sendSandboxOrderCreatedEmail(subject: string): Promise<string> {
  if (!process.env.RESEND_API_KEY) throw new Error("Brak RESEND_API_KEY w env sandboxu");
  process.env.EMAIL_NONPROD_RECIPIENT = RESEND_SINK;

  const { sendOrderEmail } = await import("@/server-actions/emails/orderEmails");
  const createdAt = new Date().toISOString();
  const emailOrderData: EmailOrderData = {
    orderDetails: {
      status: "NEW",
      number: subject,
      id: "sandbox-order",
      createdAt,
      deliveryDate: "2 dni",
    },
    paymentType: "COD",
    buyer: { email: RESEND_SINK, phoneNumber: "000000000" },
    delivery: {
      method: "courier",
      address: {
        firstName: "Test",
        lastName: "Sandbox",
        street: "Testowa",
        buildingNumber: "1",
        city: "Warszawa",
        zipCode: "00-001",
        countryCode: "PL",
        companyName: null,
        phoneNumber: null,
      },
      pickupPoint: null,
      parcelNumber: null,
    },
    orderedItems: [
      {
        id: "line-1",
        offer: {
          thumbnail: "https://example.com/sandbox-shoe.png",
          id: null,
          allegroId: null,
          name: subject,
          signature: subject,
          size: "38",
          SKU: null,
        },
        quantity: 1,
        price: { amount: "1.00", currency: "PLN" },
        reconcilation: null,
        discount: null,
      },
    ],
    totalToPay: { amount: "1.00", currency: "PLN" },
    deliveryPrice: { amount: "0.00", currency: "PLN" },
  };

  const sent = await sendOrderEmail({
    templateName: "orderCreated",
    to: RESEND_SINK,
    subject,
    emailOrderData,
  });
  if (!sent?.id) throw new Error("Resend nie zwróciło id wiadomości");
  return sent.id;
}
