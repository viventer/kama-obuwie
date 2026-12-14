import { StoredOrder } from "@/modules/orders/schemas";
import OrderItem from "./order/OrderItem";

export default function CustomerOrderDetails({
  orderData,
}: {
  orderData: StoredOrder;
}) {
  return (
    <div>
      <section className="max-w-xl flex flex-col gap-2 mb-4">
        <h2 className="font-medium text-xl">Zamówione produkty</h2>
        {orderData.lineItems.map((item) => (
          <OrderItem key={item.id} itemData={item} />
        ))}
      </section>
      <section>
        <p>
          <span className="font-medium text-lg">Koszt dostawy: </span>
          {orderData.delivery?.cost?.amount} zł
        </p>
        <p>
          <span className="font-medium text-lg">Łączna kwota: </span>
          {orderData.summary?.totalToPay.amount} zł
        </p>
      </section>
    </div>
  );
}
