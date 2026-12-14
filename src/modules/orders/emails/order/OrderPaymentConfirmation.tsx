import type { EmailOrderData } from "@/modules/orders/schemas";
import OrderDetails from "./OrderDetails";
import OrderEmailLayout from "./OrderEmailLayout";

export default function OrderPaymentConfirmation({
  emailOrderData,
}: {
  emailOrderData: EmailOrderData;
}) {
  return (
    <OrderEmailLayout
      preview="Potwierdzenie płatności"
      heading="Zamówienie opłacone"
      description={`Otrzymaliśmy Twoją płatność za zamówienie #${emailOrderData.orderDetails.number}. Teraz przejdziemy do jego realizacji. O wysłaniu paczki poinformujemy Cię w kolejnym e-mailu.`}
    >
      <OrderDetails emailOrderData={emailOrderData} />
    </OrderEmailLayout>
  );
}
