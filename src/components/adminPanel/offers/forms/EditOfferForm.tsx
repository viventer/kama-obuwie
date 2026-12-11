"use client";

import axios from "axios";
import { useRouter } from "next/navigation";
import { FormEvent } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { OfferWithId } from "@/firebase/schemas/offersSchemas";
import { useErrorHandler } from "@/hooks/useErrorHandler";
import { useToast } from "@/hooks/useToast";
import { publicEnv } from "@/lib/public-env";
import { useFullPageLoading } from "../../global/FullPageLoader";
import { convertOfferPartialToAllegroOfferPartial } from "../helpers/offers";
import { validateOfferForm } from "../helpers/validation";
import ImpliedWarrantySelector from "./ImpliedWarrantySelector";
import ReturnPolicySelector from "./ReturnPolicySelector";
import SellingPricesField from "./SellingPricesField";
import ShippingRatesSelector from "./ShippingRatesSelector";
import WarrantySelector from "./WarrantySelector";

// Konto AL2 jest zamknięte, ale historyczne wartości AL2 zostają w bazie.
// Formularz ich nie edytuje, więc przy zapisie zawsze przywracamy je ze starych danych.
function keepHistoricalAL2<T extends object>(
  next: T | undefined,
  previous: T | undefined,
): T | undefined {
  const al2 = (previous as Record<string, unknown> | undefined)?.AL2;
  if (al2 === undefined) return next;
  return { ...next, AL2: al2 } as T;
}

export default function EditOfferForm({ oldData }: { oldData: OfferWithId }) {
  const { startLoading, stopLoading } = useFullPageLoading();
  const { showToast } = useToast();
  const { handleError } = useErrorHandler();
  const router = useRouter();

  const form = useForm<Partial<OfferWithId>>({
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
    startLoading();
    const formData = form.getValues();
    const validationResult = await validateOfferForm(form, "edit");
    if (!validationResult.isValid) {
      showToast(validationResult.message, "error");
      stopLoading();
      return;
    }

    try {
      await axios.patch(`/api/offers/${oldData.id}`, {
        ...formData,
        sellingPrices: keepHistoricalAL2(
          formData.sellingPrices,
          oldData.sellingPrices,
        ),
        shippingRates: keepHistoricalAL2(
          formData.shippingRates,
          oldData.shippingRates,
        ),
        returnPolicy: keepHistoricalAL2(
          formData.returnPolicy,
          oldData.returnPolicy,
        ),
        warranty: keepHistoricalAL2(formData.warranty, oldData.warranty),
        impliedWarranty: keepHistoricalAL2(
          formData.impliedWarranty,
          oldData.impliedWarranty,
        ),
      });
    } catch (err) {
      showToast(
        "Wystąpił błąd podczas aktualizacji oferty w bazie danych.",
        "error",
      );
      stopLoading();
      return;
    }

    try {
      if (
        oldData?.isAddedToMerchantCenter &&
        oldData.SKU &&
        publicEnv.nodeEnv === "production"
      ) {
        await axios.patch(`/api/merchant-center/offer/${oldData.id}`);
      }
    } catch (err) {
      showToast(
        "Wystąpił błąd podczas aktualizacji oferty w Google Merchant Center.",
        "error",
      );
    }

    let offerPartialAL1: ReturnType<
      typeof convertOfferPartialToAllegroOfferPartial
    >;

    try {
      offerPartialAL1 = convertOfferPartialToAllegroOfferPartial(
        formData,
        "AL1",
      );
    } catch (err) {
      showToast(
        "Wystąpił błąd podczas konwersji oferty na format Allegro.",
        "error",
      );
      stopLoading();
      return;
    }

    try {
      const sizesToProcess = Object.keys(oldData.availability);

      const updatePromises = (["AL1"] as const).flatMap((salesChannel) => {
        const offersIds =
          (oldData.allegroOffersIds?.[salesChannel] as Record<
            string,
            string
          >) || {};

        return sizesToProcess.map(async (size) => {
          const offerPartial = {
            ...offerPartialAL1,
            name: `${form.getValues("title")} ${size != "null" && size ? size : ""}`.trim(),
          };

          const existingOfferId = offersIds[size];

          const createOffer = async (): Promise<string> => {
            const { data } = await axios.post(
              "/api/allegro/offers/individual",
              {
                offerId: oldData.id,
                size,
                salesChannel,
              },
            );
            return data.allegroOfferId as string;
          };

          let offerIdToUpdate = existingOfferId || (await createOffer());

          try {
            await axios.patch(`/api/allegro/offers/${offerIdToUpdate}`, {
              offerPartial,
              salesChannel,
            });
          } catch (err: any) {
            const status = err?.response?.status;
            if (status === 404) {
              offerIdToUpdate = await createOffer();
              await axios.patch(`/api/allegro/offers/${offerIdToUpdate}`, {
                offerPartial,
                salesChannel,
              });
              return;
            }

            throw err;
          }
        });
      });

      await Promise.all(updatePromises);

      showToast("Oferty zostały zaaktualizowane.", "success");
      router.push("/admin-panel/offers");
    } catch (err) {
      handleError(err, "Błąd podczas aktualizacji oferty na Allegro");
    } finally {
      stopLoading();
    }
  };

  const handleReject = (e: FormEvent) => {};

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
        <ShippingRatesSelector />
        <ReturnPolicySelector />
        <ImpliedWarrantySelector />
        <WarrantySelector />
      </div>
      <div className="flex mt-8 gap-4">
        <Button onClick={(e) => handleSubmit(e)} className="w-fit">
          Zapisz
        </Button>
        <Button
          onClick={(e) => handleReject(e)}
          className="w-fit"
          variant="destructive"
        >
          Odrzuć
        </Button>
      </div>
    </Form>
  );
}
