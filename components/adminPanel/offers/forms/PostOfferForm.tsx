"use client";

import { Form } from "@/components/ui/form";
import {
  PostOfferFormSchema,
  Offer,
  OfferWithId,
} from "@/firebase/schemas/offersSchemas";
import {
  OffersIds,
  ProductWithId,
  SizingTableWithId,
} from "@/firebase/schemas/productsSchemas";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import SellingPricesField from "./SellingPricesField";
import ShippingRatesSelector from "./ShippingRatesSelector";
import AvailabilityField from "./AvailabilityField";
import { FormEvent, useEffect, useState } from "react";
import axios from "axios";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { useErrorHandler } from "@/hooks/useErrorHandler";
import type { PostOfferBody } from "@/app/api/allegro/offers/route";
import { getPostOfferBody } from "@/server-actions/offers/offers";
import { getColorVariantName } from "../../assortment/helpers/productsHelpers";
import { getImagesUrls } from "@/server-actions/files/files";
import { useConfirmDialog } from "@/app/providers/ConfirmDialogProvider";
import { useRouter } from "next/navigation";
import MiniLoader from "../../global/MiniLoader";
import ReturnPolicySelector from "./ReturnPolicySelector";
import { handleApiError } from "@/server-actions/errorHandlers";
import ImpliedWarrantySelector from "./ImpliedWarrantySelector";
import WarrantySelector from "./WarrantySelector";
import TitlesField from "./TitlesField";
import MerchantCenterField from "./MerchantCenterField";
import EANsField from "./EANsField";
import { generateUniqueSKU } from "@/server-actions/products/SKU";
import { validateOfferForm } from "../helpers/validation";

export type PostOfferFormValues = Pick<
  Offer,
  | "sellingPrices"
  | "shippingRates"
  | "availability"
  | "returnPolicy"
  | "warranty"
  | "impliedWarranty"
> & {
  title: Record<string, string>; // { colorVariantName: title }
  EAN?: Record<string, Record<string, string | undefined>>; // { colorVariantName: { size: EAN } }
  addToMerchantCenter: boolean;
  merchantCenterTitle?: Record<string, string>;
};

export default function PostOfferForm({
  oldOfferData,
  productData,
}: {
  oldOfferData: OfferWithId;
  productData: ProductWithId;
}) {
  const [sizes, setSizes] = useState<string[]>([]);
  const [sizingTable, setSizingTable] = useState<SizingTableWithId | null>(
    null,
  );
  const [isPosting, setIsPosting] = useState(false);

  useEffect(() => {
    (async () => {
      const { data }: { data: SizingTableWithId } = await axios.get(
        `/api/sizing-tables/${productData.sizingTableId}`,
      );
      const respSizes = data.insoleLengths.map((item) => item.size.toString());
      setSizes(respSizes);
      setSizingTable(data);

      respSizes.forEach((size) => {
        const current = form.getValues(`availability.${size}.value`);
        if (current == null) {
          form.setValue(`availability.${size}.value`, "1");
        }
      });
    })();
  }, [productData.sizingTableId]);

  const form = useForm<PostOfferFormValues>({
    resolver: zodResolver(PostOfferFormSchema),
    defaultValues: {
      title: {},
      sellingPrices: oldOfferData.sellingPrices || {},
      shippingRates: oldOfferData.shippingRates || {},
      availability: oldOfferData.availability || {},
      returnPolicy: oldOfferData.returnPolicy || {},
      warranty: oldOfferData.warranty || {},
      impliedWarranty: oldOfferData.impliedWarranty || {},
      EAN: {},
      addToMerchantCenter: true,
      merchantCenterTitle: {},
    },
  });

  const { showToast } = useToast();
  const { handleError } = useErrorHandler();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsPosting(true);
    const formData = form.getValues();
    const validationResult = await validateOfferForm(form as any, "create");
    if (!validationResult.isValid) {
      showToast(validationResult.message, "error");
      setIsPosting(false);
      return;
    }

    if (!sizingTable) {
      showToast("Tabela rozmiarów nie została załadowana", "error");
      setIsPosting(false);
      return false;
    }

    if (!productData.colorVariants || productData.colorVariants.length === 0) {
      showToast("Produkt nie ma wariantów kolorystycznych", "error");
      setIsPosting(false);
      return;
    }

    const colorVariantsNames = productData.colorVariants?.map((variant) =>
      getColorVariantName(variant),
    );
    const signatureWithoutColorVariant = `${
      productData.brand ? productData.brand : ""
    } ${productData.manufacturerCode}`;
    const offersIds: OffersIds = {
      [colorVariantsNames[0]]: oldOfferData.id,
    };

    if (!productData.editedPhotos) {
      showToast("Brak zdjęć produktu", "error");
      return;
    }

    const mainOfferThumbnail = productData.editedPhotos.find(
      (photo) => photo.colorVariantName === colorVariantsNames[0],
    )?.filePath;

    const {
      title: _title,
      EAN: _ean,
      addToMerchantCenter,
      merchantCenterTitle,
      ...formDataWithoutTitlesAndEAN
    } = formData;

    const SKUsArray = await Promise.all(
      colorVariantsNames.map(async (variant) => {
        const sku = await generateUniqueSKU();
        return {
          [variant]: sku,
        };
      }),
    );

    // Konwertujemy tablicę na obiekt
    const SKUs = SKUsArray.reduce(
      (acc, curr) => ({ ...acc, ...curr }),
      {} as Record<string, string>,
    );

    try {
      await updateMainOffer({
        ...oldOfferData,
        ...formDataWithoutTitlesAndEAN,
        title: formData.title[colorVariantsNames[0]],
        EAN: formData.EAN?.[colorVariantsNames[0]] || {},
        colorVariantName: colorVariantsNames[0],
        signature:
          signatureWithoutColorVariant.trim() + ` ${colorVariantsNames[0]}`,
        thumbnail: mainOfferThumbnail,
        SKU: SKUs[colorVariantsNames[0]],
        productId: productData.id,
        initialSellingPrices: formData.sellingPrices,
      });

      for (const colorVariantName of colorVariantsNames) {
        if (colorVariantName === colorVariantsNames[0]) {
          continue;
        }
        const offerThumbnail = productData.editedPhotos.find(
          (photo) => photo.colorVariantName === colorVariantName,
        )?.filePath;
        const id = await createOfferForDifferentVariant({
          ...oldOfferData,
          ...formDataWithoutTitlesAndEAN,
          title: formData.title[colorVariantName],
          EAN: formData.EAN?.[colorVariantName] || {},
          colorVariantName,
          signature:
            signatureWithoutColorVariant.trim() + ` ${colorVariantName}`,
          thumbnail: offerThumbnail,
          SKU: SKUs[colorVariantName],
          productId: productData.id,
          initialSellingPrices: formData.sellingPrices,
        });
        offersIds[colorVariantName] = id;
      }

      const postAllegroOfferBody: Omit<
        PostOfferBody,
        "colorVariant" | "images" | "SKU"
      > = await getPostOfferBody({
        formDataWithoutTitlesAndEAN,
        productData,
        oldOfferData,
        sizingTable,
      });

      const gmcFailures: string[] = [];

      for (const variant of productData.colorVariants) {
        if (!productData.editedPhotos) {
          showToast("Brak zdjęć produktu", "error");
          continue;
        }

        const colorVariantName = getColorVariantName(variant);

        const imagesOfVariant = productData.editedPhotos.filter(
          (image) => image.colorVariantName === colorVariantName,
        );

        const imagesPaths = imagesOfVariant.map((image) => image.filePath);

        const imagesUrls = await getImagesUrls(imagesPaths);

        postAllegroOfferBody.offer.title = formData.title[colorVariantName];

        const { data } = await axios.post("/api/allegro/offers", {
          ...postAllegroOfferBody,
          colorVariant: variant,
          images: imagesUrls,
          SKU: SKUs[colorVariantName],
        });

        // Data teraz zawiera { allegroIds: { AL1: {...}, AL2: {...} } }
        const formattedAllegroIds = data.allegroIds;

        const offerId = offersIds[colorVariantName];

        await axios.patch(`/api/offers/${offerId}`, {
          allegroOffersIds: formattedAllegroIds,
        });

        await axios.patch(`/api/products/${productData.id}`, {
          offersIds,
          creationStage: "done",
          SKU: SKUs,
        });

        if (addToMerchantCenter) {
          try {
            await axios.post(`/api/merchant-center/offer/${offerId}`, {
              title: merchantCenterTitle?.[colorVariantName],
            });
          } catch {
            gmcFailures.push(colorVariantName);
          }
        }
      }

      setIsPosting(false);
      if (gmcFailures.length > 0) {
        showToast(
          `Oferta wystawiona, ale nie dodano do Merchant Center: ${gmcFailures.join(", ")}`,
          "error",
        );
      } else {
        showToast("Oferta została wystawiona.", "success");
      }
      router.replace("/admin-panel/create-products/post-offer");
    } catch (err: any) {
      handleError(err, "Nie udało się wystawić oferty", () =>
        setIsPosting(false),
      );
      return;
    }
  };

  const updateMainOffer = async (offerData: Offer) => {
    try {
      await axios.patch(`/api/offers/${oldOfferData.id}`, offerData);
    } catch (err: any) {
      const errorMessage = handleApiError(
        err,
        "Nie można zaktualizować głównej oferty",
      );
      throw new Error(errorMessage);
    }
  };

  const createOfferForDifferentVariant = async (
    offerData: Offer,
  ): Promise<string> => {
    try {
      const { data } = await axios.post("/api/offers", {
        ...offerData,
      });
      return data.id;
    } catch (err: any) {
      const errorMessage = handleApiError(
        err,
        "Nie można utworzyć oferty dla wariantu",
      );
      throw new Error(errorMessage);
    }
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
        <TitlesField
          colorVariants={
            productData.colorVariants?.map((variant) =>
              getColorVariantName(variant),
            ) || []
          }
        />
        <MerchantCenterField
          colorVariants={
            productData.colorVariants?.map((variant) =>
              getColorVariantName(variant),
            ) || []
          }
        />
        <SellingPricesField />
        <ShippingRatesSelector />
        <ReturnPolicySelector />
        <ImpliedWarrantySelector />
        <WarrantySelector />
        <AvailabilityField sizes={sizes} mode="create" />
        {/* {productData.rootCategory === "obuwie dziecięce" && (
          <EANsField
            colorVariants={
              productData.colorVariants?.map((variant) =>
                getColorVariantName(variant)
              ) || []
            }
            sizes={sizes}
          />
        )} */}
      </div>
      <div className="flex mt-8 gap-4">
        <Button onClick={(e) => handleSubmit(e)} className="w-fit">
          Wystaw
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
