import type { EmailOrderData } from "@/firebase/schemas/ordersSchemas";

/** Resend sink address. Outside production the S2 seam ignores `to` and uses EMAIL_NONPROD_RECIPIENT. */
export const RESEND_SINK = "delivered@resend.dev";

/**
 * One email from the order template. The recipient is forced to the sink, because the sandbox env loader
 * does not read EMAIL_NONPROD_RECIPIENT and without it S2 falls back to a hard-coded gmail address.
 */
export async function sendSandboxOrderCreatedEmail(
  subject: string,
): Promise<string> {
  if (!process.env.RESEND_API_KEY)
    throw new Error("RESEND_API_KEY is missing in the sandbox env");
  process.env.EMAIL_NONPROD_RECIPIENT = RESEND_SINK;

  const { sendOrderEmail } = await import(
    "@/server-actions/emails/orderEmails"
  );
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
  if (!sent?.id) throw new Error("Resend returned no message id");
  return sent.id;
}
