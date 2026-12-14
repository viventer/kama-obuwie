import type { EmailOrderData } from "@/modules/orders/schemas";
import OrderDetails from "./OrderDetails";
import OrderEmailLayout from "./OrderEmailLayout";

export default function OrderSent({
  emailOrderData,
}: {
  emailOrderData: EmailOrderData;
}) {
  return (
    <OrderEmailLayout
      preview="Twoje zamówienie jest już w drodze"
      heading="Zamówienie wysłane!"
      description="Paczka z Twoim zamówieniem jest już w drodze. Poniżej znajdziesz szczegóły dotyczące dostawy oraz zamówionych produktów."
    >
      <OrderDetails emailOrderData={emailOrderData} />
    </OrderEmailLayout>
  );
}
