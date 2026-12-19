import { redirect } from "next/navigation";
import ReturnSubmitted from "@/modules/returns/components/store/ReturnSubmitted";
import { getCustomerReturn } from "@/modules/returns/server/queries";

/** The code, or "Kod nadania wyślemy e-mailem". Also opened with "Pokaż kod". */
export default async function ReturnDonePage({
  params,
}: {
  params: Promise<{ returnId: string }>;
}) {
  const customerReturn = await getCustomerReturn((await params).returnId);
  if (!customerReturn) redirect("/info/returns/form?problem=session");
  return <ReturnSubmitted customerReturn={customerReturn} />;
}
