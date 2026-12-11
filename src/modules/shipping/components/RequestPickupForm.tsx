"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/useToast";
import { requestPickupAction } from "../actions";
import type { PickupProposal, RequestPickupResult } from "../schemas";

const requestPickupSchema = z.object({
  pickupDateProposalId: z.string().min(1, "Musisz wybrać datę podjazdu"),
});

type RequestPickupFormData = z.infer<typeof requestPickupSchema>;

const WARNINGS: Record<RequestPickupResult["warnings"][number], string> = {
  pending:
    "Allegro nie potwierdziło jeszcze podjazdu. Sprawdź w Allegro Wysyłam, czy został zamówiony.",
  order:
    "Podjazd został zamówiony, ale nie udało się zapisać tego w zamówieniu.",
};

export default function RequestPickupForm({
  pickupProposals,
  shipmentId,
  orderId,
}: {
  pickupProposals: PickupProposal[];
  shipmentId: string;
  orderId: string;
}) {
  const form = useForm<RequestPickupFormData>({
    resolver: zodResolver(requestPickupSchema),
    defaultValues: {
      pickupDateProposalId: "",
    },
  });

  const { startLoading, stopLoading } = useFullPageLoading();
  const { showToast } = useToast();
  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    startLoading();

    const { pickupDateProposalId } = form.getValues();
    const result = await requestPickupAction({
      orderId,
      shipmentId,
      pickupDateProposalId,
      pickupDate: pickupProposals.find(
        (proposal) => proposal.id === pickupDateProposalId,
      )?.name,
    }).catch(() => null);
    stopLoading();
    if (!result) {
      showToast(
        "Brak odpowiedzi serwera. Sprawdź w Allegro Wysyłam, czy podjazd został zamówiony.",
        "error",
      );
      return;
    }
    if (!result.ok) {
      showToast(result.error.message, "error");
      return;
    }

    for (const warning of result.data.warnings) {
      showToast(WARNINGS[warning], "error");
    }
    if (result.data.warnings.length === 0) {
      showToast("Podjazd kuriera został zamówiony pomyślnie.", "success");
    }
    router.replace(`/admin-panel/orders/processing`);
  };

  const handleReject = (e: FormEvent) => {
    e.preventDefault();

    showToast("Podjazd został już zamówiony", "default");

    router.replace(`/admin-panel/orders/processing`);
  };

  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="pickupDateProposalId"
        render={({ field }) => (
          <FormItem className="space-y-3">
            <FormLabel className="font-medium text-lg">
              Wybierz datę podjazdu kuriera
            </FormLabel>
            <FormControl>
              <RadioGroup
                onValueChange={field.onChange}
                value={field.value}
                className="flex flex-col space-y-2"
              >
                {pickupProposals.map((proposal) => (
                  <div
                    key={proposal.id}
                    className="flex items-center space-x-3"
                  >
                    <RadioGroupItem value={proposal.id} id={proposal.id} />
                    <Label
                      htmlFor={proposal.id}
                      className="font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer text-md"
                    >
                      <div className="flex flex-col">
                        <span>{proposal.name}</span>
                        {proposal.description && (
                          <span className="text-xs text-muted-foreground">
                            {proposal.description}
                          </span>
                        )}
                      </div>
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="flex mt-8 gap-4">
        <Button onClick={(e) => handleSubmit(e)} className="w-fit">
          Zamów podjazd
        </Button>
        <Button
          onClick={(e) => handleReject(e)}
          className="w-fit"
          variant={"ghost"}
        >
          Podjazd został już zamówiony
        </Button>
      </div>
    </Form>
  );
}
