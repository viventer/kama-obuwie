"use client";

import { useRouter } from "next/navigation";
import { FormEvent, Fragment, useEffect, useState } from "react";
import MiniLoader from "@/components/admin/MiniLoader";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/useToast";
import { getColorVariantName } from "@/modules/catalog/colorVariants";
import type {
  EditedPhoto,
  ProductCreationStage,
  ProductWithId,
  RawPhoto,
} from "@/modules/catalog/schemas";
import { saveProductPhotosAction } from "@/modules/offers/actions";
import { useSaveAction } from "@/modules/offers/components/useSaveAction";
import ProductImagesUploader from "../ProductImagesUploader";
import { useProductTypeContext } from "../ProductsTypeContext";

export default function CreateProductsPhotosForm({
  productData,
  creationStage,
}: {
  productData: ProductWithId;
  creationStage: ProductCreationStage;
}) {
  const { id, colorVariants, rawPhotos, editedPhotos } = productData;

  const { productType, setProductType } = useProductTypeContext();

  const storageEndpoint =
    creationStage === "photos" ? "raw-photos" : "edited-photos";
  const urlEndpoint = creationStage === "photos" ? "photos" : "photos-edit";

  const folderPath = `products/${storageEndpoint}/${productType}/${id}`;

  const oldPhotosNum =
    creationStage === "photos"
      ? rawPhotos?.length || 0
      : editedPhotos?.length || 0;

  const [newRawPhotos, setNewRawPhotos] = useState<RawPhoto[]>(rawPhotos || []);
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
      return newCount >= 0 ? newCount : 0;
    });
  };

  useEffect(() => {
    setProductType(productData.productType);
  }, [productData]);

  const router = useRouter();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (creationStage === "done" && newEditedPhotos.length < oldPhotosNum) {
      showToast(
        "Nowa liczba zdjęć nie może być mniejsza niż poprzednia",
        "error",
      );
      return;
    }

    const saved = await runAction(
      saveProductPhotosAction(
        creationStage === "photos"
          ? { productId: id, kind: "raw-photos", photos: newRawPhotos }
          : { productId: id, kind: "edited-photos", photos: newEditedPhotos },
      ),
    );
    if (!saved) return;
    if (!saved.hasWarnings) {
      showToast("Zdjęcia zostały dodane do produktu", "success");
    }
    router.push(
      creationStage === "done"
        ? "/admin-panel/products"
        : `/admin-panel/create-products/${urlEndpoint}`,
    );
  };

  const handleReject = (e: FormEvent) => {
    e.preventDefault();
    router.push(`/admin-panel/create-products/${urlEndpoint}`);
    showToast("Zmiany zostały odrzucone", "default");
  };

  const setNewPhotos =
    creationStage === "photos" ? setNewRawPhotos : setNewEditedPhotos;

  const oldPhotos = creationStage === "photos" ? rawPhotos : editedPhotos;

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
              oldPhotos={oldPhotos || []}
              folderPath={`${folderPath}/${getColorVariantName(variant)}`}
              setNewPhotos={setNewPhotos}
              setIsUploading={(isStarting) => handleUploadChange(isStarting)}
              showAiToggle={creationStage !== "photos"}
              lockAiTogglesForExistingPhotos={creationStage === "done"}
            />
          </Fragment>
        ))
      ) : (
        <ProductImagesUploader
          oldPhotos={oldPhotos || []}
          setNewPhotos={setNewPhotos}
          folderPath={folderPath}
          setIsUploading={(isStarting) => handleUploadChange(isStarting)}
          showAiToggle={creationStage !== "photos"}
          lockAiTogglesForExistingPhotos={creationStage === "done"}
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
