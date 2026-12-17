"use client";

import { logEvent } from "firebase/analytics";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useDialogWindow } from "@/components/providers/DialogWindowProvider";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { ItemType } from "@/lib/analytics-schemas";
import { analytics } from "@/lib/firebase-client";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import {
  applyProductAdsParams,
  buildProductPagePath,
} from "@/modules/catalog/productUrl";
import { CategoryWithId, SizingTableWithId } from "@/modules/catalog/schemas";
import { ShoppingCartItemType } from "@/modules/checkout/cart-schemas";
import ShoppingCartPreviewItem from "@/modules/checkout/components/shopping-cart/ShoppingCartPreviewItem";
import { useShoppingCart } from "@/modules/checkout/components/shopping-cart/ShoppingCartProvider";
import { isSizeAvailable } from "@/modules/offers/availability";
import { getLowestPrice30dReference } from "@/modules/offers/prices";
import { OfferWithId } from "@/modules/offers/schemas";
import ShippingInfo from "@/modules/storefront/components/layout/ShippingInfo";
import TrustmateWidget from "@/modules/storefront/components/layout/TrustmateWidget";
import { defaultColorVariant } from "@/modules/storefront/defaultColorVariant";
import { useLiveProductAvailability } from "@/modules/storefront/hooks/useLiveProductAvailability";
import type {
  connectedOfferData,
  StoreProductDataForStore,
} from "@/modules/storefront/schemas";
import AdvantagesBox from "./AdvantagesBox";
import ProductImagesSlider from "./ProductImagesSlider";
import ProductInfo from "./ProductInfo";
import ProductPageSizeSelector from "./ProductPageSizeSelector";
import ProductPrice from "./ProductPrice";
import ReturnToListingButton from "./ReturnToListingButton";
import SelectProductVariant, {
  type VariantToChoose,
} from "./SelectProductVariant";
import SelectSizeDialogContent from "./SelectSizeDialogContent";
import SizingTableDialog from "./SizingTableDialog";

export default function ProductPage({
  imagesUrls,
  aiCoCreatedImageUrls,
  productData,
  category,
  offersData,
  sizingTable,
  choosingSizeImageUrl,
  connectedOffers,
}: {
  imagesUrls: Record<string, string[]>;
  aiCoCreatedImageUrls?: Record<string, string[]>;
  productData: StoreProductDataForStore;
  category: CategoryWithId;
  offersData: Record<string, OfferWithId>;
  sizingTable?: SizingTableWithId;
  choosingSizeImageUrl?: string;
  connectedOffers?: connectedOfferData[];
}) {
  const { offersData: liveOffersData } = useLiveProductAvailability(offersData);

  const variantsToChoose: VariantToChoose[] = [
    ...productData.colorVariants
      .map(getColorVariantName)
      .filter((name) => {
        const offer = liveOffersData[name];
        return offer && Object.values(offer.availability).some(isSizeAvailable);
      })
      .map((name) => ({ name, imageUrl: imagesUrls[name]?.[0] })),
    ...(connectedOffers ?? []).map((offer) => ({
      name: offer.colorVariantName,
      imageUrl: offer.thumbnail,
    })),
  ];

  // From the stock of the page as it was built: a change of the color after the live stock arrives would jump.
  const [selectedColorVariant, setSelectedColorVariant] = useState(() =>
    defaultColorVariant(
      productData.colorVariants.map(getColorVariantName),
      offersData,
    ),
  );

  const [selectedSize, setSelectedSize] = useState<string>("");
  const selectedSizeRef = useRef<string>("");

  useEffect(() => {
    selectedSizeRef.current = selectedSize;
  }, [selectedSize]);

  const toAnalyticsItem = (): ItemType => {
    const offer = offersData[selectedColorVariant];
    return {
      item_id: offer?.SKU || "none",
      item_name: offer?.signature || "none",
      item_category: category.name,
      item_brand: productData.brand,
      price: Number(offer?.sellingPrices?.DTC) || 50,
      size: selectedSize,
      quantity: 1,
      item_variant: selectedColorVariant,
    };
  };

  useEffect(() => {
    if (!analytics) return;
    const item = toAnalyticsItem();
    logEvent(analytics, "view_item", {
      items: [item],
      value: item.price,
      currency: "PLN",
    });
  }, []);

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const fromQuery = searchParams.get("colorVariantName") || undefined;
    if (!fromQuery) return;

    const isValid = productData.colorVariants.some(
      (variant) => getColorVariantName(variant) === fromQuery,
    );

    if (isValid) {
      setSelectedColorVariant(fromQuery);
      setSelectedSize("");
    }
  }, [searchParams, productData.colorVariants]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    const changed = applyProductAdsParams(params, {
      rootCategory: category.rootCategory,
      categoryName: category.name,
    });
    if (!changed) return;

    router.replace(`/product/${productData.id}?${params.toString()}`, {
      scroll: false,
    });
  }, [
    searchParams,
    category.rootCategory,
    category.name,
    productData.id,
    router,
  ]);

  const handleVariantChange = (newVariant: string) => {
    if (imagesUrls[newVariant]) {
      setSelectedColorVariant(newVariant);
      setSelectedSize("");
      const params = new URLSearchParams(searchParams);
      params.set("colorVariantName", newVariant);
      applyProductAdsParams(params, {
        rootCategory: category.rootCategory,
        categoryName: category.name,
      });
      router.replace(`/product/${productData.id}?${params.toString()}`, {
        scroll: false,
      });
    } else {
      const selectedOffer = connectedOffers?.find(
        (o) => o.colorVariantName === newVariant,
      );
      if (!selectedOffer?.offerId) {
        showToast("Nie udało się zmienić wariantu", "error");
        return;
      }

      router.push(
        buildProductPagePath({
          id: selectedOffer.offerId,
          rootCategory: category.rootCategory,
          categoryName: category.name,
        }),
      );
    }
  };

  const currentOffer = offersData[selectedColorVariant];
  const liveCurrentOffer = liveOffersData[selectedColorVariant];

  const priceStr =
    currentOffer?.sellingPrices?.DTC ||
    currentOffer?.sellingPrices?.AL1 ||
    currentOffer?.sellingPrices?.AL2 ||
    "0";
  const price = Number(priceStr) as number;

  const { openDialog } = useDialogWindow();
  const { addToCart, findExistingItem } = useShoppingCart();
  const { showToast } = useToast();

  const handleAddToCart = () => {
    const sizeToAdd = selectedSizeRef.current;

    if (!sizeToAdd) {
      showToast("Proszę wybrać rozmiar", "error");
      return;
    }

    if (!currentOffer) {
      showToast("Oferta nie jest dostępna", "error");
      return;
    }

    if (analytics) {
      const item = toAnalyticsItem();
      logEvent(analytics, "add_to_cart", {
        items: [item],
        value: item.price,
        currency: "PLN",
      });
    }

    // Sprawdź czy produkt już istnieje w koszyku
    const existingItem = findExistingItem(
      currentOffer.id,
      productData.id,
      sizeToAdd,
    );

    if (existingItem) {
      // Jeśli produkt już istnieje, wyświetl tylko informację
      showToast("Ten produkt już znajduje się w koszyku", "default");
    } else {
      // Dodaj nowy produkt do koszyka
      try {
        const item: ShoppingCartItemType["item"] = {
          offerId: currentOffer.id,
          productId: productData.id,
          thumbnailUrl: imagesUrls[selectedColorVariant][0],
          categoryName: category.name,
          brand:
            productData?.brand && productData.brand !== "bez marki"
              ? productData.brand
              : "",
          price: price,
          size: sizeToAdd,
          formattedMainColor: selectedColorVariant,
          quantity: 1,
          isAvailable: true,
        };

        addToCart(item);

        openDialog({
          title: "Produkt dodany do koszyka",
          content: <ShoppingCartPreviewItem item={item} />,
          hasCancelButton: true,
          cancelText: "Kontynuuj zakupy",
          confirmText: "Przejdź do koszyka",
          onConfirm: () => router.push("/shopping-cart"),
          confirmVariant: "important",
        });
      } catch (error) {
        console.error("Error adding to cart:", error);
        showToast("Wystąpił błąd podczas dodawania do koszyka", "error");
      }
    }
  };

  const showSizingTable = () => {
    if (!sizingTable) return;

    openDialog({
      title: "Tabela rozmiarów",
      content: (
        <SizingTableDialog
          sizingTable={sizingTable}
          choosingSizeImageUrl={choosingSizeImageUrl}
        />
      ),
      hasCancelButton: false,
    });
  };

  return (
    <>
      <ReturnToListingButton category={category} className="mb-2 md:mb-3" />
      <div className="flex flex-col gap-4 md:flex-row sm:gap-8">
        <div className="flex flex-col gap-8 flex-0">
          <ProductImagesSlider
            imagesUrls={imagesUrls[selectedColorVariant]}
            aiImagesUrls={aiCoCreatedImageUrls?.[selectedColorVariant]}
          />
          <ProductInfo className="hidden md:flex" productData={productData} />
        </div>
        <div className="flex flex-col gap-2 md:gap-6 w-full flex-1">
          {productData?.brand && productData.brand !== "bez marki" && (
            <h2 className="capitalize font-bold text-xl text-text md:text-2xl md:bg-primary md:px-4 md:py-2 md:rounded-xs md:flex md:flex-col  md:text-white">
              {category.name}
              <span className="font-normal">
                {" "}
                {productData.brand} {productData.manufacturerCode}
              </span>
            </h2>
          )}
          <ProductPrice
            variant="page"
            currentPrice={price}
            reference={
              currentOffer
                ? getLowestPrice30dReference(currentOffer, "DTC")
                : null
            }
          />
          <div className="w-full flex flex-col gap-4">
            <SelectProductVariant
              colorVariants={variantsToChoose}
              selectedColorVariant={selectedColorVariant}
              onVariantChange={handleVariantChange}
            />
            <section>
              {liveCurrentOffer?.availability && (
                <section>
                  <h3 className="text-lg font-medium"> Rozmiar</h3>
                  <ProductPageSizeSelector
                    availability={liveCurrentOffer.availability}
                    selectedSize={selectedSize}
                    onSizeChange={setSelectedSize}
                  />
                </section>
              )}
              {sizingTable && (
                <Button
                  variant={"outline"}
                  className="w-fit"
                  onClick={showSizingTable}
                >
                  Tabela rozmiarów
                </Button>
              )}
            </section>
            <article>
              <Button
                className="w-full md:max-w-[300px] text-xl font-bold px-8 py-6 bg-primary text-white hover:brightness-125 hover:bg-primary mb-2"
                onClick={() => {
                  if (selectedSize) {
                    handleAddToCart();
                    return;
                  }
                  openDialog({
                    title: "Wybierz rozmiar",
                    content: (
                      <SelectSizeDialogContent
                        availability={liveCurrentOffer?.availability ?? {}}
                        selectedSize={selectedSize}
                        onSizeChange={setSelectedSize}
                      />
                    ),
                    hasCancelButton: false,
                    confirmText: "Dodaj do koszyka",
                    onConfirm: handleAddToCart,
                    confirmVariant: "important",
                  });
                }}
              >
                Dodaj do koszyka
              </Button>
              <ShippingInfo />
              <AdvantagesBox className="mt-8 mb-4 h-fit flex-0 border-success border-2 bg-transparent" />
              <TrustmateWidget
                className="mb-4 bg-card rounded-xs"
                alignActionEnd
              />
            </article>
            <ProductInfo className="md:hidden" productData={productData} />
          </div>
        </div>
      </div>
    </>
  );
}
