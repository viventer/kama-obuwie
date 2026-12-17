"use client";

import { useFullPageLoading } from "@/components/admin/FullPageLoader";
import { Button } from "@/components/admin/ui/button";
import { useRunAction } from "@/hooks/useRunAction";
import { cn } from "@/lib/utils";
import { createPhotosArchiveAction } from "@/modules/catalog/actions";
import {
  getProductDownloadName,
  getProductFolderPath,
} from "@/modules/catalog/files";
import { ProductWithId } from "@/modules/catalog/schemas";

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

  const run = useRunAction();

  const downloadName = getProductDownloadName({
    manufacturerCode,
    imagesType,
  });

  const downloadPhotos = async () => {
    startLoading();
    try {
      const result = await run(
        createPhotosArchiveAction({ folderPath, downloadName }),
        "Nie udało się pobrać zdjęć",
      );
      if (result) window.location.href = result.data.downloadUrl;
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
