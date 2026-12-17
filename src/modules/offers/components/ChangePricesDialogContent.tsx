"use client";

import { FormEvent, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/admin/ui/button";
import { Input } from "@/components/admin/ui/input";
import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import { changePricesAction } from "../actions";
import { OfferWithId } from "../schemas";

export default function ChangePricesDialogContent({
  offerData,
}: {
  offerData: OfferWithId;
}) {
  const sizes = Object.keys(offerData.availability);

  const { closeDialog } = useDialogWindow();
  const { showToast } = useToast();
  const runAction = useSaveAction();

  const form = useForm({
    defaultValues: {
      DTC: offerData.sellingPrices.DTC,
      AL1: offerData.sellingPrices.AL1,
      POS: offerData.sellingPrices.POS,
      // Without an object here the form builds an array out of the numeric sizes, and the action refuses it.
      allegroIndividualPrices: offerData.allegroIndividualPrices ?? {},
    },
  });

  useEffect(() => {
    sizes.forEach((size) => {
      const current = form.getValues(`allegroIndividualPrices.${size}.value`);
      if (current == null) {
        form.setValue(
          `allegroIndividualPrices.${size}.value`,
          offerData.sellingPrices.AL1!,
        );
      }
    });
  }, [offerData, sizes, form]);

  // Watch AL1 and update all individual size prices when AL1 really changes
  const watchedAL1 = form.watch("AL1");
  const prevAL1Ref = useRef<string | number | undefined>(form.getValues("AL1"));
  useEffect(() => {
    const prev = prevAL1Ref.current;
    const prevNum = prev === undefined || prev === "" ? NaN : Number(prev);
    const currentNum =
      watchedAL1 === undefined || watchedAL1 === "" ? NaN : Number(watchedAL1);

    const bothNaN = Number.isNaN(prevNum) && Number.isNaN(currentNum);
    if (bothNaN) return; // both empty/invalid — no change
    if (prevNum === currentNum) return; // numeric value didn't change

    sizes.forEach((size) => {
      form.setValue(`allegroIndividualPrices.${size}.value`, watchedAL1!);
    });

    prevAL1Ref.current = watchedAL1;
  }, [watchedAL1, sizes, form]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const { DTC, AL1, POS, allegroIndividualPrices } = form.getValues();
    const saved = await runAction(
      changePricesAction({
        offerId: offerData.id,
        DTC,
        AL1,
        POS,
        sizePrices: allegroIndividualPrices ?? {},
      }),
    );
    if (!saved) return;
    if (!saved.hasWarnings) {
      showToast("Ceny zostały zaktualizowane.", "success");
    }
    closeDialog();
  };

  return (
    <div>
      <Form {...form}>
        <section className="flex gap-x-4 gap-y-3 flex-wrap mb-6">
          <FormField
            control={form.control}
            name="DTC"
            render={({ field }) => (
              <FormItem className="w-[90px]">
                <FormLabel className="text-sm opacity-85 font-normal">
                  DTC
                </FormLabel>
                <Input
                  type="number"
                  value={field.value || ""}
                  onChange={field.onChange}
                  min={0.01}
                  step={0.01}
                />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="AL1"
            render={({ field }) => (
              <FormItem className="w-[90px]">
                <FormLabel className="text-sm opacity-85 font-normal">
                  AL1
                </FormLabel>
                <Input
                  type="number"
                  value={field.value || ""}
                  onChange={field.onChange}
                  min={0.01}
                  step={0.01}
                />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="POS"
            render={({ field }) => (
              <FormItem className="w-[90px]">
                <FormLabel className="text-sm opacity-85 font-normal">
                  POS
                </FormLabel>
                <Input
                  type="number"
                  value={field.value || ""}
                  onChange={field.onChange}
                  min={0.01}
                  step={0.01}
                />
              </FormItem>
            )}
          />
        </section>
        <section className="mb-6">
          <h3 className="font-medium mb-2">
            Ceny dla poszczególnych rozmiarów na AL1
          </h3>
          <div className="flex gap-x-4 gap-y-3 flex-wrap">
            {sizes.map((size) => (
              <FormField
                key={size}
                control={form.control}
                name={`allegroIndividualPrices.${size}.value`}
                render={({ field }) => (
                  <FormItem className="w-[90px]">
                    <FormLabel className="text-sm opacity-85 font-normal">
                      r. {size}
                    </FormLabel>
                    <Input
                      type="number"
                      value={field.value || ""}
                      onChange={field.onChange}
                      min={0.01}
                      step={0.01}
                    />
                  </FormItem>
                )}
              />
            ))}
          </div>
        </section>
      </Form>
      <div className="flex mt-2 gap-4">
        <Button onClick={handleSubmit} className="w-fit">
          Zapisz
        </Button>
        <Button onClick={closeDialog} className="w-fit" variant="destructive">
          Odrzuć
        </Button>
      </div>
    </div>
  );
}
