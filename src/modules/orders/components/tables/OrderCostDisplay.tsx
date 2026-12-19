import { StoredOrder } from "@/modules/orders/schemas";

export default function OrderCostDisplay({ order }: { order: StoredOrder }) {
  // The total of store refunds holds the delivery too, and this line shows only the products.
  const refundedAmount =
    (Number(order.refund?.amount?.amount) || 0) -
    (Number(order.refund?.delivery?.amount) || 0);
  const productsCost = order.lineItems.reduce(
    (total, item) => total + Number(item.price.amount) * item.quantity,
    0,
  );

  const allegroMethodName = order.delivery?.allegroMethod?.name;
  const isCourier = order.delivery?.method === "courier";
  const isDtcCodCourier =
    order.salesChannel === "DTC" && order.paymentType === "COD" && isCourier;

  const DTCMethodName = isDtcCodCourier
    ? "Inpost Kurier Pobranie"
    : `Inpost${isCourier ? " Kurier" : " Paczkomat"}`;

  return (
    <div>
      {" "}
      {order?.delivery?.method && order.delivery?.cost && (
        <div>
          {allegroMethodName ? allegroMethodName : DTCMethodName}{" "}
          <span className="font-medium">
            {order.delivery.cost.amount} {order.delivery.cost.currency}
          </span>
        </div>
      )}
      <div>
        Produkty:{" "}
        <span className="font-medium">
          {productsCost - refundedAmount} {order.lineItems[0]?.price.currency}
        </span>
      </div>
      <div className="font-medium text-sm">
        <span className="font-light">Suma:</span>{" "}
        {order.summary.totalToPay.amount} {order.summary.totalToPay.currency}
      </div>
    </div>
  );
}
