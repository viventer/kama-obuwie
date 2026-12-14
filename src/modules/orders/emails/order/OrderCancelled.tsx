import { Section, Text } from "@react-email/components";
import type { EmailOrderData } from "@/modules/orders/schemas";
import ContactSection from "../ContactSection";
import OrderAdditionalInfo from "./OrderAdditionalInfo";
import OrderEmailLayout, { Divider } from "./OrderEmailLayout";
import OrderedItemsList from "./OrderedItemsList";

export default function OrderCancelled({
  emailOrderData,
}: {
  emailOrderData: EmailOrderData;
}) {
  return (
    <OrderEmailLayout
      preview="Twoje zamówienie zostało anulowane"
      heading="Zamówienie anulowane"
    >
      <Section className="py-[20px] px-10">
        <Text className="m-0 text-[14px] font-medium mb-2">
          Niestety musieliśmy anulować Twoje zamówienie{" "}
          <span className="font-bold">
            #{emailOrderData.orderDetails.number}
          </span>{" "}
          z powodu brakujących produktów w magazynie. Przepraszamy za wszelkie
          niedogodności.
        </Text>
        {emailOrderData.paymentType !== "COD" &&
        emailOrderData.orderDetails.status === "NEW" ? (
          <Text className="m-0 text-[14px] font-medium mb-2">
            Wpłata za zamówienie
            <span className="font-bold"> zostanie automatycznie zwrócona</span>{" "}
            na Twoje konto w ciągu kilku dni roboczych.
          </Text>
        ) : null}
      </Section>
      <Divider />
      <ContactSection />
      <Divider />
      <OrderedItemsList emailOrderData={emailOrderData} />
      <Divider />
      <OrderAdditionalInfo emailOrderData={emailOrderData} />
    </OrderEmailLayout>
  );
}
