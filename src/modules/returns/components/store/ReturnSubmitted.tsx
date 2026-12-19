import type { CustomerReturn } from "@/modules/returns/schemas";

/**
 * F8 K1. "Kod nadania" for `state` CODE, "Kod nadania wyślemy e-mailem" for NO_CODE. The page can be opened again later, so
 * the other states have no code and say what happened to the return.
 */
export default function ReturnSubmitted({
  customerReturn: _customerReturn,
}: {
  customerReturn: CustomerReturn;
}) {
  return <h1 className="text-2xl font-medium">Zwrot zgłoszony</h1>;
}
