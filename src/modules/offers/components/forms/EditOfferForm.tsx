"use client";

import { useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import {
  type EditOffer,
  findMissingSaleTerm,
} from "@/modules/offers/action-schemas";
import { editOfferAction } from "@/modules/offers/actions";
import type { OfferOptions, OfferWithId } from "@/modules/offers/schemas";
import { findFieldError } from "../helpers/validation";
import OfferOptionsFields from "./OfferOptionsFields";
import SellingPricesField from "./SellingPricesField";

export default function EditOfferForm({
  oldData,
  options,
}: {
  oldData: OfferWithId;
  options: OfferOptions;
}) {
  const { showToast } = useToast();
  const runAction = useSaveAction();
  const router = useRouter();

  const form = useForm<Omit<EditOffer, "offerId">>({
    defaultValues: {
      title: oldData.title || "",
      sellingPrices: oldData.sellingPrices || {},
      shippingRates: oldData.shippingRates || {},
      returnPolicy: oldData.returnPolicy || {},
      warranty: oldData.warranty || {},
      impliedWarranty: oldData.impliedWarranty || {},
    },
    mode: "onChange",
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const problem =
      (await findFieldError(form)) ?? findMissingSaleTerm(form.getValues());
    if (problem) {
      showToast(problem, "error");
      return;
    }
    const saved = await runAction(
      editOfferAction({ offerId: oldData.id, ...form.getValues() }),
    );
    if (!saved || saved.hasWarnings) return;
    showToast("Oferty zostały zaaktualizowane.", "success");
    router.push("/admin-panel/offers");
  };

  return (
    <Form {...form}>
      <div className="flex flex-col gap-6">
        <FormItem>
          <FormLabel className="font-medium">Tytuł oferty</FormLabel>
          <FormField
            control={form.control}
            name="title"
            rules={{
              required: "Tytuł oferty jest wymagany",
              minLength: {
                value: 12,
                message: "Tytuł musi mieć minimum 12 znaków",
              },
              maxLength: {
                value: 72,
                message: "Tytuł może mieć maksymalnie 72 znaki",
              },
            }}
            render={({ field }) => (
              <>
                <Input
                  type="text"
                  value={field.value || ""}
                  onChange={field.onChange}
                  minLength={12}
                  maxLength={72}
                />
              </>
            )}
          />
        </FormItem>
        <SellingPricesField />
        <OfferOptionsFields options={options} />
      </div>
      <div className="flex mt-8 gap-4">
        <Button onClick={handleSubmit} className="w-fit">
          Zapisz
        </Button>
        <Button type="button" className="w-fit" variant="destructive">
          Odrzuć
        </Button>
      </div>
    </Form>
  );
}
