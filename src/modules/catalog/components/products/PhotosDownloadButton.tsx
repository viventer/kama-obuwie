"use client";

import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { Button } from "@/components/ui/button";
import { getProductDownloadName, getProductFolderPath } from "@/lib/files";
import { cn } from "@/lib/utils";
import { createPhotosArchiveAction } from "@/modules/catalog/actions";
import { ProductWithId } from "@/modules/catalog/schemas";
import { callAction } from "../helpers/callAction";

export default function PhotosDownloadButton({
  className,
  productType,
  manufacturerCode,
  productId,
  imagesType,
}: {
  className?: string;
  productType: ProductWithId["productType"];
  manufacturerCode: ProductWithId["manufacturerCode"];
  productId: ProductWithId["id"];
  imagesType: "raw" | "edited";
}) {
  const { startLoading, stopLoading } = useFullPageLoading();

  const folderPath = getProductFolderPath({
    type: productType,
    id: productId,
    imagesType,
  });

  const downloadName = getProductDownloadName({
    manufacturerCode,
    imagesType,
  });

  const downloadPhotos = async () => {
    startLoading();
    try {
      const result = await callAction(
        createPhotosArchiveAction({ folderPath, downloadName }),
      );
      if (result.ok) {
        window.location.href = result.data.downloadUrl;
      } else {
        console.error("Błąd podczas pobierania zdjęć:", result.error.message);
      }
    } finally {
      stopLoading();
    }
  };

  return (
    <Button
      className={cn("px-4 py-2 text-foreground rounded", className)}
      onClick={downloadPhotos}
    >
      Pobierz {imagesType === "raw" ? "surowe" : "edytowane"} zdjęcia (ZIP)
    </Button>
  );
}
