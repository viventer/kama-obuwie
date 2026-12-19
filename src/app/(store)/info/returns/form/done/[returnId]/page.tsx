import { notFound, redirect } from "next/navigation";
import ReturnSubmitted from "@/modules/returns/components/store/ReturnSubmitted";
import {
  getCustomerOrders,
  getCustomerReturn,
} from "@/modules/returns/server/queries";

/** The code, or "Kod nadania wyślemy e-mailem". Also opened with "Pokaż kod". */
export default async function ReturnDonePage({
  params,
}: {
  params: Promise<{ returnId: string }>;
}) {
  const [{ returnId }, orders] = await Promise.all([
    params,
    getCustomerOrders(),
  ]);
  if (!orders) redirect("/info/returns/form?problem=session");
  const customerReturn = await getCustomerReturn(returnId);
  if (!customerReturn) notFound();
  const hasOtherOrders = orders.some(
    ({ number, refusal }) => number !== customerReturn.orderNumber && !refusal,
  );
  return (
    <ReturnSubmitted
      customerReturn={customerReturn}
      hasOtherOrders={hasOtherOrders}
    />
  );
}
