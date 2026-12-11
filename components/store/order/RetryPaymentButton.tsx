"use client";

import axios from "axios";
import { useRouter } from "next/navigation";
import { useFullPageLoading } from "@/components/adminPanel/global/FullPageLoader";
import { Button } from "@/components/ui/button";
import { useErrorHandler } from "@/hooks/useErrorHandler";

export default function RetryPaymentButton({ orderId }: { orderId: string }) {
  const { startLoading, stopLoading } = useFullPageLoading();
  const { handleError } = useErrorHandler();
  const router = useRouter();

  const retryPayment = async () => {
    startLoading();
    try {
      const { data: p24Response } = await axios.post("/api/p24/register", {
        orderId,
      });
      window.location.href = p24Response.url;
    } catch (err) {
      handleError(err, "Błąd podczas rejestracji transakcji P24.");
      if (axios.isAxiosError(err) && err.response?.status === 409) {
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
