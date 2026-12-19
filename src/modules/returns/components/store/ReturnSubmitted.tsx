import type { CustomerReturn } from "@/modules/returns/schemas";

/** F8 K1. "Kod nadania". Without a code: "Kod nadania wyślemy e-mailem". */
export default function ReturnSubmitted({
  customerReturn: _customerReturn,
}: {
  customerReturn: CustomerReturn;
}) {
  return <h1 className="text-2xl font-medium">Zwrot zgłoszony</h1>;
}
