import type { EmailOrderData } from "@/modules/orders/schemas";
import OrderDetails from "./OrderDetails";
import OrderEmailLayout from "./OrderEmailLayout";

export default function OrderCreated({
  emailOrderData,
}: {
  emailOrderData: EmailOrderData;
}) {
  return (
    <OrderEmailLayout
      preview="Zobacz dane dotyczące Twojego zamówienia"
      heading="Dziękujemy za zamówienie!"
      description={
        emailOrderData.orderDetails.status === "UNPAID"
          ? "Otrzymaliśmy Twoje zamówienie. Po otrzymaniu płatności rozpoczniemy jego realizację."
          : "Otrzymaliśmy Twoje zamówienie i rozpoczęliśmy jego realizację."
      }
    >
      <OrderDetails emailOrderData={emailOrderData} />
    </OrderEmailLayout>
  );
}
