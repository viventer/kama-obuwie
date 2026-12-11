import { buildOrder } from "../../fixtures/order";

/** Resend sink address. Outside production the S2 seam ignores `to` and uses EMAIL_NONPROD_RECIPIENT. */
export const RESEND_SINK = "delivered@resend.dev";

/**
 * One email from the order template. The recipient is forced to the sink, because the sandbox env loader
 * does not read EMAIL_NONPROD_RECIPIENT and without it S2 falls back to a hard-coded gmail address.
 */
export async function sendSandboxOrderCreatedEmail(
  orderNumber: string,
): Promise<string> {
  if (!process.env.RESEND_API_KEY)
    throw new Error("RESEND_API_KEY is missing in the sandbox env");
  process.env.EMAIL_NONPROD_RECIPIENT = RESEND_SINK;

  const { sendOrderEmail } = await import(
    "@/modules/orders/server/orderEmails"
  );
  const order = buildOrder("COD", { number: orderNumber });
  const sent = await sendOrderEmail("orderCreated", {
    ...order,
    id: "sandbox-order",
    buyer: { ...order.buyer, email: RESEND_SINK },
  });
  if (!sent?.id) throw new Error("Resend returned no message id");
  return sent.id;
}
