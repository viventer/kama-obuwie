"use client";

import { useRouter } from "next/navigation";
import { FormEvent, Fragment, useEffect, useState } from "react";
import MiniLoader from "@/components/admin/MiniLoader";
import { Button } from "@/components/admin/ui/button";
import { useSaveAction } from "@/hooks/useSaveAction";
import { useToast } from "@/hooks/useToast";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type { EditedPhoto, ProductWithId } from "@/modules/catalog/schemas";
import { saveProductPhotosAction } from "@/modules/offers/actions";
import ProductImagesUploader from "../ProductImagesUploader";
import { useProductTypeContext } from "../ProductsTypeContext";

export default function CreateProductsPhotosForm({
  productData,
}: {
  productData: ProductWithId;
}) {
  const { id, colorVariants, editedPhotos } = productData;

  const { productType, setProductType } = useProductTypeContext();

  const folderPath = `products/edited-photos/${productType}/${id}`;

  const oldPhotosNum = editedPhotos?.length || 0;

  const [newEditedPhotos, setNewEditedPhotos] = useState<EditedPhoto[]>(
    editedPhotos || [],
  );
  const [isUploading, setIsUploading] = useState(false);
  const [, setActiveUploads] = useState<number>(0);

  const { showToast } = useToast();
  const runAction = useSaveAction();

  // Funkcja do śledzenia aktywnych uploadów
  const handleUploadChange = (isStarting: boolean) => {
    setActiveUploads((prev) => {
      const newCount = isStarting ? prev + 1 : prev - 1;
      // Ustaw stan isUploading na podstawie liczby aktywnych uploadów
      setIsUploading(newCount > 0);
      return Math.max(newCount, 0);
    });
  };

  useEffect(() => {
    setProductType(productData.productType);
  }, [productData]);

  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newEditedPhotos.length < oldPhotosNum) {
      showToast(
        "Nowa liczba zdjęć nie może być mniejsza niż poprzednia",
        "error",
      );
      return;
    }

    const saved = await runAction(
      saveProductPhotosAction({
        productId: id,
        kind: "edited-photos",
        photos: newEditedPhotos,
      }),
    );
    if (!saved) return;
    if (!saved.hasWarnings) {
      showToast("Zdjęcia zostały dodane do produktu", "success");
    }
    router.push("/admin-panel/products");
  };

  const handleReject = (e: FormEvent) => {
    e.preventDefault();
    router.push("/admin-panel/products");
    showToast("Zmiany zostały odrzucone", "default");
  };

  return (
    <div>
      {colorVariants && colorVariants.length > 0 ? (
        colorVariants.map((variant, i) => (
          <Fragment key={i}>
            <h2 className="text-xl font-bold mb-4">
              Wariant kolorystyczny: {getColorVariantName(variant)}
            </h2>
            <ProductImagesUploader
              variant={variant}
              oldPhotos={editedPhotos || []}
              folderPath={`${folderPath}/${getColorVariantName(variant)}`}
              setNewPhotos={setNewEditedPhotos}
              setIsUploading={(isStarting) => handleUploadChange(isStarting)}
              showAiToggle
              lockAiTogglesForExistingPhotos
            />
          </Fragment>
        ))
      ) : (
        <ProductImagesUploader
          oldPhotos={editedPhotos || []}
          setNewPhotos={setNewEditedPhotos}
          folderPath={folderPath}
          setIsUploading={(isStarting) => handleUploadChange(isStarting)}
          showAiToggle
          lockAiTogglesForExistingPhotos
        />
      )}

      {isUploading && (
        <div className="my-4 w-full max-w-md">
          <MiniLoader />
        </div>
      )}

      <div className="flex gap-4">
        <Button onClick={handleSubmit} disabled={isUploading}>
          Zapisz
        </Button>
        <Button onClick={handleReject} variant={"destructive"}>
          Odrzuć
        </Button>
      </div>
    </div>
  );
}
