"use client";

import { UseFormReturn } from "react-hook-form";
import { CheckoutData } from "@/firebase/schemas/checkoutSchemas";
import DeliveryAddressFields from "./DeliveryAddressFields";
import DeliveryMethodSelector from "./DeliveryMethodSelector";

export default function SecondStepForm({
  form,
}: {
  form: UseFormReturn<CheckoutData>;
}) {
  const deliveryMethod = form.watch("deliveryMethod");

  return (
    <div className="flex flex-col gap-8">
      <DeliveryMethodSelector form={form} />
      {deliveryMethod === "courier" && <DeliveryAddressFields form={form} />}
    </div>
  );
}
