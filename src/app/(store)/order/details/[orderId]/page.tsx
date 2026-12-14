import { notFound } from "next/navigation";
import CustomerOrderDetails from "@/modules/checkout/components/CustomerOrderDetails";
import OrderContactInfo from "@/modules/checkout/components/order/OrderContactInfo";
import OrderDeliveryDetails from "@/modules/checkout/components/order/OrderDeliveryDetails";
import OrderInfo from "@/modules/checkout/components/order/OrderInfo";
import OrderTransactionDetails from "@/modules/checkout/components/order/OrderTransactionDetails";
import { getCustomerOrder } from "@/modules/checkout/server/queries";

type Props = {
  params: Promise<{ orderId: string }>;
};

export async function generateMetadata() {
  return {
    title: `Szczegóły zamówienia`,
  };
}

export default async function OrderDetailsPage(props: Props) {
  const { orderId } = await props.params;
  const orderData = await getCustomerOrder(orderId);

  if (!orderData) {
    notFound();
  }

  return (
    <div className="space-y-6 my-4">
      <section>
        <h2 className="font-medium text-2xl">Szczegóły zamówienia</h2>
        <p>
          Poniżej znajdziesz dokładne i{" "}
          <span className="font-bold">aktualne</span> informacje dotyczące
          Twojego zamówienia.
        </p>
      </section>
      <OrderInfo orderData={orderData} />
      {orderData.paymentType !== "COD" ? (
        <OrderTransactionDetails orderData={orderData} />
      ) : null}
      <OrderDeliveryDetails orderData={orderData} />
      <CustomerOrderDetails orderData={orderData} />
      <OrderContactInfo />
    </div>
  );
}
