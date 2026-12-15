"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { useForm } from "react-hook-form";
import MiniLoader from "@/components/admin/MiniLoader";
import { useConfirmDialog } from "@/components/providers/ConfirmDialogProvider";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { ProductWithId } from "@/modules/catalog/schemas";
import { findMissingSaleTerm } from "@/modules/offers/action-schemas";
import { postOfferAction } from "@/modules/offers/actions";
import { validateAvailability } from "@/modules/offers/availability";
import {
  type OfferOptions,
  type OfferWithId,
  PostOfferFormSchema,
  type PostOfferFormValues,
} from "@/modules/offers/schemas";
import { findFieldError } from "../helpers/validation";
import AvailabilityField from "./AvailabilityField";
import MerchantCenterField from "./MerchantCenterField";
import OfferOptionsFields from "./OfferOptionsFields";
import SellingPricesField from "./SellingPricesField";
import TitlesField from "./TitlesField";

export default function PostOfferForm({
  oldOfferData,
  productData,
  sizes,
  options,
}: {
  oldOfferData: OfferWithId;
  productData: ProductWithId;
  sizes: string[];
  options: OfferOptions;
}) {
  const [isPosting, setIsPosting] = useState(false);
  const [actionId] = useState(() => crypto.randomUUID());
  const colorVariants = (productData.colorVariants ?? []).map(
    getColorVariantName,
  );
  const form = useForm<PostOfferFormValues>({
    resolver: zodResolver(PostOfferFormSchema),
    defaultValues: {
      title: {},
      sellingPrices: oldOfferData.sellingPrices || {},
      shippingRates: oldOfferData.shippingRates || {},
      availability: {
        ...Object.fromEntries(sizes.map((size) => [size, { value: "1" }])),
        ...oldOfferData.availability,
      },
      returnPolicy: oldOfferData.returnPolicy || {},
      warranty: oldOfferData.warranty || {},
      impliedWarranty: oldOfferData.impliedWarranty || {},
      EAN: {},
      addToMerchantCenter: true,
      merchantCenterTitle: {},
    },
  });

  const { showToast } = useToast();
  const runAction = useSaveAction();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const problem =
      (await findFieldError(form)) ??
      validateAvailability(form.getValues("availability"))?.message ??
      findMissingSaleTerm(form.getValues());
    if (problem) {
      showToast(problem, "error");
      return;
    }

    setIsPosting(true);
    const posted = await runAction(
      postOfferAction({
        actionId,
        offerId: oldOfferData.id,
        values: form.getValues(),
      }),
    );
    setIsPosting(false);
    if (!posted) return;
    if (!posted.hasWarnings) {
      showToast("Oferta została wystawiona.", "success");
    }
    router.replace("/admin-panel/create-products/post-offer");
  };

  const { showDialog } = useConfirmDialog();
  const router = useRouter();
  const handleReject = async (e: FormEvent) => {
    e.preventDefault();

    showDialog({
      message: "Czy na pewno chcesz odrzucić zmiany?",
      description: "Ta operacja jest nieodwracalna.",
      onConfirm: async () => {
        router.back();
        showToast("Zmiany zostały odrzucone.", "default");
      },
    });
  };

  if (isPosting) {
    return <MiniLoader />;
  }

  return (
    <Form {...form}>
      <div className="flex flex-col gap-6">
        <TitlesField colorVariants={colorVariants} />
        <MerchantCenterField colorVariants={colorVariants} />
        <SellingPricesField />
        <OfferOptionsFields options={options} />
        <AvailabilityField sizes={sizes} mode="create" />
      </div>
      <div className="flex mt-8 gap-4">
        <Button onClick={handleSubmit} className="w-fit">
          Wystaw
        </Button>
        <Button onClick={handleReject} className="w-fit" variant="destructive">
          Odrzuć
        </Button>
      </div>
    </Form>
  );
}
