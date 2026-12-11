"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/hooks/useToast";
import { listProductsForDescriptionImportAction } from "@/modules/catalog/actions";
import { Description, ProductWithId } from "@/modules/catalog/schemas";
import { callAction } from "../helpers/callAction";
import { useProductTypeContext } from "../ProductsTypeContext";
import SelectProductDialog from "../SelectProductDialog";

export default function ImportProductDescription({
  setDescription,
}: {
  setDescription: (description: Description) => void;
}) {
  const { productType } = useProductTypeContext();
  const [availableProducts, setAvailableProducts] = useState<ProductWithId[]>(
    [],
  );
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const { showToast } = useToast();

  useEffect(() => {
    (async () => {
      const result = await callAction(
        listProductsForDescriptionImportAction({ type: productType }),
      );
      if (!result.ok) {
        showToast(result.error.message, "error");
        return;
      }
      setAvailableProducts(result.data);
    })();
  }, []);

  const importDescription = () => {
    const selectedProduct = availableProducts.find(
      (product) => product.id === selectedProductId,
    );
    if (selectedProduct && selectedProduct.description) {
      setDescription(selectedProduct.description);
    } else {
      showToast("Nie wybrano produktu lub brak opisu", "error");
    }
  };

  return (
    <div className="mb-4">
      <h3 className="font-medium mb-2">Zaimportuj opis z produktu</h3>
      <SelectProductDialog
        availableProducts={availableProducts}
        selectedProductId={selectedProductId}
        setSelectedProductId={setSelectedProductId}
        onConfirm={importDescription}
      />
    </div>
  );
}
