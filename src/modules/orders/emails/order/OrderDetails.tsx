import type { EmailOrderData } from "@/modules/orders/schemas";
import ContactSection from "../ContactSection";
import OrderAdditionalInfo from "./OrderAdditionalInfo";
import OrderAddressData from "./OrderAddressData";
import { Divider } from "./OrderEmailLayout";
import OrderedItemsList from "./OrderedItemsList";
import OrderStatusAndPayment from "./OrderStatusAndPayment";

/** The body shared by the e-mails about an order that goes on. */
export default function OrderDetails({
  emailOrderData,
}: {
  emailOrderData: EmailOrderData;
}) {
  return (
    <>
      <OrderStatusAndPayment emailOrderData={emailOrderData} />
      <Divider />
      <OrderAddressData emailOrderData={emailOrderData} />
      <Divider />
      <OrderedItemsList emailOrderData={emailOrderData} />
      <Divider />
      <OrderAdditionalInfo emailOrderData={emailOrderData} />
      <Divider />
      <ContactSection />
    </>
  );
}
