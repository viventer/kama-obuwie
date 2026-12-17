"use client";

import { useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useForm } from "react-hook-form";
import SingleSelect from "@/components/admin/form/SingleSelect";
import { Button } from "@/components/admin/ui/button";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { Order } from "@/modules/orders/schemas";
import { refundAllegroPaymentAction } from "../actions";
import { useRefundResult } from "../hooks/useRefundResult";
import type { RefundAllegroPayment } from "../schemas";
import ItemsToRefundList from "./ItemsToRefundList";

export const refundReasons = [
  { name: "zwrot produktu", value: "REFUND" },
  {
    name: "reklamacja",
    value: "COMPLAINT",
  },
  { name: "brak produktu", value: "PRODUCT_NOT_AVAILABLE" },
  { name: "zwrot nadpłaty", value: "OVERPAID" },
  { name: "anulowanie przez kupującego", value: "CANCELLED_BY_BUYER" },
  { name: "nieodebrane zamówienie", value: "NOT_COLLECTED" },
  { name: "brak pełnej kwoty za zamówienie", value: "PAID_VALUE_TOO_LOW" },
];

/** Inputs keep what was typed; the numbers are read on submit. */
export type RefundFormValues = {
  reason: RefundAllegroPayment["reason"];
  lineItems: { quantity: string; amount: string }[];
  sellerComment: string;
};

export default function SendRefundForm({
  orderId,
  lineItems,
}: {
  orderId: string;
  lineItems: Order["lineItems"];
}) {
  const form = useForm<RefundFormValues>({
    defaultValues: { reason: "REFUND", lineItems: [], sellerComment: "" },
  });

  const { showDialog } = useConfirmDialog();
  const { showToast } = useToast();
  const handleRefund = useRefundResult();
  const router = useRouter();

  const handleReject = (e: FormEvent) => {
    e.preventDefault();

    showDialog({
      message: "Czy na pewno chcesz odrzucić zmiany?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: () => {
        router.back();
        showToast("Zmiany zostały odrzucone.", "default");
      },
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    const isValid = await form.trigger();
    if (!isValid) {
      showToast("Formularz zawiera błędy.", "error");
      return;
    }

    const { reason, sellerComment, lineItems: values } = form.getValues();
    const lines = lineItems.map(({ id }, index) => ({
      id,
      quantity: Number(values[index].quantity),
      amount: Number(values[index].amount).toFixed(2),
    }));
    const total = lines.reduce((sum, { amount }) => sum + Number(amount), 0);
    if (!(total > 0)) {
      showToast("Kwota zwrotu musi być większa niż 0.", "error");
      return;
    }

    showDialog({
      message: `Czy na pewno chcesz zwrócić ${total.toFixed(2)} zł?`,
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        const isRefunded = await handleRefund(
          refundAllegroPaymentAction({
            orderId,
            reason,
            sellerComment,
            lineItems: lines,
          }),
        );
        if (!isRefunded) return;
        router.back();
        showToast("Wpłata została zwrócona.", "success");
      },
    });
  };

  return (
    <Form {...form}>
      <div className="flex flex-col gap-4 mt-8">
        <FormField
          control={form.control}
          name="reason"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormControl>
                <SingleSelect
                  availableOptions={refundReasons}
                  label="Powód zwrotu"
                  value={field.value}
                  onChange={field.onChange}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <ItemsToRefundList lineItems={lineItems} />
        <FormField
          control={form.control}
          name="sellerComment"
          render={({ field }) => (
            <FormItem className="flex-1">
              <FormLabel className="text-sm opacity-85 font-normal">
                Komentarz sprzedawcy
              </FormLabel>
              <FormControl>
                <Textarea
                  className="w-full p-2 border rounded"
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  maxLength={250}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <div className="flex gap-4 mt-8">
          <Button type="button" onClick={handleSubmit} className="w-fit">
            Zapisz
          </Button>
          <Button
            type="button"
            onClick={handleReject}
            className="w-fit"
            variant="destructive"
          >
            Odrzuć
          </Button>
        </div>
      </div>
    </Form>
  );
}
