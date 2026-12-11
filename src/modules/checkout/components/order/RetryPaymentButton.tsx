"use client";

import { useRouter } from "next/navigation";
import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { Button } from "@/components/ui/button";
import { useErrorHandler } from "@/hooks/useErrorHandler";
import { RequestError, startPayment } from "@/modules/checkout/checkoutApi";

export default function RetryPaymentButton({ orderId }: { orderId: string }) {
  const { startLoading, stopLoading } = useFullPageLoading();
  const { handleError } = useErrorHandler();
  const router = useRouter();

  const retryPayment = async () => {
    startLoading();
    try {
      const { url } = await startPayment(orderId);
      window.location.href = url;
    } catch (err) {
      handleError(err, "Błąd podczas rejestracji transakcji P24.");
      if (err instanceof RequestError && err.status === 409) {
        router.refresh();
      }
      return;
    } finally {
      stopLoading();
    }
  };

  return (
    <Button variant={"important"} onClick={retryPayment}>
      Ponów płatność
    </Button>
  );
}
