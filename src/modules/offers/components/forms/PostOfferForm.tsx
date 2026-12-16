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
import { actionHref } from "@/modules/background-actions/components/indicator/logic";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { ProductWithId, SizingTable } from "@/modules/catalog/schemas";
import { postOfferAction } from "@/modules/offers/actions";
import {
  findPublicationProblems,
  type PublicationProblem,
} from "@/modules/offers/publicationProblems";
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

/** The problems are shown in one toast, so only the first ones. */
const MAX_PROBLEMS_SHOWN = 4;
const PROBLEMS_DURATION_MS = 12_000;
const BACKGROUND_TOAST_DURATION_MS = 10_000;

const describeProblems = (problems: PublicationProblem[]): string => {
  const shown = problems
    .slice(0, MAX_PROBLEMS_SHOWN)
    .map(({ message }) => message);
  const more = problems.length - shown.length;
  return more > 0
    ? `${shown.join(" ")} Jeszcze problemów: ${more}.`
    : shown.join(" ");
};

export default function PostOfferForm({
  oldOfferData,
  productData,
  sizingTable,
  options,
}: {
  oldOfferData: OfferWithId;
  productData: ProductWithId;
  sizingTable: Pick<SizingTable, "insoleLengths" | "allegroId"> | null;
  options: OfferOptions;
}) {
  const sizes = (sizingTable?.insoleLengths ?? []).map(({ size }) => size);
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
  const runAction = useSaveAction({ loading: false });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const fieldError = await findFieldError(form);
    if (fieldError) {
      showToast(fieldError, "error");
      return;
    }
    // The same check as on the server. The form has one stock for all colors, a size with 0 gets no offer.
    const values = form.getValues();
    const problems = findPublicationProblems({
      product: productData,
      sizingTable,
      availability: Object.fromEntries(
        colorVariants.map((color) => [color, values.availability]),
      ),
      title: values.title,
      saleTerms: values,
    });
    if (problems.length > 0) {
      showToast(describeProblems(problems), "error", PROBLEMS_DURATION_MS);
      return;
    }

    setIsPosting(true);
    const posted = await runAction(
      postOfferAction({
        actionId,
        offerId: oldOfferData.id,
        values,
      }),
    );
    setIsPosting(false);
    if (!posted) return;
    // The offers are made by a background action, so nothing is "listed" yet. Warnings of the action have their toast.
    showToast(
      "Zlecono wystawienie. Oferty powstają w tle, postęp jest w „Akcjach w tle”.",
      "default",
      BACKGROUND_TOAST_DURATION_MS,
      {
        label: "Akcje w tle",
        onClick: () => router.push(actionHref(actionId)),
      },
    );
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

  return (
    <Form {...form}>
      {isPosting && <MiniLoader />}
      <div className={isPosting ? "hidden" : "flex flex-col gap-6"}>
        <TitlesField colorVariants={colorVariants} />
        <MerchantCenterField colorVariants={colorVariants} />
        <SellingPricesField />
        <OfferOptionsFields options={options} />
        <AvailabilityField sizes={sizes} />
      </div>
      <div className={isPosting ? "hidden" : "flex mt-8 gap-4"}>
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
