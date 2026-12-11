import { ClockIcon } from "lucide-react";
import { getShippingInfo } from "@/modules/storefront/store";

export default function ShippingInfo({ className }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2 font-medium ${className}`}>
      <ClockIcon className="size-5 text-success" />
      {getShippingInfo()}
    </p>
  );
}
